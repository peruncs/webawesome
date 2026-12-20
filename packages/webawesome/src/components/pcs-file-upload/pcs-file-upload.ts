// cspell:ignore Perun

import { html, nothing, type PropertyValues } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { repeat } from 'lit/directives/repeat.js';
import { WaPcsFileRejectEvent } from '../../events/pcs-file-reject.js';
import { WaPcsUploadCancelEvent } from '../../events/pcs-upload-cancel.js';
import { WaPcsUploadCompleteEvent } from '../../events/pcs-upload-complete.js';
import { WaPcsUploadErrorEvent } from '../../events/pcs-upload-error.js';
import { WaPcsUploadProgressEvent } from '../../events/pcs-upload-progress.js';
import { WaPcsUploadQueueChangeEvent } from '../../events/pcs-upload-queue-change.js';
import { WaPcsUploadRetryEvent } from '../../events/pcs-upload-retry.js';
import { WaPcsUploadStartEvent } from '../../events/pcs-upload-start.js';
import { announce } from '../../internal/live-announcer.js';
import { rejectionTerms, validatePcsFiles, type PcsFileRejection } from '../../internal/pcs/file-selection.js';
import { PcsLocalized } from '../../internal/pcs/localized.js';
import {
  aggregateProgress,
  itemProgress,
  UploadQueue,
  type UploadQueueEvent,
} from '../../internal/pcs/upload-queue.js';
import { createPcsXhrTransport } from '../../internal/pcs/xhr-upload.js';
import { HasSlotController } from '../../internal/slot.js';
import WebAwesomeElement from '../../internal/webawesome-element.js';
import visuallyHidden from '../../styles/component/visually-hidden.styles.js';
import {
  PcsUploadError,
  type PcsUploadItem,
  type PcsUploadPrepare,
  type PcsUploadTransport,
} from '../../utilities/pcs-upload.js';
import '../button/button.js';
import type WaButton from '../button/button.js';
import '../pcs-file-input/pcs-file-input.js';
import type WaPcsFileInput from '../pcs-file-input/pcs-file-input.js';
import '../progress-bar/progress-bar.js';
import styles from './pcs-file-upload.styles.js';

const STATUS_TERMS = {
  queued: 'uploadQueued',
  preparing: 'uploadPreparing',
  transferring: 'uploadProgress',
  completed: 'uploadCompleted',
  failed: 'uploadFailed',
  canceled: 'uploadCanceled',
} as const;

const ERROR_TERMS = {
  configuration: 'uploadConfigurationError',
  preparation: 'uploadPreparationError',
  'invalid-result': 'uploadInvalidResultError',
  http: 'uploadHttpError',
  network: 'uploadNetworkError',
  timeout: 'uploadTimeoutError',
} as const;

const ACTION_TERMS = {
  start: 'uploadStartAction',
  retry: 'uploadRetry',
  cancel: 'uploadCancelAction',
  remove: 'uploadRemove',
} as const;

type ItemAction = keyof typeof ACTION_TERMS;

/** The item action that had focus last, so focus has a place to go when the action disappears. */
interface FocusedAction {
  button: WaButton;
  itemId?: string;
  row: number;
  index: number;
}

