import { type PropertyValues } from 'lit';
import WebAwesomeElement from '../../internal/webawesome-element.js';
import { type PcsUploadItem, type PcsUploadPrepare, type PcsUploadTransport } from '../../utilities/pcs-upload.js';
import '../button/button.js';
import '../pcs-file-input/pcs-file-input.js';
import '../progress-bar/progress-bar.js';
declare const WaPcsFileUpload_base: (new (...args: any[]) => import("../../internal/pcs/localized.js").PcsLocalizedMembers) & typeof WebAwesomeElement & {
    defaultLabels: import("../../utilities/pcs-localize.js").PcsLabels;
};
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
export default class WaPcsFileUpload extends WaPcsFileUpload_base {
    static css: import("lit").CSSResult[];
    private readonly hasSlotController;
    private picker;
    /** The upload URL for the built-in XHR transport. */
    action: string;
    /** The HTTP method for the built-in XHR transport: `POST` (multipart) or `PUT` (raw bytes). */
    method: 'POST' | 'PUT';
    /** The multipart field name used for `POST` transfers. */
    fieldName: string;
    /** Starts accepted files automatically as soon as they are queued. */
    auto: boolean;
    /** Maximum number of items that prepare or transfer at the same time. Invalid values fall back to `2`. */
    concurrency: number;
    /** Inactivity timeout in milliseconds for the built-in XHR upload body phase. Zero or invalid values disable it. */
    idleTimeout: number;
    /** Forwarded label for the inner file input. */
    label: string;
    /** Forwarded hint for the inner file input. */
    hint: string;
    /** The size of the file input and the item actions. */
    size: 'xs' | 's' | 'm' | 'l' | 'xl';
    /** Forwarded accept list for the inner file input. */
    accept: string;
    /** Forwarded multiple flag for the inner file input. */
    multiple: boolean;
    /** Maximum number of files in the queue. Omitted or non-positive means unbounded. */
    maxFiles?: number;
    /** Maximum size of one file in bytes. Omitted or non-positive means unbounded. */
    maxFileSize?: number;
    /** Disables picking, dropping and item actions. */
    disabled: boolean;
    /**
     * Only required for SSR. Set to `true` if you're slotting in a `label` element so the server-rendered markup includes
     * the label before the component hydrates on the client.
     */
    withLabel: boolean;
    /**
     * Only required for SSR. Set to `true` if you're slotting in a `hint` element so the server-rendered markup includes
     * the hint before the component hydrates on the client.
     */
    withHint: boolean;
    /**
     * Only required for SSR. Set to `true` if you're slotting in a `dropzone` element so the server-rendered markup
     * includes it before the component hydrates on the client.
     */
    withDropzone: boolean;
    /** Extra multipart form fields appended before the file part on `POST` transfers. */
    fields: Record<string, string>;
    /** Extra request headers applied to built-in XHR transfers. */
    headers: Record<string, string>;
    /** Optional preparation step run before each attempt. Defaults to the unchanged file. */
    prepare?: PcsUploadPrepare;
    /** Optional transfer implementation. When omitted, XHR posts to `action`. */
    transport?: PcsUploadTransport;
    /** The rejected files of the last selection. */
    private rejected;
    private focusedAction?;
    private progressFrame;
    private readonly queue;
    /** Immutable snapshots of the queued items, in input order. */
    get items(): readonly PcsUploadItem[];
    connectedCallback(): void;
    disconnectedCallback(): void;
    protected updated(changedProperties: PropertyValues<this>): void;
    /**
     * Validates and queues files, returning the IDs of accepted items. Rejected files emit one
     * `wa-pcs-file-reject` event. With `auto`, accepted items start immediately.
     */
    add(files: FileList | readonly File[]): string[];
    /** Starts one queued item, or every queued item when `id` is omitted. */
    start(id?: string): void;
    /** Cancels one queued or active item, or every eligible item when `id` is omitted. */
    cancel(id?: string): void;
    /** Starts a new attempt for one failed or canceled item, or for every one when `id` is omitted. */
    retry(id?: string): void;
    /** Removes one queue item by ID, aborting active work. Unknown IDs are a no-op. */
    removeItem(id: string): void;
    /** Removes every queue item, aborting active work and clearing selection feedback. */
    clearQueue(): void;
    /** A transport can report progress far more often than the screen can show it. */
    private renderInNextFrame;
    private handleQueueEvent;
    private rejectionMessage;
    private handleFocusIn;
    /** Moves focus to the closest remaining action, or to the file input, when the focused action disappeared. */
    private keepActionFocus;
    private errorText;
    private renderAction;
    private renderItem;
    private renderTotal;
    render(): import("lit-html").TemplateResult<1>;
}
declare global {
    interface HTMLElementTagNameMap {
        'wa-pcs-file-upload': WaPcsFileUpload;
    }
}
export {};
