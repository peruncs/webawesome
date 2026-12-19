# @peruncs/webawesome

PerunCS Web Awesome is a public fork of [Web Awesome Core](https://github.com/shoelace-style/webawesome) `v3.16.0`
with seven added `wa-pcs-*` custom elements. All Core components keep their upstream API.

## Installation

Pin the exact version. Under SemVer prerelease rules, a version range does not include later upstream patches.

```sh
npm install --save-exact @peruncs/webawesome@3.16.0-pcs.1
```

```js
import '@peruncs/webawesome/dist/styles/webawesome.css';
import '@peruncs/webawesome/dist/components/button/button.js';
import '@peruncs/webawesome/dist/components/pcs-combobox/pcs-combobox.js';
```

## CDN usage

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@peruncs/webawesome@3.16.0-pcs.1/dist-cdn/styles/themes/default.css" />
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@peruncs/webawesome@3.16.0-pcs.1/dist-cdn/styles/webawesome.css" />
<script type="module" src="https://cdn.jsdelivr.net/npm/@peruncs/webawesome@3.16.0-pcs.1/dist-cdn/webawesome.loader.js"></script>
```

## PerunCS components

- `wa-pcs-combobox` — searchable single or multiple select over light-DOM `<option>` elements.
- `wa-pcs-date-picker` — inline month grid for single dates and ranges.
- `wa-pcs-date-input` — form-associated date, date-time and date-range field with a popup calendar.
- `wa-pcs-file-input` — form-associated file selection with validation and a drop target.
- `wa-pcs-file-upload` — upload queue with progress, retry, cancel and host-supplied adapters.
- `wa-pcs-image-cropper` — image preview, crop selection, aspect presets and optional host adapter.
- `wa-pcs-data-grid` — light-DOM responsive table that switches between table and cards.

Documentation: <https://peruncs.github.io/webawesome/>

## Compatibility

This fork follows Web Awesome Core `v3.16.0` and adds no runtime dependencies. It supports the same browsers and
frameworks as upstream Core. Do not load Web Awesome Pro or another Web Awesome distribution in the same document.

## Localization

PerunCS elements accept a `lang` attribute and a `labels` JSON attribute. Register extra translations with
`registerPcsTranslation(locale, patch)` from `@peruncs/webawesome/dist/utilities/pcs-localize.js`.

## License

Upstream Web Awesome Core is Copyright (c) 2025 Fonticons, Inc. and is provided under the MIT license in
`LICENSE.md`. PerunCS additions are Copyright (c) 2026 PerunCS and are provided under the MIT license in
`LICENSE-PERUNCS.md`. See `NOTICE.md` for third-party notices.

## Changelog

### 3.16.0-pcs.1

- First public prerelease based on Web Awesome Core `v3.16.0`.
- Added the seven `wa-pcs-*` components, shared PerunCS logic and localization helpers, typed `wa-pcs-*` events and
  additions-only documentation.

## Upstream

Core components, themes, utilities and design guidance come from
[Web Awesome](https://github.com/shoelace-style/webawesome) (`v3.16.0`). Upstream documentation for Core components
lives at <https://webawesome.com/docs/>.
