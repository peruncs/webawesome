// Tests assert localized labels and sample names.
// cspell:disable

import { aTimeout, expect, fixture, waitUntil } from '@open-wc/testing';
import { html, type TemplateResult } from 'lit';
import type { WaPcsGridSelectionChangeEvent } from '../../events/pcs-grid-selection-change.js';
import type { WaSortChangeEvent } from '../../events/sort-change.js';
import { fixtures } from '../../internal/test/fixture.js';
import type WaPcsDataGrid from './pcs-data-grid.js';

interface WaCheckboxLike extends HTMLElement {
  checked: boolean;
  indeterminate: boolean;
  value: string;
}

interface GridOptions {
  rows?: number;
  labelledBy?: string;
  ariaLabel?: string;
  caption?: string;
  withHeading?: boolean;
  withPlainTable?: boolean;
  disabledRow?: string;
  checkedDisabled?: boolean;
  empty?: boolean;
}

function gridTemplate(options: GridOptions = {}): TemplateResult {
  const rows = options.rows ?? 3;
  const bodyRows = Array.from({ length: rows }, (_, index) => {
    const id = String(index + 1);
    const disabled = options.disabledRow === id;
    const checked = disabled && options.checkedDisabled;
    return html`
      <tr data-id=${id}>
        <td>
          <wa-checkbox class="row-select-checkbox" value=${id} ?disabled=${disabled} ?checked=${checked}>
            <span class="wa-visually-hidden">Select ${id}</span>
          </wa-checkbox>
        </td>
        <td>Name ${id}</td>
        <td>${index % 2 === 0 ? 'Open' : 'Closed'}</td>
      </tr>
    `;
  });

  return html`
    <section data-grid-root>
      ${options.withHeading === false ? '' : html`<h2 id="orders-heading">Orders</h2>`}
      <form class="data-grid-toolbar" aria-controls="orders"><input name="q" /></form>
      <wa-pcs-data-grid id="orders" size="m" density="compact" zebra>
        <div class="data-grid-batch-actions">
          <span class="batch-count">Selected</span>
          <button type="button">Remove</button>
        </div>
        <div class="data-grid-sort-select"><select aria-label="Sort by"></select></div>
        <table
          class="data-grid"
          data-grid
          aria-label=${options.ariaLabel ?? ''}
          aria-labelledby=${options.labelledBy ?? ''}
        >
          ${options.caption
            ? html`<caption>
                ${options.caption}
              </caption>`
            : ''}
          <thead>
            <tr>
              <th>
                <wa-checkbox class="select-all-checkbox">
                  <span class="wa-visually-hidden">Select all</span>
                </wa-checkbox>
              </th>
              <th data-col="name">Name</th>
              <th data-col="status" class="sortable" aria-sort="none">
                <button type="button" class="sort-button" data-action="sort" data-value="status">Status</button>
              </th>
            </tr>
          </thead>
          <tbody>
            ${options.empty
              ? html`<tr>
                  <td class="empty-state-cell" colspan="3">Nothing to show</td>
                </tr>`
              : bodyRows}
          </tbody>
        </table>
      </wa-pcs-data-grid>
      ${options.withPlainTable === false
        ? ''
        : html`<table id="plain-table">
            <tbody>
              <tr>
                <td>Untouched</td>
              </tr>
            </tbody>
          </table>`}
      <nav aria-label="Orders pages"></nav>
    </section>
  `;
}

