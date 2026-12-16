import { describe, expect, it } from 'vitest';
import type { Env } from '../src/env';
import { createApp, type AppDeps } from '../src/index';
import { hashToken, newToken } from '../src/lib/tokens';
import type { StripeEvent } from '../src/lib/stripe';
import {
  createTeamAndAdmin,
  fakeEmail,
  fakeEnv,
  fakeFetch,
  fakeStripe,
  ORIGIN,
  type FakeStripe,
} from './helpers';

const ORIGIN_ENV = 'https://team.watchdog.example';

function setup() {
  const stripe = fakeStripe();
  const deps: AppDeps = {
    email: fakeEmail(),
    stripe: () => stripe,
    fetch: fakeFetch(),
    now: () => new Date('2026-12-16T12:00:00.000Z'),
  };
  return { app: createApp(deps), stripe, deps, e: fakeEnv() };
}

async function teamRow(e: Env, teamId: string) {
  return e.DB.prepare('SELECT plan, seat_limit, stripe_customer_id, stripe_subscription_id FROM teams WHERE id = ?')
    .bind(teamId)
    .first<{
      plan: string;
      seat_limit: number;
      stripe_customer_id: string | null;
      stripe_subscription_id: string | null;
    }>();
}

function authed(session: string, init: RequestInit = {}): RequestInit {
  return { ...init, headers: { ...(init.headers as Record<string, string>), Cookie: `wd_session=${session}` } };
}

function checkoutEvent(
  type: string,
  status: string | null,
  quantity: number | null,
  teamId: string,
): StripeEvent {
  return {
    id: `evt_${type}_${Math.random().toString(36).slice(2)}`,
    type,
    data: {
      object: {
        status: status ?? undefined,
        quantity: quantity ?? undefined,
        // Modern Stripe API versions put the seat quantity on the line item.
        ...(quantity === null
          ? {}
          : { items: { data: [{ quantity }] } }),
        customer: 'cus_123',
        id: 'sub_123',
        metadata: { teamId },
      },
    },
  };
}

async function deliverWebhook(
  app: ReturnType<typeof createApp>,
  stripe: FakeStripe,
  e: Env,
  event: StripeEvent,
): Promise<Response> {
  stripe.events.push(event);
  return app.request(
    '/webhooks/stripe',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Stripe-Signature': 't=1,v1=fake' },
      body: '{}',
    },
    e,
  );
}

