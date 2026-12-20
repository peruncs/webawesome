import { html, isServer, nothing, type PropertyValues } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';
import { live } from 'lit/directives/live.js';
import { WaClearEvent } from '../../events/clear.js';
import { WaCreateEvent } from '../../events/create.js';
import type { WaRemoveEvent } from '../../events/remove.js';
import { announce } from '../../internal/live-announcer.js';
import controlStyles from '../../internal/pcs/control.styles.js';
import { PcsLocalized } from '../../internal/pcs/localized.js';
import { filterOptions } from '../../internal/pcs/option-filter.js';
import { isComposingKey, PopupController } from '../../internal/pcs/popup-controller.js';
import { pcsRequiredValidator } from '../../internal/pcs/required-validator.js';
import { scrollIntoView } from '../../internal/scroll.js';
import { HasSlotController } from '../../internal/slot.js';
import { WebAwesomeFormAssociatedElement, type Validator } from '../../internal/webawesome-form-associated-element.js';
import formControlStyles from '../../styles/component/form-control.styles.js';
import segmentedFieldStyles from '../../styles/component/segmented-field.styles.js';
import sizeStyles from '../../styles/component/size.styles.js';
import '../icon/icon.js';
import '../popup/popup.js';
import '../tag/tag.js';
import styles from './pcs-combobox.styles.js';

/** A row of the listbox that can be active: an option, or the row that creates one. */
type Row = HTMLOptionElement | 'create';

const isSame = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((value, index) => value === b[index]);
const keepFocus = (event: Event) => event.preventDefault();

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
@customElement('wa-pcs-combobox')
export default class WaPcsCombobox extends PcsLocalized(WebAwesomeFormAssociatedElement) {
  static css = [sizeStyles, formControlStyles, segmentedFieldStyles, controlStyles, styles];

  static shadowRootOptions = { ...WebAwesomeFormAssociatedElement.shadowRootOptions, delegatesFocus: true };

  static get validators(): Validator[] {
    return isServer ? [] : [...super.validators, pcsRequiredValidator()];
  }

  override assumeInteractionOn = ['blur', 'input'];

  private readonly hasSlotController = new HasSlotController(this, 'hint', 'label');

  private readonly popup = new PopupController(this, {
    available: () => !this.disabled,
    opened: () => {
      this.isFiltered = false;
      this.requestUpdate();

      if (!this.multiple && this.typed === null) {
        this.input.select();
      }
    },
    closed: () => {
      this.typed = null;
      this.active = null;
      this.announced = '';
      this.input.ariaActiveDescendantElement = null;
      this.markCurrent(null);
      this.options.forEach(option => option.removeAttribute('data-pcs-filtered'));
    },
  });

  @query('input') override input!: HTMLInputElement;
  @query('.listbox') private listbox!: HTMLElement;

  private optionObserver?: MutationObserver;
  /** Values set by the user or a script. They count only while `valueHasChanged` is true. */
  private ownValues: string[] = [];
  /** All `<option>` children, as `syncOptions()` last read them. */
  private options: readonly HTMLOptionElement[] = [];
  /** The options that count, by value. Of several options with the same value only the first one does. */
  private optionOf: ReadonlyMap<string, HTMLOptionElement> = new Map();
  private rows: Row[] = [];
  /** False when the rows have to be worked out again. Moving the active row alone does not need it. */
  private isFiltered = false;
  private current: HTMLOptionElement | null = null;
  private announced = '';

  @state() private selectedValues: string[] = [];
  /** The text typed since the listbox opened, or null while the input still shows the selected option. */
  @state() private typed: string | null = null;
  @state() private active: Row | null = null;
  @state() private isEmpty = false;

  /** The combobox's label. If you need to display HTML, use the `label` slot instead. */
  @property() label = '';

  /** The combobox's hint. If you need to display HTML, use the `hint` slot instead. */
  @property() hint = '';