/**
 * @summary File uploads queue picked or dropped files, prepare them with an optional host adapter, transfer them with
 *  XHR or a custom transport, and report per-item results and failures. Progress events come only from the active
 *  transport's `ctx.progress()` callback during transfer, not during preparation.
 * @documentation https://peruncs.github.io/webawesome/components/pcs-file-upload/
 * @status experimental
 * @since 1.0
 *
 * @dependency wa-button
 * @dependency wa-pcs-file-input
 * @dependency wa-progress-bar
 *
 * @slot label - Forwarded label for the inner file input.
 * @slot hint - Forwarded hint for the inner file input.
 * @slot dropzone - Forwarded custom drop target content for the inner file input.
 * @slot empty - Content shown when the queue is empty.
 *
 * @event {{ rejected: PcsFileRejection[] }} wa-pcs-file-reject - Emitted once per selection when files fail the type, size
 *  or queue capacity check. Each rejection has the `file` and a `reason`: `type`, `size` or `count`.
 * @event {{ added: readonly PcsUploadItem[], removed: readonly PcsUploadItem[] }} wa-pcs-upload-queue-change - Emitted
 *  once after items were added to the queue or removed from it, by the user or by a method.
 * @event {{ id: string, attempt: number, file: File }} wa-pcs-upload-start - Emitted when an attempt starts.
 * @event {{ id: string, attempt: number, file: File, loaded: number, total?: number }} wa-pcs-upload-progress - Emitted
 *  while an item transfers. There is no `total` while the size is unknown.
 * @event {{ id: string, attempt: number, file: File, result: PcsUploadResult }} wa-pcs-upload-complete - Emitted when an
 *  attempt ends with a 2xx result.
 * @event {{ id: string, attempt: number, file: File, error: Error }} wa-pcs-upload-error - Emitted when an attempt fails.
 *  Failures found by the element itself are a `PcsUploadError`.
 * @event {{ id: string, attempt: number, file: File }} wa-pcs-upload-cancel - Emitted when an attempt is canceled.
 * @event {{ id: string, attempt: number, file: File }} wa-pcs-upload-retry - Emitted when an item is tried again.
 *
 * @csspart picker - The inner `<wa-pcs-file-input>`.
 * @csspart selection-error - The localized summary of rejected files from the last selection.
 * @csspart total - The `<wa-progress-bar>` of the whole queue, with waiting files and without failed or canceled ones.
 * @csspart queue - The list of queued items.
 * @csspart item - One queued item group.
 * @csspart progress - One item's `<wa-progress-bar>`.
 * @csspart error - One item's localized failure note.
 * @csspart actions - One item's action buttons.
 */
@customElement('wa-pcs-file-upload')
export default class WaPcsFileUpload extends PcsLocalized(WebAwesomeElement) {
  static css = [visuallyHidden, styles];

  private readonly hasSlotController = new HasSlotController(this, 'label', 'hint', 'dropzone');

  @query('wa-pcs-file-input') private picker!: WaPcsFileInput;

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

  /** The size of the file input and the item actions. */
  @property({ reflect: true }) size: 'xs' | 's' | 'm' | 'l' | 'xl' = 'm';

  /** Forwarded accept list for the inner file input. */
  @property() accept = '';

  /** Forwarded multiple flag for the inner file input. */
  @property({ type: Boolean, reflect: true }) multiple = false;

  /** Maximum number of files in the queue. Omitted or non-positive means unbounded. */
  @property({ attribute: 'max-files', type: Number }) maxFiles?: number;

  /** Maximum size of one file in bytes. Omitted or non-positive means unbounded. */
  @property({ attribute: 'max-file-size', type: Number }) maxFileSize?: number;

  /** Disables picking, dropping and item actions. */
  @property({ type: Boolean, reflect: true }) disabled = false;

  /**
   * Only required for SSR. Set to `true` if you're slotting in a `label` element so the server-rendered markup includes
   * the label before the component hydrates on the client.
   */
  @property({ attribute: 'with-label', type: Boolean }) withLabel = false;

  /**
   * Only required for SSR. Set to `true` if you're slotting in a `hint` element so the server-rendered markup includes
   * the hint before the component hydrates on the client.
   */
  @property({ attribute: 'with-hint', type: Boolean }) withHint = false;

  /**
   * Only required for SSR. Set to `true` if you're slotting in a `dropzone` element so the server-rendered markup
   * includes it before the component hydrates on the client.
   */
  @property({ attribute: 'with-dropzone', type: Boolean }) withDropzone = false;

  /** Extra multipart form fields appended before the file part on `POST` transfers. */
  @property({ attribute: false }) fields: Record<string, string> = {};

