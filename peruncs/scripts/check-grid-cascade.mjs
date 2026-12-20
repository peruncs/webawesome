// Playwright Chromium acceptance check for the wa-pcs-data-grid CSS cascade in every documented shell.
// Serves the fork fixtures and built dist-cdn locally on 127.0.0.1, so it needs no external network.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '../..');
const FIXTURE_DIR = path.join(REPO_ROOT, 'peruncs/fixtures/grid-cascade');
const DEFAULT_DIST_DIR = path.join(REPO_ROOT, 'packages/webawesome/dist-cdn');
const SHELLS = ['standard', 'storefront', 'admin-after'];
const MIME = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

function parseArgs(argv) {
  const args = { distDir: DEFAULT_DIST_DIR, json: false, shell: null };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--dist-dir') args.distDir = path.resolve(argv[++i] ?? '');
    else if (arg === '--shell') args.shell = argv[++i] ?? null;
    else if (arg === '--json') args.json = true;
    else if (arg === '--help' || arg === '-h') args.help = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return args;
}

function startFixtureServer(distDir) {
  const resolvedDist = path.resolve(distDir);
  const resolvedFixtures = path.resolve(FIXTURE_DIR);
  const server = createServer((request, response) => {
    const pathname = decodeURIComponent(new URL(request.url || '/', 'http://127.0.0.1').pathname);
    let file = null;
    if (pathname.startsWith('/dist-cdn/')) {
      file = path.resolve(resolvedDist, pathname.slice('/dist-cdn/'.length));
      if (!file.startsWith(`${resolvedDist}${path.sep}`)) file = null;
    } else if (pathname.startsWith('/grid-cascade/')) {
      const rel = pathname.slice('/grid-cascade/'.length) || 'standard.html';
      file = path.resolve(resolvedFixtures, rel);
      if (!file.startsWith(`${resolvedFixtures}${path.sep}`)) file = null;
    } else if (pathname === '/') {
      response.writeHead(302, { Location: '/grid-cascade/standard.html' });
      response.end();
      return;
    }
    if (!file || !existsSync(file)) {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Not found');
      return;
    }
    const ext = path.extname(file);
    response.writeHead(200, {
      'Content-Type': MIME[ext] ?? 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    response.end(readFileSync(file));
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      resolve({
        url: `http://127.0.0.1:${port}`,
        close: () =>
          new Promise(done => {
            server.closeAllConnections?.();
            server.close(() => done());
          }),
      });
    });
  });
}

