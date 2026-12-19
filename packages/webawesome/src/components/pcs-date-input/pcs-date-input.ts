// cspell:ignore Perun

import { html, isServer, nothing, type PropertyValues } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { live } from 'lit/directives/live.js';
import { WaClearEvent } from '../../events/clear.js';
import { WaHideEvent } from '../../events/hide.js';
import { WaShowEvent } from '../../events/show.js';
import {
  datePattern,
  dayPeriods,
  formatClock,
  formatDate,
  formatTime,
  hourOnClockFace,
  longDate,
  parseDateTime,
  parseInterval,
  parseIso,
  parseTime,
  parseTyped,
  rangePresets,
  snapMinutes,
  stepTimeByMinutes,
  toIso,
  usesHour12,
  type PcsRangePresetId,
} from '../../internal/pcs/date-grid.js';
import { pcsLabelsConverter, sanitizePcsLabels, type PcsLabels } from '../../internal/pcs/labels.js';
import { HasSlotController } from '../../internal/slot.js';
import { WebAwesomeFormAssociatedElement, type Validator } from '../../internal/webawesome-form-associated-element.js';
import formControlStyles from '../../styles/component/form-control.styles.js';
import sizeStyles from '../../styles/component/size.styles.js';
import { getPcsDefaultLabels, PcsLocalizeController, setPcsDefaultLabels } from '../../utilities/pcs-localize.js';
import '../pcs-date-picker/pcs-date-picker.js';
import type WaPcsDatePicker from '../pcs-date-picker/pcs-date-picker.js';
import '../popup/popup.js';
import type WaPopup from '../popup/popup.js';
import styles from './pcs-date-input.styles.js';

/** A quick range shown in the `presets` area of a range field. */
export interface PcsDatePreset {
  label: string;
  from: string;
  to: string;
}

export type PcsDateInputMode = 'date' | 'datetime';
export type PcsHourCycle = '12' | '24' | 'locale';

const ICON_CALENDAR = html`<svg viewBox="0 0 256 256" width="1em" height="1em" fill="currentColor" aria-hidden="true">
  <path
    d="M208 32h-24v-8a8 8 0 0 0-16 0v8H88v-8a8 8 0 0 0-16 0v8H48a16 16 0 0 0-16 16v160a16 16 0 0 0 16 16h160a16 16 0 0 0 16-16V48a16 16 0 0 0-16-16ZM72 48v8a8 8 0 0 0 16 0v-8h80v8a8 8 0 0 0 16 0v-8h24v32H48V48Zm136 160H48V96h160v112Z"
  />
</svg>`;
const ICON_CLEAR = html`<svg viewBox="0 0 256 256" width="1em" height="1em" fill="currentColor" aria-hidden="true">
  <path
    d="M128 24a104 104 0 1 0 104 104A104.11 104.11 0 0 0 128 24Zm0 192a88 88 0 1 1 88-88 88.1 88.1 0 0 1-88 88Zm29.66-85.66a8 8 0 0 1-11.32 11.32L128 123.31l-18.34 18.35a8 8 0 0 1-11.32-11.32L116.69 112 98.34 93.66a8 8 0 0 1 11.32-11.32L128 100.69l18.34-18.35a8 8 0 0 1 11.32 11.32L139.31 112Z"
  />
</svg>`;
const ICON_CLOCK = html`<svg viewBox="0 0 256 256" width="1em" height="1em" fill="currentColor" aria-hidden="true">
  <path
    d="M128 24a104 104 0 1 0 104 104A104.11 104.11 0 0 0 128 24Zm0 192a88 88 0 1 1 88-88 88.1 88.1 0 0 1-88 88Zm64-88a8 8 0 0 1-8 8h-56a8 8 0 0 1-8-8V72a8 8 0 0 1 16 0v48h48a8 8 0 0 1 8 8Z"
  />
</svg>`;

const todayIso = (): string => {
  const now = new Date();

  return toIso(now.getFullYear(), now.getMonth(), now.getDate());
};

function clampMinutesStep(value: unknown): number {
  if (value === null || value === undefined || value === '') {
    return 1;
  }

  const numeric = Number(value);

  if (!Number.isFinite(numeric)) {
    return 1;
  }

  return Math.min(30, Math.max(1, Math.trunc(numeric)));
}

function normalizeHourCycle(value: unknown): PcsHourCycle {
  return value === '12' || value === '24' ? value : 'locale';
}

const minutesStepConverter = {
  fromAttribute: (value: string | null): number => clampMinutesStep(value),
  toAttribute: (value: number): string => String(clampMinutesStep(value)),
};

const hourCycleConverter = {
  fromAttribute: (value: string | null): PcsHourCycle => normalizeHourCycle(value),
  toAttribute: (value: PcsHourCycle): string => normalizeHourCycle(value),
};

const modeConverter = {
  fromAttribute: (value: string | null): PcsDateInputMode => (value === 'datetime' ? 'datetime' : 'date'),
  toAttribute: (value: PcsDateInputMode): string => (value === 'datetime' ? 'datetime' : 'date'),
};

