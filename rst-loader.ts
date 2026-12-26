import { Buffer } from 'node:buffer';
import { execFile } from 'node:child_process';
import { glob, mkdir, readFile, stat } from 'node:fs/promises';
import { basename, dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import type { Loader } from 'astro/loaders';
import { characteristicsFilePattern, renderCharacteristics } from './characteristics';
import { prepareInlineCharacteristics } from './inline-characteristics';
import {
  contentRepos, contentReposFor, gameDirectories, mountRulesFor, publishedPathFor, sectionForRepo,
  siteLinkOrigin, siteLocales, siteSections,
} from './site.mjs';

const run = promisify(execFile);
const rstTitlePattern = /^([^\r\n]+)\r?\n=+(?:\r?\n|$)/;
const rstInlineHtmlPattern = /<span data-rst-(?:math|code)="((?:[0-9a-f]{2})+)"><\/span>/g;

interface SourceEntry {
  repo: string;
  sourcePath: string;
  filePath: string;
  locale: (typeof siteLocales)[number];
  publishedPath: string;
  id: string;
}

export function rstTitle(source: string, filePath: string): string {
  const title = rstTitlePattern.exec(source.trimStart())?.[1].trim();
  if (!title) throw new Error(`${filePath} must start with a title underlined with equals signs.`);
  return title;
}

function sourceEntry(repo: string, sourceRoot: string, filePath: string): SourceEntry | undefined {
  const path = relative(sourceRoot, filePath);
  const filename = basename(path);
  if (isAbsolute(path) || path === '..' || path.startsWith(`..${sep}`) || filename !== filename.toLowerCase()) {
    return;
  }
  const parts = path.split(sep);
  if (parts.includes('node_modules') || parts.includes('dist')) return;
  const suffix = /\.(en|ru)\.rst$/.exec(filename);
  if (!suffix) return;

  const locale = suffix[1] === 'ru' ? 'ru' : 'en';
  const sourcePath = parts.join('/');
  const stem = sourcePath.slice(0, -suffix[0].length);
  const route = stem === 'index' ? '/' : `/${stem.replace(/\/index$/, '')}/`;
  // Use the published URL for navigation and locale matching. Keep the original file for edits and assets.
  const publishedPath = publishedPathFor(repo, route);
  const id = `${publishedPath.slice(1)}index.${locale}`;
  return { repo, sourcePath, filePath, locale, publishedPath, id };
}

// RST grid tables are easier to read and edit in source, especially with
// multiline cells. Convert in memory so contributors edit the original RST.
export function rstPages(section: (typeof siteSections)[number]): Loader {
  return {
    name: 'rst-pages',
    async load({ config, logger, parseData, renderMarkdown, store, watcher }) {
      const root = fileURLToPath(config.root);
      const sourceRoots = contentReposFor(section).map((repo) => ({ repo, path: resolve(root, '..', repo) }));
      const linkFilter = resolve(root, 'rst-links.lua');
      const d2Filter = resolve(root, 'rst-d2.lua');
      const mathFilter = resolve(root, 'rst-math.lua');
      const yamlTableReader = resolve(root, 'rst-yaml-table.lua');
      const d2Assets = resolve(root, '.astro', 'd2');
      await mkdir(d2Assets, { recursive: true });
      // Share the mount rules with Pandoc so a game-specific link follows the same URL as its page.
      const linkRoutes = Object.fromEntries(siteLocales.map((locale) => [locale, JSON.stringify(
        Object.fromEntries(contentRepos.map((repo) => [repo, {
          origin: siteLinkOrigin(locale, sectionForRepo(repo)),
          rules: mountRulesFor(repo),
        }])),
      )]));
      const linkChapters = JSON.stringify(gameDirectories);
      const sourcesById = new Map<string, Map<string, SourceEntry>>();

      function record(entry: SourceEntry) {
        const sources = sourcesById.get(entry.id) ?? new Map<string, SourceEntry>();
        sources.set(entry.filePath, entry);
        sourcesById.set(entry.id, sources);
      }

      function uniqueEntry(id: string) {
        const sources = sourcesById.get(id);
        const entry = sources?.values().next().value;
        if (entry && sources && sources.size > 1) {
          const files = Array.from(sources.values(), ({ repo, sourcePath }) => `${repo}/${sourcePath}`);
          throw new Error(`Duplicate published page ${entry.publishedPath} (${entry.locale}): ${files.join(', ')}`);
        }
        return entry;
      }

      async function loadEntry({ id, filePath, locale, repo, sourcePath, publishedPath }: SourceEntry) {
        const source = await readFile(filePath, 'utf8');
        const title = rstTitle(source, filePath);
        const afterTitle = source.trimStart().replace(rstTitlePattern, '');
        const menu = /^(?:[ \t]*\r?\n)+\.\. menu: true[ \t]*(?:\r?\n|$)/.test(afterTitle);

        const sourceDirectory = dirname(filePath);
        const pandocOptions = {
          cwd: sourceDirectory,
          env: {
            ...process.env,
            RAGEOFMAGES_LINK_ROUTES: linkRoutes[locale],
            RAGEOFMAGES_LINK_CHAPTERS: linkChapters,
            RAGEOFMAGES_LINK_PAGE: publishedPath.split('/').map(encodeURIComponent).join('/'),
            RAGEOFMAGES_D2_ASSETS: relative(sourceDirectory, d2Assets).split(sep).join('/'),
          },
          maxBuffer: 8 * 1024 * 1024,
        };
        async function convertRst(reader: string, args: string[], source?: string): Promise<string> {
          const conversion = run('pandoc', [
            '-f', reader, '-t', 'gfm', '--wrap=none',
            '--lua-filter', linkFilter, '--lua-filter', d2Filter, '--lua-filter', mathFilter, ...args,
          ], pandocOptions);
          if (source !== undefined) conversion.child.stdin?.end(source);
          try {
            return (await conversion).stdout;
          } catch (error) {
            if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
              throw new Error('Install Pandoc and make it available on PATH to render RST pages.', { cause: error });
            }
            throw error;
          }
        }

        const prepared = prepareInlineCharacteristics(source, filePath);
        const markdown = prepared.sources.size
          ? await convertRst('rst', [], prepared.source)
          : await convertRst('rst', [filePath]);

        const heading = /^# [^\n]+(?:\n+|$)/.exec(markdown);
        if (!heading) {
          throw new Error(`Pandoc did not render the title of ${filePath} as a level-one heading.`);
        }

        const body = await renderCharacteristics(markdown.slice(heading[0].length), filePath, locale,
          (table) => convertRst(yamlTableReader, ['--sandbox'], JSON.stringify(table)), prepared.sources);
        const fileURL = pathToFileURL(filePath);
        const data = await parseData({
          id, data: { title, menu, sourceRepo: repo, sourcePath }, filePath,
        });
        const rendered = await renderMarkdown(body, { fileURL });
        rendered.html = rendered.html.replace(rstInlineHtmlPattern, (_, hex) => Buffer.from(hex, 'hex').toString('utf8'));
        store.set({
          id,
          data,
          body,
          rendered,
          assetImports: rendered.metadata?.imagePaths,
          filePath: relative(root, filePath).split(sep).join('/'),
        });
      }

      const stale = new Set(store.keys());
      for (const { repo, path: sourceRoot } of sourceRoots) {
        const directory = await stat(sourceRoot).catch((error: NodeJS.ErrnoException) => {
          if (error.code !== 'ENOENT') throw error;
        });
        if (!directory?.isDirectory()) throw new Error(`Missing ${repo} checkout at ${sourceRoot}.`);

        for await (const path of glob('**/*.{en,ru}.rst', {
          cwd: sourceRoot,
          exclude: ['**/node_modules/**', '**/dist/**'],
        })) {
          const entry = sourceEntry(repo, sourceRoot, resolve(sourceRoot, path));
          if (entry) record(entry);
        }
      }
      const entries = Array.from(sourcesById.keys(), uniqueEntry);
      for (const entry of entries) {
        if (!entry) continue;
        await loadEntry(entry);
        stale.delete(entry.id);
      }
      stale.forEach((id) => store.delete(id));

      if (watcher) {
        watcher.add(sourceRoots.map(({ path }) => path));
        const entryForPath = (filePath: string) =>
          sourceRoots.map(({ repo, path }) => sourceEntry(repo, path, filePath)).find(Boolean);
        let pending = Promise.resolve();
        watcher.on('all', (event, filePath) => {
          if (event !== 'add' && event !== 'change' && event !== 'unlink') return;
          const absolutePath = resolve(root, filePath);
          if (characteristicsFilePattern.test(basename(absolutePath))) {
            pending = pending.then(async () => {
              for (const locale of siteLocales) {
                const sibling = entryForPath(resolve(dirname(absolutePath), `index.${locale}.rst`));
                if (sibling && sourcesById.get(sibling.id)?.has(sibling.filePath)) await loadEntry(sibling);
              }
            }).catch((error: unknown) => logger.error(String(error)));
            return;
          }
          const entry = entryForPath(absolutePath);
          if (!entry) return;
          const { id } = entry;
          pending = pending.then(async () => {
            if (event === 'unlink') {
              sourcesById.get(id)?.delete(entry.filePath);
            } else {
              record(entry);
            }
            const remaining = uniqueEntry(id);
            if (remaining) {
              await loadEntry(remaining);
            } else {
              sourcesById.delete(id);
              store.delete(id);
            }
          }).catch((error: unknown) => logger.error(String(error)));
        });
      }
    },
  };
}
