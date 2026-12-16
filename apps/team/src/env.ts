/** Team plan environment: D1, the rate limiting binding and service secrets. */
export type Env = {
  DB: D1Database;
  RATE_LIMITER: RateLimiter;
  APP_ORIGIN: string;
  RESEND_API_KEY: string;
  EMAIL_FROM: string;
  STRIPE_SECRET_KEY: string;
  STRIPE_WEBHOOK_SECRET: string;
  STRIPE_PRICE_ID: string;
};

/** Workers Rate Limiting binding (10 requests per 60 seconds, see wrangler.toml). */
export type RateLimiter = {
  limit(input: { key: string }): Promise<{ success: boolean }>;
};

export const MAGIC_LINK_TTL_MINUTES = 15;
export const SESSION_TTL_DAYS = 30;
export const FREE_DEVICE_LIMIT = 3;
export const STALE_DEVICE_DAYS = 3;
export const MAX_REPORT_ITEMS = 500;
export const MAX_REPORT_BYTES = 1_048_576;
export const TRIAL_DAYS = 14;
export const SESSION_COOKIE = 'wd_session';
