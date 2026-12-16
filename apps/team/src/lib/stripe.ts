import Stripe from 'stripe';
import type { Env } from '../env';

/**
 * The Stripe surface the team worker uses. Tests inject a fake; the worker
 * wires `getStripe`.
 */
export type StripeLike = {
  checkout: {
    sessions: {
      create(params: unknown): Promise<{ url: string }>;
    };
  };
  billingPortal: {
    sessions: {
      create(params: unknown): Promise<{ url: string }>;
    };
  };
  webhooks: {
    constructEventAsync(body: string, signature: string, secret: string): Promise<StripeEvent>;
  };
};

export type StripeEvent = {
  id: string;
  type: string;
  data: {
    object: {
      status?: string;
      /** Older Stripe API versions put the seat quantity at the top level. */
      quantity?: number;
      /** Modern Stripe API versions put it on the first line item. */
      items?: { data: Array<{ quantity?: number }> };
      customer?: string;
      id?: string;
      metadata?: Record<string, string>;
    };
  };
};

/** Real Stripe client on the Workers fetch HTTP client (api.stripe.com docs:
 *  use createFetchHttpClient; webhook verification uses constructEventAsync). */
export function getStripe(env: Env): StripeLike {
  const stripe = new Stripe(env.STRIPE_SECRET_KEY, {
    httpClient: Stripe.createFetchHttpClient(),
  });
  return {
    checkout: {
      sessions: {
        create: (params: unknown) =>
          stripe.checkout.sessions.create(params as Stripe.Checkout.SessionCreateParams) as Promise<{
            url: string;
          }>,
      },
    },
    billingPortal: {
      sessions: {
        create: (params: unknown) =>
          stripe.billingPortal.sessions.create(
            params as Stripe.BillingPortal.SessionCreateParams,
          ) as Promise<{ url: string }>,
      },
    },
    webhooks: {
      constructEventAsync: (body: string, signature: string, secret: string) =>
        stripe.webhooks.constructEventAsync(body, signature, secret) as unknown as Promise<StripeEvent>,
    },
  };
}
