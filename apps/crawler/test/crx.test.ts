import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { CrxError, extractManifest } from '../src/crx';

function crx3(zip: Uint8Array): Uint8Array {
  // CRX3: magic, uint32 version 3, uint32 header length, header, ZIP.
  const header = new Uint8Array(4);
  const bytes = new Uint8Array(12 + header.length + zip.length);
  bytes.set([0x43, 0x72, 0x32, 0x34], 0);
  const view = new DataView(bytes.buffer);
  view.setUint32(4, 3, true);
  view.setUint32(8, header.length, true);
  bytes.set(header, 12);
  bytes.set(zip, 12 + header.length);
  return bytes;
}

function crx2(zip: Uint8Array): Uint8Array {
  // CRX2: magic, uint32 version 2, uint32 public key length, uint32 signature
  // length, public key, signature, ZIP.
  const publicKey = new Uint8Array(8);
  const signature = new Uint8Array(16);
  const bytes = new Uint8Array(16 + publicKey.length + signature.length + zip.length);
  bytes.set([0x43, 0x72, 0x32, 0x34], 0);
  const view = new DataView(bytes.buffer);
  view.setUint32(4, 2, true);
  view.setUint32(8, publicKey.length, true);
  view.setUint32(12, signature.length, true);
  bytes.set(publicKey, 16);
  bytes.set(signature, 16 + publicKey.length);
  bytes.set(zip, 16 + publicKey.length + signature.length);
  return bytes;
}

function zipOf(manifest: object): Uint8Array {
  return zipSync({ 'manifest.json': strToU8(JSON.stringify(manifest)) });
}

describe('extractManifest', () => {
  it('extracts an MV3 manifest', () => {
    const manifest = {
      version: '2.4.0',
      permissions: ['storage', 'cookies'],
      host_permissions: ['https://a.example/*'],
      content_scripts: [{ matches: ['<all_urls>'] }],
    };
    expect(extractManifest(crx3(zipOf(manifest)))).toEqual({
      version: '2.4.0',
      permissions: ['cookies', 'storage'],
      hostPermissions: ['<all_urls>', 'https://a.example/*'],
    });
  });

  it('splits MV2 host-like permissions out of permissions', () => {
    const manifest = { version: '1.0', permissions: ['tabs', 'http://*/*'] };
    expect(extractManifest(crx3(zipOf(manifest)))).toEqual({
      version: '1.0',
      permissions: ['tabs'],
      hostPermissions: ['http://*/*'],
    });
  });

  it('reads a CRX2 container', () => {
    const manifest = { version: '3.1.4', permissions: ['storage'], host_permissions: ['wss://b.example/*'] };
    expect(extractManifest(crx2(zipOf(manifest)))).toEqual({
      version: '3.1.4',
      permissions: ['storage'],
      hostPermissions: ['wss://b.example/*'],
    });
  });

  it('dedupes and sorts hosts from host_permissions and content_scripts', () => {
    const manifest = {
      version: '1.0',
      permissions: ['b', 'a', 'a'],
      host_permissions: ['https://c.example/*', 'https://c.example/*'],
      content_scripts: [{ matches: ['https://d.example/*', 'https://c.example/*'] }],
    };
    expect(extractManifest(crx3(zipOf(manifest)))).toEqual({
      version: '1.0',
      permissions: ['a', 'b'],
      hostPermissions: ['https://c.example/*', 'https://d.example/*'],
    });
  });

  it('throws CrxError "Not a CRX file" on bad magic', () => {
    const notCrx = new Uint8Array([1, 2, 3, 4, 0, 0, 0, 0, 0, 0, 0, 0, 5, 6, 7, 8, 9]);
    expect(() => extractManifest(notCrx)).toThrow(CrxError);
    expect(() => extractManifest(notCrx)).toThrow('Not a CRX file');
  });

  it('throws CrxError "manifest.json not found" when the ZIP has no manifest', () => {
    const zip = zipSync({ 'other.txt': strToU8('no manifest here') });
    expect(() => extractManifest(crx3(zip))).toThrow(CrxError);
    expect(() => extractManifest(crx3(zip))).toThrow('manifest.json not found');
  });
});
