// Hydration fixture for wa-pcs-image-cropper.
// initial: a small canvas PNG is assigned, then clicking the built-in Apply button emits one apply event.
// reload: the same setup, then clicking the built-in Cancel button emits one cancel event with no detail.
import assert from 'node:assert/strict';

async function setup(page) {
  await page.waitForFunction(() => Boolean(customElements.get('wa-pcs-image-cropper')));
  await page.evaluate(async () => {
    const el = document.getElementById('cropper');
    await el.updateComplete;
    window.__cropEvents = { apply: 0, cancel: 0, detail: null };
    el.addEventListener('wa-pcs-crop-apply', event => {
      window.__cropEvents.apply += 1;
      window.__cropEvents.detail = event.detail?.crop ?? null;
    });
    el.addEventListener('wa-pcs-crop-cancel', event => {
      window.__cropEvents.cancel += 1;
      window.__cropEvents.detail = event.detail ?? 'none';
    });
    const canvas = document.createElement('canvas');
    canvas.width = 80;
    canvas.height = 40;
    const context = canvas.getContext('2d');
    context.fillStyle = '#3366cc';
    context.fillRect(0, 0, 80, 40);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    el.file = new File([blob], 'sample.png', { type: 'image/png' });
  });
  await page.waitForFunction(() => {
    const el = document.getElementById('cropper');
    const button = el?.shadowRoot?.querySelector('[data-action="apply"]');
    return Boolean(el && el.crop && button && !button.disabled);
  });
}

export async function verify(page, { stage }) {
  await setup(page);

  if (stage === 'initial') {
    await page.locator('#cropper [data-action="apply"]').click();
    await page.waitForFunction(() => window.__cropEvents.apply === 1, null, { timeout: 5000 });
    await page.waitForTimeout(50);
    const state = await page.evaluate(() => ({ ...window.__cropEvents }));
    assert.equal(state.apply, 1, 'expected exactly one wa-pcs-crop-apply');
    assert.equal(state.cancel, 0, 'expected no wa-pcs-crop-cancel');
    assert.ok(state.detail && typeof state.detail === 'object', 'apply event must carry crop detail');
    for (const key of ['x', 'y', 'width', 'height']) {
      assert.equal(typeof state.detail[key], 'number', `crop.${key} must be a number`);
    }
    assert.ok(state.detail.width > 0 && state.detail.height > 0, 'crop must have a positive size');
  } else {
    await page.locator('#cropper [data-action="cancel"]').click();
    await page.waitForFunction(() => window.__cropEvents.cancel === 1, null, { timeout: 5000 });
    await page.waitForTimeout(50);
    const state = await page.evaluate(() => ({ ...window.__cropEvents }));
    assert.equal(state.cancel, 1, 'expected exactly one wa-pcs-crop-cancel');
    assert.equal(state.apply, 0, 'expected no wa-pcs-crop-apply');
    assert.equal(state.detail, 'none', 'cancel event must have no detail');
  }
}
