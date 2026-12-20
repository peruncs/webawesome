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
