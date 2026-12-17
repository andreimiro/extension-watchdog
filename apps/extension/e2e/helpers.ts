import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdir, writeFile } from 'node:fs/promises';
import { createHash, generateKeyPairSync } from 'node:crypto';
import { join } from 'node:path';
import { signFeed, type Feed } from '@watchdog/core';

export type FixtureExtension = { id: string; dir: string };

/**
 * Chrome derives an unpacked extension id from the SHA-256 of the DER public
 * key, keeping the first 16 bytes and mapping each hex digit 0-f to a-p.
 */
export function extensionIdFromPublicKey(derPublicKey: Buffer): string {
  const hash = createHash('sha256').update(derPublicKey).digest('hex').slice(0, 32);
  return hash.replace(/[0-9a-f]/g, (digit) => 'abcdefghijklmnop'[Number.parseInt(digit, 16)]!);
}

export async function makeFixtureExtension(dir: string, name: string): Promise<FixtureExtension> {
  const { publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const der = publicKey.export({ type: 'spki', format: 'der' }) as Buffer;
  const id = extensionIdFromPublicKey(der);
  const manifest = {
    manifest_version: 3,
    name,
    version: '1.0.0',
    key: der.toString('base64'),
  };
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  return { id, dir };
}

export type FeedServer = {
  url: string;
  /** Every request path this server has served, in arrival order. */
  paths(): string[];
  close(): Promise<void>;
};

export async function serveFeed(port: number, feed: Feed, privateKeyHex: string): Promise<FeedServer> {
  const bytes = new TextEncoder().encode(JSON.stringify(feed));
  const signature = await signFeed(bytes, privateKeyHex);
  const served: string[] = [];
  const server = createServer((request, response) => {
    served.push(request.url ?? '(no url)');
    const headers = { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' };
    if (request.url === '/v1/feed.json') {
      response.writeHead(200, headers);
      response.end(Buffer.from(bytes));
    } else if (request.url === '/v1/feed.json.sig') {
      response.writeHead(200, { ...headers, 'Content-Type': 'text/plain' });
      response.end(signature);
    } else {
      response.writeHead(404, headers);
      response.end('not found');
    }
  });
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve));
  const address = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${address.port}`,
    paths: () => [...served],
    close: () =>
      new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve()))),
  };
}

export async function serveBrokenFeed(port: number): Promise<FeedServer> {
  const served: string[] = [];
  const server = createServer((request, response) => {
    served.push(request.url ?? '(no url)');
    const headers = { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' };
    if (request.url === '/v1/feed.json') {
      response.writeHead(200, headers);
      response.end('{"schemaVersion":1,"generatedAt":"2026-12-10T03:00:00.000Z","entries":[],"incidents":[]}');
    } else if (request.url === '/v1/feed.json.sig') {
      response.writeHead(200, { ...headers, 'Content-Type': 'text/plain' });
      response.end('AAAA');
    } else {
      response.writeHead(404, headers);
      response.end('not found');
    }
  });
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve));
  const address = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${address.port}`,
    paths: () => [...served],
    close: () =>
      new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve()))),
  };
}
