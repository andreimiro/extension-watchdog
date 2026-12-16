import { Hono } from 'hono';
import type { Env } from './env';
import type { EmailSender } from './lib/email';
import type { StripeLike } from './lib/stripe';

/** Injectable collaborators so tests run against fakes (no network in CI). */
export type AppDeps = {
  email: EmailSender;
  stripe: (env: Env) => StripeLike;
  fetch: typeof fetch;
  now: () => Date;
};

export type AppEnv = { Bindings: Env; Variables: { deps: AppDeps } };

export function createApp(deps: AppDeps) {
  const app = new Hono<AppEnv>();
  app.use('*', async (c, next) => {
    c.set('deps', deps);
    await next();
  });
  app.get('/health', (c) => c.text('ok'));
  return app;
}