/**
 * @summary A form-associated date, date-time and date-range field with free-text editing, a calendar popup,
 *  optional time controls and quick range presets.
 * @documentation https://peruncs.github.io/webawesome/components/pcs-date-input/
 * @status experimental
 * @since 1.0
 *
 * @dependency wa-popup
 * @dependency wa-pcs-date-picker
 *
 * @slot label - The field's label. Alternatively, use the `label` attribute.
 * @slot hint - Text that describes the field. Alternatively, use the `hint` attribute.
 * @slot start - Content placed at the start of the control.
 * @slot end - Content placed at the end of the control.
 *
 * @event blur - Emitted when the control loses focus.
 * @event change - Emitted when the user commits a new value, after `input`.
 * @event focus - Emitted when the control gains focus.
 * @event input - Emitted when the user commits a new value.
 * @event wa-clear - Emitted when the clear button is activated. The event has no detail.
 * @event wa-focus-day - Passed through from the inner calendar when a day cell receives focus.
 * @event wa-hide - Emitted when the popup closes.
 * @event wa-invalid - Emitted when the form control is checked and its constraints are not satisfied.
 * @event wa-show - Emitted when the popup opens.
 *
 * @csspart form-control - The form control wrapper.
 * @csspart form-control-label - The label.
 * @csspart form-control-input - The input wrapper inside the form control.
 * @csspart control - The control box that holds the input, buttons and slots.
 * @csspart input-wrapper - The same control box, under its wrapper name.
 * @csspart start - The container that wraps the `start` slot.
 * @csspart end - The container that wraps the `end` slot.
 * @csspart display-input - The visible text input.
 * @csspart input - The internal `<input>` element.
 * @csspart clear-button - The clear button.
 * @csspart toggle-button - The calendar toggle button.
 * @csspart popup - The popup panel.
 * @csspart presets - The quick range preset group.
 * @csspart calendar - The inner calendar.
 * @csspart time - The time controls.
 * @csspart hint - The hint.
 *
 * @cssstate blank - The field has no value.
 */
@customElement('wa-pcs-date-input')
export default class WaPcsDateInput extends WebAwesomeFormAssociatedElement {
  static css = [sizeStyles, formControlStyles, styles];

  static shadowRootOptions = { ...WebAwesomeFormAssociatedElement.shadowRootOptions, delegatesFocus: true };

  static get defaultLabels(): PcsLabels {
    return getPcsDefaultLabels(WaPcsDateInput);
  }

  static set defaultLabels(value: unknown) {
    setPcsDefaultLabels(WaPcsDateInput, value);
  }

  assumeInteractionOn = ['input'];

  private readonly localize = new PcsLocalizeController(this);
  private readonly hasSlotController = new HasSlotController(this, 'hint', 'label');

  /** @internal */
  @query('input') input!: HTMLInputElement;
  /** @internal */
  @query('wa-popup') popup?: WaPopup;
  /** @internal */
  @query('wa-pcs-date-picker') datePicker?: WaPcsDatePicker;
  /** @internal */
  @query('input.hour') hourInput?: HTMLInputElement;
  /** @internal */
  @query('input.minute') minuteInput?: HTMLInputElement;

  private _rawValue = '';
  private _from = '';
  private _to = '';
  private _time = '00:00';
  private _labels: PcsLabels = {};
  private _minutesStep = 1;
  private _hourCycle: PcsHourCycle = 'locale';
  private _badText = '';
  private _badMessage = '';
  private _typing = false;
  private _openState = false;
  private _openController?: AbortController;

  @state() private _draft = '';
  @state() private _months = 1;
  @state() private _announcement = '';

  /** @internal */
  validators: Validator[] = [
    {
      checkValidity: () => this._checkValidity(),
    },
  ];

  /**
   * The current value. In date mode it is `yyyy-MM-dd`, in date-time mode `yyyy-MM-ddTHH:mm`, and in range
   * mode an ISO interval `from/to`. The empty string means no value. Setting it programmatically emits no events.
   */
  @property({ attribute: 'value' })
  set value(raw: string | null | undefined) {
    const old = this.value;
    this._rawValue = raw == null ? '' : String(raw).trim();
    this._applyRawValue();
    this._draft = this._badText || this._displayText();
    this.requestUpdate('value', old);
  }

  get value(): string {
    if (this.range) {
      return this._from && this._to ? `${this._from}/${this._to}` : '';
    }

    if (!this._from) {
      return '';
    }

    return this._isDatetime() ? `${this._from}T${this._time}` : this._from;
  }

  /** The first day of the selected range (or the selected day in single mode), empty when unset. */
  get from(): string {
    return this._from;
  }

  /** The last day of the selected range, empty when unset or in single mode. */
  get to(): string {
    return this._to;
  }

  /** Label overrides for this element. Accepts a plain object or a JSON attribute string. */
  @property({ attribute: 'labels', converter: pcsLabelsConverter })
  // @ts-expect-error - PerunCS label overrides replace Core's associated-labels getter.
  set labels(value: PcsLabels | string | null | undefined) {
    this._labels = sanitizePcsLabels(value);
  }

  // @ts-expect-error - PerunCS label overrides replace Core's associated-labels getter.
  get labels(): PcsLabels {
    return this._labels;
  }

