// cspell:ignore Perun

import { html } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { WaPcsFileRejectEvent } from '../../events/pcs-file-reject.js';
import { WaPcsUploadCancelEvent } from '../../events/pcs-upload-cancel.js';
import { WaPcsUploadCompleteEvent } from '../../events/pcs-upload-complete.js';
import { WaPcsUploadErrorEvent } from '../../events/pcs-upload-error.js';
import { WaPcsUploadProgressEvent } from '../../events/pcs-upload-progress.js';
import { WaPcsUploadRetryEvent } from '../../events/pcs-upload-retry.js';
import { WaPcsUploadStartEvent } from '../../events/pcs-upload-start.js';
import { pcsLabelsConverter, samePcsLabels, sanitizePcsLabels, type PcsLabels } from '../../internal/pcs/labels.js';
import WebAwesomeElement from '../../internal/webawesome-element.js';
import { getPcsDefaultLabels, PcsLocalizeController, setPcsDefaultLabels } from '../../utilities/pcs-localize.js';
import {
  isPcsAbortError,
  pcsAbortError,
  validatePcsFiles,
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

let nextItemId = 0;

const defaultPrepare: PcsUploadPrepare = async (file: File) => [{ name: 'original', blob: file, filename: file.name }];

function parseXhrBody(xhr: XMLHttpRequest): unknown {
  const text = typeof xhr.responseText === 'string' ? xhr.responseText : '';

  if (!text) {
    return undefined;
  }

  const type = (xhr.getResponseHeader?.('content-type') || '').toLowerCase();

  if (type.includes('json')) {
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }

  return text;
}

function errorMessageFromBody(body: unknown, status: number): string {
  if (body && typeof body === 'object' && typeof (body as { error?: unknown }).error === 'string') {
    return (body as { error: string }).error;
  }

  if (typeof body === 'string' && body.trim()) {
    return body.trim();
  }

  return `Upload failed with status ${status}`;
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

  private _generation = 0;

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
    let changed = false;

    for (const entry of this._entries) {
      entry.requested = false;
      const controller = entry.controller;
      entry.controller = undefined;

      if (controller) {
        try {
          controller.abort();
        } catch {
          // Abort must not prevent cleanup of the remaining entries.
        }
      }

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

  /**
   * Validates and queues files, returning the IDs of accepted items. Rejected files emit one
   * `wa-pcs-file-reject` event. With `auto`, accepted items start immediately.
   */
  add(files: File[] | FileList | readonly File[]): string[] {
    const list = Array.from(files as ArrayLike<File>).filter(
      (file): file is File => Boolean(file) && typeof (file as File).name === 'string',
    );

    if (list.length === 0) {
      return [];
    }

    const maxFiles =
      typeof this.maxFiles === 'number' && Number.isFinite(this.maxFiles) && this.maxFiles > 0
        ? Math.floor(this.maxFiles)
        : 0;
    const remaining = maxFiles > 0 ? Math.max(0, maxFiles - this._entries.length) : Number.POSITIVE_INFINITY;
    const { accepted, rejected } = validatePcsFiles(list, {
      accept: this.accept,
      maxFiles: this.maxFiles,
      maxFileSize: this.maxFileSize,
      multiple: this.multiple,
      capacity: remaining,
    });

    if (rejected.length > 0) {
      this.dispatchEvent(new WaPcsFileRejectEvent({ rejected }));
      this._announcement = this.localize.term('filesRejected');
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
    let changed = false;

    for (const entry of [...this._entries]) {
      if (id !== undefined && entry.id !== id) {
        continue;
      }

      if (entry.status !== 'queued' && entry.status !== 'preparing' && entry.status !== 'transferring') {
        continue;
      }

      entry.requested = false;
      entry.status = 'canceled';
      entry.loaded = 0;
      entry.total = undefined;
      entry.result = undefined;
      entry.error = undefined;
      const controller = entry.controller;
      entry.controller = undefined;

      if (controller) {
        try {
          controller.abort();
        } catch {
          // The item is already marked canceled.
        }
      }

      changed = true;
      this._announcement = this.localize.term('uploadCanceled');
      this.dispatchEvent(new WaPcsUploadCancelEvent({ id: entry.id, attempt: entry.attempt, file: entry.file }));
    }

    if (changed) {
      this.touch();
      this.pump();
    }
  }

  /** Retries one failed or canceled item with a new attempt number and starting it. */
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

  /** Removes one item, or every item when `id` is omitted, aborting active work and clearing notes. */
  remove(id?: string) {
    const targets = this._entries.filter(entry => id === undefined || entry.id === id);

    if (targets.length === 0) {
      return;
    }

    for (const entry of targets) {
      entry.requested = false;
      const controller = entry.controller;
      entry.controller = undefined;

      if (controller) {
        try {
          controller.abort();
        } catch {
          // Removal continues regardless.
        }
      }
    }

    this._entries = this._entries.filter(entry => !targets.includes(entry));
    this.touch();
    this.pump();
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

  private createXhrTransport(): PcsUploadTransport {
    return (file, parts, ctx) =>
      new Promise<PcsUploadResult>((resolve, reject) => {
        if (parts.length !== 1) {
          reject(new Error('Multiple prepared parts require a custom transport'));

          return;
        }

        const part = parts[0];

        if (!this.action) {
          reject(new Error('Missing upload action'));

          return;
        }

        if (typeof XMLHttpRequest === 'undefined') {
          reject(new Error('XMLHttpRequest is not available'));

          return;
        }

        const method: 'POST' | 'PUT' = this.method === 'PUT' ? 'PUT' : 'POST';
        const xhr = new XMLHttpRequest();
        let settled = false;

        const cleanup = () => {
          ctx.signal.removeEventListener('abort', onAbort);
        };
        const finish = (fn: () => void) => {
          if (settled) {
            return;
          }

          settled = true;
          cleanup();
          fn();
        };
        const onAbort = () => {
          try {
            xhr.abort();
          } catch {
            // Aborting an unfinished stub must not throw.
          }
          finish(() => reject(pcsAbortError()));
        };

        try {
          xhr.open(method, this.action, true);
        } catch (error) {
          reject(error instanceof Error ? error : new Error(String(error)));

          return;
        }

        const headers = this.headers ?? {};
        let hasContentType = false;

        for (const [name, value] of Object.entries(headers)) {
          if (name.toLowerCase() === 'content-type') {
            hasContentType = true;
          }
          xhr.setRequestHeader(name, String(value));
        }

        if (method === 'PUT' && !hasContentType) {
          xhr.setRequestHeader('Content-Type', part.blob.type || 'application/octet-stream');
        }

        if (xhr.upload) {
          xhr.upload.onprogress = event => {
            if (settled) {
              return;
            }

            ctx.progress(event.loaded, event.lengthComputable ? event.total : undefined);
          };
        }

        xhr.onload = () => {
          const body = parseXhrBody(xhr);

          if (xhr.status >= 200 && xhr.status < 300) {
            finish(() => resolve({ status: xhr.status, ...(body !== undefined ? { body } : {}) }));
          } else {
            const failure = new Error(errorMessageFromBody(body, xhr.status)) as Error & { status?: number };
            failure.status = xhr.status;
            finish(() => reject(failure));
          }
        };
        xhr.onerror = () => finish(() => reject(new Error('Network error')));
        xhr.onabort = () => finish(() => reject(pcsAbortError()));
        xhr.ontimeout = () => finish(() => reject(new Error('Upload timed out')));

        ctx.signal.addEventListener('abort', onAbort, { once: true });

        if (ctx.signal.aborted) {
          onAbort();

          return;
        }

        try {
          if (method === 'POST') {
            const data = new FormData();

            for (const [name, value] of Object.entries(this.fields ?? {})) {
              data.append(name, String(value));
            }

            data.append(this.fieldName || 'file', part.blob, part.filename || file.name);
            xhr.send(data);
          } else {
            xhr.send(part.blob);
          }
        } catch (error) {
          finish(() => reject(error instanceof Error ? error : new Error(String(error))));
        }
      });
  }

  private async runEntry(entry: UploadEntry): Promise<void> {
    const generation = this._generation;
    const attempt = entry.attempt;
    const controller = new AbortController();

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
      const prepareImpl: PcsUploadPrepare = this.prepare ?? defaultPrepare;
      const prepared = await prepareImpl(entry.file, { id: entry.id, attempt, signal: controller.signal });

      if (!isCurrent()) {
        return;
      }

      if (!prepared || prepared.length === 0) {
        throw new Error('Preparation returned no parts');
      }

      const parts: PcsPreparedPart[] = prepared.slice();
      const totalBytes = parts.reduce((sum, part) => sum + (part.blob?.size ?? 0), 0);
      entry.total = totalBytes;
      entry.loaded = 0;
      entry.status = 'transferring';
      this.touch();

      const transport = this.transport ?? this.createXhrTransport();
      const result = await transport(entry.file, parts, {
        id: entry.id,
        attempt,
        signal: controller.signal,
        progress: (loaded, total) => {
          if (!isCurrent() || entry.status !== 'transferring') {
            return;
          }

          entry.loaded = Math.max(0, typeof loaded === 'number' && Number.isFinite(loaded) ? loaded : 0);

          if (typeof total === 'number' && Number.isFinite(total) && total >= 0) {
            entry.total = total;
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

      if (!result || typeof result.status !== 'number') {
        throw new Error('Transport returned an invalid result');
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

      if (this._entries.includes(entry)) {
        this.touch();
        this.pump();
      }
    }
  }

  private handlePickerInput = (event: Event) => {
    event.stopPropagation();
  };

  private handlePickerChange = (event: Event) => {
    event.stopPropagation();
    const picker = this.picker;

    if (!picker) {
      return;
    }

    const files = [...picker.files];
    picker.clear();

    if (files.length > 0) {
      this.add(files);
    }
  };

  private handlePickerClear = (event: Event) => {
    event.stopPropagation();
  };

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
        this.remove(id);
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
      loaded += Math.min(entry.loaded, Math.max(size, entry.loaded));
      total += Math.max(size, entry.loaded);
    }

    return { loaded, total, indeterminate: false, percent: total > 0 ? Math.round((loaded / total) * 100) : 100 };
  }

  private itemPercent(entry: UploadEntry): number {
    if (entry.status === 'completed') {
      return 100;
    }

    if (entry.total && entry.total > 0) {
      return Math.min(100, Math.max(0, Math.round((entry.loaded / entry.total) * 100)));
    }

    return 0;
  }

  private errorText(entry: UploadEntry): string {
    return entry.error?.message || this.localize.term('uploadError');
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
          .label=${this.label}
          .hint=${this.hint}
          .labels=${this.labels}
          @input=${this.handlePickerInput}
          @change=${this.handlePickerChange}
          @wa-clear=${this.handlePickerClear}
        >
          <slot name="label" slot="label">${this.label}</slot>
          <slot name="hint" slot="hint">${this.hint}</slot>
          <slot name="dropzone" slot="dropzone"><span class="drop-text">${dropText}</span></slot>
        </wa-pcs-file-input>
      </div>

      <div part="queue" class="queue" @click=${this.handleQueueClick}>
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
                          class="aggregate-bar"
                          style=${aggregate.indeterminate ? 'inline-size: 35%' : `inline-size: ${aggregate.percent}%`}
                        ></div>
                      </div>
                      <span class="aggregate-text"> ${aggregate.indeterminate ? '' : `${aggregate.percent}%`} </span>
                    </div>
                  `
                : ''}
              ${this._entries.map(entry => {
                const noteId = this.noteId(entry);
                const hasError = entry.status === 'failed' && Boolean(entry.error);
                const percent = this.itemPercent(entry);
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
                      class="progress"
                      role="progressbar"
                      aria-label=${`${this.localize.term('uploadProgress')} ${fileName}`}
                      aria-valuemin="0"
                      aria-valuemax="100"
                      aria-valuenow=${String(percent)}
                      aria-valuetext=${statusText}
                    >
                      <div class="bar" style=${`inline-size: ${percent}%`}></div>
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
                              aria-label=${`${this.localize.term('uploadStart')} ${fileName}`}
                            >
                              ${this.localize.term('uploadStart')}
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
                              aria-label=${`${this.localize.term('uploadCanceled')} ${fileName}`}
                            >
                              ${this.localize.term('uploadCanceled')}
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
              })}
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
