---
title: Data grid
description: Light-DOM responsive table that switches between table and cards, with selection, sort intent, busy state and generated select-all bar.
---

# Data grid (`wa-pcs-data-grid`)

`wa-pcs-data-grid` is a non-form light-DOM element with a single default `<slot>` and no shadow parts. The table,
batch actions, sort select and rows stay in light DOM, so server-rendered markup, patching, `<wa-checkbox>`
`:state(checked)` and `:has()` rules keep working. The element adds table semantics, accessible names, card labels,
responsive table/card layout, selection synchronization, live count announcements, sort intent and a busy state. It
does not query data, call the server or render rows.

## Usage

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@peruncs/webawesome@3.16.0-pcs.1/dist-cdn/styles/themes/default.css" />
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@peruncs/webawesome@3.16.0-pcs.1/dist-cdn/styles/webawesome.css" />
<script type="module" src="https://cdn.jsdelivr.net/npm/@peruncs/webawesome@3.16.0-pcs.1/dist-cdn/webawesome.loader.js"></script>

<section data-grid-root>
  <h2 id="orders-label">Orders</h2>
  <form class="data-grid-toolbar" aria-controls="orders"><!-- filters --></form>
  <wa-pcs-data-grid id="orders" size="m" density="compact" zebra>
    <div class="data-grid-batch-actions"><!-- optional batch form --></div>
    <div class="data-grid-sort-select"><!-- card sort control --></div>
    <table class="data-grid" data-grid aria-labelledby="orders-label">
      <thead>
        <tr>
          <th><wa-checkbox class="select-all-checkbox" aria-label="Select all"></wa-checkbox></th>
          <th data-col="number">Number</th>
          <th data-col="status" class="sortable"><button type="button" class="sort-button">Status</button></th>
        </tr>
      </thead>
      <tbody>
        <tr data-id="1">
          <td><wa-checkbox class="row-select-checkbox" value="1" aria-label="Select order 1"></wa-checkbox></td>
          <td>#1001</td>
          <td>Open</td>
        </tr>
      </tbody>
    </table>
  </wa-pcs-data-grid>
  <nav aria-controls="orders" aria-label="Orders pages"><!-- pager --></nav>
