// cspell:ignore Perun

import { html, isServer, nothing, type PropertyValues } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { WaClearEvent } from '../../events/clear.js';
import { WaCreateEvent } from '../../events/create.js';
import { WaHideEvent } from '../../events/hide.js';
import { WaShowEvent } from '../../events/show.js';
import { announce } from '../../internal/live-announcer.js';
import { pcsLabelsConverter, samePcsLabels, sanitizePcsLabels, type PcsLabels } from '../../internal/pcs/labels.js';
import { HasSlotController } from '../../internal/slot.js';
import { WebAwesomeFormAssociatedElement, type Validator } from '../../internal/webawesome-form-associated-element.js';
import formControlStyles from '../../styles/component/form-control.styles.js';
import sizeStyles from '../../styles/component/size.styles.js';
import { PcsLocalizeController, getPcsDefaultLabels, setPcsDefaultLabels } from '../../utilities/pcs-localize.js';
import '../icon/icon.js';
import '../popup/popup.js';
import styles from './pcs-combobox.styles.js';

let nextOptionId = 0;

const sameValues = (a: string[], b: string[]): boolean =>
  a.length === b.length && a.every((value, index) => value === b[index]);
const uniqueValues = (values: string[]): string[] => {
  const seen = new Set<string>();
  const out: string[] = [];

  for (const value of values) {
    if (!seen.has(value)) {
      seen.add(value);
      out.push(value);
    }
  }

  return out;
};

const comboboxValidator = (): Validator => ({
  observedAttributes: ['required'],
  checkValidity(element) {
    const control = element as unknown as WaPcsCombobox;
    const values = control.value;
    const hasValue = Array.isArray(values) ? values.length > 0 : values !== null && values !== '';

    if (!control.required || hasValue) {
      return { isValid: true, message: '', invalidKeys: [] };
    }

    return { isValid: false, message: control.localize.term('required'), invalidKeys: ['valueMissing'] };
  },
});

/**
 * @summary Comboboxes pair a text field with a popup listbox, letting users filter and pick one or more options from
 *  light-DOM `<option>` children. They support free-text filtering, optional custom values, option creation, removable
 *  tags and native form submission.
 * @documentation https://peruncs.github.io/webawesome/components/pcs-combobox/
 * @status experimental
 * @since 1.0
 *
 * @dependency wa-icon
 * @dependency wa-popup
 *
 * @slot - Native `<option>` elements. Each option may set `value`, text, `disabled`, `selected` and `hidden`.
 * @slot label - The combobox's label. Alternatively, you can use the `label` attribute.
 * @slot hint - Text that describes how to use the combobox. Alternatively, you can use the `hint` attribute.
 * @slot start - An element, such as `<wa-icon>`, placed at the start of the control.
 * @slot end - An element, such as `<wa-icon>`, placed at the end of the control.
 * @slot clear-icon - An icon to use in lieu of the default clear icon.
 * @slot expand-icon - An icon to use in lieu of the default expand icon.
 *
 * @event blur - Emitted when the control loses focus.
 * @event change - Emitted after a user commits a value change, following the `input` event.
 * @event focus - Emitted when the control gains focus.
 * @event input - Emitted when a user commits a value change, including tag removal, option creation and cleared values.
 * @event wa-clear - Emitted when the clear button is activated. The event has no detail.
 * @event wa-create - Emitted before a new option is created from typed text. Call `event.preventDefault()` to cancel
 *  creation. The event `detail` contains `{ inputValue: string }`.
 * @event wa-hide - Emitted when the listbox closes.
 * @event wa-invalid - Emitted when the form control has been checked for validity and its constraints aren't satisfied.
 * @event wa-show - Emitted when the listbox opens.
 *
 * @csspart form-control - The form control wrapper that contains the label, input and hint.
 * @csspart form-control-label - The label.
 * @csspart form-control-input - The wrapper around the combobox input and listbox.
 * @csspart combobox - The bordered control box.
 * @csspart input-wrapper - The bordered control box, an alias of `combobox`.
 * @csspart start - The container that wraps the `start` slot.
 * @csspart end - The container that wraps the `end` slot.
 * @csspart tags - The container that holds selected tags in multiple mode.
 * @csspart display-input - The text input that filters options and shows the selected label.
 * @csspart input - The internal `<input>` control, an alias of `display-input`.
 * @csspart clear-button - The clear button.
 * @csspart expand-icon - The expand icon.
 * @csspart listbox - The popup listbox.
 * @csspart no-results - The row shown when the current filter matches no options.
 * @csspart create-option - The row that creates a new option from the current query.
 * @csspart hint - The hint's wrapper.
 *
 * @cssstate blank - The combobox has no selected value.
 */
@customElement('wa-pcs-combobox')
export default class WaPcsCombobox extends WebAwesomeFormAssociatedElement {
  static css = [sizeStyles, formControlStyles, styles];

  static shadowRootOptions = { ...WebAwesomeFormAssociatedElement.shadowRootOptions, delegatesFocus: true };

  static get validators(): Validator[] {
    return isServer ? [] : [...super.validators, comboboxValidator()];
  }

  /** Default label overrides applied to every instance of this component. */
  static get defaultLabels(): PcsLabels {
    return getPcsDefaultLabels(WaPcsCombobox);
  }

