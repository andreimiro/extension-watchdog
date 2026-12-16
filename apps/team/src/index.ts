import { Hono } from 'hono';
import type { Env } from './env';
import { authRoutes } from './routes/auth';
import type { EmailSender } from './lib/email';
import type { StripeLike } from './lib/stripe';
import { originGuard, requireAdmin, type AdminSession } from './lib/session';

/** Injectable collaborators so tests run against fakes (no network in CI). */
export type AppDeps = {
  email: EmailSender;
  stripe: (env: Env) => StripeLike;
  fetch: typeof fetch;
  now: () => Date;
};

export type AppEnv = {
  Bindings: Env;
  Variables: { deps: AppDeps; admin?: AdminSession };
};

export function createApp(deps: AppDeps) {
  const app = new Hono<AppEnv>();
  app.use('*', async (c, next) => {
    c.set('deps', deps);
    await next();
  });
  app.get('/health', (c) => c.text('ok'));

  app.use('/app/*', originGuard);
  app.use('/app/*', requireAdmin);
  app.get('/app', (c) => c.text('ok'));

  app.route('/', authRoutes);
  return app;
}
