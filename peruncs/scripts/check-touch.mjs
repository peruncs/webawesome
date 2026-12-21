// Playwright checks of the wa-pcs-* elements as people meet them on phones and in both themes: touch targets, taps,
// layouts that never scroll sideways, size parity with wa-input, row states, and text contrast. The component tests
// cannot emulate a touch screen, so these run in real mobile contexts of Chromium and WebKit against a built dist-cdn.
import assert from 'node:assert/strict';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from 'playwright';
import { serveFolder } from './static-server.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SIZES = ['xs', 's', 'm', 'l', 'xl'];
const PHONES = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'small phone', width: 320, height: 568 },
  { name: 'landscape phone', width: 844, height: 390 },
];

const rows = Array.from({ length: 4 }, (_, index) => index + 1);
const FIXTURE = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="stylesheet" href="/styles/webawesome.css">
  <script type="module" src="/webawesome.loader.js"></script>
  <style>body { margin: 1rem; } .sizes > div { display: flex; flex-wrap: wrap; gap: 1rem; align-items: start; margin-block: 0.5rem; } .sizes > div > * { flex: 1 1 6rem; min-inline-size: 0; }</style>
</head>
<body>
  <div class="sizes">
    ${SIZES.map(
      size => `<div data-size="${size}">
      <wa-input size="${size}" aria-label="Plain"></wa-input>
      <wa-pcs-combobox size="${size}" aria-label="Combobox"><option value="a">A</option></wa-pcs-combobox>
      <wa-pcs-date-input size="${size}" aria-label="Date"></wa-pcs-date-input>
    </div>`,
    ).join('')}
  </div>
  <wa-pcs-date-input id="datetime" label="When" mode="datetime" value="2026-10-21T14:30"></wa-pcs-date-input>
  <wa-pcs-combobox id="country" label="Country" value="bg">
    <option value="bg">Bulgaria</option><option value="de">Germany</option><option value="fr">France</option>
    <option value="it">Italy</option><option value="pt">Portugal</option>
  </wa-pcs-combobox>
  <h2>Orders</h2>
  <wa-pcs-data-grid id="grid" selectable zebra>
    <div data-grid-actions><wa-button size="s">Archive</wa-button></div>
    <table>
      <thead><tr>
        <th><wa-checkbox><span class="wa-visually-hidden">Select all</span></wa-checkbox></th>
        <th data-col="number" aria-sort="ascending"><button type="button">Number</button></th>
        <th>Customer</th><th>Status</th><th>Total</th><th>Actions</th>
      </tr></thead>
      <tbody>${rows
        .map(
          row => `<tr data-row-id="${row}">
        <td><wa-checkbox><span class="wa-visually-hidden">Select order ${row}</span></wa-checkbox></td>
        <td>#100${row}</td><td>Customer with a rather long name ${row}</td><td>Open</td><td>120.00</td>
        <td data-row-actions><wa-button size="s">View</wa-button></td>
      </tr>`,
        )
        .join('')}</tbody>
    </table>
  </wa-pcs-data-grid>
  <wa-pcs-data-grid id="compact" density="compact"><table><tbody><tr><td>Compact</td></tr></tbody></table></wa-pcs-data-grid>
  <wa-pcs-data-grid id="normal"><table><tbody><tr><td>Normal</td></tr></tbody></table></wa-pcs-data-grid>
  <wa-pcs-data-grid id="comfortable" density="comfortable"><table><tbody><tr><td>Comfortable</td></tr></tbody></table></wa-pcs-data-grid>
