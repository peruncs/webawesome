// cspell:ignore Perun

import { html, type PropertyValues } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { repeat } from 'lit/directives/repeat.js';
import { WaPcsFileRejectEvent } from '../../events/pcs-file-reject.js';
import { WaPcsUploadCancelEvent } from '../../events/pcs-upload-cancel.js';
import { WaPcsUploadCompleteEvent } from '../../events/pcs-upload-complete.js';
import { WaPcsUploadErrorEvent } from '../../events/pcs-upload-error.js';
import { WaPcsUploadProgressEvent } from '../../events/pcs-upload-progress.js';
import { WaPcsUploadRetryEvent } from '../../events/pcs-upload-retry.js';
import { WaPcsUploadStartEvent } from '../../events/pcs-upload-start.js';
import { pcsLabelsConverter, samePcsLabels, sanitizePcsLabels, type PcsLabels } from '../../internal/pcs/labels.js';
import { createPcsXhrTransport, type PcsXhrOptions } from '../../internal/pcs/xhr-upload.js';
import WebAwesomeElement from '../../internal/webawesome-element.js';
import { getPcsDefaultLabels, PcsLocalizeController, setPcsDefaultLabels } from '../../utilities/pcs-localize.js';
import {
  isPcsAbortError,
  isPcsHttpStatus,
  isPcsUploadSuccessStatus,
  PcsUploadError,
  validatePcsFiles,
  type PcsFileRejection,
  type PcsPreparedPart,
  type PcsUploadItem,
  type PcsUploadPrepare,
  type PcsUploadResult,
  type PcsUploadStatus,
  type PcsUploadTransport,
} from '../../utilities/pcs-upload.js';
import '../pcs-file-input/pcs-file-input.js';
import type WaPcsFileInput from '../pcs-file-input/pcs-file-input.js';
import styles from './pcs-file-upload.styles.js';

interface UploadEntry {
  id: string;
  file: File;
  status: PcsUploadStatus;
  attempt: number;
  loaded: number;
  total?: number;
  result?: PcsUploadResult;
  error?: Error;
  requested: boolean;
  controller?: AbortController;
}

interface FocusedAction {
  element: HTMLButtonElement;
  id: string;
  action: string;
  rowIndex: number;
  actionIndex: number;
}

interface QueueOptions {
  preserveNotice?: boolean;
  emitRejection?: boolean;
}

let nextItemId = 0;

const defaultPrepare: PcsUploadPrepare = async (file: File) => [{ name: 'original', blob: file, filename: file.name }];

function snapshotFields(value: Record<string, string> | undefined): Record<string, string> {
  const out: Record<string, string> = {};

  if (value && typeof value === 'object') {
    for (const [name, entry] of Object.entries(value)) {
      out[name] = String(entry);
    }
  }

  return out;
}

function isDeliverablePreparedPart(part: unknown): part is PcsPreparedPart {
  return Boolean(
    part &&
      typeof part === 'object' &&
      typeof (part as PcsPreparedPart).name === 'string' &&
      (part as PcsPreparedPart).name.length > 0 &&
      typeof (part as PcsPreparedPart).filename === 'string' &&
      (part as PcsPreparedPart).blob instanceof Blob,
  );
}

/**
 * @summary File uploads queue picked or dropped files, prepare them with an optional host adapter, transfer them with
 *  XHR or a custom transport, and report per-item progress, results and failures.
 * @documentation https://peruncs.github.io/webawesome/components/pcs-file-upload/
 * @status experimental
 * @since 1.0
 *
 * @dependency wa-pcs-file-input
 *
 * @slot label - Forwarded label for the inner file input.
 * @slot hint - Forwarded hint for the inner file input.
 * @slot dropzone - Forwarded custom drop target content for the inner file input.
 * @slot empty - Content shown when the queue is empty.
 *
 * @event wa-pcs-file-reject - Emitted when files fail type, size or queue-capacity validation.
 * @event wa-pcs-upload-start - Emitted when one item attempt starts preparing.
 * @event wa-pcs-upload-progress - Emitted while an item prepares or transfers, with loaded bytes and optional total.
 * @event wa-pcs-upload-complete - Emitted when one item attempt finishes with a 2xx result.
 * @event wa-pcs-upload-error - Emitted when one item attempt fails.
 * @event wa-pcs-upload-cancel - Emitted when one item attempt is canceled.
 * @event wa-pcs-upload-retry - Emitted when one item is retried with a new attempt number.
 *
 * @csspart picker - The wrapper around the inner file input.
 * @csspart selection-error - The localized summary of rejected files from the last selection.
 * @csspart queue - The list of queued items.
 * @csspart item - One queued item group.
 * @csspart progress - One item's progress bar.
 * @csspart error - One item's localized failure note.
 * @csspart actions - One item's action buttons.
 */