  /** The field's label. For HTML content, use the `label` slot instead. */
  @property()
  label = '';

  /** The field's hint. For HTML content, use the `hint` slot instead. */
  @property()
  hint = '';

  /** Placeholder text shown when the field is empty. When omitted, a locale pattern is shown. */
  @property()
  placeholder = '';

  /** Makes the field readonly. Readonly fields do not open the picker and do not submit invalid state. */
  @property({ type: Boolean, reflect: true, attribute: 'readonly' })
  readOnly = false;

  /** Makes the field required. */
  @property({ type: Boolean, reflect: true })
  required = false;

  /** Adds a clear button when the field has a value or text. */
  @property({ attribute: 'with-clear', type: Boolean })
  withClear = false;

  /** Opens or closes the calendar popup. Reflects to the `open` attribute. */
  @property({ type: Boolean, reflect: true })
  open = false;

  /** The value mode: a calendar day or a local wall-clock date and time. Range mode always submits date-only values. */
  @property({ reflect: true, converter: modeConverter })
  mode: PcsDateInputMode = 'date';

  /** Selects a date range. Forces date-only values even when `mode="datetime"`. */
  @property({ type: Boolean, reflect: true })
  range = false;

  /** Enables built-in quick ranges in range mode. */
  @property({ type: Boolean })
  presets = false;

  /** The earliest selectable date (or date-time in date-time mode). */
  @property()
  min = '';

  /** The latest selectable date (or date-time in date-time mode). */
  @property()
  max = '';

  /** Formats the field text and calendar names. Defaults to the active language. */
  @property()
  locale = '';

  /** Optional predicate that blocks individual ISO days. Property only. */
  @property({ attribute: false })
  isDateDisabled?: (isoDay: string) => boolean;

  /**
   * Custom quick ranges for range mode. When non-empty, overrides the built-in presets. Property only.
   */
  @property({ attribute: false })
  customPresets?: readonly PcsDatePreset[];

  /** The field's size. */
  @property({ reflect: true })
  size: 'xs' | 's' | 'm' | 'l' | 'xl' = 'm';

  /** The field's visual appearance. */
  @property({ reflect: true })
  appearance: 'filled' | 'outlined' | 'filled-outlined' = 'outlined';

  /** Draws a pill-style field with rounded edges. */
  @property({ type: Boolean, reflect: true })
  pill = false;

  /** Minute step for the time controls, an integer clamped to 1 through 30. */
  @property({ attribute: 'minutes-step', converter: minutesStepConverter })
  set minutesStep(value: number | string | null | undefined) {
    this._minutesStep = clampMinutesStep(value);
  }

  get minutesStep(): number {
    return this._minutesStep;
  }

  /** Clock display: `'12'`, `'24'` or `'locale'` (the default). Unknown values fall back to `'locale'`. */
  @property({ attribute: 'hour-cycle', converter: hourCycleConverter })
  set hourCycle(value: PcsHourCycle | string | null | undefined) {
    this._hourCycle = normalizeHourCycle(value);
  }

  get hourCycle(): PcsHourCycle {
    return this._hourCycle;
  }

  /** @internal */
  protected updateFormValue(value: unknown): void {
    if (value == null || value === '') {
      this.setValue(null, null);
      return;
    }

    super.updateFormValue(value);
  }

  /** @internal */
  get willValidate(): boolean {
    return super.willValidate && !this.readOnly;
  }

  private _isDatetime(): boolean {
    return this.mode === 'datetime' && !this.range;
  }

  private _locale(): string {
    const wanted = this.locale || this.localize.lang() || 'en';

    try {
      return new Intl.Locale(wanted).toString();
    } catch {
      return 'en';
    }
  }

  private _hour12(): boolean {
    if (this.hourCycle === '12') {
      return true;
    }

    if (this.hourCycle === '24') {
      return false;
    }

    return usesHour12(this._locale());
  }

  private _minDay(): string {
    const day = this.min.slice(0, 10);

    return parseIso(day) ? day : '';
  }

  private _maxDay(): string {
    const day = this.max.slice(0, 10);

    return parseIso(day) ? day : '';
  }

  private _blocked(iso: string): boolean {
    const min = this._minDay();
    const max = this._maxDay();

    return Boolean((min && iso < min) || (max && iso > max) || this.isDateDisabled?.(iso));
  }

  private _applyRawValue(): void {
    const raw = this._rawValue;
    this._badText = '';
    this._badMessage = '';
    this._typing = false;

    if (this.range) {
      const parts = raw.split('/');

      if (parts.length === 2) {
        const from = parseDateTime(parts[0].trim())?.date ?? '';
        const to = parseDateTime(parts[1].trim())?.date ?? '';

        if (from && to && from <= to) {
          this._from = from;
          this._to = to;

          return;
        }
      }

      this._from = '';
      this._to = '';

      return;
    }

    const parsed = parseDateTime(raw);
    this._from = parsed?.date ?? '';
    this._to = '';

    if (parsed?.time) {
      this._time = parsed.time;
    }
  }