async function collectMetrics(page) {
  return page.evaluate(async () => {
    const cs = (el, pseudo) => getComputedStyle(el, pseudo);
    const px = value => {
      const number = Number.parseFloat(value);
      return Number.isFinite(number) ? number : 0;
    };
    const displayValue = (el, prop) => cs(el)[prop];
    const probeGap = property => {
      const probe = document.createElement('div');
      probe.style.cssText = `position:absolute;visibility:hidden;display:flex;gap:var(${property})`;
      document.body.append(probe);
      const value = cs(probe).gap;
      probe.remove();
      return value;
    };
    const textAlignKind = value => {
      if (value === 'start' || value === 'left') return 'start';
      if (value === 'end' || value === 'right') return 'end';
      return value;
    };

    const shell = document.querySelector('.shell');
    const grid = document.querySelector('#grid');
    const table = grid.querySelector('table.data-grid');
    const cell = document.querySelector('#grid-cell-name');
    const amountCell = document.querySelector('#grid-cell-amount');
    const actionsCell = table.querySelector('td[data-col="actions"]');
    const lastCell = table.querySelector('tbody tr:last-child td:nth-child(2)');
    const overrideCell = document.querySelector('#override-cell-name');
    const overrideTable = document.querySelector('#override-grid table.data-grid');
    const batchActions = grid.querySelector('.data-grid-batch-actions');
    const cardsGrid = document.querySelector('#cards-grid');
    const cardsTable = cardsGrid.querySelector('table.data-grid');
    const cardsRow = cardsTable.querySelector('tbody tr');
    const cardsCell = document.querySelector('#card-cell-name');
    const cardsHead = cardsTable.querySelector('thead');
    const cardsBody = cardsTable.querySelector('tbody');
    const cardsSort = cardsGrid.querySelector('.data-grid-sort-select');
    const stack = document.querySelector('#stack');
    const gapS = document.querySelector('#gap-s');
    const gapXL = document.querySelector('#gap-xl');
    const hidden = document.querySelector('#visually-hidden');
    const button = document.querySelector('#non-grid-button');
    const input = document.querySelector('#non-grid-input');
    const buttonPart =
      button.shadowRoot?.querySelector('[part~="button"]') ?? button.shadowRoot?.querySelector('button');
    const inputPart =
      input.shadowRoot?.querySelector('[part~="input-wrapper"]') ?? input.shadowRoot?.querySelector('input');
    const inputControl = input.shadowRoot?.querySelector('input');
    const plainTable = document.querySelector('#plain-table');
    const plainCell = document.querySelector('#plain-cell');

    let uaBaseline = null;
    const iframe = document.createElement('iframe');
    iframe.style.cssText = 'position:absolute;inline-size:0;block-size:0;border:0;visibility:hidden';
    await new Promise(resolve => {
      iframe.onload = resolve;
      iframe.srcdoc = '<!doctype html><table><tbody><tr><td id="baseline-cell">x</td></tr></tbody></table>';
      document.body.append(iframe);
    });
    try {
      const doc = iframe.contentDocument;
      const baseCell = doc.getElementById('baseline-cell');
      const baseTable = doc.querySelector('table');
      const baseCellStyle = getComputedStyle(baseCell);
      const baseTableStyle = getComputedStyle(baseTable);
      uaBaseline = {
        cellPaddingTop: baseCellStyle.paddingTop,
        cellPaddingLeft: baseCellStyle.paddingLeft,
        cellVerticalAlign: baseCellStyle.verticalAlign,
        cellTextAlign: textAlignKind(baseCellStyle.textAlign),
        tableBorderCollapse: baseTableStyle.borderCollapse,
      };
    } finally {
      iframe.remove();
    }

    return {
      grid: {
        layout: table.dataset.layout,
        hostWidth: grid.getBoundingClientRect().width,
        hostClientWidth: grid.clientWidth,
        hostContainerType: cs(grid).containerType,
        tableWidth: table.getBoundingClientRect().width,
        tableBorderCollapse: cs(table).borderCollapse,
        tableBorderSpacing: cs(table).borderSpacing,
        tableBorderTopWidth: cs(table).borderTopWidth,
        tableBorderTopStyle: cs(table).borderTopStyle,
        tableBorderRadius: cs(table).borderTopLeftRadius,
        cellFontSize: cs(cell).fontSize,
        cellPaddingTop: cs(cell).paddingTop,
        cellPaddingLeft: cs(cell).paddingLeft,
        cellVerticalAlign: cs(cell).verticalAlign,
        cellTextAlign: textAlignKind(cs(cell).textAlign),
        cellBorderBottomWidth: cs(cell).borderBottomWidth,
        cellBorderBottomStyle: cs(cell).borderBottomStyle,
        lastRowCellBorderBottomWidth: cs(lastCell).borderBottomWidth,
        amountTextAlign: textAlignKind(cs(amountCell).textAlign),
        actionsTextAlign: textAlignKind(cs(actionsCell).textAlign),
        batchActionsDisplay: cs(batchActions).display,
      },
      override: {
        markerColor: cs(document.querySelector('#app-marker')).color,
        tableBorderTopColor: cs(overrideTable).borderTopColor,
        cellPaddingTop: cs(overrideCell).paddingTop,
        cellPaddingLeft: cs(overrideCell).paddingLeft,
        cellBorderBottomColor: cs(overrideCell).borderBottomColor,
        cellColor: cs(overrideCell).color,
      },
      cards: {
        layout: cardsTable.dataset.layout,
        tableDisplay: cs(cardsTable).display,
        theadDisplay: cs(cardsHead).display,
        tbodyDisplay: cs(cardsBody).display,
        tbodyColumns: cs(cardsBody).gridTemplateColumns,
        sortSelectDisplay: cardsSort ? cs(cardsSort).display : null,
        rowDisplay: cs(cardsRow).display,
        rowBorderTopWidth: cs(cardsRow).borderTopWidth,
        rowBorderTopStyle: cs(cardsRow).borderTopStyle,
        cellDisplay: cs(cardsCell).display,
        cellPaddingTop: cs(cardsCell).paddingTop,
        cellPaddingLeft: cs(cardsCell).paddingLeft,
        cellTextAlign: textAlignKind(cs(cardsCell).textAlign),
        cellBeforeContent: cs(cardsCell, '::before').content,
      },
      utilities: {
        stackDisplay: cs(stack).display,
        stackDirection: cs(stack).flexDirection,
        stackGap: cs(stack).gap,
        stackGapProbe: probeGap('--wa-space-m'),
        gapSDisplay: cs(gapS).display,
        gapSGap: cs(gapS).gap,
        gapSProbe: probeGap('--wa-space-s'),
        gapXLDisplay: cs(gapXL).display,
        gapXLGap: cs(gapXL).gap,
        gapXLProbe: probeGap('--wa-space-xl'),
        visuallyHidden: {
          position: cs(hidden).position,
          width: cs(hidden).width,
          height: cs(hidden).height,
          overflow: cs(hidden).overflow,
          clipPath: cs(hidden).clipPath,
          whiteSpace: cs(hidden).whiteSpace,
          paddingTop: cs(hidden).paddingTop,
          paddingLeft: cs(hidden).paddingLeft,
        },
      },
      nonGrid: {
        buttonDefined: Boolean(customElements.get('wa-button')),
        inputDefined: Boolean(customElements.get('wa-input')),
        buttonShadow: Boolean(button.shadowRoot),
        inputShadow: Boolean(input.shadowRoot),
        buttonPartExists: Boolean(buttonPart),
        inputPartExists: Boolean(inputPart),
        buttonPartDisplay: buttonPart ? cs(buttonPart).display : null,
        inputControlDisplay: inputControl ? cs(inputControl).display : null,
        buttonPartBlockSize: buttonPart ? buttonPart.getBoundingClientRect().height : 0,
      },
      plain: {
        tableWidth: plainTable.getBoundingClientRect().width,
        shellContentWidth: shell.clientWidth - px(cs(shell).paddingLeft) - px(cs(shell).paddingRight),
        tableBorderCollapse: cs(plainTable).borderCollapse,
        tableBorderTopStyle: cs(plainTable).borderTopStyle,
        tableBorderRadius: cs(plainTable).borderTopLeftRadius,
        tableDataLayout: plainTable.dataset.layout ?? null,
        cellFontSize: cs(plainCell).fontSize,
        cellPaddingTop: cs(plainCell).paddingTop,
        cellPaddingLeft: cs(plainCell).paddingLeft,
        cellVerticalAlign: cs(plainCell).verticalAlign,
        cellTextAlign: textAlignKind(cs(plainCell).textAlign),
        cellBeforeContent: cs(plainCell, '::before').content,
      },
      uaBaseline,
    };
  });
}

