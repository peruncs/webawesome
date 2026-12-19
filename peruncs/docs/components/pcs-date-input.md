---
title: Date input
description: Form-associated date, date-time and date-range field with free-text editing, a popup calendar, optional time controls and quick range presets.
---

# Date input (`wa-pcs-date-input`)

`wa-pcs-date-input` is a form-associated free-text field built on `WebAwesomeFormAssociatedElement`. It composes
`wa-popup`, `wa-pcs-date-picker`, optional time controls and optional quick ranges. Users can type or paste dates and
ranges, or pick from the popup calendar. It does not use segmented editing.

## Usage

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@peruncs/webawesome@3.16.0-pcs.1/dist-cdn/styles/themes/default.css" />
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@peruncs/webawesome@3.16.0-pcs.1/dist-cdn/styles/webawesome.css" />
<script type="module" src="https://cdn.jsdelivr.net/npm/@peruncs/webawesome@3.16.0-pcs.1/dist-cdn/webawesome.loader.js"></script>

<form>
  <wa-pcs-date-input name="day" label="Day" value="2026-10-10" with-clear></wa-pcs-date-input>
  <wa-pcs-date-input name="meeting" label="Meeting" mode="datetime" minutes-step="15" hour-cycle="locale"></wa-pcs-date-input>
  <wa-pcs-date-input name="stay" label="Stay" range presets value="2026-10-10/2026-10-14"></wa-pcs-date-input>