@customElement('wa-pcs-file-upload')
export default class WaPcsFileUpload extends WebAwesomeElement {
  static css = styles;

  static get defaultLabels(): PcsLabels {
    return getPcsDefaultLabels(WaPcsFileUpload);
  }

  static set defaultLabels(value: unknown) {
    setPcsDefaultLabels(WaPcsFileUpload, value);
  }

  private readonly localize = new PcsLocalizeController(this);

  @query('wa-pcs-file-input') private picker?: WaPcsFileInput;

  /** The upload URL for the built-in XHR transport. */
  @property({ reflect: true }) action = '';

  /** The HTTP method for the built-in XHR transport: `POST` (multipart) or `PUT` (raw bytes). */
  @property({
    reflect: true,
    converter: {
      fromAttribute: (value: string | null): 'POST' | 'PUT' =>
        value && value.toUpperCase() === 'PUT' ? 'PUT' : 'POST',
      toAttribute: (value: string): string => value,
    },
  })
  method: 'POST' | 'PUT' = 'POST';

  /** The multipart field name used for `POST` transfers. */
  @property({ attribute: 'field-name', reflect: true }) fieldName = 'file';

  /** Starts accepted files automatically as soon as they are queued. */
  @property({ type: Boolean, reflect: true }) auto = false;

  /** Maximum number of items that prepare or transfer at the same time. Invalid values fall back to `2`. */
  @property({ type: Number }) concurrency = 2;

  /** Inactivity timeout in milliseconds for the built-in XHR upload body phase. Zero or invalid values disable it. */
  @property({ attribute: 'idle-timeout', type: Number }) idleTimeout = 0;

  /** Forwarded label for the inner file input. */
  @property() label = '';

  /** Forwarded hint for the inner file input. */
  @property() hint = '';

  /** Forwarded accept list for the inner file input. */
  @property() accept = '';

  /** Forwarded multiple flag for the inner file input. */
  @property({ type: Boolean, reflect: true }) multiple = false;

  /** Forwarded maximum number of files per selection. */
  @property({ attribute: 'max-files', type: Number }) maxFiles?: number;

  /** Forwarded maximum size of one file in bytes. */
  @property({ attribute: 'max-file-size', type: Number }) maxFileSize?: number;

  /** Disables picking, dropping and item actions. */
  @property({ type: Boolean, reflect: true }) disabled = false;

  private _labelsOverride: PcsLabels = {};

  /** PerunCS label overrides, as a property or a JSON attribute. Invalid entries are ignored. */
  @property({ attribute: 'labels', converter: pcsLabelsConverter })
  get labels(): PcsLabels {
    return this._labelsOverride;
  }
  set labels(value: PcsLabels) {
    const next = sanitizePcsLabels(value);

    if (!samePcsLabels(this._labelsOverride, next)) {
      this._labelsOverride = next;
    }
  }

  /** Extra multipart form fields appended before the file part on `POST` transfers. */
  @property({ attribute: false }) fields: Record<string, string> = {};

  /** Extra request headers applied to built-in XHR transfers. */
  @property({ attribute: false }) headers: Record<string, string> = {};

  /** Optional preparation step run before each attempt. Defaults to the unchanged file. */
  @property({ attribute: false }) prepare?: PcsUploadPrepare;

  /** Optional transfer implementation. When omitted, XHR posts to `action`. */
  @property({ attribute: false }) transport?: PcsUploadTransport;

  @state() private _entries: UploadEntry[] = [];
  @state() private _announcement = '';
  @state() private _selectionNotice = '';

  private _generation = 0;
  private _pickerRejected = false;
  private _focusedAction?: FocusedAction;

  private readonly selectionCapacityBound = () => this.remainingCapacity();

  /** Immutable snapshots of the queued items, in input order. */
  get items(): readonly PcsUploadItem[] {
    return Object.freeze(
      this._entries.map(entry =>
        Object.freeze({
          id: entry.id,
          file: entry.file,
          attempt: entry.attempt,
          status: entry.status,
          loaded: entry.loaded,
          ...(entry.total !== undefined ? { total: entry.total } : {}),
          ...(entry.result !== undefined ? { result: entry.result } : {}),
          ...(entry.error !== undefined ? { error: entry.error } : {}),
        }),
      ),
    );
  }