  /** Placeholder text shown when the input is empty. */
  @property() placeholder = '';

  /** The combobox's size. */
  @property({ reflect: true }) size: 'xs' | 's' | 'm' | 'l' | 'xl' = 'm';

  /** The combobox's visual appearance. */
  @property({ reflect: true }) appearance: 'filled' | 'outlined' | 'filled-outlined' = 'outlined';

  /** Draws a pill-style combobox with rounded edges. */
  @property({ type: Boolean, reflect: true }) pill = false;

  /** The preferred placement of the listbox. The actual placement may flip to stay in view. */
  @property({ reflect: true }) placement: 'bottom' | 'top' = 'bottom';

  /** Allows more than one option to be selected. The form gets one entry per value under `name`. */
  @property({ type: Boolean, reflect: true }) multiple = false;

  /** Accepts typed text that matches no option as the value. */
  @property({ attribute: 'allow-custom-value', type: Boolean, reflect: true }) allowCustomValue = false;

  /** Offers a row that adds the typed text as a new `<option>` and selects it. */
  @property({ attribute: 'allow-create', type: Boolean, reflect: true }) allowCreate = false;

  /** Adds a clear button when the combobox has a value or typed text. */
  @property({ attribute: 'with-clear', type: Boolean }) withClear = false;

  /** Makes the combobox a required field. */
  @property({ type: Boolean, reflect: true }) required = false;

  /** Opens or closes the listbox. */
  @property({ type: Boolean, reflect: true }) open = false;

  /** The number of tags shown before the rest is counted, in multiple mode. Use `0` to show all tags. */
  @property({ attribute: 'max-options-visible', type: Number }) maxOptionsVisible = 3;

  /**
   * Decides which options match the typed text, instead of the search in their labels. Called with an option and the
   * trimmed, lower-case text; return `true` to show the option.
   */
  @property({ attribute: false }) filter: ((option: HTMLOptionElement, query: string) => boolean) | null = null;

  /**
   * Only required for SSR. Set to `true` if you're slotting in a `label` element so the server-rendered markup includes
   * the label before the component hydrates on the client.
   */
  @property({ attribute: 'with-label', type: Boolean }) withLabel = false;

  /**
   * Only required for SSR. Set to `true` if you're slotting in a `hint` element so the server-rendered markup includes
   * the hint before the component hydrates on the client.
   */
  @property({ attribute: 'with-hint', type: Boolean }) withHint = false;

  /**
   * The value before any change, which a form reset restores. In multiple mode, and without a `value` attribute, the
   * options with a `selected` attribute are the default.
   */
  @property({ attribute: 'value' }) defaultValue: string | null = null;

  /**
   * The value: a string or `null`, or an array of strings in multiple mode. It may hold values that no option has yet.
   * An empty string selects the option with an empty value, such as "Choose a country". Without one it means `null`.
   * Setting it emits no events.
   */
  @property({ attribute: false })
  get value(): string | string[] | null {
    return this.multiple ? [...this.selectedValues] : (this.selectedValues[0] ?? null);
  }

  set value(value: string | string[] | null | undefined) {
    this.setValues([value ?? []].flat().map(String));
  }

  /** The text in the input. */
  get inputValue(): string {
    return this.input?.value ?? '';
  }

  /** @internal Read by the required check. As in a native select, an empty value is a placeholder and no choice. */
  get hasValue(): boolean {
    return this.multiple ? this.selectedValues.length > 0 : Boolean(this.selectedValues[0]);
  }

