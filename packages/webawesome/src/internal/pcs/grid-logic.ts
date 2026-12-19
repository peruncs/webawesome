// Pure decisions behind wa-pcs-data-grid, kept free of the DOM so they are unit-tested directly.

/** Container width below which a grid is always laid out as cards. */
export const CARDS_BELOW = 480;

/** The two responsive layouts of a data grid. */
export type LayoutMode = 'table' | 'cards';

export interface LayoutInput {
  containerWidth: number;
  tableWidth: number;
  cardsBelow?: number;
}

/** Cards when the container is narrow or the table cannot fit; a table otherwise (nothing is ever clipped). */
export function chooseLayout({ containerWidth, tableWidth, cardsBelow = CARDS_BELOW }: LayoutInput): LayoutMode {
  return containerWidth < cardsBelow || tableWidth > containerWidth + 1 ? 'cards' : 'table';
}

/** Header texts as card labels; a header without text (a checkbox column) gets the fallback. */
export function columnLabels(headerTexts: readonly (string | null | undefined)[], fallback: string): string[] {
  return headerTexts.map(text => (text ?? '').trim() || fallback);
}

export interface RowLabelCell {
  label?: string | null;
}

/**
 * Label for the cells of one row, or null when the row does not map one cell to one column (a colspan row such as
 * an empty-state message). Existing labels are never replaced.
 */
export function rowLabels(labels: readonly string[], cells: readonly RowLabelCell[]): string[] | null {
  if (cells.length !== labels.length) {
    return null;
  }

  return cells.map((cell, index) => cell.label ?? labels[index]);
}

export interface AccessibleNameParts {
  explicit?: string;
  caption?: string;
  heading?: string;
}

/** The first non-empty candidate: an explicit label, a caption, then the nearest heading. */
export function accessibleName({ explicit = '', caption = '', heading = '' }: AccessibleNameParts): string {
  const candidates = [explicit, caption, heading].map(text => text.trim());

  for (const candidate of candidates) {
    if (candidate) {
      return candidate;
    }
  }

  return '';
}

export interface SelectionSummary {
  all: boolean;
  none: boolean;
  indeterminate: boolean;
  count: number;
}

/** Select-all state for `checked` of `total` selectable rows. */
export function selectionState(checked: number, total: number): SelectionSummary {
  return {
    all: total > 0 && checked === total,
    none: checked === 0,
    indeterminate: checked > 0 && checked < total,
    count: checked,
  };
}

/**
 * Applies one request-group start (`delta` 1) or finish/abort (`delta` -1) to the active counts and answers the
 * group's new count. Counts never go below zero, so a duplicated finish for an aborted request is harmless.
 */
export function adjustRequestGroup(counts: Map<string, number>, group: string, delta: number): number {
  const active = Math.max(0, (counts.get(group) ?? 0) + delta);

  if (active === 0) {
    counts.delete(group);
  } else {
    counts.set(group, active);
  }

  return active;
}

export interface SortIntent {
  id: string;
  desc: boolean;
}

/**
 * The next sort intent for a clicked column, following the renderer's rule: a column that is currently sorted
 * ascending becomes descending; any other click asks for ascending.
 */
export function nextSortIntent(id: string, active: SortIntent | null): SortIntent {
  return { id, desc: active !== null && active.id === id && active.desc === false };
}
