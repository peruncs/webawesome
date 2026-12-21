import { type PropertyValues } from 'lit';
import { type Validator } from '../../internal/webawesome-form-associated-element.js';
import '../button/button.js';
import '../icon/icon.js';
import '../pcs-date-picker/pcs-date-picker.js';
import '../popup/popup.js';
/** A quick range shown next to the calendar of a range field. */
export interface PcsDatePreset {
    label: string;
    /** The first ISO day. */
    from: string;
    /** The last ISO day. */
    to: string;
}
export type PcsDateInputMode = 'date' | 'datetime';
export type PcsHourCycle = '12' | '24' | 'locale';
declare const WaPcsDateInput_base: typeof import("../../internal/pcs/localized.js").PcsLocalizedFormElement;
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
export default class WaPcsDateInput extends WaPcsDateInput_base {
    static css: import("lit").CSSResult[];
    static shadowRootOptions: {
        delegatesFocus: boolean;
        clonable?: boolean;
        customElementRegistry?: CustomElementRegistry;
        mode: ShadowRootMode;
        serializable?: boolean;
        slotAssignment?: SlotAssignmentMode;
    };
    private readonly hasSlotController;
    private readonly popup;
    input: HTMLInputElement;
    private calendar?;
    private hourInput?;
    private minuteInput?;
    /** @internal */
    validators: Validator[];
    private rawValue;
    /** Matches while the window has room for two months next to the quick ranges. */
    private wide?;
    private selection;
    private time;
    /** Text that the user typed and that is not committed, or null. */
    private draft;
    /** The label key that says why the draft cannot be committed. */
    private draftError;
    /**
     * The value: `yyyy-MM-dd`, `yyyy-MM-ddTHH:mm` in date-time mode, or `from/to` in range mode. It is empty when there is
     * no complete date. The attribute is also the value that a form reset restores. Setting it emits no events.
     */
    get value(): string;
    set value(raw: string | null | undefined);
    /** The first day of the range, or the selected day in single mode. Empty when there is no value. */
    get from(): string;
    /** The last day of the range. Empty when there is no value, and in single mode. */
    get to(): string;
    /** The field's label. If you need to display HTML, use the `label` slot instead. */
    label: string;
    /** The field's hint. If you need to display HTML, use the `hint` slot instead. */
    hint: string;
    /** Placeholder text. Defaults to the date pattern of the locale. */
    placeholder: string;
    /** Makes the field readonly. A readonly field does not open the calendar and is not validated. */
    readOnly: boolean;
    /** Makes the field required. */
    required: boolean;
    /** Adds a clear button while the field has text. */
    withClear: boolean;
    /** Opens or closes the calendar popup. */
    open: boolean;
    /** What the field holds: a day, or a day with a local time. A range always holds days. */
    mode: PcsDateInputMode;
    /** Selects a range of days. */
    range: boolean;
    /** Shows the built-in quick ranges next to the calendar of a range field. */
    presets: boolean;
    /** Quick ranges that replace the built-in ones in a range field. Entries with invalid or reversed days are skipped. */
    customPresets: readonly PcsDatePreset[];
    /** The earliest ISO day, or day with time, that the field accepts. */
    min: string;
    /** The latest ISO day, or day with time, that the field accepts. */
    max: string;
    /** The locale of the field text and the calendar. Defaults to the page language. */
    locale: string;
    /** Marks single days unavailable. Called with an ISO day; return `true` to block it. */
    isDateDisabled?: (isoDay: string) => boolean;
    /** The field's size. */
    size: 'xs' | 's' | 'm' | 'l' | 'xl';
    /** The field's visual appearance. */
    appearance: 'filled' | 'outlined' | 'filled-outlined';
    /** Draws a pill-style field with rounded edges. */
    pill: boolean;
    /** The minutes between two choices of the time controls, from 1 to 30. Entered minutes are rounded to it. */
    minutesStep: number;
    /** Shows times on a 12-hour or a 24-hour clock. By default the locale decides. */
    hourCycle: PcsHourCycle;
    /**
     * Only required for SSR. Set to `true` if you're slotting in a `label` element so the server-rendered markup includes
     * the label before the component hydrates on the client.
     */
    withLabel: boolean;
    /**
     * Only required for SSR. Set to `true` if you're slotting in a `hint` element so the server-rendered markup includes
     * the hint before the component hydrates on the client.
     */
    withHint: boolean;
    connectedCallback(): void;
    disconnectedCallback(): void;
    protected willUpdate(changedProperties: PropertyValues<this>): void;
    get willValidate(): boolean;
    /** @internal An empty field submits nothing. */
    protected updateFormValue(value: string): void;
    formResetCallback(): void;
    /** Sets focus on the text input. */
    focus(options?: FocusOptions): void;
    /** Removes focus from the text input. */
    blur(): void;
    /** Opens the calendar popup. */
    show(): Promise<void>;
    /** Closes the calendar popup. */
    hide(): Promise<void>;
    private get hasTime();
    private get activeLocale();
    private get hour12();
    private get limits();
    /** True when an end of the selection cannot be chosen. */
    private isBlocked;
    private get text();
    private get pattern();
    private get quickRanges();
    /** The first failed constraint, as the validity flag and the label key of its message. */
    private get problem();
    private check;
    private readValue;
    private discardDraft;
    /** The form may be submitted in the same task, so the validity cannot wait for the next render. */
    private setDraftError;
    private handleWidthChange;
    /** Applies a user's choice. The form value is current before the events, so listeners can read the form. */
    private commit;
    private commitDraft;
    private close;
    private clear;
    private openCalendar;
    private handleFocusOut;
    private handleTyping;
    private handleKeyDown;
    private handleInputClick;
    private handleClearClick;
    private handleExpandClick;
    private handleCalendarChange;
    /**
     * Commits days or a time from the popup, which then closes unless a time may follow. Answers false, and keeps the popup
     * open, for days that became unavailable after the popup was rendered.
     */
    private choose;
    private handleTimeChange;
    private get minuteStep();
    private stepTime;
    private renderTimeField;
    private renderTime;
    private renderPresets;
    private renderFooter;
    /** The popup content exists only while the popup is open, so a page with many date fields stays light. */
    private renderPanel;
    render(): import("lit-html").TemplateResult<1>;
}
declare global {
    interface HTMLElementTagNameMap {
        'wa-pcs-date-input': WaPcsDateInput;
    }
}
export {};
