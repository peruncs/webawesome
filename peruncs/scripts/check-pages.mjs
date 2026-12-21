// Opens the built documentation site in Chromium at its public address, with the components from a local dist-cdn folder.
// Every page, example and switch must work, so the examples that users copy are tested as they are.
import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import { runMain } from './cli.mjs';
import { defaultRepoRoot, loadReleaseConfig, PAGES_BASE_URL, pagesRoutes } from './release-config.mjs';
import { releaseValues } from './release-text.mjs';

// The width that a 1280 pixel window has left at 200% and 400% zoom is 640 and 320 pixels. This checks only that the text
// flows into it. Real browser zoom is a step by hand, see RELEASING.md.
const WIDTHS = [1280, 640, 390, 320];
const HEIGHT = 800;
// A theme of Core loads its fonts from here.
const THEME_FONTS = 'https://fonts.bunny.net/';
const HOME = `${PAGES_BASE_URL}/`;

const outputOf = (page, index = 0) => page.locator('.demo').nth(index).locator(':scope > output');
const submit = page => page.locator('.demo form').evaluate(form => form.requestSubmit());

/** One check for each page. They throw when an example does not do what it shows. */
const ACTIONS = {
  '/': async page => {
    const field = page.locator('.demo wa-pcs-date-input');
    await field.evaluate(element => element.show());
    await waitForText(field.locator('.done'), 'Valider');
  },
  '/components/pcs-combobox/': async page => {
    const input = page.locator('wa-pcs-combobox input');
    await input.click();
    await input.fill('ger');
    await page.locator('wa-pcs-combobox option', { hasText: 'Bulgaria' }).waitFor({ state: 'hidden' });
    await page.locator('wa-pcs-combobox option', { hasText: 'Germany' }).click();
    await submit(page);
    await waitForText(outputOf(page), '[["country","DE"]]');
    await page.locator('wa-pcs-combobox [part~="clear-button"]').click();
    await submit(page);
    await waitForText(outputOf(page), 'submit (not sent) []');
    // An element in the example that emits an event of the same name is not part of the log.
    const text = await outputOf(page).evaluate(output => {
      const inner = document.createElement('span');
      document.querySelector('wa-pcs-combobox').append(inner);
      inner.dispatchEvent(new Event('change', { bubbles: true }));
      inner.remove();

      return output.textContent;
    });
    if (!text.startsWith('submit')) throw new Error(`the log shows the event of another element: ${text}`);
  },
  '/components/pcs-date-picker/': async page => {
    const [day, range] = [page.locator('wa-pcs-date-picker').first(), page.locator('wa-pcs-date-picker').last()];
    await day.locator('.nav.next').click();
    await day.locator('[data-iso="2026-11-12"]').click();
    await waitForValue(day, '2026-11-12');
    await range.locator('[data-iso="2026-10-07"]').click();
    await range.locator('[data-iso="2026-10-05"]').click();
    await waitForValue(range, '2026-10-05/2026-10-07');
  },
  '/components/pcs-file-input/': async (page, image) => {
    await page.setInputFiles('wa-pcs-file-input input[type="file"]', image);
    await page.locator('.demo button[type="submit"]').click();
    await waitForText(outputOf(page), `[["docs","photo.png (${image.buffer.length} bytes)"]]`);
  },
  '/components/pcs-data-grid/': async page => {
    await page.locator('#orders tbody wa-checkbox').first().click();
    await waitForText(outputOf(page), 'wa-pcs-grid-selection-change {"selectedIds":["1001"]}');
    await page.locator('#orders th button').click();
    await waitForText(outputOf(page), 'wa-sort-change {"sort":[{"id":"status","desc":true}]}');
  },
  '/components/pcs-date-input/': async page => {
    const demo = page.locator('.demo').first();
    await demo.locator('form').evaluate(form => form.requestSubmit());
    await waitForText(demo.locator(':scope > output'), '2026-10-10/2026-10-14');
    await page.evaluate(() => document.querySelector('[name="stay"]').show());

    for (const width of [1280, 360, 1280]) {
      await page.setViewportSize({ width, height: HEIGHT });
      await page.waitForFunction(() => {
        const panel = document.querySelector('[name="stay"]').shadowRoot.querySelector('.panel');
        const { left, right } = panel?.getBoundingClientRect() ?? {};

        return left >= 0 && right <= innerWidth && panel.scrollWidth <= panel.clientWidth;
      });
    }
  },
  '/components/pcs-image-cropper/': async (page, image) => {
    await page.setInputFiles('#crop-file', image);
    await page.waitForFunction(() => document.querySelector('#cropper').crop?.height === 1);
    await page.locator('#cropper [data-action="apply"]').click();
    await waitForText(page.locator('.demo > output'), 'wa-pcs-crop-apply');
  },
  '/components/pcs-file-upload/': async (page, image) => {
    for (const id of ['demo-upload', 'photo-upload']) {
      await page.setInputFiles(`#${id} input[type="file"]`, image);
      await page.waitForFunction(name => document.getElementById(name).items[0]?.status === 'completed', id);
    }

    const previews = page.locator('#photo-previews wa-lightbox-item');
    await previews.locator('img').evaluate(preview => preview.decode());
    await page.locator('#photo-upload [data-action="remove"]').click();
    await previews.waitFor({ state: 'detached' });
    const open = await page.evaluate(() => globalThis.openObjectUrls.size);
    if (open > 0) throw new Error(`${open} object URLs of removed previews are still open`);
  },
};

