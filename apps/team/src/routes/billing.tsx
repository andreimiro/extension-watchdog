import { Hono } from 'hono';
import { FREE_DEVICE_LIMIT, TRIAL_DAYS } from '../env';
import type { AppEnv } from '../index';
import { DashNav } from './app';
import { BillingPage, type BillingState } from '../views/Billing';
import { Layout } from '../views/Layout';

const TITLE = 'Billing — Extension Watchdog';

export const billingRoutes = new Hono<AppEnv>();

async function billingState(c: { env: { DB: D1Database } }, teamId: string): Promise<BillingState> {
  const team = await c.env.DB.prepare(
    'SELECT plan, seat_limit, stripe_customer_id FROM teams WHERE id = ?',
  )
    .bind(teamId)
    .first<{ plan: string; seat_limit: number; stripe_customer_id: string | null }>();
  const devices = await c.env.DB.prepare(
    'SELECT COUNT(*) AS n FROM devices WHERE team_id = ? AND removed_at IS NULL',
  )
    .bind(teamId)
    .first<{ n: number }>();
  return {
    plan: team?.plan ?? 'free',
    seatLimit: team?.seat_limit ?? FREE_DEVICE_LIMIT,
    devices: devices?.n ?? 0,
    stripeCustomerId: team?.stripe_customer_id ?? null,
  };
}

billingRoutes.get('/', async (c) => {
  const admin = c.get('admin')!;
  return c.html(
    <Layout title={TITLE}>
      <DashNav />
      <BillingPage
        state={await billingState(c, admin.teamId)}
        status={c.req.query('status') ?? null}
      />
    </Layout>,
  );
});

billingRoutes.post('/checkout', async (c) => {
  const admin = c.get('admin')!;
  const body = await c.req.parseBody();
  const raw = String(body.devices ?? '');
  const devices = Number(raw);
  if (!/^\d+$/.test(raw.trim()) || !Number.isInteger(devices) || devices < 4 || devices > 1000) {
    const state = await billingState(c, admin.teamId);
    return c.html(
      <Layout title={TITLE}>
        <DashNav />
        <BillingPage state={state} status={null} />
        <p class="error">Choose a device count from 4 to 1000.</p>
      </Layout>,
      400,
    );
  }
  const stripe = c.get('deps').stripe(c.env);
  const session = await stripe.checkout.sessions.create({
    mode: 'subscription',
    line_items: [{ price: c.env.STRIPE_PRICE_ID, quantity: devices }],
    subscription_data: { trial_period_days: TRIAL_DAYS, metadata: { teamId: admin.teamId } },
    client_reference_id: admin.teamId,
    success_url: `${c.env.APP_ORIGIN}/app/billing?status=success`,
    cancel_url: `${c.env.APP_ORIGIN}/app/billing`,
  });
  return c.redirect(session.url, 303);
});

billingRoutes.post('/portal', async (c) => {
  const admin = c.get('admin')!;
  const team = await c.env.DB.prepare('SELECT stripe_customer_id FROM teams WHERE id = ?')
    .bind(admin.teamId)
    .first<{ stripe_customer_id: string | null }>();
  if (!team?.stripe_customer_id) {
    const state = await billingState(c, admin.teamId);
    return c.html(
      <Layout title={TITLE}>
        <DashNav />
        <BillingPage state={state} status={null} />
        <p class="error">Complete a checkout first; there is no billing account yet.</p>
      </Layout>,
      400,
    );
  }
  const stripe = c.get('deps').stripe(c.env);
  const session = await stripe.billingPortal.sessions.create({
    customer: team.stripe_customer_id,
    return_url: `${c.env.APP_ORIGIN}/app/billing`,
  });
  return c.redirect(session.url, 303);
});
