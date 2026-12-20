// Public consumer fixture check: plain HTML multipart form, built-in uploader to a local endpoint and a
// synthetic custom transport uploader. Serves the fork fixture and built dist-cdn from 127.0.0.1 only.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { startUploadServer } from '../fixtures/upload-server.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '../..');
const FIXTURE_DIR = path.join(REPO_ROOT, 'peruncs/fixtures/public-consumer');
const DEFAULT_DIST_DIR = path.join(REPO_ROOT, 'packages/webawesome/dist-cdn');
const MIME = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

function parseArgs(argv) {
  const args = { distDir: DEFAULT_DIST_DIR, json: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--dist-dir') args.distDir = path.resolve(argv[++i] ?? '');
    else if (arg === '--json') args.json = true;
    else if (arg === '--help' || arg === '-h') args.help = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return args;
}

function startFixtureServer(distDir, uploadUrl) {
  const resolvedDist = path.resolve(distDir);
  const resolvedFixtures = path.resolve(FIXTURE_DIR);
  const html = readFileSync(path.join(resolvedFixtures, 'index.html'), 'utf8').replaceAll('__UPLOAD_URL__', uploadUrl);
  const server = createServer((request, response) => {
    const pathname = decodeURIComponent(new URL(request.url || '/', 'http://127.0.0.1').pathname);
    let file = null;
    if (pathname === '/' || pathname === '/index.html') {
      response.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-store' });
      response.end(html);
      return;
    }
    if (pathname.startsWith('/dist-cdn/')) {
      file = path.resolve(resolvedDist, pathname.slice('/dist-cdn/'.length));
      if (!file.startsWith(`${resolvedDist}${path.sep}`)) file = null;
    }
    if (!file || !existsSync(file)) {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Not found');
      return;
    }
    response.writeHead(200, {
      'Content-Type': MIME[path.extname(file)] ?? 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    response.end(readFileSync(file));
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      resolve({
        url: `http://127.0.0.1:${address.port}`,
        close: () =>
          new Promise(done => {
            server.closeAllConnections?.();
            server.close(() => done());
          }),
      });
    });
  });
}

async function addUploadFile(page, selector, filename, content) {
  await page.evaluate(
    async ({ selector, filename, content }) => {
      const upload = document.querySelector(selector);
      await customElements.whenDefined('wa-pcs-file-upload');
      await upload.updateComplete;
      upload.add([new File([content], filename, { type: 'text/plain' })]);
    },
    { selector, filename, content },
  );
}

async function waitForCompleted(page, selector) {
  await page.waitForFunction(
    selector => {
      const upload = document.querySelector(selector);
      return Boolean(upload) && upload.items.some(item => item.status === 'completed');
    },
    selector,
    { timeout: 8000 },
  );
  return page.evaluate(selector => {
    const upload = document.querySelector(selector);
    const item = upload.items.find(entry => entry.status === 'completed');
    return { status: item.status, result: item.result, name: item.file.name };
  }, selector);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log('Usage: node peruncs/scripts/check-public-consumer.mjs [--dist-dir DIR] [--json]');
    return 0;
  }
  if (!existsSync(path.join(args.distDir, 'webawesome.loader.js'))) {
    throw new Error(`Built dist-cdn directory not found at ${args.distDir}; run npm run build first`);
  }
  const uploadServer = await startUploadServer();
  const server = await startFixtureServer(args.distDir, uploadServer.url);
  const browser = await chromium.launch({ headless: true });
  const errors = [];
  const results = [];
  try {
    const page = await browser.newPage();
    page.on('pageerror', error => errors.push(`pageerror: ${error.message}`));
    page.on('console', message => {
      if (message.type() === 'error') errors.push(`console.error: ${message.text()}`);
    });
    page.on('requestfailed', request => {
      if (!request.url().includes('/upload'))
        errors.push(`requestfailed: ${request.url()} ${request.failure()?.errorText ?? ''}`);
    });
    await page.goto(server.url, { waitUntil: 'load' });
    await page.waitForFunction(
      () =>
        Boolean(window.__fixtureReady) &&
        ['native-picker', 'builtin-upload', 'custom-upload'].every(id => {
          const el = document.getElementById(id);
          return Boolean(el && el.updateComplete);
        }),
    );
    await page.evaluate(() =>
      Promise.all(
        ['native-form', 'native-picker', 'builtin-upload', 'custom-upload'].map(
          id => document.getElementById(id).updateComplete ?? Promise.resolve(),
        ),
      ),
    );

    // 1. Plain HTML multipart form with the standalone picker and real chooser events.
    const nativeContent = 'native form bytes\n';
    await page.evaluate(() => {
      const picker = document.getElementById('native-picker');
      const form = document.getElementById('native-form');
      window.__nativePickerEvents = [];
      for (const type of ['input', 'change']) {
        picker.addEventListener(type, event => {
          const files = picker.files.map(file => file.name);
          const formNames = [...new FormData(form).getAll('doc')].map(entry =>
            entry instanceof File ? entry.name : String(entry),
          );
          window.__nativePickerEvents.push({ type: event.type, files, formNames });
        });
      }
    });
    await page.locator('#native-picker input[type="file"]').setInputFiles({
      name: 'native.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from(nativeContent),
    });
    await page.waitForFunction(() => document.getElementById('native-picker').files.length === 1);
    assert.deepEqual(await page.evaluate(() => document.getElementById('native-picker').files.map(file => file.name)), [
      'native.txt',
    ]);
    assert.deepEqual(
      await page.evaluate(() => window.__nativePickerEvents),
      [
        { type: 'input', files: ['native.txt'], formNames: ['native.txt'] },
        { type: 'change', files: ['native.txt'], formNames: ['native.txt'] },
      ],
      'native picker must emit one input/change pair with synchronous FormData',
    );
    assert.equal(uploadServer.requests.length, 0, 'picking a file alone must not send a request');
    const nativeResponsePromise = page.waitForResponse(
      response => response.url().startsWith(`${uploadServer.url}/upload`) && response.request().method() === 'POST',
    );
    await page.click('#native-submit');
    const nativeResponse = await nativeResponsePromise;
    assert.equal(nativeResponse.status(), 200);
    const nativePayload = await nativeResponse.json();
    assert.equal(nativePayload.files.length, 1);
    assert.equal(nativePayload.files[0].filename, 'native.txt');
    assert.equal(nativePayload.files[0].name, 'doc');
    assert.equal(nativePayload.files[0].size, Buffer.byteLength(nativeContent));
    results.push({ check: 'native-form', ok: true });

    // 2. Independent built-in uploader to the local endpoint using rendered controls:
    // pick a file, start, confirm visible progress, cancel, and retry successfully.
    await page
      .locator('#builtin-upload wa-pcs-file-input input[type="file"]')
      .setInputFiles({ name: 'builtin.txt', mimeType: 'text/plain', buffer: Buffer.from('builtin bytes') });
    await page.waitForFunction(() => document.getElementById('builtin-upload').items.length === 1);
    assert.equal(
      await page.evaluate(() => document.getElementById('builtin-upload').items[0].status),
      'queued',
      'picking must not start work before the user starts',
    );
    await page.locator('#builtin-upload [data-action="start"]').click();
    await page.waitForFunction(() => document.getElementById('builtin-upload').items[0].status === 'transferring');
    const progressBar = page.locator('#builtin-upload [part~="progress"]').first();
    assert.equal(await progressBar.isVisible(), true, 'transferring item must show a visible progress bar');
    assert.match(await progressBar.getAttribute('label'), /Uploading/);
    await page.locator('#builtin-upload [data-action="cancel"]').click();
    await page.waitForFunction(() => document.getElementById('builtin-upload').items[0].status === 'canceled');
    await page.locator('#builtin-upload [data-action="retry"]').click();
    await page.waitForFunction(
      () =>
        document.getElementById('builtin-upload').items[0].status === 'transferring' ||
        document.getElementById('builtin-upload').items[0].status === 'completed',
    );
    const builtinResult = await waitForCompleted(page, '#builtin-upload');
    assert.equal(builtinResult.name, 'builtin.txt');
    assert.equal(builtinResult.result.status, 200);
    assert.equal(builtinResult.result.body.files[0].name, 'upload');
    assert.equal(builtinResult.result.body.files[0].filename, 'builtin.txt');
    assert.equal(builtinResult.result.body.files[0].size, 'builtin bytes'.length);
    assert.equal(await page.locator('#builtin-upload').evaluate(el => el.items[0].attempt), 2);
    results.push({ check: 'builtin-controls', ok: true });

    // 3. Independent uploader with a synthetic custom transport.
    await addUploadFile(page, '#custom-upload', 'custom.txt', 'custom bytes');
    const customComplete = page.waitForFunction(() => {
      const upload = document.getElementById('custom-upload');
      return upload.items.some(item => item.status === 'completed');
    });
    await page.evaluate(() => document.getElementById('custom-upload').start());
    await customComplete;
    const customResult = await waitForCompleted(page, '#custom-upload');
    assert.equal(customResult.name, 'custom.txt');
    assert.deepEqual(customResult.result, { status: 200, body: { synthetic: true, name: 'custom.txt', parts: 1 } });
    const customCalls = await page.evaluate(() => window.__customCalls);
    assert.equal(customCalls.length, 1);
    assert.equal(customCalls[0].parts, 1);
    assert.equal(customCalls[0].signal, true);
    results.push({ check: 'custom-upload', ok: true });

    // 4. Remove each consumer surface without disturbing the others.
    await page.evaluate(() => document.getElementById('native-section').remove());
    let state = await page.evaluate(() => ({
      native: document.getElementById('native-form'),
      builtin: document.getElementById('builtin-upload')?.isConnected,
      custom: document.getElementById('custom-upload')?.isConnected,
    }));
    assert.equal(state.native, null);
    assert.equal(state.builtin, true);
    assert.equal(state.custom, true);

    await addUploadFile(page, '#builtin-upload', 'after-native-removal.txt', 'still works');
    await page.evaluate(() => {
      const upload = document.getElementById('builtin-upload');
      const last = upload.items[upload.items.length - 1];
      upload.start(last.id);
    });
    await page.waitForFunction(() => {
      const upload = document.getElementById('builtin-upload');
      return upload.items.filter(item => item.status === 'completed').length === 2;
    });
    results.push({ check: 'removed-native-keeps-builtin', ok: true });

    await page.evaluate(() => document.getElementById('custom-section').remove());
    state = await page.evaluate(() => ({
      custom: document.getElementById('custom-upload'),
      builtin: document.getElementById('builtin-upload')?.isConnected,
      nativePicker: document.getElementById('native-picker'),
    }));
    assert.equal(state.custom, null);
    assert.equal(state.builtin, true);
    assert.equal(state.nativePicker, null);

    await addUploadFile(page, '#builtin-upload', 'after-custom-removal.txt', 'still works too');
    await page.evaluate(() => {
      const upload = document.getElementById('builtin-upload');
      const last = upload.items[upload.items.length - 1];
      upload.start(last.id);
    });
    await page.waitForFunction(() => {
      const upload = document.getElementById('builtin-upload');
      return upload.items.filter(item => item.status === 'completed').length === 3;
    });
    results.push({ check: 'removed-custom-keeps-builtin', ok: true });

    await page.evaluate(() => document.getElementById('builtin-section').remove());
    state = await page.evaluate(() => ({
      builtin: document.getElementById('builtin-upload'),
      remainingUploaders: document.querySelectorAll('wa-pcs-file-upload').length,
      remainingPickers: document.querySelectorAll('wa-pcs-file-input').length,
    }));
    assert.equal(state.builtin, null);
    assert.equal(state.remainingUploaders, 0);
    assert.equal(state.remainingPickers, 0);
    results.push({ check: 'removed-builtin-clean', ok: true });

    assert.equal(errors.length, 0, `page errors: ${errors.join('; ')}`);
  } finally {
    await browser.close().catch(() => {});
    await server.close();
    await uploadServer.close();
  }
  if (args.json) console.log(JSON.stringify({ ok: true, results }, null, 2));
  else console.log(`Public consumer OK: ${results.map(item => item.check).join(', ')}`);
  return 0;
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

export { main };
