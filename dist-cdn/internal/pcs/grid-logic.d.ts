/** Container width below which a grid is always laid out as cards. */
export declare const CARDS_BELOW = 480;
/** The two responsive layouts of a data grid. */
export type LayoutMode = 'table' | 'cards';
export interface LayoutInput {
    containerWidth: number;
    tableWidth: number;
    cardsBelow?: number;
}
/** Cards when the container is narrow or the table cannot fit; a table otherwise (nothing is ever clipped). */
export declare function chooseLayout({ containerWidth, tableWidth, cardsBelow }: LayoutInput): LayoutMode;
/** Header texts as card labels; a header without text (a checkbox column) gets the fallback. */
export declare function columnLabels(headerTexts: readonly (string | null | undefined)[], fallback: string): string[];
export interface AccessibleNameParts {
    explicit?: string;
    caption?: string;
    heading?: string;
}
/** The first non-empty candidate: an explicit label, a caption, then the nearest heading. */
export declare function accessibleName({ explicit, caption, heading }: AccessibleNameParts): string;
export interface SelectionSummary {
    all: boolean;
    none: boolean;
    indeterminate: boolean;
    count: number;
}
/** Select-all state for `checked` of `total` selectable rows. */
export declare function selectionState(checked: number, total: number): SelectionSummary;
export interface SortIntent {
    id: string;
    desc: boolean;
}
/**
 * The next sort intent for a clicked column, following the renderer's rule: a column that is currently sorted
 * ascending becomes descending; any other click asks for ascending.
 */
export declare function nextSortIntent(id: string, active: SortIntent | null): SortIntent;