</section>
```

## Light-DOM contract

Keep the batch actions (`.data-grid-batch-actions`), card sort select (`.data-grid-sort-select`) and
`table.data-grid[data-grid]` inside the element. The toolbar form and pager stay siblings under
`[data-grid-root]`; never nest `<form>` elements.

| Hook | Ownership |
| --- | --- |
| Host | Replaces `.data-grid-container` as the named `data-grid` inline-size container. |
| `size`, `density`, `zebra`, `busy` | Host attributes and properties. `size`: `xs`–`xl`; `density`: `compact` or `comfortable` (omit for default); `zebra` toggles stripes; `busy` reflects work. |
| `.data-grid`, `data-grid`, `data-id`, `data-col`, `data-action`, version hooks, `.has-bulk-selection` | Retained table and row hooks. |
| `.row-select-checkbox`, `.select-all-checkbox` | Retained `<wa-checkbox>` hooks. |
| `.data-grid-batch-actions`, `.data-grid-sort-select` | Authored light-DOM descendants, so `:has()` and checkbox `:state(checked)` work across siblings. |
| `.data-grid-selectbar` | Generated once immediately before a selectable table, with a select-all checkbox and count. |
| `data-layout` | Written by the component to the table as `table` or `cards`. |

## Attributes and properties

| Attribute | Property | Type | Default | Notes |
| --- | --- | --- | --- | --- |
| `size` | `size` | `xs`, `s`, `m`, `l`, `xl` | `m` | Sets the grid font size from Core font-size tokens; cells scale with it. |
| `density` | `density` | `compact`, `comfortable`, or empty | `''` | Tighter or looser cell padding. |
| `zebra` | `zebra` | `boolean` | `false` | Alternating row background. |
| `busy` | `busy` | `boolean` | `false` | Reflects an in-flight request. |
| `labels` | `labels` | `PcsLabels \| JSON string` | `{}` | Per-element label overrides (`select`, `selectAll`, `selectedCount`, `noneSelected`). |
| — | `layout` | `'table' \| 'cards'` (read-only) | — | Measured current layout. |

### Methods

| Member | Description |
| --- | --- |
| `selectedIds` | Getter returns the checked row IDs in DOM order. Setter restores selection programmatically without emitting user events (updates checkboxes, select-all, select bar, row highlight and status silently). |
| `clearSelection()` | Clears the selection programmatically without events. |
| `refresh()` | Re-scans headers, rows and checkboxes, repairs ARIA roles and card `data-label`s, re-measures layout and reconciles selection. Call after replacing markup in ways the observer cannot see. |

## Behavior

- **Layout:** the host is an inline-size container. The table gets `data-layout="cards"` when the host is narrower than
  480px or the table cannot fit (table width greater than host width + 1px); otherwise `data-layout="table"`. A
  `ResizeObserver` re-measures on resize.
- **Table semantics:** the table gets `role="table"`, row groups `role="rowgroup"`, rows `role="row"`, header cells
  `role="columnheader"` (or `rowheader` outside `<thead>`) with `scope`, and cells `role="cell"` when missing.
- **Accessible name:** uses an existing `aria-label` or `aria-labelledby`, else `<caption>` text, else the nearest
  heading (including a heading outside the grid under `[data-grid-root]`), and sets `aria-label`.
- **Card labels:** header texts (or `aria-label` on the header cell, falling back to the localized `select` label for
  the selection column) are written to each data cell's `data-label` for the card layout. Author-set `data-label`
  values are preserved; generated labels carry `data-label-auto` and refresh on `refresh()`.
- **Selection:** row checkboxes, the header select-all checkbox and the generated select bar stay in sync (checked,
  indeterminate, hidden when nothing is selectable). Clicking the padding of a selector cell toggles its checkbox. The
  table gets `.has-bulk-selection` while rows are selected. A polite live region (`.data-grid-status`) announces the
  selected count. User selection changes emit `wa-pcs-grid-selection-change`.
- **Busy:** `busy` sets `aria-busy="true"` on the table and sets `inert` (with `data-grid-inert`) on every `tbody`,
  the header select-all checkbox, an existing select bar and `.data-grid-batch-actions`. Focus inside a newly inert
  part is blurred. Releasing `busy` only removes the parts this component made inert, so externally inert subtrees stay
  untouched. Toolbar, pager and sort buttons stay usable; sort intent still emits while busy.
- **Sort intent:** clicking a `.sort-button` inside `th.sortable[data-col]` emits `wa-sort-change` with the next sort
  intent; the host owns server requests and the resulting markup.
- **Patching:** a scoped `MutationObserver` re-enhances added rows, replaced tables and changed header/role/label
  attributes. One grid never affects an unrelated table or a nested table. Two grids on one page keep independent
  state and share one adopted stylesheet per root.

## Events

| Event | Detail | When |
| --- | --- | --- |
| `wa-pcs-grid-selection-change` | `{ selectedIds: string[] }` | A user changes the selection. Programmatic `selectedIds` and `clearSelection()` do not emit. |
| `wa-sort-change` | `{ sort: { id: string; desc: boolean }[] }` | Sort intent from a sortable header. |

## Slots

A single default slot. All content stays in light DOM.

## CSS parts

None. The component has no shadow parts. Cell padding, borders, alignment, cards, `wa-stack`, `wa-gap-*`,
`wa-visually-hidden` and application overrides come from the host document's Core layers.

## Style delivery and the CSS cascade

Rules are authored as a Lit `css` template in `pcs-data-grid.styles.ts`, scoped under `:where(wa-pcs-data-grid)` and
placed inside `@layer wa-base`. In `connectedCallback` and after hydration, the component adopts one constructable
stylesheet per owning `Document` or `ShadowRoot` (reference-counted and released on last disconnect). There is no inline
`<style>` fallback and no Core CSS edit. Pre-upgrade tables use native table styles until upgrade; hosts may reserve
space or hide them with `:not(:defined)`.

Core's `native.css` styles `table`, `tbody tr`, `td` and `th` in `@layer wa-native`. For the grid cascade to work, the
outer `layer(webawesome)` wrapper some shells use must be unwrapped so top-level `wa-base` sits between `wa-native`
and `wa-utilities`:

```css
/* Before: */
@layer webawesome, layout, components, utils, app, theme;
@import url(".../styles/themes/default.css") layer(webawesome);
@import url(".../styles/webawesome.css") layer(webawesome);

/* After: */
@layer wa-native, wa-base, wa-utilities, wa-color-palette, wa-color-variant,
       wa-theme, wa-theme-dimension, wa-theme-overrides, layout, components, utils, app, theme;
@import url(".../styles/themes/default.css");
@import url(".../styles/webawesome.css");
```

Standard Core, Pages and Storefront use Core's top-level layers unchanged.

## Two grids, programmatic selection and late patches

```html
<wa-pcs-data-grid id="orders" label="Orders" size="m" density="compact" zebra>...</wa-pcs-data-grid>
<wa-pcs-data-grid id="customers" label="Customers" size="s">...</wa-pcs-data-grid>
<script type="module">
  const orders = document.getElementById('orders');
  orders.addEventListener('wa-pcs-grid-selection-change', event => {
    console.log('Selected:', event.detail.selectedIds);
  });
  orders.addEventListener('wa-sort-change', event => {
    console.log('Sort:', event.detail.sort); // [{ id: 'status', desc: false }]
  });

  // Restore selection after server-rendered rows are replaced:
  orders.selectedIds = ['1', '3'];
  orders.refresh();

  // Mark a request in flight:
  orders.busy = true;
  // ...new rows arrive...
  orders.busy = false;
</script>
```

## Localization

Uses PerunCS keys `select`, `selectAll`, `selectedCount` (`{value}` template), `noneSelected` and `sortBy`.

```html
<wa-pcs-data-grid lang="bg-BG" labels='{"selectAll":"Избери всички","selectedCount":"Избрани {value}"}'></wa-pcs-data-grid>
```

## Accessibility

- The table keeps its native/ARIA semantics when shown as cards, and each card cell shows its column label.
- The table is named from an explicit label, caption or nearest heading; select-all controls are hidden when no row is
  selectable and the empty select-all header cell is hidden only for rowless grids.
- Row checkboxes and the generated select-all checkbox have accessible names; count changes are announced politely.
- Busy grids mark rows and row actions inert and `aria-busy="true"`. Focus rings, 44px coarse-pointer targets,
  forced-colors support and logical properties follow Core tokens.
