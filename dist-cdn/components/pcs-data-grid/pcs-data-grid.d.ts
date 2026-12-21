import { type PropertyValues } from 'lit';
import { type LayoutMode } from '../../internal/pcs/grid-logic.js';
import WebAwesomeElement from '../../internal/webawesome-element.js';
import '../checkbox/checkbox.js';
declare const WaPcsDataGrid_base: (new (...args: any[]) => import("../../internal/pcs/localized.js").PcsLocalizedMembers) & typeof WebAwesomeElement & {
    defaultLabels: import("../../utilities/pcs-localize.js").PcsLabels;
};
/**
 * @summary Data grids progressively enhance a light-DOM table with accessible semantics, responsive card and table
 *  layouts, row selection, sort intent and a busy lock. The table stays in the light DOM, so server-rendered markup and
 *  patched fragments keep working.
 * @documentation https://peruncs.github.io/webawesome/components/pcs-data-grid/
 * @status experimental
 * @since 1.0
 *
 * @dependency wa-checkbox
 *
 * @slot - One `<table>` child. Optional `[data-grid-actions]` and `[data-grid-sort]` children show while rows are
 *  selected and in the card layout.
 *
 * @event {{ selectedIds: string[] }} wa-pcs-grid-selection-change - Emitted when the user changes the row selection.
 * @event {{ sort: { id: string; desc: boolean }[] }} wa-sort-change - Emitted when the user asks to sort by a column. The
 *  grid does not sort the rows itself.
 *
 * @cssstate cards - Applied while the rows show as cards.
 * @cssstate has-selection - Applied while at least one row is selected.
 */
export default class WaPcsDataGrid extends WaPcsDataGrid_base {
    /** The grid's text size, following the Web Awesome font-size tokens. */
    size: 'xs' | 's' | 'm' | 'l' | 'xl';
    /** Tighter (`compact`) or looser (`comfortable`) cell padding. Omit for the default spacing. */
    density: 'compact' | 'comfortable' | '';
    /**
     * Turns on row selection. The first cell of the header and of each `<tr data-row-id>` then holds a `<wa-checkbox>`.
     */
    selectable: boolean;
    /** Applies alternating row backgrounds. */
    zebra: boolean;
    /** Marks the table busy and makes row-affecting controls inert until released. */
    busy: boolean;
    private _layout;
    /** The measured layout: `table` or `cards`. */
    get layout(): LayoutMode;
    /**
     * IDs of the selected rows in DOM order. Assign an array to change the selection without emitting events; unknown IDs
     * and disabled rows are ignored. Prefer this over writing to the checkboxes.
     */
    get selectedIds(): string[];
    set selectedIds(ids: string[]);
    /** Clears every row selection without emitting events. */
    clearSelection(): void;
    private readonly busyLock;
    private grid;
    private controls;
    private listeners;
    private mutationObserver;
    private resizeObserver;
    private releaseStyles;
    private layoutFrame;
    private labelSnapshot;
    connectedCallback(): void;
    disconnectedCallback(): void;
    protected updated(changedProperties: PropertyValues<this>): void;
    /**
     * Reads the table again and reconciles roles, labels, selection and layout. The grid does this by itself when markup
     * changes. Call it after writing a checkbox's `checked` or `disabled` property, which changes no markup.
     */
    refresh(): void;
    /** Writes to the light DOM without reacting to it, but never loses a change that someone else made before. */
    private write;
    /** The grid as it is now, also when the markup changed in this task and the observer has not run yet. */
    private currentGrid;
    /** Derives all selection state from one read of the checkboxes. */
    private applySelection;
    private applyBusy;
    private applyLayout;
    private setLayout;
    private scheduleLayout;
    private handleChange;
    private handleClick;
    private handleFormReset;
    render(): import("lit-html").TemplateResult<1>;
}
declare global {
    interface HTMLElementTagNameMap {
        'wa-pcs-data-grid': WaPcsDataGrid;
    }
}
export {};