  static set defaultLabels(value: PcsLabels) {
    setPcsDefaultLabels(WaPcsCombobox, value);
  }

  assumeInteractionOn = ['blur', 'input'];

  private readonly hasSlotController = new HasSlotController(this, 'hint', 'label');

  /** @internal Localization controller used by validators and templates. */
  readonly localize = new PcsLocalizeController(this);

  @query('input') inputEl!: HTMLInputElement;
  @query('.listbox') listboxEl?: HTMLElement;

  private _rawValue: string | string[] | null = null;
  private _defaultValue: string | null = null;
  private _labels: PcsLabels = {};
  private observer: MutationObserver | null = null;
  private hostController: AbortController | null = null;
  private openController: AbortController | null = null;
  private syncQueued = false;
  private activeOption: HTMLOptionElement | null = null;
  private lastAnnouncement = '';
  private isOpenState = false;
  private hydrationSynced = false;

  @state() private selectedValues: string[] = [];
  @state() private query = '';
  @state() private hasCreateRow = false;
  @state() private hasNoResults = false;
  @state() private createActive = false;

  /** The combobox's label. If you need to display HTML, use the `label` slot instead. */
  @property() label = '';

  /** The combobox's hint. If you need to display HTML, use the `hint` slot instead. */
  @property({ attribute: 'hint' }) hint = '';

  /**
   * Only required for SSR. Set to `true` if you're slotting in a `label` element so the server-rendered markup
   * includes the label before the component hydrates on the client.
   */
  @property({ attribute: 'with-label', type: Boolean }) withLabel = false;

  /**
   * Only required for SSR. Set to `true` if you're slotting in a `hint` element so the server-rendered markup includes
   * the hint before the component hydrates on the client.
   */
  @property({ attribute: 'with-hint', type: Boolean }) withHint = false;

  /** Placeholder text shown when the input is empty. */
  @property() placeholder = '';

  /** The combobox's size. */
  @property({ reflect: true }) size: 'xs' | 's' | 'm' | 'l' | 'xl' = 'm';

  /** The combobox's visual appearance. */
  @property({ reflect: true }) appearance: 'filled' | 'outlined' | 'filled-outlined' = 'outlined';

  /** The preferred placement of the listbox. The actual placement may flip to stay in view. */
  @property({ reflect: true }) placement: 'bottom' | 'top' = 'bottom';

  /** Allows more than one option to be selected. Submitted as repeated entries under `name`. */
  @property({ type: Boolean, reflect: true }) multiple = false;

  /** Allows the user to commit typed text that matches no option as the value. */
  @property({ attribute: 'allow-custom-value', type: Boolean, reflect: true }) allowCustomValue = false;

  /** Allows the user to create a new `<option>` from typed text by confirming it. */
  @property({ attribute: 'allow-create', type: Boolean, reflect: true }) allowCreate = false;

  /** Adds a clear button when the combobox has a value or query text. */
  @property({ attribute: 'with-clear', type: Boolean }) withClear = false;

  /** Draws a pill-style combobox with rounded edges. */
  @property({ type: Boolean, reflect: true }) pill = false;

  /** Makes the combobox a required field. */
  @property({ type: Boolean, reflect: true }) required = false;

  /**
   * Indicates whether or not the listbox is open. Toggle this attribute or call `show()` and `hide()`; the attribute
   * reflects the open state.
   */
  @property({ type: Boolean, reflect: true }) open = false;

  /**
   * The maximum number of selected tags shown in multiple mode. Use `0` or a negative value for no limit. A missing or
   * invalid value falls back to `3`. All options stay searchable regardless of the visible tag count.
   */
  @property({ attribute: 'max-options-visible', type: Number }) maxOptionsVisible = 3;

  /**
   * Optional custom filter, called with each option and the lower-cased, trimmed query. Return `true` to show the
   * option.
   */
  @property({ attribute: false }) filter: ((option: HTMLOptionElement, query: string) => boolean) | null = null;

  /** @internal */
  get validationTarget(): HTMLElement | undefined {
    return this.inputEl || undefined;
  }

  /**
   * Label overrides for this element. Accepts a plain object with catalog keys, or a JSON object attribute. Invalid
   * JSON, unknown keys and invalid values are ignored and fall back to registered translations.
   */
  // The base form control exposes `labels` as its `<label>` elements. PerunCS elements use the same name for
  // localization overrides, so the public type is widened to stay compatible with the base class.
  get labels(): any {
    return this._labels;
  }

  @property({ attribute: 'labels', converter: pcsLabelsConverter })
  set labels(value: PcsLabels) {
    const next = sanitizePcsLabels(value);

    if (!samePcsLabels(this._labels, next)) {
      this._labels = next;
      this.requestUpdate('labels');
    }
  }

  /**
   * The default value of the form control, taken from the HTML `value` attribute in single mode. In multiple mode the
   * `value` attribute is ignored and `<option selected>` supplies declarative defaults.
   */
  get defaultValue(): string | null {
    return this.multiple ? null : this._defaultValue;
  }

  @property({ attribute: 'value' })
  set defaultValue(value: string | null) {
    const next = value == null || value === '' ? null : String(value);

    if (next === this._defaultValue) {
      return;
    }

    this._defaultValue = next;
    this.syncSelection();
  }

