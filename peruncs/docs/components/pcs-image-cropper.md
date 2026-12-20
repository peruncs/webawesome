---
title: Image cropper
description: Image preview with a crop selection that moves and resizes by pointer, touch or keyboard, and optional aspect ratios.
---

# Image cropper (`wa-pcs-image-cropper`)

Shows an image and lets the user choose a part of it. The element does not change the file. It gives you the crop as
fractions of the image, which [`createImagePrepare()`](../pcs-file-upload/#preparing-images) can apply before an upload.

<!-- demo: image-cropper -->

## The crop

`crop` is `{ x, y, width, height }` with numbers from 0 to 1. They count in the image as the user sees it, after its
rotation. A new image starts with the largest centered crop. You can set `crop` before the image is loaded.
The crop stays when the element moves in the page, or is removed and added again with the same file.

## Aspect ratio

`aspect-ratio` is the width divided by the height, such as `1` or `1.7778`, or `free`. Set `aspectRatios` to let the user
choose one. A `null` value there is a free crop.

## In a dialog

The cropper is a plain element, so the dialog stays in your hands:

```html
<wa-dialog id="crop-dialog" label="Crop image">
  <wa-pcs-image-cropper id="dialog-cropper" aspect-ratio="1"></wa-pcs-image-cropper>
</wa-dialog>
<script type="module">
  const dialog = document.getElementById('crop-dialog');
  const cropper = document.getElementById('dialog-cropper');
  dialog.addEventListener('wa-after-show', () => cropper.focus());
  cropper.addEventListener('wa-pcs-crop-cancel', () => (dialog.open = false));
  cropper.addEventListener('wa-pcs-crop-apply', event => {
    dialog.open = false;
    console.log(event.detail.crop);
  });
</script>
```

## Keyboard

| Key                    | Action              |
| ---------------------- | ------------------- |
| Arrow keys             | Move the selection. |
| `Shift` and arrow keys | Change its size.    |

## Accessibility

The selection can have the focus and has a name. The aspect ratios are a radio group. A file that is not an image shows an
alert.
