// Loads the released (or a local) dist-cdn in Chromium: every component must work, and a page must pay only for the
// components that it uses.
import { existsSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import { runMain } from './cli.mjs';
import { loadColdPage, summarize } from './cold-page.mjs';
import { cdnRootOf, componentSlug, defaultRepoRoot, loadReleaseConfig } from './release-config.mjs';
import { serve } from './static-server.mjs';

const CORE_MARKUP = {
  'wa-input': '<wa-input label="Input"></wa-input>',
  'wa-select': '<wa-select label="Select"></wa-select>',
  'wa-dialog': '<wa-dialog label="Dialog"></wa-dialog>',
  'wa-icon': '<wa-icon library="smoke" name="heart"></wa-icon>',
};
const PCS_MARKUP = {
  'wa-pcs-combobox': '<wa-pcs-combobox label="C" with-clear><option value="a" selected>A</option></wa-pcs-combobox>',
  'wa-pcs-date-input': '<wa-pcs-date-input label="D"></wa-pcs-date-input>',
  'wa-pcs-file-input': '<wa-pcs-file-input label="F"></wa-pcs-file-input>',
  'wa-pcs-file-upload': '<wa-pcs-file-upload label="U"></wa-pcs-file-upload>',
  'wa-pcs-data-grid':
    '<wa-pcs-data-grid selectable><table><caption>People</caption><thead><tr><th></th><th>Name</th></tr></thead>' +
    '<tbody><tr data-row-id="1"><td><wa-checkbox checked>Select Ada</wa-checkbox></td><td>Ada</td></tr></tbody>' +
    '</table></wa-pcs-data-grid>',
};
const PCS_CODE = /(?:^|\/)pcs[-/]/;
const IMAGE_CODE = /pcs-image-(?:prepare|worker|cropper)|image-(?:geometry|processing)/;

const markupOf = tag => CORE_MARKUP[tag] ?? PCS_MARKUP[tag] ?? `<${tag}></${tag}>`;

// The loader is a script element, as Core documents it: the autoloader finds the CDN folder from that element.
const pageHtml = (base, tags, { styles = '', lang = 'en' } = {}) => `<!doctype html><html lang="${lang}"><head>${styles}
  <script type="module" src="${base}/webawesome.loader.js"></script>
  <script type="module">
    import { registerIconLibrary } from '${base}/webawesome.loader.js';
    registerIconLibrary('smoke', { resolver: name =>
      'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"><text>' + name + '</text></svg>' });
  </script>
</head><body>${tags.map(markupOf).join('')}</body></html>`;

/** Finds the folders of a component and of everything it is built from, as its `@dependency` tags say. */
export function componentFolders(manifest, tag) {
  const declarations = manifest.modules.flatMap(module => module.declarations ?? []);
  const dependencies = new Map(declarations.map(({ tagName, dependencies: tags }) => [tagName, tags ?? []]));
  const found = new Set([tag]);

  // The set grows while it is read, so this also reaches the dependencies of the dependencies.
  for (const current of found) {
    dependencies.get(current)?.forEach(dependency => found.add(dependency));
  }

  return new Set(Array.from(found, name => name.replace('wa-', '')));
}

/** Runs in the page: shows that light-DOM enhancement, styles and icons work, not only that tags are defined. */
function inspectPage() {
  const grid = document.querySelector('wa-pcs-data-grid');

  return {
    icon: Boolean(document.querySelector('wa-icon').shadowRoot.querySelector('svg')),
    styles: [...document.styleSheets].every(sheet => sheet.cssRules.length > 0) && document.styleSheets.length === 1,
    grid: grid.selectedIds.join() === '1' && grid.querySelector('td:last-child').dataset.label === 'Name',
  };
}

const TRANSLATED_TAGS = ['wa-dialog', 'wa-pcs-combobox', 'wa-pcs-file-input'];

/** Runs in the page: the texts that its elements show now, or whether they are the expected ones. */
function shownTexts(expected) {
  const part = (tag, selector) => document.querySelector(tag).shadowRoot.querySelector(selector);
  const texts = [
    part('wa-dialog', '[part~="close-button"] wa-icon').label,
    part('wa-pcs-combobox', '[part~="clear-button"]').getAttribute('aria-label'),
    part('wa-pcs-file-input', '.browse').textContent.trim(),
  ].join(' | ');

  return expected === undefined ? texts : texts === expected;
}

/** What happens on the page, one after the other, and the texts that must show then without a reload. */
const TRANSLATION_STEPS = [
  [() => {}, 'Close | Clear entry | Choose files'],
  [
    async base => {
      await import(`${base}/translations/de.js`);
    },
    'Schließen | Eingabe löschen | Choose files',
  ],
  [
    async base => {
      const { registerPcsTranslation } = await import(`${base}/utilities/pcs-localize.js`);
      registerPcsTranslation('de', { chooseFiles: 'Dateien auswählen' });
    },
    'Schließen | Eingabe löschen | Dateien auswählen',
  ],
  [
    () => {
      document.documentElement.lang = 'bg';
    },
    'Close | Изчисти | Изберете файлове',
  ],
];

async function checkTranslations(page, baseUrl) {
  for (const [act, expected] of TRANSLATION_STEPS) {
    await page.evaluate(act, baseUrl);
    await page.waitForFunction(shownTexts, expected, { timeout: 10_000 }).catch(async () => {
      throw new Error(`translations: expected "${expected}", found "${await page.evaluate(shownTexts)}"`);
    });
  }
}

export async function smokeCdn({ baseUrl, components }) {
  const errors = [];
  const report = {};
  const manifest = await (await fetch(`${baseUrl}/custom-elements.json`)).json();
  const browser = await chromium.launch();

  const load = async (name, tags, options = {}) => {
    const { inspect } = options;
    const result = await loadColdPage(browser, { baseUrl, html: pageHtml(baseUrl, tags, options), tags, inspect });
    errors.push(...result.errors.map(error => `${name}: ${error}`));
    const summary = summarize(result.entries);
    report[name] = { requests: summary.requests, transferBytes: summary.transferBytes };

    if (summary.sources.length === 0) {
      errors.push(`${name}: the scripts name no sources, so unexpected code would not be found`);
    }

    return { ...summary, inspected: result.inspected };
  };

  try {
    const everything = await load('all components', [...Object.keys(CORE_MARKUP), ...components], {
      // webawesome.css imports the default theme, as Core documents it.
      styles: `<link rel="stylesheet" href="${baseUrl}/styles/webawesome.css" crossorigin>`,
      inspect: page => page.evaluate(inspectPage),
    });

    for (const [check, passed] of Object.entries(everything.inspected ?? {})) {
      if (!passed) errors.push(`all components: the ${check} check failed`);
    }

    await load('translations', TRANSLATED_TAGS, { lang: 'de', inspect: page => checkTranslations(page, baseUrl) });

    const loader = await load('loader', []);
    const early = loader.sources.filter(source => PCS_CODE.test(source));

    if (early.length > 0) {
      errors.push(`loader: loads PerunCS code on every page: ${early.join(', ')}`);
    }

    for (const tag of components) {
      const slug = componentSlug(tag);
      const { sources } = await load(slug, [tag]);
      const allowed = componentFolders(manifest, tag);
      const unexpected = sources.filter(source => {
        if (loader.sources.includes(source)) {
          return false;
        }

        const owner = /^src\/components\/([^/]+)\//.exec(source)?.[1];

        return (owner && !allowed.has(owner)) || (IMAGE_CODE.test(source) && slug !== 'pcs-image-cropper');
      });

      if (unexpected.length > 0) {
        errors.push(`${slug}: loads code that it does not need: ${unexpected.join(', ')}`);
      }
    }
  } finally {
    await browser.close();
  }

  return { errors, report };
}

await runMain(import.meta.url, async argv => {
  const { values } = parseArgs({
    args: argv,
    options: { 'local-dir': { type: 'string' } },
  });
  const { config } = loadReleaseConfig(defaultRepoRoot());
  const local = values['local-dir'];

  if (local && !existsSync(path.join(local, 'webawesome.loader.js'))) {
    throw new Error(`${local} is not a dist-cdn folder`);
  }

  // A local build is served below a folder, like jsDelivr's, so a page that finds files from the host's root fails here.
  const server = local ? await serve({ folders: { '/dist-cdn/': local }, gzip: true, cache: true }) : null;

  try {
    const baseUrl = server ? `${server.url}/dist-cdn` : cdnRootOf(config);
    const { errors, report } = await smokeCdn({ baseUrl, components: config.components });
    console.table(report);
    errors.forEach(error => console.error(error));
    process.exitCode = errors.length > 0 ? 1 : 0;
  } finally {
    await server?.close();
  }
});
