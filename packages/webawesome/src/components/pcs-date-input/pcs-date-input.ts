import { html, isServer, nothing, type PropertyValues } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';
import { live } from 'lit/directives/live.js';
import { WaClearEvent } from '../../events/clear.js';
import { announce } from '../../internal/live-announcer.js';
import type { PcsTermKey } from '../../internal/pcs/catalog.js';
import controlStyles from '../../internal/pcs/control.styles.js';
import {
  datePattern,
  dayPeriods,
  formatClock,
  formatDate,
  formatSelection,
  formatTime,
  hourOnClockFace,
  isUnavailable,
  longSelection,
  normalizeDateTimeBound,
  parseInterval,
  parseSelection,
  parseTime,
  parseTyped,
  rangePresets,
  resolveLocale,
  snapMinutes,
  stepTimeByMinutes,
  todayIso,
  usesHour12,
  type PcsDateRange,
} from '../../internal/pcs/date-grid.js';
import { PcsLocalized } from '../../internal/pcs/localized.js';
import { isComposingKey, PopupController } from '../../internal/pcs/popup-controller.js';
import { HasSlotController } from '../../internal/slot.js';
import { WebAwesomeFormAssociatedElement, type Validator } from '../../internal/webawesome-form-associated-element.js';
import formControlStyles from '../../styles/component/form-control.styles.js';
import segmentedFieldStyles from '../../styles/component/segmented-field.styles.js';
import sizeStyles from '../../styles/component/size.styles.js';
import '../button/button.js';
import '../icon/icon.js';
import '../pcs-date-picker/pcs-date-picker.js';
import type WaPcsDatePicker from '../pcs-date-picker/pcs-date-picker.js';
import '../popup/popup.js';
import styles from './pcs-date-input.styles.js';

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

const contain = (event: Event) => event.stopPropagation();
const keepFocus = (event: Event) => event.preventDefault();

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
@customElement('wa-pcs-date-input')
export default class WaPcsDateInput extends PcsLocalized(WebAwesomeFormAssociatedElement) {
  static css = [sizeStyles, formControlStyles, segmentedFieldStyles, controlStyles, styles];

  static shadowRootOptions = { ...WebAwesomeFormAssociatedElement.shadowRootOptions, delegatesFocus: true };

  private readonly hasSlotController = new HasSlotController(this, 'hint', 'label');

  private readonly popup = new PopupController(this, {
    available: () => !this.disabled && !this.readOnly,
    opened: () => this.wide!.addEventListener('change', this.handleWidthChange),
    closed: () => this.wide!.removeEventListener('change', this.handleWidthChange),
    escaped: () => this.discardDraft(),
  });

  @query('input.input') override input!: HTMLInputElement;
  @query('wa-pcs-date-picker') private calendar?: WaPcsDatePicker;
  @query('.hour') private hourInput?: HTMLInputElement;
  @query('.minute') private minuteInput?: HTMLInputElement;

  /** @internal */
  override validators: Validator[] = [{ checkValidity: () => this.check() }];

  private rawValue = '';
  /** Matches while the window has room for two months next to the quick ranges. */
  private wide?: MediaQueryList;

  @state() private selection: PcsDateRange = { from: '', to: '' };
  @state() private time = '00:00';
  /** Text that the user typed and that is not committed, or null. */
  @state() private draft: string | null = null;
  /** The label key that says why the draft cannot be committed. */
  @state() private draftError: 'invalid' | 'unavailable' | null = null;

  /**
   * The value: `yyyy-MM-dd`, `yyyy-MM-ddTHH:mm` in date-time mode, or `from/to` in range mode. It is empty when there is
   * no complete date. The attribute is also the value that a form reset restores. Setting it emits no events.
   */
  @property({ attribute: 'value' })
  get value(): string {
    const days = formatSelection(this.selection, this.range);

    return days && this.hasTime ? `${days}T${this.time}` : days;
  }

  set value(raw: string | null | undefined) {
    this.rawValue = raw ?? '';
    this.readValue();
  }

  /** The first day of the range, or the selected day in single mode. Empty when there is no value. */
  get from(): string {
    return this.selection.from;
  }

