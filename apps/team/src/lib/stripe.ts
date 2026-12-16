/**
 * The Stripe surface the team worker uses. Tests inject a fake; the worker
 * wires `getStripe` (Tasks 8).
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
      quantity?: number;
      customer?: string;
      id?: string;
      metadata?: Record<string, string>;
    };
  };
};