  override connectedCallback() {
    super.connectedCallback();
    this._generation++;

    if (this.auto) {
      let changed = false;

      for (const entry of this._entries) {
        if (entry.status === 'queued' && !entry.requested) {
          entry.requested = true;
          changed = true;
        }
      }

      if (changed) {
        this.touch();
      }
    }

    this.pump();
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    this._generation++;
    this._focusedAction = undefined;
    let changed = false;

    for (const entry of this._entries) {
      this.abortEntry(entry);

      if (entry.status === 'preparing' || entry.status === 'transferring') {
        entry.status = 'queued';
        entry.loaded = 0;
        entry.total = undefined;
        changed = true;
      }
    }

    if (changed) {
      this.touch();
    }
  }

  protected override updated(changedProperties: PropertyValues<this>) {
    super.updated(changedProperties);
    this.scheduleFocusRestore();

    if (changedProperties.has('concurrency')) {
      queueMicrotask(() => this.pump());
    }
  }

  /**
   * Validates and queues files, returning the IDs of accepted items. Rejected files emit one
   * `wa-pcs-file-reject` event. With `auto`, accepted items start immediately.
   */
  add(files: File[] | FileList | readonly File[]): string[] {
    return this.queueFiles(files, { preserveNotice: false, emitRejection: true });
  }

  /** Starts one queued item, or every queued item when `id` is omitted. */
  start(id?: string) {
    let changed = false;

    for (const entry of this._entries) {
      if (id !== undefined && entry.id !== id) {
        continue;
      }

      if (entry.status === 'queued' && !entry.requested) {
        entry.requested = true;
        changed = true;
      }
    }

    if (changed) {
      this.touch();
      this.pump();
    }
  }

  /** Cancels one queued or active item, or every eligible item when `id` is omitted. */
  cancel(id?: string) {
    const targets = this._entries.filter(
      entry =>
        (id === undefined || entry.id === id) &&
        (entry.status === 'queued' || entry.status === 'preparing' || entry.status === 'transferring'),
    );

    if (targets.length === 0) {
      return;
    }

    // Mark every target canceled before signaling any active work.
    for (const entry of targets) {
      entry.requested = false;
      entry.status = 'canceled';
      entry.loaded = 0;
      entry.total = undefined;
      entry.result = undefined;
      entry.error = undefined;
    }

    for (const entry of targets) {
      this.abortEntry(entry);
    }

    this._announcement = this.localize.term('uploadCanceled');

    for (const entry of targets) {
      this.dispatchEvent(new WaPcsUploadCancelEvent({ id: entry.id, attempt: entry.attempt, file: entry.file }));
    }

    this.touch();
    this.pump();
  }

  /** Retries one failed or canceled item with a new attempt number and starts it. */
  retry(id?: string) {
    let changed = false;

    for (const entry of [...this._entries]) {
      if (id !== undefined && entry.id !== id) {
        continue;
      }

      if (entry.status !== 'failed' && entry.status !== 'canceled') {
        continue;
      }

      entry.attempt += 1;
      entry.status = 'queued';
      entry.loaded = 0;
      entry.total = undefined;
      entry.result = undefined;
      entry.error = undefined;
      entry.requested = true;
      entry.controller = undefined;
      changed = true;
      this._announcement = this.localize.term('uploadRetry');
      this.dispatchEvent(new WaPcsUploadRetryEvent({ id: entry.id, attempt: entry.attempt, file: entry.file }));
    }

    if (changed) {
      this.touch();
      this.pump();
    }
  }

  /** Removes one queue item by ID, aborting active work. Unknown IDs are a no-op. */
  removeItem(id: string) {
    const entry = this._entries.find(candidate => candidate.id === id);

    if (!entry) {
      return;
    }

    this._entries = this._entries.filter(candidate => candidate !== entry);
    this.abortEntry(entry);
    this.touch();
    this.pump();
  }

  /** Removes every queue item, aborting active work and clearing selection feedback. */
  clearQueue() {
    if (this._entries.length === 0) {
      this.clearSelectionNotice();

      return;
    }

    const entries = this._entries;
    this._entries = [];

    for (const entry of entries) {
      this.abortEntry(entry);
    }

    this._selectionNotice = '';
    this._announcement = '';
    this.touch();
    this.pump();
  }

