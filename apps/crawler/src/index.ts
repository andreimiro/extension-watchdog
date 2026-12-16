import { handleAdmin } from './admin';
import { crawlBatch } from './crawl';
import type { Env } from './env';
import { publish } from './publish';

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/health') {
      return Response.json({ ok: true });
    }
    if (url.pathname.startsWith('/admin/')) {
      return handleAdmin(request, env);
    }
    return new Response('Not found', { status: 404 });
  },

  async scheduled(event: ScheduledEvent, env: Env): Promise<void> {
    if (event.cron === '0 3 * * *') {
      await publish(env, { fetch: globalThis.fetch, now: new Date() });
      return;
    }
    const stats = await crawlBatch(env, { fetch: globalThis.fetch, now: new Date() });
    // Per-batch error counts for `wrangler tail` (FR-C7).
    if (stats.errors > 0) {
      console.log(JSON.stringify({ cron: event.cron, ...stats }));
    }
  },
};