describe('checkout', () => {
  it('creates a subscription session for the chosen device count', async () => {
    const { app, stripe, e } = setup();
    const { sessionToken, teamId } = await createTeamAndAdmin(e, 'owner@example.com');

    const response = await app.request(
      '/app/billing/checkout',
      authed(sessionToken, {
        method: 'POST',
        headers: { Origin: ORIGIN, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'devices=10',
      }),
      e,
    );
    expect(response.status).toBe(303);
    expect(response.headers.get('Location')).toBe('https://checkout.example/session');
    expect(stripe.checkoutParams).toEqual([
      {
        mode: 'subscription',
        line_items: [{ price: 'price_test_usd3', quantity: 10 }],
        subscription_data: { trial_period_days: 14, metadata: { teamId } },
        client_reference_id: teamId,
        success_url: `${ORIGIN_ENV}/app/billing?status=success`,
        cancel_url: `${ORIGIN_ENV}/app/billing`,
      },
    ]);
  });

  it('rejects a device count below the free limit or above 1000', async () => {
    const { app, e } = setup();
    const { sessionToken } = await createTeamAndAdmin(e, 'owner@example.com');
    for (const devices of ['2', '3', '1001', 'ten', '']) {
      const response = await app.request(
        '/app/billing/checkout',
        authed(sessionToken, {
          method: 'POST',
          headers: { Origin: ORIGIN, 'Content-Type': 'application/x-www-form-urlencoded' },
          body: `devices=${encodeURIComponent(devices)}`,
        }),
        e,
      );
      expect(response.status, `devices=${devices}`).toBe(400);
    }
  });

  it('opens the billing portal with the stored customer id', async () => {
    const { app, stripe, e } = setup();
    const { sessionToken, teamId } = await createTeamAndAdmin(e, 'owner@example.com');
    await e.DB.prepare('UPDATE teams SET stripe_customer_id = ? WHERE id = ?')
      .bind('cus_123', teamId)
      .run();

    const response = await app.request(
      '/app/billing/portal',
      authed(sessionToken, { method: 'POST', headers: { Origin: ORIGIN } }),
      e,
    );
    expect(response.status).toBe(303);
    expect(response.headers.get('Location')).toBe('https://billing.example/portal');
    expect(stripe.portalParams).toEqual([
      { customer: 'cus_123', return_url: `${ORIGIN_ENV}/app/billing` },
    ]);
  });
});

describe('stripe webhooks', () => {
  it('rejects a bad signature with 400', async () => {
    const { app, stripe, e } = setup();
    stripe.constructError = new Error('bad signature');
    const response = await app.request(
      '/webhooks/stripe',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Stripe-Signature': 't=1,v1=fake' },
        body: '{}',
      },
      e,
    );
    expect(response.status).toBe(400);
  });

  it('sets the seat limit from an active subscription, once', async () => {
    const { app, stripe, e } = setup();
    const { teamId } = await createTeamAndAdmin(e, 'owner@example.com');
    const event = checkoutEvent('customer.subscription.updated', 'active', 10, teamId);

    const first = await deliverWebhook(app, stripe, e, event);
    expect(first.status).toBe(200);
    const row = await teamRow(e, teamId);
    expect(row!.plan).toBe('paid');
    expect(row!.seat_limit).toBe(10);
    expect(row!.stripe_customer_id).toBe('cus_123');
    expect(row!.stripe_subscription_id).toBe('sub_123');

    // Same event id delivered again: nothing changes even if a newer state
    // would say otherwise.
    await e.DB.prepare("UPDATE teams SET seat_limit = 99 WHERE id = ?").bind(teamId).run();
    const second = await deliverWebhook(app, stripe, e, event);
    expect(second.status).toBe(200);
    const after = await teamRow(e, teamId);
    expect(after!.seat_limit).toBe(99);
    expect((await e.DB.prepare('SELECT COUNT(*) AS n FROM stripe_events').first<{ n: number }>())!.n).toBe(1);
  });

  it('reads the quantity from the subscription line item or the top level', async () => {
    const { app, stripe, e } = setup();
    const { teamId } = await createTeamAndAdmin(e, 'owner@example.com');
    await e.DB.prepare('UPDATE teams SET seat_limit = 7 WHERE id = ?').bind(teamId).run();

    // No quantity anywhere: the team is left exactly as it was.
    const noQuantity = checkoutEvent('customer.subscription.updated', 'active', null, teamId);
    expect((await deliverWebhook(app, stripe, e, noQuantity)).status).toBe(200);
    let row = await teamRow(e, teamId);
    expect(row!.plan).toBe('free');
    expect(row!.seat_limit).toBe(7);

    // Line-item quantity (modern Stripe API versions).
    const viaItems = checkoutEvent('customer.subscription.updated', 'active', 10, teamId);
    expect((await deliverWebhook(app, stripe, e, viaItems)).status).toBe(200);
    row = await teamRow(e, teamId);
    expect(row!.seat_limit).toBe(10);

    // Top-level quantity (older Stripe API versions).
    const topLevel: StripeEvent = {
      id: `evt_top_${Math.random().toString(36).slice(2)}`,
      type: 'customer.subscription.updated',
      data: {
        object: {
          status: 'active',
          quantity: 5,
          customer: 'cus_123',
          id: 'sub_123',
          metadata: { teamId },
        },
      },
    };
    expect((await deliverWebhook(app, stripe, e, topLevel)).status).toBe(200);
    row = await teamRow(e, teamId);
    expect(row!.seat_limit).toBe(5);
  });

  it('after cancellation the oldest devices keep reporting and the rest get 402', async () => {
    const { app, stripe, e } = setup();
    const { teamId } = await createTeamAndAdmin(e, 'owner@example.com');

    // Ten devices enrolled in order.
    const devices: { id: string; key: string }[] = [];
    for (let i = 1; i <= 10; i++) {
      const id = crypto.randomUUID();
      const key = newToken();
      await e.DB.prepare(
        'INSERT INTO devices (id, team_id, label, key_hash, enrolled_at) VALUES (?, ?, ?, ?, ?)',
      )
        .bind(id, teamId, `Laptop ${i}`, await hashToken(key), new Date(Date.parse('2026-12-01T10:00:00.000Z') + i * 60_000).toISOString())
        .run();
      devices.push({ id, key });
    }

    const paid = checkoutEvent('customer.subscription.updated', 'active', 10, teamId);
    expect((await deliverWebhook(app, stripe, e, paid)).status).toBe(200);
    const canceled = checkoutEvent('customer.subscription.deleted', null, 10, teamId);
    expect((await deliverWebhook(app, stripe, e, canceled)).status).toBe(200);
    const row = await teamRow(e, teamId);
    expect(row!.plan).toBe('free');
    expect(row!.seat_limit).toBe(3);

    const report = (device: { id: string; key: string }) =>
      app.request(
        '/api/report',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Device ${device.id}:${device.key}`,
          },
          body: JSON.stringify({ inventory: [], findings: [] }),
        },
        e,
      );

    for (let i = 0; i < 3; i++) {
      const response = await report(devices[i]!);
      expect(response.status, `device ${i + 1}`).toBe(204);
    }
    for (let i = 3; i < 10; i++) {
      const response = await report(devices[i]!);
      expect(response.status, `device ${i + 1}`).toBe(402);
    }
    // No device was deleted by the downgrade.
    const remaining = await e.DB.prepare(
      'SELECT COUNT(*) AS n FROM devices WHERE team_id = ? AND removed_at IS NULL',
    )
      .bind(teamId)
      .first<{ n: number }>();
    expect(remaining!.n).toBe(10);
  });
});