  /**
   * The combobox's value. In single mode this is a string or `null`; in multiple mode it is an array of strings.
   * Assigning this property sets the live value (including an empty array before upgrade) and emits no events.
   */
  get value(): string | string[] | null {
    if (this.multiple) {
      return [...this.selectedValues];
    }

    return this.selectedValues[0] ?? null;
  }

  @property({ attribute: false })
  set value(value: string | string[] | FormData | null | undefined) {
    const oldValue = this.value;
    let next: string | string[] | null = null;

    if (value == null) {
      next = this.multiple ? [] : null;
    } else if (typeof FormData !== 'undefined' && value instanceof FormData) {
      const all = this.name ? value.getAll(this.name).map(String) : [];
      next = this.multiple ? all : (all[0] ?? null);
    } else if (Array.isArray(value)) {
      next = value.map(String);
    } else {
      next = String(value);
    }

    const normalized = this.multiple
      ? Array.isArray(next)
        ? uniqueValues(next)
        : next == null || next === ''
          ? []
          : [String(next)]
      : Array.isArray(next)
        ? (next[0] ?? null)
        : next;

    this._rawValue = normalized;
    this.valueHasChanged = true;
    this.requestUpdate('value', oldValue);
    this.syncSelection();
  }

  /** The text currently typed in the input to filter options. */
  get inputValue(): string {
    if (this.inputEl) {
      return this.inputEl.value;
    }

    return this.query;
  }

  /** @internal */
  private get options(): HTMLOptionElement[] {
    const children = (this as unknown as { children?: ArrayLike<Element> }).children;

    if (!children) {
      return [];
    }

    return Array.from(children).filter((child): child is HTMLOptionElement => child.localName === 'option');
  }

  private optionValue(option: HTMLOptionElement): string {
    const attr = option.getAttribute('value');

    if (attr != null) {
      return attr;
    }

    return (option.textContent ?? '').trim();
  }

  private optionLabel(option: HTMLOptionElement): string {
    return (option.getAttribute('label') ?? (option.textContent ?? '').trim()) || this.optionValue(option);
  }

  private isAuthorSelected(option: HTMLOptionElement): boolean {
    return option.hasAttribute('selected') || Boolean((option as { defaultSelected?: boolean }).defaultSelected);
  }

  private isOptionDisabled(option: HTMLOptionElement): boolean {
    return option.hasAttribute('disabled') || (option as { disabled?: boolean }).disabled === true;
  }

  private isOptionFiltered(option: HTMLOptionElement): boolean {
    return option.hasAttribute('data-pcs-filtered');
  }

  private labelForValue(value: string): string {
    const option = this.options.find(item => this.optionValue(item) === value);

    return option ? this.optionLabel(option) : value;
  }

  private effectiveMaxOptionsVisible(): number {
    const value = this.maxOptionsVisible as unknown;
    const number = typeof value === 'number' ? value : value == null || value === '' ? 3 : Number(value);

    return Number.isFinite(number) ? Math.trunc(number) : 3;
  }

  private computeSelectedValues(): string[] {
    const options = this.options;

    if (this.valueHasChanged) {
      if (this.multiple) {
        const raw = Array.isArray(this._rawValue) ? this._rawValue : this._rawValue == null ? [] : [this._rawValue];

        return uniqueValues(raw.map(String));
      }

      const raw = Array.isArray(this._rawValue) ? (this._rawValue[0] ?? null) : this._rawValue;

      return raw == null || raw === '' ? [] : [String(raw)];
    }

    if (this.multiple) {
      return uniqueValues(
        options.filter(option => this.isAuthorSelected(option)).map(option => this.optionValue(option)),
      );
    }

    if (this._defaultValue != null && this._defaultValue !== '') {
      return [this._defaultValue];
    }

    const selected = options.find(option => this.isAuthorSelected(option));

    return selected ? [this.optionValue(selected)] : [];
  }

  private syncSelection(): void {
    // Server renders cannot see light-DOM options, so the first client render must match that empty state
    // and apply option-derived state only after hydration.
    if (isServer || (this.didSSR && !this.hasUpdated)) {
      return;
    }

    const options = this.options;
    const values = this.computeSelectedValues();

    for (const option of options) {
      if (!option.id) {
        option.id = `pcs-combobox-opt-${++nextOptionId}`;
      }

      if (option.getAttribute('role') !== 'option') {
        option.setAttribute('role', 'option');
      }

      const selected = values.includes(this.optionValue(option));

      try {
        (option as HTMLOptionElement).selected = selected;
      } catch {
        // Ignore a non-standard option-like node.
      }

      option.setAttribute('aria-selected', selected ? 'true' : 'false');
    }

    if (!sameValues(this.selectedValues, values)) {
      this.selectedValues = values;
    }

    this.customStates.set('blank', values.length === 0);

    try {
      this.updateFormValue(this.value);
    } catch {
      // Element internals may not be available in every test shim.
    }

    this.updateValidity();

    if (this.isOpenState) {
      this.refreshFilter();
    } else {
      this.syncClosedInput();
    }
  }

  private syncOptions(): void {
    if (isServer || !this.isConnected || (this.didSSR && !this.hasUpdated)) {
      return;
    }

    this.syncSelection();
  }

