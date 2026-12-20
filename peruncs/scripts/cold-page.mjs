// Opens a page with an empty cache and records what the browser really loaded from a dist-cdn folder or URL.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

const MIME = {
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
};

/** Serves a folder on 127.0.0.1 with gzip, so that local transfer sizes are comparable with a CDN. */
export async function serveFolder(folder) {
  const root = path.resolve(folder);
  const server = createServer((request, response) => {
    const file = path.join(root, path.normalize(decodeURIComponent(new URL(request.url, 'http://local').pathname)));
    const found = file.startsWith(`${root}${path.sep}`) && existsSync(file) && statSync(file).isFile();

    if (!found) {
      response.writeHead(404, { 'access-control-allow-origin': '*' }).end();
      return;
    }

    const type = MIME[path.extname(file)] ?? 'application/octet-stream';
    response
      .writeHead(200, { 'content-type': type, 'content-encoding': 'gzip', 'access-control-allow-origin': '*' })
      .end(gzipSync(readFileSync(file)));
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));

  return {
    url: `http://127.0.0.1:${server.address().port}`,
    close: () => {
      server.closeAllConnections();

      return new Promise(resolve => server.close(resolve));
    },
  };
}

/** The TypeScript sources that esbuild names in the comments of a built script. */
function sourcesOf(script) {
  return Array.from(script.matchAll(/^\/\/ (?:\S*\/)?((?:src|node_modules)\/\S+\.(?:ts|js))$/gm), match => match[1]);
}

/** One of esbuild's own helpers: a statement with a known name, and the indented and closing lines that belong to it. */
const ESBUILD_HELPER =
  /^var __(?:create|defProp|defNormalProp|getOwnPropDesc|getOwnPropNames|getProtoOf|hasOwnProp|typeError|glob|commonJS|export|copyProps|toESM|decorateClass|publicField|accessCheck|private(?:Get|Add|Set|Method)) = .*(?:\n[ \t})].*)*/gm;

/**
 * True when a script has code but no such comment, so nobody can tell where the code is from. Scripts that only import
 * and export, and esbuild's own helpers, need none.
 */
export function hasUnnamedCode(script) {
  const code = script
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(ESBUILD_HELPER, '')
    .replace(/^(?:import|export)\b[^;]*;/gm, '');

  return sourcesOf(script).length === 0 && code.trim() !== '';
}

const sum = (entries, key) => entries.reduce((total, entry) => total + entry[key], 0);

/** Totals for a list of recorded requests. */
export function summarize(entries) {
  const scripts = entries.filter(entry => entry.type === 'js');

  return {
    requests: entries.length,
    scriptBytes: sum(scripts, 'decodedBytes'),
    styleBytes: sum(
      entries.filter(entry => entry.type === 'css'),
      'decodedBytes',
    ),
    transferBytes: sum(entries, 'transferBytes'),
    sources: [...new Set(scripts.flatMap(entry => entry.sources))].sort(),
  };
}

/**
 * Loads `html` in a new browser context, waits for `tags` to render and returns every request below `baseUrl`.
 * `inspect` may read more from the page before it closes.
 */
export async function loadColdPage(browser, { baseUrl, html, tags = [], inspect = async () => undefined }) {
  const context = await browser.newContext();
  const errors = [];
  const responses = [];
  const encoded = new Map();

  try {
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    const urls = new Map();
    await cdp.send('Network.enable');
    cdp.on('Network.responseReceived', event => urls.set(event.requestId, event.response.url));
    cdp.on('Network.loadingFinished', event => encoded.set(urls.get(event.requestId), event.encodedDataLength));
    page.on('pageerror', error => errors.push(`page error: ${error.message}`));
    page.on('console', message => {
      if (message.type() === 'error') errors.push(`console error: ${message.text()}`);
    });
    page.on('requestfailed', request => errors.push(`request failed: ${request.url()}`));
    page.on('response', response => {
      if (response.status() >= 400) errors.push(`HTTP ${response.status()}: ${response.url()}`);
      if (response.url().startsWith(`${baseUrl}/`)) responses.push(response);
    });

    await page.setContent(html, { waitUntil: 'load' });
    await page.waitForFunction(
      names =>
        names.every(name => {
          const element = document.querySelector(name);

          return element?.shadowRoot && customElements.get(name);
        }),
      tags,
      { timeout: 20_000 },
    );
    await page.evaluate(
      names => Promise.all(names.flatMap(name => [...document.querySelectorAll(name)].map(el => el.updateComplete))),
      tags,
    );
    await page.waitForLoadState('networkidle');
    const inspected = await inspect(page);
    const entries = [];
    // The browser reports the size of a response after the response itself.
    const unmeasured = () => responses.map(response => response.url()).filter(url => !encoded.has(url));

    for (let tries = 0; tries < 40 && unmeasured().length > 0; tries += 1) {
      await page.waitForTimeout(50);
    }

    errors.push(...unmeasured().map(url => `no transfer size: ${url}`));

    for (const response of responses) {
      const body = await response.body();
      const url = response.url().slice(baseUrl.length + 1);
      const type = path.extname(new URL(response.url()).pathname).slice(1);
      const script = type === 'js' ? body.toString('utf8') : '';

      if (hasUnnamedCode(script)) {
        errors.push(`script without source comments: ${response.url()}`);
      }

      entries.push({
        url,
        type,
        decodedBytes: body.length,
        transferBytes: encoded.get(response.url()) ?? 0,
        sources: sourcesOf(script),
      });
    }

    return { entries, errors, inspected };
  } finally {
    await context.close();
  }
}
