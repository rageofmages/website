import { satteri } from '@astrojs/markdown-satteri';
import { defineConfig } from 'astro/config';
import { hyphenateLinks } from './hyphenate-links.mjs';
import { siteLocale, siteOrigin, siteSection } from './site.mjs';

const grammarUrl = 'https://raw.githubusercontent.com/rageofmages/scripting/refs/heads/master/rageofmages.tmLanguage.json';
const grammarResponse = await fetch(grammarUrl, { signal: AbortSignal.timeout(10_000) });
if (!grammarResponse.ok) {
  throw new Error(`Could not load the Rage of Mages grammar from ${grammarUrl} (HTTP ${grammarResponse.status}).`);
}
const scriptingGrammar = await grammarResponse.json();

export default defineConfig({
  srcDir: '.',
  output: 'static',
  site: siteOrigin(siteLocale, siteSection),
  trailingSlash: 'always',
  markdown: {
    processor: satteri({ hastPlugins: [hyphenateLinks] }),
    shikiConfig: {
      langs: ['python', scriptingGrammar],
    },
  },
});
