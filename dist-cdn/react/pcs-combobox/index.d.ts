import Component from '../../components/pcs-combobox/pcs-combobox.js';
import { type EventName } from '@lit/react';
import type { WaClearEvent, WaCreateEvent, WaHideEvent, WaInvalidEvent, WaShowEvent } from '../../events/events.js';
export type { WaClearEvent, WaCreateEvent, WaHideEvent, WaInvalidEvent, WaShowEvent } from '../../events/events.js';
/**
 * @summary Comboboxes pair a text field with a popup listbox, so users can filter and pick one or more options. They can
 *  also accept text that matches no option, or create a new option from it.
 * @documentation https://peruncs.github.io/webawesome/components/pcs-combobox/
 * @status experimental
 * @since 1.0
 *
 * @dependency wa-icon
 * @dependency wa-popup
 * @dependency wa-tag
 *
 * @slot - Native `<option>` elements. Each option may set `value`, `label`, text, `disabled`, `selected` and `hidden`.
 * @slot label - The combobox's label. Alternatively, you can use the `label` attribute.
 * @slot hint - Text that describes how to use the combobox. Alternatively, you can use the `hint` attribute.
 * @slot start - An element, such as `<wa-icon>`, placed at the start of the control.
 * @slot end - An element, such as `<wa-icon>`, placed at the end of the control.
 * @slot clear-icon - An icon to use in lieu of the default clear icon.
 * @slot expand-icon - An icon to use in lieu of the default expand icon.
 *
 * @event blur - Emitted when the control loses focus.
 * @event change - Emitted when the user commits a new value, after `input`.
 * @event focus - Emitted when the control gains focus.
 * @event input - Emitted when the user commits a new value, including removed tags and created options. Text typed to
 *  filter the options emits nothing.
 * @event wa-clear - Emitted when the clear button is activated.
 * @event {{ inputValue: string }} wa-create - Emitted before an option is created from the typed text. Call
 *  `event.preventDefault()` to create nothing.
 * @event wa-hide - Emitted when the listbox is about to close. Cancelable, except when the control is disabled.
 * @event wa-invalid - Emitted when the form control has been checked for validity and its constraints aren't satisfied.
 * @event wa-show - Emitted when the listbox is about to open. Cancelable.
 *
 * @csspart form-control - The form control that wraps the label, control and hint.
 * @csspart form-control-label - The label.
 * @csspart form-control-input - The control's wrapper.
 * @csspart combobox - The bordered box that holds the tags, the input, the buttons and the slots.
 * @csspart input-wrapper - The same box, under the name that Core's inputs use.
 * @csspart start - The container that wraps the `start` slot.
 * @csspart end - The container that wraps the `end` slot.
 * @csspart tags - The container that holds the tags of the selected options.
 * @csspart tag - A tag, a `<wa-tag>`.
 * @csspart tag__content - The tag's `content` part.
 * @csspart tag__remove-button - The tag's `remove-button` part.
 * @csspart tag__remove-button__button - The `button` part of the tag's remove button.
 * @csspart input - The text `<input>`.
 * @csspart clear-button - The clear button.
 * @csspart expand-icon - The container that wraps the `expand-icon` slot.
 * @csspart listbox - The popup listbox.
 * @csspart no-results - The row shown when no option matches the typed text.
 * @csspart create-option - The row that creates an option from the typed text.
 * @csspart hint - The hint's wrapper.
 *
 * @cssstate blank - The combobox has no value.
 */
declare const reactWrapper: import("@lit/react").ReactWebComponent<Component, {
    onWaClear: EventName<WaClearEvent>;
    onWaCreate: EventName<WaCreateEvent>;
    onWaHide: EventName<WaHideEvent>;
    onWaInvalid: EventName<WaInvalidEvent>;
    onWaShow: EventName<WaShowEvent>;
}>;
export default reactWrapper;
