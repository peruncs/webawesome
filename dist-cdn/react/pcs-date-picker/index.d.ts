import Component from '../../components/pcs-date-picker/pcs-date-picker.js';
import { type EventName } from '@lit/react';
import type { WaFocusDayEvent } from '../../events/events.js';
export type { WaFocusDayEvent } from '../../events/events.js';
/**
 * @summary Date pickers show an inline calendar for choosing one day or a range of days. They follow the language for
 *  month names, week starts and text direction, and support full keyboard movement.
 * @documentation https://peruncs.github.io/webawesome/components/pcs-date-picker/
 * @status experimental
 * @since 1.0
 *
 * @dependency wa-icon
 *
 * @event input - Emitted after a complete user selection, before `change`.
 * @event change - Emitted after a complete user selection.
 * @event {{ date: Date }} wa-focus-day - Emitted when a day receives focus. The date is at UTC midnight, so read it with
 *  the UTC getters.
 *
 * @csspart calendar - The calendar wrapper.
 * @csspart navigation - The header with the previous button, the title button and the next button.
 * @csspart month - One month in the days view.
 * @csspart weekdays - The weekday header row of a month.
 * @csspart day - A day cell.
 */
declare const reactWrapper: import("@lit/react").ReactWebComponent<Component, {
    onWaFocusDay: EventName<WaFocusDayEvent>;
}>;
export default reactWrapper;
