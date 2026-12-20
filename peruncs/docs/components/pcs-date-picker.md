---
title: Date picker
description: Inline calendar for one day or a range of days, with day, month and year views, locale week starts and full keyboard support.
---

# Date picker (`wa-pcs-date-picker`)

A calendar that is always visible. It is not a form control. Use [`<wa-pcs-date-input>`](../pcs-date-input/) for a form
field with a popup calendar.

<!-- demo: date-picker -->

## Values

`value` is an ISO day such as `2026-10-10`. With `range` it is two days with a slash, such as `2026-10-10/2026-10-14`.
It is empty when nothing is selected. `from` and `to` give the two days. Setting `value` in JavaScript emits no events.

## Choosing a range

The first click starts the range and the second one ends it, in any order. The days between follow the pointer. Until
the second click `value` stays as it was: empty, or the range that was selected before.

A started range is dropped when the focus leaves the calendar, or when its first day becomes unavailable. The next click
then starts a new range.

## Unavailable days

Days before `min`, after `max` or refused by `isDateDisabled` cannot be chosen. In a range this counts for the first and
the last day. The limits may change at any time. Assign a new `isDateDisabled` function to show other days as unavailable.

```html
<wa-pcs-date-picker id="calendar" range></wa-pcs-date-picker>
<script type="module">
  const calendar = document.getElementById('calendar');
  calendar.isDateDisabled = day => day === '2026-10-12';
  calendar.addEventListener('change', () => console.log(calendar.from, calendar.to));
</script>
```

## Language

Month names, weekday names and the first day of the week follow `locale`, or the language of the page without it. In a
right-to-left page the calendar and its arrow keys are mirrored.

## Keyboard

| Key                  | Days                              | Months               | Years               |
| -------------------- | --------------------------------- | -------------------- | ------------------- |
| Arrow keys           | One day or one week               | One month or one row | One year or one row |
| `Home`, `End`        | Start or end of the week          | January or December  |                     |
| `PageUp`, `PageDown` | One month; with `Shift`, one year | One year             | Ten years           |
| `Enter`, `Space`     | Choose the day                    | Open the month       | Open the year       |

The title button above the days opens the months, and then the years. The calendar has the
years 1000 to 9999. `Home` and `End` go to the first and last day of the week that can be chosen.

## Accessibility

The days are a grid with one tab stop. Each day has its full date as name. The start of a range and every selection are
announced.
