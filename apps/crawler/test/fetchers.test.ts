import { describe, expect, it } from 'vitest';
import type { Env } from '../src/env';
import { fetchCrx, fetchListing } from '../src/fetchers';

const listingEnv: Pick<Env, 'SITE_URL'> = { SITE_URL: 'https://watchdog.example' };
const crxEnv: Pick<Env, 'SITE_URL' | 'CRX_PRODVERSION'> = { ...listingEnv, CRX_PRODVERSION: '143.0' };
const ID = 'aaaaaaaaaaaaaaaaaaaaaaaa';

function responseOf(body: BodyInit, status: number, headers?: Record<string, string>): Response {
  return new Response(body, { status, headers });
}

describe('fetchListing', () => {
  it('requests the exact listing URL with the crawler user agent', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const fetchFn = (async (url: unknown, init?: RequestInit) => {
      calls.push({ url: String(url), init: init ?? {} });
      return responseOf('<html></html>', 200);
    }) as unknown as typeof fetch;
    const result = await fetchListing(ID, listingEnv, fetchFn);
    expect(result).toEqual({ status: 'ok', html: '<html></html>' });
    expect(calls[0]!.url).toBe(`https://chromewebstore.google.com/detail/${ID}`);
    expect(calls[0]!.init.headers).toEqual({
      'User-Agent': 'ExtensionWatchdogCrawler/1.0 (+https://watchdog.example/methodology)',
    });
  });

  it('maps 404 to not_found', async () => {
    const fetchFn = (async () => responseOf('gone', 404)) as unknown as typeof fetch;
    expect(await fetchListing(ID, listingEnv, fetchFn)).toEqual({ status: 'not_found' });
  });

  it('maps 503 to error with the http status', async () => {
    const fetchFn = (async () => responseOf('busy', 503)) as unknown as typeof fetch;
    expect(await fetchListing(ID, listingEnv, fetchFn)).toEqual({
      status: 'error',
      httpStatus: 503,
      message: 'store answered 503',
    });
  });

  it('maps a thrown fetch to error with a null http status', async () => {
    const fetchFn = (async () => {
      throw new Error('boom');
    }) as unknown as typeof fetch;
    expect(await fetchListing(ID, listingEnv, fetchFn)).toEqual({
      status: 'error',
      httpStatus: null,
      message: 'boom',
    });
  });
});

describe('fetchCrx', () => {
  it('requests the exact CRX URL with the crawler user agent', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const fetchFn = (async (url: unknown, init?: RequestInit) => {
      calls.push({ url: String(url), init: init ?? {} });
      return responseOf(new Uint8Array([1, 2, 3]), 200);
    }) as unknown as typeof fetch;
    const result = await fetchCrx(ID, crxEnv, fetchFn);
    expect(result).toEqual({ status: 'ok', bytes: new Uint8Array([1, 2, 3]) });
    expect(calls[0]!.url).toBe(
      'https://clients2.google.com/service/update2/crx?response=redirect&prodversion=143.0&acceptformat=crx2,crx3&x=id%3Daaaaaaaaaaaaaaaaaaaaaaaa%26uc',
    );
    expect(calls[0]!.init.headers).toEqual({
      'User-Agent': 'ExtensionWatchdogCrawler/1.0 (+https://watchdog.example/methodology)',
    });
  });

  it('rejects a Content-Length over 30 MB without reading the body', async () => {
    let bodyRead = false;
    const bigBody = new Uint8Array(10);
    const fetchFn = (async () => {
      const response = responseOf(bigBody, 200, { 'content-length': '40000000' });
      const originalText = response.text.bind(response);
      response.text = async () => {
        bodyRead = true;
        return originalText();
      };
      return response;
    }) as unknown as typeof fetch;
    expect(await fetchCrx(ID, crxEnv, fetchFn)).toEqual({ status: 'too_large' });
    expect(bodyRead).toBe(false);
  });

  it('maps a non-2xx answer to error', async () => {
    const fetchFn = (async () => responseOf('', 500)) as unknown as typeof fetch;
    expect(await fetchCrx(ID, crxEnv, fetchFn)).toEqual({
      status: 'error',
      message: 'crx server answered 500',
    });
  });

  it('maps a thrown fetch to error', async () => {
    const fetchFn = (async () => {
      throw new Error('net down');
    }) as unknown as typeof fetch;
    expect(await fetchCrx(ID, crxEnv, fetchFn)).toEqual({ status: 'error', message: 'net down' });
  });
});