function gridTemplateFlat(): TemplateResult {
  return html`
    <section data-grid-root>
      <h2 id="orders-heading">Orders</h2>
      <form class="data-grid-toolbar" aria-controls="orders"><input name="q" /></form>
      <wa-pcs-data-grid id="orders" size="m" density="compact" zebra>
        <div class="data-grid-batch-actions">
          <span class="batch-count">Selected</span>
          <button type="button">Remove</button>
        </div>
        <div class="data-grid-sort-select"><select aria-label="Sort by"></select></div>
        <table class="data-grid" data-grid aria-label="" aria-labelledby="">
          <thead>
            <tr>
              <th>
                <wa-checkbox class="select-all-checkbox">
                  <span class="wa-visually-hidden">Select all</span>
                </wa-checkbox>
              </th>
              <th data-col="name">Name</th>
              <th data-col="status" class="sortable" aria-sort="none">
                <button type="button" class="sort-button" data-action="sort" data-value="status">Status</button>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr data-id="1">
              <td>
                <wa-checkbox class="row-select-checkbox" value="1">
                  <span class="wa-visually-hidden">Select 1</span>
                </wa-checkbox>
              </td>
              <td>Name 1</td>
              <td>Open</td>
            </tr>
            <tr data-id="2">
              <td>
                <wa-checkbox class="row-select-checkbox" value="2">
                  <span class="wa-visually-hidden">Select 2</span>
                </wa-checkbox>
              </td>
              <td>Name 2</td>
              <td>Closed</td>
            </tr>
            <tr data-id="3">
              <td>
                <wa-checkbox class="row-select-checkbox" value="3">
                  <span class="wa-visually-hidden">Select 3</span>
                </wa-checkbox>
              </td>
              <td>Name 3</td>
              <td>Open</td>
            </tr>
          </tbody>
        </table>
      </wa-pcs-data-grid>
      <nav aria-label="Orders pages"></nav>
      <table id="plain-table">
        <tbody>
          <tr>
            <td>Untouched</td>
          </tr>
        </tbody>
      </table>
    </section>
  `;
}

function hostOf(root: Element): WaPcsDataGrid {
  return root.querySelector('wa-pcs-data-grid') as WaPcsDataGrid;
}

function tableOf(host: WaPcsDataGrid): HTMLTableElement {
  return host.querySelector('table.data-grid') as HTMLTableElement;
}

function headerOf(host: WaPcsDataGrid): WaCheckboxLike {
  return tableOf(host).querySelector('thead .select-all-checkbox') as WaCheckboxLike;
}

function rowsOf(host: WaPcsDataGrid): WaCheckboxLike[] {
  return [...tableOf(host).querySelectorAll<WaCheckboxLike>('tbody .row-select-checkbox')];
}

function barOf(host: WaPcsDataGrid): HTMLElement {
  return tableOf(host).previousElementSibling as HTMLElement;
}

function statusOf(host: WaPcsDataGrid): HTMLElement | null {
  return tableOf(host).nextElementSibling as HTMLElement | null;
}

function checkboxOf(element: Element): WaCheckboxLike {
  return element as WaCheckboxLike;
}

function clickCheckbox(element: Element): void {
  const input = element.shadowRoot?.querySelector<HTMLInputElement>('input[type="checkbox"]');

  if (input) {
    input.click();
  } else {
    (element as HTMLElement).click();
  }
}

function selectedIdsOf(events: Event[]): string[][] {
  return events.map(event => (event as WaPcsGridSelectionChangeEvent).detail.selectedIds);
}

async function settle(ms = 30): Promise<void> {
  await aTimeout(ms);
}

async function ready(host: WaPcsDataGrid): Promise<void> {
  await customElements.whenDefined('wa-pcs-data-grid');
  await customElements.whenDefined('wa-checkbox');
  await host.updateComplete;
  await settle(60);
}