</body>
</html>`;

function parseArgs(argv) {
  const args = { distDir: path.resolve(HERE, '../../packages/webawesome/dist-cdn'), json: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--dist-dir') args.distDir = path.resolve(argv[++i] ?? '');
    else if (argv[i] === '--json') args.json = true;
    else throw new Error(`Unknown argument: ${argv[i]}`);
  }
  return args;
}

async function open(browser, url, { width = 1280, height = 800, mobile = false, dark = false } = {}) {
  const context = await browser.newContext({
    viewport: { width, height },
    ...(mobile ? { isMobile: browser.browserType().name() !== 'firefox', hasTouch: true, deviceScaleFactor: 2 } : {}),
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route(`${url}/fixture.html`, route => route.fulfill({ contentType: 'text/html', body: FIXTURE }));
  await page.goto(`${url}/fixture.html`);
  if (dark) await page.evaluate(() => document.documentElement.classList.add('wa-dark'));
  await page.evaluate(async () => {
    const tags = ['wa-input', 'wa-checkbox', 'wa-pcs-combobox', 'wa-pcs-date-input', 'wa-pcs-data-grid'];
    await Promise.all(tags.map(tag => customElements.whenDefined(tag)));
    await Promise.all([...document.querySelectorAll('*')].map(element => element.updateComplete));
  });
  return { page, errors, close: () => context.close() };
}

/** Opens the date-time popup from a field in view, as a person would, and waits until its calendar shows. */
async function openDateTime(page) {
  await page.locator('#datetime').scrollIntoViewIfNeeded();
  await page.evaluate(() => {
    document.getElementById('datetime').open = true;
  });
  await page.locator('#datetime .day[data-iso="2026-10-21"]').waitFor();
}

/** The elements wider than the window, when the page scrolls sideways; empty when it does not. */
const sidewaysOverflow = page =>
  page.evaluate(() => {
    if (document.documentElement.scrollWidth <= document.documentElement.clientWidth) return [];
    const wide = [];
    const walk = root => {
      for (const element of root.querySelectorAll('*')) {
        const { left, right } = element.getBoundingClientRect();
        if (right > innerWidth + 0.5 || left < -0.5)
          wide.push(`${element.localName}.${element.className}:${Math.round(left)}-${Math.round(right)}`);
        if (element.shadowRoot) walk(element.shadowRoot);
      }
    };
    walk(document);
    return wide.slice(0, 6);
  });

async function desktopChecks(page) {
  const heights = await page.evaluate(
    sizes =>
      sizes.map(size => {
        const row = document.querySelector(`.sizes [data-size="${size}"]`);
        return [...row.children].map(element => Math.round(element.getBoundingClientRect().height * 10) / 10);
      }),
    SIZES,
  );
  heights.forEach(([input, combobox, date], index) => {
    assert.equal(combobox, input, `combobox height at ${SIZES[index]}`);
    assert.equal(date, input, `date input height at ${SIZES[index]}`);
  });

  await page.locator('#grid tbody tr:nth-child(1) wa-checkbox').click();
  const rowStates = await page.evaluate(() => {
    const background = row => getComputedStyle(row).backgroundColor;
    const [selected, even, odd] = ['1', '2', '3'].map(id => document.querySelector(`#grid tr[data-row-id="${id}"]`));
    return {
      header: getComputedStyle(document.querySelector('#grid th')).backgroundColor,
      selected: background(selected),
      even: background(even),
      odd: background(odd),
      bar: getComputedStyle(selected.cells[0]).boxShadow,
    };
  });
  assert.equal(
    new Set([rowStates.header, rowStates.selected, rowStates.even, rowStates.odd]).size,
    4,
    JSON.stringify(rowStates),
  );
  assert.notEqual(rowStates.bar, 'none', 'a selected row has a leading bar, so selection is not color alone');

  const padding = await page.evaluate(() =>
    ['compact', 'normal', 'comfortable'].map(id =>
      parseFloat(getComputedStyle(document.querySelector(`#${id} td`)).paddingTop),
    ),
  );
  assert.ok(padding[0] < padding[1] && padding[1] < padding[2], `density padding ${padding}`);
}

