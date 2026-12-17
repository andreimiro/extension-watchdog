import type { IconName } from '@watchdog/brand';

/** One icon per Chrome permission type (design-system section 6 icon set). */
const PERMISSION_ICONS: Record<string, IconName> = {
  storage: 'database',
  cookies: 'cookie',
  tabs: 'app-window',
  activeTab: 'mouse-pointer-click',
  alarms: 'clock',
  notifications: 'bell',
  management: 'puzzle',
  sidePanel: 'panel-right',
  scripting: 'code',
};

/** Host patterns (not named permissions) all get the globe icon. */
const HOST_PATTERN = /^(\*|https?|file|ftp|wss?):/;

export function isHostPattern(permission: string): boolean {
  return permission.startsWith('<') || HOST_PATTERN.test(permission);
}

export function permissionIcon(permission: string): IconName {
  if (isHostPattern(permission)) return 'globe';
  return PERMISSION_ICONS[permission] ?? 'code';
}
