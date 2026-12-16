import type { Env } from '../src/env';

declare module 'cloudflare:test' {
  interface ProvidedEnv extends Env {
    /** Migration list injected by vitest.config.ts, applied in the setup file. */
    TEST_MIGRATIONS: D1Migration[];
  }
}