  private queueFiles(files: File[] | FileList | readonly File[], options: QueueOptions): string[] {
    const list = Array.from(files as ArrayLike<File>).filter(
      (file): file is File => Boolean(file) && typeof (file as File).name === 'string',
    );

    if (list.length === 0) {
      return [];
    }

    const remaining = this.remainingCapacity();
    const { accepted, rejected } = validatePcsFiles(list, {
      accept: this.accept,
      maxFiles: this.maxFiles,
      maxFileSize: this.maxFileSize,
      multiple: this.multiple,
      capacity: remaining,
    });

    if (rejected.length > 0) {
      this.showSelectionNotice(rejected, options.emitRejection !== false);
    } else if (!options.preserveNotice) {
      this.clearSelectionNotice();
    }

    const ids: string[] = [];

    for (const file of accepted) {
      const entry: UploadEntry = {
        id: `pcs-upload-${++nextItemId}`,
        file,
        status: 'queued',
        attempt: 1,
        loaded: 0,
        requested: this.auto,
      };
      this._entries.push(entry);
      ids.push(entry.id);
    }

    if (accepted.length > 0) {
      this.touch();

      if (this.auto) {
        this.pump();
      }
    } else if (rejected.length > 0) {
      this.requestUpdate();
    }

    return ids;
  }

  private maxFilesLimit(): number {
    return typeof this.maxFiles === 'number' && Number.isFinite(this.maxFiles) && this.maxFiles > 0
      ? Math.floor(this.maxFiles)
      : 0;
  }

  private remainingCapacity(): number {
    const maxFiles = this.maxFilesLimit();

    return maxFiles > 0 ? Math.max(0, maxFiles - this._entries.length) : Number.POSITIVE_INFINITY;
  }

  private selectionCapacityValue(): number | undefined {
    return this.maxFilesLimit() > 0 ? this.remainingCapacity() : undefined;
  }

  private rejectionNotice(rejected: PcsFileRejection[]): string {
    const reasonText = (reason: PcsFileRejection['reason']): string => {
      switch (reason) {
        case 'type':
          return this.localize.term('fileTypeNotAllowed');
        case 'size':
          return this.localize.term('fileTooLarge');
        case 'count':
          return this.localize.term('tooManyFiles');
      }
    };

    const details = rejected.map(entry => `${entry.file.name || 'file'}: ${reasonText(entry.reason)}`).join(' ');

    return `${this.localize.term('filesRejected')} ${details}`.trim();
  }

  private showSelectionNotice(rejected: PcsFileRejection[], emitEvent: boolean) {
    this._selectionNotice = this.rejectionNotice(rejected);
    this._announcement = this.localize.term('filesRejected');

    if (emitEvent) {
      this.dispatchEvent(new WaPcsFileRejectEvent({ rejected }));
    }

    this.requestUpdate();
  }

  private clearSelectionNotice() {
    if (this._selectionNotice !== '') {
      this._selectionNotice = '';
      this.requestUpdate();
    }
  }

  private abortEntry(entry: UploadEntry) {
    entry.requested = false;
    const controller = entry.controller;
    entry.controller = undefined;

    if (controller) {
      try {
        controller.abort();
      } catch {
        // Cleanup continues regardless.
      }
    }
  }

  private touch() {
    this._entries = [...this._entries];
    this.requestUpdate();
  }

  private concurrencyLimit(): number {
    const value = Number(this.concurrency);

    return Number.isInteger(value) && value > 0 ? value : 2;
  }

  private isActive(entry: UploadEntry): boolean {
    return entry.status === 'preparing' || entry.status === 'transferring';
  }

  private pump() {
    if (!this.isConnected) {
      return;
    }

    const limit = this.concurrencyLimit();
    let active = this._entries.filter(entry => this.isActive(entry)).length;

    for (const entry of this._entries) {
      if (active >= limit) {
        break;
      }

      if (entry.status === 'queued' && entry.requested) {
        active++;
        void this.runEntry(entry);
      }
    }
  }

  private snapshotXhrOptions(): PcsXhrOptions {
    return {
      action: typeof this.action === 'string' ? this.action : '',
      method: this.method === 'PUT' ? 'PUT' : 'POST',
      fieldName: this.fieldName || 'file',
      fields: snapshotFields(this.fields),
      headers: snapshotFields(this.headers),
      idleTimeoutMs: this.idleTimeout,
    };
  }

