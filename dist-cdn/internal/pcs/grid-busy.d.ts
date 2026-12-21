export declare class GridBusyLock {
    private held;
    private table;
    /** The parts that this lock made inert. They may have left the grid since, so a query could not find them. */
    private readonly locked;
    /**
     * Shows on the table whether the grid is busy, and locks exactly these parts while it is. Everything else in the grid
     * that has the mark of a lock is released, such as parts that came with a table, or a copy of one, from another grid.
     */
    update(host: HTMLElement, table: HTMLTableElement, parts: readonly HTMLElement[], busy: boolean): void;
    /** Releases everything, because the grid or its table went away. Focus is not given back. */
    leave(): void;
    private leaveTable;
    private own;
    private lock;
    private unlock;
    private restoreFocus;
    private findControl;
}
