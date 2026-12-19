---
title: Combobox
description: Searchable single or multiple select with a light-DOM option pipeline, form association, custom filtering, option creation and removable tags.
---

# Combobox (`wa-pcs-combobox`)

`wa-pcs-combobox` pairs a text field with a popup listbox. It reads native `<option>` children from light DOM, filters
them as the user types and submits through native forms. It is a form-associated custom element built on
`WebAwesomeFormAssociatedElement`.

## Usage

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@peruncs/webawesome@3.16.0-pcs.1/dist-cdn/styles/themes/default.css" />
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@peruncs/webawesome@3.16.0-pcs.1/dist-cdn/styles/webawesome.css" />
<script type="module" src="https://cdn.jsdelivr.net/npm/@peruncs/webawesome@3.16.0-pcs.1/dist-cdn/webawesome.loader.js"></script>

<form>
  <wa-pcs-combobox name="country" label="Country" value="BG" with-clear>
    <option value="BG">Bulgaria</option>
    <option value="DE">Germany</option>
    <option value="US">United States</option>
  </wa-pcs-combobox>
</form>
```

## Attributes and properties

| Attribute | Property | Type | Default | Notes |
| --- | --- | --- | --- | --- |
| `name` | `name` | `string \| null` | `null` | Form field name. Multiple values submit as repeated entries. |
| `value` | `value` / `defaultValue` | single: `string \| null`; multiple: `string[]` | `null` / `[]` | See [Values and form submission](#values-and-form-submission). |
| `label` | `label` | `string` | `''` | Or use the `label` slot. |
| `hint` | `hint` | `string` | `''` | Or use the `hint` slot. |
| `placeholder` | `placeholder` | `string` | `''` | Filter input placeholder. |
| `disabled` | `disabled` | `boolean` | `false` | Blocks focus, popup, selection and clear. |
| `required` | `required` | `boolean` | `false` | Required validation with localized message. |
| `multiple` | `multiple` | `boolean` | `false` | Enables tag selection; value becomes `string[]`. |
| `with-clear` | `withClear` | `boolean` | `false` | Shows the clear button. |
| `allow-custom-value` | `allowCustomValue` | `boolean` | `false` | Commits typed text that matches no option. |
| `allow-create` | `allowCreate` | `boolean` | `false` | Offers a create row and emits cancelable `wa-create`. |
| `pill` | `pill` | `boolean` | `false` | Pill-shaped control. |
| `open` | `open` | `boolean` | `false` | Reflected popup state. |
| `labels` | `labels` | `PcsLabels \| JSON string` | `{}` | Per-element label overrides. |
| `max-options-visible` | `maxOptionsVisible` | `number` | `3` | Maximum visible selected tags; `<= 0` unlimited; missing or `NaN` falls back to `3`. |
| `with-label` | `withLabel` | `boolean` | `false` | SSR hint only: tells server render to include the label slot. |
| `with-hint` | `withHint` | `boolean` | `false` | SSR hint only: tells server render to include the hint slot. |

### Presentation

| Attribute | Property | Values | Default |
| --- | --- | --- | --- |
| `size` | `size` | `xs`, `s`, `m`, `l`, `xl` | `m` |
| `appearance` | `appearance` | `outlined`, `filled`, `filled-outlined` | `outlined` |
| `placement` | `placement` | `bottom`, `top` | `bottom` |

### Properties and methods

| Member | Type | Description |
| --- | --- | --- |
| `inputValue` | `string` (read-only) | Current filter text. |
| `filter` | `((option: HTMLOptionElement, query: string) => boolean) \| null` (property only) | Custom filter. `query` is lower-cased and trimmed; return `true` to show the option. |
| `show()` | `Promise<void>` | Opens the listbox. |
| `hide()` | `Promise<void>` | Closes the listbox. |
| `focus(options?)` | `void` | Focuses the inner input. |
| `blur()` | `void` | Blurs the inner input. |
| `checkValidity()`, `reportValidity()`, `setCustomValidity()`, `getForm()`, `form`, `validity`, `validationMessage`, `willValidate` | standard form API | Inherited from the form-associated base class. |

## Values and form submission

- **Single mode:** `value` is a `string` or `null`. The HTML `value` attribute supplies the default and reset value.
  If the `value` attribute is omitted, `<option selected>` supplies the default.
- **Multiple mode:** `value` is an array of strings. The HTML `value` attribute is ignored. `<option selected>` supplies
  declarative defaults and reset state. A JavaScript array assignment, including `[]` before upgrade, owns the live
  selection and overrides declarative defaults. Commas and spaces inside option IDs are preserved because values are
  submitted as repeated `name` entries in `FormData` (`formData.getAll(name)`).
- Programmatic assignments emit no events. Each user commit emits one bubbling, composed `input` followed by one
  `change`. Removing the last tag in multiple mode emits `input` and `change` only.

## Events

| Event | Detail | When |
| --- | --- | --- |
| `input` | none | User commits a value (option pick, tag removal, clear, custom value, created option). |
| `change` | none | Always follows `input` for a user commit. |
| `wa-show` | none | Popup opens. |
| `wa-hide` | none | Popup closes. |
| `wa-create` | `{ inputValue: string }` | Cancelable. Emitted before creating an option from typed text. Call `preventDefault()` to stop creation. |
| `wa-clear` | none | Clear button activated. Detail-free. Not emitted when removing one tag. |
| `wa-invalid` | none | Validity check failed. |
| `focus`, `blur` | none | Control focus changes. |

## Slots

| Slot | Description |
| --- | --- |
| _(default)_ | Native `<option>` children. `value`, text, `disabled`, `selected` and `hidden` are honored. |
| `label` | Label content instead of the `label` attribute. |
| `hint` | Hint content instead of the `hint` attribute. |
| `start` | Content at the start of the control (for example an icon). |
| `end` | Content at the end of the control. |
| `clear-icon` | Custom clear icon. |
| `expand-icon` | Custom expand icon. |

## CSS parts

`form-control`, `form-control-label`, `form-control-input`, `combobox`, `input-wrapper`, `start`, `end`, `tags`,
`display-input`, `input`, `clear-button`, `expand-icon`, `listbox`, `no-results`, `create-option`, `hint`.

`input-wrapper` is an alias of `combobox`, and `input` is an alias of `display-input`.

## Option state

- `option[disabled]` blocks selection and keyboard navigation.
- Author-set `option[hidden]` stays hidden. Filtering hides non-matching options internally with a
  `data-pcs-filtered` attribute, so author `hidden` is not overwritten.
- The component observes light-DOM option additions, removals and `value`, `disabled`, `selected`, `hidden` and text
  changes. Options rendered by a later patch are picked up automatically.

## Keyboard behavior

| Key | Action |
| --- | --- |
| `ArrowDown` / `ArrowUp` | Open when closed; otherwise move the active option. |
| `Home` / `End` | First / last navigable option. |
| `Enter` | Select the active option, create a custom value (when allowed) or confirm creation (when allowed). |
| `Space` | Toggle the active option in multiple mode. |
| `Escape` | Close and return focus to the input. |
| `Tab` | Close the listbox. |
| `Backspace` | In multiple mode with an empty filter, remove the last tag. |

The active option is announced with `aria-activedescendant` (or `ariaActiveDescendantElement` when available). Results
and selection changes are announced in a polite live region. On coarse pointers, short lists (12 options or fewer)
suppress the on-screen keyboard unless custom values or creation are enabled.

## Filtering, custom values and creation

- Default filtering matches an option's label or text content, case-insensitively. Set the `filter` property to
  replace it.
- `allow-custom-value` commits typed text on `Enter` when no option matches. It emits no `wa-create` event.
- `allow-create` shows a create row (`create-option` part) when the query has no exact match. Confirming emits
  cancelable `wa-create`; when not prevented, the component appends a new `<option>` to light DOM, selects it and emits
  `input` then `change`.
- With no matches and no creation, a `no-results` row appears and the live region announces `noResultsAnnouncement`.

## Localization

Uses Core keys `noResults`, `createOption`, `clearEntry`, and PerunCS keys `searchOptions`, `removeTag`, `oneItemSelected`,
`itemsSelected`, `oneResult`, `results`, `noResultsAnnouncement`, `required`. Bulgarian is built in.

```html
<wa-pcs-combobox name="country" label="Държава" lang="bg-BG" value="BG" with-clear>
  <option value="BG">България</option>
</wa-pcs-combobox>
```

## Late insertion and replaced options

```html
<wa-pcs-combobox id="city" name="city" label="City" multiple allow-create></wa-pcs-combobox>
<script type="module">
  const city = document.getElementById('city');
  city.addEventListener('wa-create', event => {
    // Validate the new value before allowing the option to be created.
    if (event.detail.inputValue.length < 2) event.preventDefault();
  });
  city.innerHTML = '<option value="Sofia">Sofia</option><option value="Plovdiv" selected>Plovdiv</option>';
</script>
```

## Accessibility

- The inner input has `role="combobox"`, `aria-haspopup="listbox"`, `aria-expanded` and `aria-controls`.
- The listbox has `role="listbox"` and `aria-multiselectable` in multiple mode; options get `role="option"` and
  `aria-selected`.
- The tag remove button uses the localized `removeTag` template; the overflow tag shows `+N`.
- Label click focuses the input; the control has a visible focus ring and forced-colors support.