</form>
```

## Modes and wire formats

| Mode / flag | Submitted value | Invariant |
| --- | --- | --- |
| `mode="date"` (default) | `2026-10-10` | Calendar day, independent of time zone. |
| `mode="datetime"` | `2026-10-10T14:30` | Local wall time, no UTC or offset conversion. |
| `range` (boolean) | `2026-10-10/2026-10-14` | Forces date-only even when `mode="datetime"` is set; any time suffix is ignored; endpoints are ordered; equal days are allowed. |

An empty field has value `''` and submits nothing.

## Attributes and properties

| Attribute | Property | Type | Default | Notes |
| --- | --- | --- | --- | --- |
| `name` | `name` | `string \| null` | `null` | Form field name. |
| `value` | `value` | `string` | `''` | Sets the committed and reset value. Programmatic assignment emits no events. |
| `label` | `label` | `string` | `''` | Or use the `label` slot. |
| `hint` | `hint` | `string` | `''` | Or use the `hint` slot. |
| `placeholder` | `placeholder` | `string` | locale pattern | Placeholder text. |
| `disabled` | `disabled` | `boolean` | `false` | Disables the field and popup. |
| `readonly` | `readOnly` | `boolean` | `false` | Blocks text edits, popup opening and validation reporting. |
| `required` | `required` | `boolean` | `false` | Required validation. |
| `with-clear` | `withClear` | `boolean` | `false` | Shows the clear button. |
| `open` | `open` | `boolean` | `false` | Reflected popup state. |
| `mode` | `mode` | `'date' \| 'datetime'` | `'date'` | Value mode. |
| `range` | `range` | `boolean` | `false` | Range selection; forces date-only output. |
| `presets` | `presets` | `boolean` | `false` | Enables built-in quick ranges in range mode. |
| `min` | `min` | `string` | `''` | Earliest selectable date or date-time. |
| `max` | `max` | `string` | `''` | Latest selectable date or date-time. |
| `locale` | `locale` | `string` | active language | Formats and parses typed text and calendar labels. |
| `labels` | `labels` | `PcsLabels \| JSON string` | `{}` | Per-element label overrides. |
| `minutes-step` | `minutesStep` | `number` | `1` | Integer clamped to `1..30`; non-numeric or empty becomes `1`. |
| `hour-cycle` | `hourCycle` | `'12' \| '24' \| 'locale'` | `'locale'` | Empty or unknown values become `'locale'`. |
| `size` | `size` | `xs`, `s`, `m`, `l`, `xl` | `m` | Control size. |
| `appearance` | `appearance` | `outlined`, `filled`, `filled-outlined` | `outlined` | Visual appearance. |
| `pill` | `pill` | `boolean` | `false` | Pill-shaped control. |
| — | `from` | `string` (read-only) | `''` | First day of the range, or selected day. |
| — | `to` | `string` (read-only) | `''` | Last day of the range. |
| — | `isDateDisabled` | `(isoDay: string) => boolean` (property only) | — | Blocks individual ISO days. |
| — | `customPresets` | `readonly PcsDatePreset[]` (property only) | — | `{ label, from, to }` entries; when non-empty replaces built-in presets in range mode. |

### Methods

`focus(options?)`, `blur()`, `show()`, `hide()`, plus the standard form methods (`checkValidity()`,
`reportValidity()`, `setCustomValidity()`, `getForm()`, `form`, `validity`, `validationMessage`).

### Exported types

`PcsDatePreset` (`{ label: string; from: string; to: string }`), `PcsDateInputMode` (`'date' | 'datetime'`) and
`PcsHourCycle` (`'12' | '24' | 'locale'`) are exported from the component module.

## Events

| Event | Detail | When |
| --- | --- | --- |
| `input` | none | The user commits a new value. |
| `change` | none | Follows `input` for the same commit. |
| `wa-show` | none | Popup opens. |
| `wa-hide` | none | Popup closes. |
| `wa-clear` | none | Clear button activated. Detail-free. |
| `wa-focus-day` | `{ date: Date }` | Passed through once from the inner calendar. |
| `wa-invalid` | none | Validity check failed. |
| `focus`, `blur` | none | Focus changes on the field. |

Inner calendar `input` and `change` events are contained. The field emits exactly one `input` and one `change` per
committed change. Programmatic value assignments emit no events.

## Slots

`label`, `hint`, `start`, `end`.

## CSS parts

`form-control`, `form-control-label`, `form-control-input`, `control`, `input-wrapper`, `start`, `end`,
`display-input`, `input`, `clear-button`, `toggle-button`, `popup`, `presets`, `calendar`, `time`, `hint`.

`input-wrapper` is an alias of `control`; `input` is an alias of `display-input`.

## Editing, validation and popup behavior

- **Typing and pasting:** accepts ISO dates, locale-ordered numeric dates (for example `10/10/2026` or `10.10.2026`),
  date-time text (`2026-10-10 14:30` or `2026-10-10T14:30`) and ranges. Ranges accept spaced dashes, en/em dashes, or
  the ISO `from/to` form. Parsed ranges with reversed endpoints are invalid.
- **Commit:** `Enter`, blur, choosing a day, choosing a preset or choosing a time commits a complete valid value.
  Incomplete edits (for example one range endpoint) never commit and never submit a partial range.
- **Escape:** closes the popup and restores the last committed text.
- **Invalid input:** shows localized validation messages (`invalid`, `missing`, `before`, `after`, `unavailable`);
  fields stay invalid until a valid value is entered.
- **Bounds:** `min`, `max` and `isDateDisabled` mark days unavailable in the calendar and validate typed values.
- **Time controls:** in `datetime` mode the popup shows hour and minute fields with stepper buttons. Steps snap to
  `minutes-step`; the clock follows `hour-cycle` (12/24 hour or locale). ArrowUp/ArrowDown in a time field step it;
  `Enter` commits it.
- **Presets:** in range mode with `presets`, built-in ranges are Today, Yesterday, Last 7 days, Last 30 days, This
  month, Last month, Next 7 days and Next 30 days. `customPresets` replaces them.
- **Wide range popups:** range mode shows two months side by side when the viewport is at least `44em` wide; narrow
  layouts show one month.
- **Reset:** form reset restores the `value` attribute or initial value silently.
- **Focus return:** closing the popup returns focus to the input.

## Keyboard behavior

| Key | Action |
| --- | --- |
| `ArrowDown` on the input | Commit a pending draft and open the popup focused on the calendar. |
| `Enter` on the input | Commit the typed draft. |
| `Escape` | Close the popup or clear a draft and restore the last committed text. |
| Arrow keys, `Home`, `End`, `PageUp`, `PageDown` | Move within the calendar (see `wa-pcs-date-picker`). |
| `ArrowUp` / `ArrowDown` in a time field | Step the hour or minute. |

## Localization

Reuses Core keys `chooseDate`, `datePickerKeyboardHelp`, `previousMonth`, `nextMonth`, `previousYear`, `nextYear`,
`previousDecade`, `nextDecade`, `today`, `time`, `hour`, `minute`, `clearEntry`, `startDate`, `endDate`,
`incompleteDate`, and defines `done`, `quickRanges`, `presets.*`, `patternYear`, `patternMonth`, `patternDay`,
`patternHour`, `patternMinute`, `viewTitle`, `rangeStart`, `invalid`, `missing`, `unavailable`, `before`, `after`,
`increaseHour`, `decreaseHour`, `increaseMinute`, `decreaseMinute`, `period`.

```html
<wa-pcs-date-input name="day" lang="bg-BG" label="Дата" value="2026-10-10" with-clear></wa-pcs-date-input>
```

## Late insertion and interception

```html
<form id="booking">
  <wa-pcs-date-input name="stay" label="Stay" range presets></wa-pcs-date-input>
</form>
<script type="module">
  const field = document.querySelector('wa-pcs-date-input');
  field.customPresets = [
    { label: 'Weekend', from: '2026-10-10', to: '2026-10-11' },
    { label: 'Long weekend', from: '2026-10-10', to: '2026-10-12' },
  ];
  field.addEventListener('change', () => {
    const data = new FormData(document.getElementById('booking'));
    console.log(data.get('stay')); // e.g. 2026-10-10/2026-10-14
  });
</script>
```

## Accessibility

- The visible input is a combobox with `aria-haspopup="dialog"`, `aria-expanded` and `aria-invalid` when invalid.
- The popup panel is `role="dialog"` with a localized name; the toggle button exposes `aria-expanded` and
  `aria-controls`.
- The inner calendar keeps its grid semantics and live announcements. Validation messages are linked with
  `aria-describedby`.
- Time controls are a labeled group with per-field accessible names and steppers. All controls use Core focus rings,
  forced-colors styles and 44px coarse-pointer targets.