  /** The last day of the range. Empty when there is no value, and in single mode. */
  get to(): string {
    return this.selection.to;
  }

  /** The field's label. If you need to display HTML, use the `label` slot instead. */
  @property() label = '';

  /** The field's hint. If you need to display HTML, use the `hint` slot instead. */
  @property() hint = '';

  /** Placeholder text. Defaults to the date pattern of the locale. */
  @property() placeholder = '';

  /** Makes the field readonly. A readonly field does not open the calendar and is not validated. */
  @property({ attribute: 'readonly', type: Boolean, reflect: true }) readOnly = false;

  /** Makes the field required. */
  @property({ type: Boolean, reflect: true }) required = false;

  /** Adds a clear button while the field has text. */
  @property({ attribute: 'with-clear', type: Boolean }) withClear = false;

  /** Opens or closes the calendar popup. */
  @property({ type: Boolean, reflect: true }) open = false;

  /** What the field holds: a day, or a day with a local time. A range always holds days. */
  @property({ reflect: true }) mode: PcsDateInputMode = 'date';

  /** Selects a range of days. */
  @property({ type: Boolean, reflect: true }) range = false;

  /** Shows the built-in quick ranges next to the calendar of a range field. */
  @property({ type: Boolean }) presets = false;

  /** Quick ranges that replace the built-in ones in a range field. Entries with invalid or reversed days are skipped. */
  @property({ attribute: false }) customPresets: readonly PcsDatePreset[] = [];

  /** The earliest ISO day, or day with time, that the field accepts. */
  @property() min = '';

  /** The latest ISO day, or day with time, that the field accepts. */
  @property() max = '';

  /** The locale of the field text and the calendar. Defaults to the page language. */
  @property() locale = '';

  /** Marks single days unavailable. Called with an ISO day; return `true` to block it. */
  @property({ attribute: false }) isDateDisabled?: (isoDay: string) => boolean;

  /** The field's size. */
  @property({ reflect: true }) size: 'xs' | 's' | 'm' | 'l' | 'xl' = 'm';

  /** The field's visual appearance. */
  @property({ reflect: true }) appearance: 'filled' | 'outlined' | 'filled-outlined' = 'outlined';

  /** Draws a pill-style field with rounded edges. */
  @property({ type: Boolean, reflect: true }) pill = false;

  /** The minutes between two choices of the time controls, from 1 to 30. Entered minutes are rounded to it. */
  @property({ attribute: 'minutes-step', type: Number }) minutesStep = 1;

  /** Shows times on a 12-hour or a 24-hour clock. By default the locale decides. */
  @property({ attribute: 'hour-cycle' }) hourCycle: PcsHourCycle = 'locale';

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

  override connectedCallback() {
    super.connectedCallback();
    this.addEventListener('focusout', this.handleFocusOut);
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    this.removeEventListener('focusout', this.handleFocusOut);
  }

  protected override willUpdate(changedProperties: PropertyValues<this>) {
    if (changedProperties.has('range')) {
      this.readValue();
    }

    if (changedProperties.has('range') || changedProperties.has('mode')) {
      this.updateFormValue(this.value);
    }

    if (this.open && !isServer) {
      this.wide ??= window.matchMedia('(min-width: 60em)');
    }

    super.willUpdate(changedProperties);
    this.customStates.set('blank', !this.value);
  }

  override get willValidate(): boolean {
    return super.willValidate && !this.readOnly;
  }

  /** @internal An empty field submits nothing. */
  protected override updateFormValue(value: string) {
    super.updateFormValue(value || null);
  }

  override formResetCallback() {
    this.value = this.getAttribute('value');
    this.updateFormValue(this.value);
    super.formResetCallback();
  }

  /** Sets focus on the text input. */
  override focus(options?: FocusOptions) {
    this.input?.focus(options);
  }

  /** Removes focus from the text input. */
  override blur() {
    this.input?.blur();
  }

  /** Opens the calendar popup. */
  async show() {
    this.open = true;
    await this.updateComplete;
  }

  /** Closes the calendar popup. */
  async hide() {
    this.open = false;
    await this.updateComplete;
  }

  private get hasTime() {
    return this.mode === 'datetime' && !this.range;
  }

