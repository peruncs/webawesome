// Runtime CDN smoke check with Playwright Chromium: loader, CSS, icons, Core controls and all PCS tags.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { PACKAGE_NAME, defaultRepoRoot, loadReleaseConfig } from './release-config.mjs';

const MIME = {
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
};

export async function smokeCdn(options = {}) {
  const { repoRoot = defaultRepoRoot(), localDir = null } = options;
  const config = loadReleaseConfig(repoRoot).config;
  const version = `${String(config.upstreamTag).replace(/^v/, '')}-pcs.${config.revision}`;
  const baseUrl = (options.baseUrl || `https://cdn.jsdelivr.net/npm/${PACKAGE_NAME}@${version}/dist-cdn`).replace(
    /\/$/,
    '',
  );
  const tags = config.components ?? [];
  const errors = [];
  const requests = [];
  let browser;

  try {
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();
    if (localDir) {
      await page.route(`${baseUrl}/**`, route => {
        const url = new URL(route.request().url());
        const rel = decodeURIComponent(url.pathname.slice(new URL(baseUrl).pathname.length + 1));
        const file = path.resolve(localDir, rel);
        if (!file.startsWith(`${path.resolve(localDir)}${path.sep}`) || !existsSync(file)) {
          errors.push(`local smoke route missing ${rel}`);
          return route.fulfill({ status: 404, body: 'Not found' });
        }
        return route.fulfill({
          status: 200,
          contentType: MIME[path.extname(file)] ?? 'application/octet-stream',
          body: readFileSync(file),
        });
      });
    }
    page.on('pageerror', error => errors.push(`pageerror: ${error.message}`));
    page.on('console', msg => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });
    page.on('requestfailed', request => errors.push(`requestfailed: ${request.url()}`));
    page.on('response', response => {
      requests.push(response.url());
      if (response.status() >= 400) errors.push(`HTTP ${response.status()}: ${response.url()}`);
    });

    await page.setContent(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <link rel="stylesheet" href="${baseUrl}/styles/themes/default.css">
  <link rel="stylesheet" href="${baseUrl}/styles/webawesome.css">
  <script type="module">
    import { registerIconLibrary, setBasePath } from '${baseUrl}/webawesome.loader.js';
    setBasePath('${baseUrl}');
    registerIconLibrary('smoke', {
      resolver: name => 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><text>' + name + '</text></svg>',
    });
    window.__iconLibraryReady = true;
  </script>
  <script type="module" src="${baseUrl}/webawesome.loader.js"></script>
</head>
<body>
  <wa-input id="core-input" label="Core input"></wa-input>
  <wa-select id="core-select" label="Core select"></wa-select>
  <wa-dialog id="core-dialog" label="Core dialog"></wa-dialog>
</body>
</html>`);
    await page.waitForFunction(() => window.__iconLibraryReady === true, null, { timeout: 10000 });
    await page.evaluate(() => {
      const icon = document.createElement('wa-icon');
      icon.setAttribute('library', 'smoke');
      icon.setAttribute('name', 'heart');
      document.body.append(icon);
      const markup = [
        '<wa-pcs-combobox label="C"><option value="a">A</option></wa-pcs-combobox>',
        '<wa-pcs-date-input label="D"></wa-pcs-date-input>',
        '<wa-pcs-date-picker></wa-pcs-date-picker>',
        '<wa-pcs-file-input label="F"></wa-pcs-file-input>',
        '<wa-pcs-file-upload label="U"></wa-pcs-file-upload>',
        '<wa-pcs-image-cropper></wa-pcs-image-cropper>',
        '<table><tr><td>R</td></tr></table><wa-pcs-data-grid></wa-pcs-data-grid>',
      ].join('');
      const holder = document.createElement('div');
      holder.innerHTML = markup;
      document.body.append(holder);
    });

    const required = ['wa-input', 'wa-select', 'wa-dialog', 'wa-icon', ...tags];
    await page.waitForFunction(names => names.every(name => Boolean(customElements.get(name))), required, {
      timeout: 20000,
    });
    await page.evaluate(async names => {
      const elements = names.flatMap(name => [...document.querySelectorAll(name)]);
      await Promise.all(elements.map(el => (el.updateComplete ? el.updateComplete : Promise.resolve())));
    }, required);
    await page.waitForTimeout(200);

    const state = await page.evaluate(
      names => ({
        defined: names.map(name => [name, Boolean(customElements.get(name))]),
        coreShadow: ['wa-input', 'wa-select', 'wa-dialog', 'wa-icon'].every(name => {
          const el = document.querySelector(name);
          return Boolean(el && el.shadowRoot);
        }),
        iconRendered: Boolean(
          document.querySelector('wa-icon')?.shadowRoot?.innerHTML.includes('smoke') ||
            document.querySelector('wa-icon')?.shadowRoot?.querySelector('img, svg'),
        ),
        pcsShadow: names
          .filter(name => name.startsWith('wa-pcs-'))
          .every(name => {
            const el = document.querySelector(name);
            return Boolean(el && el.shadowRoot);
          }),
        styleSheets: document.styleSheets.length,
      }),
      required,
    );
    for (const [name, defined] of state.defined) if (!defined) errors.push(`custom element not defined: ${name}`);
    if (!state.coreShadow) errors.push('Core controls did not render shadow DOM');
    if (!state.iconRendered) errors.push('custom icon library did not render');
    if (!state.pcsShadow) errors.push('one or more PerunCS elements did not render shadow DOM');
    if (state.styleSheets < 2) errors.push('CSS stylesheets did not load');
    if (!requests.some(url => url.includes(`${baseUrl}/chunks/`))) errors.push('loader did not request dynamic chunks');

    const assetOk = async rel => {
      if (localDir) return existsSync(path.join(localDir, rel));
      const response = await page.request.get(`${baseUrl}/${rel}`);
      return response.ok();
    };
    for (const asset of [
      'styles/themes/default.css',
      'styles/themes/awesome.css',
      'styles/themes/shoelace.css',
      'styles/webawesome.css',
      'translations/de.js',
    ]) {
      if (!(await assetOk(asset))) errors.push(`CDN asset not reachable: ${asset}`);
    }
    for (const tag of tags) {
      const slug = tag.replace(/^wa-/, '');
      if (!(await assetOk(`components/${slug}/${slug}.js`))) errors.push(`CDN component not reachable: ${slug}`);
    }
  } catch (error) {
    errors.push(`smoke failed: ${error.message}`);
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
  return { ok: errors.length === 0, errors, baseUrl };
}

function parseArgs(argv) {
  const args = { repoRoot: defaultRepoRoot(), baseUrl: null, localDir: null, json: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--repo-root') args.repoRoot = path.resolve(argv[++i] ?? '');
    else if (arg === '--base-url') args.baseUrl = argv[++i] ?? null;
    else if (arg === '--local-dir') args.localDir = path.resolve(argv[++i] ?? '');
    else if (arg === '--json') args.json = true;
    else if (arg === '--help' || arg === '-h') args.help = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return args;
}

function isRunAsMain() {
  return process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
}

if (isRunAsMain()) {
  try {
    const args = parseArgs(process.argv.slice(2));
    if (args.help) {
      console.log('Usage: node peruncs/scripts/smoke-cdn.mjs [--base-url URL] [--local-dir DIR] [--json]');
      process.exit(0);
    }
    const result = await smokeCdn(args);
    if (args.json) console.log(JSON.stringify(result, null, 2));
    else if (result.ok) console.log(`CDN smoke OK: ${result.baseUrl}`);
    else {
      console.error(`CDN smoke failed with ${result.errors.length} error(s):`);
      for (const error of result.errors) console.error(`  - ${error}`);
    }
    process.exit(result.ok ? 0 : 1);
  } catch (error) {
    console.error(String(error?.stack ?? error));
    process.exit(1);
  }
}
