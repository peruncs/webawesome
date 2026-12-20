// The upload queue behind wa-pcs-file-upload: state transitions, attempt numbers, scheduling, cancellation and
// progress. It knows nothing about Lit, the DOM or localization, so it is unit-tested directly.

import {
  isPcsAbortError,
  isPcsHttpStatus,
  isPcsUploadSuccessStatus,
  PcsUploadError,
  type PcsPreparedPart,
  type PcsUploadItem,
  type PcsUploadPrepare,
  type PcsUploadResult,
  type PcsUploadTransport,
} from '../../utilities/pcs-upload.js';
import { isPreparedPart } from './prepared-part.js';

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
  hooks(): { prepare?: PcsUploadPrepare; transport: PcsUploadTransport };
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

interface Entry {
  item: PcsUploadItem;
  /** True once the item should run as soon as a slot is free. */
  requested: boolean;
  /** Identifies the running attempt. Results that belong to another controller are stale. */
  controller?: AbortController;
}

let nextItemId = 0;

const prepareUnchanged: PcsUploadPrepare = async file => [{ name: 'original', blob: file, filename: file.name }];

/** Detaches the running attempt from its item, so its later results are stale. */
const release = (entry: Entry) => {
  entry.controller = undefined;
  entry.requested = false;
};

const isActive = (item: PcsUploadItem) => item.status === 'preparing' || item.status === 'transferring';

/** An item with no progress, result or error, ready for a new state. */
const resetItem = (
  { id, file, attempt }: PcsUploadItem,
  status: PcsUploadItem['status'],
  next = attempt,
): PcsUploadItem => Object.freeze({ id, file, attempt: next, status, loaded: 0 });

function checkParts(parts: readonly PcsPreparedPart[]): readonly PcsPreparedPart[] {
  if (!Array.isArray(parts) || parts.length === 0) {
    throw new PcsUploadError('preparation', 'Preparation returned no parts');
  }

  if (!parts.every(isPreparedPart)) {
    throw new PcsUploadError('preparation', 'Preparation returned an invalid part');
  }

  return parts.slice();
}

function checkResult(result: PcsUploadResult): PcsUploadResult {
  if (!isPcsHttpStatus(result?.status)) {
    throw new PcsUploadError('invalid-result', 'Transport returned an invalid result');
  }

  if (!isPcsUploadSuccessStatus(result.status)) {
    throw new PcsUploadError('http', { status: result.status });
  }

  return { status: result.status, ...(result.body !== undefined ? { body: result.body } : {}) };
}

/** A percentage of sent bytes. 100 is kept for finished work, because the server still has to accept the last bytes. */
const percentOf = (loaded: number, total: number) => (total > 0 ? Math.min(99, Math.floor((loaded / total) * 100)) : 0);

/** Progress of one item. */
export function itemProgress(item: PcsUploadItem): UploadProgress {
  if (item.status === 'completed') {
    return { percent: 100, indeterminate: false };
  }

  if (!isActive(item)) {
    return { percent: 0, indeterminate: false };
  }

  if (item.status === 'preparing' || item.total === undefined) {
    return { percent: 0, indeterminate: true };
  }

  return { percent: percentOf(item.loaded, item.total), indeterminate: false };
}

/**
 * Percentage of the whole queue, weighted by bytes, or `null` before any work started. Waiting and preparing files count
 * with their own size until the size to send is known. The number falls when files are added, or when preparation makes
 * one larger. Failed and canceled files do not count.
 */
export function aggregateProgress(items: readonly PcsUploadItem[]): number | null {
  const counted = items.filter(item => item.status !== 'failed' && item.status !== 'canceled');
  const isDone = (item: PcsUploadItem) => item.status === 'completed';

  if (!counted.some(item => isActive(item) || isDone(item))) {
    return null;
  }

  if (counted.every(isDone)) {
    return 100;
  }

  const loaded = counted.reduce((sum, item) => sum + item.loaded, 0);
  const total = counted.reduce((sum, item) => sum + (item.total ?? Math.max(item.file.size, item.loaded)), 0);

  return percentOf(loaded, total);
}

export class UploadQueue {
  private entries: readonly Entry[] = [];
  private snapshot?: readonly PcsUploadItem[];

  constructor(private readonly host: UploadQueueHost) {}

  /** Frozen snapshots of the items, in input order. */
  get items(): readonly PcsUploadItem[] {
    return (this.snapshot ??= Object.freeze(this.entries.map(entry => entry.item)));
  }

  /** Appends files and returns their IDs. Requested files start with the next `pump()`. */
  add(files: readonly File[], requested = false): string[] {
    if (files.length === 0) {
      return [];
    }

    const added = files.map<Entry>(file => ({
      item: Object.freeze({ id: `pcs-upload-${++nextItemId}`, file, attempt: 1, status: 'queued', loaded: 0 }),
      requested,
    }));
    const items = added.map(entry => entry.item);
    const ids = items.map(item => item.id);
    this.entries = [...this.entries, ...added];
    this.commit();
    this.host.listed(items, []);

    return ids;
  }

