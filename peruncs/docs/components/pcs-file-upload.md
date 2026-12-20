---
title: File upload
description: Upload queue built on wa-pcs-file-input with progress, retry, cancel, concurrency, typed failures, idle timeout and host-supplied prepare and transport adapters.
---

# File upload (`wa-pcs-file-upload`)

`wa-pcs-file-upload` is a non-form element that composes one unnamed `wa-pcs-file-input` in its shadow root and adds a
queue. It validates and queues picked or dropped files, prepares them through an optional host adapter, transfers them
with XHR or a custom transport, and emits per-item events. It never starts work on import or render.

## Usage

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@peruncs/webawesome@3.16.0-pcs.1/dist-cdn/styles/themes/default.css" />
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@peruncs/webawesome@3.16.0-pcs.1/dist-cdn/styles/webawesome.css" />
<script type="module" src="https://cdn.jsdelivr.net/npm/@peruncs/webawesome@3.16.0-pcs.1/dist-cdn/webawesome.loader.js"></script>

<wa-pcs-file-upload
  action="/upload"
  method="POST"
  field-name="file"
  label="Upload files"
  multiple
  accept="image/*,.pdf"
  max-files="6"
  concurrency="2"
  idle-timeout="30000"
></wa-pcs-file-upload>
```

## Attributes and properties

| Attribute | Property | Type | Default | Notes |
| --- | --- | --- | --- | --- |
| `action` | `action` | `string` | `''` | Upload URL for the built-in XHR transport. |
| `method` | `method` | `'POST' \| 'PUT'` | `'POST'` | `POST` sends multipart with extra fields before the file; `PUT` sends raw bytes of one part. |
| `field-name` | `fieldName` | `string` | `'file'` | Multipart field name for `POST`. |
| `auto` | `auto` | `boolean` | `false` | Starts accepted items as soon as they are queued. Without it, start explicitly. |
| `concurrency` | `concurrency` | `number` | `2` | Maximum active items; positive integer. Preparing and transferring items count together. |
| `idle-timeout` | `idleTimeout` | `number` (ms) | `0` | Inactivity timeout for the built-in XHR upload body phase. Zero, negative or non-finite values disable it. |
| `label` | `label` | `string` | `''` | Forwarded to the inner picker (`label` slot). |
| `hint` | `hint` | `string` | `''` | Forwarded to the inner picker (`hint` slot). |
| `labels` | `labels` | `PcsLabels \| JSON string` | `{}` | Label overrides for the uploader and forwarded picker. |
| `disabled` | `disabled` | `boolean` | `false` | Disables picking and queue actions. |
| `multiple` | `multiple` | `boolean` | `false` | Allows multiple files in one selection. |
| `accept` | `accept` | `string` | `''` | Forwarded type filter. |
| `max-files` | `maxFiles` | `number` | unbounded | Enforced across the queue, not per pick. `0` means unlimited. |
| `max-file-size` | `maxFileSize` | `number` (bytes) | unbounded | Forwarded size limit. |
| — | `fields` | `Record<string, string>` | `{}` | Extra multipart fields for `POST`. |
| — | `headers` | `Record<string, string>` | `{}` | Request headers for the XHR transport. Header names, casing and values are sent as supplied. |
| — | `prepare` | `PcsUploadPrepare` | unchanged file | Optional preparation adapter. |
| — | `transport` | `PcsUploadTransport` | built-in XHR | Optional transfer adapter; takes priority over XHR. |
| — | `items` | `readonly PcsUploadItem[]` (read-only) | `[]` | Immutable snapshots of queue items. |

The form-only attributes `name`, `required` and `with-clear` are never forwarded to the inner picker. The inner
picker also receives internal, property-only capacity hints (`capacity` and `getCapacity`); they are not public
attributes and cannot be set through HTML.

### Methods

| Method | Description |
| --- | --- |
| `add(files)` | Validates and queues files. Returns the stable IDs of accepted items. Emits one `wa-pcs-file-reject` for rejected files. With `auto`, accepted items start immediately. |
| `start(id?)` | Starts one queued item, or every queued item when `id` is omitted. |
| `cancel(id?)` | Marks eligible items canceled, then aborts active work and stops queued work. |
| `retry(id?)` | Retries one failed or canceled item, or every eligible item. The attempt number increments and progress resets. |
| `removeItem(id)` | Removes one queue item and aborts its active work. Unknown IDs are a no-op. Keeps the element connected and sends no request. |
| `clearQueue()` | Removes every queue item, aborts active work, clears queue feedback and the selection summary. Keeps the element connected. |

`remove()` is the inherited native DOM method and detaches the element. Disconnecting aborts in-flight work; late
transport results are ignored. Removing an item from the queue never implies a remote delete.

### Compatibility and migration

This fork's uploader has not been published yet. The queue removal method that shadowed native `remove(id?)` was
renamed to `removeItem(id)` and the clear-all method is `clearQueue()`. Update earlier fork snapshots from
`upload.remove(id)` to `upload.removeItem(id)` and from `upload.remove()` (queue clear intent) to
`upload.clearQueue()`; use native `upload.remove()` only to detach the element. No deprecated overload or shim is
provided because a zero-argument call cannot distinguish queue clearing from DOM detachment.

The supported release for this documentation is `@peruncs/webawesome@3.16.0-pcs.1` (based on Web Awesome Core
`v3.16.0`). All examples pin that version.

### Types

```ts
type PcsUploadItem = {
  readonly id: string;
  readonly file: File;
  readonly attempt: number;
  readonly status: 'queued' | 'preparing' | 'transferring' | 'completed' | 'failed' | 'canceled';
  readonly loaded: number;
  readonly total?: number;
  readonly result?: PcsUploadResult;
  readonly error?: Error;
};