async function waitForValue(locator, value) {
  const handle = await locator.elementHandle();
  await locator.page().waitForFunction(([element, expected]) => element.value === expected, [handle, value]);
}

async function waitForText(locator, text) {
  const handle = await locator.elementHandle();
  await locator.page().waitForFunction(([element, part]) => element.textContent.includes(part), [handle, text]);
}

/** Runs before the scripts of a page and keeps the object URLs that nobody revoked. */
function trackObjectUrls() {
  const { createObjectURL, revokeObjectURL } = URL;
  globalThis.openObjectUrls = new Set();
  URL.createObjectURL = object => {
    const url = createObjectURL.call(URL, object);
    globalThis.openObjectUrls.add(url);

    return url;
  };
  URL.revokeObjectURL = url => {
    globalThis.openObjectUrls.delete(url);
    revokeObjectURL.call(URL, url);
  };
}

const isReady = () =>
  document.querySelector(':not(:defined)') === null &&
  [...document.querySelectorAll('.demo *')].every(
    element => !element.localName.startsWith('wa-') || element.shadowRoot,
  );

async function checkSwitches(page) {
  await page.selectOption('#scheme-select', 'dark');
  await page.waitForFunction(() => document.documentElement.matches('.wa-dark:not(.wa-light)'));

  // The theme applies to the page, not only its stylesheet: each theme has its own corner scale.
  for (const [theme, scale] of [
    ['awesome', '1.5'],
    ['shoelace', '0.7'],
    ['default', '1'],
  ]) {
    await page.selectOption('#theme-select', theme);
    await page.waitForFunction(
      ([name, expected]) =>
        (name === 'default'
          ? document.getElementById('theme') === null
          : document.getElementById('theme')?.sheet?.href.endsWith(`/${name}.css`) === true) &&
        getComputedStyle(document.documentElement).getPropertyValue('--wa-border-radius-scale').trim() === expected,
      [theme, scale],
    );
  }

  for (const lang of await page.locator('#locale-select option').evaluateAll(options => options.map(o => o.value))) {
    await page.selectOption('#locale-select', lang);
    await page.waitForFunction(name => document.documentElement.lang === name, lang);
  }

  await page.selectOption('#locale-select', 'en');
  await page.waitForFunction(() => document.documentElement.lang === 'en');
}

/** The language that was chosen last wins, also when an earlier one loads later or the last one does not load. */
async function checkLanguageOrder(context) {
  const page = await context.newPage();
  const expectBulgarian = () =>
    page.waitForFunction(
      () => document.documentElement.lang === 'bg-BG' && document.getElementById('locale-select').value === 'bg-BG',
    );

  try {
    const { promise: held, resolve: release } = Promise.withResolvers();
    await page.route('**/translations/de.js', route => held.then(() => route.fallback()));
    await page.route('**/translations/ar.js', route => route.abort());
    await page.goto(HOME);
    await page.selectOption('#locale-select', 'de');
    await page.selectOption('#locale-select', 'bg-BG');
    await expectBulgarian();
    release();
    // The same module for the page and this script, so the page has seen it when this ends.
    await page.evaluate(() => import(`${document.documentElement.dataset.cdnRoot}/translations/de.js`));
    await expectBulgarian();
    const failed = page.waitForEvent('requestfailed');
    await page.selectOption('#locale-select', 'ar');
    await failed;
    await expectBulgarian();
  } finally {
    await page.close();
  }
}

