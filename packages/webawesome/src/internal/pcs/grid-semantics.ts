// Repairs the roles, accessible name and card labels of a grid table. Author-set values always win.

import type { GridSnapshot } from './grid-dom.js';
import { accessibleName, columnLabels } from './grid-logic.js';

/**
 * Writes or, with `null`, removes a text that the grid works out, and leaves a text of the page alone. `data-…-auto` keeps
 * what the grid wrote, so any other text is the page's. A copy of the element has the marker too.
 */
function setGenerated(element: Element, name: string, marker: string, value: string | null): void {
  const current = element.getAttribute(name);

  if (current !== null && current !== element.getAttribute(marker)) {
    element.removeAttribute(marker);
  } else if (value === null) {
    element.removeAttribute(name);
    element.removeAttribute(marker);
  } else if (current !== value) {
    element.setAttribute(name, value);
    element.setAttribute(marker, value);
  }
}

function setDefault(element: Element, name: string, value: string): void {
  if (!element.hasAttribute(name)) {
    element.setAttribute(name, value);
  }
}

function applyRoles({ table }: GridSnapshot): void {
  // The card layout changes `display`, which removes native table semantics, so the roles are explicit.
  setDefault(table, 'role', 'table');

  for (const section of [table.tHead, ...Array.from(table.tBodies), table.tFoot]) {
    if (section) {
      setDefault(section, 'role', 'rowgroup');
    }
  }

  for (const row of Array.from(table.rows)) {
    setDefault(row, 'role', 'row');
    const inHead = row.parentElement === table.tHead;

    for (const cell of Array.from(row.cells)) {
      if (cell.localName === 'th') {
        setDefault(cell, 'role', inHead ? 'columnheader' : 'rowheader');
        setDefault(cell, 'scope', inHead ? 'col' : 'row');
      } else {
        setDefault(cell, 'role', 'cell');
      }
    }
  }
}

function applyName({ table }: GridSnapshot, heading: () => string): void {
  if (table.getAttribute('aria-label')?.trim() === '') {
    table.removeAttribute('aria-label');
  }

  const name = table.getAttribute('aria-labelledby')?.trim()
    ? ''
    : accessibleName({ caption: table.caption?.textContent ?? '', heading: heading() });
  setGenerated(table, 'aria-label', 'data-name-auto', name || null);
}

function applyCardLabels({ headerCells, bodyRows, selectAll }: GridSnapshot, selectLabel: string): void {
  const texts = columnLabels(
    headerCells.map(cell =>
      selectAll?.parentElement === cell ? '' : (cell.getAttribute('aria-label') ?? cell.textContent),
    ),
    selectLabel,
  );

  for (const row of bodyRows) {
    const cells = Array.from(row.cells);
    // A row with other cells than the header, such as an empty-state message, has no labels, also when it had some before.
    const isLabeled = cells.length === texts.length;
    cells.forEach((cell, index) =>
      setGenerated(cell, 'data-label', 'data-label-auto', isLabeled ? texts[index] : null),
    );
  }
}

export function applySemantics(grid: GridSnapshot, options: { selectLabel: string; heading: () => string }): void {
  applyRoles(grid);
  applyName(grid, options.heading);
  applyCardLabels(grid, options.selectLabel);
}