  private async runEntry(entry: UploadEntry): Promise<void> {
    const generation = this._generation;
    const attempt = entry.attempt;
    const controller = new AbortController();
    const customTransport = this.transport;
    const xhrOptions = customTransport ? undefined : this.snapshotXhrOptions();

    entry.status = 'preparing';
    entry.loaded = 0;
    entry.total = undefined;
    entry.result = undefined;
    entry.error = undefined;
    entry.controller = controller;
    this.touch();
    this._announcement = this.localize.term('uploadStart');
    this.dispatchEvent(new WaPcsUploadStartEvent({ id: entry.id, attempt, file: entry.file }));

    const isCurrent = () =>
      this._generation === generation &&
      entry.controller === controller &&
      this._entries.includes(entry) &&
      entry.attempt === attempt;

    try {
      if (!isCurrent()) {
        return;
      }

      const prepareImpl: PcsUploadPrepare = this.prepare ?? defaultPrepare;
      const prepared = await prepareImpl(entry.file, { id: entry.id, attempt, signal: controller.signal });

      if (!isCurrent()) {
        return;
      }

      if (!Array.isArray(prepared) || prepared.length === 0) {
        throw new PcsUploadError('preparation', 'Preparation returned no parts');
      }

      if (!prepared.every(isDeliverablePreparedPart)) {
        throw new PcsUploadError('preparation', 'Preparation returned an invalid part');
      }

      const parts: PcsPreparedPart[] = prepared.slice();

      if (!customTransport) {
        if (parts.length !== 1) {
          throw new PcsUploadError(
            'configuration',
            'The built-in upload transport requires exactly one prepared part; use a custom transport for multiple parts',
          );
        }

        if (!xhrOptions || !xhrOptions.action.trim()) {
          throw new PcsUploadError('configuration', 'Missing upload action');
        }
      }

      const totalBytes = parts.reduce((sum, part) => sum + (part.blob?.size ?? 0), 0);
      entry.total = totalBytes;
      entry.loaded = 0;
      entry.status = 'transferring';
      this.touch();

      const transport = customTransport ?? createPcsXhrTransport(xhrOptions!);
      const result = await transport(entry.file, parts, {
        id: entry.id,
        attempt,
        signal: controller.signal,
        progress: (loaded, total) => {
          if (!isCurrent() || entry.status !== 'transferring') {
            return;
          }

          const normalizedLoaded = typeof loaded === 'number' && Number.isFinite(loaded) ? Math.max(0, loaded) : 0;

          if (typeof total === 'number' && Number.isFinite(total) && total >= 0) {
            entry.total = total;
            entry.loaded = Math.min(normalizedLoaded, total);
          } else {
            entry.total = undefined;
            entry.loaded = normalizedLoaded;
          }

          this.touch();
          this.dispatchEvent(
            new WaPcsUploadProgressEvent({
              id: entry.id,
              attempt,
              file: entry.file,
              loaded: entry.loaded,
              ...(entry.total !== undefined ? { total: entry.total } : {}),
            }),
          );
        },
      });

      if (!isCurrent()) {
        return;
      }

      if (
        !result ||
        typeof result !== 'object' ||
        typeof result.status !== 'number' ||
        !Number.isInteger(result.status)
      ) {
        throw new PcsUploadError('invalid-result', 'Transport returned an invalid result');
      }

      if (!isPcsHttpStatus(result.status)) {
        throw new PcsUploadError('invalid-result', 'Transport returned an invalid status');
      }

      if (!isPcsUploadSuccessStatus(result.status)) {
        throw new PcsUploadError('http', { status: result.status });
      }

      entry.status = 'completed';
      entry.result = { status: result.status, ...(result.body !== undefined ? { body: result.body } : {}) };
      entry.error = undefined;

      if (entry.total === undefined) {
        entry.total = entry.loaded > 0 ? entry.loaded : entry.file.size;
      }

      entry.loaded = entry.total;
      entry.controller = undefined;
      this._announcement = this.localize.term('uploadCompleted');
      this.touch();
      this.dispatchEvent(
        new WaPcsUploadCompleteEvent({ id: entry.id, attempt, file: entry.file, result: entry.result }),
      );
    } catch (error) {
      const stillCurrent = isCurrent();

      if (stillCurrent) {
        entry.controller = undefined;
        entry.requested = false;

        if (isPcsAbortError(error)) {
          entry.status = 'canceled';
          entry.loaded = 0;
          this._announcement = this.localize.term('uploadCanceled');
          this.touch();
          this.dispatchEvent(new WaPcsUploadCancelEvent({ id: entry.id, attempt, file: entry.file }));
        } else {
          const failure = error instanceof Error ? error : new Error(String(error));
          entry.status = 'failed';
          entry.error = failure;
          this._announcement = this.localize.term('uploadError');
          this.touch();
          this.dispatchEvent(new WaPcsUploadErrorEvent({ id: entry.id, attempt, file: entry.file, error: failure }));
        }
      }
    } finally {
      if (entry.controller === controller) {
        entry.controller = undefined;
      }

      if (this._generation === generation && this._entries.includes(entry)) {
        this.touch();
        this.pump();
      }
    }
  }

