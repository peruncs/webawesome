# @peruncs/webawesome

PerunCS Web Awesome is a public fork of [Web Awesome Core](https://github.com/shoelace-style/webawesome) `{{upstreamTag}}`
with seven added `wa-pcs-*` custom elements. All Core components keep their upstream API.

## Installation

Load the CDN build the way Core recommends. The autoloader defines each element, Core or `wa-pcs-*`, when it first
appears in the page:

```html
<link rel="stylesheet" href="{{cdnRoot}}/styles/themes/default.css" />
<link rel="stylesheet" href="{{cdnRoot}}/styles/webawesome.css" />
<script type="module" src="{{cdnRoot}}/webawesome.loader.js"></script>
```

jsDelivr serves the files from the `cdn-v{{version}}` tag of this repository, whose commit holds only `dist-cdn/`.

With a bundler, install the archive of the GitHub release:

```sh
npm install --save-exact https://github.com/peruncs/webawesome/releases/download/pcs-v{{version}}/peruncs-webawesome-{{version}}.tgz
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
  worker; see the [uploader guide](https://peruncs.github.io/webawesome/components/pcs-file-upload/#preparing-images).
- `wa-pcs-data-grid` — light-DOM responsive table that switches between table and cards.

Documentation: <https://peruncs.github.io/webawesome/>

## Compatibility

This fork follows Web Awesome Core `{{upstreamTag}}` and adds no runtime dependencies. It supports the same browsers and
frameworks as upstream Core. Do not load Web Awesome Pro or another Web Awesome distribution in the same document.

Current release: `{{version}}`.

## Localization

PerunCS elements accept a `lang` attribute and a `labels` JSON attribute. Register extra translations with
`registerPcsTranslation(locale, patch)` from `@peruncs/webawesome/dist/utilities/pcs-localize.js`.

## License

Upstream Web Awesome Core is Copyright (c) 2025 Fonticons, Inc. and is provided under the MIT license in
`LICENSE.md`. PerunCS additions are Copyright (c) 2026 PerunCS and are provided under the MIT license in
`LICENSE-PERUNCS.md`. See `NOTICE.md` for third-party notices.

## Upstream

Core components, themes, utilities and design guidance come from
[Web Awesome](https://github.com/shoelace-style/webawesome) (`{{upstreamTag}}`). Upstream documentation for Core components
lives at <https://webawesome.com/docs/>.

## Changelog

<!-- changelog -->
