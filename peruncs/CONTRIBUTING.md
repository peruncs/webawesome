# Contributing to PerunCS Web Awesome

These rules keep each upgrade a plain merge of a Core release. [README-PERUNCS.md](../README-PERUNCS.md) says how to
build, test, release and upgrade.

## The fork's code

- **Only new files.** An element lives in `packages/webawesome/src/components/pcs-<name>/`: `pcs-<name>.ts`,
  `pcs-<name>.styles.ts`, `pcs-<name>.test.ts`, and helpers that only it uses. Helpers that several elements share go
  to `src/internal/pcs/`, events to `src/events/pcs-*.ts` (re-exported from `pcs-events.ts`), and public helpers and
  types to `src/utilities/pcs-*.ts`. Fixtures are in `peruncs/fixtures/` and pages in `peruncs/docs/components/`. A
  Core file never imports a fork file. `check-diff.mjs` enforces these paths.
- **Names that Core never uses.** Tags are `wa-pcs-<name>`, classes `WaPcs<Name>`, events `wa-pcs-<action>` with the
  class `WaPcs<Action>Event`.
- **File names that Core's build expects.** The build skips `*.test.ts` and `*.style.ts` and makes every other `.ts`
  file under `src/` an entry point. So styles are in `.styles.ts` files, tests in `.test.ts` files, and a helper does
  nothing when it is imported.
- **Complete JSDoc.** The manifest, the server rendering, the React wrappers, the editor data and the API pages come
  from `@slot`, `@csspart`, `@cssstate`, `@event` and `@dependency`. An element that uses another one in its shadow
  DOM names it with `@dependency` and imports it, because the autoloader sees only the page.
- **Core's conventions.** Form controls extend `WebAwesomeFormAssociatedElement`, other elements `WebAwesomeElement`.
  Reuse Core's validators, `formControlStyles`, `sizeStyles`, `wa-popup`, `--wa-*` tokens and Core's events where the
  meaning matches. Every `part=` has a `@csspart`, and no part is named `base` or `label` (`npm run test:parts`). A
  change by the user emits one `input` and then one `change`; a change by code emits nothing.
- **Server rendering.** No browser global at module load or in `render()`. Observers, listeners, animation frames and
  workers start on connect and stop on disconnect, and a late result after a removal is ignored.
- **No runtime dependency** and no copied third-party code. `wa-option` works only inside Core's `wa-select` and
  `wa-combobox`, so `wa-pcs-combobox` uses native `<option>` elements.
- **Labels.** `src/utilities/pcs-localize.ts` keeps one catalog for every copy of the module in a page, on
  `globalThis[Symbol.for('peruncs.webawesome.localize')]`. A label comes from the element's `labels`, then its class's
  `defaultLabels`, the registered locale, that locale's base language, Core's translation and English. A server
  registers its translations once at startup and passes `lang` and `labels` on each element, never per request in
  global state.
- **The image worker.** `createImagePrepare()` uses the page's `createWorker`, else its `workerUrl`, else, from the
  CDN, `utilities/pcs-image-worker.js` next to the loader. A worker on another origin starts through a module `Blob`.
  When the worker fails or does not answer in time, the image is prepared on the main thread within
  `mainThreadLimits`.
- **The lockfile.** Install with `npm ci --include=dev` only. `npm install` at the root rewrites `package-lock.json`,
  which also lists Core's private Pro workspace.
- **Skills.** Core's `npm run verify:skills` expects the Pro workspace, so it only informs. `stage-release.mjs --check`
  checks the fork's skills.
- **The changelog.** A change that the users of the elements notice gets a line under `## Unreleased` in
  `CHANGELOG-PERUNCS.md`, written for them: what they can now do, or what no longer goes wrong. Fork documents name
  versions only through placeholders such as `{{version}}`, and show the changelog where they say `<!-- changelog -->`.

## By hand

Before a release, try changed elements in light and dark themes, with forced colors, right to left, with the keyboard
only, with a screen reader, on a touch screen, in narrow windows (390×844, 320×568, 844×390) and in WebKit. Open the
documentation site in a desktop browser at 200% and 400% zoom and use each example: `check-pages.mjs` tests only narrow
windows, and real zoom also changes pixel ratios, rounding and text rendering.

## When Core gains an element that replaces one of the fork's

Move the applications to the Core element first. Then remove the `src/components/pcs-<name>/` directory, its helpers,
its page, its skill entries and its entry in `peruncs/release.json`.
