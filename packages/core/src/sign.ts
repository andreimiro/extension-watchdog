import * as ed from '@noble/ed25519';
import { parseFeed, type Feed } from './feed';

export class FeedSignatureError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FeedSignatureError';
  }
}

function hexToBytes(hex: string): Uint8Array {
  if (hex.length % 2 !== 0 || !/^[0-9a-f]*$/i.test(hex)) {
    throw new Error('Invalid hex string');
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

export async function generateKeyPair(): Promise<{ privateKeyHex: string; publicKeyHex: string }> {
  const privateKey = ed.utils.randomPrivateKey();
  const publicKey = await ed.getPublicKeyAsync(privateKey);
  return { privateKeyHex: bytesToHex(privateKey), publicKeyHex: bytesToHex(publicKey) };
}

export async function signFeed(bytes: Uint8Array, privateKeyHex: string): Promise<string> {
  const signature = await ed.signAsync(bytes, hexToBytes(privateKeyHex));
  return bytesToBase64(signature);
}

/** True if any of the given keys verifies, so a rotation list can span old and new keys. */
export async function verifyFeed(
  bytes: Uint8Array,
  signatureB64: string,
  publicKeyHexes: string | readonly string[],
): Promise<boolean> {
  const keys = typeof publicKeyHexes === 'string' ? [publicKeyHexes] : publicKeyHexes;
  let signature: Uint8Array;
  try {
    signature = base64ToBytes(signatureB64);
  } catch {
    return false;
  }
  for (const key of keys) {
    try {
      if (await ed.verifyAsync(signature, bytes, hexToBytes(key))) return true;
    } catch {
      // A malformed key or signature must not crash the caller; try the next key.
    }
  }
  return false;
}

export async function parseVerifiedFeed(
  bytes: Uint8Array,
  signatureB64: string,
  publicKeyHexes: string | readonly string[],
): Promise<Feed> {
  if (!(await verifyFeed(bytes, signatureB64, publicKeyHexes))) {
    throw new FeedSignatureError('Feed signature verification failed');
  }
  const json: unknown = JSON.parse(new TextDecoder().decode(bytes));
  return parseFeed(json);
}
