// Hydration fixture for wa-pcs-file-upload.
// Both stages: a deterministic transport is injected, then one dropped file starts automatically
// and completes with exactly one wa-pcs-upload-start and one wa-pcs-upload-complete.
// Then a late-inserted uploader starts an in-flight transfer and is detached; it must not emit a
// stale completion or affect the initial uploader. The reload stage repeats the check on a fresh page.
import assert from 'node:assert/strict';

async function setup(page) {
  await page.waitForFunction(() => Boolean(customElements.get('wa-pcs-file-upload')));
  await page.evaluate(async () => {
    const upload = document.getElementById('upload');
    await upload.updateComplete;
    // The inner picker must be upgraded before its dropzone can be used.
    await customElements.whenDefined('wa-pcs-file-input');
    await upload.shadowRoot.querySelector('wa-pcs-file-input').updateComplete;
    window.__up = { start: 0, complete: 0, error: 0, cancel: 0, lastResult: null };
    upload.transport = async (file, parts, ctx) => {
      ctx.progress(1, 1);
      return { status: 200, body: { ok: true, name: file.name } };
    };
    const pairs = [
      ['wa-pcs-upload-start', 'start'],
      ['wa-pcs-upload-complete', 'complete'],
      ['wa-pcs-upload-error', 'error'],
      ['wa-pcs-upload-cancel', 'cancel'],
    ];
    for (const [name, key] of pairs) {
      upload.addEventListener(name, event => {
        window.__up[key] += 1;
        if (key === 'complete') {
          window.__up.lastResult = event.detail?.result ?? null;
        }
      });
    }
  });
}

async function exerciseLateAttachment(page) {
  await page.evaluate(async () => {
    const upload = document.createElement('wa-pcs-file-upload');
    upload.id = 'late-upload';
    upload.setAttribute('label', 'Late upload');
    upload.setAttribute('auto', '');
    window.__late = { start: 0, complete: 0, error: 0, cancel: 0, signalAborted: false, resolve: null };
    upload.transport = (_file, _parts, ctx) => {
      ctx.signal.addEventListener('abort', () => {
        window.__late.signalAborted = true;
      });
      return new Promise(resolve => {
        window.__late.resolve = () => resolve({ status: 200, body: { ok: true } });
      });
    };
    for (const [name, key] of [
      ['wa-pcs-upload-start', 'start'],
      ['wa-pcs-upload-complete', 'complete'],
      ['wa-pcs-upload-error', 'error'],
      ['wa-pcs-upload-cancel', 'cancel'],
    ]) {
      upload.addEventListener(name, () => {
        window.__late[key] += 1;
      });
    }
    document.body.append(upload);
    await customElements.whenDefined('wa-pcs-file-upload');
    await upload.updateComplete;
    upload.add([new File(['late'], 'late.png', { type: 'image/png' })]);
  });
  await page.waitForFunction(() => window.__late.start === 1);
  await page.evaluate(() => {
    const upload = document.getElementById('late-upload');
    upload.remove();
    window.__lateConnected = upload.isConnected;
  });
  await page.waitForTimeout(20);
  await page.evaluate(() => {
    if (window.__late.resolve) window.__late.resolve();
  });
  await page.waitForTimeout(30);
  const state = await page.evaluate(() => ({
    connected: window.__lateConnected,
    late: { ...window.__late, resolve: undefined },
    initial: { ...window.__up },
  }));
  assert.equal(state.connected, false, 'detached uploader must not stay connected');
  assert.equal(state.late.start, 1, 'late uploader must start exactly once');
  assert.equal(state.late.complete, 0, 'detached uploader must ignore a late completion');
  assert.equal(state.late.error, 0, 'detached uploader must not report an error');
  assert.equal(state.late.signalAborted, true, 'disconnect must abort in-flight work');
  assert.equal(state.initial.start, 1, 'initial uploader must keep its single start');
  assert.equal(state.initial.complete, 1, 'initial uploader must keep its single completion');
  assert.equal(state.initial.error, 0);
}

export async function verify(page, { stage }) {
  await setup(page);
  await page.evaluate(() => {
    const upload = document.getElementById('upload');
    const picker = upload.shadowRoot.querySelector('wa-pcs-file-input');
    const dropzone = picker.shadowRoot.querySelector('[part~="dropzone"]');
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File(['abc'], 'photo.png', { type: 'image/png' }));
    dropzone.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, composed: true, dataTransfer }));
  });
  await page.waitForFunction(() => window.__up.complete === 1 || window.__up.error === 1, null, { timeout: 5000 });
  await page.waitForTimeout(50);
  const state = await page.evaluate(() => ({ ...window.__up }));
  assert.equal(state.error, 0, `upload must not fail (${stage})`);
  assert.equal(state.start, 1, 'expected exactly one wa-pcs-upload-start');
  assert.equal(state.complete, 1, 'expected exactly one wa-pcs-upload-complete');
  assert.equal(state.cancel, 0, 'expected no wa-pcs-upload-cancel');
  assert.equal(state.lastResult?.status, 200, 'complete event must carry the transport result');
  assert.equal(state.lastResult?.body?.name, 'photo.png', 'complete event must carry the response body');
  const items = await page.evaluate(() =>
    document.getElementById('upload').items.map(item => ({ status: item.status, name: item.file.name })),
  );
  assert.equal(items.length, 1, 'queue must contain one item');
  assert.equal(items[0].name, 'photo.png');
  assert.equal(items[0].status, 'completed');
  await exerciseLateAttachment(page);
  const after = await page.evaluate(() => ({
    count: document.querySelectorAll('wa-pcs-file-upload').length,
    initialConnected: document.getElementById('upload').isConnected,
    state: { ...window.__up },
  }));
  assert.equal(after.count, 1, 'only the initial uploader must remain in the document');
  assert.equal(after.initialConnected, true, 'initial uploader must remain connected');
  assert.equal(after.state.start, 1, 'late work must not add initial starts');
  assert.equal(after.state.complete, 1, 'late detach must not add initial completions');
}
