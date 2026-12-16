import { crawlBatch } from './crawl';
import type { Env } from './env';

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/health') {
      return Response.json({ ok: true });
    }
    return new Response('Not found', { status: 404 });
  },

  async scheduled(event: ScheduledEvent, env: Env): Promise<void> {
    if (event.cron === '0 3 * * *') return; // publish cron lands with the publisher
    await crawlBatch(env, { fetch: globalThis.fetch, now: new Date() });
  },
};
