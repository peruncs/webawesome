---
title: Date picker
description: Inline calendar for picking one date or a date range with day, month and decade views, locale week starts, keyboard navigation, RTL and announcements.
---

# Date picker (`wa-pcs-date-picker`)

`wa-pcs-date-picker` is an inline, non-form calendar element. It owns day, month and decade navigation, locale week
starts, arrow-key movement, RTL behavior, roving focus and announcements. It has no popup, time selector, presets or
content slots. Use `wa-pcs-date-input` for a form field with a popup calendar.

## Usage

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@peruncs/webawesome@3.16.0-pcs.1/dist-cdn/styles/themes/default.css" />
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@peruncs/webawesome@3.16.0-pcs.1/dist-cdn/styles/webawesome.css" />
<script type="module" src="https://cdn.jsdelivr.net/npm/@peruncs/webawesome@3.16.0-pcs.1/dist-cdn/webawesome.loader.js"></script>

<wa-pcs-date-picker value="2026-10-10"></wa-pcs-date-picker>
<wa-pcs-date-picker range value="2026-10-10/2026-10-14" min="2026-10-01" max="2026-10-31"></wa-pcs-date-picker>
```

## Attributes and properties

| Attribute | Property | Type | Default | Notes |
| --- | --- | --- | --- | --- |
| `value` | `value` | `string` | `''` | Single: `yyyy-MM-dd`. Range: `yyyy-MM-dd/yyyy-MM-dd` or empty until both ends exist. Programmatic assignment emits no events. |
| `range` | `range` | `boolean` | `false` | Selects a range instead of one day. |
| `min` | `min` | `string` | `''` | Earliest selectable ISO day. Earlier days are unavailable. |
| `max` | `max` | `string` | `''` | Latest selectable ISO day. Later days are unavailable. |
| `disabled` | `disabled` | `boolean` | `false` | Disables all interactions. |
| `locale` | `locale` | `string` | active language | Formats month/weekday names and selects the first day of the week. |
| `labels` | `labels` | `PcsLabels \| JSON string` | `{}` | Per-element label overrides. |
| — | `from` | `string` (read-only) | `''` | First day of the range, or the selected day in single mode. |
| — | `to` | `string` (read-only) | `''` | Last day of the range, or empty in single mode. |
| — | `isDateDisabled` | `(isoDay: string) => boolean` (property only) | — | Marks individual days unavailable. |
| — | `months` | `number` (property only) | `1` | Days-view months side by side, clamped to `1` or `2`. `wa-pcs-date-input` uses `2` for wide range popups. |

### Methods

| Method | Description |
| --- | --- |
| `focus(options?)` | Focuses the current day cell (or the current month/year cell in those views). |
| `focusDay(isoDay)` | Moves roving focus to an ISO day, opens the day view and focuses it. Emits `wa-focus-day` once focus lands. |

## Behavior

- **Views:** day view, month view and decade/view-years navigation. The title button opens the next view;
  previous/next buttons step by month, year or decade.
- **Week start and names:** computed from `locale` with `Intl`; weekday headers and month names are localized.
- **Unavailable days:** days before `min`, after `max`, or rejected by `isDateDisabled` are marked
  `aria-disabled="true"`, cannot be selected and are skipped by keyboard navigation.
- **Range selection:** the first click starts a pending range and announces `rangeStart`; hovering previews the
  pending endpoint. The second click completes the range, swapping endpoints when the second click is earlier. Equal
  days are allowed. Pending selection clears when focus leaves the calendar.
- **RTL:** arrow left/right are swapped when the active direction is RTL.
- **Programmatic updates:** assigning `value` updates the calendar and emits no events.

## Events

| Event | Detail | When |
| --- | --- | --- |
| `input` | none | A complete user selection is made, before `change`. |
| `change` | none | A complete user selection is made. |
| `wa-focus-day` | `{ date: Date }` | A day cell receives focus. `detail.date` is a JavaScript `Date` at UTC midnight; read UTC fields to get the ISO day. |

## Slots

None. The calendar is self-contained.

## CSS parts

`calendar`, `navigation`, `month`, `weekdays`, `day`.

## Keyboard behavior

| Key | Action (day view) |
| --- | --- |
| Arrow keys | Move one day or one week; in RTL, left/right swap. |
| `Home` / `End` | First / last day of the week. |
| `PageUp` / `PageDown` | Previous / next month. |
| `Shift` + `PageUp` / `PageDown` | Previous / next year. |
| `Enter` / `Space` | Select the focused day (or complete the range). |

Month and year views have equivalent arrow, `Home`, `End`, `PageUp` and `PageDown` movement.

## Localization

Uses Core keys `chooseDate`, `datePickerKeyboardHelp`, `previousMonth`, `nextMonth`, `previousYear`, `nextYear`,
`previousDecade`, `nextDecade`, `today`, `time`, `hour`, `minute`, `startDate`, `endDate`, `incompleteDate`, and
PerunCS keys `viewTitle`, `rangeStart`, and others. Month names, weekday names and long date labels come from `Intl`.

```html
<wa-pcs-date-picker lang="bg-BG" value="2026-10-10" labels='{"viewTitle":"Смени изгледа: {value}"}'></wa-pcs-date-picker>
```

## Late insertion and programmatic focus

```html
<wa-pcs-date-picker id="calendar" range></wa-pcs-date-picker>
<script type="module">
  const calendar = document.getElementById('calendar');
  calendar.addEventListener('change', () => {
    console.log(calendar.from, calendar.to, calendar.value);
  });
  calendar.isDateDisabled = iso => iso === '2026-10-12';
  calendar.focusDay('2026-10-10');
</script>
```

## Accessibility

- The calendar wrapper has `role="group"` and a localized accessible name; months are `role="grid"` with weekday
  `role="columnheader"` cells and day `role="gridcell"` cells.
- Day cells have a localized full-date `aria-label`, `aria-selected`, `aria-disabled`, and `aria-current="date"` for
  today. Roving `tabindex` keeps one cell tabbable.
- A polite live region announces pending range starts and selections. The focus ring and forced-colors styles use Core
  tokens. Coarse pointers get larger day targets.