  private _displayText(): string {
    const locale = this._locale();

    if (this.range) {
      return this._from && this._to ? `${formatDate(this._from, locale)} – ${formatDate(this._to, locale)}` : '';
    }

    if (!this._from) {
      return '';
    }

    const date = formatDate(this._from, locale);

    return this._isDatetime() ? `${date} ${formatClock(this._time, this._hour12(), locale)}` : date;
  }

  private _defaultPlaceholder(locale: string): string {
    const pattern = datePattern(locale, {
      year: this.localize.term('patternYear'),
      month: this.localize.term('patternMonth'),
      day: this.localize.term('patternDay'),
    });

    if (this.range) {
      return `${pattern} – ${pattern}`;
    }

    if (this._isDatetime()) {
      return `${pattern} ${this.localize.term('patternHour')}:${this.localize.term('patternMinute')}`;
    }

    return pattern;
  }

  private _pickerValue(): string {
    if (this.range) {
      return this._from && this._to ? `${this._from}/${this._to}` : '';
    }

    return this._from;
  }

  private _presetList(): PcsDatePreset[] {
    if (!this.range) {
      return [];
    }

    if (this.customPresets && this.customPresets.length > 0) {
      return this.customPresets
        .filter(preset => Boolean(preset) && parseIso(preset.from) && parseIso(preset.to) && preset.from <= preset.to)
        .map(preset => ({ label: String(preset.label ?? ''), from: preset.from, to: preset.to }));
    }

    if (!this.presets) {
      return [];
    }

    return rangePresets(todayIso()).map(preset => ({
      label: this.localize.term(`presets.${preset.id as PcsRangePresetId}`),
      from: preset.from,
      to: preset.to,
    }));
  }

  private _checkValidity(): {
    isValid: boolean;
    message: string;
    invalidKeys: Exclude<keyof ValidityState, 'valid'>[];
  } {
    if (this._badText) {
      return {
        isValid: false,
        message: this._badMessage || this.localize.term('invalid'),
        invalidKeys: ['badInput'],
      };
    }

    const value = this.value;

    if (!value) {
      return this.required
        ? { isValid: false, message: this.localize.term('missing'), invalidKeys: ['valueMissing'] }
        : { isValid: true, message: '', invalidKeys: [] };
    }

    const datetime = this._isDatetime();
    const first = this._from;
    const last = this._to || this._from;
    const min = this.min;
    const max = this.max;
    const minDay = this._minDay();
    const maxDay = this._maxDay();
    const firstValue = datetime ? `${first}T${this._time}` : first;
    const lastValue = datetime ? `${last}T${this._time}` : last;

    if ((minDay && first < minDay) || (datetime && min.length > 10 && firstValue < min)) {
      return { isValid: false, message: this.localize.term('before'), invalidKeys: ['rangeUnderflow'] };
    }

    if ((maxDay && last > maxDay) || (datetime && max.length > 10 && lastValue > max)) {
      return { isValid: false, message: this.localize.term('after'), invalidKeys: ['rangeOverflow'] };
    }

    if (this._blocked(first) || (this._to && this._blocked(this._to))) {
      return { isValid: false, message: this.localize.term('unavailable'), invalidKeys: ['customError'] };
    }

    return { isValid: true, message: '', invalidKeys: [] };
  }

  private _hourDisplay(): string {
    const parsed = parseTime(this._time) ?? { h: 0, mi: 0 };

    return this._hour12() ? String(hourOnClockFace(parsed.h)) : String(parsed.h).padStart(2, '0');
  }

  private _minuteDisplay(): string {
    const parsed = parseTime(this._time) ?? { h: 0, mi: 0 };

    return String(parsed.mi).padStart(2, '0');
  }

