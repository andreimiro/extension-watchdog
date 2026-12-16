import type { Env } from './env';

export type ListingResult =
  | { status: 'ok'; html: string }
  | { status: 'not_found' }
  | { status: 'error'; httpStatus: number | null; message: string };

export type CrxResult =
  | { status: 'ok'; bytes: Uint8Array }
  | { status: 'too_large' }
  | { status: 'error'; message: string };

const TIMEOUT_MS = 15_000;
export const MAX_CRX_BYTES = 30 * 1024 * 1024;

export function listingUrl(id: string): string {
  return `https://chromewebstore.google.com/detail/${id}`;
}

export function crxUrl(id: string, prodVersion: string): string {
  return `https://clients2.google.com/service/update2/crx?response=redirect&prodversion=${prodVersion}&acceptformat=crx2,crx3&x=id%3D${id}%26uc`;
}

function crawlerUserAgent(siteUrl: string): string {
  return `ExtensionWatchdogCrawler/1.0 (+${siteUrl}/methodology)`;
}

export async function fetchListing(
  id: string,
  env: Pick<Env, 'SITE_URL'>,
  fetchFn: typeof fetch,
): Promise<ListingResult> {
  try {
    const response = await fetchFn(listingUrl(id), {
      headers: { 'User-Agent': crawlerUserAgent(env.SITE_URL) },
      redirect: 'follow',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.status === 404) return { status: 'not_found' };
    if (!response.ok) {
      return { status: 'error', httpStatus: response.status, message: `store answered ${response.status}` };
    }
    return { status: 'ok', html: await response.text() };
  } catch (err) {
    return { status: 'error', httpStatus: null, message: err instanceof Error ? err.message : String(err) };
  }
}

export async function fetchCrx(
  id: string,
  env: Pick<Env, 'SITE_URL' | 'CRX_PRODVERSION'>,
  fetchFn: typeof fetch,
): Promise<CrxResult> {
  try {
    const response = await fetchFn(crxUrl(id, env.CRX_PRODVERSION), {
      headers: { 'User-Agent': crawlerUserAgent(env.SITE_URL) },
      redirect: 'follow',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) return { status: 'error', message: `crx server answered ${response.status}` };
    const contentLength = Number(response.headers.get('content-length'));
    if (Number.isFinite(contentLength) && contentLength > MAX_CRX_BYTES) return { status: 'too_large' };
    if (!response.body) return { status: 'error', message: 'crx response has no body' };

    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.length;
      if (total > MAX_CRX_BYTES) {
        await reader.cancel();
        return { status: 'too_large' };
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    return { status: 'ok', bytes };
  } catch (err) {
    return { status: 'error', message: err instanceof Error ? err.message : String(err) };
  }
}
