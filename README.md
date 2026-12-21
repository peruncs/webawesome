# @peruncs/webawesome

PerunCS Web Awesome is a public fork of [Web Awesome Core](https://github.com/shoelace-style/webawesome) `v3.16.0`
with seven added `wa-pcs-*` custom elements. All Core components keep their upstream API.

## Installation

Load the CDN build the way Core recommends. The autoloader defines each element, Core or `wa-pcs-*`, when it first
appears in the page:

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/peruncs/webawesome@cdn-v3.16.0-pcs.2/dist-cdn/styles/webawesome.css" />
<script type="module" src="https://cdn.jsdelivr.net/gh/peruncs/webawesome@cdn-v3.16.0-pcs.2/dist-cdn/webawesome.loader.js"></script>
```

jsDelivr serves the files from the `cdn-v3.16.0-pcs.2` tag of this repository, whose commit holds only `dist-cdn/`.

With a bundler, install the archive of the GitHub release:

```sh
npm install --save-exact https://github.com/peruncs/webawesome/releases/download/pcs-v3.16.0-pcs.2/peruncs-webawesome-3.16.0-pcs.2.tgz
```

```js
import '@peruncs/webawesome/dist/styles/webawesome.css';
import '@peruncs/webawesome/dist/components/pcs-combobox/pcs-combobox.js';
```

## PerunCS components

- `wa-pcs-combobox` — searchable single or multiple select over light-DOM `<option>` elements.
- `wa-pcs-date-picker` — inline month grid for single dates and ranges.
- `wa-pcs-date-input` — form-associated date, date-time and date-range field with a popup calendar.
- `wa-pcs-file-input` — form-associated file selection with validation, reusable drop target and native multipart forms.
- `wa-pcs-file-upload` — accessible upload queue with bounded scheduling, typed errors, idle timeout, progress,
  retry, cancellation, queue methods and host-supplied prepare and transport adapters.
- `wa-pcs-image-cropper` — image preview, interactive crop selection, aspect presets and normalized crop events.
- `createImagePrepare()` — optional upload preparation adapter for crop, resize and WebP/AVIF encoding in a module
  worker; see the [uploader guide](https://peruncs.com/webawesome/components/pcs-file-upload/#preparing-images).
- `wa-pcs-data-grid` — light-DOM responsive table that switches between table and cards.

Documentation: <https://peruncs.com/webawesome/>

## Compatibility

This fork follows Web Awesome Core `v3.16.0` and adds no runtime dependencies. It supports the same browsers and
frameworks as upstream Core. Do not load Web Awesome Pro or another Web Awesome distribution in the same document.

Current release: `3.16.0-pcs.2`.

## Localization

PerunCS elements accept a `lang` attribute and a `labels` JSON attribute. Register extra translations with
`registerPcsTranslation(locale, patch)` from `@peruncs/webawesome/dist/utilities/pcs-localize.js`.

## License

Upstream Web Awesome Core is Copyright (c) 2025 Fonticons, Inc. and is provided under the MIT license in
`LICENSE.md`. PerunCS additions are Copyright (c) 2026 PerunCS and are provided under the MIT license in
`LICENSE-PERUNCS.md`. See `NOTICE.md` for third-party notices.

## Upstream

Core components, themes, utilities and design guidance come from
[Web Awesome](https://github.com/shoelace-style/webawesome) (`v3.16.0`). Upstream documentation for Core components
lives at <https://webawesome.com/docs/>.

## Changelog

### 3.16.0-pcs.2 - 2026-12-21

Based on Web Awesome Core v3.16.0.

#### Changed

- The website and documentation moved to https://peruncs.com/webawesome/. The elements' documentation links, the
  package metadata and the agent skills name that address.

### 3.16.0-pcs.1 - 2026-12-21

Based on Web Awesome Core v3.16.0.

#### Fixed

- The documentation site's theme switch now applies the Awesome and Shoelace themes to the page, not only their
  stylesheets.
- The installation examples load `styles/webawesome.css` alone. It already imports the default theme, so linking
  `styles/themes/default.css` as well loaded the theme twice.

### 3.16.0-pcs.0 - 2026-12-21

The first release, based on Web Awesome Core v3.16.0. It adds seven elements and changes nothing in Core.

Publication stopped after the CDN tag was created, so this revision has no GitHub Release. 3.16.0-pcs.1 supersedes it
and is the first complete release.

#### Added

- `wa-pcs-combobox`: a searchable single or multiple select over native option elements, with custom filtering, free
  text and option creation.
- `wa-pcs-data-grid`: a responsive table that shows as cards when it is narrow, with row selection, sort events and a
  busy lock.
- `wa-pcs-date-input`: a form field for a date, a date with time or a range of dates, with free typing, a popup
  calendar and quick ranges.
- `wa-pcs-date-picker`: an inline calendar for one day or a range of days, with day, month and year views, locale week
  starts and full keyboard support.
- `wa-pcs-file-input`: a form field for files with a native picker, a drop target and one validation for type, size and
  count.
- `wa-pcs-file-upload`: an upload queue with progress, retry and cancel, a built-in HTTP transport, and hooks for image
  preparation and custom transports.
- `wa-pcs-image-cropper`: an image preview with a crop selection that moves and resizes by pointer, touch or keyboard,
  and optional aspect ratios.
