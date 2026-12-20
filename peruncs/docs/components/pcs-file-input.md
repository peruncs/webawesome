---
title: File input
description: Form-associated file chooser and keyboard-accessible drop target with matching accept, size and count validation and native file submission.
---

# File input (`wa-pcs-file-input`)

`wa-pcs-file-input` is a form-associated file chooser and drop target built on `WebAwesomeFormAssociatedElement`.
The native picker and drag-and-drop use the same validation rules. The element shows a summary only; it does not
upload files. Use `wa-pcs-file-upload` for a transfer queue.

## Usage

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@peruncs/webawesome@3.16.0-pcs.1/dist-cdn/styles/themes/default.css" />
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@peruncs/webawesome@3.16.0-pcs.1/dist-cdn/styles/webawesome.css" />
<script type="module" src="https://cdn.jsdelivr.net/npm/@peruncs/webawesome@3.16.0-pcs.1/dist-cdn/webawesome.loader.js"></script>

<form action="/upload" method="post" enctype="multipart/form-data">
  <wa-pcs-file-input name="docs" label="Documents" multiple accept=".pdf,.txt,image/*" max-files="5" max-file-size="5242880" with-clear></wa-pcs-file-input>
  <button type="submit">Upload</button>
</form>
```

## Attributes and properties

| Attribute | Property | Type | Default | Notes |
| --- | --- | --- | --- | --- |
| `name` | `name` | `string \| null` | `null` | Form field name. Multiple files submit as repeated entries. |
| `label` | `label` | `string` | `''` | Or use the `label` slot. |
| `hint` | `hint` | `string` | `''` | Or use the `hint` slot. |
| `labels` | `labels` | `PcsLabels \| JSON string` | `{}` | Per-element label overrides. |
| `disabled` | `disabled` | `boolean` | `false` | Blocks picking, dropping and clearing. |
| `required` | `required` | `boolean` | `false` | Required validation. |
| `multiple` | `multiple` | `boolean` | `false` | Allows more than one file. Without it the capacity is one file. |
| `accept` | `accept` | `string` | `''` | Comma-separated extensions (`.png`), MIME types (`application/pdf`), or wildcards (`image/*`). |
| `max-files` | `maxFiles` | `number` | unbounded (1 without `multiple`) | Maximum accepted files per selection. |
| `max-file-size` | `maxFileSize` | `number` (bytes) | unbounded | Files larger than this are rejected. |
| `with-clear` | `withClear` | `boolean` | `false` | Shows the clear button when files are selected. |
| — | `files` | `readonly File[]` (read-only) | `[]` | Current accepted selection. |

### Methods

`pick()` opens the native file picker, `clear()` clears the selection programmatically, `focus(options?)` and
`blur()` manage focus, plus the standard form methods.

## Validation

Validation is identical for the picker and for drops:

- **Type:** a file passes when `accept` is empty or its extension or MIME type matches one entry (wildcards such as
  `image/*` are supported).
- **Size:** a file larger than `max-file-size` is rejected.
- **Count:** files beyond the remaining capacity are rejected.

Valid files are accepted in input order up to capacity. One `wa-pcs-file-reject` event is emitted per picker or drop
batch, with `detail.rejected` entries `{ file, reason }` where `reason` is `'type'`, `'size'` or `'count'`. Rejected
files are announced in a polite live region and shown in the `error` part. The selection is replaced only when at
least one file is accepted; canceling the picker or dropping only invalid files keeps the previous selection.
Duplicate names and reselecting the same file are allowed.

When composed inside `wa-pcs-file-upload`, the inner picker receives internal, property-only `capacity` and
`getCapacity` hints. The uploader uses them to pass live remaining queue capacity (including explicit zero when full)
at selection time. They are not HTML attributes and are not part of the public picker API; `max-files="0"` still
means unlimited and must not be used to signal a full queue. The uploader shares the same `validatePcsFiles` rules
with `add()` and keeps one rejection summary for the last selection.

## Events

| Event | Detail | When |
| --- | --- | --- |
| `input` | none | The user changes the selection. |
| `change` | none | Follows `input` for the same user change. |
| `wa-clear` | none | Clear button activated. Detail-free. |
| `wa-pcs-file-reject` | `{ rejected: { file: File, reason: string }[] }` | One batch fails type, size or count validation. |
| `wa-invalid` | none | Validity check failed. |
| `focus`, `blur` | none | Focus changes. |

User edits emit `input` then `change`. User clear emits `wa-clear` then `input` and `change`. Form reset and
programmatic `clear()` empty the selection silently.

## Native form submission

The element submits real `File` objects with native forms. In single mode it submits one named `File` entry; in
multiple mode it submits repeated `File` entries under `name` (`new FormData(form).getAll('docs')`). An empty
selection submits nothing. The picker alone needs no queue, network calls or image code; the browser sends the
multipart form directly.

```html
<form action="/upload" method="post" enctype="multipart/form-data">
  <wa-pcs-file-input name="docs" label="Documents" multiple accept=".pdf,.txt,image/*"></wa-pcs-file-input>
  <button type="submit">Upload</button>
</form>
```

Point `action` at your endpoint. For local development, run `node peruncs/fixtures/upload-server.mjs` and use its
`http://127.0.0.1:PORT/upload` URL. On the documentation Pages demo, form submission is intercepted locally so no
visitor file is sent to a public endpoint.

## Slots

| Slot | Description |
| --- | --- |
| `label` | Label content instead of the `label` attribute. |
| `hint` | Hint content instead of the `hint` attribute. |
| `dropzone` | Custom content inside the drop target instead of the default drop text. |

## CSS parts

`form-control`, `form-control-label`, `form-control-input`, `dropzone`, `button`, `summary`, `clear-button`, `hint`,
`error`.

## Keyboard and pointer behavior

- The drop target contains a button that opens the native picker and works with `Enter` and `Space`.
- When no label is present, the dropzone receives `aria-label` from `chooseFiles`.
- Dropping files highlights the dropzone (`dragging` class); `disabled` ignores all drops.
- Focus rings, 44px coarse-pointer targets and forced-colors styles use Core tokens.

## Localization

Uses Core keys `dropFileHere`, `dropFilesHere`, `clearEntry` and PerunCS keys `chooseFiles`, `noFilesSelected`,
`fileTooLarge`, `fileTypeNotAllowed`, `tooManyFiles`, `filesRejected`.

```html
<wa-pcs-file-input name="docs" label="Документи" lang="bg-BG" multiple></wa-pcs-file-input>
```

## Late insertion and examples

```html
<form id="upload-form" enctype="multipart/form-data">
  <wa-pcs-file-input id="picker" name="photos" label="Photos" multiple accept="image/*" max-files="4"></wa-pcs-file-input>
</form>
<script type="module">
  const picker = document.getElementById('picker');
  picker.addEventListener('wa-pcs-file-reject', event => {
    console.warn('Rejected:', event.detail.rejected.map(item => `${item.file.name}: ${item.reason}`));
  });
  picker.addEventListener('change', () => {
    console.log(picker.files.map(file => file.name));
  });
</script>
```

## Accessibility

- The dropzone is labeled (`aria-label` when no label exists), described by the hint and error parts, and exposes
  `aria-disabled` and `aria-invalid`.
- The summary lists file names; the error part uses `role="alert"` when it shows a message.
- The clear button has an accessible name from `clearEntry`.
