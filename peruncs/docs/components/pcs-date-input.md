---
title: Date input
description: Form field for a date, a date with time or a range of dates, with free typing, a popup calendar and quick ranges.
---

# Date input (`wa-pcs-date-input`)

A form field for a date. The user types or pastes it, or picks it from a popup
[calendar](../pcs-date-picker/). For one plain date, Core's `<wa-input type="date">` with the browser's own calendar can be
enough.

<!-- demo: date-input -->

## Values

| Attributes        | Submitted value                                        |
| ----------------- | ------------------------------------------------------ |
| none              | `2026-10-10`                                           |
| `mode="datetime"` | `2026-10-10T14:30`, the local time without a time zone |
| `range`           | `2026-10-10/2026-10-14`, always without times          |

An empty field submits nothing. Setting `value` in JavaScript emits no events. A change by the user emits one `input` and
then one `change`, after the form value is updated. The `value` attribute gives the initial and reset value.

## Typing

The field reads ISO dates and dates in the order of the language, such as `10.10.2026` or `10/10/2026`. A time can follow
the date. A range is two dates with a dash between spaces, or with a slash for ISO dates.

`Enter` or leaving the field commits the text. Text that is no valid date keeps the last value, stays in the field and
makes it invalid with a message. `Escape` brings the last value back. While the user types, the last value still counts,
so the form submits typed text only after it is committed.

## Limits

`min`, `max` and `isDateDisabled` apply to typed dates and to the calendar.

```js
field.isDateDisabled = day => holidays.has(day); // day is an ISO day such as 2026-12-25
```

## Time

With `mode="datetime"` the popup has an hour and a minute field. `minutes-step` sets the step of the minutes, from 1 to 30. `hour-cycle` is `12`, `24` or `locale`.

## Quick ranges

With `range`, the `presets` attribute shows a list of common ranges, such as the last 7 days. Set `customPresets` to show
your own:

```html
<wa-pcs-date-input id="stay" name="stay" label="Stay" range></wa-pcs-date-input>
<script type="module">
  document.getElementById('stay').customPresets = [
    { label: 'Weekend', from: '2026-10-10', to: '2026-10-11' },
    { label: 'Long weekend', from: '2026-10-10', to: '2026-10-12' },
  ];
</script>
```

## Keyboard

| Key                                    | Action                                   |
| -------------------------------------- | ---------------------------------------- |
| `ArrowDown` in the field               | Commit the text and open the calendar.   |
| `Enter` in the field                   | Commit the text.                         |
| `Escape`                               | Close the popup, or drop the typed text. |
| `ArrowUp`, `ArrowDown` in a time field | Change the hour or minute by one step.   |

The keys of the calendar are on the [date picker page](../pcs-date-picker/#keyboard).

## Accessibility

The popup is a dialog with a name, and closing it returns the focus to the field. A range shows two months side by side
when the window is at least `60em` wide, and one month otherwise. Keys that belong to an input method, such as the `Enter`
that confirms Japanese text, do nothing else.