type PcsUploadResult = { status: number; body?: unknown };

type PcsUploadPrepare = (
  file: File,
  ctx: { id: string; attempt: number; signal: AbortSignal },
) => Promise<readonly { name: string; blob: Blob; filename: string }[]>;

type PcsUploadTransport = (
  file: File,
  parts: readonly { name: string; blob: Blob; filename: string }[],
  ctx: { id: string; attempt: number; signal: AbortSignal; progress(loaded: number, total?: number): void },
) => Promise<PcsUploadResult>;
```

`PcsUploadError`, `PcsUploadErrorCode`, `PcsUploadResult`, `PcsUploadItem`, `PcsUploadPrepare` and
`PcsUploadTransport` are exported from `@peruncs/webawesome/dist/utilities/pcs-upload.js`.

## Stages and ownership

- **Select:** `add()` and the picker share `validatePcsFiles`. Files are checked for type, size and remaining queue
  capacity in input order. A mixed selection produces one `wa-pcs-file-reject` event with every rejected file and
  its reason once. An all-invalid selection leaves existing items unchanged. Duplicate names are valid.
- **Prepare:** One start event is dispatched per attempt. `prepare(file, ctx)` runs with the current attempt and
  signal. An empty or malformed result fails with `preparation`; an exception thrown by the hook is preserved.
  Ordinary files need no preparation step. A callback that waits for work in a later concurrency slot can deadlock;
  keep preparation independent per file.
- **Transfer:** Prepared parts, the signal and `progress(loaded, total?)` are passed to the chosen transport. For a
  prepared result, all parts must have a non-empty `name`, a string `filename` and a `Blob` `blob`. A custom
  transport takes priority and owns any internal parallelism; forward `ctx.signal` to every child operation.
- **Finish:** A live attempt emits exactly one `completed`, `failed` or `canceled` outcome and releases its slot.
  Failed or canceled items free the slot immediately so other queued items continue.

A failed item frees its slot without retrying successful siblings. A user retry starts a fresh attempt from the
beginning with a new signal; ambiguous writes are never repeated automatically. `concurrency` is the maximum number
of items preparing or transferring at the same time.

The inner picker validates against live queue capacity at selection time, including an explicit capacity of zero
when the queue is full. The uploader retains a localized summary of the last rejected selection until the next
selection or `clearQueue()`.

## Built-in HTTP transport

When `transport` is not set, the uploader snapshots `action`, `method`, `fieldName`, `fields`, `headers` and
`idleTimeout` before each request. It never reads mutable element properties during an in-flight request. The
built-in transport requires exactly one prepared part; use a custom transport for multiple outputs.

- **POST:** sends `multipart/form-data`; fields are appended before the file part; `fieldName` defaults to `file`.
  The browser supplies the multipart boundary. No authorization or provider headers are injected.
- **PUT:** sends the prepared blob as the raw body. Supplied header names, casing and values are preserved; if no
  Content-Type header was supplied, the blob type or `application/octet-stream` is used.
- **Success:** only an integer status from 200 through 299 succeeds. JSON response bodies are parsed when the
  response Content-Type contains `json`; plain text is returned as text; an empty response such as 204 leaves `body`
  undefined. Body parsing is independent of status.
- **Failure:** an integer status from 100 through 599 that is not 2xx fails with `PcsUploadError` code `http` and
  exposes `status`. A valid `Retry-After` header becomes `retryAfterMs` (seconds or an HTTP date). The response body
  is not rendered. 403 and 429 are reported once; retry is explicit.
- **Network and timeout:** socket loss fails with `network`. `idle-timeout` arms at send, resets only when loaded
  bytes increase, and stops at upload body completion; waiting for the server's final response is a separate phase.
  Repeated identical progress values do not reset the timer. Custom transports own their timers; `idleTimeout` does
  not apply to them. The timeout cause is recorded before aborting so the failure cannot become a user cancellation.
- **Abort:** an already-aborted signal rejects before sending. Listeners and timers are detached on every terminal
  path. User cancellation rejects with `AbortError` and suppresses the error event.

### Errors

| `PcsUploadError.code` | Meaning | `status` / `retryAfterMs` |
| --- | --- | --- |
| `configuration` | Missing action or invalid built-in part count | — |
| `preparation` | Preparation returned no parts or an invalid part | — |
| `invalid-result` | A custom result is missing or has a malformed status | — |
| `http` | HTTP refusal or non-2xx integer status | `status`, and `retryAfterMs` when valid |
| `network` | Network failure or invalid HTTP status from XHR | — |
| `timeout` | Built-in upload body stalled past `idle-timeout` | — |

```ts
class PcsUploadError extends Error {
  readonly code: PcsUploadErrorCode;
  readonly status?: number;
  readonly retryAfterMs?: number;
}
```

Consumers can narrow errors with `instanceof PcsUploadError` or inspect `code` without parsing translated text.
The component maps library error codes to localized messages. Errors thrown by custom `prepare` or `transport`
hooks are preserved and rendered with their own message; do not include signed URLs or raw server bodies in them.
A custom transport result must be an object with an integer status: only 200–299 completes; statuses such as 0,
fractions, `NaN` or a missing result fail with `invalid-result`; integer 100–599 non-2xx statuses fail with `http`.
A late result after abort or retry is ignored.

## Progress and announcements

The aggregate progress bar is weighted by bytes across active and completed items; failed and canceled items are not
in the denominator. It is indeterminate while any active item is preparing or has an unknown total. Unknown progress
is distinct from zero: item and aggregate progress bars omit `aria-valuenow` while preparing or indeterminate.

The sum of prepared blob sizes is an estimate for each item until transport progress is available. Calling
`ctx.progress(loaded)` without a reliable total clears that estimate and makes the item indeterminate; pass a finite
`total` to show a determinate percentage. Invalid values are clamped. Known zero-byte completion is 100%. A retry
resets progress to zero. Live-region announcements occur on state transitions only, not on every progress event.

## Events

All events bubble and are composed. Each carries `{ id, attempt, file }`, plus the fields shown:

| Event | Extra detail | When |
| --- | --- | --- |
| `wa-pcs-upload-start` | — | One item attempt starts preparing. |
| `wa-pcs-upload-progress` | `loaded: number; total?: number` | Item prepares or transfers. |
| `wa-pcs-upload-complete` | `result: PcsUploadResult` | Attempt finishes with a 2xx result. |
| `wa-pcs-upload-error` | `error: Error` | Attempt fails. Library failures are `PcsUploadError` instances. |
| `wa-pcs-upload-cancel` | — | Attempt is canceled. |
| `wa-pcs-upload-retry` | — | Item is retried (the event carries the new attempt number). |
| `wa-pcs-file-reject` | `{ rejected: { file, reason }[] }` | Files fail type, size or queue capacity validation. |

## Slots

| Slot | Description |
| --- | --- |
| `label` | Forwarded label for the inner file input. |
| `hint` | Forwarded hint for the inner file input. |
| `dropzone` | Forwarded custom drop target content. |
| `empty` | Content shown when the queue is empty. |

## CSS parts

`picker`, `selection-error`, `queue`, `item`, `progress`, `error`, `actions`.

## Localization

Uses Core keys `dropFileHere`, `dropFilesHere` and PerunCS keys `uploadStart`, `uploadProgress`, `uploadQueued`,
`uploadPreparing`, `uploadCompleted`, `uploadError`, `uploadCanceled`, `uploadFailed`, `uploadRetry`, `uploadRemove`,
`uploadEmpty`, `filesRejected`, `uploadCancelAction`, `uploadStartAction`, `uploadHttpError`,
`uploadConfigurationError`, `uploadPreparationError`, `uploadInvalidResultError`, `uploadNetworkError`,
`uploadTimeoutError`. Action labels use action terms; status announcements keep their state terms.

## Native form submission with the picker

Use `wa-pcs-file-input` alone for an ordinary multipart form with no queue, network calls or image code. See the
[file input guide](../pcs-file-input/#native-form-submission) for the complete example.

## Built-in HTTP transport example

Run the local mock server, then point `action` at its printed `127.0.0.1` URL:

```sh
node peruncs/fixtures/upload-server.mjs
```

```html
<wa-pcs-file-upload id="http-upload" label="HTTP upload" action="http://127.0.0.1:PORT/upload" multiple></wa-pcs-file-upload>
<script type="module">
  const upload = document.getElementById('http-upload');
  upload.fields = { folder: 'attachments' };
  upload.headers = { 'X-Request-Source': 'demo' };
  upload.idleTimeout = 30000;
  upload.addEventListener('wa-pcs-upload-error', event => {
    const error = event.detail.error;
    if (error?.code === 'http' && error.retryAfterMs) {
      console.warn(`Server asked to wait ${error.retryAfterMs}ms`);
    }
  });
