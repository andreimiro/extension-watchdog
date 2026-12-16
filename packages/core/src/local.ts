import { z } from 'zod';

const isoDate = z.string().datetime({ offset: false });

export const LocalSnapshotSchema = z.object({
  id: z.string(),
  name: z.string(),
  version: z.string(),
  enabled: z.boolean(),
  installType: z.enum(['admin', 'development', 'normal', 'sideload', 'other']),
  mayDisable: z.boolean(),
  fromStore: z.boolean(),
  permissions: z.array(z.string()),
  hostPermissions: z.array(z.string()),
  seenAt: isoDate,
});

export const PermissionChangeSchema = z.object({
  extensionId: z.string(),
  fromVersion: z.string(),
  toVersion: z.string(),
  added: z.array(z.string()),
  addedHosts: z.array(z.string()),
  detectedAt: isoDate,
});

export type LocalSnapshot = z.infer<typeof LocalSnapshotSchema>;
export type PermissionChange = z.infer<typeof PermissionChangeSchema>;

function added(prev: readonly string[], next: readonly string[]): string[] {
  const before = new Set(prev);
  return [...new Set(next)].filter((item) => !before.has(item)).sort((a, b) => a.localeCompare(b));
}

export function diffPermissions(
  prev: LocalSnapshot,
  next: LocalSnapshot,
  detectedAt: string,
): PermissionChange | null {
  const addedPermissions = added(prev.permissions, next.permissions);
  const addedHosts = added(prev.hostPermissions, next.hostPermissions);
  if (addedPermissions.length === 0 && addedHosts.length === 0) return null;
  return {
    extensionId: next.id,
    fromVersion: prev.version,
    toVersion: next.version,
    added: addedPermissions,
    addedHosts,
    detectedAt,
  };
}
