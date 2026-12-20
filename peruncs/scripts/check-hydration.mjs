// Standalone Playwright SSR hydration check for all PerunCS component fixtures.
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium, firefox, webkit } from 'playwright';
import { compareStrings, defaultRepoRoot, loadReleaseConfig } from './release-config.mjs';

const BROWSER_TYPES = { chromium, firefox, webkit };

const MIME = {
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.map': 'application/json; charset=utf-8',
  '.d.ts': 'text/plain; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.gif': 'image/gif',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
};

function withTimeout(promise, ms, label) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms} ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function startStaticServer(cdnDir, pagesBySlug) {
  return new Promise(resolve => {
    const server = createServer((req, res) => {
      try {
        const url = new URL(req.url ?? '/', 'http://127.0.0.1');
        if (url.pathname === '/favicon.ico') {
          res.writeHead(204);
          res.end();
          return;
        }
        const fixtureMatch = url.pathname.match(/^\/__fixture\/([^/]+)\/$/);
        if (fixtureMatch) {
          const html = pagesBySlug.get(decodeURIComponent(fixtureMatch[1]));
          if (!html) {
            res.writeHead(404);
            res.end('Not found');
            return;
          }
          res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
          res.end(html);
          return;
        }
        if (url.pathname.startsWith('/dist-cdn/')) {
          const rel = decodeURIComponent(url.pathname.slice('/dist-cdn/'.length));
          const file = path.resolve(cdnDir, rel);
          if (!file.startsWith(`${path.resolve(cdnDir)}${path.sep}`) || !existsSync(file)) {
            res.writeHead(404);
            res.end('Not found');
            return;
          }
          res.writeHead(200, { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream' });
          res.end(readFileSync(file));
          return;
        }
        res.writeHead(404);
        res.end('Not found');
      } catch (error) {
        res.writeHead(500);
        res.end(String(error));
      }
    });
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      resolve({ server, url: `http://127.0.0.1:${address.port}` });
    });
  });
}

async function waitForHydration(page, tag, label) {
  await page.waitForFunction(
    target => Boolean(customElements.get(target)) && document.querySelectorAll(target).length > 0,
    tag,
    { timeout: 10000 },
  );
  await page.evaluate(async target => {
    const elements = [...document.querySelectorAll(target)];
    await Promise.all(
      elements.map(async el => {
        if (el.hasAttribute('defer-hydration')) el.removeAttribute('defer-hydration');
        if (el.updateComplete) await el.updateComplete;
      }),
    );
  }, tag);
  await page
    .waitForFunction(() => !document.querySelector('[defer-hydration]'), null, { timeout: 10000 })
    .catch(() => {});
  void label;
}