  /** Starts the given queued item, or every queued item. */
  start(id?: string) {
    for (const entry of this.select(id, item => item.status === 'queued')) {
      entry.requested = true;
    }

    this.pump();
  }

  /** Cancels the given queued or active item, or every one. */
  cancel(id?: string) {
    this.cancelEntries(this.select(id, item => item.status === 'queued' || isActive(item)));
    this.pump();
  }

  /** Starts a new attempt for the given failed or canceled item, or for every one. */
  retry(id?: string) {
    const targets = this.select(id, item => item.status === 'failed' || item.status === 'canceled');

    for (const entry of targets) {
      entry.item = resetItem(entry.item, 'queued', entry.item.attempt + 1);
      entry.requested = true;
    }

    this.commitAndEmit('retry', targets);
    this.pump();
  }

  /** Drops the given item, or every item, and aborts its work without an event. */
  remove(id?: string) {
    const targets = this.select(id);

    if (targets.length === 0) {
      return;
    }

    const removed = targets.map(entry => entry.item);
    this.entries = id === undefined ? [] : this.entries.filter(entry => entry.item.id !== id);
    this.commit();
    this.abort(targets);
    this.host.listed([], removed);
    this.pump();
  }

  /**
   * Stops all work because the owner went away. Active items become canceled, because the server may already have
   * their bytes; only an explicit retry sends them again. Items that never started stay queued.
   */
  interrupt() {
    for (const entry of this.entries) {
      entry.requested = false;
    }

    this.cancelEntries(this.select(undefined, isActive));
  }

  /** Starts requested items while slots are free. */
  pump() {
    while (this.host.ready() && this.entries.filter(entry => isActive(entry.item)).length < this.host.concurrency()) {
      const next = this.entries.find(entry => entry.requested && entry.item.status === 'queued');

      if (!next) {
        return;
      }

      void this.run(next);
    }
  }

  private select(id?: string, matches: (item: PcsUploadItem) => boolean = () => true): Entry[] {
    return this.entries.filter(entry => (id === undefined || entry.item.id === id) && matches(entry.item));
  }

  private commit(onlyProgress = false) {
    this.snapshot = undefined;
    this.host.changed(onlyProgress);
  }

  private commitAndEmit(type: UploadQueueEvent['type'], targets: readonly Entry[], abort = false) {
    if (targets.length === 0) {
      return;
    }

    // Take every snapshot first: a listener may change items that come later in this batch.
    const events = targets.map(entry => ({ type, item: entry.item }));
    this.commit(type === 'progress');

    if (abort) {
      this.abort(targets);
    }

    events.forEach(event => this.host.emit(event));
  }

  private abort(targets: readonly Entry[]) {
    const controllers = targets.map(entry => entry.controller);
    targets.forEach(release);
    controllers.forEach(controller => controller?.abort());
  }

  private cancelEntries(targets: readonly Entry[]) {
    // Mark every target before aborting any of them, so abort listeners see the final state.
    for (const entry of targets) {
      entry.item = resetItem(entry.item, 'canceled');
    }

    this.commitAndEmit('cancel', targets, true);
  }

  private async run(entry: Entry): Promise<void> {
    const controller = new AbortController();
    const { signal } = controller;
    const { id, file, attempt } = entry.item;
    const isCurrent = () => entry.controller === controller;
    const update = (type: UploadQueueEvent['type'] | null, change: Partial<PcsUploadItem>) => {
      const { total, ...rest } = { ...entry.item, ...change };
      entry.item = Object.freeze({ ...rest, ...(total !== undefined ? { total } : {}) });

      if (type) {
        this.commitAndEmit(type, [entry]);
      } else {
        this.commit();
      }
    };

    entry.controller = controller;
    entry.item = resetItem(entry.item, 'preparing');

    try {
      const { prepare = prepareUnchanged, transport } = this.host.hooks();
      this.commitAndEmit('start', [entry]);

      if (!isCurrent()) {
        return;
      }

      const prepared = await prepare(file, { id, attempt, signal });

      if (!isCurrent()) {
        return;
      }

      const parts = checkParts(prepared);
      update(null, { status: 'transferring', total: parts.reduce((sum, part) => sum + part.blob.size, 0) });

      const response = await transport(file, parts, {
        id,
        attempt,
        signal,
        progress: (loaded, total) => {
          if (!isCurrent()) {
            return;
          }

          const known = typeof total === 'number' && Number.isFinite(total) && total >= 0;
          const bytes = Number.isFinite(loaded) ? Math.max(0, loaded) : 0;
          update('progress', known ? { loaded: Math.min(bytes, total), total } : { loaded: bytes, total: undefined });
        },
      });

      if (!isCurrent()) {
        return;
      }

      const result = checkResult(response);
      const total = entry.item.total ?? (entry.item.loaded || file.size);
      release(entry);
      update('complete', { status: 'completed', result, loaded: total, total });
    } catch (error) {
      if (!isCurrent()) {
        return;
      }

      if (isPcsAbortError(error)) {
        this.cancelEntries([entry]);
      } else {
        release(entry);
        update('error', { status: 'failed', error: error instanceof Error ? error : new Error(String(error)) });
      }
    }

    this.pump();
  }
}
