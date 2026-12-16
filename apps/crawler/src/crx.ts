import { strFromU8, unzipSync } from 'fflate';

export type ManifestInfo = {
  version: string;
  permissions: string[];
  hostPermissions: string[];
};

export class CrxError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CrxError';
  }
}

/** Matches `<all_urls>` and scheme-prefixed host patterns, e.g. any scheme. */
const HOST_PERMISSION_RE = /^(\*|https?|wss?|ftp|file):\/\//;

function isHostPermission(entry: string): boolean {
  return entry === '<all_urls>' || HOST_PERMISSION_RE.test(entry);
}

function readUint32LE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset]! | (bytes[offset + 1]! << 8) | (bytes[offset + 2]! << 16) | (bytes[offset + 3]! << 24)) >>> 0
  );
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [];
}

export function extractManifest(crx: Uint8Array): ManifestInfo {
  if (crx.length < 16) throw new CrxError('Not a CRX file');
  // "Cr24" magic.
  if (crx[0] !== 0x43 || crx[1] !== 0x72 || crx[2] !== 0x32 || crx[3] !== 0x34) {
    throw new CrxError('Not a CRX file');
  }
  const version = readUint32LE(crx, 4);
  let zipStart: number;
  if (version === 3) {
    // CRX3: uint32 header length, then a protobuf header we can skip.
    zipStart = 12 + readUint32LE(crx, 8);
  } else if (version === 2) {
    // CRX2: uint32 public key length, uint32 signature length, both, then ZIP.
    zipStart = 16 + readUint32LE(crx, 8) + readUint32LE(crx, 12);
  } else {
    throw new CrxError(`Unsupported CRX version ${version}`);
  }
  if (zipStart <= 0 || zipStart >= crx.length) throw new CrxError('Not a CRX file');

  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(crx.subarray(zipStart), { filter: (file) => file.name === 'manifest.json' });
  } catch {
    throw new CrxError('Not a CRX file');
  }
  const manifestBytes = files['manifest.json'];
  if (!manifestBytes) throw new CrxError('manifest.json not found');

  let manifest: {
    version?: unknown;
    permissions?: unknown;
    host_permissions?: unknown;
    content_scripts?: unknown;
  };
  try {
    manifest = JSON.parse(strFromU8(manifestBytes)) as typeof manifest;
  } catch {
    throw new CrxError('manifest.json not found');
  }
  if (typeof manifest.version !== 'string') throw new CrxError('manifest.json not found');

  const permissions: string[] = [];
  const hostPermissions: string[] = [];
  for (const entry of stringArray(manifest.permissions)) {
    if (isHostPermission(entry)) hostPermissions.push(entry);
    else permissions.push(entry);
  }
  for (const entry of stringArray(manifest.host_permissions)) hostPermissions.push(entry);
  for (const contentScript of Array.isArray(manifest.content_scripts) ? manifest.content_scripts : []) {
    const matches = (contentScript as { matches?: unknown }).matches;
    for (const entry of stringArray(matches)) hostPermissions.push(entry);
  }

  return {
    version: manifest.version,
    permissions: [...new Set(permissions)].sort(),
    hostPermissions: [...new Set(hostPermissions)].sort(),
  };
}
