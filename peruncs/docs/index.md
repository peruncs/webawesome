---
title: PerunCS Web Awesome
description: A public PerunCS fork of Web Awesome Core with seven wa-pcs-* additions for searchable select, dates, file handling, cropping and responsive grids.
---

# PerunCS Web Awesome

PerunCS Web Awesome is a public fork of [Web Awesome Core](https://github.com/shoelace-style/webawesome) that adds seven
PerunCS elements (`wa-pcs-*`) to the Core distribution. Core components keep their upstream API and documentation.
This site documents only the additions.

- **Package:** `@peruncs/webawesome` (public npm, MIT for PerunCS additions)
- **Version shown in examples:** `3.16.0-pcs.1`
- **Upstream base:** `v3.16.0` (`3702c1d678887e8b7a40fd693714dd251f21fa7b`), PerunCS revision `1`
- **Repository:** <https://github.com/peruncs/webawesome>
- **Core documentation:** <https://webawesome.com/docs/>

## Installation

Pin an exact version. Under SemVer prerelease rules, `^3.16.0-pcs.1` does not include a later `3.16.1-pcs.1`, so use
`--save-exact`:

```sh
npm install --save-exact @peruncs/webawesome@3.16.0-pcs.1
```

```js
import '@peruncs/webawesome/dist/styles/webawesome.css';
import '@peruncs/webawesome/dist/components/pcs-combobox/pcs-combobox.js';
```

For the autoloader, load one distribution per document:

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@peruncs/webawesome@3.16.0-pcs.1/dist-cdn/styles/themes/default.css" />
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@peruncs/webawesome@3.16.0-pcs.1/dist-cdn/styles/webawesome.css" />
<script type="module" src="https://cdn.jsdelivr.net/npm/@peruncs/webawesome@3.16.0-pcs.1/dist-cdn/webawesome.loader.js"></script>
```

Always pin the exact version and the explicit loader filename. Bare jsDelivr URLs
(`https://cdn.jsdelivr.net/npm/@peruncs/webawesome/...` without `@<version>`) never resolve prerelease versions.
The `dist-cdn/` files are bundled for browsers; `dist/` files are unbundled ESM for bundlers. Do not load two Web
Awesome distributions on one page.

## Additions

| Element | Purpose | Docs |
| --- | --- | --- |
| `wa-pcs-combobox` | Searchable single or multiple select over light-DOM `<option>` children, with optional custom values and option creation | <https://peruncs.github.io/webawesome/components/pcs-combobox/> |
| `wa-pcs-date-picker` | Inline calendar for a single date or date range | <https://peruncs.github.io/webawesome/components/pcs-date-picker/> |
| `wa-pcs-date-input` | Form-associated date, date-time and date-range field with popup calendar, optional time controls and quick ranges | <https://peruncs.github.io/webawesome/components/pcs-date-input/> |
| `wa-pcs-file-input` | Form-associated file picker and drop target with accept, size and count validation | <https://peruncs.github.io/webawesome/components/pcs-file-input/> |
| `wa-pcs-file-upload` | Upload queue with progress, retry, cancel and host-supplied prepare/transport adapters | <https://peruncs.github.io/webawesome/components/pcs-file-upload/> |
| `wa-pcs-image-cropper` | Image preview with an interactive crop selection, aspect presets and an optional host-supplied cropper adapter | <https://peruncs.github.io/webawesome/components/pcs-image-cropper/> |
| `wa-pcs-data-grid` | Light-DOM responsive table that switches between table and cards, with selection, sort intent and busy state | <https://peruncs.github.io/webawesome/components/pcs-data-grid/> |

All Core components from `v3.16.0` ship unchanged (81 components). Pro components are not included.

## Compatibility

- Modern browsers with custom elements, form-associated custom elements, `ElementInternals`, constructable
  stylesheets and CSS `@layer`.
- Works with plain HTML, the Web Awesome autoloader, explicit module imports, bundlers and Lit SSR.
- TypeScript declarations, `custom-elements.json`, React wrappers, editor metadata, `llms.txt` and Agent Skills are
  included in the published archive. Core entries keep their upstream paths and documentation URLs.
- Server-side rendering: import needed Core translations at server startup and call `registerPcsTranslation()` once,
  then pass each request's `lang` and optional `labels` on the elements. Do not mutate catalogs per request.

## Localization

PerunCS elements use `PcsLocalizeController`, which wraps Core's `LocalizeController`. Label resolution priority is:

1. element `labels` property or JSON attribute
2. component class `defaultLabels`
3. registered exact locale (for example `bg-bg`)
4. registered base language (`bg`)
5. matching Core translation
6. English

A Bulgarian (`bg`) patch is registered on load, so `lang="bg-BG"` works without extra code.

```js
import { registerPcsTranslation } from '@peruncs/webawesome/dist/utilities/pcs-localize.js';

registerPcsTranslation('fr', {
  done: 'Terminé',
  presets: { today: "Aujourd'hui", last7: '7 derniers jours' },
});
```

```html
<wa-pcs-date-input lang="fr" labels='{"done":"Valider"}'></wa-pcs-date-input>
```

Invalid JSON, unknown keys and invalid values in `labels` are ignored without throwing, so a bad attribute falls back
cleanly to registered translations.

## Themes

The Pages examples support live theme and locale toggles. Set `class="wa-theme-default wa-palette-default wa-light"`
(or `wa-dark`) on `<html>`, or switch `lang` and `dir` attributes on the page or element. All additions use `--wa-*`
tokens and work under the Default, Awesome and Shoelace Core themes.

## Changelog

### 3.16.0-pcs.1

- First PerunCS release on Web Awesome Core `v3.16.0`.
- Added `wa-pcs-combobox`, `wa-pcs-date-picker`, `wa-pcs-date-input`, `wa-pcs-file-input`, `wa-pcs-file-upload`,
  `wa-pcs-image-cropper` and `wa-pcs-data-grid`.
- Added `PcsLocalizeController`, `registerPcsTranslation()` and the `labels` attribute with the built-in Bulgarian
  translation.
- Added typed PerunCS events (`wa-pcs-upload-*`, `wa-pcs-file-reject`, `wa-pcs-crop-*`,
  `wa-pcs-grid-selection-change`), the `pcs-upload`, `pcs-image-prepare` and `pcs-image-worker` utilities, and the
  additions-only documentation site.

## License

PerunCS additions are MIT licensed. Web Awesome Core is MIT licensed by Fonticons, Inc.; upstream copyright and
third-party notices are preserved in the published package (`LICENSE.md`, `NOTICE.md` and `LICENSE-PERUNCS.md`).
