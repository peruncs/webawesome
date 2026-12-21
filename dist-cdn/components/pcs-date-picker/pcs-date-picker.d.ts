import { type PropertyValues } from 'lit';
import WebAwesomeElement from '../../internal/webawesome-element.js';
import '../icon/icon.js';
declare const WaPcsDatePicker_base: (new (...args: any[]) => import("../../internal/pcs/localized.js").PcsLocalizedMembers) & typeof WebAwesomeElement & {
    defaultLabels: import("../../utilities/pcs-localize.js").PcsLabels;
};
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
export default class WaPcsDatePicker extends WaPcsDatePicker_base {
    static css: import("lit").CSSResult;
    private rawValue;
    private fromDay;
    private toDay;
    private view;
    /** The day, month or year that holds the roving focus. Empty until the next update places it on the value. */
    private cursor;
    /** The first day of the first month shown. */
    private shownMonth;
    /** The first end of a range while the user chooses the second one. */
    private pending;
    private hovered;
    /**
     * The selected value: an ISO day (`yyyy-MM-dd`), or an ISO interval (`from/to`) in range mode. It is empty when nothing
     * is selected. A started range changes it only when the second day is chosen. Setting it emits no events.
     */
    get value(): string;
    set value(raw: string | null | undefined);
    /** The first day of the range, or the selected day in single mode. Empty when there is no value. */
    get from(): string;
    /** The last day of the range. Empty when there is no value, and in single mode. */
    get to(): string;
    /** Selects a range of days instead of one day. */
    range: boolean;
    /** The earliest selectable ISO day. */
    min: string;
    /** The latest selectable ISO day. */
    max: string;
    /** Disables the calendar. */
    disabled: boolean;
    /** The locale of month names, weekday names and the first day of the week. Defaults to the page language. */
    locale: string;
    /** Marks single days unavailable. Called with an ISO day; return `true` to block it. */
    isDateDisabled?: (isoDay: string) => boolean;
    /** The number of months shown side by side, `1` or `2`. */
    months: number;
    connectedCallback(): void;
    disconnectedCallback(): void;
    protected willUpdate(changedProperties: PropertyValues<this>): void;
    /** Sets focus on the current day, month or year. */
    focus(options?: FocusOptions): void;
    /** Shows an ISO day and sets focus on it. The value does not change. */
    focusDay(isoDay: string): void;
    private readValue;
    private get limits();
    /** Drops a started range when its first day cannot be chosen any more. */
    private checkPending;
    private clampDay;
    private get shownMonths();
    /** Moves the cursor to a day in the days view and scrolls the shown months only when they do not include it. */
    private showDay;
    private focusCursor;
    /** True when the whole day, month or year around an ISO day cannot be chosen in the view. */
    private isOut;
    private select;
    private pick;
    private activate;
    /**
     * Where a key moves to from the focused cell, past cells that cannot be chosen. `''` when there is nothing to move to, and
     * null when the key does not move. The focused cell is not always the cursor: a click also focuses an unavailable day.
     */
    private nextAllowed;
    private handleKeyDown;
    private handleClick;
    /** Drops an unfinished range when focus leaves the calendar. */
    private handleFocusOut;
    private handleDayFocus;
    private handleDayHover;
    private turnPage;
    private handleTitleClick;
    /** The current day in another year, or `''` when the calendar does not have that year. */
    private inYear;
    private renderNavigation;
    private renderMonth;
    private renderDay;
    /** A month or year button. `iso` is the day that the cursor moves to when it is chosen. */
    private renderCell;
    private renderView;
    render(): import("lit-html").TemplateResult<1>;
}
declare global {
    interface HTMLElementTagNameMap {
        'wa-pcs-date-picker': WaPcsDatePicker;
    }
}
export {};
