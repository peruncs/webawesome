---
title: File input
description: Form field for files with a native picker, a drop target and one validation for type, size and count.
---

# File input (`wa-pcs-file-input`)

A form field for files. The user chooses them in the native picker or drops them on the field. The form sends them, so it
needs no upload code. Use [`<wa-pcs-file-upload>`](../pcs-file-upload/) for uploads with progress.

<!-- demo: file-input -->

## Forms

The field submits real `File` objects. With `multiple` there is one entry for each file, so read them with
`formData.getAll(name)`. The form needs `enctype="multipart/form-data"`. Changes by the user emit `input` and then
`change`. A form reset and `clear()` empty the field without events.

## Validation

The picker and the drop target apply the same checks:

| Attribute       | Refuses                                                                     |
| --------------- | --------------------------------------------------------------------------- |
| `accept`        | Files whose extension and type are not in the list, such as `.pdf,image/*`. |
| `max-file-size` | Files with more bytes.                                                      |
| `max-files`     | Files after that number. Without `multiple` the limit is one.               |

Refused files are named in a message and in one `wa-pcs-file-reject` event. The accepted files replace the old selection.
When all files are refused, the old selection stays.

The browser's own checks can be wrong about file types, so check the files on the server too.

```html
<wa-pcs-file-input id="photos" name="photos" label="Photos" multiple accept="image/*" max-files="4"></wa-pcs-file-input>
<script type="module">
  const photos = document.getElementById('photos');
  photos.addEventListener('wa-pcs-file-reject', event => {
    console.warn(event.detail.rejected.map(({ file, reason }) => `${file.name}: ${reason}`));
  });
  photos.addEventListener('change', () => console.log(photos.files));
</script>
```

## Own content in the drop target

Content in the `dropzone` slot replaces the default text. A click on the target opens the picker, but a click on a link or
button in your content does not.

## Accessibility

The target holds a real button, so the keyboard and screen readers can open the picker. The chosen files and the refused
ones are announced.