  /** Extra request headers applied to built-in XHR transfers. */
  @property({ attribute: false }) headers: Record<string, string> = {};

  /** Optional preparation step run before each attempt. Defaults to the unchanged file. */
  @property({ attribute: false }) prepare?: PcsUploadPrepare;

  /** Optional transfer implementation. When omitted, XHR posts to `action`. */
  @property({ attribute: false }) transport?: PcsUploadTransport;

  /** The rejected files of the last selection. */
  @state() private rejected: readonly PcsFileRejection[] = [];

  private focusedAction?: FocusedAction;
  private progressFrame = 0;

  private readonly queue = new UploadQueue({
    ready: () => this.isConnected,
    concurrency: () => (Number.isInteger(this.concurrency) && this.concurrency > 0 ? this.concurrency : 2),
    hooks: () => ({
      prepare: this.prepare,
      transport:
        this.transport ??
        createPcsXhrTransport({
          action: this.action,
          method: this.method,
          fieldName: this.fieldName,
          fields: this.fields,
          headers: this.headers,
          idleTimeoutMs: this.idleTimeout,
        }),
    }),
    changed: onlyProgress => (onlyProgress ? this.renderInNextFrame() : this.requestUpdate()),
    listed: (added, removed) => this.dispatchEvent(new WaPcsUploadQueueChangeEvent({ added, removed })),
    emit: event => this.handleQueueEvent(event),
  });

  /** Immutable snapshots of the queued items, in input order. */
  get items(): readonly PcsUploadItem[] {
    return this.queue.items;
  }

  override connectedCallback() {
    super.connectedCallback();

    if (this.auto) {
      this.queue.start();
    } else {
      this.queue.pump();
    }
  }

  override disconnectedCallback() {
    super.disconnectedCallback();

    // Moving the element disconnects and reconnects it in one task. Only a real removal interrupts the work.
    queueMicrotask(() => {
      if (!this.isConnected) {
        this.queue.interrupt();
      }
    });
  }

  protected override updated(changedProperties: PropertyValues<this>) {
    super.updated(changedProperties);
    this.keepActionFocus();

    if (changedProperties.has('concurrency')) {
      queueMicrotask(() => this.queue.pump());
    }
  }

  /**
   * Validates and queues files, returning the IDs of accepted items. Rejected files emit one
   * `wa-pcs-file-reject` event. With `auto`, accepted items start immediately.
   */
  add(files: FileList | readonly File[]): string[] {
    if (!files.length) {
      return [];
    }

    const { accepted, rejected } = validatePcsFiles(files, {
      accept: this.accept,
      maxFiles: this.maxFiles,
      maxFileSize: this.maxFileSize,
      multiple: this.multiple,
      capacity: this.maxFiles && this.maxFiles > 0 ? this.maxFiles - this.items.length : undefined,
    });

    // Work starts after the events, so a listener that adds or removes files sees and changes the final state.
    this.rejected = rejected;
    const message = this.rejectionMessage();
    const ids = this.queue.add(accepted, this.auto);

    if (rejected.length) {
      announce(message);
      this.dispatchEvent(new WaPcsFileRejectEvent({ rejected: [...rejected] }));
    }

    this.queue.pump();

    return ids;
  }

  /** Starts one queued item, or every queued item when `id` is omitted. */
  start(id?: string) {
    this.queue.start(id);
  }

  /** Cancels one queued or active item, or every eligible item when `id` is omitted. */
  cancel(id?: string) {
    this.queue.cancel(id);
  }

  /** Starts a new attempt for one failed or canceled item, or for every one when `id` is omitted. */
  retry(id?: string) {
    this.queue.retry(id);
  }

  /** Removes one queue item by ID, aborting active work. Unknown IDs are a no-op. */
  removeItem(id: string) {
    // An omitted ID would mean "every item" to the queue.
    this.queue.remove(String(id));
  }