function evaluateShell(shell, metrics) {
  const failures = [];
  const check = (condition, message) => {
    if (!condition) failures.push(message);
  };
  const near = (actual, expected, tolerance, message) => {
    const a = Number.parseFloat(actual);
    check(
      Number.isFinite(a) && Math.abs(a - expected) <= tolerance,
      `${message}: expected ${expected} ± ${tolerance}, got ${actual}`,
    );
  };
  const grid = metrics.grid;
  const fontSize = Number.parseFloat(grid.cellFontSize);
  check(grid.layout === 'table', `grid: table layout expected, got ${grid.layout}`);
  check(String(grid.hostContainerType).includes('inline-size'), `grid: container-type ${grid.hostContainerType}`);
  check(grid.tableBorderCollapse === 'separate', `grid: table border-collapse ${grid.tableBorderCollapse}`);
  near(grid.tableBorderSpacing, 0, 0.1, 'grid: border-spacing');
  near(grid.tableWidth, grid.hostWidth, 1.5, 'grid: table width equals host width');
  check(Number.parseFloat(grid.tableBorderTopWidth) > 0, `grid: table border width ${grid.tableBorderTopWidth}`);
  check(grid.tableBorderTopStyle === 'solid', `grid: table border style ${grid.tableBorderTopStyle}`);
  check(Number.parseFloat(grid.tableBorderRadius) > 0, `grid: table border radius ${grid.tableBorderRadius}`);
  near(grid.cellPaddingTop, fontSize * 0.3, 0.7, 'grid: compact cell padding-block');
  near(grid.cellPaddingLeft, fontSize * 0.7, 0.9, 'grid: compact cell padding-inline');
  check(grid.cellVerticalAlign === 'middle', `grid: cell vertical-align ${grid.cellVerticalAlign}`);
  check(grid.cellTextAlign === 'start', `grid: cell text-align ${grid.cellTextAlign}`);
  check(Number.parseFloat(grid.cellBorderBottomWidth) > 0, `grid: cell border width ${grid.cellBorderBottomWidth}`);
  check(grid.cellBorderBottomStyle === 'solid', `grid: cell border style ${grid.cellBorderBottomStyle}`);
  near(grid.lastRowCellBorderBottomWidth, 0, 0.1, 'grid: last row bottom border');
  check(grid.amountTextAlign === 'end', `grid: amount alignment ${grid.amountTextAlign}`);
  check(grid.actionsTextAlign === 'end', `grid: actions alignment ${grid.actionsTextAlign}`);
  check(
    grid.batchActionsDisplay === 'flex',
    `wa-utilities layer must override grid wa-base: batch actions display ${grid.batchActionsDisplay}`,
  );

  const override = metrics.override;
  check(override.markerColor === 'rgb(12, 34, 56)', `app override: marker color ${override.markerColor}`);
  near(override.cellPaddingTop, 24, 0.1, 'app override: grid cell padding-block');
  near(override.cellPaddingLeft, 20, 0.1, 'app override: grid cell padding-inline');
  check(
    override.cellBorderBottomColor === 'rgb(12, 34, 56)',
    `app override: cell border color ${override.cellBorderBottomColor}`,
  );
  check(override.cellColor === 'rgb(12, 34, 56)', `app override: cell color ${override.cellColor}`);
  check(
    override.tableBorderTopColor === 'rgb(12, 34, 56)',
    `app override: table border color ${override.tableBorderTopColor}`,
  );

  const cards = metrics.cards;
  check(cards.layout === 'cards', `cards: layout expected cards, got ${cards.layout}`);
  check(cards.tableDisplay === 'block', `cards: table display ${cards.tableDisplay}`);
  check(cards.theadDisplay === 'none', `cards: thead display ${cards.theadDisplay}`);
  check(cards.tbodyDisplay === 'grid', `cards: tbody display ${cards.tbodyDisplay}`);
  check(cards.tbodyColumns !== 'none', `cards: tbody columns ${cards.tbodyColumns}`);
  check(cards.sortSelectDisplay === 'block', `cards: sort select display ${cards.sortSelectDisplay}`);
  check(cards.rowDisplay === 'block', `cards: row display ${cards.rowDisplay}`);
  check(Number.parseFloat(cards.rowBorderTopWidth) > 0, `cards: row border width ${cards.rowBorderTopWidth}`);
  check(cards.rowBorderTopStyle === 'solid', `cards: row border style ${cards.rowBorderTopStyle}`);
  check(cards.cellDisplay === 'flow-root', `cards: cell display ${cards.cellDisplay}`);
  check(cards.cellTextAlign === 'end', `cards: cell alignment ${cards.cellTextAlign}`);
  check(String(cards.cellBeforeContent).includes('Name'), `cards: cell label ${cards.cellBeforeContent}`);
  check(
    Number.parseFloat(cards.cellPaddingLeft) > Number.parseFloat(grid.cellPaddingLeft) + 20,
    `cards: cell inline padding ${cards.cellPaddingLeft}`,
  );

  const utilities = metrics.utilities;
  check(utilities.stackDisplay === 'flex', `wa-stack display ${utilities.stackDisplay}`);
  check(utilities.stackDirection === 'column', `wa-stack direction ${utilities.stackDirection}`);
  near(utilities.stackGap, Number.parseFloat(utilities.stackGapProbe), 0.1, 'wa-stack gap');
  check(Number.parseFloat(utilities.stackGap) > 0, `wa-stack gap ${utilities.stackGap}`);
  check(utilities.gapSDisplay === 'flex', `wa-gap-s display ${utilities.gapSDisplay}`);
  check(utilities.gapXLDisplay === 'flex', `wa-gap-xl display ${utilities.gapXLDisplay}`);
  near(utilities.gapSGap, Number.parseFloat(utilities.gapSProbe), 0.1, 'wa-gap-s gap');
  near(utilities.gapXLGap, Number.parseFloat(utilities.gapXLProbe), 0.1, 'wa-gap-xl gap');
  check(
    Number.parseFloat(utilities.gapXLGap) > Number.parseFloat(utilities.gapSGap),
    `wa-gap-xl (${utilities.gapXLGap}) must exceed wa-gap-s (${utilities.gapSGap})`,
  );
  const hidden = utilities.visuallyHidden;
  check(hidden.position === 'absolute', `wa-visually-hidden position ${hidden.position}`);
  check(hidden.width === '1px', `wa-visually-hidden width ${hidden.width}`);
  check(hidden.height === '1px', `wa-visually-hidden height ${hidden.height}`);
  check(hidden.overflow === 'hidden', `wa-visually-hidden overflow ${hidden.overflow}`);
  check(
    String(hidden.clipPath).replace(/\s+/g, '') === 'inset(50%)',
    `wa-visually-hidden clip-path ${hidden.clipPath}`,
  );
  check(hidden.whiteSpace === 'nowrap', `wa-visually-hidden white-space ${hidden.whiteSpace}`);
  near(hidden.paddingTop, 0, 0.1, 'wa-visually-hidden padding-top');
  near(hidden.paddingLeft, 0, 0.1, 'wa-visually-hidden padding-left');

  const nonGrid = metrics.nonGrid;
  check(nonGrid.buttonDefined && nonGrid.inputDefined, 'non-grid controls must be defined');
  check(nonGrid.buttonShadow && nonGrid.inputShadow, 'non-grid controls must render shadow DOM');
  check(nonGrid.buttonPartExists, 'wa-button part button must exist');
  check(nonGrid.inputPartExists, 'wa-input input part must exist');
  check(
    ['flex', 'inline-flex'].includes(nonGrid.buttonPartDisplay),
    `wa-button part display ${nonGrid.buttonPartDisplay}`,
  );
  check(nonGrid.inputControlDisplay !== 'none', `wa-input internal input display ${nonGrid.inputControlDisplay}`);
  check(nonGrid.buttonPartBlockSize > 10, `wa-button height ${nonGrid.buttonPartBlockSize}`);

  const plain = metrics.plain;
  check(plain.tableDataLayout === null, `plain table data-layout ${plain.tableDataLayout}`);
  check(plain.tableBorderRadius === '0px', `plain table border radius ${plain.tableBorderRadius}`);
  check(plain.cellBeforeContent === 'none', `plain table cell ::before ${plain.cellBeforeContent}`);
  check(
    Math.abs(Number.parseFloat(plain.cellPaddingTop) - Number.parseFloat(grid.cellPaddingTop)) > 0.5 ||
      Math.abs(Number.parseFloat(plain.cellPaddingLeft) - Number.parseFloat(grid.cellPaddingLeft)) > 0.5,
    `plain table cell padding (${plain.cellPaddingTop} ${plain.cellPaddingLeft}) must differ from grid cell padding`,
  );
  const plainFontSize = Number.parseFloat(plain.cellFontSize);
  if (shell === 'storefront') {
    const baseline = metrics.uaBaseline;
    check(baseline !== null, 'storefront: UA baseline table missing');
    near(plain.cellPaddingTop, Number.parseFloat(baseline.cellPaddingTop), 0.1, 'plain table UA padding-top');
    near(plain.cellPaddingLeft, Number.parseFloat(baseline.cellPaddingLeft), 0.1, 'plain table UA padding-left');
    check(
      plain.cellVerticalAlign === baseline.cellVerticalAlign,
      `plain table UA vertical-align ${plain.cellVerticalAlign} vs ${baseline.cellVerticalAlign}`,
    );
    check(
      plain.tableBorderCollapse === baseline.tableBorderCollapse,
      `plain table UA border-collapse ${plain.tableBorderCollapse} vs ${baseline.tableBorderCollapse}`,
    );
  } else {
    near(plain.cellPaddingTop, plainFontSize * 0.75, 0.5, 'plain table native padding-top');
    near(plain.cellPaddingLeft, plainFontSize * 0.75, 0.5, 'plain table native padding-left');
    check(plain.cellVerticalAlign === 'top', `plain table native vertical-align ${plain.cellVerticalAlign}`);
    check(plain.tableBorderCollapse === 'collapse', `plain table native border-collapse ${plain.tableBorderCollapse}`);
    near(plain.tableWidth, plain.shellContentWidth, 2, 'plain table native width');
    check(plain.cellTextAlign === 'start', `plain table native text-align ${plain.cellTextAlign}`);
  }
  return failures;
}

