import { env as cfEnv } from 'cloudflare:test';
import type { AppDeps } from '../src/index';
import type { Env } from '../src/env';
import type { EmailSender } from '../src/lib/email';
import type { StripeEvent, StripeLike } from '../src/lib/stripe';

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

export type FakeFetchCall = { input: string | URL | Request; init?: RequestInit };

export type FakeFetch = typeof fetch & { calls: FakeFetchCall[] };

export function fakeFetch(handler?: (input: string) => Response): FakeFetch {
  const calls: FakeFetchCall[] = [];
  const fn = ((input: any, init?: any) => {
    calls.push({ input, init });
    return Promise.resolve(handler ? handler(String(input)) : new Response('ok'));
  }) as FakeFetch;
  fn.calls = calls;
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
  const events: StripeEvent[] = [];
  const constructError: Error | null = null;
  return {
    checkoutParams,
    portalParams,
    events,
    constructError,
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
      async constructEventAsync() {
        if (constructError) throw constructError;
        return events[0] as StripeEvent;
      },
    },
  };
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