  /** Removes every queue item, aborting active work and clearing selection feedback. */
  clearQueue() {
    this.rejected = [];
    this.queue.remove();
  }

  /** A transport can report progress far more often than the screen can show it. */
  private renderInNextFrame() {
    this.progressFrame ||= requestAnimationFrame(() => {
      this.progressFrame = 0;
      this.requestUpdate();
    });
  }

  private handleQueueEvent({ type, item }: UploadQueueEvent) {
    const { id, attempt, file, loaded, total } = item;
    const detail = { id, attempt, file };
    const say = (term: 'uploadStart' | 'uploadCompleted' | 'uploadFailed' | 'uploadCanceled') =>
      announce(`${file.name}: ${this.localize.term(term)}`);

    switch (type) {
      case 'start':
        say('uploadStart');
        this.dispatchEvent(new WaPcsUploadStartEvent({ ...detail }));
        break;
      case 'progress':
        this.dispatchEvent(
          new WaPcsUploadProgressEvent({ ...detail, loaded, ...(total === undefined ? {} : { total }) }),
        );
        break;
      case 'complete':
        say('uploadCompleted');
        this.dispatchEvent(new WaPcsUploadCompleteEvent({ ...detail, result: item.result! }));
        break;
      case 'error':
        say('uploadFailed');
        this.dispatchEvent(new WaPcsUploadErrorEvent({ ...detail, error: item.error! }));
        break;
      case 'cancel':
        say('uploadCanceled');
        this.dispatchEvent(new WaPcsUploadCancelEvent({ ...detail }));
        break;
      case 'retry':
        this.dispatchEvent(new WaPcsUploadRetryEvent({ ...detail }));
        break;
    }
  }

  private rejectionMessage(): string {
    if (!this.rejected.length) {
      return '';
    }

    const details = this.rejected.map(
      rejection => `${rejection.file.name}: ${this.localize.term(rejectionTerms([rejection])[0])}`,
    );

    return [this.localize.term('filesRejected'), ...details].join(' ');
  }

  private handleFocusIn = (event: FocusEvent) => {
    const button = event.target as WaButton;
    const row = button.closest<HTMLElement>('.item');

    if (row) {
      this.focusedAction = {
        button,
        itemId: row.dataset.id,
        row: [...this.shadowRoot!.querySelectorAll('.item')].indexOf(row),
        index: [...row.querySelectorAll('wa-button')].indexOf(button),
      };
    }
  };

  /** Moves focus to the closest remaining action, or to the file input, when the focused action disappeared. */
  private async keepActionFocus() {
    const { focusedAction: last } = this;

    if (!last || last.button.isConnected) {
      if (this.shadowRoot!.activeElement !== last?.button) {
        this.focusedAction = undefined;
      }

      return;
    }

    this.focusedAction = undefined;
    const rows = [...this.shadowRoot!.querySelectorAll<HTMLElement>('.item')];
    const sameRow = rows.find(row => row.dataset.id === last.itemId);
    const buttons = (sameRow ?? rows[Math.min(last.row, rows.length - 1)])?.querySelectorAll('wa-button') ?? [];
    const target = buttons[sameRow ? Math.min(last.index, buttons.length - 1) : 0] ?? this.picker;
    await target.updateComplete;

    // Leave focus alone when the user or the page already moved it.
    if (
      !this.shadowRoot!.activeElement &&
      [document.body, this, null].includes(document.activeElement as HTMLElement)
    ) {
      target.focus({ preventScroll: true });
    }
  }

  private errorText({ error }: PcsUploadItem): string {
    if (error instanceof PcsUploadError) {
      return this.localize.term(ERROR_TERMS[error.code], error.status ?? '');
    }

    return error?.message || this.localize.term('uploadFailed');
  }