async function checkShell(browser, baseUrl, shell) {
  const errors = [];
  const page = await browser.newPage({ viewport: { width: 1200, height: 1100 } });
  page.on('pageerror', error => errors.push(`pageerror: ${error.message}`));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(`console.error: ${message.text()}`);
  });
  page.on('requestfailed', request =>
    errors.push(`requestfailed: ${request.url()} ${request.failure()?.errorText ?? ''}`),
  );
  page.on('response', response => {
    if (response.status() >= 400) errors.push(`HTTP ${response.status()}: ${response.url()}`);
  });
  try {
    await page.goto(`${baseUrl}/grid-cascade/${shell}.html`, { waitUntil: 'load' });
    await page.waitForFunction(
      names => names.every(name => Boolean(customElements.get(name))),
      ['wa-pcs-data-grid', 'wa-button', 'wa-input', 'wa-checkbox'],
      { timeout: 15000 },
    );
    await page.waitForFunction(
      () => {
        const table = document.querySelector('#grid table.data-grid');
        const cards = document.querySelector('#cards-grid table.data-grid');
        return table?.dataset.layout === 'table' && cards?.dataset.layout === 'cards';
      },
      null,
      { timeout: 8000 },
    );
    await page.waitForTimeout(50);
    const metrics = await collectMetrics(page);
    const failures = evaluateShell(shell, metrics);
    if (shell !== 'admin-before') {
      // The card table must switch back to the table layout when the container widens.
      await page.evaluate(() => {
        document.querySelector('.narrow-shell').style.inlineSize = '720px';
      });
      try {
        await page.waitForFunction(
          () => document.querySelector('#cards-grid table.data-grid')?.dataset.layout === 'table',
          null,
          { timeout: 5000 },
        );
      } catch {
        failures.push('cards: table did not switch back to table layout after widening');
      }
    }
    return { shell, errors, failures, metrics };
  } finally {
    await page.close();
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log('Usage: node peruncs/scripts/check-grid-cascade.mjs [--dist-dir DIR] [--shell NAME] [--json]');
    return 0;
  }
  if (!existsSync(path.join(args.distDir, 'webawesome.loader.js'))) {
    throw new Error(`Built dist-cdn directory not found at ${args.distDir}; run npm run build first`);
  }
  const server = await startFixtureServer(args.distDir);
  const browser = await chromium.launch({ headless: true });
  const results = [];
  let failed = false;
  try {
    const shells = args.shell ? [args.shell] : [...SHELLS, 'admin-before'];
    for (const shell of shells) {
      const result = await checkShell(browser, server.url, shell);
      const isExpectedFailure = shell === 'admin-before';
      const observedFailure = result.failures.length > 0;
      const shellOk = result.errors.length === 0 && (isExpectedFailure ? observedFailure : !observedFailure);
      if (!shellOk) failed = true;
      results.push({ ...result, expectedFailure: isExpectedFailure, observedFailure, ok: shellOk });
    }
  } finally {
    await browser.close().catch(() => {});
    await server.close();
  }

  if (args.json) {
    console.log(JSON.stringify({ ok: !failed, results }, null, 2));
  } else {
    for (const result of results) {
      if (result.ok) {
        if (result.expectedFailure) {
          console.log(
            `Grid cascade OK: ${result.shell} fails as expected (${result.failures.length} failed check(s): ${result.failures.slice(0, 3).join('; ')})`,
          );
        } else {
          console.log(`Grid cascade OK: ${result.shell}`);
        }
      } else {
        console.error(`Grid cascade FAILED: ${result.shell}`);
        if (result.expectedFailure && !result.observedFailure) {
          console.error('  admin-before unexpectedly passed every cascade check');
        }
        for (const error of result.errors) console.error(`  error: ${error}`);
        for (const failure of result.failures) console.error(`  - ${failure}`);
      }
    }
  }
  return failed ? 1 : 0;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  try {
    process.exit(await main());
  } catch (error) {
    console.error(String(error?.stack ?? error));
    process.exit(1);
  }
}

export { checkShell, evaluateShell };
