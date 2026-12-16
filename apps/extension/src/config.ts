export type AppConfig = {
  feedBaseUrl: string;
  feedPublicKeys: string[];
  supportEmail: string;
  /** Team worker origin; empty when this build has team mode compiled off. */
  teamApiBase: string;
};

function required(env: Record<string, string | undefined>, name: string): string {
  const value = env[name]?.trim();
  if (!value) throw new Error(`Missing ${name}`);
  return value;
}

export function readConfig(env: Record<string, string | undefined>): AppConfig {
  const feedBaseUrl = required(env, 'WXT_FEED_BASE_URL').replace(/\/+$/, '');
  const feedPublicKeys = required(env, 'WXT_FEED_PUBLIC_KEYS')
    .split(',')
    .map((key) => key.trim())
    .filter((key) => key.length > 0);
  const supportEmail = required(env, 'WXT_SUPPORT_EMAIL');
  const teamApiBase = (env.WXT_TEAM_API_BASE ?? '').trim().replace(/\/+$/, '');
  return { feedBaseUrl, feedPublicKeys, supportEmail, teamApiBase };
}

/** The build-time configuration, baked into the bundle by WXT. */
export function appConfig(): AppConfig {
  return readConfig(import.meta.env as Record<string, string | undefined>);
}

export function buildManifest(): Record<string, unknown> {
  return {
    name: 'Extension Watchdog',
    minimum_chrome_version: '120',
    permissions: ['management', 'storage', 'alarms', 'notifications', 'sidePanel'],
    storage: { managed_schema: 'managed_schema.json' },
    action: { default_title: 'Extension Watchdog' },
  };
}