  override connectedCallback() {
    super.connectedCallback();

    if (!isServer) {
      this.optionObserver = new MutationObserver(() => this.syncOptions());
      this.optionObserver.observe(this, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['value', 'label', 'disabled', 'selected', 'hidden'],
      });
      this.syncOptions();
    }
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    this.optionObserver?.disconnect();
  }

  protected override willUpdate(changedProperties: PropertyValues<this>) {
    if (changedProperties.has('multiple') || changedProperties.has('defaultValue') || changedProperties.has('name')) {
      this.syncOptions();
    }

    if (this.popup.isOpen) {
      const request = ['typed', 'filter', 'allowCreate'] as const;

      if (!this.isFiltered || request.some(name => (changedProperties as PropertyValues).has(name))) {
        this.filterRows();
      }
    } else if (!this.open) {
      this.typed = null;
    }

    super.willUpdate(changedProperties);
    this.customStates.set('blank', !this.hasValue);
  }

  override firstUpdated(changedProperties: PropertyValues<this>) {
    super.firstUpdated(changedProperties);

    if (this.didSSR) {
      this.syncOptions();
    }
  }

  protected override updated(changedProperties: PropertyValues) {
    super.updated(changedProperties);

    if (this.popup.isOpen && changedProperties.has('active')) {
      this.showActive();
    }
  }

  override formResetCallback() {
    super.formResetCallback();
    this.typed = null;
    this.syncOptions();
  }

  /** @internal */
  override formStateRestoreCallback(restored: string | File | FormData | null, reason: 'autocomplete' | 'restore') {
    const values = restored instanceof FormData ? restored.getAll(this.name ?? '') : restored;
    super.formStateRestoreCallback(values as string | null, reason);
  }

  /** Opens the listbox. */
  async show() {
    this.open = true;
    await this.updateComplete;
  }

  /** Closes the listbox. */
  async hide() {
    this.open = false;
    await this.updateComplete;
  }

  /** Sets focus on the text input. */
  override focus(options?: FocusOptions) {
    this.input?.focus(options);
  }

  /** Removes focus from the text input. */
  override blur() {
    this.input?.blur();
  }

  private labelOf(value: string) {
    return this.optionOf.get(value)?.label || value;
  }

  private get query() {
    return (this.typed ?? '').trim();
  }

  private setValues(values: readonly string[]) {
    this.ownValues = [...new Set(values)];
    this.valueHasChanged = true;
    this.syncOptions();
  }

  /** Works out the selection from the options and the value, and passes it to the options and the form. */
  private syncOptions() {
    // The server does not see the options, so the first client render has to match markup without a selection.
    if (isServer || (this.didSSR && !this.hasUpdated)) {
      return;
    }

    const options = [...this.children].filter(child => child instanceof HTMLOptionElement);
    const optionOf = new Map<string, HTMLOptionElement>();

    for (const option of options) {
      if (!optionOf.has(option.value)) {
        optionOf.set(option.value, option);
      }
    }

    this.options = options;
    this.optionOf = optionOf;
    this.isFiltered = false;
    let values = this.ownValues;

    if (!this.valueHasChanged) {
      values =
        this.defaultValue !== null && !this.multiple
          ? [this.defaultValue]
          : [...optionOf.values()].filter(option => option.defaultSelected).map(option => option.value);
    }

    values = [...new Set(values)].filter(value => value !== '' || optionOf.has(''));

    if (!this.multiple) {
      values = values.slice(0, 1);
    }

    const selected = new Set(values);

    for (const option of options) {
      const isSelected = selected.has(option.value) && optionOf.get(option.value) === option;
      option.role = 'option';
      option.selected = isSelected;
      option.ariaSelected = String(isSelected);
    }

    if (!isSame(values, this.selectedValues)) {
      this.selectedValues = values;
    }

    this.updateFormValue(this.value);
    this.updateValidity();
    // Labels or the list itself may have changed without a new selection.
    this.requestUpdate();
  }

  /** Applies a user's choice. The form value is current before the events, so listeners can read the form. */
  private commit(values: readonly string[], isClear = false) {
    const before = this.selectedValues;
    this.typed = null;
    this.setValues(values);

    if (isClear) {
      this.dispatchEvent(new WaClearEvent());
    }

    if (!isSame(before, this.selectedValues)) {
      this.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true }));
      this.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
    }
  }

  /** Adds a value in multiple mode. In single mode, replaces the value and closes the listbox. */
  private select(value: string) {
    this.commit(this.multiple ? [...this.selectedValues, value] : [value]);
    this.open = this.multiple;
  }

  private deselect(value: string) {
    this.commit(this.selectedValues.filter(selected => selected !== value));
  }

  private choose(row: Row) {
    if (row === 'create') {
      this.createOption();
    } else if (this.multiple && this.selectedValues.includes(row.value)) {
      this.deselect(row.value);
    } else {
      this.select(row.value);
    }
  }

  private createOption() {
    const inputValue = this.query;

    if (this.dispatchEvent(new WaCreateEvent({ inputValue }))) {
      const option = document.createElement('option');
      option.value = inputValue;
      option.textContent = inputValue;
      this.append(option);
      this.select(inputValue);
    }
  }

  private filterRows() {
    const { visible, navigable, ...result } = filterOptions([...this.optionOf.values()], {
      query: this.query.toLocaleLowerCase(),
      label: option => option.label,
      matches: this.filter,
      hidden: option => option.hidden,
      disabled: option => option.disabled,
      allowCreate: this.allowCreate,
    });

    // A new option needs a value of its own.
    const canCreate = result.canCreate && !this.optionOf.has(this.query);
    const shown = new Set(visible);
    this.options.forEach(option => option.toggleAttribute('data-pcs-filtered', !shown.has(option)));
    this.isFiltered = true;
    this.rows = canCreate ? [...navigable, 'create'] : navigable;
    this.isEmpty = this.query !== '' && visible.length === 0 && !canCreate;

    if (!this.active || !this.rows.includes(this.active)) {
      const selected = new Set(this.selectedValues);
      this.active = navigable.find(option => selected.has(option.value)) ?? this.rows[0] ?? null;
    }

    this.announceResults(visible.length + (canCreate ? 1 : 0));
  }

  private announceResults(count: number) {
    const term = count === 0 ? 'noResultsAnnouncement' : count === 1 ? 'oneResult' : 'results';
    const message = this.localize.term(term, count);

    if (message !== this.announced) {
      this.announced = message;
      announce(message);
    }
  }

  private markCurrent(option: HTMLOptionElement | null) {
    this.current?.removeAttribute('data-pcs-current');
    this.current = option;
    option?.setAttribute('data-pcs-current', '');
  }

  private showActive() {
    const { active } = this;
    this.markCurrent(active === 'create' ? null : active);

    // An ID cannot point from the shadow tree to an option in the page, so this needs an element reference. The create
    // row is in the shadow tree, and the template sets its ID.
    if (active !== 'create') {
      this.input.ariaActiveDescendantElement = active;
    }

    const row = active === 'create' ? this.listbox.querySelector<HTMLElement>('.create-option') : active;

    if (row) {
      scrollIntoView(row, this.listbox, 'vertical', 'auto');
    }
  }

  private move(direction: 1 | -1) {
    const { rows } = this;
    const index = this.active ? rows.indexOf(this.active) : -1;
    this.active = rows[(index + direction + rows.length) % rows.length] ?? null;
  }

  private rowOf(event: Event): Row | null {
    const row = (event.target as Element).closest('option, .create-option');

    return row instanceof HTMLOptionElement ? row : row && 'create';
  }

  private handleRowClick = (event: MouseEvent) => {
    const row = this.rowOf(event);

    if (row && this.rows.includes(row)) {
      this.choose(row);
      this.focus({ preventScroll: true });
    }
  };

  private handleRowHover = (event: MouseEvent) => {
    const row = this.rowOf(event);

    if (row && this.rows.includes(row)) {
      this.active = row;
    }
  };

  /** Opens or closes the listbox from anywhere in the box, and leaves the caret alone while the listbox is open. */
  private handleBoxMouseDown = (event: MouseEvent) => {
    const path = event.composedPath();
    const isButton = path.some(node => /^(wa-)?button$/.test((node as Element).localName));

    if (this.disabled || isButton || (this.open && path.includes(this.input))) {
      return;
    }

    event.preventDefault();
    const wasOpen = this.open;
    this.focus({ preventScroll: true });
    this.open = !wasOpen;
  };

  private handleFocus = () => {
    this.open = true;
  };

  private handleTyping = (event: Event) => {
    event.stopPropagation();
    this.typed = this.input.value;
    this.open = true;

    // New text can match options again, which come before the create row.
    if (this.active === 'create') {
      this.active = null;
    }
  };

  private handleKeyDown = (event: KeyboardEvent) => {
    if (isComposingKey(event)) {
      return;
    }

    const { key } = event;

    if (key === 'Tab') {
      this.open = false;
    } else if (key === 'Backspace') {
      if (this.multiple && this.input.value === '' && this.hasValue) {
        this.commit(this.selectedValues.slice(0, -1));
      }
    } else if (!this.open) {
      if (key === 'ArrowDown' || key === 'ArrowUp' || key === 'Enter') {
        event.preventDefault();
        this.open = true;
      }
    } else if (key === 'ArrowDown' || key === 'ArrowUp') {
      event.preventDefault();
      this.move(key === 'ArrowDown' ? 1 : -1);
    } else if (key === 'Home' || key === 'End') {
      event.preventDefault();
      this.active = (key === 'Home' ? this.rows[0] : this.rows[this.rows.length - 1]) ?? null;
    } else if (key === 'Enter') {
      event.preventDefault();

      if (this.active) {
        this.choose(this.active);
      } else if (this.allowCustomValue && this.query && !this.optionOf.get(this.query)?.disabled) {
        this.select(this.query);
      }
    }
  };

  private handleClearClick = () => {
    // In single mode this goes back to the option with an empty value, if there is one.
    this.commit(this.multiple ? [] : [''], true);
    this.focus({ preventScroll: true });
  };

  private renderTags() {
    const { selectedValues, maxOptionsVisible, pill, size } = this;
    const max = Number.isNaN(maxOptionsVisible) ? 3 : Math.max(0, maxOptionsVisible ?? 3);
    const shown = max ? selectedValues.slice(0, max) : selectedValues;
    const hiddenCount = selectedValues.length - shown.length;

    return html`
      <div part="tags" class="tags">
        ${shown.map(
          value => html`
            <wa-tag
              part="tag"
              exportparts="
                content:tag__content,
                remove-button:tag__remove-button,
                remove-button__button:tag__remove-button__button
              "
              size=${size}
              ?pill=${pill}
              with-remove
              @mousedown=${keepFocus}
              @wa-remove=${(event: WaRemoveEvent) => {
                event.stopPropagation();

                if (!this.disabled) {
                  this.deselect(value);
                  this.focus({ preventScroll: true });
                }
              }}
              >${this.labelOf(value)}</wa-tag
            >
          `,
        )}
        ${hiddenCount > 0
          ? html`<wa-tag part="tag" exportparts="content:tag__content" size=${size} ?pill=${pill}
              >+${hiddenCount}</wa-tag
            >`
          : nothing}
      </div>
    `;
  }

  override render() {
    const hasLabel = Boolean(this.label) || this.hasSlotController.test('label', 'withLabel');
    const hasHint = Boolean(this.hint) || this.hasSlotController.test('hint', 'withHint');
    const name = hasLabel ? nothing : this.localize.term('searchOptions');
    const isCreateActive = this.active === 'create';
    const [value] = this.selectedValues;
    const text = this.typed ?? (this.multiple || value === undefined ? '' : this.labelOf(value));

    return html`
      <div part="form-control" class="form-control">
        <label
          id="label"
          part="form-control-label"
          class=${classMap({ label: true, 'has-label': hasLabel })}
          for="input"
          aria-hidden=${hasLabel ? 'false' : 'true'}
        >
          <slot name="label">${this.label}</slot>
        </label>

        <div part="form-control-input" class="form-control-input">
          <wa-popup
            class="popup"
            placement=${this.placement}
            distance="4"
            ?active=${this.open}
            flip
            shift
            sync="width"
            auto-size="vertical"
            auto-size-padding="10"
          >
            <div
              slot="anchor"
              part="combobox input-wrapper"
              class=${classMap({ control: true, 'has-tags': this.multiple && this.hasValue })}
              @mousedown=${this.handleBoxMouseDown}
            >
              <slot name="start" part="start" class="start"></slot>

              ${this.multiple && this.hasValue ? this.renderTags() : nothing}

              <input
                part="input"
                id="input"
                class="input"
                type="text"
                autocomplete="off"
                spellcheck="false"
                autocapitalize="off"
                role="combobox"
                aria-autocomplete="list"
                aria-haspopup="listbox"
                aria-controls="listbox"
                aria-expanded=${this.open ? 'true' : 'false'}
                aria-activedescendant=${isCreateActive ? 'create-option' : nothing}
                aria-describedby="hint"
                aria-label=${name}
                aria-invalid=${this.hasInteracted && !this.validity?.valid ? 'true' : nothing}
                aria-required=${this.required ? 'true' : 'false'}
                placeholder=${this.placeholder || nothing}
                ?disabled=${this.disabled}
                .value=${live(text)}
                @input=${this.handleTyping}
                @focus=${this.handleFocus}
                @keydown=${this.handleKeyDown}
              />

              ${this.withClear && !this.disabled && (this.hasValue || this.typed)
                ? html`
                    <button
                      part="clear-button"
                      type="button"
                      tabindex="-1"
                      aria-label=${this.localize.term('clearEntry')}
                      @mousedown=${keepFocus}
                      @click=${this.handleClearClick}
                    >
                      <slot name="clear-icon">
                        <wa-icon name="circle-xmark" library="system" variant="regular"></wa-icon>
                      </slot>
                    </button>
                  `
                : nothing}

              <slot name="end" part="end" class="end"></slot>

              <slot name="expand-icon" part="expand-icon" aria-hidden="true">
                <wa-icon library="system" name="chevron-down" variant="solid"></wa-icon>
              </slot>
            </div>

            <div
              id="listbox"
              part="listbox"
              class="listbox"
              role="listbox"
              aria-labelledby=${hasLabel ? 'label' : nothing}
              aria-label=${name}
              aria-multiselectable=${this.multiple ? 'true' : 'false'}
              tabindex="-1"
              @mousedown=${keepFocus}
              @mouseover=${this.handleRowHover}
              @click=${this.handleRowClick}
            >
              <slot></slot>
              ${this.popup.isOpen && this.rows.includes('create')
                ? html`
                    <div
                      id="create-option"
                      part="create-option"
                      class=${classMap({ 'create-option': true, current: isCreateActive })}
                      role="option"
                      aria-selected=${isCreateActive ? 'true' : 'false'}
                    >
                      ${this.localize.term('createOption', this.query)}
                    </div>
                  `
                : nothing}
              ${this.popup.isOpen && this.isEmpty
                ? html`<div part="no-results" class="no-results">${this.localize.term('noResults')}</div>`
                : nothing}
            </div>
          </wa-popup>
        </div>

        <slot
          id="hint"
          name="hint"
          part="hint"
          class=${classMap({ 'has-slotted': hasHint })}
          aria-hidden=${hasHint ? 'false' : 'true'}
          >${this.hint}</slot
        >
      </div>
    `;
  }
}

WaPcsCombobox.disableWarning?.('change-in-update');

declare global {
  interface HTMLElementTagNameMap {
    'wa-pcs-combobox': WaPcsCombobox;
  }
}
