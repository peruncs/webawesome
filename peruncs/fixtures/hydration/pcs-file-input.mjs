// Hydration fixture for wa-pcs-file-input.
// initial: dropping note.txt emits one input and one change and submits the File under `doc`.
// reload: dropping then clicking clear emits one wa-clear and removes the form value.
import assert from 'node:assert/strict';

async function dropNote(page) {
  await page.evaluate(() => {
    const el = document.getElementById('doc');
    const dropzone = el.shadowRoot.querySelector('[part~="dropzone"]');
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File(['hello world'], 'note.txt', { type: 'text/plain' }));
    dropzone.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, composed: true, dataTransfer }));
  });
}

export async function verify(page, { stage }) {
  await page.waitForFunction(() => Boolean(customElements.get('wa-pcs-file-input')));
  await page.evaluate(async () => {
    const el = document.getElementById('doc');
    await el.updateComplete;
  });
  await page.evaluate(() => {
    window.__pcsEvents = { input: 0, change: 0, clear: 0 };
    const el = document.getElementById('doc');
    el.addEventListener('input', () => {
      window.__pcsEvents.input += 1;
    });
    el.addEventListener('change', () => {
      window.__pcsEvents.change += 1;
    });
    el.addEventListener('wa-clear', () => {
      window.__pcsEvents.clear += 1;
    });
  });

  await dropNote(page);
  await page.waitForFunction(() => window.__pcsEvents.input === 1 && window.__pcsEvents.change === 1, null, {
    timeout: 5000,
  });
  await page.waitForTimeout(50);
  let counts = await page.evaluate(() => ({ ...window.__pcsEvents }));
  assert.equal(counts.input, 1, 'drop must emit exactly one input');
  assert.equal(counts.change, 1, 'drop must emit exactly one change');
  const names = await page.evaluate(() =>
    new FormData(document.getElementById('file-form'))
      .getAll('doc')
      .map(entry => (entry instanceof File ? entry.name : String(entry))),
  );
  assert.deepEqual(names, ['note.txt'], 'form must submit the dropped file under doc');
  const summary = await page.evaluate(() =>
    document.getElementById('doc').shadowRoot.querySelector('[part~="summary"]').textContent.trim(),
  );
  assert.match(summary, /note\.txt/, 'summary must show the file name');

  if (stage === 'initial') {
    assert.equal(counts.clear, 0, 'drop must not emit wa-clear');
  } else {
    await page.locator('#doc [part~="clear-button"]').click();
    await page.waitForFunction(() => window.__pcsEvents.clear === 1, null, { timeout: 5000 });
    await page.waitForTimeout(50);
    counts = await page.evaluate(() => ({ ...window.__pcsEvents }));
    assert.equal(counts.clear, 1, 'clear must emit exactly one wa-clear');
    assert.equal(counts.input, 2, 'clear must emit an additional input');
    assert.equal(counts.change, 2, 'clear must emit an additional change');
    const remaining = await page.evaluate(
      () => new FormData(document.getElementById('file-form')).getAll('doc').length,
    );
    assert.equal(remaining, 0, 'cleared input must submit nothing');
  }
}
