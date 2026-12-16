import { STORE_UPDATE_URL, type LocalSnapshot } from '@watchdog/core';

export type ManagementInfo = {
  id: string;
  name: string;
  version: string;
  enabled: boolean;
  type: string;
  installType: string;
  updateUrl?: string;
  permissions: string[];
  hostPermissions: string[];
  mayDisable: boolean;
};

const INSTALL_TYPES = ['admin', 'development', 'normal', 'sideload'] as const;
type InstallType = LocalSnapshot['installType'];

function installType(value: string): InstallType {
  return (INSTALL_TYPES as readonly string[]).includes(value) ? (value as InstallType) : 'other';
}

/** A store install has the Chrome Web Store update URL, so a lookalike host must not match. */
function isFromStore(updateUrl: string | undefined): boolean {
  if (!updateUrl) return false;
  return updateUrl === STORE_UPDATE_URL || updateUrl.startsWith(`${STORE_UPDATE_URL}?`);
}

export function toLocalSnapshot(info: ManagementInfo, seenAt: string): LocalSnapshot {
  return {
    id: info.id,
    name: info.name,
    version: info.version,
    enabled: info.enabled,
    installType: installType(info.installType),
    mayDisable: info.mayDisable,
    fromStore: isFromStore(info.updateUrl),
    permissions: [...info.permissions],
    hostPermissions: [...info.hostPermissions],
    seenAt,
  };
}

const TRACKED_TYPES = new Set(['extension']);

export async function readInventory(
  getAll: () => Promise<ManagementInfo[]>,
  selfId: string,
  seenAt: string,
): Promise<LocalSnapshot[]> {
  const all = await getAll();
  return all
    .filter((info) => info.id !== selfId && TRACKED_TYPES.has(info.type))
    .map((info) => toLocalSnapshot(info, seenAt))
    .sort((a, b) => a.name.localeCompare(b.name));
}
