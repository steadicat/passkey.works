// @ts-check
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://passkey.works',
  trailingSlash: 'never',
  build: { format: 'file' },
});
