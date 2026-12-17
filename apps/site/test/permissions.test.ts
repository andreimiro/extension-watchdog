import { describe, expect, it } from 'vitest';

import { isHostPattern, permissionIcon } from '../src/lib/permissions';

describe('permission icon mapping', () => {
  it('gives each Chrome permission type a fitting icon', () => {
    expect(permissionIcon('storage')).toBe('database');
    expect(permissionIcon('cookies')).toBe('cookie');
    expect(permissionIcon('tabs')).toBe('app-window');
    expect(permissionIcon('activeTab')).toBe('mouse-pointer-click');
    expect(permissionIcon('alarms')).toBe('clock');
    expect(permissionIcon('notifications')).toBe('bell');
    expect(permissionIcon('management')).toBe('puzzle');
    expect(permissionIcon('sidePanel')).toBe('panel-right');
    expect(permissionIcon('scripting')).toBe('code');
  });

  it('marks host patterns so they can be drawn with the globe icon', () => {
    expect(isHostPattern('<all_urls>')).toBe(true);
    expect(isHostPattern('*://*/*')).toBe(true);
    expect(isHostPattern('https://example.com/*')).toBe(true);
    expect(isHostPattern('storage')).toBe(false);
    expect(permissionIcon('*://*/*')).toBe('globe');
  });

  it('falls back to the generic code icon for unknown permissions', () => {
    expect(permissionIcon('desktopCapture')).toBe('code');
    expect(permissionIcon('')).toBe('code');
  });
});