  private handlePickerInput = (event: Event) => {
    event.stopPropagation();
  };

  private handlePickerReject = (event: Event) => {
    const detail = (event as CustomEvent<{ rejected?: PcsFileRejection[] }>).detail;
    const rejected = detail?.rejected;

    if (!Array.isArray(rejected) || rejected.length === 0) {
      return;
    }

    this._pickerRejected = true;
    this._selectionNotice = this.rejectionNotice(rejected);
    this._announcement = this.localize.term('filesRejected');
    this.requestUpdate();
    queueMicrotask(() => {
      this._pickerRejected = false;
    });
  };

  private handlePickerChange = (event: Event) => {
    event.stopPropagation();
    const picker = this.picker;

    if (!picker) {
      return;
    }

    const files = [...picker.files];
    const hadRejection = this._pickerRejected;
    this._pickerRejected = false;
    picker.clear();

    if (files.length > 0) {
      this.queueFiles(files, { preserveNotice: hadRejection, emitRejection: false });
    } else if (!hadRejection) {
      this.clearSelectionNotice();
    }
  };

  private handlePickerClear = (event: Event) => {
    event.stopPropagation();
  };

  private handleQueueFocusIn = (event: FocusEvent) => {
    const target = event.target as HTMLElement | null;
    const button = target?.closest?.('button[data-action]') as HTMLButtonElement | null;

    if (!button || !button.dataset.id) {
      return;
    }

    const row = button.closest('[part~="item"]') as HTMLElement | null;
    const rowIndex = this._entries.findIndex(entry => entry.id === button.dataset.id);
    const rowButtons = row ? [...row.querySelectorAll<HTMLButtonElement>('button[data-action]')] : [];
    this._focusedAction = {
      element: button,
      id: button.dataset.id,
      action: button.dataset.action || '',
      rowIndex: Math.max(0, rowIndex),
      actionIndex: Math.max(0, rowButtons.indexOf(button)),
    };
  };

  private scheduleFocusRestore() {
    const info = this._focusedAction;

    if (!info) {
      return;
    }

    const stale = !info.element.isConnected || info.element.disabled;

    if (!stale) {
      if (this.shadowRoot?.activeElement !== info.element) {
        this._focusedAction = undefined;
      }

      return;
    }

    this._focusedAction = undefined;
    void this.updateComplete.then(() => this.restoreFocus(info));
  }

  private restoreFocus(info: FocusedAction) {
    const activeInShadow = this.shadowRoot?.activeElement;
    const documentActive = typeof document !== 'undefined' ? document.activeElement : null;
    const focusLost =
      !activeInShadow && (documentActive === null || documentActive === document.body || documentActive === this);

    if (!focusLost) {
      return;
    }

    const target = this.findFocusTarget(info);

    if (target) {
      target.focus({ preventScroll: true });
    } else {
      this.picker?.focus({ preventScroll: true });
    }
  }

  private findFocusTarget(info: FocusedAction): HTMLButtonElement | null {
    const rows = [...(this.shadowRoot?.querySelectorAll<HTMLElement>('[part~="item"]') ?? [])];
    const enabledActions = (row: HTMLElement) =>
      [...row.querySelectorAll<HTMLButtonElement>('button[data-action]')].filter(button => !button.disabled);
    const search = (start: number, step: 1 | -1): HTMLButtonElement | null => {
      for (let index = start; index >= 0 && index < rows.length; index += step) {
        const buttons = enabledActions(rows[index]);

        if (buttons.length > 0) {
          return buttons[0];
        }
      }

      return null;
    };
    const rowIndex = rows.findIndex(row => row.dataset.id === info.id);

    if (rowIndex >= 0) {
      const row = rows[rowIndex];
      const buttons = enabledActions(row);

      if (buttons.length > 0) {
        return buttons[Math.min(info.actionIndex, buttons.length - 1)];
      }

      return search(rowIndex + 1, 1) ?? search(rowIndex - 1, -1);
    }

    const nextIndex = Math.min(Math.max(0, info.rowIndex), rows.length);

    return search(nextIndex, 1) ?? search(nextIndex - 1, -1);
  }

  private handleQueueClick = (event: Event) => {
    const target = event.target as HTMLElement | null;
    const button = target?.closest?.('button[data-action]') as HTMLButtonElement | null;

    if (!button || button.disabled || this.disabled) {
      return;
    }

    const id = button.dataset.id;

    if (!id) {
      return;
    }

    switch (button.dataset.action) {
      case 'start':
        this.start(id);
        break;
      case 'retry':
        this.retry(id);
        break;
      case 'cancel':
        this.cancel(id);
        break;
      case 'remove':
        this.removeItem(id);
        break;
    }
  };

