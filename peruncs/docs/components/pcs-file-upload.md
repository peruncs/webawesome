---
title: File upload
description: Upload queue built on wa-pcs-file-input with progress, retry, cancel, concurrency and host-supplied prepare and transport adapters.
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
></wa-pcs-file-upload>
```

## Attributes and properties

| Attribute | Property | Type | Default | Notes |
| --- | --- | --- | --- | --- |
| `action` | `action` | `string` | `''` | Upload URL for the built-in XHR transport. |
| `method` | `method` | `'POST' \| 'PUT'` | `'POST'` | `POST` sends multipart; `PUT` sends raw bytes of one part. |
| `field-name` | `fieldName` | `string` | `'file'` | Multipart field name for `POST`. |
| `auto` | `auto` | `boolean` | `false` | Starts accepted items as soon as they are queued. Without it, start explicitly. |
| `concurrency` | `concurrency` | `number` | `2` | Maximum active items; positive integer. |
| `label` | `label` | `string` | `''` | Forwarded to the inner picker (`label` slot). |
| `hint` | `hint` | `string` | `''` | Forwarded to the inner picker (`hint` slot). |
| `labels` | `labels` | `PcsLabels \| JSON string` | `{}` | Label overrides for the uploader and forwarded picker. |
| `disabled` | `disabled` | `boolean` | `false` | Disables picking and queue actions. |
| `multiple` | `multiple` | `boolean` | `false` | Allows multiple files in one selection. |
| `accept` | `accept` | `string` | `''` | Forwarded type filter. |
| `max-files` | `maxFiles` | `number` | unbounded | Enforced across the queue, not per pick. |
| `max-file-size` | `maxFileSize` | `number` (bytes) | unbounded | Forwarded size limit. |
| — | `fields` | `Record<string, string>` | `{}` | Extra multipart fields for `POST`. |
| — | `headers` | `Record<string, string>` | `{}` | Request headers for the XHR transport. |
| — | `prepare` | `PcsUploadPrepare` | unchanged file | Optional preparation adapter. |
| — | `transport` | `PcsUploadTransport` | built-in XHR | Optional transfer adapter; takes priority over XHR. |
| — | `items` | `readonly PcsUploadItem[]` (read-only) | `[]` | Immutable snapshots of queue items. |

The form-only attributes `name`, `required` and `with-clear` are never forwarded to the inner picker.

### Methods

| Method | Description |
| --- | --- |
| `add(files)` | Validates and queues files. Returns the stable IDs of accepted items. Emits `wa-pcs-file-reject` for rejected files. With `auto`, accepted items start immediately. |
| `start(id?)` | Starts one queued item, or every queued item when `id` is omitted. |
| `cancel(id?)` | Cancels one queued or active item, or every eligible item, aborting active work. |
| `retry(id?)` | Retries one failed or canceled item with a new attempt number and starts it. |
| `remove(id?)` | Removes one item, or every item, aborting active work and clearing notes. |

### Public types (`pcs-upload.js`)

```ts
export type PcsUploadStatus = 'queued' | 'preparing' | 'transferring' | 'completed' | 'failed' | 'canceled';
export type PcsUploadContext = { id: string; attempt: number; signal: AbortSignal };
export type PcsPreparedPart = { name: string; blob: Blob; filename: string };
export type PcsUploadResult = { status: number; body?: unknown };
export type PcsUploadItem = {
  readonly id: string;
  readonly file: File;
  readonly attempt: number;
  readonly status: PcsUploadStatus;
  readonly loaded: number;
  readonly total?: number;
  readonly result?: PcsUploadResult;
  readonly error?: Error;
};
export type PcsUploadPrepare = (file: File, ctx: PcsUploadContext) => Promise<readonly PcsPreparedPart[]>;
export type PcsUploadTransport = (
  file: File,
  parts: readonly PcsPreparedPart[],
  ctx: PcsUploadContext & { progress(loaded: number, total?: number): void },
) => Promise<PcsUploadResult>;
```

## Queue and transfer rules

- Accepted files are queued in input order with stable IDs; the inner picker is cleared silently. `max-files` is
  enforced across the queue, and `add(files)` validates exactly like the picker.
- The default `prepare` yields the unchanged file as one part (`name: 'original'`). An empty prepared result fails the
  item.
- A custom `transport` takes priority. Otherwise the built-in XHR transport sends one part to `action`:
  - `POST`: multipart `FormData` with `field-name` and `fields`.
  - `PUT`: raw `part.blob` bytes; `Content-Type` defaults to `part.blob.type || 'application/octet-stream'` when
    `headers` does not set it.
  - Multiple parts require a custom transport.
- 2xx responses resolve (JSON bodies are parsed when the response is JSON); non-2xx, network errors and aborts reject.
- Retry failed or canceled items explicitly; each retry gets a new attempt number and a fresh `AbortSignal`. Successful
  siblings are never retried automatically. Ambiguous writes are never repeated automatically.
- Cancel, removal and disconnect abort active work. Stale callbacks are ignored, and listeners, buffers, workers and
  object URLs are released.
- The aggregate progress is weighted by bytes across active and completed items and is indeterminate while any active
  item has an unknown total.

## Events

All events bubble and are composed. Each carries `{ id, attempt, file }`, plus the fields shown:

| Event | Extra detail | When |
| --- | --- | --- |
| `wa-pcs-upload-start` | — | One item attempt starts preparing. |
| `wa-pcs-upload-progress` | `loaded: number; total?: number` | Item prepares or transfers. |
| `wa-pcs-upload-complete` | `result: PcsUploadResult` | Attempt finishes with a 2xx result. |
| `wa-pcs-upload-error` | `error: Error` | Attempt fails. |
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

`picker`, `queue`, `item`, `progress`, `error`, `actions`.

## Localization

Uses Core keys `dropFileHere`, `dropFilesHere` and PerunCS keys `uploadStart`, `uploadProgress`, `uploadQueued`,
`uploadPreparing`, `uploadCompleted`, `uploadError`, `uploadCanceled`, `uploadFailed`, `uploadRetry`, `uploadRemove`,
`uploadEmpty`, `filesRejected`.

## Simulated transport on this site

The Pages demo uses a simulated transport so no server is needed:

```html
<wa-pcs-file-upload id="demo-upload" label="Demo upload" multiple empty="Drop files to upload"></wa-pcs-file-upload>
<script type="module">
  const upload = document.getElementById('demo-upload');
  upload.transport = async (file, parts, ctx) => {
    const total = Math.max(file.size, 1);
    for (let step = 1; step <= 4; step++) {
      await new Promise(resolve => setTimeout(resolve, 120));
      ctx.progress(Math.round((total * step) / 4), total);
    }
    return { status: 200, body: { ok: true, name: file.name, bytes: total } };
  };
  upload.addEventListener('wa-pcs-upload-complete', event => console.log('Done', event.detail.result));
</script>
```

For real transfers, run the local mock server (Node built-ins only):

```sh
node peruncs/fixtures/upload-server.mjs
```

It prints a `127.0.0.1` URL and supports:

- `POST /upload` multipart uploads (responds with `{ ok, bytes, sha256 }`)
- `PUT /put` raw byte uploads
- `/status/404`, `/status/429`, `/status/500` simulated failures
- `?delay=<ms>` delayed responses and `/drop` dropped connections

## Accessibility

- The inner picker keeps its labels, hint, validation and keyboard behavior.
- Each queue item is a labeled group named by its filename; failure notes use `aria-describedby` and are cleared on
  retry or removal.
- Item and aggregate progress bars expose `role="progressbar"` with values (or indeterminate state).
- Action buttons have localized accessible names; status changes are announced in a polite live region.
- Layout uses logical properties, Core tokens, forced-colors support and 44px coarse-pointer targets.