for (const fixture of fixtures) {
  describe(`wa-pcs-data-grid with "${fixture.type}" rendering`, () => {
    it('enhances semantics, accessible name, card labels and layout', async () => {
      const wrapper = await fixture<HTMLElement>(gridTemplateFlat());
      const host = hostOf(wrapper);
      const table = tableOf(host);
      await ready(host);

      expect(host).to.be.instanceOf(customElements.get('wa-pcs-data-grid')!);
      expect(table.getAttribute('role')).to.equal('table');
      expect(table.querySelector('thead')!.getAttribute('role')).to.equal('rowgroup');
      expect(table.querySelector('tbody')!.getAttribute('role')).to.equal('rowgroup');
      expect(table.querySelector('tbody tr')!.getAttribute('role')).to.equal('row');
      expect([...table.querySelectorAll('thead th')].map(th => th.getAttribute('scope'))).to.deep.equal([
        'col',
        'col',
        'col',
      ]);
      expect(table.querySelector('tbody td')!.getAttribute('role')).to.equal('cell');
      expect(table.getAttribute('aria-label')).to.equal('Orders');
      expect(table.querySelector<HTMLElement>('tbody td')!.getAttribute('data-label')).to.equal('Select all');
      expect(
        [...table.querySelectorAll<HTMLElement>('tbody tr:first-child td')].map(td => td.getAttribute('data-label')),
      ).to.deep.equal(['Select all', 'Name', 'Status']);
      expect(table.dataset.layout).to.equal('table');
      expect(host.layout).to.equal('table');
      expect(table.classList.contains('has-bulk-selection')).to.equal(true);
      expect(host.querySelector('.data-grid-selectbar')).to.exist;
      expect(host.querySelector('.data-grid-selectbar')!.textContent).to.contain('Select all');
      expect(wrapper.querySelector('#plain-table')!.hasAttribute('role')).to.equal(false);
      expect(host.querySelector('[data-grid-root]')).to.equal(null);
    });

    it('selects rows, drives select-all and announces the count with one event per change', async () => {
      const wrapper = await fixture<HTMLElement>(gridTemplateFlat());
      const host = hostOf(wrapper);
      const table = tableOf(host);
      await ready(host);
      const events: Event[] = [];
      host.addEventListener('wa-pcs-grid-selection-change', event => events.push(event));
      const rows = rowsOf(host);
      const header = headerOf(host);
      const status = statusOf(host)!;

      clickCheckbox(rows[0]);
      await waitUntil(() => events.length === 1);
      expect(selectedIdsOf(events)).to.deep.equal([['1']]);
      expect(header.indeterminate).to.equal(true);
      expect(header.checked).to.equal(false);
      expect(status.textContent).to.equal('1 selected');
      expect(events[0].bubbles).to.equal(true);
      expect(events[0].composed).to.equal(true);

      clickCheckbox(header);
      await waitUntil(() => events.length === 2);
      expect(selectedIdsOf(events)[1]).to.deep.equal(['1', '2', '3']);
      expect(header.checked).to.equal(true);
      expect(header.indeterminate).to.equal(false);
      expect(status.textContent).to.equal('3 selected');
      expect(rows.every(row => checkboxOf(row).checked === true)).to.equal(true);

      clickCheckbox(header);
      await waitUntil(() => events.length === 3);
      expect(selectedIdsOf(events)[2]).to.deep.equal([]);
      expect(rows.every(row => checkboxOf(row).checked === false)).to.equal(true);
      expect(status.textContent).to.equal('None selected');
      expect(table.classList.contains('has-bulk-selection')).to.equal(true);
    });
  });
}