  private get activeLocale() {
    return resolveLocale(this.locale, this.localize.lang());
  }

  private get hour12() {
    return this.hourCycle === '12' || (this.hourCycle !== '24' && usesHour12(this.activeLocale));
  }

  private get limits() {
    const { isDateDisabled } = this;
    const [min, max] = [this.min, this.max].map(bound => normalizeDateTimeBound(bound).slice(0, 10));

    return { min, max, isDateDisabled };
  }

  /** True when an end of the selection cannot be chosen. */
  private isBlocked({ from, to }: PcsDateRange) {
    return [from, to].some(day => day && isUnavailable(day, this.limits));
  }

  private get text() {
    const { from, to } = this.selection;
    const locale = this.activeLocale;

    if (!this.value) {
      return '';
    }

    if (this.range) {
      return `${formatDate(from, locale)} – ${formatDate(to, locale)}`;
    }

    return this.hasTime
      ? `${formatDate(from, locale)} ${formatClock(this.time, this.hour12, locale)}`
      : formatDate(from, locale);
  }

  private get pattern() {
    const term = (key: PcsTermKey) => this.localize.term(key);
    const day = datePattern(this.activeLocale, {
      year: term('patternYear'),
      month: term('patternMonth'),
      day: term('patternDay'),
    });

    if (this.range) {
      return `${day} – ${day}`;
    }

    return this.hasTime ? `${day} ${term('patternHour')}:${term('patternMinute')}` : day;
  }

  private get quickRanges(): readonly PcsDatePreset[] {
    if (!this.range) {
      return [];
    }

    if (this.customPresets?.length) {
      return this.customPresets.filter(({ from, to }) => parseInterval(`${from}/${to}`));
    }

    return this.presets
      ? rangePresets(todayIso()).map(({ id, from, to }) => ({ label: this.localize.term(`presets.${id}`), from, to }))
      : [];
  }

  /** The first failed constraint, as the validity flag and the label key of its message. */
  private get problem(): [Exclude<keyof ValidityState, 'valid'>, PcsTermKey] | null {
    const { from, to } = this.selection;

    if (this.draftError) {
      return ['badInput', this.draftError];
    }

    if (!this.value) {
      return this.required ? ['valueMissing', 'missing'] : null;
    }

    // A field without times ignores the time of a bound, and a bound without a time covers the whole day.
    const [min, max] = [this.min, this.max].map(bound =>
      normalizeDateTimeBound(bound).slice(0, this.hasTime ? undefined : 10),
    );
    const comparable = (day: string, bound: string) => `${day}T${this.time}`.slice(0, bound.length);

    if (min && comparable(from, min) < min) {
      return ['rangeUnderflow', 'before'];
    }

    if (max && comparable(to || from, max) > max) {
      return ['rangeOverflow', 'after'];
    }

    return this.isBlocked(this.selection) ? ['customError', 'unavailable'] : null;
  }

  private check(): ReturnType<Validator['checkValidity']> {
    const { problem } = this;

    return problem
      ? { isValid: false, message: this.localize.term(problem[1]), invalidKeys: [problem[0]] }
      : { isValid: true, message: '', invalidKeys: [] };
  }

  private readValue() {
    const { from, to, time } = parseSelection(this.rawValue, this.range);
    this.selection = { from, to };
    this.time = time ?? '00:00';
    this.discardDraft();
  }

  private discardDraft() {
    this.draft = null;
    this.setDraftError(null);
  }

  /** The form may be submitted in the same task, so the validity cannot wait for the next render. */
  private setDraftError(error: 'invalid' | 'unavailable' | null) {
    if (error !== this.draftError) {
      this.draftError = error;
      this.updateValidity();
    }
  }

  private handleWidthChange = () => this.requestUpdate();

