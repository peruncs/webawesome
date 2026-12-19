// Hydration fixture for wa-pcs-date-picker.
// initial: clicking a day commits it with exactly one input and one change.
// reload: focusing 2026-10-10 and pressing ArrowRight moves focus to 2026-10-11 and emits one wa-focus-day.
import assert from 'node:assert/strict';

export async function verify(page, { stage }) {
  await page.waitForFunction(() => Boolean(customElements.get('wa-pcs-date-picker')));
  await page.evaluate(async () => {
    const el = document.getElementById('picker');
    await el.updateComplete;
  });
  await page.evaluate(() => {
    window.__pcsEvents = { input: 0, change: 0, focusDay: 0, lastFocus: null };
    const el = document.getElementById('picker');
    el.addEventListener('input', () => {
      window.__pcsEvents.input += 1;
    });
    el.addEventListener('change', () => {
      window.__pcsEvents.change += 1;
    });
    el.addEventListener('wa-focus-day', event => {
      window.__pcsEvents.focusDay += 1;
      window.__pcsEvents.lastFocus = event.detail?.date ? event.detail.date.getTime() : null;
    });
  });

  if (stage === 'initial') {
    await page.locator('#picker [part="day"][data-iso="2026-10-15"]').click();
    await page.waitForFunction(() => window.__pcsEvents.input === 1 && window.__pcsEvents.change === 1, null, {
      timeout: 5000,
    });
    await page.waitForTimeout(50);
    const counts = await page.evaluate(() => ({ ...window.__pcsEvents }));
    assert.equal(counts.input, 1, 'expected exactly one input');
    assert.equal(counts.change, 1, 'expected exactly one change');
    const value = await page.evaluate(() => document.getElementById('picker').value);
    assert.equal(value, '2026-10-15', 'selected day must be committed');
  } else {
    await page.evaluate(() => {
      document.getElementById('picker').focusDay('2026-10-10');
    });
    await page.waitForFunction(() => window.__pcsEvents.focusDay >= 1, null, { timeout: 5000 });
    await page.waitForFunction(() => {
      const el = document.getElementById('picker');
      return document.activeElement === el && el.shadowRoot?.activeElement?.dataset?.iso === '2026-10-10';
    });
    const before = await page.evaluate(() => ({ ...window.__pcsEvents }));
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction(n => window.__pcsEvents.focusDay > n, before.focusDay, { timeout: 5000 });
    await page.waitForTimeout(50);
    const counts = await page.evaluate(() => ({ ...window.__pcsEvents }));
    assert.equal(counts.input, 0, 'moving focus must not emit input');
    assert.equal(counts.change, 0, 'moving focus must not emit change');
    assert.equal(counts.focusDay - before.focusDay, 1, 'ArrowRight must emit exactly one wa-focus-day');
    assert.equal(counts.lastFocus, Date.UTC(2026, 9, 11), 'wa-focus-day must carry UTC midnight of 2026-10-11');
  }
}
