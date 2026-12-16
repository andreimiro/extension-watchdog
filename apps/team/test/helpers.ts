import { env as cfEnv } from 'cloudflare:test';
import type { AppDeps } from '../src/index';
import type { Env } from '../src/env';
import { hashToken, newToken } from '../src/lib/tokens';
import type { EmailSender } from '../src/lib/email';
import type { StripeEvent, StripeLike } from '../src/lib/stripe';

export const ORIGIN = 'https://team.watchdog.example';
export const TOKEN_RE = /token=([A-Za-z0-9_-]{43})/;

/** Inserts a team, admin and 30-day session directly, bypassing the auth routes. */
export async function createTeamAndAdmin(
  e: Env,
  email: string,
  now = new Date('2026-12-16T12:00:00.000Z'),
): Promise<{ teamId: string; adminId: string; sessionToken: string }> {
  const teamId = crypto.randomUUID();
  const adminId = crypto.randomUUID();
  const sessionToken = newToken();
  const expiresAt = new Date(now.getTime() + 30 * 86_400_000).toISOString();
  await e.DB.batch([
    e.DB.prepare('INSERT INTO teams (id, name, created_at) VALUES (?, ?, ?)').bind(
      teamId,
      `Acme ${email}`,
      now.toISOString(),
    ),
    e.DB.prepare('INSERT INTO admins (id, team_id, email, created_at) VALUES (?, ?, ?, ?)').bind(
      adminId,
      teamId,
      email,
      now.toISOString(),
    ),
    e.DB.prepare('INSERT INTO sessions (id_hash, admin_id, expires_at) VALUES (?, ?, ?)').bind(
      await hashToken(sessionToken),
      adminId,
      expiresAt,
    ),
  ]);
  return { teamId, adminId, sessionToken };
}

/** The real test D1 binding with fake services and secrets around it. */
export function fakeEnv(overrides: Partial<Env> = {}): Env {
  return {
    DB: cfEnv.DB,
    RATE_LIMITER: {
      async limit() {
        return { success: true };
      },
    },
    APP_ORIGIN: 'https://team.watchdog.example',
    RESEND_API_KEY: 're_test_key',
    EMAIL_FROM: 'Watchdog <team@watchdog.example>',
    STRIPE_SECRET_KEY: 'sk_test_key',
    STRIPE_WEBHOOK_SECRET: 'whsec_test',
    STRIPE_PRICE_ID: 'price_test_usd3',
    ...overrides,
  };
}

export type SentEmail = { to: string[]; subject: string; text: string };

export type FakeEmail = EmailSender & { sent: SentEmail[] };

export function fakeEmail(): FakeEmail {
  const sent: SentEmail[] = [];
  return {
    sent,
    async send(msg) {
      sent.push({ ...msg, to: [...msg.to] });
    },
  };
}

export type FakeFetchCall = { input: unknown; init?: RequestInit };

export type FakeFetch = typeof fetch & {
  calls: FakeFetchCall[];
  handler: ((input: string) => Response) | null;
};

export function fakeFetch(handler: ((input: string) => Response) | null = null): FakeFetch {
  const calls: FakeFetchCall[] = [];
  const fn = ((input: unknown, init?: RequestInit) => {
    calls.push({ input, init });
    return Promise.resolve(fn.handler ? fn.handler(String(input)) : new Response('ok'));
  }) as FakeFetch;
  fn.calls = calls;
  fn.handler = handler;
  return fn;
}

export type FakeStripe = StripeLike & {
  checkoutParams: unknown[];
  portalParams: unknown[];
  events: StripeEvent[];
  constructError: Error | null;
};

export function fakeStripe(url = 'https://checkout.example/session'): FakeStripe {
  const checkoutParams: unknown[] = [];
  const portalParams: unknown[] = [];
  const stripe: FakeStripe = {
    checkoutParams,
    portalParams,
    events: [],
    constructError: null,
    checkout: {
      sessions: {
        async create(params: unknown) {
          checkoutParams.push(params);
          return { url };
        },
      },
    },
    billingPortal: {
      sessions: {
        async create(params: unknown) {
          portalParams.push(params);
          return { url: 'https://billing.example/portal' };
        },
      },
    },
    webhooks: {
      // Each verified webhook consumes the next queued fake event.
      async constructEventAsync() {
        if (stripe.constructError) throw stripe.constructError;
        const event = stripe.events.shift();
        if (!event) throw new Error('no fake event queued');
        return event;
      },
    },
  };
  return stripe;
}

export function fakeDeps(overrides: Partial<AppDeps> = {}): AppDeps {
  return {
    email: fakeEmail(),
    stripe: () => fakeStripe(),
    fetch: fakeFetch(),
    now: () => new Date('2026-12-16T12:00:00.000Z'),
    ...overrides,
  };
}
