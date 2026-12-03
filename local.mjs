import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { siteLocalOrigin, siteLocalPort, siteLocales, siteSections } from './site.mjs';

const root = new URL('./', import.meta.url);
const running = new Map();
let interrupted = false;

function start(label, command, args, env = process.env) {
  const child = spawn(command, args, { cwd: root, env, stdio: 'inherit' });
  let spawnError;
  child.once('error', (error) => { spawnError = error; });
  const done = new Promise((resolve) => {
    child.once('close', (code, signal) => {
      running.delete(child);
      const detail = spawnError?.message ?? (signal ? `received ${signal}` : `exited with status ${code}`);
      resolve(code === 0 ? undefined : new Error(`${label}: ${detail}`));
    });
  });
  running.set(child, done);
  return done;
}

function stopChildren() {
  for (const child of running.keys()) child.kill();
}

function interrupt(code) {
  interrupted = true;
  process.exitCode = code;
  stopChildren();
}

const onInterrupt = () => interrupt(130);
const onTerminate = () => interrupt(143);
process.on('SIGINT', onInterrupt);
process.on('SIGTERM', onTerminate);

let outputRoot;
try {
  const manifest = new URL(import.meta.resolve('astro/package.json'));
  const { bin } = JSON.parse(await readFile(manifest, 'utf8'));
  const astro = fileURLToPath(new URL(bin.astro, manifest));
  outputRoot = await mkdtemp(join(tmpdir(), 'rageofmages-local-'));

  const targets = siteSections.flatMap((section) => siteLocales.map((locale) => ({
    section,
    locale,
    label: `${section}/${locale}`,
    outDir: join(outputRoot, `${section}-${locale}`),
  })));

  for (const { section, locale, label, outDir } of targets) {
    if (interrupted) break;
    console.log(`Building ${label}`);
    const error = await start(`Build ${label}`, process.execPath, [astro, 'build', '--outDir', outDir], {
      ...process.env,
      SITE_SECTION: section,
      SITE_LOCALE: locale,
      SITE_LOCAL: '1',
    });
    if (error && !interrupted) throw error;
  }

  if (!interrupted) {
    console.log('\nStarting local sites. Press Ctrl-C to stop.');
    const servers = targets.map(({ section, locale, label, outDir }) => {
      const origin = siteLocalOrigin(locale, section);
      const port = String(siteLocalPort(locale, section));
      console.log(`${label}  ${origin}/`);
      return start(`Serve ${label} on port ${port}`, 'python3', [
        '-m', 'http.server', port, '--bind', new URL(origin).hostname, '--directory', outDir,
      ]);
    });
    const error = await Promise.race(servers);
    if (!interrupted) throw error ?? new Error('A local site stopped unexpectedly.');
  }
} catch (error) {
  if (!interrupted) {
    console.error(`Local preview failed: ${error.message}`);
    process.exitCode = 1;
  }
} finally {
  stopChildren();
  await Promise.all(running.values());
  if (outputRoot) await rm(outputRoot, { recursive: true, force: true });
  process.off('SIGINT', onInterrupt);
  process.off('SIGTERM', onTerminate);
}
