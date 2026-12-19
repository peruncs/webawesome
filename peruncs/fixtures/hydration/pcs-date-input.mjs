// Hydration fixture for wa-pcs-date-input.
// initial: the form submits 2026-10-10 and clicking the toggle opens the popup with one wa-show.
// reload: opening the popup and pressing Escape closes it with one wa-hide and keeps the committed value.
import assert from 'node:assert/strict';

async function formValue(page) {
  return page.evaluate(() => new FormData(document.getElementById('date-form')).get('day'));
}

export async function verify(page, { stage }) {
  await page.waitForFunction(() => Boolean(customElements.get('wa-pcs-date-input')));
  await page.evaluate(async () => {
    const el = document.getElementById('day');
    await el.updateComplete;
  });
  await page.evaluate(() => {
    window.__pcsEvents = { show: 0, hide: 0, input: 0, change: 0 };
    const el = document.getElementById('day');
    const pairs = [
      ['wa-show', 'show'],
      ['wa-hide', 'hide'],
      ['input', 'input'],
      ['change', 'change'],
    ];
    for (const [name, key] of pairs) {
      el.addEventListener(name, () => {
        window.__pcsEvents[key] += 1;
      });
    }
  });

  assert.equal(await formValue(page), '2026-10-10', 'initial form value must be committed');

  if (stage === 'initial') {
    await page.locator('#day [part~="toggle-button"]').click();
    await page.waitForFunction(() => window.__pcsEvents.show === 1, null, { timeout: 5000 });
    await page.waitForTimeout(50);
    const counts = await page.evaluate(() => ({ ...window.__pcsEvents }));
    assert.equal(counts.show, 1, 'expected exactly one wa-show');
    assert.equal(counts.hide, 0, 'expected no wa-hide');
    assert.equal(counts.input, 0, 'opening must not emit input');
    assert.equal(counts.change, 0, 'opening must not emit change');
    assert.equal(await formValue(page), '2026-10-10', 'form value must stay committed after opening');
  } else {
    await page.locator('#day [part~="toggle-button"]').click();
    await page.waitForFunction(() => window.__pcsEvents.show === 1, null, { timeout: 5000 });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__pcsEvents.hide === 1, null, { timeout: 5000 });
    await page.waitForTimeout(50);
    const counts = await page.evaluate(() => ({ ...window.__pcsEvents }));
    assert.equal(counts.hide, 1, 'expected exactly one wa-hide');
    assert.equal(counts.input, 0, 'Escape restore must not emit input');
    assert.equal(counts.change, 0, 'Escape restore must not emit change');
    assert.equal(await formValue(page), '2026-10-10', 'form value must stay committed after Escape');
    const text = await page.evaluate(() => document.getElementById('day').shadowRoot.querySelector('input').value);
    assert.equal(text, '10/10/2026', 'input text must restore the committed value in the en-US display format');
  }
}