  private scheduleOptionSync(): void {
    if (isServer || this.syncQueued) {
      return;
    }

    this.syncQueued = true;
    queueMicrotask(() => {
      this.syncQueued = false;

      if (!isServer && this.isConnected) {
        this.syncOptions();
      }
    });
  }

  private closedLabel(): string {
    if (this.multiple || this.selectedValues.length === 0) {
      return '';
    }

    return this.labelForValue(this.selectedValues[0]);
  }

  private inputDisplayValue(): string {
    if (this.open) {
      return this.query;
    }

    return this.multiple ? '' : this.closedLabel();
  }

  private syncClosedInput(): void {
    if (this.inputEl && !this.open) {
      const next = this.multiple ? '' : this.closedLabel();

      if (this.inputEl.value !== next) {
        this.inputEl.value = next;
      }
    }
  }

  private effectiveQuery(): string {
    if (!this.multiple && this.query === this.closedLabel()) {
      return '';
    }

    return this.query.trim().toLocaleLowerCase();
  }

  private navigableOptions(): HTMLOptionElement[] {
    return this.options.filter(
      option => !option.hasAttribute('hidden') && !this.isOptionFiltered(option) && !this.isOptionDisabled(option),
    );
  }

  /** @internal */
  private refreshFilter(): void {
    if (isServer || !this.isConnected) {
      return;
    }

    if (!this.isOpenState) {
      for (const option of this.options) {
        option.removeAttribute('data-pcs-filtered');
      }

      this.hasCreateRow = false;
      this.hasNoResults = false;
      this.clearActiveOption();
      return;
    }

    const query = this.effectiveQuery();
    const options = this.options;

    for (const option of options) {
      const matches =
        !query ||
        (this.filter
          ? Boolean(this.filter(option, query))
          : this.optionLabel(option).toLocaleLowerCase().includes(query));

      if (matches) {
        option.removeAttribute('data-pcs-filtered');
      } else {
        option.setAttribute('data-pcs-filtered', '');
      }
    }

    const visible = options.filter(option => !option.hasAttribute('hidden') && !this.isOptionFiltered(option));
    const exactMatch =
      query !== '' && visible.some(option => this.optionLabel(option).trim().toLocaleLowerCase() === query);
    const create = Boolean(this.allowCreate && query !== '' && !exactMatch);
    const noResults = query !== '' && visible.length === 0 && !create;

    this.hasCreateRow = create;
    this.hasNoResults = noResults;

    const navigable = visible.filter(option => !this.isOptionDisabled(option));

    if (navigable.length > 0) {
      if (!this.activeOption || !navigable.includes(this.activeOption)) {
        const selected = navigable.find(option => this.selectedValues.includes(this.optionValue(option)));

        this.setActiveOption(selected ?? navigable[0]);
      }
    } else if (create) {
      this.setActiveCreate();
    } else {
      this.clearActiveOption();
    }

    if (create && !this.createActive && navigable.length === 0) {
      this.setActiveCreate();
    }

    const count = visible.length + (create ? 1 : 0);
    const message =
      count === 0
        ? this.localize.term('noResultsAnnouncement')
        : count === 1
          ? this.localize.term('oneResult')
          : this.localize.term('results', count);

    if (message !== this.lastAnnouncement) {
      this.lastAnnouncement = message;

      if (query !== '' || this.isOpenState) {
        announce(message);
      }
    }
  }

  private scrollOptionIntoView(option: HTMLOptionElement): void {
    const listbox = this.listboxEl;

    if (!option || !listbox || !this.open) {
      return;
    }

    const optionRect = option.getBoundingClientRect();
    const listboxRect = listbox.getBoundingClientRect();

    if (listboxRect.height === 0) {
      return;
    }

    if (optionRect.top < listboxRect.top) {
      listbox.scrollTop -= listboxRect.top - optionRect.top;
    } else if (optionRect.bottom > listboxRect.bottom) {
      listbox.scrollTop += optionRect.bottom - listboxRect.bottom;
    }
  }

  private updateActiveDescendant(target: HTMLElement | null, fallbackId?: string): void {
    const input = this.inputEl;

    if (!input) {
      return;
    }

    if ('ariaActiveDescendantElement' in input) {
      try {
        (input as unknown as { ariaActiveDescendantElement: Element | null }).ariaActiveDescendantElement = target;
      } catch {
        // Fall back to the attribute below.
      }
    }

    if (target && fallbackId) {
      input.setAttribute('aria-activedescendant', fallbackId);
    } else if (!target) {
      input.removeAttribute('aria-activedescendant');
    }
  }

  private setActiveOption(option: HTMLOptionElement | null): void {
    if (this.activeOption && this.activeOption !== option) {
      this.activeOption.removeAttribute('data-pcs-current');
    }

    this.activeOption = option;

    if (this.createActive) {
      this.createActive = false;
    }

    if (option) {
      option.setAttribute('data-pcs-current', '');
      this.updateActiveDescendant(option, option.id || undefined);
      this.scrollOptionIntoView(option);
    } else {
      this.updateActiveDescendant(null);
    }
  }