/** Text that people read, against the background it shows on, in the current theme. */
async function contrastChecks(page) {
  const measure = () =>
    page.evaluate(() => {
      // Any CSS color (rgb, oklab from color-mix, ...) as sRGB channels and alpha, through a canvas pixel.
      const context = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', {
        willReadFrequently: true,
      });
      const parse = value => {
        context.clearRect(0, 0, 1, 1);
        context.fillStyle = value;
        context.fillRect(0, 0, 1, 1);
        const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
        return [r, g, b, a / 255];
      };
      const luminance = ([r, g, b]) =>
        [r, g, b]
          .map(channel => channel / 255)
          .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
          .reduce((sum, c, index) => sum + c * [0.2126, 0.7152, 0.0722][index], 0);
      const parentOf = node => node.parentElement ?? node.parentNode?.host ?? (node.assignedSlot || null);
      const backgroundOf = element => {
        const layers = [];
        for (let node = element; node; node = node.assignedSlot ?? parentOf(node)) {
          const [r, g, b, a = 1] = parse(getComputedStyle(node).backgroundColor);
          if (a > 0) layers.push([r, g, b, a]);
          if (a >= 1) break;
        }
        return layers.reduceRight(
          (below, [r, g, b, a]) => below.map((channel, index) => [r, g, b][index] * a + channel * (1 - a)),
          [255, 255, 255],
        );
      };
      const ratio = element => {
        const text = luminance(parse(getComputedStyle(element).color).slice(0, 3));
        const back = luminance(backgroundOf(element));
        return Math.round(((Math.max(text, back) + 0.05) / (Math.min(text, back) + 0.05)) * 100) / 100;
      };
      const dateInput = document.getElementById('datetime').shadowRoot;
      const calendar = dateInput.querySelector('wa-pcs-date-picker')?.shadowRoot;
      const country = document.getElementById('country');
      return Object.fromEntries(
        Object.entries({
          'grid header': document.querySelector('#grid th:nth-child(3)'),
          'grid cell': document.querySelector('#grid tr[data-row-id="3"] td:nth-child(3)'),
          'zebra cell': document.querySelector('#grid tr[data-row-id="2"] td:nth-child(3)'),
          'selected cell': document.querySelector('#grid tr[data-row-id="1"] td:nth-child(3)'),
          'date text': dateInput.querySelector('input'),
          'calendar day': calendar?.querySelector('.day[data-iso="2026-10-14"]'),
          'chosen day': calendar?.querySelector('.day[data-iso="2026-10-21"]'),
          'combobox option': country.open ? country.querySelector('option:nth-child(2)') : null,
        })
          .filter(([, element]) => element)
          .map(([name, element]) => [name, ratio(element)]),
      );
    });
  await page.locator('#grid tbody tr:nth-child(1) wa-checkbox').click();
  await openDateTime(page);
  const ratios = await measure();
  await page.locator('#datetime').evaluate(element => (element.open = false));
  await page.locator('#country').evaluate(element => (element.open = true));
  await page.locator('#country option').first().waitFor({ state: 'visible' });
  Object.assign(ratios, await measure());
  assert.equal(Object.keys(ratios).length, 8, `every text was measured: ${Object.keys(ratios)}`);
  for (const [name, value] of Object.entries(ratios)) assert.ok(value >= 4.5, `${name} contrast ${value} < 4.5`);
}

