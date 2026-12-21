---
name: webawesome
description: >
  Component API reference for PerunCS Web Awesome, a public fork of Web Awesome Core with seven added
  wa-pcs-* elements: combobox, date picker, date input, file input, file upload, image cropper and data
  grid. Use when writing, fixing or reviewing code that uses @peruncs/webawesome or wa-* and wa-pcs-*
  custom elements, to choose the right component and get attributes, slots, events, methods and CSS
  parts right, including in React, Vue, Angular and Svelte.
license: MIT
metadata:
  author: PerunCS
  version: "3.16.0-pcs.0"
  homepage: https://peruncs.github.io/webawesome/
  repository: https://github.com/peruncs/webawesome
compatibility: Works in modern browsers. Requires no build tools when using the CDN. Works with bundlers like Webpack and Vite when installed from the release archive.
---

# PerunCS Web Awesome

PerunCS Web Awesome is a public fork of Web Awesome Core `v3.16.0` with seven added `wa-pcs-*` elements. All 81 Core
components keep their upstream API. Core documentation lives upstream at https://webawesome.com/docs/; the additions
are documented at https://peruncs.github.io/webawesome/.

## Setup

With a bundler, install the archive of the GitHub release and pin it:

```sh
npm install --save-exact https://github.com/peruncs/webawesome/releases/download/pcs-v3.16.0-pcs.0/peruncs-webawesome-3.16.0-pcs.0.tgz
```

```js
import '@peruncs/webawesome/dist/styles/webawesome.css';
import '@peruncs/webawesome/dist/components/button/button.js';
import '@peruncs/webawesome/dist/components/pcs-combobox/pcs-combobox.js';
```

For the CDN, use the release's tag and the explicit loader filename:

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/peruncs/webawesome@cdn-v3.16.0-pcs.0/dist-cdn/styles/themes/default.css" />
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/peruncs/webawesome@cdn-v3.16.0-pcs.0/dist-cdn/styles/webawesome.css" />
<script type="module" src="https://cdn.jsdelivr.net/gh/peruncs/webawesome@cdn-v3.16.0-pcs.0/dist-cdn/webawesome.loader.js"></script>
```

Load one Web Awesome distribution per document. For setup, frameworks, the autoloader and imports, read
[references/installation.md](references/installation.md) and [references/usage.md](references/usage.md). To choose a
component by user intent, read [references/choosing-components.md](references/choosing-components.md). Form
association and validation patterns are in [references/form-controls.md](references/form-controls.md).

## Core components

Core components are documented in `references/components/<name>.md` for every `wa-<name>` element (for example
[references/components/input.md](references/components/input.md)). The same API is available in TypeScript
declarations, `custom-elements.json`, React wrappers and editor metadata in `@peruncs/webawesome`.

## PerunCS additions

| Element | Use it for | Documentation |
| --- | --- | --- |
| `wa-pcs-combobox` | Searchable single or multiple select over light-DOM option elements, with optional custom values and option creation | https://peruncs.github.io/webawesome/components/pcs-combobox/ |
| `wa-pcs-date-picker` | Inline calendar for a single date or a date range | https://peruncs.github.io/webawesome/components/pcs-date-picker/ |
| `wa-pcs-date-input` | Form-associated date, date-time and date-range field with popup calendar, time controls and presets | https://peruncs.github.io/webawesome/components/pcs-date-input/ |
| `wa-pcs-file-input` | Form-associated file picker and drop target with accept, size and count validation | https://peruncs.github.io/webawesome/components/pcs-file-input/ |
| `wa-pcs-file-upload` | Upload queue with progress, retry, cancel, concurrency and custom prepare or transport adapters | https://peruncs.github.io/webawesome/components/pcs-file-upload/ |
| `wa-pcs-image-cropper` | Image preview with an interactive crop selection, aspect presets and normalized crop events | https://peruncs.github.io/webawesome/components/pcs-image-cropper/ |
| `wa-pcs-data-grid` | Light-DOM responsive table that switches to cards, with selection, sort intent and busy state | https://peruncs.github.io/webawesome/components/pcs-data-grid/ |

Each addition documents its attributes, properties, methods, events, slots and CSS parts. Additions use the same
events and form conventions as Core, plus typed PerunCS events such as `wa-pcs-upload-progress`,
`wa-pcs-file-reject`, `wa-pcs-crop-apply` and `wa-pcs-grid-selection-change`.

## Localization and themes

PerunCS elements resolve labels in this order: element `labels` property or JSON attribute, component class
`defaultLabels`, registered exact locale, registered base language, Core translation, English. Register extra
translations once with `registerPcsTranslation(locale, patch)` from
`@peruncs/webawesome/dist/utilities/pcs-localize.js`; Bulgarian (`bg`) is built in. Set `lang` and `dir` on an element
or an ancestor. Read [references/localization.md](references/localization.md) and [references/themes.md](references/themes.md).

```js
import { registerPcsTranslation } from '@peruncs/webawesome/dist/utilities/pcs-localize.js';

registerPcsTranslation('fr', { done: 'Terminé', presets: { last7: '7 derniers jours' } });
```

```html
<wa-pcs-date-input name="day" lang="fr" labels='{"done":"Valider"}'></wa-pcs-date-input>
```

Use `--wa-*` tokens and component parts for styling; never hardcode colors or sizes. For design guidance, use the
companion `webawesome-design` skill if installed.

## References

- [references/choosing-components.md](references/choosing-components.md): choose a Core or PerunCS component by user intent
- [references/installation.md](references/installation.md): npm, CDN, autoloader and framework setup
- [references/usage.md](references/usage.md): imports, autoloading, late insertion and rendering
- [references/form-controls.md](references/form-controls.md): form association, submission and validation
- [references/localization.md](references/localization.md): locales, translations, RTL and PerunCS labels
- [references/themes.md](references/themes.md): themes, palettes, brand color and tokens
- `references/components/`: one API reference per Core component (`references/components/<name>.md`); PerunCS component pages live at https://peruncs.github.io/webawesome/components/