export async function checkHydration(options = {}) {
  const { repoRoot = defaultRepoRoot(), timeoutMs = 15000 } = options;
  const packageDir = options.packageDir ?? path.join(repoRoot, 'packages/webawesome');
  const fixturesDir = options.fixturesDir ?? path.join(repoRoot, 'peruncs/fixtures/hydration');
  const browsers = (options.browsers?.length ? options.browsers : ['chromium']).filter(name => BROWSER_TYPES[name]);
  const errors = [];
  const results = [];
  const config = loadReleaseConfig(repoRoot).config;
  const slugs = (config.components ?? []).map(tag => tag.replace(/^wa-/, '')).sort(compareStrings);
  const distDir = path.join(packageDir, 'dist');
  const cdnDir = path.join(packageDir, 'dist-cdn');
  if (!existsSync(path.join(distDir, 'ssr/all.js')) || !existsSync(path.join(distDir, 'ssr/render-string.js'))) {
    return { ok: false, errors: [`SSR build outputs missing in ${distDir}`], results };
  }
  if (!existsSync(cdnDir)) return { ok: false, errors: [`dist-cdn missing in ${packageDir}`], results };

  const stamp = `?hydration=${Date.now()}-${Math.random()}`;
  await import(`${pathToFileURL(path.join(distDir, 'ssr/all.js')).href}${stamp}`);
  const { renderString } = await import(`${pathToFileURL(path.join(distDir, 'ssr/render-string.js')).href}${stamp}`);

  try {
    const [bg, en] = await Promise.all([
      Promise.resolve().then(() => renderString('<wa-pcs-file-input lang="bg-BG" label="A"></wa-pcs-file-input>')),
      Promise.resolve().then(() =>
        renderString(
          `<wa-pcs-file-input lang="en" label="B" labels='{"chooseFiles":"Custom text"}'></wa-pcs-file-input>`,
        ),
      ),
    ]);
    if (!bg.includes('Изберете файлове')) errors.push('SSR localization: Bulgarian render did not use its locale');
    if (!en.includes('Custom text')) errors.push('SSR localization: English render did not apply labels');
    if (en.includes('Изберете файлове')) errors.push('SSR localization: locale text leaked into another render');
  } catch (error) {
    errors.push(`SSR localization concurrency check failed: ${error.message}`);
  }

  const pagesBySlug = new Map();
  let server;
  let baseUrl;
  try {
    for (const slug of slugs) {
      const htmlFile = path.join(fixturesDir, `${slug}.html`);
      const mjsFile = path.join(fixturesDir, `${slug}.mjs`);
      if (!existsSync(htmlFile) || !existsSync(mjsFile)) {
        errors.push(`${slug}: missing hydration fixture pair (${slug}.html + ${slug}.mjs)`);
        continue;
      }
      const fragment = readFileSync(htmlFile, 'utf8');
      const tag = `wa-${slug}`;
      let rendered;
      try {
        rendered = renderString(fragment);
      } catch (error) {
        errors.push(`${slug}: renderString failed: ${error.message}`);
        continue;
      }
      if (typeof rendered !== 'string' || !rendered.includes('shadowrootmode')) {
        errors.push(`${slug}: SSR output has no declarative shadow DOM (shadowrootmode)`);
        continue;
      }
      if (!rendered.includes(`<${tag}`)) errors.push(`${slug}: SSR output lost <${tag}>`);
      pagesBySlug.set(
        slug,
        `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Hydration ${slug}</title>
  <script type="module" src="/dist-cdn/webawesome.ssr-loader.js"></script>
</head>
<body>
${rendered}
</body>
</html>`,
      );
    }

    if (pagesBySlug.size > 0) {
      const started = await startStaticServer(cdnDir, pagesBySlug);
      server = started.server;
      baseUrl = started.url;

      for (const browserName of browsers) {
        const browser = await BROWSER_TYPES[browserName].launch({ headless: true });
        try {
          for (const slug of slugs) {
            if (!pagesBySlug.has(slug)) continue;
            const fixtureErrors = [];
            const context = await browser.newContext();
            await context.addInitScript(() => {
              window.__pcsHydrationErrors = [];
              document.addEventListener('lit-hydration-error', event => {
                const target = event.target;
                window.__pcsHydrationErrors.push((target && target.localName) || 'unknown');
              });
            });
            const page = await context.newPage();
            page.on('console', msg => {
              if (msg.type() === 'error') fixtureErrors.push(`console.error: ${msg.text()}`);
            });
            page.on('pageerror', error => fixtureErrors.push(`pageerror: ${error.message}`));
            page.on('requestfailed', request =>
              fixtureErrors.push(`requestfailed: ${request.url()} ${request.failure()?.errorText ?? ''}`),
            );
            page.on('response', response => {
              if (response.status() >= 400) fixtureErrors.push(`HTTP ${response.status()}: ${response.url()}`);
            });

            const verifyModule = await import(pathToFileURL(path.join(fixturesDir, `${slug}.mjs`)).href);
            if (typeof verifyModule.verify !== 'function') {
              errors.push(`${slug} [${browserName}]: fixture module does not export verify(page, { stage })`);
              await context.close();
              continue;
            }

            const url = `${baseUrl}/__fixture/${encodeURIComponent(slug)}/`;
            const stageResults = [];
            try {
              for (const stage of ['initial', 'reload']) {
                if (stage === 'reload') {
                  await page.reload({ waitUntil: 'load', timeout: timeoutMs });
                } else {
                  await page.goto(url, { waitUntil: 'load', timeout: timeoutMs });
                }
                await waitForHydration(page, `wa-${slug}`, `${slug} ${stage}`);
                await withTimeout(
                  Promise.resolve().then(() => verifyModule.verify(page, { stage })),
                  timeoutMs,
                  `${slug} verify ${stage}`,
                );
                await page.waitForTimeout(50);
                const hydrationErrors = await page.evaluate(() => window.__pcsHydrationErrors ?? []);
                for (const target of hydrationErrors)
                  fixtureErrors.push(`lit-hydration-error on <${target}> during ${stage}`);
                await page.evaluate(() => {
                  window.__pcsHydrationErrors = [];
                });
                stageResults.push(stage);
              }
            } catch (error) {
              fixtureErrors.push(String(error?.message ?? error));
            }
            if (fixtureErrors.length > 0) {
              for (const message of [...new Set(fixtureErrors)]) errors.push(`${slug} [${browserName}]: ${message}`);
            }
            results.push({ slug, browser: browserName, ok: fixtureErrors.length === 0, stages: stageResults });
            await context.close();
          }
        } finally {
          await browser.close().catch(() => {});
        }
      }
    }
  } finally {
    if (server) await new Promise(resolve => server.close(() => resolve()));
  }

  return { ok: errors.length === 0, errors, results };
}

function parseArgs(argv) {
  const args = {
    repoRoot: defaultRepoRoot(),
    packageDir: null,
    fixturesDir: null,
    browsers: ['chromium'],
    json: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--repo-root') args.repoRoot = path.resolve(argv[++i] ?? '');
    else if (arg === '--package-dir') args.packageDir = path.resolve(argv[++i] ?? '');
    else if (arg === '--fixtures-dir') args.fixturesDir = path.resolve(argv[++i] ?? '');
    else if (arg === '--browsers')
      args.browsers = String(argv[++i] ?? '')
        .split(',')
        .map(name => name.trim())
        .filter(Boolean);
    else if (arg === '--all-browsers') args.browsers = ['chromium', 'firefox', 'webkit'];
    else if (arg === '--json') args.json = true;
    else if (arg === '--help' || arg === '-h') args.help = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return args;
}

function isRunAsMain() {
  return process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
}

if (isRunAsMain()) {
  try {
    const args = parseArgs(process.argv.slice(2));
    if (args.help) {
      console.log('Usage: node peruncs/scripts/check-hydration.mjs [--package-dir DIR] [--fixtures-dir DIR] [--json]');
      process.exit(0);
    }
    const result = await checkHydration(args);
    if (args.json) console.log(JSON.stringify(result, null, 2));
    else if (result.ok) {
      const engines = [...new Set(result.results.map(item => item.browser))].join(', ');
      console.log(`Hydration OK: ${result.results.length} fixture run(s), ${engines}`);
    } else {
      console.error(`Hydration failed with ${result.errors.length} error(s):`);
      for (const error of result.errors) console.error(`  - ${error}`);
    }
    process.exit(result.ok ? 0 : 1);
  } catch (error) {
    console.error(String(error?.stack ?? error));
    process.exit(1);
  }
}
