import { defineConfig } from 'wxt';
import preact from '@preact/preset-vite';
import { buildManifest } from './src/config';

export default defineConfig({
  manifest: buildManifest(),
  vite: () => ({
    plugins: [preact()],
  }),
});
