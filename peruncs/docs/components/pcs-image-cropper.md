---
title: Image cropper
description: Inline image preview with an interactive normalized crop selection, aspect ratio presets, optional host-supplied cropper adapter and apply/cancel events.
---

# Image cropper (`wa-pcs-image-cropper`)

`wa-pcs-image-cropper` is an inline, non-form element. It shows an image preview and an interactive crop selection,
with optional aspect ratio preset buttons and optional integration with a host-supplied cropper library. The host owns
any `<wa-dialog>`, dismissal and focus return. The original `File` is never modified.

## Usage

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@peruncs/webawesome@3.16.0-pcs.1/dist-cdn/styles/themes/default.css" />
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@peruncs/webawesome@3.16.0-pcs.1/dist-cdn/styles/webawesome.css" />
<script type="module" src="https://cdn.jsdelivr.net/npm/@peruncs/webawesome@3.16.0-pcs.1/dist-cdn/webawesome.loader.js"></script>

<wa-pcs-image-cropper id="cropper" aspect-ratio="1"></wa-pcs-image-cropper>
<script type="module">
  const cropper = document.getElementById('cropper');
  cropper.aspectRatios = [
    { label: 'Square', value: 1 },
    { label: 'Wide', value: 16 / 9 },
    { label: 'Free', value: null },
  ];
  cropper.file = inputFile; // a File chosen by the user
  cropper.addEventListener('wa-pcs-crop-apply', event => {
    console.log(event.detail.crop); // { x, y, width, height } as fractions of the image
  });
  cropper.addEventListener('wa-pcs-crop-cancel', () => dialog.hide());
</script>
```

## Attributes and properties

| Attribute | Property | Type | Default | Notes |
| --- | --- | --- | --- | --- |
| `aspect-ratio` | `aspectRatio` | `number \| 'free'` | `'free'` | Preferred crop ratio (width / height). Invalid or non-positive values fall back to `'free'`. |
| `disabled` | `disabled` | `boolean` | `false` | Blocks pointer and keyboard crop interactions and `apply()`. |
| `labels` | `labels` | `PcsLabels \| JSON string` | `{}` | Per-element label overrides. |
| — | `file` | `File \| undefined` (property only) | `undefined` | Image to crop. Setting it renders a preview URL; leaving or changing it revokes the old URL. |
| — | `aspectRatios` | `readonly { label: string; value: number \| null }[]` (property only) | `undefined` | Preset buttons. `null` selects free crop. |
| — | `loadCropper` | `PcsLoadCropper` (property only) | `undefined` | Lazy loader returning a module whose default export is constructed with the preview `<img>` (cropperjs v2 style). Called only after the image is ready. |
| — | `crop` | `{ x, y, width, height } \| undefined` | full image when ready | Getter and setter for the normalized crop. Values are fractions (0–1) of the oriented image; the setter clamps and fits the active aspect ratio. |

### Methods

| Method | Description |
| --- | --- |
| `reset()` | Restores the largest centered crop for the current aspect ratio. |
| `apply()` | Emits `wa-pcs-crop-apply` with the normalized crop when the image is ready and the cropper is enabled. |
| `cancel()` | Emits `wa-pcs-crop-cancel`. |

### Exported types

`PcsCropRect` (`{ x, y, width, height }`), `PcsAspectRatio` (`{ label: string; value: number | null }`) and
`PcsLoadCropper` (`() => Promise<{ default: new (el: HTMLImageElement) => unknown }>`) are exported from the component
module.

## Events

| Event | Detail | When |
| --- | --- | --- |
| `wa-pcs-crop-apply` | `{ crop: { x, y, width, height } }` | `apply()` or the Apply button commits the normalized crop. |
| `wa-pcs-crop-cancel` | none | `cancel()` or the Cancel button is activated. |

## Slots

| Slot | Description |
| --- | --- |
| `actions` | Extra action controls placed next to the built-in reset, apply and cancel buttons. |

## CSS parts

`viewport`, `presets`, `actions`.

## Behavior

- **Preview and selection:** the image preview uses an object URL created from `file` and revoked on change or
  disconnect. The selection supports pointer drag to move and a corner handle to resize, plus keyboard control
  (arrow keys move; Shift+arrow or the corner keys resize depending on focus).
- **Aspect ratios:** `aspect-ratio` constrains the selection. When `aspectRatios` is set, buttons appear in the
  `presets` part; choosing one updates the active ratio.
- **Normalized crop:** `crop` is always within the oriented image. `apply()` emits the fitted, clamped rectangle.
- **Host-supplied adapter:** set `loadCropper` to lazily import a cropper library only when a file is ready. The
  component checks for existing `cropper-*` registrations and falls back to its built-in selection. If no adapter is
  available it shows the localized `cropperUnavailable` note and keeps the original file intact. No third-party CDN is
  loaded automatically.
- **Disabled:** blocks interactions and `apply()`; the selection leaves the tab order.

## Localization

Uses Core keys `apply`, `remove`, `error` and PerunCS keys `cropApply`, `cropCancel`, `cropReset`, `cropPreset`,
`cropFree`, `cropperUnavailable`, `loadingCropper`, `imageInvalid`, `imageTooSmall`, `imageTooLarge`,
`imageUnsupported`.

```html
<wa-pcs-image-cropper lang="bg-BG" labels='{"cropApply":"Запази"}'></wa-pcs-image-cropper>
```

## Example inside a dialog

```html
<wa-dialog id="crop-dialog" label="Crop image">
  <wa-pcs-image-cropper id="dialog-cropper" aspect-ratio="1">
    <wa-button slot="actions" appearance="plain" data-cancel>Cancel</wa-button>
  </wa-pcs-image-cropper>
  <wa-button slot="footer" variant="brand" data-save>Save</wa-button>
</wa-dialog>
<script type="module">
  const dialog = document.getElementById('crop-dialog');
  const cropper = document.getElementById('dialog-cropper');
  dialog.addEventListener('wa-after-show', () => cropper.focus?.());
  cropper.addEventListener('wa-pcs-crop-apply', event => {
    const crop = event.detail.crop;
    dialog.hide();
    // Pass crop and the original File to wa-pcs-file-upload's prepare adapter.
    console.log(crop, cropper.file);
  });
  cropper.addEventListener('wa-pcs-crop-cancel', () => dialog.hide());
</script>
```

## Accessibility

- The selection is focusable (`role="group"`, localized accessible name, `aria-disabled` when disabled) and responds
  to arrow keys; preset and action buttons are real buttons.
- Decorative image alt text uses the file name; image errors are announced with `role="alert"`.
- Focus rings, forced-colors support, logical properties and 44px coarse-pointer targets come from Core tokens.
