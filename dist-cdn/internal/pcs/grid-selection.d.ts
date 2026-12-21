import { type GridSnapshot } from './grid-dom.js';
import { type SelectionSummary } from './grid-logic.js';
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
export declare function readSelection(grid: GridSnapshot): GridSelection;
/** Checks exactly the enabled rows for which `selected` answers true. */
export declare function writeSelection(grid: GridSnapshot, selected: (id: string) => boolean): void;
/** Toggles the row whose selector cell is `cell`. Answers false when the cell selects nothing. */
export declare function toggleCell(grid: GridSnapshot, cell: Element): boolean;
/** Finds or creates the select bar before the table. */
export declare function ensureControls(host: HTMLElement, { table }: GridSnapshot): SelectionControls;
/** Removes the generated controls and row marks of a grid that is not selectable. */
export declare function removeControls(host: HTMLElement): void;
/** Marks the selected rows. */
export declare function applyRowState({ bodyRows }: GridSnapshot, selection: GridSelection): void;
/** Shows the selection on the header checkbox and the select bar. */
export declare function applyControls({ selectAll, records }: GridSnapshot, selection: GridSelection, { bar, barCheckbox, count }: SelectionControls, labels: {
    selectAll: string;
    count: string;
}): void;