</script>
```

The fixture supports `POST /upload`, `PUT /put`, `/status/403`, `/status/429`, `/status/500`,
`?delay=<ms>` delayed responses and `/drop` dropped connections.

## Simulated custom transport on this site

The Pages demo overrides the transport with a browser-local synthetic transport so no visitor file leaves the page:

```html
<wa-pcs-file-upload id="demo-upload" label="Demo upload" multiple empty="Drop files to upload"></wa-pcs-file-upload>
<script type="module">
  const upload = document.getElementById('demo-upload');
  upload.transport = async (file, parts, ctx) => {
    const total = Math.max(file.size, 1);
    for (let step = 1; step <= 4; step++) {
      await new Promise(resolve => setTimeout(resolve, 120));
      if (ctx.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      ctx.progress(Math.round((total * step) / 4), total);
    }
    return { status: 200, body: { ok: true, name: file.name, bytes: total } };
  };
  upload.addEventListener('wa-pcs-upload-complete', event => console.log('Done', event.detail.result));
</script>
```

A custom transport can start several child requests; it must forward `ctx.signal` to each one. The uploader treats the
whole transport promise as one item outcome and emits one terminal event. A custom transport may return multiple
prepared parts; handle them inside the transport.

## Optional preview with the picker and cropper

Keep previews opt-in by composing the picker and cropper. This example keeps image data browser-local; the cropper
owns and revokes its object URL. Importing `wa-pcs-file-upload` never loads `wa-pcs-image-cropper`, the image worker
or encoder modules.

```html
<wa-pcs-file-input id="preview-picker" label="Choose an image" accept="image/*"></wa-pcs-file-input>
<wa-pcs-image-cropper id="preview-cropper" hidden></wa-pcs-image-cropper>
<script type="module">
  const picker = document.getElementById('preview-picker');
  const cropper = document.getElementById('preview-cropper');
  picker.addEventListener('change', async () => {
    const file = picker.files[0];
    if (!file) {
      cropper.file = undefined;
      cropper.hidden = true;
      return;
    }
    await customElements.whenDefined('wa-pcs-image-cropper');
    cropper.file = file;
    cropper.hidden = false;
  });
</script>
```

## Accessibility

- The inner picker keeps its labels, hint, validation and keyboard behavior.
- Each queue item is a keyed group named by its filename; failure notes use attempt-specific `aria-describedby` and
  are cleared on retry or removal.
- Item and aggregate progress bars expose `role="progressbar"` with values only when determinate.
- Action buttons have localized action labels and accessible names. When a focused action disappears after an
  interaction, focus moves after update to the next enabled action in that row, then the next row, previous row or
  the picker. Focus is not moved when the user is elsewhere.
- Status changes are announced in a polite live region. Selection rejection summaries are separate from failed
  transfer notes.
- Layout uses logical properties, Core tokens, forced-colors support and 44px coarse-pointer targets.
