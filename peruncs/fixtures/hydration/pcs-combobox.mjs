// Hydration fixture for wa-pcs-combobox.
// initial: focusing and pressing ArrowDown opens the listbox with exactly one wa-show.
// reload: clicking the clear button empties the value and emits one wa-clear, input and change.
import assert from 'node:assert/strict';

export async function verify(page, { stage }) {
  await page.waitForFunction(() => Boolean(customElements.get('wa-pcs-combobox')));
  await page.evaluate(async () => {
    const el = document.getElementById('country');
    await el.updateComplete;
  });
  await page.evaluate(() => {
    window.__pcsEvents = { show: 0, hide: 0, clear: 0, input: 0, change: 0 };
    const el = document.getElementById('country');
    const pairs = [
      ['wa-show', 'show'],
      ['wa-hide', 'hide'],
      ['wa-clear', 'clear'],
      ['input', 'input'],
      ['change', 'change'],
    ];
    for (const [name, key] of pairs) {
      el.addEventListener(name, () => {
        window.__pcsEvents[key] += 1;
      });
    }
  });

  if (stage === 'initial') {
    const input = page.locator('#country input[part~="display-input"]');
    await input.click();
    await page.keyboard.press('ArrowDown');
    await page.waitForFunction(() => window.__pcsEvents.show === 1, null, { timeout: 5000 });
    await page.waitForTimeout(50);
    const counts = await page.evaluate(() => ({ ...window.__pcsEvents }));
    assert.equal(counts.show, 1, 'expected exactly one wa-show');
    assert.equal(counts.clear, 0, 'expected no wa-clear');
    const value = await page.evaluate(() => document.getElementById('country').value);
    assert.equal(value, 'BG', 'value must stay BG after opening');
  } else {
    await page.locator('#country [part~="clear-button"]').click();
    await page.waitForFunction(() => window.__pcsEvents.clear === 1, null, { timeout: 5000 });
    await page.waitForTimeout(50);
    const counts = await page.evaluate(() => ({ ...window.__pcsEvents }));
    assert.equal(counts.clear, 1, 'expected exactly one wa-clear');
    assert.equal(counts.input, 1, 'expected exactly one input');
    assert.equal(counts.change, 1, 'expected exactly one change');
    const value = await page.evaluate(() => document.getElementById('country').value);
    assert.equal(value, null, 'value must be cleared');
  }
}
