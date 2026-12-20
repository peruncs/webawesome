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
- `wa-pcs-file-input` — form-associated file selection with validation, reusable drop target and native multipart forms.
- `wa-pcs-file-upload` — accessible upload queue with bounded scheduling, typed errors, idle timeout, progress,
  retry, cancellation, queue methods and host-supplied prepare and transport adapters.
- `wa-pcs-image-cropper` — image preview, crop selection, aspect presets and optional host adapter.
- `wa-pcs-data-grid` — light-DOM responsive table that switches between table and cards.

Documentation: <https://peruncs.github.io/webawesome/>

## Compatibility

This fork follows Web Awesome Core `v3.16.0` and adds no runtime dependencies. It supports the same browsers and
frameworks as upstream Core. Do not load Web Awesome Pro or another Web Awesome distribution in the same document.

Supported prerelease: `@peruncs/webawesome@3.16.0-pcs.1`. The uploader is unpublished, so queue removal uses
`removeItem(id)` and `clearQueue()`; native `remove()` only detaches the element. Earlier fork snapshots that called
`remove(id?)` for queue removal must migrate as described in the
[uploader guide](https://peruncs.github.io/webawesome/components/pcs-file-upload/#compatibility-and-migration).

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
- File input and upload: shared validation and live picker capacity; bounded scheduling across preparation and
  transfer; two-phase cancellation and stale-result guards; private snapshotting XHR transport with typed
  `PcsUploadError` codes (`configuration`, `preparation`, `invalid-result`, `http`, `network`, `timeout`),
  `status`, `retryAfterMs` and optional upload-body `idle-timeout`; strict integer 2xx result validation; keyed rows;
  rejection summaries; localized action labels and focus recovery; byte-weighted, indeterminate-aware progress;
  opt-in picker and cropper preview example with one object URL revoke per owner.
- File upload queue API: `removeItem(id)` and `clearQueue()` replace the former `remove(id?)` overload; native
  `remove()` detaches the element. This is a direct change because the package is unpublished.
- Data grid: added standard, storefront, admin-after and expected-failure admin-before cascade fixtures with a
  Playwright checker.
- Verification: upload server loopback tests, public consumer fixture, hydration late-attachment coverage, reworked
  release resume and Pages evidence checks, and full-tier grid and consumer checks.

## Upstream

Core components, themes, utilities and design guidance come from
[Web Awesome](https://github.com/shoelace-style/webawesome) (`v3.16.0`). Upstream documentation for Core components
lives at <https://webawesome.com/docs/>.