export async function checkPages({ pagesDir, distDir, config }) {
  const errors = [];
  const { cdnRoot } = releaseValues(config);
  const folders = new Map([
    [PAGES_BASE_URL, pagesDir],
    [cdnRoot, distDir],
  ]);
  const routes = pagesRoutes(config);
  const browser = await chromium.launch();

  try {
    const context = await browser.newContext({
      viewport: { width: WIDTHS[0], height: HEIGHT },
      reducedMotion: 'reduce',
    });
    context.setDefaultTimeout(15_000);
    await context.addInitScript(trackObjectUrls);
    // Nothing is loaded from the network: the site and the CDN are the local folders, and other addresses fail.
    await context.route(/^https?:/, async route => {
      const { href, pathname } = new URL(route.request().url());
      const root = [...folders.keys()].find(url => href.startsWith(`${url.replace(/\/$/, '')}/`));
      const rest = root && decodeURIComponent(pathname.slice(new URL(root).pathname.replace(/\/$/, '').length));
      const file = root && path.join(folders.get(root), rest.endsWith('/') ? `${rest}index.html` : rest);

      if (file && existsSync(file) && statSync(file).isFile()) {
        await route.fulfill({ path: file, headers: { 'access-control-allow-origin': '*' } });
      } else if (href.startsWith(THEME_FONTS)) {
        await route.fulfill({ contentType: 'text/css', body: '' });
      } else {
        await route.abort();
      }
    });

    const page = await context.newPage();
    let step = '';
    page.on('pageerror', error => errors.push(`${step}: ${error.message}`));
    page.on('requestfailed', request => errors.push(`${step}: ${request.url()} failed`));
    page.on('console', message => {
      if (message.type() === 'error') errors.push(`${step}: ${message.text()}`);
    });

    /** Keeps the first line of a failure and goes on with the next step. */
    const run = async (name, action) => {
      step = name;
      await action().catch(error => errors.push(`${name}: ${error.message.split('\n')[0]}`));
    };

    await page.goto(HOME);
    const dataUrl = await page.evaluate(() => {
      const canvas = Object.assign(document.createElement('canvas'), { width: 120, height: 80 });
      canvas.getContext('2d').fillRect(0, 0, 120, 80);

      return canvas.toDataURL();
    });
    const image = { name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from(dataUrl.split(',')[1], 'base64') };

    await run('language order', () => checkLanguageOrder(context));

    for (const { route, url, kind } of routes) {
      await run(`${route} navigation`, async () => {
        await page.goto(HOME);

        if (kind === 'component') {
          await page.locator(`main a[href=".${route}"]`).click();
          await page.waitForURL(url);
        }

        await page.reload();
        await page.waitForFunction(isReady);
      });
      await run(`${route} switches`, () => checkSwitches(page));

      for (const width of WIDTHS) {
        await run(`${route} at ${width}px`, async () => {
          await page.setViewportSize({ width, height: HEIGHT });
          await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve))));
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
          if (overflow > 0) throw new Error(`the page is ${overflow}px too wide`);
        });
      }

      await page.setViewportSize({ width: WIDTHS[0], height: HEIGHT });

      await run(`${route} examples`, () => ACTIONS[route](page, image));

      if (kind === 'component') {
        await run(`${route} home link`, async () => {
          await page.locator('header nav a').first().click();
          await page.waitForURL(HOME);
        });
      }
    }
  } finally {
    await browser.close();
  }

  return { errors, count: routes.length };
}

await runMain(import.meta.url, async argv => {
  const root = defaultRepoRoot();
  const { values } = parseArgs({
    args: argv,
    options: {
      'pages-dir': { type: 'string', default: path.join(root, 'peruncs/pages-site') },
      'dist-dir': { type: 'string', default: path.join(root, 'packages/webawesome/dist-cdn') },
    },
  });
  const { errors, count } = await checkPages({
    pagesDir: path.resolve(values['pages-dir']),
    distDir: path.resolve(values['dist-dir']),
    config: loadReleaseConfig(root).config,
  });
  console.log(`Checked ${count} pages`);
  errors.forEach(error => console.error(error));
  process.exitCode = errors.length > 0 ? 1 : 0;
});
