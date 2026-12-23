import { Hono } from 'hono';
import type { Env } from './env';
import { apiRoutes } from './routes/api';
import { appRoutes } from './routes/app';
import { authRoutes } from './routes/auth';
import { billingRoutes } from './routes/billing';
import { webhookRoutes } from './routes/webhooks';
import { resendSender, type EmailSender } from './lib/email';
import { sendMonthlyReports } from './lib/monthly';
import { originGuard, purgeExpired, requireAdmin, type AdminSession } from './lib/session';
import { getStripe, type StripeLike } from './lib/stripe';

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

  // The device-facing API authenticates with an Authorization header, not
  // cookies, so it answers open CORS preflights instead of an Origin check.
  app.use('/api/*', async (c, next) => {
    c.header('Access-Control-Allow-Origin', '*');
    c.header('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    c.header('Access-Control-Allow-Methods', 'POST, OPTIONS');
    if (c.req.method === 'OPTIONS') return c.body(null, 204);
    await next();
  });

  app.use('/app/*', originGuard);
  app.use('/app/*', requireAdmin);
  app.route('/app', appRoutes);
  app.route('/app/billing', billingRoutes);

  // Logout changes state with the session cookie, so it gets the same
  // Origin guard as /app (a foreign page must not be able to log you out).
  app.use('/logout', originGuard);

  app.route('/', webhookRoutes);
  app.route('/', apiRoutes);
  app.route('/', authRoutes);
  return app;
}

function prodDeps(env: Env): AppDeps {
  return {
    email: resendSender(env, fetch),
    stripe: (stripeEnv: Env) => getStripe(stripeEnv),
    fetch,
    now: () => new Date(),
  };
}

/** Cron body: purge expired auth rows, then send the monthly reports. */
export async function runScheduled(env: Env, deps: AppDeps): Promise<void> {
  await purgeExpired(env.DB, deps.now());
  await sendMonthlyReports(env, deps);
}

export default {
  fetch: (request: Request, env: Env) => createApp(prodDeps(env)).fetch(request, env),
  // Monthly report on the 1st at 08:00 UTC (cron configured in wrangler.toml),
  // preceded by a purge of expired sessions and used or expired magic links.
  scheduled: (_event: ScheduledEvent, env: Env) => runScheduled(env, prodDeps(env)),
};
