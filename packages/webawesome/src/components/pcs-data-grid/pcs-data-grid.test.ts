// Tests assert localized labels and sample names.
// cspell:disable

import { aTimeout, expect, fixture, oneEvent, waitUntil } from '@open-wc/testing';
import { resetMouse, sendKeys } from '@web/test-runner-commands';
import { html, nothing, type TemplateResult } from 'lit';
import { waitForComponent } from '../../../../../peruncs/test/component-loaded.js';
import type { WaPcsGridSelectionChangeEvent } from '../../events/pcs-grid-selection-change.js';
import type { WaSortChangeEvent } from '../../events/sort-change.js';
import { fixtures } from '../../internal/test/fixture.js';
import { clickOnElement } from '../../internal/test/pointer-utilities.js';
import type WaCheckbox from '../checkbox/checkbox.js';
import type WaPcsDataGrid from './pcs-data-grid.js';

interface GridOptions {
  id?: string;
  rows?: string[];
  disabled?: string[];
  checked?: string[];
  plain?: boolean;
}

function gridTemplate({
  id = 'orders',
  rows = ['1', '2', '3'],
  disabled = [],
  checked = [],
  plain = false,
}: GridOptions = {}): TemplateResult {
  return html`
    <section>
      <h2>Orders</h2>
      <wa-pcs-data-grid id=${id} ?selectable=${!plain}>
        <div data-grid-actions><button type="button">Remove</button></div>
        <div data-grid-sort>Sort</div>
        <table>
          <thead>
            <tr>
              ${plain ? nothing : html`<th><wa-checkbox>All</wa-checkbox></th>`}
              <th data-col="name">Name</th>
              <th data-col="status" aria-sort="none"><button type="button">Status</button></th>
            </tr>
          </thead>
          <tbody>
            ${rows.length === 0
              ? html`<tr>
                  <td colspan="3">Nothing to show</td>
                </tr>`
              : nothing}
            ${rows.map(
              row => html`
                <tr data-row-id=${row}>
                  ${plain
                    ? nothing
                    : html`<td>
                        <wa-checkbox ?disabled=${disabled.includes(row)} ?checked=${checked.includes(row)}
                          >Select ${row}</wa-checkbox
                        >
                      </td>`}
                  <td>Name ${row}</td>
                  <td><button type="button">Edit</button></td>
                </tr>
              `,
            )}
          </tbody>
        </table>
      </wa-pcs-data-grid>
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

/** The same grid without nested templates, which the server renderer of the test harness cannot serialize. */
const flatTemplate = () =>
  html`<section>
    <h2>Orders</h2>
    <wa-pcs-data-grid selectable
      ><table>
        <thead>
          <tr>
            <th><wa-checkbox>All</wa-checkbox></th>
            <th>Name</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          <tr data-row-id="1">
            <td><wa-checkbox>Select 1</wa-checkbox></td>
            <td>Name 1</td>
            <td>Open</td>
          </tr>
          <tr data-row-id="2">
            <td><wa-checkbox>Select 2</wa-checkbox></td>
            <td>Name 2</td>
            <td>Open</td>
          </tr>
          <tr data-row-id="3">
            <td><wa-checkbox>Select 3</wa-checkbox></td>
            <td>Name 3</td>
            <td>Open</td>
          </tr>
        </tbody>
      </table></wa-pcs-data-grid
    >
    <table id="plain-table">
      <tbody>
        <tr>
          <td>Untouched</td>
        </tr>
      </tbody>
    </table>
  </section>`;

const tableOf = (host: Element) => host.querySelector<HTMLTableElement>(':scope > table')!;
const bodyOf = (host: Element) => tableOf(host).tBodies[0];
const headerOf = (host: Element) => tableOf(host).querySelector<WaCheckbox>('th:first-child > wa-checkbox')!;
const rowBoxes = (host: Element) =>
  Array.from(tableOf(host).querySelectorAll<WaCheckbox>('tbody td:first-child > wa-checkbox'));
const barOf = (host: Element) => host.querySelector<HTMLElement>(':scope > [data-grid-generated="select-bar"]')!;
const barBox = (host: Element) => barOf(host).querySelector<WaCheckbox>('wa-checkbox')!;
/** Announcements since the last call. */
const announced = () => {
  const entries = [...document.querySelectorAll('[role="log"] > div')];
  entries.forEach(entry => entry.remove());

  return entries.map(entry => entry.textContent);
};
const labelsOf = (row: Element) => Array.from(row.children).map(cell => cell.getAttribute('data-label'));

/** Clicks a checkbox and waits for its `change` event, which Core sends after an update. */
async function click(box: WaCheckbox): Promise<void> {
  const changed = oneEvent(box, 'change');
  box.shadowRoot!.querySelector('input')!.click();
  await changed;
}

/** Everything that shows the selection, so a test can compare it with the rows in one step. */
const shown = (host: WaPcsDataGrid) => ({
  ids: host.selectedIds,
  marked: Array.from(host.querySelectorAll<HTMLElement>('[data-selected]')).map(row => row.dataset.rowId),
  header: [headerOf(host).checked, headerOf(host).indeterminate],
  bar: [barBox(host).checked, barBox(host).indeterminate],
  state: host.matches(':state(has-selection)'),
});

const none = { ids: [], marked: [], header: [false, false], bar: [false, false], state: false };

async function ready(host: WaPcsDataGrid): Promise<void> {
  await host.updateComplete;
  await Promise.all(Array.from(host.querySelectorAll<WaCheckbox>('wa-checkbox')).map(box => box.updateComplete));
}

async function render(template: TemplateResult): Promise<WaPcsDataGrid> {
  const root = await fixture<HTMLElement>(template);
  const host = (root.matches('wa-pcs-data-grid') ? root : root.querySelector('wa-pcs-data-grid')) as WaPcsDataGrid;
  await ready(host);

  return host;
}

function selections(host: WaPcsDataGrid): string[][] {
  const seen: string[][] = [];
  host.addEventListener('wa-pcs-grid-selection-change', event =>
    seen.push((event as WaPcsGridSelectionChangeEvent).detail.selectedIds),
  );

  return seen;
}

/** Lets mutation observers run. */
const observed = () => aTimeout(0);

waitForComponent('wa-pcs-data-grid');

for (const fixture of fixtures) {
  describe(`wa-pcs-data-grid with "${fixture.type}" rendering`, () => {
    it('adds roles, an accessible name, card labels and a layout', async () => {
      const wrapper = await fixture<HTMLElement>(flatTemplate());
      const host = wrapper.querySelector<WaPcsDataGrid>('wa-pcs-data-grid')!;
      await ready(host);
      const table = tableOf(host);

      expect(table.getAttribute('role')).to.equal('table');
      expect(table.tHead!.getAttribute('role')).to.equal('rowgroup');
      expect(table.rows[1].getAttribute('role')).to.equal('row');
      expect(table.rows[0].cells[1].getAttribute('scope')).to.equal('col');
      expect(table.rows[1].cells[0].getAttribute('role')).to.equal('cell');
      expect(table.getAttribute('aria-label')).to.equal('Orders');
      expect(labelsOf(table.rows[1])).to.deep.equal(['Select', 'Name', 'Status']);
      expect(host.layout).to.equal('table');
      expect(wrapper.querySelector('#plain-table')!.hasAttribute('role')).to.equal(false);
    });

    it('selects rows with one event per change', async () => {
      const wrapper = await fixture<HTMLElement>(flatTemplate());
      const host = wrapper.querySelector<WaPcsDataGrid>('wa-pcs-data-grid')!;
      await ready(host);
      const events = selections(host);
      announced();

      await click(rowBoxes(host)[0]);
      expect(events).to.deep.equal([['1']]);
      expect(shown(host)).to.deep.equal({
        ids: ['1'],
        marked: ['1'],
        header: [false, true],
        bar: [false, true],
        state: true,
      });
      expect(announced()).to.deep.equal(['1 selected']);

      await click(headerOf(host));
      expect(events[1]).to.deep.equal(['1', '2', '3']);
      expect(announced()).to.deep.equal(['3 selected']);

      await click(headerOf(host));
      expect(events[2]).to.deep.equal([]);
      expect(shown(host)).to.deep.equal(none);
      expect(announced()).to.deep.equal(['None selected']);
      expect(events).to.have.length(3);
    });
  });
}

describe('wa-pcs-data-grid selection', () => {
  it('skips disabled rows, and the select bar and cell padding select too', async () => {
    const host = await render(gridTemplate({ disabled: ['2'], checked: ['2'] }));
    const events = selections(host);
    expect(shown(host)).to.deep.equal(none);

    await click(barBox(host));
    expect(events).to.deep.equal([['1', '3']]);
    expect(headerOf(host).checked).to.equal(true);

    await click(barBox(host));
    bodyOf(host).rows[0].cells[0].click();
    bodyOf(host).rows[1].cells[0].click();
    expect(events.slice(1)).to.deep.equal([[], ['1']]);
  });

  it('changes the selection silently through selectedIds and clearSelection()', async () => {
    const host = await render(gridTemplate({ disabled: ['2'] }));
    const events = selections(host);
    announced();

    host.selectedIds = ['2', '3', 'missing'];
    expect(shown(host)).to.deep.equal({
      ids: ['3'],
      marked: ['3'],
      header: [false, true],
      bar: [false, true],
      state: true,
    });

    host.clearSelection();
    expect(shown(host)).to.deep.equal(none);
    expect(events).to.have.length(0);
    expect(announced()).to.deep.equal([]);
  });

  it('reconciles checkbox property writes on refresh()', async () => {
    const host = await render(gridTemplate());
    const [first, second, third] = rowBoxes(host);

    first.checked = true;
    second.checked = true;
    third.disabled = true;
    host.refresh();
    expect(shown(host)).to.deep.equal({
      ids: ['1', '2'],
      marked: ['1', '2'],
      header: [true, false],
      bar: [true, false],
      state: true,
    });

    first.disabled = true;
    host.refresh();
    expect(host.selectedIds).to.deep.equal(['2']);
    expect(bodyOf(host).rows[0].hasAttribute('data-selected')).to.equal(false);
  });

  it('follows a form reset, and ignores one that is cancelled', async () => {
    const form = await fixture<HTMLFormElement>(html`<form>${gridTemplate({ checked: ['2'] })}</form>`);
    const host = form.querySelector<WaPcsDataGrid>('wa-pcs-data-grid')!;
    await ready(host);
    const initial = shown(host);
    const events = selections(host);
    expect(initial.ids).to.deep.equal(['2']);

    host.selectedIds = ['1', '2', '3'];
    form.addEventListener('reset', event => event.preventDefault(), { once: true });
    form.reset();
    await aTimeout(5);
    expect(host.selectedIds).to.deep.equal(['1', '2', '3']);
    expect(headerOf(host).checked).to.equal(true);

    form.reset();
    await aTimeout(5);
    expect(shown(host)).to.deep.equal(initial);
    expect(events).to.have.length(0);
  });

  it('keeps a select-all click that comes together with new rows', async () => {
    const host = await render(gridTemplate({ rows: ['1'] }));
    const events = selections(host);

    bodyOf(host).insertAdjacentHTML('beforeend', '<tr data-row-id="2"><td><wa-checkbox></wa-checkbox></td></tr>');
    await click(headerOf(host));
    expect(events).to.deep.equal([['1', '2']]);
  });

  it('follows replaced rows', async () => {
    const host = await render(gridTemplate());
    host.selectedIds = ['1', '2', '3'];

    bodyOf(host).innerHTML =
      '<tr data-row-id="1"><td><wa-checkbox checked></wa-checkbox></td><td>A</td><td>B</td></tr>' +
      '<tr data-row-id="9"><td><wa-checkbox></wa-checkbox></td><td>C</td><td>D</td></tr>';
    await observed();
    expect(shown(host).ids).to.deep.equal(['1']);
    expect(shown(host).marked).to.deep.equal(['1']);
    expect(headerOf(host).indeterminate).to.equal(true);
  });

  it('drops the selection and its controls when selectable is removed', async () => {
    const host = await render(gridTemplate());
    host.selectedIds = ['1'];

    host.selectable = false;
    await host.updateComplete;
    expect(host.selectedIds).to.deep.equal([]);
    expect(host.matches(':state(has-selection)')).to.equal(false);
    expect(host.querySelectorAll('[data-selected], [data-grid-generated]')).to.have.length(0);
  });

  it('hides select-all when no row can be selected', async () => {
    const empty = await render(gridTemplate({ rows: [] }));
    expect(headerOf(empty).parentElement!.hidden).to.equal(true);
    expect(barOf(empty).hidden).to.equal(true);
    expect(bodyOf(empty).rows[0].cells[0].hasAttribute('data-label')).to.equal(false);

    const disabled = await render(gridTemplate({ rows: ['1'], disabled: ['1'] }));
    expect(headerOf(disabled).hidden).to.equal(true);
    expect(headerOf(disabled).parentElement!.hidden).to.equal(false);
  });
});

describe('wa-pcs-data-grid markup', () => {
  it('repairs patched markup and labels new rows', async () => {
    const host = await render(gridTemplate());
    const table = tableOf(host);

    for (const element of Array.from(table.querySelectorAll('[role]'))) {
      ['role', 'data-label', 'scope'].forEach(name => element.removeAttribute(name));
    }

    bodyOf(host).insertAdjacentHTML(
      'beforeend',
      '<tr data-row-id="4"><td></td><td>D</td><td data-label="Own">E</td></tr>',
    );
    await observed();
    expect(table.rows[0].cells[0].getAttribute('scope')).to.equal('col');
    expect(labelsOf(table.rows[1])).to.deep.equal(['Select', 'Name', 'Status']);
    expect(labelsOf(table.rows[4])).to.deep.equal(['Select', 'Name', 'Own']);
  });

  it('updates card labels when the text node of a header changes', async () => {
    const host = await render(gridTemplate({ plain: true }));
    const table = tableOf(host);

    table.rows[0].cells[0].firstChild!.nodeValue = 'Customer';
    await observed();
    expect(labelsOf(table.rows[1])).to.deep.equal(['Customer', 'Status']);
  });

  it('updates the texts that it worked out and keeps those of the page', async () => {
    const host = await render(gridTemplate({ plain: true }));
    const table = tableOf(host);
    const [name, status] = [...table.rows[1].cells];
    const rename = async (caption: string) => {
      table.createCaption().textContent = caption;
      await observed();

      return table.getAttribute('aria-label');
    };

    expect(await rename('Customers')).to.equal('Customers');
    expect(await rename('Suppliers')).to.equal('Suppliers');
    table.setAttribute('aria-labelledby', 'plain-table');
    expect(await rename('Partners'), 'named by another element').to.equal(null);
    table.removeAttribute('aria-labelledby');
    expect(await rename('Partners')).to.equal('Partners');
    table.setAttribute('aria-label', 'All partners');
    expect(await rename('Customers'), 'named by the page').to.equal('All partners');

    name.dataset.label = 'Supplier ID';
    table.tHead!.rows[0].cells[0].textContent = 'Account';
    table.tHead!.rows[0].cells[1].textContent = 'State';
    await observed();
    expect([name.dataset.label, status.dataset.label]).to.deep.equal(['Supplier ID', 'State']);
    delete name.dataset.label;
    await observed();
    expect(name.dataset.label, 'removed by the page').to.equal('Account');

    // A copy, for example from a template, still knows which texts the grid wrote.
    table.replaceWith(table.cloneNode(true));
    tableOf(host).tHead!.rows[0].cells[1].textContent = 'Phase';
    await observed();
    expect(labelsOf(tableOf(host).rows[1])).to.deep.equal(['Account', 'Phase']);
  });

  it('removes its labels from a row that no longer has the cells of the header', async () => {
    const host = await render(gridTemplate({ plain: true }));
    const [first, second] = tableOf(host).tBodies[0].rows;
    second.cells[0].dataset.label = 'Own';

    for (const row of [first, second]) {
      row.cells[1].remove();
      row.cells[0].colSpan = 2;
    }

    await observed();
    expect([first, second].map(labelsOf)).to.deep.equal([[null], ['Own']]);
    first.cells[0].colSpan = 1;
    first.insertCell();
    await observed();
    expect(labelsOf(first), 'a normal row again').to.deep.equal(['Name', 'Status']);
  });

  it('settles after a change instead of reacting to its own writes', async () => {
    const host = await render(gridTemplate());
    let refreshes = 0;
    const refresh = host.refresh.bind(host);
    host.refresh = () => {
      refreshes += 1;
      refresh();
    };

    bodyOf(host).rows[0].remove();
    await aTimeout(50);
    expect(refreshes).to.equal(1);

    await click(rowBoxes(host)[0]);
    await aTimeout(50);
    expect(refreshes, 'selecting a row reads no structure').to.equal(1);
  });

  it('owns only its first table child', async () => {
    const host = await render(gridTemplate());
    const cell = bodyOf(host).rows[0].cells[1];
    cell.innerHTML =
      '<table><tbody><tr data-row-id="x"><td><wa-checkbox checked></wa-checkbox></td></tr></tbody></table>';
    host.insertAdjacentHTML(
      'beforeend',
      '<table id="second"><tbody><tr data-row-id="y"><td>B</td></tr></tbody></table>',
    );
    await observed();

    expect(host.selectedIds).to.deep.equal([]);
    expect(cell.querySelector('table')!.hasAttribute('role')).to.equal(false);
    expect(host.querySelector('#second')!.hasAttribute('role')).to.equal(false);
  });

  it('moves its controls to a replacement table', async () => {
    const host = await render(gridTemplate());
    host.busy = true;
    await host.updateComplete;
    const replacement = document.createElement('table');
    replacement.innerHTML = '<thead><tr><th>Name</th></tr></thead><tbody><tr><td>B</td></tr></tbody>';
    tableOf(host).replaceWith(replacement);
    await observed();

    expect(replacement.getAttribute('aria-busy')).to.equal('true');
    expect(replacement.previousElementSibling).to.equal(barOf(host));
    expect(host.querySelectorAll('[data-grid-generated]')).to.have.length(1);
  });

  it('keeps a nested grid independent in state and style', async () => {
    const outer = await render(gridTemplate({ id: 'outer' }));
    bodyOf(outer).rows[0].cells[1].append(await render(gridTemplate({ id: 'inner', rows: ['a'] })));
    const inner = outer.querySelector<WaPcsDataGrid>('#inner')!;
    inner.style.inlineSize = '700px';
    outer.style.inlineSize = '320px';
    await waitUntil(() => outer.layout === 'cards' && inner.layout === 'table');

    const outerEvents: Event[] = [];
    outer.addEventListener('wa-pcs-grid-selection-change', event => {
      if (event.target === outer) {
        outerEvents.push(event);
      }
    });
    await click(rowBoxes(inner)[0]);
    const actions = (grid: Element) => getComputedStyle(grid.querySelector(':scope > [data-grid-actions]')!).display;

    expect(inner.selectedIds).to.deep.equal(['a']);
    expect(outer.selectedIds).to.deep.equal([]);
    expect(outerEvents).to.have.length(0);
    expect([actions(inner), actions(outer)]).to.deep.equal(['flex', 'none']);
    expect(getComputedStyle(tableOf(inner)).display).to.equal('table');
    expect(getComputedStyle(tableOf(outer)).display).to.equal('block');
  });

  it('prefers the caption over the nearest heading and treats a body th as a row header', async () => {
    const host = await render(html`
      <section>
        <h2>Orders</h2>
        <wa-pcs-data-grid>
          <table>
            <caption>
              Invoice lines
            </caption>
            <tbody>
              <tr>
                <th>A</th>
                <td>Open</td>
              </tr>
            </tbody>
          </table>
        </wa-pcs-data-grid>
      </section>
    `);
    expect(tableOf(host).getAttribute('aria-label')).to.equal('Invoice lines');
    expect(bodyOf(host).rows[0].cells[0].getAttribute('role')).to.equal('rowheader');
    expect(bodyOf(host).rows[0].cells[0].getAttribute('scope')).to.equal('row');
  });
});

describe('wa-pcs-data-grid behavior', () => {
  it('switches between the table and card layouts', async () => {
    const host = await render(gridTemplate());

    host.style.inlineSize = '320px';
    await waitUntil(() => host.layout === 'cards');
    expect(getComputedStyle(barOf(host)).display).to.equal('flex');
    expect(getComputedStyle(host.querySelector('[data-grid-sort]')!).display).to.equal('block');

    host.style.inlineSize = '700px';
    await waitUntil(() => host.layout === 'table');
    expect(getComputedStyle(barOf(host)).display).to.equal('none');

    host.style.inlineSize = '320px';
    await waitUntil(() => host.layout === 'cards');
    tableOf(host).remove();
    await observed();
    expect([host.layout, host.matches(':state(cards)')], 'without a table').to.deep.equal(['table', false]);
  });

  it('asks for the next sort direction without changing the header', async () => {
    const host = await render(gridTemplate());
    const sorts: unknown[] = [];
    host.addEventListener('wa-sort-change', event => sorts.push(...(event as WaSortChangeEvent).detail.sort));
    const header = tableOf(host).querySelector('th[aria-sort]')!;

    for (const direction of ['none', 'ascending', 'descending']) {
      header.setAttribute('aria-sort', direction);
      header.querySelector('button')!.click();
      expect(header.getAttribute('aria-sort')).to.equal(direction);
    }

    expect(sorts).to.deep.equal([
      { id: 'status', desc: false },
      { id: 'status', desc: true },
      { id: 'status', desc: false },
    ]);
  });

  it('locks row controls while busy and leaves parts that others made inert', async () => {
    const host = await render(gridTemplate());
    const actions = host.querySelector<HTMLElement>('[data-grid-actions]')!;
    actions.inert = true;

    host.busy = true;
    await host.updateComplete;
    expect(tableOf(host).getAttribute('aria-busy')).to.equal('true');
    expect([bodyOf(host), headerOf(host), barOf(host)].map(part => part.inert)).to.deep.equal([true, true, true]);
    await waitUntil(() => getComputedStyle(bodyOf(host)).opacity === '0.5', 'the rows dim while they wait');

    host.busy = false;
    await host.updateComplete;
    expect(tableOf(host).getAttribute('aria-busy')).to.equal('false');
    expect([bodyOf(host), headerOf(host), barOf(host)].map(part => part.inert)).to.deep.equal([false, false, false]);
    expect(actions.inert).to.equal(true);
  });

  it('releases what it locked when the table, a part of it or the grid leaves while busy', async () => {
    const isFree = (table: HTMLTableElement) =>
      !table.querySelector('[inert], [data-grid-inert]') && table.getAttribute('aria-busy') !== 'true';

    for (const leave of ['table', 'body', 'grid'] as const) {
      const host = await render(gridTemplate());
      const page = host.parentElement!;
      const table = tableOf(host);
      const body = bodyOf(host);
      const locked = headerOf(host);
      host.busy = true;
      await host.updateComplete;
      expect(body.inert).to.equal(true);

      if (leave === 'body') {
        body.replaceWith(body.cloneNode(true));
        await observed();
        expect(body.inert, 'the old body').to.equal(false);
        expect(bodyOf(host).inert, 'the new body').to.equal(true);
        const copy = table.cloneNode(true);
        host.busy = false;
        await host.updateComplete;
        expect(bodyOf(host).inert, 'the new body afterwards').to.equal(false);
        table.replaceWith(copy);
        await observed();
        expect(isFree(tableOf(host)), 'a copy of the locked table').to.equal(true);
        continue;
      }

      if (leave === 'table') {
        page.append(table);
      } else {
        host.remove();
      }

      await observed();
      expect(isFree(table), `${leave} left`).to.equal(true);
      expect(locked.inert).to.equal(false);
      host.busy = false;
      await host.updateComplete;
      expect(isFree(table), `${leave} left and busy ended`).to.equal(true);
    }
  });

  it('releases every lock that came with a copied table, except those of the page and of a nested grid', async () => {
    const source = await render(gridTemplate());
    source.busy = true;
    await source.updateComplete;

    for (const isBusy of [false, true]) {
      const host = await render(gridTemplate({ plain: true }));
      const nested = await render(gridTemplate({ plain: true }));
      nested.busy = true;
      host.busy = isBusy;
      await Promise.all([host.updateComplete, nested.updateComplete]);

      const copy = tableOf(source).cloneNode(true) as HTMLTableElement;
      const [row, other] = copy.tBodies[0].rows;
      row.cells[2].append(nested);
      other.inert = true;
      tableOf(host).replaceWith(copy);
      await observed();

      const state = () => [headerOf(host), bodyOf(host), bodyOf(nested), other].map(element => element.inert);
      expect(state(), `busy: ${isBusy}`).to.deep.equal([false, isBusy, true, true]);
      host.selectable = true;
      await host.updateComplete;
      expect(state(), `busy: ${isBusy}, selectable`).to.deep.equal([isBusy, isBusy, true, true]);
    }
  });

  it('locks and releases actions whose attribute changes while busy', async () => {
    const host = await render(gridTemplate());
    const button = document.createElement('button');
    host.append(button);
    host.busy = true;
    await host.updateComplete;
    expect(button.inert).to.equal(false);

    for (const isAction of [true, false]) {
      button.toggleAttribute('data-grid-actions', isAction);
      await observed();
      expect(button.inert, `action: ${isAction}`).to.equal(isAction);
    }
  });

  it('keeps a table locked that moves between two busy grids, whichever notices it first', async () => {
    let from = await render(gridTemplate({ id: 'first' }));
    let to = await render(gridTemplate({ id: 'second' }));
    const table = tableOf(from);
    const body = table.tBodies[0];
    const state = () => [table.getAttribute('aria-busy'), body.inert, headerOf(table.parentElement!).inert];
    tableOf(to).remove();
    from.busy = true;
    to.busy = true;
    await Promise.all([from.updateComplete, to.updateComplete]);

    // The grids react in the order in which they were created, so each case runs in both directions.
    for (const isExplicit of [true, true, false, false]) {
      to.append(table);

      if (isExplicit) {
        to.refresh();
        expect(state(), 'at once').to.deep.equal(['true', true, true]);
      }

      await observed();
      expect(state(), 'after both reacted').to.deep.equal(['true', true, true]);
      [from, to] = [to, from];
    }

    to.busy = false;
    await to.updateComplete;
    expect(state(), 'the grid without it ends').to.deep.equal(['true', true, true]);
    to.append(table);
    to.refresh();
    await observed();
    expect(state(), 'in a grid that is not busy').to.deep.equal(['false', false, false]);
  });

  it('gives focus back to the same control, or to its replacement in the same row', async () => {
    const host = await render(gridTemplate());
    const toggleBusy = async (during: () => void) => {
      host.busy = true;
      await host.updateComplete;
      expect(document.activeElement).to.equal(document.body);
      during();
      host.busy = false;
      await host.updateComplete;
    };
    const button = () => bodyOf(host).rows[0].querySelector('button')!;

    button().focus();
    await toggleBusy(() => button().replaceWith(button().cloneNode(true)));
    expect(document.activeElement).to.equal(button());

    const box = rowBoxes(host)[0];
    box.focus();
    await toggleBusy(() => {});
    expect(document.activeElement).to.equal(box);

    button().focus();
    await toggleBusy(() => {
      const other = button().cloneNode(true) as HTMLElement;
      other.textContent = 'Delete';
      button().replaceWith(other);
    });
    expect(document.activeElement, 'a different action').to.equal(document.body);

    button().focus();
    await toggleBusy(() => {
      bodyOf(host).rows[0].dataset.rowId = '9';
    });
    expect(document.activeElement, 'the same element now in the row of another record').to.equal(document.body);

    button().focus();
    await toggleBusy(() => {
      button().textContent = 'Archive';
    });
    expect(document.activeElement, 'the same element now for another action').to.equal(document.body);

    button().textContent = 'Edit';
    button().setAttribute('data-action', 'edit');
    button().focus();
    await toggleBusy(() => button().setAttribute('aria-label', 'Edit order 9 in another language'));
    expect(document.activeElement, 'a new label for the same stable action').to.equal(button());

    headerOf(host).focus();
    await toggleBusy(() => {});
    expect(document.activeElement, 'a control outside the rows needs no row id').to.equal(headerOf(host));

    for (const row of bodyOf(host).rows) {
      row.removeAttribute('data-row-id');
    }
    button().focus();
    await toggleBusy(() => {});
    expect(document.activeElement, 'a row control without a row id').to.equal(document.body);

    button().focus();
    const elsewhere = document.createElement('button');
    host.parentElement!.append(elsewhere);
    await toggleBusy(() => elsewhere.focus());
    expect(document.activeElement, 'focus that moved on').to.equal(elsewhere);
  });

  it('gives focus back only within its own rows, never to a nested grid with the same row ids', async () => {
    const host = await render(html`
      <wa-pcs-data-grid>
        <table>
          <tbody>
            <tr data-row-id="1">
              <td><button type="button" data-action="edit">Edit</button></td>
            </tr>
            <tr data-row-id="2">
              <td>
                <wa-pcs-data-grid>
                  <table>
                    <tbody>
                      <tr data-row-id="1">
                        <td><button type="button" data-action="edit">Edit</button></td>
                      </tr>
                    </tbody>
                  </table>
                </wa-pcs-data-grid>
              </td>
            </tr>
          </tbody>
        </table>
      </wa-pcs-data-grid>
    `);
    const [outer, nested] = Array.from(host.querySelectorAll<HTMLButtonElement>('button'));
    const toggleBusy = async (during: () => void) => {
      host.busy = true;
      await host.updateComplete;
      during();
      host.busy = false;
      await host.updateComplete;
    };

    outer.focus();
    await toggleBusy(() => bodyOf(host).rows[0].remove());
    expect(document.activeElement, 'its own row left; the nested row of the same id is another record').to.equal(
      document.body,
    );

    nested.focus();
    await toggleBusy(() => {});
    expect(document.activeElement, "a nested grid's control is not this grid's to give back").to.equal(document.body);
  });

  it('takes real keys in a row control only before and after it is busy', async () => {
    const host = await render(gridTemplate());
    const field = document.createElement('input');
    bodyOf(host).rows[0].cells[1].append(field);
    await clickOnElement(field);
    await sendKeys({ type: 'a' });
    host.busy = true;
    await host.updateComplete;
    await sendKeys({ type: 'b' });
    await clickOnElement(field);
    await sendKeys({ type: 'c' });
    host.busy = false;
    await host.updateComplete;
    await sendKeys({ type: 'd' });
    expect([field.value, document.activeElement === field]).to.deep.equal(['ad', true]);
    await resetMouse();
  });

  it('applies label overrides, ignores broken JSON and speaks Bulgarian', async () => {
    const host = await render(gridTemplate());
    const texts = () => [barBox(host).textContent, labelsOf(bodyOf(host).rows[0])[0]];

    host.labels = { selectAll: 'Alle auswählen', select: 'Auswahl', selectedCount: '{value} ausgewählt' };
    await host.updateComplete;
    expect(texts()).to.deep.equal(['Alle auswählen', 'Auswahl']);
    announced();
    await click(rowBoxes(host)[0]);
    expect(announced()).to.deep.equal(['1 ausgewählt']);

    host.setAttribute('labels', '{broken');
    await host.updateComplete;
    expect(texts()).to.deep.equal(['Select all', 'Select']);

    host.setAttribute('lang', 'bg');
    await waitUntil(() => texts()[0] === 'Избери всички');
    expect(texts()[1]).to.equal('Избери');
  });

  it('shares one stylesheet per root and follows moves between roots', async () => {
    const before = document.adoptedStyleSheets.length;
    const host = await render(gridTemplate());
    const other = document.createElement('wa-pcs-data-grid');
    const shadowHost = document.createElement('div');
    const shadowRoot = shadowHost.attachShadow({ mode: 'open' });
    document.body.append(other, shadowHost);
    expect(document.adoptedStyleSheets.length).to.equal(before + 1);

    shadowRoot.append(host);
    expect(shadowRoot.adoptedStyleSheets.length).to.equal(1);

    document.body.append(host);
    expect(shadowRoot.adoptedStyleSheets.length).to.equal(0);

    // Reconnecting must not double the listeners or the generated controls.
    const events = selections(host);
    await click(rowBoxes(host)[0]);
    expect(events).to.deep.equal([['1']]);
    expect(host.querySelectorAll('[data-grid-generated]')).to.have.length(1);

    [other, host, shadowHost].forEach(element => element.remove());
    expect(document.adoptedStyleSheets.length).to.equal(before);
  });

  it('is accessible', async () => {
    const host = await render(gridTemplate());
    await expect(host).to.be.accessible();
    host.style.inlineSize = '320px';
    await waitUntil(() => host.layout === 'cards');
    await expect(host).to.be.accessible();
  });
});
