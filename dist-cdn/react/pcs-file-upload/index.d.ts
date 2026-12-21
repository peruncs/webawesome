import Component from '../../components/pcs-file-upload/pcs-file-upload.js';
import { type EventName } from '@lit/react';
import type { WaPcsFileRejectEvent, WaPcsUploadCancelEvent, WaPcsUploadCompleteEvent, WaPcsUploadErrorEvent, WaPcsUploadProgressEvent, WaPcsUploadQueueChangeEvent, WaPcsUploadRetryEvent, WaPcsUploadStartEvent } from '../../events/events.js';
export type { WaPcsFileRejectEvent, WaPcsUploadCancelEvent, WaPcsUploadCompleteEvent, WaPcsUploadErrorEvent, WaPcsUploadProgressEvent, WaPcsUploadQueueChangeEvent, WaPcsUploadRetryEvent, WaPcsUploadStartEvent, } from '../../events/events.js';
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
declare const reactWrapper: import("@lit/react").ReactWebComponent<Component, {
    onWaPcsFileReject: EventName<WaPcsFileRejectEvent>;
    onWaPcsUploadQueueChange: EventName<WaPcsUploadQueueChangeEvent>;
    onWaPcsUploadStart: EventName<WaPcsUploadStartEvent>;
    onWaPcsUploadProgress: EventName<WaPcsUploadProgressEvent>;
    onWaPcsUploadComplete: EventName<WaPcsUploadCompleteEvent>;
    onWaPcsUploadError: EventName<WaPcsUploadErrorEvent>;
    onWaPcsUploadCancel: EventName<WaPcsUploadCancelEvent>;
    onWaPcsUploadRetry: EventName<WaPcsUploadRetryEvent>;
}>;
export default reactWrapper;
