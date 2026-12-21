---
title: Data grid
description: Responsive table that shows as cards when it is narrow, with row selection, sort events and a busy lock.
---

# Data grid (`wa-pcs-data-grid`)

`wa-pcs-data-grid` wraps one server-rendered `<table>`. The table and its controls stay in the light DOM. The element
adds table semantics, an accessible name, card labels, a table or card layout, row selection, sort intent and a busy
lock. It does not query data, call the server or render rows.

<!-- demo: data-grid -->

## Markup contract

The grid reads the first `<table>` child. Only the hooks below are public. Other class names and attributes in your
markup have no meaning for the grid.

| Hook                              | Where                       | Meaning                                                                 |
| --------------------------------- | --------------------------- | ----------------------------------------------------------------------- |
| `selectable`                      | Host                        | Turns on row selection.                                                 |
| `data-row-id`                     | Body `<tr>`                 | The row ID in `selectedIds`, and how focus finds its row after busy.    |
| `<wa-checkbox>` in the first cell | Header row and body rows    | Select-all and row checkbox, read only when the grid is `selectable`.   |
| `aria-sort` and `data-col`        | Header `<th>` with a button | A sortable column and its ID. `aria-sort` shows the current direction.  |
| `data-row-actions`                | Header and body cells       | The cell with row actions.                                              |
| `data-grid-actions`               | Child of the host           | Actions for the selected rows. They show while a row is selected.       |
| `data-grid-sort`                  | Child of the host           | Sort control for the card layout, where header buttons are not visible. |
| `data-label`                      | Body cells                  | Optional card label. Without it the column header text is used.         |

Use Core's `wa-text-end` for numeric columns. Use a `<td colspan>` row for an empty state. A row with fewer or more cells
than the header gets no card labels, so give its cells a `data-label` when they need one. Put a toolbar form and a
pager next to the grid, not in it, so forms do not nest. Put each table in its own grid.

Do not put a display utility such as `wa-cluster` on `data-grid-actions` or `data-grid-sort`. Core utilities win over
the grid styles, so the element would always show. Put the utility on a child.

The grid's styles arrive with its module, which the autoloader loads after the page is shown. Hide those two children
until then in the page's own stylesheet, the way Core hides other undefined elements:

```css
wa-pcs-data-grid:not(:defined) > :is([data-grid-actions], [data-grid-sort]) {
  display: none;
}
```

The element writes `role`, `scope`, `aria-label`, `aria-busy`, `inert`, `data-label` and `data-selected` to the table.
It also adds a select bar when the grid is `selectable`. Attributes that it creates for its own
use, such as `data-grid-generated`, `data-grid-inert`, `data-label-auto` and `data-name-auto`, are not public.

## Behavior

- **Layout:** cards show when the host is narrower than 480px or when the table is wider than the host.
- **Accessible name:** the grid keeps an existing `aria-label` or `aria-labelledby`. Otherwise it uses the caption or
  the nearest heading before the grid, and follows changes of the caption. A changed heading counts after the next change
  of the table or a `refresh()`.
- **Selection:** all selection state comes from the row checkboxes. Unknown IDs and disabled rows are ignored when you
  assign `selectedIds`. A click on the padding around a row checkbox toggles it.
- **Checkbox properties:** writing `checked` or `disabled` as a property on a `<wa-checkbox>` changes no markup, so the
  grid cannot see it. Assign `selectedIds` instead, or call `refresh()` after the write.
- **Form reset:** the grid follows a form reset without emitting an event.
- **Busy:** the table bodies, the select-all controls and `data-grid-actions` become inert. Focus returns to the same
  control afterwards when nothing else took it: the same row by `data-row-id`, and the same action by `id`, `name`,
  `data-action` and `data-value`, or by its label when it has none of them. A control in a row without `data-row-id`
  does not get focus back. Sort buttons keep working. Parts that were already inert stay inert.
- **Sort:** a click on the button in a sortable header emits the next sort intent. The host sorts the data and renders
  the new `aria-sort` value.
- **Patching:** the grid follows replaced rows, replaced tables and changed header text. When new rows have other
  checkboxes, the selection is what those checkboxes say. Assign `selectedIds` to restore an earlier selection.

## Events

```html
<wa-pcs-data-grid id="customers" selectable>...</wa-pcs-data-grid>
<script type="module">
  const customers = document.getElementById('customers');
  customers.addEventListener('wa-pcs-grid-selection-change', event => console.log(event.detail.selectedIds));
  customers.addEventListener('wa-sort-change', event => console.log(event.detail.sort)); // [{ id: 'name', desc: false }]
</script>
```

## Styles and cascade layers

The table is in the page, so the grid adds its styles to the document, or to the shadow root that holds it. They are in
Core's `wa-base` layer: after Core's table styles and before its utilities.

This works with Core's styles as they are. If your page imports them into a layer of its own, the order breaks. Import
them without `layer()` and name Core's layers in your list:

```css
@layer wa-native, wa-base, wa-utilities, wa-color-palette, wa-color-variant,
       wa-theme, wa-theme-dimension, wa-theme-overrides, layout, components, utils, app, theme;
@import url('.../styles/themes/default.css');
@import url('.../styles/webawesome.css');
```

## Accessibility

- The table keeps its semantics when it shows as cards, and each card cell shows its column label.
- The select-all controls are hidden when no row can be selected.
- Give every checkbox an accessible name. The selected count is announced politely after a user change.
- A busy grid has `aria-busy`, and its locked parts cannot have the focus.