  private aggregateProgress(): { loaded: number; total: number; indeterminate: boolean; percent: number } | null {
    const active = this._entries.filter(entry => this.isActive(entry));
    const completed = this._entries.filter(entry => entry.status === 'completed');

    if (active.length === 0 && completed.length === 0) {
      return null;
    }

    if (active.some(entry => entry.status === 'preparing' || entry.total === undefined)) {
      return { loaded: 0, total: 0, indeterminate: true, percent: 0 };
    }

    let loaded = 0;
    let total = 0;

    for (const entry of completed) {
      const size = entry.total ?? entry.file.size;
      loaded += size;
      total += size;
    }

    for (const entry of active) {
      const size = entry.total ?? entry.file.size;
      loaded += Math.min(entry.loaded, Math.max(size, 0));
      total += Math.max(size, 0);
    }

    if (total === 0) {
      return { loaded: 0, total: 0, indeterminate: false, percent: active.length > 0 ? 0 : 100 };
    }

    return { loaded, total, indeterminate: false, percent: Math.round((loaded / total) * 100) };
  }

  private itemProgress(entry: UploadEntry): { percent: number; indeterminate: boolean } {
    if (entry.status === 'completed') {
      return { percent: 100, indeterminate: false };
    }

    if (entry.status === 'preparing' || (entry.status === 'transferring' && entry.total === undefined)) {
      return { percent: 0, indeterminate: true };
    }

    if (entry.status === 'transferring' && entry.total !== undefined) {
      const percent =
        entry.total === 0 ? 0 : Math.min(100, Math.max(0, Math.round((entry.loaded / entry.total) * 100)));

      return { percent, indeterminate: false };
    }

    return { percent: 0, indeterminate: false };
  }

  private itemPercent(entry: UploadEntry): number {
    return this.itemProgress(entry).percent;
  }

  private errorText(entry: UploadEntry): string {
    const error = entry.error;

    if (error instanceof PcsUploadError) {
      switch (error.code) {
        case 'configuration':
          return this.localize.term('uploadConfigurationError');
        case 'preparation':
          return this.localize.term('uploadPreparationError');
        case 'invalid-result':
          return this.localize.term('uploadInvalidResultError');
        case 'http':
          return this.localize.term('uploadHttpError', error.status ?? '');
        case 'network':
          return this.localize.term('uploadNetworkError');
        case 'timeout':
          return this.localize.term('uploadTimeoutError');
      }
    }

    return error?.message || this.localize.term('uploadFailed');
  }

  private noteId(entry: UploadEntry): string {
    return `pcs-upload-note-${entry.id}-${entry.attempt}`;
  }

  private statusText(entry: UploadEntry): string {
    switch (entry.status) {
      case 'queued':
        return this.localize.term('uploadQueued');
      case 'preparing':
        return this.localize.term('uploadPreparing');
      case 'transferring': {
        const percent = this.itemPercent(entry);

        return entry.total && entry.total > 0
          ? `${this.localize.term('uploadProgress')} ${percent}%`
          : this.localize.term('uploadProgress');
      }
      case 'completed':
        return this.localize.term('uploadCompleted');
      case 'failed':
        return this.localize.term('uploadError');
      case 'canceled':
        return this.localize.term('uploadCanceled');
    }
  }

