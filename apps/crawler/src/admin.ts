import { EXTENSION_ID_RE, IncidentSchema } from '@watchdog/core';
import type { Env } from './env';
import { publish } from './publish';

function constantTimeEquals(a: string, b: string): boolean {
  // Workers have no crypto.timingSafeEqual, so compare every byte over the
  // combined length: the loop time does not depend on where strings diverge.
  const aBytes = new TextEncoder().encode(a);
  const bBytes = new TextEncoder().encode(b);
  const length = Math.max(aBytes.length, bBytes.length);
  let diff = aBytes.length === bBytes.length ? 0 : 1;
  for (let i = 0; i < length; i++) {
    diff |= (aBytes[i] ?? 0) ^ (bBytes[i] ?? 0);
  }
  return diff === 0;
}

function unauthorized(): Response {
  return Response.json({ error: 'Unauthorized' }, { status: 401 });
}

async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

export async function handleAdmin(request: Request, env: Env): Promise<Response> {
  if (request.method !== 'POST') {
    return Response.json({ error: 'Method not allowed' }, { status: 405 });
  }
  const header = request.headers.get('authorization') ?? '';
  if (!header.startsWith('Bearer ')) return unauthorized();
  if (!constantTimeEquals(header.slice('Bearer '.length), env.ADMIN_TOKEN)) return unauthorized();

  const url = new URL(request.url);
  const body = await readJson(request);

  if (url.pathname === '/admin/track') {
    const ids = (body as { ids?: unknown } | null)?.ids;
    if (!Array.isArray(ids) || ids.length === 0 || !ids.every((id) => typeof id === 'string')) {
      return Response.json({ error: 'Expected {ids: string[]}' }, { status: 400 });
    }
    for (const id of ids) {
      if (!EXTENSION_ID_RE.test(id as string)) {
        return Response.json({ error: `Invalid extension id: ${String(id)}` }, { status: 400 });
      }
    }
    const nowIso = new Date().toISOString();
    const statements = (ids as string[]).map((id) =>
      env.DB.prepare('INSERT OR IGNORE INTO tracked (id, added_at) VALUES (?, ?)').bind(id, nowIso),
    );
    const results = await env.DB.batch(statements);
    const added = results.reduce((sum, result) => sum + (result.meta.changes ?? 0), 0);
    return Response.json({ added });
  }

  if (url.pathname === '/admin/incidents') {
    const parsed = IncidentSchema.safeParse(body);
    if (!parsed.success) {
      const message = parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ');
      return Response.json({ error: message }, { status: 400 });
    }
    const incident = parsed.data;
    await env.DB.prepare(
      `INSERT INTO incidents (id, published_at, data) VALUES (?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET published_at = excluded.published_at, data = excluded.data`,
    )
      .bind(incident.id, incident.publishedAt, JSON.stringify(incident))
      .run();
    // An incident should reach users within about an hour (the feed cache
    // max-age), so publishing immediately is part of the contract.
    await publish(env, { fetch: globalThis.fetch, now: new Date() });
    return Response.json({ ok: true });
  }

  if (url.pathname === '/admin/publish') {
    const result = await publish(env, { fetch: globalThis.fetch, now: new Date() });
    return Response.json(result);
  }

  return Response.json({ error: 'Not found' }, { status: 404 });
}
