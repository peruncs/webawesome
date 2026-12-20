// Selection of a grid. The row checkboxes hold the state; everything else is derived from one read of them.

import { GENERATED, type GridSnapshot } from './grid-dom.js';
import { selectionState, type SelectionSummary } from './grid-logic.js';

type CheckboxLike = HTMLElement & { checked?: unknown; indeterminate?: unknown; disabled?: unknown };

/** What the checkboxes say at one moment. Disabled rows are never part of the selection. */
export interface GridSelection extends SelectionSummary {
  ids: string[];
  rows: Set<HTMLTableRowElement>;
  /** At least one row can be selected. */
  available: boolean;
}

/** The generated controls of a selectable grid. */
export interface SelectionControls {
  bar: HTMLElement;
  barCheckbox: HTMLElement;
  count: HTMLElement;
}

/** Reads a checkbox property, or its attribute before `wa-checkbox` is defined. */
function flag(element: HTMLElement, name: 'checked' | 'indeterminate' | 'disabled'): boolean {
  const value = (element as CheckboxLike)[name];

  return typeof value === 'boolean' ? value : element.hasAttribute(name);
}

function setFlag(element: HTMLElement, name: 'checked' | 'indeterminate', value: boolean): void {
  if (flag(element, name) === value) {
    return;
  }

  if (name in element) {
    (element as CheckboxLike)[name] = value;
  } else {
    element.toggleAttribute(name, value);
  }
}

const isChecked = (checkbox: HTMLElement): boolean => flag(checkbox, 'checked');

const selectableRecords = ({ records }: GridSnapshot) =>
  records.filter(({ checkbox }) => checkbox !== null && !flag(checkbox, 'disabled'));

export function readSelection(grid: GridSnapshot): GridSelection {
  const available = selectableRecords(grid);
  const checked = available.filter(({ checkbox }) => isChecked(checkbox!));

  return {
    ...selectionState(checked.length, available.length),
    ids: checked.map(record => record.id),
    rows: new Set(checked.map(record => record.row)),
    available: available.length > 0,
  };
}

/** Checks exactly the enabled rows for which `selected` answers true. */
export function writeSelection(grid: GridSnapshot, selected: (id: string) => boolean): void {
  for (const { id, checkbox } of selectableRecords(grid)) {
    setFlag(checkbox!, 'checked', selected(id));
    setFlag(checkbox!, 'indeterminate', false);
  }
}

/** Toggles the row whose selector cell is `cell`. Answers false when the cell selects nothing. */
export function toggleCell(grid: GridSnapshot, cell: Element): boolean {
  const record = selectableRecords(grid).find(({ checkbox }) => checkbox!.parentElement === cell);

  if (!record) {
    return false;
  }

  setFlag(record.checkbox!, 'checked', !isChecked(record.checkbox!));

  return true;
}

/** Finds or creates the select bar before the table. */
export function ensureControls(host: HTMLElement, { table }: GridSnapshot): SelectionControls {
  const { ownerDocument: page } = host;
  let bar = host.querySelector<HTMLElement>(`:scope > [${GENERATED}="select-bar"]`);

  if (!bar) {
    bar = page.createElement('div');
    bar.setAttribute(GENERATED, 'select-bar');
  }

  if (bar.childElementCount !== 2) {
    bar.replaceChildren(page.createElement('wa-checkbox'), page.createElement('span'));
  }

  if (table.previousElementSibling !== bar) {
    table.before(bar);
  }

  return { bar, barCheckbox: bar.children[0] as HTMLElement, count: bar.children[1] as HTMLElement };
}

/** Removes the generated controls and row marks of a grid that is not selectable. */
export function removeControls(host: HTMLElement): void {
  host.querySelectorAll(`:scope > [${GENERATED}]`).forEach(element => element.remove());
}

function setText(element: HTMLElement, text: string): void {
  if (element.textContent !== text) {
    element.textContent = text;
  }
}

/** Marks the selected rows. */
export function applyRowState({ bodyRows }: GridSnapshot, selection: GridSelection): void {
  for (const row of bodyRows) {
    row.toggleAttribute('data-selected', selection.rows.has(row));
  }
}

/** Shows the selection on the header checkbox and the select bar. */
export function applyControls(
  { selectAll, records }: GridSnapshot,
  selection: GridSelection,
  { bar, barCheckbox, count }: SelectionControls,
  labels: { selectAll: string; count: string },
): void {
  bar.hidden = !selection.available;
  setText(barCheckbox, labels.selectAll);
  setText(count, labels.count);

  for (const checkbox of selectAll ? [selectAll, barCheckbox] : [barCheckbox]) {
    setFlag(checkbox, 'checked', selection.all);
    setFlag(checkbox, 'indeterminate', selection.indeterminate);
  }

  if (selectAll) {
    selectAll.hidden = !selection.available;
    // An empty grid shows a message across all columns, so its selector column has nothing to label.
    selectAll.parentElement!.hidden = records.length === 0;
  }
}
