import { describe, it, expect } from 'vitest';
import {
  generateKeyPair,
  signFeed,
  verifyFeed,
  parseVerifiedFeed,
  FeedSignatureError,
} from '../src/index';
import sampleFeed from '../fixtures/feed.sample.json';

const bytes = new TextEncoder().encode(JSON.stringify(sampleFeed));

describe('feed signing', () => {
  it('round trip', async () => {
    const { privateKeyHex, publicKeyHex } = await generateKeyPair();
    const signature = await signFeed(bytes, privateKeyHex);
    expect(await verifyFeed(bytes, signature, publicKeyHex)).toBe(true);
  });

  it('tampered byte fails', async () => {
    const { privateKeyHex, publicKeyHex } = await generateKeyPair();
    const signature = await signFeed(bytes, privateKeyHex);
    const tampered = new Uint8Array(bytes);
    tampered[10] = (tampered[10]! + 1) % 256;
    expect(await verifyFeed(tampered, signature, publicKeyHex)).toBe(false);
  });

  it('wrong key fails, and accepts any key in a rotation list', async () => {
    const right = await generateKeyPair();
    const other = await generateKeyPair();
    const signature = await signFeed(bytes, right.privateKeyHex);
    expect(await verifyFeed(bytes, signature, other.publicKeyHex)).toBe(false);
    expect(await verifyFeed(bytes, signature, [other.publicKeyHex, right.publicKeyHex])).toBe(true);
  });

  it('malformed signature returns false', async () => {
    const { publicKeyHex } = await generateKeyPair();
    await expect(verifyFeed(bytes, 'not-base64!!', publicKeyHex)).resolves.toBe(false);
    await expect(verifyFeed(bytes, '', publicKeyHex)).resolves.toBe(false);
  });

  it('parseVerifiedFeed throws FeedSignatureError on bad signature', async () => {
    const { privateKeyHex, publicKeyHex } = await generateKeyPair();
    const other = await generateKeyPair();
    const signature = await signFeed(bytes, privateKeyHex);
    await expect(parseVerifiedFeed(bytes, signature, other.publicKeyHex)).rejects.toThrow(FeedSignatureError);
    await expect(parseVerifiedFeed(bytes, signature, other.publicKeyHex)).rejects.toThrow(
      'Feed signature verification failed',
    );
    const feed = await parseVerifiedFeed(bytes, signature, publicKeyHex);
    expect(feed.entries.length).toBe(3);
  });
});
