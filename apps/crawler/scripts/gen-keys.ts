// usage: node scripts/gen-keys.ts
// Prints an Ed25519 key pair for the feed signing secret, in the same format
// @watchdog/core expects: 32-byte private key and public key as hex. Store the
// private key as the worker's FEED_PRIVATE_KEY secret; the public key is
// embedded in the extension at build time.
import { getPublicKeyAsync, utils } from '@noble/ed25519';

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

const privateKey = utils.randomPrivateKey();
const publicKey = await getPublicKeyAsync(privateKey);
console.log(JSON.stringify({ privateKeyHex: toHex(privateKey), publicKeyHex: toHex(publicKey) }));

