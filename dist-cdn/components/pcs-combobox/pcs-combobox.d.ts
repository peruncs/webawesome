import { type PropertyValues } from 'lit';
import { type Validator } from '../../internal/webawesome-form-associated-element.js';
import '../icon/icon.js';
import '../popup/popup.js';
import '../tag/tag.js';
declare const WaPcsCombobox_base: typeof import("../../internal/pcs/localized.js").PcsLocalizedFormElement;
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
export default class WaPcsCombobox extends WaPcsCombobox_base {
    static css: import("lit").CSSResult[];
    static shadowRootOptions: {
        delegatesFocus: boolean;
        clonable?: boolean;
        customElementRegistry?: CustomElementRegistry;
        mode: ShadowRootMode;
        serializable?: boolean;
        slotAssignment?: SlotAssignmentMode;
    };
    static get validators(): Validator[];
    assumeInteractionOn: string[];
    private readonly hasSlotController;
    private readonly popup;
    input: HTMLInputElement;
    private listbox;
    private optionObserver?;
    /** Values set by the user or a script. They count only while `valueHasChanged` is true. */
    private ownValues;
    /** All `<option>` children, as `syncOptions()` last read them. */
    private options;
    /** The options that count, by value. Of several options with the same value only the first one does. */
    private optionOf;
    private rows;
    /** False when the rows have to be worked out again. Moving the active row alone does not need it. */
    private isFiltered;
    private current;
    private announced;
    private selectedValues;
    /** The text typed since the listbox opened, or null while the input still shows the selected option. */
    private typed;
    private active;
    private isEmpty;
    /** The combobox's label. If you need to display HTML, use the `label` slot instead. */
    label: string;
    /** The combobox's hint. If you need to display HTML, use the `hint` slot instead. */
    hint: string;
    /** Placeholder text shown when the input is empty. */
    placeholder: string;
    /** The combobox's size. */
    size: 'xs' | 's' | 'm' | 'l' | 'xl';
    /** The combobox's visual appearance. */
    appearance: 'filled' | 'outlined' | 'filled-outlined';
    /** Draws a pill-style combobox with rounded edges. */
    pill: boolean;
    /** The preferred placement of the listbox. The actual placement may flip to stay in view. */
    placement: 'bottom' | 'top';
    /** Allows more than one option to be selected. The form gets one entry per value under `name`. */
    multiple: boolean;
    /** Accepts typed text that matches no option as the value. */
    allowCustomValue: boolean;
    /** Offers a row that adds the typed text as a new `<option>` and selects it. */
    allowCreate: boolean;
    /** Adds a clear button when the combobox has a value or typed text. */
    withClear: boolean;
    /** Makes the combobox a required field. */
    required: boolean;
    /** Opens or closes the listbox. */
    open: boolean;
    /** The number of tags shown before the rest is counted, in multiple mode. Use `0` to show all tags. */
    maxOptionsVisible: number;
    /**
     * Decides which options match the typed text, instead of the search in their labels. Called with an option and the
     * trimmed, lower-case text; return `true` to show the option.
     */
    filter: ((option: HTMLOptionElement, query: string) => boolean) | null;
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
    /**
     * The value before any change, which a form reset restores. In multiple mode, and without a `value` attribute, the
     * options with a `selected` attribute are the default.
     */
    defaultValue: string | null;
    /**
     * The value: a string or `null`, or an array of strings in multiple mode. It may hold values that no option has yet.
     * An empty string selects the option with an empty value, such as "Choose a country". Without one it means `null`.
     * Setting it emits no events.
     */
    get value(): string | string[] | null;
    set value(value: string | string[] | null | undefined);
    /** The text in the input. */
    get inputValue(): string;
    /** @internal Read by the required check. As in a native select, an empty value is a placeholder and no choice. */
    get hasValue(): boolean;
    connectedCallback(): void;
    disconnectedCallback(): void;
    protected willUpdate(changedProperties: PropertyValues<this>): void;
    firstUpdated(changedProperties: PropertyValues<this>): void;
    protected updated(changedProperties: PropertyValues): void;
    formResetCallback(): void;
    /** @internal */
    formStateRestoreCallback(restored: string | File | FormData | null, reason: 'autocomplete' | 'restore'): void;
    /** Opens the listbox. */
    show(): Promise<void>;
    /** Closes the listbox. */
    hide(): Promise<void>;
    /** Sets focus on the text input. */
    focus(options?: FocusOptions): void;
    /** Removes focus from the text input. */
    blur(): void;
    private labelOf;
    private get query();
    private setValues;
    /** Works out the selection from the options and the value, and passes it to the options and the form. */
    private syncOptions;
    /** Applies a user's choice. The form value is current before the events, so listeners can read the form. */
    private commit;
    /** Adds a value in multiple mode. In single mode, replaces the value and closes the listbox. */
    private select;
    private deselect;
    private choose;
    private createOption;
    private filterRows;
    private announceResults;
    private markCurrent;
    private showActive;
    private move;
    private rowOf;
    private handleRowClick;
    private handleRowHover;
    /** Opens or closes the listbox from anywhere in the box, and leaves the caret alone while the listbox is open. */
    private handleBoxMouseDown;
    private handleFocus;
    private handleTyping;
    private handleKeyDown;
    private handleClearClick;
    private renderTags;
    render(): import("lit-html").TemplateResult<1>;
}
declare global {
    interface HTMLElementTagNameMap {
        'wa-pcs-combobox': WaPcsCombobox;
    }
}
export {};