  /** Applies a user's choice. The form value is current before the events, so listeners can read the form. */
  private commit(selection: PcsDateRange, time = this.time, isClear = false) {
    const before = this.value;
    this.selection = selection;
    this.time = time;
    this.hasInteracted = true;
    this.discardDraft();
    this.rawValue = this.value;
    this.updateFormValue(this.value);
    this.updateValidity();

    if (isClear) {
      this.dispatchEvent(new WaClearEvent());
    }

    if (this.value !== before) {
      this.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true }));
      this.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
    }
  }

  private commitDraft() {
    if (this.draft === null) {
      return;
    }

    const text = this.draft.trim();
    this.hasInteracted = true;

    if (text === this.text) {
      this.discardDraft();
      return;
    }

    if (!text) {
      this.commit({ from: '', to: '' });
      return;
    }

    const typed = parseTyped(text, this.activeLocale, { range: this.range, withTime: this.hasTime });

    if (!typed || this.isBlocked(typed)) {
      this.setDraftError(typed ? 'unavailable' : 'invalid');
      return;
    }

    this.commit({ from: typed.from, to: typed.to }, typed.time ?? this.time);
    announce(longSelection(typed, this.activeLocale));
  }

  private close() {
    this.open = false;
    this.focus({ preventScroll: true });
  }

  private clear() {
    this.commit({ from: '', to: '' }, this.time, true);
  }

  private async openCalendar() {
    await this.show();

    if (this.popup.isOpen) {
      await this.calendar?.updateComplete;
      this.calendar?.focus();
    }
  }

  private handleFocusOut = (event: FocusEvent) => {
    if (!this.contains(event.relatedTarget as Node | null)) {
      this.commitDraft();
    }
  };

  private handleTyping = (event: Event) => {
    event.stopPropagation();
    this.draft = this.input.value;
    this.setDraftError(null);
  };

  private handleKeyDown = (event: KeyboardEvent) => {
    if (isComposingKey(event)) {
      return;
    }

    if (event.key === 'Enter' && this.draft !== null) {
      event.preventDefault();
      this.commitDraft();
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.commitDraft();
      void this.openCalendar();
    } else if (event.key === 'Escape' && this.draft !== null && !this.open) {
      // While the popup is open, its controller handles Escape.
      event.preventDefault();
      event.stopPropagation();
      this.discardDraft();
    }
  };

  private handleInputClick = () => {
    this.open = true;
  };

  private handleClearClick = () => {
    this.clear();
    this.focus();
  };

  private handleExpandClick = () => {
    if (this.open) {
      this.close();
    } else {
      void this.openCalendar();
    }
  };

  private handleCalendarChange = () => {
    const { from, to } = this.calendar as WaPcsDatePicker;
    this.choose({ from, to });
  };

  /**
   * Commits days or a time from the popup, which then closes unless a time may follow. Answers false, and keeps the popup
   * open, for days that became unavailable after the popup was rendered.
   */
  private choose(selection: PcsDateRange, time = this.time): boolean {
    if (this.isBlocked(selection)) {
      this.calendar!.value = formatSelection(this.selection, this.range);
      // The current value may be the one that became unavailable.
      this.updateValidity();
      this.requestUpdate();
      announce(this.localize.term('unavailable'));
      return false;
    }

    this.commit(selection, time);

    if (!this.hasTime) {
      this.close();
    }

    return true;
  }

  private handleTimeChange = () => {
    const [hour, minute] = [this.hourInput, this.minuteInput].map(input => input?.value.trim() ?? '');

    if (!/^\d{1,2}$/.test(hour) || !/^\d{1,2}$/.test(minute)) {
      // Rendering again puts the committed time back.
      this.requestUpdate();
      return;
    }

    const isPm = this.time >= '12:00';
    const hours = this.hour12
      ? (Math.min(12, Math.max(1, Number(hour))) % 12) + (isPm ? 12 : 0)
      : Math.min(23, Number(hour));

    this.choose(this.selection, formatTime(hours, snapMinutes(Math.min(59, Number(minute)), this.minuteStep)));
    this.requestUpdate();
  };

  private get minuteStep() {
    return Math.min(30, Math.max(1, Math.trunc(this.minutesStep) || 1));
  }

  private stepTime(field: 'hour' | 'minute', direction: 1 | -1) {
    const { h, mi } = parseTime(this.time)!;

    this.choose(
      this.selection,
      field === 'hour'
        ? formatTime((h + direction + 24) % 24, mi)
        : stepTimeByMinutes(this.time, direction, this.minuteStep),
    );
  }

  private renderTimeField(field: 'hour' | 'minute', value: string) {
    const name = field === 'hour' ? 'Hour' : 'Minute';
    const step = (direction: 1 | -1) => html`
      <button
        class="step"
        type="button"
        tabindex="-1"
        aria-label=${this.localize.term(`${direction > 0 ? 'increase' : 'decrease'}${name}`)}
        @mousedown=${keepFocus}
        @click=${() => this.stepTime(field, direction)}
      >
        <wa-icon library="system" name=${direction > 0 ? 'plus' : 'minus'}></wa-icon>
      </button>
    `;

    return html`
      ${step(-1)}
      <input
        class=${field}
        type="text"
        inputmode="numeric"
        maxlength="2"
        autocomplete="off"
        aria-label=${this.localize.term(field)}
        .value=${live(value)}
        @change=${this.handleTimeChange}
        @keydown=${(event: KeyboardEvent) => {
          if (isComposingKey(event)) {
            return;
          }

          if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault();
            this.stepTime(field, event.key === 'ArrowUp' ? 1 : -1);
          } else if (event.key === 'Enter') {
            event.preventDefault();
            this.handleTimeChange();
          }
        }}
      />
      ${step(1)}
    `;
  }

  private renderTime() {
    const { h, mi } = parseTime(this.time)!;
    const { hour12 } = this;
    const { am, pm } = dayPeriods(this.activeLocale);
    const period = (label: string, isPm: boolean) => html`
      <button
        class="toggle"
        type="button"
        aria-pressed=${isPm === h >= 12 ? 'true' : 'false'}
        @click=${() => this.choose(this.selection, formatTime((h % 12) + (isPm ? 12 : 0), mi))}
      >
        ${label}
      </button>
    `;

    return html`
      <div part="time" class="time" role="group" aria-label=${this.localize.term('time')}>
        <span class="time-label">
          <wa-icon library="system" name="clock" variant="regular"></wa-icon>
          ${this.localize.term('time')}
        </span>
        <div class="time-field">
          ${this.renderTimeField('hour', hour12 ? String(hourOnClockFace(h)) : this.time.slice(0, 2))}
          <span aria-hidden="true">:</span>
          ${this.renderTimeField('minute', this.time.slice(3))}
        </div>
        ${hour12
          ? html`<div class="period" role="group" aria-label=${this.localize.term('period')}>
              ${period(am, false)} ${period(pm, true)}
            </div>`
          : nothing}
      </div>
    `;
  }

  private renderPresets(presets: readonly PcsDatePreset[]) {
    return html`
      <div part="presets" class="presets" role="group" aria-label=${this.localize.term('quickRanges')}>
        ${presets.map(
          preset => html`
            <button
              class="toggle preset"
              type="button"
              aria-pressed=${preset.from === this.from && preset.to === this.to ? 'true' : 'false'}
              ?disabled=${this.isBlocked(preset)}
              @click=${() => {
                if (this.choose({ from: preset.from, to: preset.to })) {
                  announce(`${preset.label}: ${longSelection(preset, this.activeLocale)}`);
                }
              }}
            >
              ${preset.label}
            </button>
          `,
        )}
      </div>
    `;
  }

  private renderFooter() {
    const today = { from: todayIso(), to: '' };

    return html`
      <div class="footer">
        ${this.range
          ? nothing
          : html`
              <wa-button
                class="today"
                appearance="plain"
                variant="brand"
                size="s"
                ?disabled=${this.isBlocked(today)}
                @click=${() => {
                  if (this.choose(today)) {
                    announce(longSelection(today, this.activeLocale));
                  }
                }}
              >
                ${this.localize.term('today')}
              </wa-button>
            `}
        <span class="space"></span>
        ${this.required || !this.value
          ? nothing
          : html`
              <wa-button
                class="clear"
                appearance="plain"
                variant="brand"
                size="s"
                @click=${() => {
                  this.clear();
                  this.close();
                }}
              >
                ${this.localize.term('clearEntry')}
              </wa-button>
            `}
        ${this.hasTime
          ? html`
              <wa-button class="done" appearance="accent" variant="brand" size="s" @click=${this.close}>
                ${this.localize.term('done')}
              </wa-button>
            `
          : nothing}
      </div>
    `;
  }

  /** The popup content exists only while the popup is open, so a page with many date fields stays light. */
  private renderPanel(months: number) {
    const presets = this.quickRanges;

    return html`
      ${presets.length > 0 ? this.renderPresets(presets) : nothing}
      <div class="body">
        <wa-pcs-date-picker
          part="calendar"
          .value=${formatSelection(this.selection, this.range)}
          ?range=${this.range}
          min=${this.min}
          max=${this.max}
          lang=${this.localize.lang()}
          dir=${this.localize.dir()}
          locale=${this.locale}
          .labels=${this.labels}
          .isDateDisabled=${this.isDateDisabled}
          .months=${months}
          @change=${this.handleCalendarChange}
        ></wa-pcs-date-picker>
        ${this.hasTime ? this.renderTime() : nothing}
      </div>
      ${this.renderFooter()}
    `;
  }

  override render() {
    const hasLabel = Boolean(this.label) || this.hasSlotController.test('label', 'withLabel');
    const hasHint = Boolean(this.hint) || this.hasSlotController.test('hint', 'withHint');
    const isEditable = !this.disabled && !this.readOnly;
    const chooseDate = this.localize.term('chooseDate');
    const text = this.draft ?? this.text;
    const months = this.range && this.wide?.matches ? 2 : 1;

    return html`
      <div part="form-control" class="form-control">
        <label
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
            placement="bottom-start"
            ?active=${this.open}
            distance="4"
            flip
            shift
            shift-padding="10"
            auto-size="vertical"
            auto-size-padding="10"
          >
            <div slot="anchor" part="control input-wrapper" class="control">
              <slot name="start" part="start" class="start"></slot>

              <input
                part="input"
                id="input"
                class="input"
                type="text"
                role="combobox"
                autocomplete="off"
                spellcheck="false"
                autocapitalize="off"
                aria-haspopup="dialog"
                aria-expanded=${this.open ? 'true' : 'false'}
                aria-controls="popup"
                aria-describedby="hint"
                aria-label=${hasLabel ? nothing : chooseDate}
                aria-invalid=${this.hasInteracted && !this.validity?.valid ? 'true' : nothing}
                aria-required=${this.required ? 'true' : 'false'}
                placeholder=${this.placeholder || this.pattern}
                ?disabled=${this.disabled}
                ?readonly=${this.readOnly}
                .value=${live(text)}
                @input=${this.handleTyping}
                @keydown=${this.handleKeyDown}
                @click=${this.handleInputClick}
              />

              ${this.withClear && isEditable && text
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
                        <wa-icon library="system" name="circle-xmark" variant="regular"></wa-icon>
                      </slot>
                    </button>
                  `
                : nothing}

              <slot name="end" part="end" class="end"></slot>

              <button
                part="expand-button"
                type="button"
                aria-label=${chooseDate}
                aria-haspopup="dialog"
                aria-expanded=${this.open ? 'true' : 'false'}
                aria-controls="popup"
                ?disabled=${!isEditable}
                @mousedown=${keepFocus}
                @click=${this.handleExpandClick}
              >
                <slot name="expand-icon" part="expand-icon">
                  <wa-icon library="system" name="calendar" variant="regular"></wa-icon>
                </slot>
              </button>
            </div>

            <div
              id="popup"
              part="popup"
              class=${classMap({ panel: true, stacked: months === 1 })}
              role="dialog"
              aria-label=${chooseDate}
              @input=${contain}
              @change=${contain}
            >
              ${this.open ? this.renderPanel(months) : nothing}
            </div>
          </wa-popup>
        </div>

        <slot
          id="hint"
          part="hint"
          name="hint"
          class=${classMap({ 'has-slotted': hasHint })}
          aria-hidden=${hasHint ? 'false' : 'true'}
          >${this.hint}</slot
        >
      </div>
    `;
  }
}

WaPcsDateInput.disableWarning?.('change-in-update');

declare global {
  interface HTMLElementTagNameMap {
    'wa-pcs-date-input': WaPcsDateInput;
  }
}