  private renderEntry(entry: UploadEntry) {
    const noteId = this.noteId(entry);
    const hasError = entry.status === 'failed' && Boolean(entry.error);
    const progress = this.itemProgress(entry);
    const statusText = this.statusText(entry);
    const fileName = entry.file.name;
    const retryable = entry.status === 'failed' || entry.status === 'canceled';
    const cancelable = entry.status === 'preparing' || entry.status === 'transferring';

    return html`
      <div
        part="item"
        class="item"
        data-id=${entry.id}
        data-status=${entry.status}
        role="group"
        aria-label=${fileName}
        aria-describedby=${ifDefined(hasError ? noteId : undefined)}
      >
        <div class="item-header">
          <span class="filename">${fileName}</span>
          <span class="status">${statusText}</span>
        </div>

        <div
          part="progress"
          class="progress ${progress.indeterminate ? 'indeterminate' : ''}"
          role="progressbar"
          aria-label=${`${this.localize.term('uploadProgress')} ${fileName}`}
          aria-valuemin="0"
          aria-valuemax="100"
          aria-valuenow=${ifDefined(progress.indeterminate ? undefined : String(progress.percent))}
          aria-valuetext=${statusText}
        >
          <div
            class="bar ${progress.indeterminate ? 'indeterminate' : ''}"
            style=${progress.indeterminate ? 'inline-size: 35%' : `inline-size: ${progress.percent}%`}
          ></div>
        </div>

        ${hasError
          ? html`<div part="error" class="error" id=${noteId} role="alert">${this.errorText(entry)}</div>`
          : ''}

        <div part="actions" class="actions">
          ${entry.status === 'queued'
            ? html`
                <button
                  type="button"
                  class="action"
                  data-action="start"
                  data-id=${entry.id}
                  ?disabled=${this.disabled}
                  aria-label=${`${this.localize.term('uploadStartAction')} ${fileName}`}
                >
                  ${this.localize.term('uploadStartAction')}
                </button>
              `
            : ''}
          ${retryable
            ? html`
                <button
                  type="button"
                  class="action"
                  data-action="retry"
                  data-id=${entry.id}
                  ?disabled=${this.disabled}
                  aria-label=${`${this.localize.term('uploadRetry')} ${fileName}`}
                >
                  ${this.localize.term('uploadRetry')}
                </button>
              `
            : ''}
          ${cancelable
            ? html`
                <button
                  type="button"
                  class="action"
                  data-action="cancel"
                  data-id=${entry.id}
                  ?disabled=${this.disabled}
                  aria-label=${`${this.localize.term('uploadCancelAction')} ${fileName}`}
                >
                  ${this.localize.term('uploadCancelAction')}
                </button>
              `
            : ''}
          <button
            type="button"
            class="action"
            data-action="remove"
            data-id=${entry.id}
            ?disabled=${this.disabled}
            aria-label=${`${this.localize.term('uploadRemove')} ${fileName}`}
          >
            ${this.localize.term('uploadRemove')}
          </button>
        </div>
      </div>
    `;
  }

  render() {
    const aggregate = this.aggregateProgress();
    const dropText = this.localize.term(this.multiple ? 'dropFilesHere' : 'dropFileHere');

    return html`
      <div part="picker" class="picker">
        <wa-pcs-file-input
          ?disabled=${this.disabled}
          ?multiple=${this.multiple}
          .accept=${this.accept}
          .maxFiles=${this.maxFiles}
          .maxFileSize=${this.maxFileSize}
          .capacity=${this.selectionCapacityValue()}
          .getCapacity=${this.selectionCapacityBound}
          .label=${this.label}
          .hint=${this.hint}
          .labels=${this.labels}
          @input=${this.handlePickerInput}
          @change=${this.handlePickerChange}
          @wa-clear=${this.handlePickerClear}
          @wa-pcs-file-reject=${this.handlePickerReject}
        >
          <slot name="label" slot="label">${this.label}</slot>
          <slot name="hint" slot="hint">${this.hint}</slot>
          <slot name="dropzone" slot="dropzone"><span class="drop-text">${dropText}</span></slot>
        </wa-pcs-file-input>
        ${this._selectionNotice
          ? html`<div part="selection-error" class="selection-error" role="alert">${this._selectionNotice}</div>`
          : ''}
      </div>

      <div part="queue" class="queue" @click=${this.handleQueueClick} @focusin=${this.handleQueueFocusIn}>
        ${this._entries.length === 0
          ? html`<slot name="empty"><p class="empty-text">${this.localize.term('uploadEmpty')}</p></slot>`
          : html`
              ${aggregate
                ? html`
                    <div class="aggregate">
                      <div
                        class="aggregate-track"
                        role="progressbar"
                        aria-label=${this.localize.term('uploadProgress')}
                        aria-valuemin="0"
                        aria-valuemax="100"
                        aria-valuenow=${ifDefined(aggregate.indeterminate ? undefined : String(aggregate.percent))}
                      >
                        <div
                          class="aggregate-bar ${aggregate.indeterminate ? 'indeterminate' : ''}"
                          style=${aggregate.indeterminate ? 'inline-size: 35%' : `inline-size: ${aggregate.percent}%`}
                        ></div>
                      </div>
                      <span class="aggregate-text"> ${aggregate.indeterminate ? '' : `${aggregate.percent}%`} </span>
                    </div>
                  `
                : ''}
              ${repeat(
                this._entries,
                entry => entry.id,
                entry => this.renderEntry(entry),
              )}
            `}
      </div>

      <div class="live-region" role="status" aria-live="polite" aria-atomic="true">${this._announcement}</div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wa-pcs-file-upload': WaPcsFileUpload;
  }
}
