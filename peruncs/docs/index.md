---
title: PerunCS Web Awesome
description: A public PerunCS fork of Web Awesome Core with seven wa-pcs-* additions for searchable select, dates, file handling, cropping and responsive grids.
---

# PerunCS Web Awesome

PerunCS Web Awesome is a public fork of [Web Awesome Core](https://github.com/shoelace-style/webawesome) that adds seven
PerunCS elements (`wa-pcs-*`) to the Core distribution. Core components keep their upstream API and documentation.
This site documents only the additions.

- **Package:** `@peruncs/webawesome` (public npm, MIT for PerunCS additions)
- **Version shown in examples:** `{{version}}`
- **Upstream base:** `{{upstreamTag}}` (`{{upstreamSha}}`), PerunCS revision `{{revision}}`
- **Repository:** <https://github.com/peruncs/webawesome>
- **Core documentation:** <https://webawesome.com/docs/>

## Installation

Pin an exact version. Under SemVer prerelease rules, a range such as `^{{version}}` does not include the
prereleases of later upstream patches, so use `--save-exact`:

```sh
npm install --save-exact @peruncs/webawesome@{{version}}
```

```js
import '@peruncs/webawesome/dist/styles/webawesome.css';
import '@peruncs/webawesome/dist/components/pcs-combobox/pcs-combobox.js';
```

For the autoloader, load one distribution per document:

```html
<link rel="stylesheet" href="{{cdnRoot}}/styles/themes/default.css" />
<link rel="stylesheet" href="{{cdnRoot}}/styles/webawesome.css" />
<script type="module" src="{{cdnRoot}}/webawesome.loader.js"></script>
```

Always pin the exact version and the explicit loader filename. Bare jsDelivr URLs
(`https://cdn.jsdelivr.net/npm/@peruncs/webawesome/...` without `@<version>`) never resolve prerelease versions.
The `dist-cdn/` files are bundled for browsers; `dist/` files are unbundled ESM for bundlers. Do not load two Web
Awesome distributions on one page.

## Additions

| Element                | Purpose                                                                                                                  | Docs                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| `wa-pcs-combobox`      | Searchable single or multiple select over light-DOM `<option>` children, with optional custom values and option creation | <https://peruncs.github.io/webawesome/components/pcs-combobox/>      |
| `wa-pcs-date-picker`   | Inline calendar for a single date or date range                                                                          | <https://peruncs.github.io/webawesome/components/pcs-date-picker/>   |
| `wa-pcs-date-input`    | Form-associated date, date-time and date-range field with popup calendar, optional time controls and quick ranges        | <https://peruncs.github.io/webawesome/components/pcs-date-input/>    |
| `wa-pcs-file-input`    | Form-associated file picker and drop target with accept, size and count validation                                       | <https://peruncs.github.io/webawesome/components/pcs-file-input/>    |
| `wa-pcs-file-upload`   | Upload queue with progress, retry, cancel and host-supplied prepare/transport adapters                                   | <https://peruncs.github.io/webawesome/components/pcs-file-upload/>   |
| `wa-pcs-image-cropper` | Image preview with an interactive crop selection and optional aspect presets                                             | <https://peruncs.github.io/webawesome/components/pcs-image-cropper/> |
| `wa-pcs-data-grid`     | Light-DOM responsive table that switches between table and cards, with selection, sort intent and busy state             | <https://peruncs.github.io/webawesome/components/pcs-data-grid/>     |

All Core components from `{{upstreamTag}}` ship unchanged (81 components). Pro components are not included.

## Compatibility

- Current browsers. The elements use form-associated custom elements, constructable stylesheets and CSS cascade layers.
- Plain HTML, the autoloader, module imports, bundlers and Lit server-side rendering.
- The package has TypeScript declarations, `custom-elements.json`, React wrappers, editor data, `llms.txt` and Agent
  Skills.

## Events

Every event is typed, so `addEventListener` knows its detail:

```ts
document.querySelector('wa-pcs-image-cropper')?.addEventListener('wa-pcs-crop-apply', event => {
  console.log(event.detail.crop.width);
});
```

The event classes are in `@peruncs/webawesome/dist/events/pcs-*.js`.

## Languages

The elements follow the closest `lang` attribute, as Core does. English and Bulgarian are built in. Add another language
once, before or after the elements load:

```ts
import { registerPcsTranslation, type PcsLabels } from '@peruncs/webawesome/dist/utilities/pcs-localize.js';

const french: PcsLabels = {
  done: 'Terminé',
  presets: { today: "Aujourd'hui", last7: '7 derniers jours' },
};
registerPcsTranslation('fr', french);
```

Some texts come from Core, so import Core's translation for the language too. On a server, do both once at startup, and
set `lang` on the elements of each page.

`labels` changes the texts of one element:

<!-- demo: localized-labels -->

`defaultLabels` changes them for all elements of a kind, for example `WaPcsCombobox.defaultLabels = { ... }`. The order is:
`labels`, `defaultLabels`, the translation for the exact language (`bg-BG`), the one for the base language (`bg`), Core's
translation, English. Wrong keys and broken JSON are ignored.

These are the keys. `{value}` is replaced with a number or a name.

<!-- labels -->

## Themes

The elements use Core's `--wa-*` tokens, sizes and appearances, so they follow every Core theme, palette, brand color and
the dark scheme. Change single parts with `::part()`; each page lists them.

## License

PerunCS additions are MIT licensed. Web Awesome Core is MIT licensed by Fonticons, Inc.; upstream copyright and
third-party notices are preserved in the published package (`LICENSE.md`, `NOTICE.md` and `LICENSE-PERUNCS.md`).

## Changelog

### 3.16.0-pcs.1

- First PerunCS release on Web Awesome Core `v3.16.0`.
- Added `wa-pcs-combobox`, `wa-pcs-date-picker`, `wa-pcs-date-input`, `wa-pcs-file-input`, `wa-pcs-file-upload`,
  `wa-pcs-image-cropper` and `wa-pcs-data-grid`.
- Added translations with `registerPcsTranslation()`, the `labels` attribute and a Bulgarian translation.
- Added `createImagePrepare()` for images in the upload queue, and typed events.