  private setActiveCreate(): void {
    if (this.activeOption) {
      this.activeOption.removeAttribute('data-pcs-current');
    }

    this.activeOption = null;

    if (!this.createActive) {
      this.createActive = true;
    }

    this.updateActiveDescendant(null);
    this.inputEl?.setAttribute('aria-activedescendant', 'create-option');
  }

  private clearActiveOption(): void {
    if (this.activeOption) {
      this.activeOption.removeAttribute('data-pcs-current');
    }

    this.activeOption = null;

    if (this.createActive) {
      this.createActive = false;
    }

    this.updateActiveDescendant(null);
  }

  private navigate(direction: number): void {
    const navigable = this.navigableOptions();

    if (navigable.length === 0) {
      if (this.hasCreateRow) {
        this.setActiveCreate();
      }

      return;
    }

    if (this.createActive) {
      this.setActiveOption(direction > 0 ? navigable[0] : navigable[navigable.length - 1]);
      return;
    }

    const index = this.activeOption ? navigable.indexOf(this.activeOption) : -1;
    let next = index + direction;

    if (next < 0) {
      next = navigable.length - 1;
    }

    if (next >= navigable.length) {
      next = 0;
    }

    this.setActiveOption(navigable[next]);
  }

  private navigateTo(index: number): void {
    const navigable = this.navigableOptions();

    if (navigable.length === 0) {
      return;
    }

    const next = Math.max(0, Math.min(index, navigable.length - 1));
    this.setActiveOption(navigable[next]);
  }

