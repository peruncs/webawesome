import Component from '../../components/pcs-date-input/pcs-date-input.js';
import { type EventName } from '@lit/react';
import type { WaClearEvent, WaFocusDayEvent, WaHideEvent, WaInvalidEvent, WaShowEvent } from '../../events/events.js';
export type { WaClearEvent, WaFocusDayEvent, WaHideEvent, WaInvalidEvent, WaShowEvent } from '../../events/events.js';
/**
 * @summary Date inputs let users type or paste a date, a date with a time, or a range of dates, or choose it from a
 *  popup calendar. They submit ISO values and follow the language for formats and names.
 * @documentation https://peruncs.github.io/webawesome/components/pcs-date-input/
 * @status experimental
 * @since 1.0
 *
 * @dependency wa-button
 * @dependency wa-icon
 * @dependency wa-pcs-date-picker
 * @dependency wa-popup
 *
 * @slot label - The field's label. Alternatively, use the `label` attribute.
 * @slot hint - Text that describes the field. Alternatively, use the `hint` attribute.
 * @slot start - An element, such as `<wa-icon>`, placed at the start of the control.
 * @slot end - An element, such as `<wa-icon>`, placed at the end of the control.
 * @slot clear-icon - An icon to use in lieu of the default clear icon.
 * @slot expand-icon - An icon to use in lieu of the default calendar icon.
 *
 * @event blur - Emitted when the control loses focus.
 * @event change - Emitted when the user commits a new value, after `input`.
 * @event focus - Emitted when the control gains focus.
 * @event input - Emitted when the user commits a new value.
 * @event wa-clear - Emitted when a clear button is activated.
 * @event {{ date: Date }} wa-focus-day - Emitted when a day of the calendar receives focus. The date is at UTC midnight.
 * @event wa-hide - Emitted when the popup is about to close. Cancelable, except when the control is disabled.
 * @event wa-invalid - Emitted when the form control has been checked for validity and its constraints aren't satisfied.
 * @event wa-show - Emitted when the popup is about to open. Cancelable.
 *
 * @csspart form-control - The form control that wraps the label, control and hint.
 * @csspart form-control-label - The label.
 * @csspart form-control-input - The control's wrapper.
 * @csspart control - The bordered box that holds the input, the buttons and the slots.
 * @csspart input-wrapper - The same box, under the name that Core's date and time inputs use.
 * @csspart start - The container that wraps the `start` slot.
 * @csspart end - The container that wraps the `end` slot.
 * @csspart input - The text `<input>`.
 * @csspart clear-button - The clear button.
 * @csspart expand-button - The button that opens the calendar.
 * @csspart expand-icon - The container that wraps the `expand-icon` slot.
 * @csspart popup - The popup panel.
 * @csspart presets - The group of quick ranges.
 * @csspart calendar - The calendar, a `<wa-pcs-date-picker>`.
 * @csspart time - The time controls.
 * @csspart hint - The hint's wrapper.
 *
 * @cssstate blank - The field has no value.
 */
declare const reactWrapper: import("@lit/react").ReactWebComponent<Component, {
    onWaClear: EventName<WaClearEvent>;
    onWaFocusDay: EventName<WaFocusDayEvent>;
    onWaHide: EventName<WaHideEvent>;
    onWaInvalid: EventName<WaInvalidEvent>;
    onWaShow: EventName<WaShowEvent>;
}>;
export default reactWrapper;
