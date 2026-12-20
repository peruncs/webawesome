---
title: Combobox
description: Searchable single or multiple select over native option elements, with custom filtering, free text and option creation.
---

# Combobox (`wa-pcs-combobox`)

A text field with a list of options. It reads native `<option>` children, filters them while the user types and submits
with native forms. Use Core's `<wa-select>` when the user does not need to search.

<!-- demo: combobox -->

## Values and forms

- **One value:** `value` is a string or `null`. The `value` attribute gives the initial and reset value. Without it, an
  `<option selected>` does.
- **Several values:** with `multiple`, `value` is an array of strings and `<option selected>` gives the initial and reset
  values. The form gets one entry for each value, so values can contain commas and spaces. Read them with
  `formData.getAll(name)`.
- **No value:** an `<option value="">` is the placeholder of the field, as in a native `<select>`. The empty string is then
  a value that the form submits and that `required` refuses. Without such an option, an empty `value` becomes `null` and
  the form gets nothing.
- Setting `value` in JavaScript emits no events. A change by the user emits one `input` and then one `change`, after the
  form value is updated. Choosing the same value again emits nothing.

## Options

The combobox follows options that are added, removed or changed later. A `disabled` option cannot be chosen, and an
option with `hidden` stays hidden. Give each option its own value. When several have the same one, only the first of them
counts and the others are not shown.

```html
<wa-pcs-combobox id="city" name="city" label="City" multiple></wa-pcs-combobox>
<script type="module">
  document.getElementById('city').innerHTML =
    '<option value="sofia" selected>Sofia</option><option value="plovdiv">Plovdiv</option>';
</script>
```

## Filtering

The list shows the options whose text contains the typed text. Upper and lower case are the same. Set `filter` for
another rule:

```js
combobox.filter = (option, query) => option.value.toLowerCase().startsWith(query);
```

The function runs again when the text, the options or `filter` change. When its rule depends on something else, assign a
new function.

## Free text and new options

- `allow-custom-value` accepts typed text that matches no option as the value. The options do not change.
- `allow-create` adds a "Create" row to the list when no option has exactly the typed text as label or value. Choosing it emits `wa-create`,
  and then adds an `<option>` and selects it. Call `preventDefault()` on the event to stop this.

```js
combobox.addEventListener('wa-create', event => {
  if (event.detail.inputValue.length < 2) event.preventDefault();
});
```

## Keyboard

| Key                    | Action                                                                                |
| ---------------------- | ------------------------------------------------------------------------------------- |
| `ArrowDown`, `ArrowUp` | Open the list, or move to the next or previous row. The "Create" row is the last one. |
| `Home`, `End`          | Move to the first or last row.                                                        |
| `Enter`                | Choose the active row. With `multiple`, choosing a selected option removes it.        |
| `Escape`               | Close the list and drop the typed text.                                               |
| `Tab`                  | Close the list and move on.                                                           |
| `Backspace`            | With `multiple` and no typed text, remove the last tag.                               |

`Space` types a space. Keys that belong to an input method, such as the `Enter` that confirms Japanese text, choose
nothing.

## Accessibility

The input has the `combobox` role and names the active option to screen readers. The number of results is announced.
