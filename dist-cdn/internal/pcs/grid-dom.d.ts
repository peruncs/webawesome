/** Marks elements that the grid creates next to the table. */
export declare const GENERATED = "data-grid-generated";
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
/** Reads the grid whose table is the first `<table>` child of `host`. Other tables are not part of the grid. */
export declare function readGrid(host: Element, selectable: boolean): GridSnapshot | null;
/** The text of the closest heading before `host`, searching outwards. */
export declare function nearestHeading(host: Element): string;
