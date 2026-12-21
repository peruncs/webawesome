// Opens a page with an empty cache and records what the browser really loaded from a dist-cdn folder or URL.
import path from 'node:path';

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

/**
 * The transfer size of each response, in order. A URL that loads twice has a size for each load, so the sizes are
 * paired by order within each URL; a response that has none yet gets undefined.
 */
export function transferSizes(urls, loads) {
  const queues = new Map();
  for (const { url, bytes } of loads) queues.set(url, [...(queues.get(url) ?? []), bytes]);
  return urls.map(url => queues.get(url)?.shift());
}

/** Totals for a list of recorded requests, with each request's URL. */
export function summarize(entries) {
  const scripts = entries.filter(entry => entry.type === 'js');

  return {
    urls: entries.map(entry => entry.url),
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
  const loads = [];

  try {
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    const urls = new Map();
    await cdp.send('Network.enable');
    cdp.on('Network.responseReceived', event => urls.set(event.requestId, event.response.url));
    cdp.on('Network.loadingFinished', event =>
      loads.push({ url: urls.get(event.requestId), bytes: event.encodedDataLength }),
    );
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
    const notReady = names =>
      names.filter(name => !(document.querySelector(name)?.shadowRoot && customElements.get(name)));

    try {
      await page.waitForFunction(
        names =>
          names.every(name => {
            const element = document.querySelector(name);
            return element?.shadowRoot && customElements.get(name);
          }),
        tags,
        { timeout: 20_000 },
      );
    } catch (error) {
      // The errors that the browser reported until now say why, so they are kept, with the elements that did not render.
      errors.push(`${error.message.split('\n')[0]}; not rendered: ${(await page.evaluate(notReady, tags)).join(', ')}`);
      return { entries: [], errors, inspected: undefined };
    }
    await page.evaluate(
      names => Promise.all(names.flatMap(name => [...document.querySelectorAll(name)].map(el => el.updateComplete))),
      tags,
    );
    await page.waitForLoadState('networkidle');
    const inspected = await inspect(page);
    const entries = [];
    // The browser reports the size of a response after the response itself.
    const sizes = () =>
      transferSizes(
        responses.map(response => response.url()),
        loads,
      );
    const unmeasured = () => {
      const measured = sizes();
      return responses.filter((_, index) => measured[index] === undefined).map(response => response.url());
    };

    for (let tries = 0; tries < 40 && unmeasured().length > 0; tries += 1) {
      await page.waitForTimeout(50);
    }

    errors.push(...unmeasured().map(url => `no transfer size: ${url}`));

    const measured = sizes();

    for (const [index, response] of responses.entries()) {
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
        transferBytes: measured[index] ?? 0,
        sources: sourcesOf(script),
      });
    }

    return { entries, errors, inspected };
  } finally {
    await context.close();
  }
}
