import { type PcsUploadItem, type PcsUploadPrepare, type PcsUploadTransport } from '../../utilities/pcs-upload.js';
/** What happened to one item, with the item as it was at that moment. */
export interface UploadQueueEvent {
    type: 'start' | 'progress' | 'complete' | 'error' | 'cancel' | 'retry';
    item: PcsUploadItem;
}
/** The services a queue needs from its owner. Every function is read again each time it is needed. */
export interface UploadQueueHost {
    /** False while no new work may start, for example while the owner is disconnected. */
    ready(): boolean;
    /** Maximum number of items that prepare or transfer at the same time. */
    concurrency(): number;
    /** The hooks for one attempt, resolved once before the attempt starts. */
    hooks(): {
        prepare?: PcsUploadPrepare;
        transport: PcsUploadTransport;
    };
    /** Called after items changed. `onlyProgress` is true when nothing but the number of sent bytes is new. */
    changed(onlyProgress: boolean): void;
    /** Called once after items were added or removed, before new work starts. */
    listed(added: readonly PcsUploadItem[], removed: readonly PcsUploadItem[]): void;
    /** Called after the state for the event is committed. Listeners may call back into the queue. */
    emit(event: UploadQueueEvent): void;
}
/** Progress for one item or the whole queue. Indeterminate progress has no meaningful percentage. */
export interface UploadProgress {
    percent: number;
    indeterminate: boolean;
}
/** Progress of one item. */
export declare function itemProgress(item: PcsUploadItem): UploadProgress;
/**
 * Percentage of the whole queue, weighted by bytes, or `null` before any work started. Waiting and preparing files count
 * with their own size until the size to send is known. The number falls when files are added, or when preparation makes
 * one larger. Failed and canceled files do not count.
 */
export declare function aggregateProgress(items: readonly PcsUploadItem[]): number | null;
export declare class UploadQueue {
    private readonly host;
    private entries;
    private snapshot?;
    constructor(host: UploadQueueHost);
    /** Frozen snapshots of the items, in input order. */
    get items(): readonly PcsUploadItem[];
    /** Appends files and returns their IDs. Requested files start with the next `pump()`. */
    add(files: readonly File[], requested?: boolean): string[];
    /** Starts the given queued item, or every queued item. */
    start(id?: string): void;
    /** Cancels the given queued or active item, or every one. */
    cancel(id?: string): void;
    /** Starts a new attempt for the given failed or canceled item, or for every one. */
    retry(id?: string): void;
    /** Drops the given item, or every item, and aborts its work without an event. */
    remove(id?: string): void;
    /**
     * Stops all work because the owner went away. Active items become canceled, because the server may already have
     * their bytes; only an explicit retry sends them again. Items that never started stay queued.
     */
    interrupt(): void;
    /** Starts requested items while slots are free. */
    pump(): void;
    private select;
    private commit;
    private commitAndEmit;
    private abort;
    private cancelEntries;
    private run;
}