async function phoneChecks(page, { width, height }) {
  await openDateTime(page);
  const sheet = await page.evaluate(() => {
    const root = document.getElementById('datetime').shadowRoot;
    const calendar = root.querySelector('wa-pcs-date-picker').shadowRoot;
    const box = element => element.getBoundingClientRect();
    const size = element => [Math.round(box(element).width), Math.round(box(element).height)];
    const done = box(root.querySelector('.done'));
    const panel = box(root.querySelector('.popup [part~="popup"], .popup .panel') ?? root.querySelector('.popup'));
    return {
      day: size(calendar.querySelector('.day[data-iso="2026-10-14"]')),
      nav: size(calendar.querySelector('.nav')),
      step: size(root.querySelector('.step')),
      doneInView: done.top >= 0 && done.bottom <= innerHeight + 0.5 && done.left >= 0 && done.right <= innerWidth + 0.5,
      panelInView: panel.left >= -0.5 && panel.right <= innerWidth + 0.5,
    };
  });
  const at = `at ${width}x${height}`;
  // Seven 44px days need 375px of window; a narrower phone keeps WCAG's 24px minimum and fits instead.
  assert.ok(Math.min(...sheet.day) >= (width >= 375 ? 44 : 24), `day target ${sheet.day} ${at}`);
  for (const name of ['nav', 'step']) {
    assert.ok(Math.min(...sheet[name]) >= 44, `${name} target ${sheet[name]} ${at}`);
  }
  assert.equal(sheet.doneInView, true, `Done is reachable without scrolling ${at}`);
  assert.equal(sheet.panelInView, true, `the calendar fits the window ${at}`);
  assert.deepEqual(await sidewaysOverflow(page), [], `no sideways scroll with the calendar open ${at}`);

  await page.locator('#datetime .day[data-iso="2026-10-14"]').tap();
  await page.locator('#datetime .step[aria-label="Increase hour"]').tap();
  assert.equal(await page.locator('#datetime').evaluate(element => element.value), '2026-10-14T15:30', `taps ${at}`);
  await page.locator('#datetime .done').tap();
  assert.equal(await page.locator('#datetime').evaluate(element => element.open), false, `Done closes ${at}`);

  await page.locator('#country').evaluate(element => (element.open = true));
  const option = page.locator('#country option').nth(1);
  await option.waitFor({ state: 'visible' });
  const optionHeight = (await option.boundingBox()).height;
  assert.ok(optionHeight >= 44, `combobox option height ${optionHeight} ${at}`);
  await option.tap();
  assert.equal(
    await page.locator('#country').evaluate(element => element.value),
    'de',
    `tapping an option picks it ${at}`,
  );

  const grid = page.locator('#grid');
  if (width < 480) {
    assert.equal(await grid.evaluate(element => element.matches(':state(cards)')), true, `cards ${at}`);
  }
  assert.deepEqual(await sidewaysOverflow(page), [], `no sideways scroll with the grid ${at}`);
  const selector = page.locator('#grid tr[data-row-id="2"] > td:first-child');
  await selector.scrollIntoViewIfNeeded();
  const selectorBox = await selector.boundingBox();
  assert.ok(selectorBox.height >= 44, `selector cell height ${selectorBox.height} ${at}`);
  await page.touchscreen.tap(selectorBox.x + selectorBox.width - 4, selectorBox.y + selectorBox.height / 2);
  assert.deepEqual(
    await grid.evaluate(element => element.selectedIds),
    ['2'],
    `tapping the selector cell selects ${at}`,
  );
  for (const target of await page.locator('#grid tr[data-row-id="2"] wa-button').all()) {
    const box = await target.boundingBox();
    assert.ok(box.height >= 44, `row action height ${box.height} ${at}`);
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const server = await serveFolder(args.distDir);
  const results = [];
  try {
    for (const browserType of [chromium, webkit]) {
      const browser = await browserType.launch();
      try {
        const run = async (name, options, check) => {
          const session = await open(browser, server.url, options);
          try {
            await check(session.page, options);
            assert.deepEqual(session.errors, [], `${name}: page errors`);
            results.push({ browser: browserType.name(), check: name, ok: true });
          } catch (error) {
            results.push({ browser: browserType.name(), check: name, ok: false, error: error.message });
          } finally {
            await session.close();
          }
        };
        await run('desktop sizes, row states and density', {}, desktopChecks);
        await run('contrast (light)', {}, contrastChecks);
        await run('contrast (dark)', { dark: true }, contrastChecks);
        for (const phone of PHONES) await run(phone.name, { ...phone, mobile: true }, phoneChecks);
      } finally {
        await browser.close();
      }
    }
  } finally {
    await server.close();
  }
  const failed = results.filter(result => !result.ok);
  if (args.json) console.log(JSON.stringify({ ok: failed.length === 0, results }, null, 2));
  else
    for (const result of results)
      console.log(
        `${result.ok ? 'ok  ' : 'FAIL'} ${result.browser} ${result.check}${result.error ? `: ${result.error}` : ''}`,
      );
  if (failed.length) process.exitCode = 1;
}

await main();
