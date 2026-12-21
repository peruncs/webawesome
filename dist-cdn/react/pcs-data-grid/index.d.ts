import Component from '../../components/pcs-data-grid/pcs-data-grid.js';
import { type EventName } from '@lit/react';
import type { WaPcsGridSelectionChangeEvent, WaSortChangeEvent } from '../../events/events.js';
export type { WaPcsGridSelectionChangeEvent, WaSortChangeEvent } from '../../events/events.js';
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
declare const reactWrapper: import("@lit/react").ReactWebComponent<Component, {
    onWaPcsGridSelectionChange: EventName<WaPcsGridSelectionChangeEvent>;
    onWaSortChange: EventName<WaSortChangeEvent>;
}>;
export default reactWrapper;
