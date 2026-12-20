---
title: File upload
description: Upload queue with progress, retry and cancel, a built-in HTTP transport, and hooks for image preparation and custom transports.
---

# File upload (`wa-pcs-file-upload`)

A [file input](../pcs-file-input/) with a queue. Each file shows its progress and can be canceled, tried again or removed.
The element is not a form control: it sends the files itself.

<!-- demo: file-upload -->

## Sending files

Set `action` to send each file with its own request.

- `method="POST"` sends a multipart form: first the `fields`, then the file under `field-name`.
- `method="PUT"` sends the bytes of the file, for example to a presigned URL.
- `headers` adds request headers.

```html
<wa-pcs-file-upload id="documents" label="Documents" action="/upload" multiple></wa-pcs-file-upload>
<script type="module">
  const upload = document.getElementById('documents');
  upload.fields = { folder: 'attachments' };
  upload.addEventListener('wa-pcs-upload-complete', event => {
    console.log(event.detail.file.name, event.detail.result.body);
  });
</script>
```

A response with a 2xx status is a success, and a JSON body is parsed into `result.body`. `idle-timeout` stops a request
that sent nothing for that many milliseconds.

## The queue

- Files wait until the user starts them, or start at once with `auto`. `start()`, `cancel()` and `retry()` act on one item
  when they get its ID, and on all items without one.
- At most `concurrency` items run at the same time.
- `max-files` limits the whole queue, not one selection.
- `items` is a list of snapshots with `id`, `file`, `attempt`, `status`, `loaded`, `total`, `result` and `error`.
- `removeItem(id)` and `clearQueue()` remove items. They send nothing to the server.
- `wa-pcs-upload-queue-change` is emitted once each time when items were added or removed, with the items in
  `detail.added` and `detail.removed`. Use it to keep your own view of the files.
- The bar at the top shows the progress of the whole queue by size, with the waiting files. Failed and canceled files do
  not count. It shows 100% only after the server accepted every file.
- An item is never tried again without the user or your code, because the server may have stored the file already.
- Moving the element in the page keeps the uploads running. Removing it cancels them.

## Errors

`wa-pcs-upload-error` has the error in `detail.error`. Errors of the element are a `PcsUploadError` from
`@peruncs/webawesome/dist/utilities/pcs-upload.js`:

| `code`           | Meaning                                                                                           |
| ---------------- | ------------------------------------------------------------------------------------------------- |
| `http`           | The server refused the file. See `status`, and `retryAfterMs` when the server sent `Retry-After`. |
| `network`        | The connection failed.                                                                            |
| `timeout`        | The request was idle for longer than `idle-timeout`.                                              |
| `configuration`  | There is no `action`, or the built-in transport got more than one part.                           |
| `preparation`    | `prepare` returned no usable parts.                                                               |
| `invalid-result` | A custom transport returned no valid status.                                                      |

Errors from your own `prepare` and `transport` are shown with their own message, so keep secrets out of it.

## Preparing images

`createImagePrepare()` crops, resizes and encodes images in a worker before the upload:

```ts
import type WaPcsFileUpload from '@peruncs/webawesome/dist/components/pcs-file-upload/pcs-file-upload.js';
import { createImagePrepare } from '@peruncs/webawesome/dist/utilities/pcs-image-prepare.js';

const upload = document.querySelector<WaPcsFileUpload>('wa-pcs-file-upload')!;
upload.prepare = createImagePrepare({ maxWidth: 1920, mimeType: 'image/webp', quality: 0.8 });
```

- **Crops:** `crop` applies to every file, `crops` maps item IDs to crops, and `getCrop` finds a crop for a file. The
  [image cropper](../pcs-image-cropper/) gives crops in this format.
- **Variants:** `variants` makes several images from one file. The built-in transport sends one part, so set a custom
  transport for several.
- **Worker:** the CDN build finds its worker by itself. With a bundler, or a strict Content Security Policy, serve
  `pcs-image-worker.js` from your own site and set `workerUrl`, or return a worker from `createWorker`.
- **Without a worker** the page does the work itself, within `mainThreadLimits`. Larger images fail with a
  `PcsImagePrepareError` and are not uploaded.
- **AVIF** needs an encoder in `avif.encoder`. Without one the image becomes WebP.

`prepare` can also be your own function. It gets the file and a context with the item ID, the attempt and an
`AbortSignal`, and returns `{ name, blob, filename }` parts.

## Custom transport

A `transport` replaces the built-in request. The example at the top has one. It gets the file, the prepared parts and a
context, and returns `{ status, body }`.

- Pass `signal` to every request that you start, so cancel works.
- Call `progress(loaded, total)` to move the progress bar. Without a total the bar shows activity only.

## Previews

Core's [`<wa-lightbox>`](https://webawesome.com/docs/components/lightbox) shows chosen images in full size. A preview
goes away with its item:

<!-- demo: file-upload-preview -->

## Accessibility

Each item is a group with the file name. Start, success and failure are announced, but not each step of the progress. When
a button disappears after its action, the focus moves to the next button of the queue.