describe('wa-pcs-data-grid interactions', () => {
  it('supports the selectbar, selector-cell padding clicks and disabled rows', async () => {
    const wrapper = await fixture<HTMLElement>(gridTemplate({ disabledRow: '2', checkedDisabled: true }));
    const host = hostOf(wrapper);
    await ready(host);
    const events: Event[] = [];
    host.addEventListener('wa-pcs-grid-selection-change', event => events.push(event));
    const table = tableOf(host);
    const rows = rowsOf(host);
    const header = headerOf(host);
    const bar = barOf(host);

    expect(selectedIdsOf(events)).to.deep.equal([]);
    expect(host.selectedIds).to.deep.equal([]);
    expect(header.checked).to.equal(false);
    expect(header.indeterminate).to.equal(false);

    const barCheckbox = bar.querySelector('wa-checkbox') as WaCheckboxLike;
    clickCheckbox(barCheckbox);
    await waitUntil(() => events.length === 1);
    expect(selectedIdsOf(events)).to.deep.equal([['1', '3']]);
    expect(checkboxOf(rows[1]).checked).to.equal(true);
    expect(rows[1].hasAttribute('disabled')).to.equal(true);
    expect(header.checked).to.equal(true);
    expect(barCheckbox).to.have.property('checked', true);
    expect(statusOf(host)!.textContent).to.equal('2 selected');

    clickCheckbox(barCheckbox);
    await waitUntil(() => events.length === 2);
    expect(selectedIdsOf(events)[1]).to.deep.equal([]);

    const firstCell = table.querySelector<HTMLElement>('tbody tr:first-child td')!;
    firstCell.click();
    await waitUntil(() => events.length === 3);
    expect(selectedIdsOf(events)[2]).to.deep.equal(['1']);
    expect(checkboxOf(rows[0]).checked).to.equal(true);

    // Clicking the checkbox itself is not treated as a padding click.
    firstCell.click();
    await waitUntil(() => events.length === 4);
    expect(selectedIdsOf(events)[3]).to.deep.equal([]);
  });

  it('restores and clears selection programmatically without events and ignores disabled rows', async () => {
    const wrapper = await fixture<HTMLElement>(gridTemplate({ disabledRow: '2' }));
    const host = hostOf(wrapper);
    await ready(host);
    const events: Event[] = [];
    host.addEventListener('wa-pcs-grid-selection-change', event => events.push(event));
    const rows = rowsOf(host);
    const header = headerOf(host);
    const bar = barOf(host);
    const barCheckbox = bar.querySelector('wa-checkbox') as WaCheckboxLike;

    host.selectedIds = ['2', '3', 'missing'];
    await settle();
    expect(events).to.have.length(0);
    expect(checkboxOf(rows[1]).checked).to.equal(false);
    expect(checkboxOf(rows[2]).checked).to.equal(true);
    expect(host.selectedIds).to.deep.equal(['3']);
    expect(header.indeterminate).to.equal(true);
    expect(barCheckbox).to.have.property('indeterminate', true);

    host.selectedIds = ['1', '2'];
    await settle();
    expect(host.selectedIds).to.deep.equal(['1']);
    expect(checkboxOf(rows[0]).checked).to.equal(true);
    expect(checkboxOf(rows[1]).checked).to.equal(false);
    expect(checkboxOf(rows[2]).checked).to.equal(false);
    expect(events).to.have.length(0);

    host.clearSelection();
    await settle();
    expect(host.selectedIds).to.deep.equal([]);
    expect(events).to.have.length(0);
    expect(header.indeterminate).to.equal(false);
    expect(header.checked).to.equal(false);
    expect(statusOf(host)?.textContent ?? '').to.equal('');
  });

  it('hides select-all controls for empty or non-selectable grids and keeps header cells over records', async () => {
    const emptyWrapper = await fixture<HTMLElement>(gridTemplate({ empty: true }));
    const emptyHost = hostOf(emptyWrapper);
    await ready(emptyHost);
    const emptyTable = tableOf(emptyHost);
    const emptyHeader = headerOf(emptyHost);
    const emptyHeaderCell = emptyHeader.closest('th')!;

    expect(emptyHeader.hidden).to.equal(true);
    expect(emptyHeaderCell.hasAttribute('hidden')).to.equal(true);
    expect((emptyTable.previousElementSibling as HTMLElement).hidden).to.equal(true);
    expect(emptyTable.querySelector<HTMLElement>('.empty-state-cell')!.hasAttribute('data-label')).to.equal(false);

    emptyWrapper.remove();

    const disabledWrapper = await fixture<HTMLElement>(gridTemplate({ rows: 1, disabledRow: '1' }));
    const disabledHost = hostOf(disabledWrapper);
    await ready(disabledHost);
    const disabledTable = tableOf(disabledHost);
    const disabledHeader = headerOf(disabledHost);
    const disabledHeaderCell = disabledHeader.closest('th')!;

    expect(disabledHeader.hidden).to.equal(true);
    expect(disabledHeaderCell.hasAttribute('hidden')).to.equal(false);
    expect((disabledTable.previousElementSibling as HTMLElement).hidden).to.equal(true);
  });

  it('switches between table and card layouts', async () => {
    const wrapper = await fixture<HTMLElement>(gridTemplate());
    const host = hostOf(wrapper);
    await ready(host);
    const table = tableOf(host);

    host.style.inlineSize = '320px';
    await waitUntil(() => table.dataset.layout === 'cards', 'layout switches to cards');
    expect(host.layout).to.equal('cards');
    const bar = barOf(host);
    expect(getComputedStyle(bar).display).to.equal('flex');

    host.style.inlineSize = '700px';
    await waitUntil(() => table.dataset.layout === 'table', 'layout switches to table');
    expect(host.layout).to.equal('table');
    await settle();
    expect(getComputedStyle(bar).display).to.equal('none');
  });

  it('applies the busy lock to row parts and preserves external inert subtrees', async () => {
    const wrapper = await fixture<HTMLElement>(gridTemplate());
    const host = hostOf(wrapper);
    await ready(host);
    const table = tableOf(host);
    const tbody = table.querySelector('tbody')!;
    const header = headerOf(host);
    const bar = barOf(host);
    const batch = host.querySelector<HTMLElement>('.data-grid-batch-actions')!;
    const sortSelect = host.querySelector<HTMLElement>('.data-grid-sort-select')!;
    const events: Event[] = [];
    host.addEventListener('wa-sort-change', event => events.push(event));
    const button = document.createElement('button');
    button.textContent = 'Row action';
    tbody.querySelector('td:last-child')!.append(button);
    button.focus();
    expect(document.activeElement).to.equal(button);

    sortSelect.inert = true;
    host.busy = true;
    await host.updateComplete;
    await settle(10);

    expect(table.getAttribute('aria-busy')).to.equal('true');
    expect(tbody.inert).to.equal(true);
    expect(tbody.hasAttribute('data-grid-inert')).to.equal(true);
    expect(header.inert).to.equal(true);
    expect(bar.inert).to.equal(true);
    expect(batch.inert).to.equal(true);
    expect(sortSelect.inert).to.equal(true);
    expect(sortSelect.hasAttribute('data-grid-inert')).to.equal(false);
    expect(tbody.contains(document.activeElement)).to.equal(false);

    (table.querySelector('.sort-button') as HTMLButtonElement).click();
    expect(events).to.have.length(1);
    expect((events[0] as WaSortChangeEvent).detail.sort).to.deep.equal([{ id: 'status', desc: false }]);

    host.busy = false;
    await host.updateComplete;
    await settle(10);
    expect(table.getAttribute('aria-busy')).to.equal('false');
    expect(tbody.inert).to.equal(false);
    expect(tbody.hasAttribute('data-grid-inert')).to.equal(false);
    expect(header.inert).to.equal(false);
    expect(bar.inert).to.equal(false);
    expect(batch.inert).to.equal(false);
    expect(sortSelect.inert).to.equal(true);
  });

  it('emits sort intent from the current aria-sort or class state without changing markup', async () => {
    const wrapper = await fixture<HTMLElement>(gridTemplate());
    const host = hostOf(wrapper);
    await ready(host);
    const events: WaSortChangeEvent[] = [];
    host.addEventListener('wa-sort-change', event => events.push(event as WaSortChangeEvent));
    const headerCell = tableOf(host).querySelector('th.sortable')!;
    const button = headerCell.querySelector<HTMLButtonElement>('.sort-button')!;

    button.click();
    expect(events.map(event => event.detail.sort)).to.deep.equal([[{ id: 'status', desc: false }]]);
    expect(headerCell.getAttribute('aria-sort')).to.equal('none');
    expect(headerCell.classList.contains('asc')).to.equal(false);

    headerCell.classList.add('asc');
    headerCell.setAttribute('aria-sort', 'ascending');
    button.click();
    expect(events.map(event => event.detail.sort)[1]).to.deep.equal([{ id: 'status', desc: true }]);

    headerCell.classList.remove('asc');
    headerCell.classList.add('desc');
    headerCell.setAttribute('aria-sort', 'descending');
    button.click();
    expect(events.map(event => event.detail.sort)[2]).to.deep.equal([{ id: 'status', desc: false }]);

    headerCell.setAttribute('data-col', 'state');
    button.click();
    expect(events.map(event => event.detail.sort)[3]).to.deep.equal([{ id: 'state', desc: false }]);
  });

  it('repairs patched markup, enhances new rows and ignores nested tables', async () => {
    const wrapper = await fixture<HTMLElement>(gridTemplate());
    const host = hostOf(wrapper);
    await ready(host);
    const table = tableOf(host);
    const tbody = table.querySelector('tbody')!;

    for (const element of table.querySelectorAll('[role], [data-label], [scope]')) {
      element.removeAttribute('role');
      element.removeAttribute('data-label');
      element.removeAttribute('scope');
    }

    await settle(50);
    expect(table.getAttribute('role')).to.equal('table');
    expect(table.querySelector('tbody td')!.getAttribute('data-label')).to.equal('Select all');
    expect(table.querySelector('thead th')!.getAttribute('scope')).to.equal('col');

    tbody.insertAdjacentHTML(
      'beforeend',
      `<tr data-id="4"><td><wa-checkbox class="row-select-checkbox" value="4">Select 4</wa-checkbox></td><td>Name 4</td><td>Open</td></tr>`,
    );
    await settle(50);
    const added = tbody.lastElementChild!;
    expect(added.getAttribute('role')).to.equal('row');
    expect(added.children[1].getAttribute('data-label')).to.equal('Name');
    expect(added.children[0].getAttribute('role')).to.equal('cell');

    table.querySelector('thead th[data-col="name"]')!.textContent = 'Full name';
    await settle(50);
    expect(added.children[1].getAttribute('data-label')).to.equal('Full name');

    const firstCell = tbody.querySelector('td')!;
    firstCell.insertAdjacentHTML(
      'beforeend',
      '<table id="inner"><tbody><tr><td><wa-checkbox class="row-select-checkbox" value="inner" checked>Inner</wa-checkbox></td></tr></tbody></table>',
    );
    await settle(50);
    const inner = firstCell.querySelector('#inner')!;
    expect(inner.hasAttribute('role')).to.equal(false);
    expect(inner.querySelector('tr')!.hasAttribute('role')).to.equal(false);
    expect(inner.querySelector('td')!.hasAttribute('data-label')).to.equal(false);
    expect(headerOf(host).checked).to.equal(false);
    expect(host.selectedIds).to.deep.equal([]);
  });

  it('applies labels, accepts label attributes and falls back on broken JSON and Bulgarian', async () => {
    const wrapper = await fixture<HTMLElement>(gridTemplate());
    const host = hostOf(wrapper);
    await ready(host);
    const bar = barOf(host);
    const barCheckbox = bar.querySelector('wa-checkbox') as WaCheckboxLike;
    const events: Event[] = [];
    host.addEventListener('wa-pcs-grid-selection-change', event => events.push(event));

    expect(barCheckbox.textContent!.trim()).to.equal('Select all');
    expect(tableOf(host).querySelector('tbody td')!.getAttribute('data-label')).to.equal('Select all');

    headerOf(host).textContent = '';
    host.labels = { selectAll: 'Alle auswählen', select: 'Auswahl', selectedCount: '{value} ausgewählt' };
    await settle(50);
    expect(barCheckbox.textContent!.trim()).to.equal('Alle auswählen');
    expect(tableOf(host).querySelector('tbody td')!.getAttribute('data-label')).to.equal('Auswahl');

    clickCheckbox(rowsOf(host)[0]);
    await waitUntil(() => events.length === 1);
    expect(statusOf(host)!.textContent).to.equal('1 ausgewählt');

    host.setAttribute('labels', '{"selectAll":"Tous","bogus":1,"select":""}');
    await settle(50);
    expect(barCheckbox.textContent!.trim()).to.equal('Tous');
    expect(tableOf(host).querySelector('tbody td')!.getAttribute('data-label')).to.equal('Select');

    host.setAttribute('labels', '{broken');
    await settle(50);
    expect(barCheckbox.textContent!.trim()).to.equal('Select all');

    host.removeAttribute('labels');
    host.setAttribute('lang', 'bg');
    await settle(50);
    expect(barCheckbox.textContent!.trim()).to.equal('Избери всички');
    expect(tableOf(host).querySelector('tbody td')!.getAttribute('data-label')).to.equal('Избери');
  });

  it('keeps the header fallback label when a checkbox column has no text', async () => {
    const wrapper = await fixture<HTMLElement>(gridTemplate());
    const host = hostOf(wrapper);
    await ready(host);
    const headerCheckbox = headerOf(host);
    headerCheckbox.textContent = '';
    const label = host.querySelector('tbody td')!;
    label.setAttribute('data-label-auto', '');
    label.setAttribute('data-label', 'stale');
    await settle(50);
    expect(tableOf(host).querySelector('tbody td')!.getAttribute('data-label')).to.equal('Select');
  });

  it('keeps two grids independent', async () => {
    const wrapper = await fixture<HTMLElement>(html`
      <div>
        <section data-grid-root>
          <h2>First</h2>
          <wa-pcs-data-grid id="first">
            <table class="data-grid" data-grid>
              <thead>
                <tr>
                  <th><wa-checkbox class="select-all-checkbox">All</wa-checkbox></th>
                  <th>Name</th>
                </tr>
              </thead>
              <tbody>
                <tr data-id="a">
                  <td><wa-checkbox class="row-select-checkbox" value="a">Select a</wa-checkbox></td>
                  <td>Alpha</td>
                </tr>
              </tbody>
            </table>
          </wa-pcs-data-grid>
        </section>
        <section data-grid-root>
          <h2>Second</h2>
          <wa-pcs-data-grid id="second">
            <table class="data-grid" data-grid>
              <thead>
                <tr>
                  <th><wa-checkbox class="select-all-checkbox">All</wa-checkbox></th>
                  <th>Name</th>
                </tr>
              </thead>
              <tbody>
                <tr data-id="b">
                  <td><wa-checkbox class="row-select-checkbox" value="b">Select b</wa-checkbox></td>
                  <td>Beta</td>
                </tr>
              </tbody>
            </table>
          </wa-pcs-data-grid>
        </section>
      </div>
    `);
    const first = wrapper.querySelector('#first') as WaPcsDataGrid;
    const second = wrapper.querySelector('#second') as WaPcsDataGrid;
    await ready(first);
    await ready(second);
    const firstEvents: Event[] = [];
    const secondEvents: Event[] = [];
    first.addEventListener('wa-pcs-grid-selection-change', event => firstEvents.push(event));
    second.addEventListener('wa-pcs-grid-selection-change', event => secondEvents.push(event));

    clickCheckbox(first.querySelector('.row-select-checkbox')!);
    await waitUntil(() => firstEvents.length === 1);
    expect(first.selectedIds).to.deep.equal(['a']);
    expect(second.selectedIds).to.deep.equal([]);
    expect(secondEvents).to.have.length(0);
    expect(first.querySelector('table')!.getAttribute('aria-label')).to.equal('First');
    expect(second.querySelector('table')!.getAttribute('aria-label')).to.equal('Second');
  });

  it('shares one stylesheet per root, releases it on last disconnect and follows root moves', async () => {
    const before = [...document.adoptedStyleSheets];
    const extra = () => document.adoptedStyleSheets.filter(sheet => !before.includes(sheet));

    const wrapper = await fixture<HTMLElement>(gridTemplate({ withPlainTable: false }));
    const host = hostOf(wrapper);
    await ready(host);
    expect(extra().length).to.equal(1);

    const secondHost = document.createElement('wa-pcs-data-grid') as WaPcsDataGrid;
    secondHost.innerHTML =
      '<table class="data-grid"><thead><tr><th>Name</th></tr></thead><tbody><tr><td>A</td></tr></tbody></table>';
    document.body.append(secondHost);
    await secondHost.updateComplete;
    await settle();
    expect(extra().length).to.equal(1);
    expect(secondHost.querySelector('table')!.getAttribute('role')).to.equal('table');

    const shadowHost = document.createElement('div');
    document.body.append(shadowHost);
    const shadowRoot = shadowHost.attachShadow({ mode: 'open' });
    shadowRoot.append(host);
    await settle();
    expect(extra().length).to.equal(1);
    expect(shadowRoot.adoptedStyleSheets.length).to.equal(1);
    expect(host.querySelector('table')!.dataset.layout).to.match(/table|cards/);

    document.body.append(host);
    await settle();
    expect(extra().length).to.equal(1);
    expect(shadowRoot.adoptedStyleSheets.length).to.equal(0);

    secondHost.remove();
    host.remove();
    shadowHost.remove();
    await settle();
    expect(extra().length).to.equal(0);
  });

  it('does not duplicate listeners, observers or generated bars on reconnect', async () => {
    const wrapper = await fixture<HTMLElement>(gridTemplate({ withPlainTable: false }));
    const host = hostOf(wrapper);
    await ready(host);
    const events: Event[] = [];
    host.addEventListener('wa-pcs-grid-selection-change', event => events.push(event));

    wrapper.append(host);
    await ready(host);
    wrapper.append(host);
    await ready(host);
    expect(host.querySelectorAll('.data-grid-selectbar')).to.have.length(1);
    expect(host.querySelectorAll('.data-grid-status')).to.have.length(1);

    clickCheckbox(rowsOf(host)[0]);
    await waitUntil(() => events.length === 1);
    await settle(40);
    expect(events).to.have.length(1);
    expect(host.selectedIds).to.deep.equal(['1']);
  });

  it('is accessible', async () => {
    const wrapper = await fixture<HTMLElement>(gridTemplate());
    const host = hostOf(wrapper);
    await ready(host);
    await expect(host).to.be.accessible();
  });
});
