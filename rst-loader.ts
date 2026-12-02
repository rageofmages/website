import { execFile } from 'node:child_process';
import { glob, readFile } from 'node:fs/promises';
import { basename, dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import type { Loader } from 'astro/loaders';

const run = promisify(execFile);

// RST grid tables are easier to read and edit in source, especially with
// multiline cells. Convert in memory so contributors edit the original RST.
export function rstPages(base: string): Loader {
  return {
    name: 'rst-pages',
    async load({ config, logger, parseData, renderMarkdown, store, watcher }) {
      const root = fileURLToPath(config.root);
      const sourceRoot = resolve(root, base);

      function entryId(filePath: string) {
        const path = relative(sourceRoot, filePath);
        const filename = basename(path);
        if (isAbsolute(path) || path.startsWith(`..${sep}`) || filename !== filename.toLowerCase()) {
          return;
        }
        if (/\.(en|ru)\.rst$/.test(filename)) {
          return path.slice(0, -'.rst'.length).split(sep).join('/');
        }
      }

      async function loadEntry(id: string, filePath: string) {
        const rst = (await readFile(filePath, 'utf8')).trimStart();
        const title = /^([^\r\n]+)\r?\n=+(?:\r?\n|$)/.exec(rst);
        if (!title?.[1].trim()) {
          throw new Error(`${filePath} must start with a title underlined with equals signs.`);
        }

        const { stdout } = await run('pandoc', ['-f', 'rst', '-t', 'gfm', '--wrap=none', filePath], {
          cwd: dirname(filePath),
          maxBuffer: 8 * 1024 * 1024,
        }).catch((error: NodeJS.ErrnoException) => {
          if (error.code === 'ENOENT') {
            throw new Error('Install Pandoc and make it available on PATH to render RST pages.', { cause: error });
          }
          throw error;
        });

        const heading = /^# [^\n]+(?:\n+|$)/.exec(stdout);
        if (!heading) {
          throw new Error(`Pandoc did not render the title of ${filePath} as a level-one heading.`);
        }

        const body = stdout.slice(heading[0].length);
        const fileURL = pathToFileURL(filePath);
        const data = await parseData({ id, data: { title: title[1].trim() }, filePath });
        const rendered = await renderMarkdown(body, { fileURL });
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
      for await (const path of glob('**/*.{en,ru}.rst', {
        cwd: sourceRoot,
        exclude: ['**/node_modules/**', '**/dist/**'],
      })) {
        const filePath = resolve(sourceRoot, path);
        const id = entryId(filePath);
        if (id) {
          await loadEntry(id, filePath);
          stale.delete(id);
        }
      }
      stale.forEach((id) => store.delete(id));

      if (watcher) {
        watcher.add(sourceRoot);
        let pending = Promise.resolve();
        watcher.on('all', (event, filePath) => {
          if (event !== 'add' && event !== 'change' && event !== 'unlink') return;
          const id = entryId(filePath);
          if (!id) return;
          pending = pending.then(async () => {
            if (event === 'unlink') {
              store.delete(id);
            } else {
              await loadEntry(id, filePath);
            }
          }).catch((error: unknown) => logger.error(String(error)));
        });
      }
    },
  };
}
