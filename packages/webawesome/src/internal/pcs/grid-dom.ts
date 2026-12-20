// The markup contract of wa-pcs-data-grid, read once per refresh. Native table collections (`rows`, `cells`) never
// descend into nested tables, so a nested grid cannot leak into its parent.

/** Marks elements that the grid creates next to the table. */
export const GENERATED = 'data-grid-generated';

/** One body row that represents a record: `<tr data-row-id="…">`. */
export interface GridRecord {
  id: string;
  row: HTMLTableRowElement;
  /** The `wa-checkbox` in the first cell of a selectable grid. */
  checkbox: HTMLElement | null;
}

/** The parts of one grid at one moment. */
export interface GridSnapshot {
  table: HTMLTableElement;
  headerCells: readonly HTMLTableCellElement[];
  bodyRows: readonly HTMLTableRowElement[];
  records: readonly GridRecord[];
  /** The `wa-checkbox` in the first header cell of a selectable grid. */
  selectAll: HTMLElement | null;
}

const childMatching = (parent: Element | undefined, name: string) =>
  (Array.from(parent?.children ?? []).find(child => child.localName === name) ?? null) as HTMLElement | null;

/** Reads the grid whose table is the first `<table>` child of `host`. Other tables are not part of the grid. */
export function readGrid(host: Element, selectable: boolean): GridSnapshot | null {
  const table = childMatching(host, 'table') as HTMLTableElement | null;

  if (!table) {
    return null;
  }

  const selector = (row: HTMLTableRowElement | undefined) =>
    selectable ? childMatching(row?.cells[0], 'wa-checkbox') : null;
  const headerRow = Array.from(table.tHead?.rows ?? []).pop();
  const bodyRows = Array.from(table.tBodies).flatMap(body => Array.from(body.rows));

  return {
    table,
    headerCells: Array.from(headerRow?.cells ?? []),
    bodyRows,
    records: bodyRows
      .filter(row => row.dataset.rowId)
      .map(row => ({ id: row.dataset.rowId!, row, checkbox: selector(row) })),
    selectAll: selector(headerRow),
  };
}

/** The text of the closest heading before `host`, searching outwards. */
export function nearestHeading(host: Element): string {
  for (let node: Element | null = host; node && node !== document.body; node = node.parentElement) {
    for (let previous = node.previousElementSibling; previous; previous = previous.previousElementSibling) {
      const heading = /^H[1-6]$/.test(previous.tagName) ? previous : previous.querySelector('h1, h2, h3, h4, h5, h6');

      if (heading?.textContent?.trim()) {
        return heading.textContent;
      }
    }
  }

  return '';
}