  private commitValues(
    values: string[],
    options: { emit?: boolean; close?: boolean; clearQuery?: boolean } = {},
  ): void {
    const oldValue = this.value;
    const normalized = this.multiple ? uniqueValues(values) : values.slice(0, 1);

    this._rawValue = this.multiple ? normalized : (normalized[0] ?? null);
    this.valueHasChanged = true;

    if (options.clearQuery !== false && this.multiple) {
      this.query = '';

      if (this.inputEl) {
        this.inputEl.value = '';
      }
    }

    this.requestUpdate('value', oldValue);
    this.syncSelection();

    if (options.emit !== false) {
      this.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true }));
      this.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
    }

    if (options.close) {
      this.open = false;
    }
  }

  private selectOption(option: HTMLOptionElement): void {
    if (this.isOptionDisabled(option)) {
      return;
    }

    const value = this.optionValue(option);

    if (this.multiple) {
      const selected = this.selectedValues.includes(value);
      const next = selected ? this.selectedValues.filter(item => item !== value) : [...this.selectedValues, value];

      this.commitValues(next, { emit: true, clearQuery: true });
      this.inputEl?.focus({ preventScroll: true });
    } else {
      this.commitValues([value], { emit: true, close: true });
    }
  }

  private createOptionFromQuery(): void {
    const inputValue = this.query.trim();

    if (!inputValue) {
      return;
    }

    const event = new WaCreateEvent({ inputValue });
    this.dispatchEvent(event);

    if (event.defaultPrevented) {
      return;
    }

    const option = document.createElement('option');
    option.value = inputValue;
    option.textContent = inputValue;
    this.appendChild(option);

    if (!option.id) {
      option.id = `pcs-combobox-opt-${++nextOptionId}`;
    }

    option.setAttribute('role', 'option');
    this.syncOptions();

    if (this.multiple) {
      if (!this.selectedValues.includes(inputValue)) {
        this.commitValues([...this.selectedValues, inputValue], { emit: true, clearQuery: true });
      }

      this.query = '';

      if (this.inputEl) {
        this.inputEl.value = '';
      }

      this.refreshFilter();
      this.inputEl?.focus({ preventScroll: true });
    } else {
      this.commitValues([inputValue], { emit: true, close: true });
    }
  }

  private commitCustomValue(): void {
    if (!this.allowCustomValue) {
      return;
    }

    const value = this.query.trim();

    if (!value) {
      return;
    }

    if (this.multiple) {
      if (!this.selectedValues.includes(value)) {
        this.commitValues([...this.selectedValues, value], { emit: true, clearQuery: true });
      }

      this.query = '';

      if (this.inputEl) {
        this.inputEl.value = '';
      }

      this.refreshFilter();
    } else {
      this.commitValues([value], { emit: true, close: true });
    }
  }

  private handleLabelClick = (): void => {
    this.inputEl?.focus({ preventScroll: true });
  };

  private preventFocusLoss = (event: Event): void => {
    event.preventDefault();
    event.stopPropagation();
  };

  private handleControlMouseDown = (event: MouseEvent): void => {
    if (this.disabled) {
      return;
    }

    const path = event.composedPath();

    if (path.some(node => node instanceof Element && (node.matches('.clear-button') || node.matches('.tag-remove')))) {
      return;
    }

    event.preventDefault();
    const wasOpen = this.open;
    this.inputEl?.focus({ preventScroll: true });
    this.open = !wasOpen;
  };

  private handleHostClick = (event: Event): void => {
    const option = event.composedPath().find(node => node instanceof HTMLOptionElement) as
      | HTMLOptionElement
      | undefined;

    if (!option || !this.options.includes(option)) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    if (this.isOptionDisabled(option)) {
      return;
    }

    this.inputEl?.focus({ preventScroll: true });
    this.selectOption(option);
  };

  private handleHostMouseOver = (event: Event): void => {
    if (!this.isOpenState) {
      return;
    }

    const option = event.composedPath().find(node => node instanceof HTMLOptionElement) as
      | HTMLOptionElement
      | undefined;

    if (!option || !this.options.includes(option) || this.isOptionDisabled(option) || this.isOptionFiltered(option)) {
      return;
    }

    if (this.activeOption !== option) {
      this.setActiveOption(option);
    }
  };

  private handleHostMouseDown = (event: Event): void => {
    const option = event.composedPath().find(node => node instanceof HTMLOptionElement) as
      | HTMLOptionElement
      | undefined;

    if (option && this.options.includes(option)) {
      event.preventDefault();
    }
  };

  private handleFocus = (): void => {
    if (isServer || this.disabled) {
      return;
    }

    if (!this.open) {
      this.open = true;
    }
  };

  private handleInput = (event: Event): void => {
    event.stopPropagation();
    this.query = this.inputEl.value;

    if (!this.open && !this.disabled) {
      this.open = true;
    }

    if (this.isOpenState) {
      this.refreshFilter();
    }
  };

  private handleNativeChange = (event: Event): void => {
    event.stopPropagation();
  };

  private handleKeyDown = (event: KeyboardEvent): void => {
    if (this.disabled) {
      return;
    }

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();

        if (!this.open) {
          this.open = true;
          return;
        }

        this.navigate(1);
        break;

      case 'ArrowUp':
        event.preventDefault();

        if (!this.open) {
          this.open = true;
          return;
        }

        this.navigate(-1);
        break;

      case 'Home':
        if (this.open) {
          event.preventDefault();
          this.navigateTo(0);
        }
        break;

      case 'End':
        if (this.open) {
          event.preventDefault();
          this.navigateTo(this.navigableOptions().length - 1);
        }
        break;

      case 'Enter':
        event.preventDefault();
        event.stopPropagation();

        if (!this.open) {
          this.open = true;
          return;
        }

        if (this.createActive && this.hasCreateRow) {
          this.createOptionFromQuery();
        } else if (this.activeOption) {
          this.selectOption(this.activeOption);
        } else if (this.hasCreateRow && this.query.trim()) {
          this.createOptionFromQuery();
        } else if (this.allowCustomValue && this.query.trim()) {
          this.commitCustomValue();
        }
        break;

      case ' ':
        if (this.multiple && this.open && this.activeOption) {
          event.preventDefault();
          event.stopPropagation();
          this.selectOption(this.activeOption);
        }
        break;

      case 'Escape':
        if (this.open) {
          event.preventDefault();
          event.stopPropagation();
          this.open = false;
          this.inputEl?.focus({ preventScroll: true });
        }
        break;

      case 'Tab':
        if (this.open) {
          this.open = false;
        }
        break;

      case 'Backspace':
        if (this.multiple && this.inputEl.value === '' && this.selectedValues.length > 0) {
          const next = this.selectedValues.slice(0, -1);
          this.commitValues(next, { emit: true });
        }
        break;

      default:
        break;
    }
  };

  private handleClearClick = (event: MouseEvent): void => {
    event.preventDefault();
    event.stopPropagation();

    if (this.disabled) {
      return;
    }

    const oldValue = this.value;
    const hadSelection = this.selectedValues.length > 0 || this.query.length > 0;
    this._rawValue = this.multiple ? [] : null;
    this.valueHasChanged = true;
    this.query = '';

    if (this.inputEl) {
      this.inputEl.value = '';
    }

    this.requestUpdate('value', oldValue);
    this.syncSelection();

    if (hadSelection) {
      this.dispatchEvent(new WaClearEvent());
      this.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true }));
      this.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
    }

    if (this.isOpenState) {
      this.refreshFilter();
    }

    this.inputEl?.focus({ preventScroll: true });
  };

  private handleTagRemove = (event: MouseEvent, value: string): void => {
    event.preventDefault();
    event.stopPropagation();

    if (this.disabled) {
      return;
    }

    const next = this.selectedValues.filter(item => item !== value);
    this.commitValues(next, { emit: true });
    this.inputEl?.focus({ preventScroll: true });
  };

  private handleCreateClick = (event: MouseEvent): void => {
    event.preventDefault();
    event.stopPropagation();
    this.createOptionFromQuery();
    this.inputEl?.focus({ preventScroll: true });
  };

  private handleCreateHover = (): void => {
    if (this.isOpenState && this.hasCreateRow) {
      this.setActiveCreate();
    }
  };

  private handleSlotChange = (): void => {
    this.scheduleOptionSync();
  };

  private handleDocumentPointerDown = (event: Event): void => {
    if (!event.composedPath().includes(this)) {
      this.open = false;
    }
  };

  private handleDocumentFocusIn = (event: Event): void => {
    if (!event.composedPath().includes(this)) {
      this.open = false;
    }
  };

  private handleDocumentKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && this.open) {
      event.preventDefault();
      event.stopPropagation();
      this.open = false;
      this.inputEl?.focus({ preventScroll: true });
    }
  };

  private attachOpenListeners(): void {
    if (isServer || typeof document === 'undefined') {
      return;
    }

    this.openController?.abort();
    const controller = new AbortController();
    this.openController = controller;
    const { signal } = controller;
    document.addEventListener('pointerdown', this.handleDocumentPointerDown, { capture: true, signal });
    document.addEventListener('focusin', this.handleDocumentFocusIn, { signal });
    document.addEventListener('keydown', this.handleDocumentKeyDown, { signal });
  }

  private detachOpenListeners(): void {
    this.openController?.abort();
    this.openController = null;
  }

  private prepareOpen(): void {
    if (!this.multiple) {
      this.query = this.closedLabel();

      if (this.inputEl) {
        this.inputEl.value = this.query;

        try {
          this.inputEl.select();
        } catch {
          // Selection is a progressive enhancement.
        }
      }
    } else {
      this.query = '';

      if (this.inputEl) {
        this.inputEl.value = '';
      }
    }

    this.lastAnnouncement = '';
    this.refreshFilter();
  }

  private handleClosed(): void {
    this.detachOpenListeners();
    this.query = '';

    if (this.inputEl) {
      this.inputEl.value = this.multiple ? '' : this.closedLabel();
    }

    this.hasCreateRow = false;
    this.hasNoResults = false;
    this.clearActiveOption();
    this.lastAnnouncement = '';
  }

  private handleOpenChange(): void {
    const shouldOpen = this.open && !this.disabled;

    if (shouldOpen === this.isOpenState) {
      if (this.open !== shouldOpen) {
        this.open = shouldOpen;
      }

      return;
    }

    if (shouldOpen) {
      const event = new WaShowEvent();
      this.dispatchEvent(event);

      if (event.defaultPrevented) {
        this.open = false;
        return;
      }

      this.isOpenState = true;
      this.attachOpenListeners();
      this.prepareOpen();
    } else {
      const event = new WaHideEvent(undefined, { cancelable: !this.disabled });
      this.dispatchEvent(event);

      if (event.defaultPrevented) {
        this.open = true;
        return;
      }

      this.isOpenState = false;
      this.handleClosed();
    }
  }

  private observeOptions(): void {
    if (isServer || typeof MutationObserver === 'undefined') {
      return;
    }

    this.observer?.disconnect();
    this.observer = new MutationObserver(() => this.scheduleOptionSync());
    this.observer.observe(this, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['value', 'disabled', 'selected', 'hidden'],
    });
  }

  connectedCallback(): void {
    super.connectedCallback();

    if (isServer) {
      return;
    }

    this.hostController?.abort();
    this.hostController = new AbortController();
    const { signal } = this.hostController;
    this.addEventListener('click', this.handleHostClick, { signal });
    this.addEventListener('mouseover', this.handleHostMouseOver, { signal });
    this.addEventListener('mousedown', this.handleHostMouseDown, { signal });
    this.observeOptions();
    this.syncOptions();
  }

  disconnectedCallback(): void {
    this.observer?.disconnect();
    this.observer = null;
    this.hostController?.abort();
    this.hostController = null;
    this.detachOpenListeners();
    this.syncQueued = false;
    super.disconnectedCallback();
  }

  protected willUpdate(changedProperties: PropertyValues): void {
    if (!isServer && (changedProperties.has('name') || changedProperties.has('multiple'))) {
      this.updateFormValue(this.value);
    }

    super.willUpdate(changedProperties);
  }

  updated(changedProperties: PropertyValues): void {
    super.updated(changedProperties);

    if (isServer) {
      return;
    }

    if (this.didSSR && !this.hydrationSynced) {
      this.hydrationSynced = true;
      this.syncOptions();
    }

    if (changedProperties.has('multiple')) {
      const oldValue = this.value;

      if (this.valueHasChanged) {
        if (this.multiple && !Array.isArray(this._rawValue)) {
          this._rawValue = this._rawValue == null || this._rawValue === '' ? [] : [this._rawValue];
        } else if (!this.multiple && Array.isArray(this._rawValue)) {
          this._rawValue = this._rawValue[0] ?? null;
        }
      }

      this.query = '';

      if (this.inputEl) {
        this.inputEl.value = '';
      }

      this.requestUpdate('value', oldValue);
      this.syncSelection();
    }

    if (changedProperties.has('disabled') && this.disabled && this.open) {
      this.isOpenState = false;
      this.handleClosed();
      this.open = false;
    }

    if (changedProperties.has('open')) {
      this.handleOpenChange();
    }

    if (
      changedProperties.has('selectedValues') ||
      changedProperties.has('value') ||
      changedProperties.has('defaultValue') ||
      changedProperties.has('required')
    ) {
      this.customStates.set('blank', this.selectedValues.length === 0);
      this.updateValidity();
    }

    if (changedProperties.has('labels') || changedProperties.has('lang') || changedProperties.has('dir')) {
      this.refreshFilter();
    }
  }

  formResetCallback(): void {
    const oldValue = this.value;
    this._rawValue = null;
    this.valueHasChanged = false;
    this.query = '';

    if (!isServer && this.inputEl) {
      this.inputEl.value = '';
    }

    this.requestUpdate('value', oldValue);
    super.formResetCallback();

    if (!isServer) {
      this.syncSelection();
      this.updateFormValue(this.value);
    }
  }

  /** Shows the listbox. */
  async show(): Promise<void> {
    if (this.disabled) {
      this.open = false;
      return;
    }

    this.open = true;
    await this.updateComplete;
  }

  /** Hides the listbox. */
  async hide(): Promise<void> {
    this.open = false;
    await this.updateComplete;
  }

  /** Sets focus on the combobox input. */
  focus(options?: FocusOptions): void {
    this.inputEl?.focus(options);
  }

  /** Removes focus from the combobox input. */
  blur(): void {
    this.inputEl?.blur();
  }

  private renderTags() {
    if (!this.multiple) {
      return nothing;
    }

    const max = this.effectiveMaxOptionsVisible();
    const selected = this.selectedValues;
    const visible = max > 0 ? selected.slice(0, max) : selected;
    const overflow = max > 0 ? selected.length - visible.length : 0;

    return html`
      <div part="tags" class="tags">
        ${visible.map(value => {
          const label = this.labelForValue(value);
          const removeLabel = this.localize.term('removeTag', label);

          return html`
            <span class="tag">
              <span class="tag-label">${label}</span>
              <button
                class="tag-remove"
                type="button"
                aria-label=${removeLabel}
                ?disabled=${this.disabled}
                @mousedown=${this.preventFocusLoss}
                @click=${(event: MouseEvent) => this.handleTagRemove(event, value)}
              >
                ×
              </button>
            </span>
          `;
        })}
        ${overflow > 0 ? html`<span class="tag tag-overflow">+${overflow}</span>` : ''}
      </div>
    `;
  }

  render() {
    const hasLabelSlot = this.hasSlotController.test('label', 'withLabel');
    const hasHintSlot = this.hasSlotController.test('hint', 'withHint');
    const hasLabel = Boolean(this.label) || hasLabelSlot;
    const hasHint = Boolean(this.hint) || hasHintSlot;
    const showClear = this.withClear && !this.disabled && (this.selectedValues.length > 0 || this.query.length > 0);
    const createLabel = this.localize.term('createOption', this.query.trim());

    return html`
      <div part="form-control" class="form-control">
        <label
          id="label"
          part="form-control-label"
          class=${classMap({ label: true, 'has-label': hasLabel })}
          aria-hidden=${hasLabel ? 'false' : 'true'}
          @click=${this.handleLabelClick}
        >
          <slot name="label">${this.label}</slot>
        </label>

        <div part="form-control-input" class="form-control-input">
          <wa-popup
            class="combobox-popup"
            placement=${this.placement}
            distance="4"
            ?active=${this.open}
            flip
            shift
            sync="width"
            auto-size="vertical"
            auto-size-padding="10"
          >
            <div part="combobox input-wrapper" class="combobox" slot="anchor" @mousedown=${this.handleControlMouseDown}>
              <slot name="start" part="start" class="start"></slot>

              ${this.multiple ? this.renderTags() : ''}

              <input
                part="display-input input"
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
                aria-describedby="hint"
                aria-required=${this.required ? 'true' : 'false'}
                aria-labelledby=${ifDefined(hasLabel ? 'label' : undefined)}
                aria-label=${ifDefined(hasLabel ? undefined : this.localize.term('searchOptions'))}
                placeholder=${ifDefined(this.placeholder || undefined)}
                ?disabled=${this.disabled}
                .value=${this.inputDisplayValue()}
                @input=${this.handleInput}
                @change=${this.handleNativeChange}
                @focus=${this.handleFocus}
                @keydown=${this.handleKeyDown}
              />

              ${showClear
                ? html`
                    <button
                      part="clear-button"
                      class="clear-button"
                      type="button"
                      tabindex="-1"
                      aria-label=${this.localize.term('clearEntry')}
                      ?disabled=${this.disabled}
                      @mousedown=${this.preventFocusLoss}
                      @click=${this.handleClearClick}
                    >
                      <slot name="clear-icon">
                        <wa-icon name="circle-xmark" library="system" variant="regular"></wa-icon>
                      </slot>
                    </button>
                  `
                : ''}

              <slot name="end" part="end" class="end"></slot>

              <span part="expand-icon" class="expand-icon" aria-hidden="true">
                <slot name="expand-icon">
                  <wa-icon name="chevron-down" library="system" variant="solid"></wa-icon>
                </slot>
              </span>
            </div>

            <div
              id="listbox"
              part="listbox"
              class="listbox"
              role="listbox"
              aria-labelledby="label"
              aria-multiselectable=${this.multiple ? 'true' : 'false'}
              tabindex="-1"
            >
              <slot id="options-slot" @slotchange=${this.handleSlotChange}></slot>
              ${this.hasCreateRow
                ? html`
                    <div
                      id="create-option"
                      part="create-option"
                      class=${classMap({ 'create-option': true, current: this.createActive })}
                      role="option"
                      aria-selected=${this.createActive ? 'true' : 'false'}
                      @mousedown=${this.preventFocusLoss}
                      @mouseenter=${this.handleCreateHover}
                      @click=${this.handleCreateClick}
                    >
                      ${createLabel}
                    </div>
                  `
                : ''}
              ${this.hasNoResults
                ? html`<div part="no-results" class="no-results">${this.localize.term('noResults')}</div>`
                : ''}
            </div>
          </wa-popup>
        </div>

        <slot
          id="hint"
          name="hint"
          part="hint"
          class=${classMap({ 'has-slotted': hasHintSlot, 'has-hint': Boolean(this.hint) })}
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