  private renderAction({ id, file }: PcsUploadItem, action: ItemAction) {
    const run = { start: this.start, retry: this.retry, cancel: this.cancel, remove: this.removeItem }[action];

    return html`
      <wa-button
        appearance="outlined"
        size=${this.size}
        data-action=${action}
        ?disabled=${this.disabled}
        @click=${() => run.call(this, id)}
      >
        ${this.localize.term(ACTION_TERMS[action])}
        <span class="wa-visually-hidden">${file.name}</span>
      </wa-button>
    `;
  }

  private renderItem(item: PcsUploadItem) {
    const { id, status, file } = item;
    const { percent, indeterminate } = itemProgress(item);
    const statusText = this.localize.term(STATUS_TERMS[status]);
    const errorId = status === 'failed' ? `error-${id}` : undefined;

    return html`
      <div
        part="item"
        class="item"
        data-id=${id}
        data-status=${status}
        role="group"
        aria-label=${file.name}
        aria-describedby=${ifDefined(errorId)}
      >
        <div class="item-header">
          <span class="filename">${file.name}</span>
          <span class="status"
            >${status === 'transferring' && !indeterminate ? `${statusText} ${percent}%` : statusText}</span
          >
        </div>

        <wa-progress-bar
          part="progress"
          label=${`${this.localize.term('uploadProgress')} ${file.name}`}
          value=${percent}
          ?indeterminate=${indeterminate}
        ></wa-progress-bar>

        ${errorId ? html`<div part="error" class="error" id=${errorId}>${this.errorText(item)}</div>` : nothing}

        <div part="actions" class="actions">
          ${status === 'queued' ? this.renderAction(item, 'start') : nothing}
          ${status === 'failed' || status === 'canceled' ? this.renderAction(item, 'retry') : nothing}
          ${status === 'preparing' || status === 'transferring' ? this.renderAction(item, 'cancel') : nothing}
          ${this.renderAction(item, 'remove')}
        </div>
      </div>
    `;
  }

  private renderTotal() {
    const total = aggregateProgress(this.items);

    return total !== null
      ? html`
          <div class="total">
            <wa-progress-bar
              part="total"
              label=${this.localize.term('uploadProgress')}
              value=${total}
            ></wa-progress-bar>
            <span>${total}%</span>
          </div>
        `
      : nothing;
  }

  render() {
    const { items } = this;
    const rejectionMessage = this.rejectionMessage();
    const hasLabel = this.hasSlotController.test('label', 'withLabel');
    const hasHint = this.hasSlotController.test('hint', 'withHint');
    const hasDropzone = this.hasSlotController.test('dropzone', 'withDropzone');

    return html`
      <wa-pcs-file-input
        part="picker"
        lang=${ifDefined(this.lang || undefined)}
        dir=${ifDefined(this.dir || undefined)}
        size=${this.size}
        label=${this.label}
        hint=${this.hint}
        accept=${this.accept}
        ?with-label=${hasLabel}
        ?with-hint=${hasHint}
        ?multiple=${this.multiple}
        ?disabled=${this.disabled}
        .labels=${this.labels}
        .selectionHandler=${(files: readonly File[]) => this.add(files)}
      >
        ${hasLabel ? html`<slot name="label" slot="label"></slot>` : nothing}
        ${hasHint ? html`<slot name="hint" slot="hint"></slot>` : nothing}
        ${hasDropzone ? html`<slot name="dropzone" slot="dropzone"></slot>` : nothing}
      </wa-pcs-file-input>

      ${rejectionMessage ? html`<div part="selection-error" class="error">${rejectionMessage}</div>` : nothing}

      <div part="queue" class="queue" @focusin=${this.handleFocusIn}>
        ${items.length
          ? html`
              ${this.renderTotal()}
              ${repeat(
                items,
                item => item.id,
                item => this.renderItem(item),
              )}
            `
          : html`<slot name="empty"><p class="empty">${this.localize.term('uploadEmpty')}</p></slot>`}
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wa-pcs-file-upload': WaPcsFileUpload;
  }
}
