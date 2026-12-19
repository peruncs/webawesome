// Hydration fixture for wa-pcs-file-upload.
// Both stages: a deterministic transport is injected, then one dropped file starts automatically
// and completes with exactly one wa-pcs-upload-start and one wa-pcs-upload-complete.
// The reload stage repeats the check on a fresh page.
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

export async function verify(page, { stage }) {
  await setup(page);
  await page.evaluate(() => {
    const upload = document.getElementById('upload');
    const picker = upload.shadowRoot.querySelector('wa-pcs-file-input');
    const dropzone = picker.shadowRoot.querySelector('[part~="dropzone"]');
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File(['abc'], 'photo.png', { type: 'image/png' }));
    dropzone.dispatchEvent(
      new DragEvent('drop', { bubbles: true, cancelable: true, composed: true, dataTransfer }),
    );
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
  const items = await page.evaluate(() => document.getElementById('upload').items.map(item => ({ status: item.status, name: item.file.name })));
  assert.equal(items.length, 1, 'queue must contain one item');
  assert.equal(items[0].name, 'photo.png');
  assert.equal(items[0].status, 'completed');
}
