// Hydration fixture for wa-pcs-data-grid.
// initial: the grid enhances the light-DOM table, then clicking a row checkbox emits exactly one
// wa-pcs-grid-selection-change with selectedIds ['1'].
// reload: clicking the sortable header's sort button emits exactly one wa-sort-change for 'status'.
import assert from 'node:assert/strict';

async function setup(page) {
  await page.waitForFunction(() => Boolean(customElements.get('wa-pcs-data-grid')));
  await page.waitForFunction(
    () => {
      const grid = document.getElementById('orders');
      const table = grid?.querySelector('table');
      return Boolean(grid && table && table.getAttribute('role') === 'table');
    },
    null,
    { timeout: 5000 },
  );
  await page.evaluate(async () => {
    await customElements.whenDefined('wa-checkbox');
    const grid = document.getElementById('orders');
    await grid.updateComplete;
    const box = grid.querySelector('tbody wa-checkbox');
    if (box) {
      await box.updateComplete;
    }
    window.__gridEvents = { selection: 0, sort: 0, selectedIds: null, sortDetail: null };
    grid.addEventListener('wa-pcs-grid-selection-change', event => {
      window.__gridEvents.selection += 1;
      window.__gridEvents.selectedIds = event.detail?.selectedIds ?? null;
    });
    grid.addEventListener('wa-sort-change', event => {
      window.__gridEvents.sort += 1;
      window.__gridEvents.sortDetail = event.detail?.sort ?? null;
    });
  });
}

export async function verify(page, { stage }) {
  await setup(page);

  if (stage === 'initial') {
    await page.evaluate(() => {
      const checkbox = document.querySelector('wa-pcs-data-grid [data-row-id="1"] wa-checkbox');
      checkbox.shadowRoot.querySelector('input').click();
    });
    await page.waitForFunction(() => window.__gridEvents.selection === 1, null, { timeout: 5000 });
    await page.waitForTimeout(50);
    const state = await page.evaluate(() => ({ ...window.__gridEvents }));
    assert.equal(state.selection, 1, 'expected exactly one wa-pcs-grid-selection-change');
    assert.equal(state.sort, 0, 'expected no wa-sort-change');
    assert.deepEqual(state.selectedIds, ['1'], 'selection event must carry selectedIds');
    const selected = await page.evaluate(() => document.getElementById('orders').selectedIds);
    assert.deepEqual(selected, ['1'], 'selectedIds getter must match');
  } else {
    await page.locator('#orders th[aria-sort] button').click();
    await page.waitForFunction(() => window.__gridEvents.sort === 1, null, { timeout: 5000 });
    await page.waitForTimeout(50);
    const state = await page.evaluate(() => ({ ...window.__gridEvents }));
    assert.equal(state.sort, 1, 'expected exactly one wa-sort-change');
    assert.equal(state.selection, 0, 'expected no selection change');
    assert.ok(Array.isArray(state.sortDetail) && state.sortDetail.length === 1, 'sort detail must have one entry');
    assert.equal(state.sortDetail[0].id, 'status', 'sort entry must identify the status column');
    assert.equal(typeof state.sortDetail[0].desc, 'boolean', 'sort entry must carry desc');
  }
}
