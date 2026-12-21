// Loads the same Core-only page from pristine Core and from the fork in a real browser, and fails when the fork makes
// Core users load PerunCS code or pay more.
import process from 'node:process';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import { runMain } from './cli.mjs';
import { loadColdPage, summarize } from './cold-page.mjs';
import { serveFolder } from './static-server.mjs';

const CORE_TAGS = ['wa-button', 'wa-input', 'wa-select', 'wa-dialog', 'wa-icon'];

const loaderPage = base => `<!doctype html><html lang="en"><head>
  <script type="module" src="${base}/webawesome.loader.js"></script>
</head><body></body></html>`;

// A translated page, because the translations are modules of their own.
const corePage = base => `<!doctype html><html lang="de"><head>
  <link rel="stylesheet" href="${base}/styles/webawesome.css">
  <script type="module">
    import { registerIconLibrary } from '${base}/webawesome.loader.js';
    import '${base}/translations/de.js';
    registerIconLibrary('default', { resolver: () => 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>' });
  </script>
</head><body>
  <wa-button>Save</wa-button>
  <wa-input label="Name"></wa-input>
  <wa-select label="City"><wa-option value="a">A</wa-option></wa-select>
  <wa-dialog label="Details" open>Text</wa-dialog>
  <wa-icon name="heart"></wa-icon>
</body></html>`;

const showsGerman = page =>
  page.waitForFunction(
    () =>
      document.querySelector('wa-dialog').shadowRoot.querySelector('[part~="close-button"] wa-icon').label ===
      'Schließen',
  );

const SCENARIOS = {
  loader: { html: loaderPage, tags: [] },
  'core page': { html: corePage, tags: CORE_TAGS, inspect: showsGerman },
};

// The loader names its components and esbuild may place shared code in other chunks, which costs a few bytes and
// requests although the code is the same. Anything above this is a real cost for Core users.
const ALLOWED_GROWTH = { requests: 1.05, scriptBytes: 1.01, styleBytes: 1, transferBytes: 1.02 };
const PCS_CODE = /(?:^|\/)pcs[-/]/;

/** Compares two `summarize()` results and lists every way in which the fork is worse than pristine Core. */
export function compareSummaries(name, core, fork) {
  const errors = [];
  const list = sources =>
    `${sources.slice(0, 8).join(', ')}${sources.length > 8 ? ` and ${sources.length - 8} more` : ''}`;
  const pcs = fork.sources.filter(source => PCS_CODE.test(source));
  const added = fork.sources.filter(source => !core.sources.includes(source) && !pcs.includes(source));
  const missing = core.sources.filter(source => !fork.sources.includes(source));

  if (core.sources.length === 0 || fork.sources.length === 0) {
    errors.push(`${name}: the scripts name no sources, so their modules cannot be compared`);
  }

  if (pcs.length > 0) errors.push(`${name}: the fork loads PerunCS code: ${list(pcs)}`);
  if (added.length > 0) errors.push(`${name}: the fork loads more Core modules: ${list(added)}`);
  if (missing.length > 0) errors.push(`${name}: the fork does not load: ${list(missing)}`);

  for (const [measure, growth] of Object.entries(ALLOWED_GROWTH)) {
    if (fork[measure] > core[measure] * growth) {
      errors.push(`${name}: ${measure} grew from ${core[measure]} to ${fork[measure]}`);
    }
  }

  if (errors.length > 0) {
    // What was requested, so a failure shows its cause: other files, or one file loaded twice.
    const twice = urls => [...new Set(urls.filter((url, index) => urls.indexOf(url) !== index))];
    const only = (one, other) => [...new Set(one.filter(url => !other.includes(url)))];
    for (const [label, urls] of [
      ['only the fork requests', only(fork.urls, core.urls)],
      ['only Core requests', only(core.urls, fork.urls)],
      ['Core requests twice', twice(core.urls)],
      ['the fork requests twice', twice(fork.urls)],
    ]) {
      if (urls.length > 0) errors.push(`${name}: ${label}: ${list(urls)}`);
    }
  }

  return errors;
}

async function measure(browser, folder) {
  const server = await serveFolder(folder);

  try {
    const summaries = {};

    for (const [name, { html, tags, inspect }] of Object.entries(SCENARIOS)) {
      const { entries, errors } = await loadColdPage(browser, {
        baseUrl: server.url,
        html: html(server.url),
        tags,
        inspect,
      });

      if (errors.length > 0) {
        throw new Error(`${folder}, ${name}: ${errors.join('; ')}`);
      }

      summaries[name] = summarize(entries);
    }

    return summaries;
  } finally {
    await server.close();
  }
}

await runMain(import.meta.url, async argv => {
  const { values } = parseArgs({
    args: argv,
    options: { 'core-dir': { type: 'string' }, 'fork-dir': { type: 'string' } },
  });

  if (!values['core-dir'] || !values['fork-dir']) {
    throw new Error('Usage: compare-cdn.mjs --core-dir PRISTINE_DIST_CDN --fork-dir FORK_DIST_CDN');
  }

  const browser = await chromium.launch();

  try {
    const core = await measure(browser, values['core-dir']);
    const fork = await measure(browser, values['fork-dir']);
    const errors = [];

    for (const name of Object.keys(SCENARIOS)) {
      errors.push(...compareSummaries(name, core[name], fork[name]));

      for (const measured of Object.keys(ALLOWED_GROWTH)) {
        console.log(`${name}: ${measured} ${core[name][measured]} -> ${fork[name][measured]}`);
      }
    }

    errors.forEach(error => console.error(error));
    process.exitCode = errors.length > 0 ? 1 : 0;
  } finally {
    await browser.close();
  }
});
