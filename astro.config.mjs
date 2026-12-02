import { defineConfig } from 'astro/config';
import { siteLocale, siteOrigin, siteSection } from './site.mjs';

export default defineConfig({
  srcDir: '.',
  output: 'static',
  site: siteOrigin(siteLocale, siteSection),
  trailingSlash: 'always',
});