  /** Applies a user mutation, updates the form value, and emits one input + change pair if the value changed. */
  private _commit(mutator: () => void, options: { close?: boolean; focus?: boolean } = {}): boolean {
    const before = this.value;
    mutator();
    const after = this.value;
    this._rawValue = after;
    this._badText = '';
    this._badMessage = '';
    this._typing = false;
    this._draft = this._displayText();
    this.requestUpdate('value', before);
    const changed = after !== before;

    if (changed) {
      this.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true }));
      this.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
    }

    if (options.close) {
      this._closeAndFocus(options.focus !== false);
    }

    return changed;
  }

  private _closeAndFocus(focus = true): void {
    if (this.open) {
      this.open = false;
    }

    this._draft = this._badText || this._displayText();

    if (focus && !isServer) {
      this.input?.focus();
    }
  }

  private _clearValue(emitClear = true): void {
    const before = this.value;
    const had = Boolean(before || this._badText || (this._draft ?? '').trim());
    this._from = '';
    this._to = '';
    this._rawValue = '';
    this._badText = '';
    this._badMessage = '';
    this._typing = false;
    this.hasInteracted = true;
    const changed = this.value !== before;
    this._draft = this._displayText();
    this.requestUpdate('value', before);

    if (emitClear && had) {
      this.dispatchEvent(new WaClearEvent());
    }

    if (changed) {
      this.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true }));
      this.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
    }
  }

  private _commitDraft(): void {
    this._typing = false;
    this.hasInteracted = true;
    const text = (this._draft ?? '').trim();
    const locale = this._locale();

    if (!text) {
      this._badText = '';
      this._badMessage = '';

      if (this.value !== '') {
        this._commit(() => {
          this._from = '';
          this._to = '';
        });
      } else {
        this._draft = this._displayText();
        this.requestUpdate();
      }

      return;
    }

    if (text === this._displayText()) {
      this._badText = '';
      this._badMessage = '';
      this._draft = text;
      this.requestUpdate();

      return;
    }

    const parsed = parseTyped(text, locale, { range: this.range, withTime: this._isDatetime() });

    if (!parsed || (this.range && (!parsed.from || !parsed.to))) {
      this._badText = text;
      this._badMessage = this.localize.term('invalid');
      this.requestUpdate();

      return;
    }

    if (this._blocked(parsed.from) || (parsed.to && this._blocked(parsed.to))) {
      this._badText = text;
      this._badMessage = this.localize.term('unavailable');
      this.requestUpdate();

      return;
    }

    this._badText = '';
    this._badMessage = '';
    this._announcement = longDate(parsed.from, locale);
    this._commit(() => {
      this._from = parsed.from;
      this._to = parsed.to;

      if (parsed.time && this._isDatetime()) {
        this._time = parsed.time;
      }
    });
  }

  private _commitFromPicker(): void {
    const picker = this.datePicker;

    if (!picker || this.disabled || this.readOnly) {
      return;
    }

    const locale = this._locale();
    this.hasInteracted = true;

    if (this.range) {
      const interval = parseInterval(picker.value);

      if (!interval || this._blocked(interval[0]) || this._blocked(interval[1])) {
        return;
      }

      this._announcement = `${longDate(interval[0], locale)} – ${longDate(interval[1], locale)}`;
      this._commit(
        () => {
          this._from = interval[0];
          this._to = interval[1];
        },
        { close: true },
      );

      return;
    }

    const iso = parseIso(picker.value) ? picker.value : '';

    if (!iso) {
      return;
    }

    this._announcement = longDate(iso, locale);

    if (this._isDatetime()) {
      this._commit(() => {
        this._from = iso;
        this._to = '';
      });
    } else {
      this._commit(
        () => {
          this._from = iso;
          this._to = '';
        },
        { close: true },
      );
    }
  }

  private _handlePresetClick(preset: PcsDatePreset): void {
    if (this.disabled || !parseIso(preset.from) || !parseIso(preset.to) || preset.from > preset.to) {
      return;
    }

    if (this._blocked(preset.from) || this._blocked(preset.to)) {
      return;
    }

    this.hasInteracted = true;
    const locale = this._locale();
    this._announcement = `${preset.label}: ${longDate(preset.from, locale)} – ${longDate(preset.to, locale)}`;
    this._commit(
      () => {
        this._from = preset.from;
        this._to = preset.to;
      },
      { close: true },
    );
  }

  private _commitTimeField(): void {
    const hourText = String(this.hourInput?.value ?? '').trim();
    const minuteText = String(this.minuteInput?.value ?? '').trim();

    if (!/^\d{1,2}$/.test(hourText) || !/^\d{1,2}$/.test(minuteText)) {
      this._draft = this._badText || this._displayText();
      this.requestUpdate();

      return;
    }

    const pm = (parseTime(this._time)?.h ?? 0) >= 12;
    let hours: number;

    if (this._hour12()) {
      hours = (Math.min(12, Math.max(1, Number(hourText))) % 12) + (pm ? 12 : 0);
    } else {
      hours = Math.min(23, Math.max(0, Number(hourText)));
    }

    const minutes = snapMinutes(Math.min(59, Math.max(0, Number(minuteText))), this.minutesStep);
    this._commit(() => {
      this._time = formatTime(hours, minutes);
    });
  }

  private _stepTime(field: 'hour' | 'minute', direction: number): void {
    if (field === 'minute') {
      this._commit(() => {
        this._time = stepTimeByMinutes(this._time, direction, this.minutesStep);
      });

      return;
    }

    const parsed = parseTime(this._time) ?? { h: 0, mi: 0 };
    const next = (parsed.h + direction + 24) % 24;

    this._commit(() => {
      this._time = formatTime(next, parsed.mi);
    });
  }

  private _setPeriod(pm: boolean): void {
    const parsed = parseTime(this._time) ?? { h: 0, mi: 0 };
    this._commit(() => {
      this._time = formatTime((parsed.h % 12) + (pm ? 12 : 0), parsed.mi);
    });
  }

  private _handleTextInput = (event: Event): void => {
    event.stopPropagation();

    if (this.disabled) {
      return;
    }

    this._typing = true;
    this._draft = this.input?.value ?? '';
    this._badText = '';
    this._badMessage = '';
    this.requestUpdate();
  };

  private _handleInputKeyDown = (event: KeyboardEvent): void => {
    if (this.disabled) {
      return;
    }

    if (event.key === 'Enter') {
      if (this._typing || this._badText || (this._draft ?? '').trim() !== this._displayText()) {
        event.preventDefault();
        event.stopPropagation();
        this._commitDraft();
      }

      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();

      if (this._typing || this._badText) {
        this._commitDraft();
      }

      if (this.readOnly) {
        return;
      }

      if (!this.open) {
        this.open = true;
        void this.updateComplete.then(() => {
          if (this.open) {
            this.datePicker?.focus();
          }
        });
      } else {
        this.datePicker?.focus();
      }
    }
  };

  private _handleInputClick = (): void => {
    if (this.disabled || this.readOnly || this.open) {
      return;
    }

    this.open = true;
  };

  private _handleInputBlur = (event: FocusEvent): void => {
    const related = event.relatedTarget as Node | null;

    if (related && (related === this || this.contains(related) || this.shadowRoot?.contains(related))) {
      return;
    }

    if (this._typing || this._badText || (this._draft ?? '').trim() !== this._displayText()) {
      this._commitDraft();
    }

    if (this.open) {
      this.open = false;
    }
  };

  private _handleIconMouseDown = (event: MouseEvent): void => {
    event.preventDefault();
  };

  private _handleClearClick = (event: MouseEvent): void => {
    event.preventDefault();
    event.stopPropagation();
    this._clearValue(true);
    this.input?.focus();
  };

  private _handleFooterClearClick = (): void => {
    this._clearValue(true);
    this._closeAndFocus(true);
  };

  private _handleToggleClick = (event: MouseEvent): void => {
    event.preventDefault();

    if (this.disabled || this.readOnly) {
      return;
    }

    if (this.open) {
      this.open = false;
      this.input?.focus();

      return;
    }

    this.open = true;
    void this.updateComplete.then(() => {
      if (this.open) {
        this.datePicker?.focus();
      }
    });
  };

  private _handleTodayClick = (): void => {
    if (this.disabled || this.range) {
      return;
    }

    const iso = todayIso();

    if (this._blocked(iso)) {
      return;
    }

    this.hasInteracted = true;
    const locale = this._locale();
    this._announcement = longDate(iso, locale);

    if (this._isDatetime()) {
      this._commit(() => {
        this._from = iso;
        this._to = '';
      });
    } else {
      this._commit(
        () => {
          this._from = iso;
          this._to = '';
        },
        { close: true },
      );
    }
  };

  private _handleDoneClick = (): void => {
    this._closeAndFocus(true);
  };

  private _handlePickerEvent = (event: Event): void => {
    event.stopPropagation();

    if (event.type === 'change') {
      this._commitFromPicker();
    }
  };

  private _handleTimeChange = (): void => {
    this._commitTimeField();
  };

  private _handleTimeKeyDown = (event: KeyboardEvent): void => {
    const target = event.target as HTMLInputElement | null;

    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      const field = target?.classList.contains('hour') ? 'hour' : 'minute';
      this._stepTime(field, event.key === 'ArrowUp' ? 1 : -1);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      this._commitTimeField();
    }
  };

  private _handleWrapperKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape') {
      return;
    }

    if (!this.open && !this._typing && !this._badText && (this._draft ?? '') === this._displayText()) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    const wasOpen = this.open;
    this._typing = false;
    this._badText = '';
    this._badMessage = '';
    this._draft = this._displayText();
    this.open = false;
    this.requestUpdate();

    if (wasOpen) {
      void this.updateComplete.then(() => this.input?.focus());
    }
  };

  private _handleOutsidePress = (event: Event): void => {
    if (!event.composedPath().includes(this)) {
      this.open = false;
    }
  };

  private _handleDocumentFocusIn = (event: FocusEvent): void => {
    if (event.composedPath().includes(this)) {
      return;
    }

    if (this._typing || this._badText || (this._draft ?? '').trim() !== this._displayText()) {
      this._commitDraft();
    }

    if (this.open) {
      this.open = false;
    }
  };

  private _handleOpenChange(): void {
    const isOpen = this.open && this.isConnected;

    if (isOpen === this._openState) {
      return;
    }

    this._openState = isOpen;

    if (isOpen) {
      this._months = this.range && !isServer && window.matchMedia('(min-width: 44em)').matches ? 2 : 1;
      this._openController?.abort();
      const controller = new AbortController();
      this._openController = controller;
      const { signal } = controller;
      document.addEventListener('pointerdown', this._handleOutsidePress, { signal, capture: true });
      document.addEventListener('mousedown', this._handleOutsidePress, { signal, capture: true });
      document.addEventListener('focusin', this._handleDocumentFocusIn, { signal });
      this.dispatchEvent(new WaShowEvent());

      return;
    }

    this._openController?.abort();
    this._openController = undefined;
    const hideEvent: Event = new WaHideEvent(undefined, { cancelable: false });
    this.dispatchEvent(hideEvent);
  }

  connectedCallback(): void {
    super.connectedCallback();
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this._openController?.abort();
    this._openController = undefined;
    this._openState = false;
    this.open = false;
  }

  protected willUpdate(changedProperties: PropertyValues<this>): void {
    if (changedProperties.has('range')) {
      this._applyRawValue();
      this._rawValue = this.value;
      this.updateFormValue(this.value);
    }

    if (changedProperties.has('mode')) {
      this._rawValue = this.value;
      this.updateFormValue(this.value);
    }

    if (!this._typing) {
      this._draft = this._badText || this._displayText();
    }

    super.willUpdate(changedProperties);
  }

  protected updated(changedProperties: PropertyValues<this>): void {
    super.updated(changedProperties);

    if ((this.disabled || this.readOnly) && this.open) {
      this.open = false;
    }

    if (changedProperties.has('open')) {
      this._handleOpenChange();
    }

    this.customStates.set('blank', !this.value);
  }

  formResetCallback(): void {
    const before = this.value;
    this._from = '';
    this._to = '';
    this._time = '00:00';
    this._badText = '';
    this._badMessage = '';
    this._typing = false;
    this._rawValue = this.getAttribute('value') ?? '';
    this._applyRawValue();
    this.valueHasChanged = false;
    super.formResetCallback();
    this.updateFormValue(this.value);
    this._draft = this._displayText();
    this.requestUpdate('value', before);
    this.requestUpdate();
  }

  /** Sets focus on the text input. */
  focus(options?: FocusOptions): void {
    this.input?.focus(options);
  }

  /** Removes focus from the text input. */
  blur(): void {
    this.input?.blur();
  }

  /** Opens the calendar popup. */
  async show(): Promise<void> {
    if (this.disabled || this.readOnly) {
      return;
    }

    this.open = true;
    await this.updateComplete;
  }

  /** Closes the calendar popup. */
  async hide(): Promise<void> {
    this.open = false;
    await this.updateComplete;
  }

  render() {
    const hasLabelSlot = this.hasSlotController.test('label');
    const hasHintSlot = this.hasSlotController.test('hint');
    const hasLabel = this.label ? true : Boolean(hasLabelSlot);
    const hasHint = this.hint ? true : Boolean(hasHintSlot);
    const locale = this._locale();
    const datetime = this._isDatetime();
    const hour12 = this._hour12();
    const periods = dayPeriods(locale);
    const presets = this._presetList();
    const value = this.value;
    const invalid = this.hasInteracted && !this.validity.valid;
    const showClear =
      this.withClear && !this.disabled && !this.readOnly && Boolean(value || this._draft || this._badText);
    const pickerValue = this._pickerValue();
    const placeholder = this.placeholder || this._defaultPlaceholder(locale);
    const today = todayIso();
    const hourValue = parseTime(this._time)?.h ?? 0;

    return html`
      <div
        part="form-control"
        class=${classMap({ 'form-control': true, 'form-control-has-label': hasLabel })}
        @keydown=${this._handleWrapperKeyDown}
      >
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
            class="date-popup"
            placement="bottom-start"
            .active=${this.open}
            distance=${4}
            flip
            shift
            autoSize="vertical"
          >
            <div
              slot="anchor"
              part="control input-wrapper"
              class=${classMap({
                control: true,
                'input-wrapper': true,
                disabled: this.disabled,
                readonly: this.readOnly,
                open: this.open,
              })}
            >
              <slot name="start" part="start" class="start"></slot>

              <input
                part="display-input input"
                id="input"
                class="display-input"
                type="text"
                role="combobox"
                autocomplete="off"
                spellcheck="false"
                autocapitalize="off"
                aria-haspopup="dialog"
                aria-expanded=${this.open ? 'true' : 'false'}
                aria-controls="popup"
                aria-describedby="hint"
                aria-label=${ifDefined(hasLabel ? undefined : this.localize.term('chooseDate'))}
                aria-invalid=${invalid ? 'true' : nothing}
                placeholder=${placeholder}
                ?disabled=${this.disabled}
                ?readonly=${this.readOnly}
                .value=${live(this._draft ?? '')}
                @input=${this._handleTextInput}
                @keydown=${this._handleInputKeyDown}
                @click=${this._handleInputClick}
                @blur=${this._handleInputBlur}
              />

              ${showClear
                ? html`
                    <button
                      part="clear-button"
                      class="icon-button clear"
                      type="button"
                      tabindex="-1"
                      aria-label=${this.localize.term('clearEntry')}
                      @mousedown=${this._handleIconMouseDown}
                      @click=${this._handleClearClick}
                    >
                      ${ICON_CLEAR}
                    </button>
                  `
                : nothing}

              <slot name="end" part="end" class="end"></slot>

              <button
                part="toggle-button"
                class="icon-button toggle"
                type="button"
                aria-label=${this.localize.term('chooseDate')}
                aria-haspopup="dialog"
                aria-expanded=${this.open ? 'true' : 'false'}
                aria-controls="popup"
                ?disabled=${this.disabled || this.readOnly}
                @mousedown=${this._handleIconMouseDown}
                @click=${this._handleToggleClick}
              >
                ${ICON_CALENDAR}
              </button>
            </div>

            <div id="popup" part="popup" class="panel" role="dialog" aria-label=${this.localize.term('chooseDate')}>
              <div
                part="presets"
                class="presets"
                role="group"
                aria-label=${this.localize.term('quickRanges')}
                ?hidden=${presets.length === 0}
              >
                ${presets.map(preset => {
                  const blocked = this._blocked(preset.from) || this._blocked(preset.to);
                  const pressed = preset.from === this._from && preset.to === this._to;

                  return html`
                    <button
                      class="preset"
                      type="button"
                      aria-pressed=${pressed ? 'true' : 'false'}
                      aria-disabled=${blocked || this.disabled ? 'true' : 'false'}
                      ?disabled=${blocked || this.disabled}
                      @click=${() => this._handlePresetClick(preset)}
                    >
                      ${preset.label}
                    </button>
                  `;
                })}
              </div>

              <div class="panel-body">
                <wa-pcs-date-picker
                  part="calendar"
                  .value=${pickerValue}
                  ?range=${this.range}
                  min=${this.min}
                  max=${this.max}
                  ?disabled=${this.disabled}
                  lang=${this.localize.lang()}
                  dir=${this.localize.dir()}
                  locale=${this.locale}
                  .labels=${this.labels}
                  .isDateDisabled=${this.isDateDisabled}
                  .months=${this._months}
                  @input=${this._handlePickerEvent}
                  @change=${this._handlePickerEvent}
                ></wa-pcs-date-picker>

                <div
                  part="time"
                  class="time"
                  role="group"
                  aria-label=${this.localize.term('time')}
                  ?hidden=${!datetime}
                >
                  <span class="time-label">
                    ${ICON_CLOCK}
                    <span>${this.localize.term('time')}</span>
                  </span>
                  <div class="time-field">
                    <button
                      class="step"
                      type="button"
                      aria-label=${this.localize.term('decreaseHour')}
                      ?disabled=${this.disabled || !datetime}
                      @click=${() => this._stepTime('hour', -1)}
                    >
                      −
                    </button>
                    <input
                      class="hour"
                      type="text"
                      inputmode="numeric"
                      maxlength="2"
                      autocomplete="off"
                      aria-label=${this.localize.term('hour')}
                      ?disabled=${this.disabled || !datetime}
                      .value=${live(this._hourDisplay())}
                      @change=${this._handleTimeChange}
                      @keydown=${this._handleTimeKeyDown}
                    />
                    <button
                      class="step"
                      type="button"
                      aria-label=${this.localize.term('increaseHour')}
                      ?disabled=${this.disabled || !datetime}
                      @click=${() => this._stepTime('hour', 1)}
                    >
                      +
                    </button>
                    <span class="colon">:</span>
                    <button
                      class="step"
                      type="button"
                      aria-label=${this.localize.term('decreaseMinute')}
                      ?disabled=${this.disabled || !datetime}
                      @click=${() => this._stepTime('minute', -1)}
                    >
                      −
                    </button>
                    <input
                      class="minute"
                      type="text"
                      inputmode="numeric"
                      maxlength="2"
                      autocomplete="off"
                      aria-label=${this.localize.term('minute')}
                      ?disabled=${this.disabled || !datetime}
                      .value=${live(this._minuteDisplay())}
                      @change=${this._handleTimeChange}
                      @keydown=${this._handleTimeKeyDown}
                    />
                    <button
                      class="step"
                      type="button"
                      aria-label=${this.localize.term('increaseMinute')}
                      ?disabled=${this.disabled || !datetime}
                      @click=${() => this._stepTime('minute', 1)}
                    >
                      +
                    </button>
                  </div>
                  <div class="period" role="group" aria-label=${this.localize.term('period')} ?hidden=${!hour12}>
                    <button
                      class="period-button"
                      type="button"
                      aria-pressed=${hourValue < 12 ? 'true' : 'false'}
                      ?disabled=${this.disabled || !datetime}
                      @click=${() => this._setPeriod(false)}
                    >
                      ${periods.am}
                    </button>
                    <button
                      class="period-button"
                      type="button"
                      aria-pressed=${hourValue >= 12 ? 'true' : 'false'}
                      ?disabled=${this.disabled || !datetime}
                      @click=${() => this._setPeriod(true)}
                    >
                      ${periods.pm}
                    </button>
                  </div>
                </div>
              </div>

              <div class="footer">
                <button
                  class="action today"
                  type="button"
                  ?hidden=${this.range}
                  aria-disabled=${this._blocked(today) ? 'true' : 'false'}
                  ?disabled=${this.disabled || this.range || this._blocked(today)}
                  @click=${this._handleTodayClick}
                >
                  ${this.localize.term('today')}
                </button>
                <div class="footer-end">
                  <button
                    class="action clear-action"
                    type="button"
                    ?hidden=${this.required || !value}
                    ?disabled=${this.disabled}
                    @click=${this._handleFooterClearClick}
                  >
                    ${this.localize.term('clearEntry')}
                  </button>
                  <button
                    class="action done"
                    type="button"
                    ?hidden=${!datetime}
                    ?disabled=${this.disabled}
                    @click=${this._handleDoneClick}
                  >
                    ${this.localize.term('done')}
                  </button>
                </div>
              </div>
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

      <div class="live" role="status" aria-live="polite" aria-atomic="true">${this._announcement}</div>
    `;
  }
}

WaPcsDateInput.disableWarning?.('change-in-update');

declare global {
  interface HTMLElementTagNameMap {
    'wa-pcs-date-input': WaPcsDateInput;
  }
}
