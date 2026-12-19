import { html, nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';
import { WaFocusDayEvent } from '../../events/focus-day.js';
import {
  addMonths,
  clamp,
  dayMarks,
  daysInMonth,
  decadeStart,
  firstDayOf,
  isoToUtcDate,
  longDate,
  monthGrid,
  monthName,
  nextCursor,
  nextRange,
  parseDateTime,
  parseIso,
  toIso,
  weekdayNames,
  withMonth,
  type PcsCalendarView,
  type PcsParsedDate,
} from '../../internal/pcs/date-grid.js';
import { pcsLabelsConverter, sanitizePcsLabels, type PcsLabels } from '../../internal/pcs/labels.js';
import WebAwesomeElement from '../../internal/webawesome-element.js';
import { getPcsDefaultLabels, PcsLocalizeController, setPcsDefaultLabels } from '../../utilities/pcs-localize.js';
import styles from './pcs-date-picker.styles.js';

const ICON_PREVIOUS = html`<svg viewBox="0 0 256 256" width="1em" height="1em" fill="currentColor" aria-hidden="true">
  <path d="M165.66 202.34a8 8 0 0 1-11.32 11.32l-80-80a8 8 0 0 1 0-11.32l80-80a8 8 0 0 1 11.32 11.32L91.31 128Z" />
</svg>`;
const ICON_NEXT = html`<svg viewBox="0 0 256 256" width="1em" height="1em" fill="currentColor" aria-hidden="true">
  <path
    d="m181.66 133.66-80 80a8 8 0 0 1-11.32-11.32L164.69 128 90.34 53.66a8 8 0 0 1 11.32-11.32l80 80a8 8 0 0 1 0 11.32Z"
  />
</svg>`;
const ICON_CARET = html`<svg viewBox="0 0 256 256" width="1em" height="1em" fill="currentColor" aria-hidden="true">
  <path
    d="M213.66 101.66l-80 80a8 8 0 0 1-11.32 0l-80-80a8 8 0 0 1 11.32-11.32L128 164.69l74.34-74.35a8 8 0 0 1 11.32 11.32Z"
  />
</svg>`;

const todayIso = (): string => {
  const now = new Date();

  return toIso(now.getFullYear(), now.getMonth(), now.getDate());
};

const firstOfMonth = (iso: string): string => `${iso.slice(0, 8)}01`;

/** Parses a picker value in range mode. Time suffixes on either end are ignored. */
function parsePickerRange(raw: string): [string, string] | null {
  const parts = (raw ?? '').split('/');

  if (parts.length !== 2) {
    return null;
  }

  const from = parseDateTime(parts[0].trim())?.date ?? null;
  const to = parseDateTime(parts[1].trim())?.date ?? null;

  return from && to && from <= to ? [from, to] : null;
}

/**
 * @summary An inline calendar for picking a single date or a date range. It owns day, month and decade
 *  navigation, locale week starts, keyboard movement, RTL and announcements.
 * @documentation https://peruncs.github.io/webawesome/components/pcs-date-picker/
 * @status experimental
 * @since 1.0
 *
 * @event input - Emitted after a complete user selection, before `change`.
 * @event change - Emitted after a complete user selection.
 * @event wa-focus-day - Emitted when a day cell receives focus. `detail.date` is a JS `Date` at UTC midnight.
 *
 * @csspart calendar - The calendar wrapper.
 * @csspart navigation - The header that holds the previous and next buttons and the view title button.
 * @csspart month - One month section in the days view.
 * @csspart weekdays - The weekday header row of a month.
 * @csspart day - A day cell button.
 */
@customElement('wa-pcs-date-picker')
export default class WaPcsDatePicker extends WebAwesomeElement {
  static css = styles;

  static get defaultLabels(): PcsLabels {
    return getPcsDefaultLabels(WaPcsDatePicker);
  }

  static set defaultLabels(value: unknown) {
    setPcsDefaultLabels(WaPcsDatePicker, value);
  }

  private readonly localize = new PcsLocalizeController(this);

  private _rawValue = '';
  private _from = '';
  private _to = '';
  private _labels: PcsLabels = {};

  @state() private _view: PcsCalendarView = 'days';
  @state() private _cursor = '';
  @state() private _viewMonth = '';
  @state() private _pending = '';
  @state() private _hover = '';
  @state() private _announcement = '';

  /**
   * The selected value. In single mode this is an ISO day (`yyyy-MM-dd`). In range mode it is an ISO interval
   * (`from/to`) or an empty string until both ends are chosen. Setting it programmatically never emits events.
   */
  @property({ attribute: 'value' })
  set value(raw: string | null | undefined) {
    const next = raw == null ? '' : String(raw).trim();

    if (next === this._rawValue) {
      return;
    }

    const old = this.value;
    this._rawValue = next;
    this._pending = '';
    this._hover = '';
    this._syncValueState();
    this._resetCursorToValue();
    this.requestUpdate('value', old);
  }

  get value(): string {
    if (this.range) {
      return this._from && this._to ? `${this._from}/${this._to}` : '';
    }

    return this._from;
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
  set labels(value: PcsLabels | string | null | undefined) {
    this._labels = sanitizePcsLabels(value);
  }

  get labels(): PcsLabels {
    return this._labels;
  }

  /** Selects a range of two dates. In range mode the value is an ISO interval `from/to`. */
  @property({ type: Boolean, reflect: true })
  range = false;

  /** The earliest selectable ISO day. Days before it are unavailable. */
  @property()
  min = '';

  /** The latest selectable ISO day. Days after it are unavailable. */
  @property()
  max = '';

  /** Disables the calendar. Unavailable days cannot be focused or selected while disabled. */
  @property({ type: Boolean, reflect: true })
  disabled = false;

  /** Formats month and weekday names and sets the first day of the week. */
  @property()
  locale = '';

  /**
   * Optional predicate that marks individual ISO days unavailable. Property only.
   */
  @property({ attribute: false })
  isDateDisabled?: (isoDay: string) => boolean;

  /**
   * Number of months shown side by side in the days view. Values are clamped to 1 or 2. Used by
   * `wa-pcs-date-input` for wide range popups.
   */
  @property({ attribute: false })
  months = 1;

  connectedCallback(): void {
    super.connectedCallback();
    this.addEventListener('focusout', this._handleFocusOut);
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.removeEventListener('focusout', this._handleFocusOut);
  }

  private _handleFocusOut = (event: FocusEvent): void => {
    if (!this._pending) {
      return;
    }

    const related = event.relatedTarget as Node | null;

    if (related && (related === this || this.contains(related))) {
      return;
    }

    this._pending = '';
    this._hover = '';
  };

  private _syncValueState(): void {
    if (this.range) {
      const interval = parsePickerRange(this._rawValue);
      this._from = interval ? interval[0] : '';
      this._to = interval ? interval[1] : '';
    } else {
      const parsed = parseDateTime(this._rawValue);
      this._from = parsed ? parsed.date : '';
      this._to = '';
    }
  }

  private _minDate(): string {
    return this.min.slice(0, 10);
  }

  private _maxDate(): string {
    return this.max.slice(0, 10);
  }

  private _locale(): string {
    const wanted = this.locale || this.localize.lang() || 'en';

    try {
      return new Intl.Locale(wanted).toString();
    } catch {
      return 'en';
    }
  }

  private _monthCount(): number {
    const count = Math.trunc(Number(this.months) || 1);

    return Math.min(2, Math.max(1, count));
  }

  private _resetCursorToValue(): void {
    const base = this._from || todayIso();
    this._cursor = clamp(base, this._minDate(), this._maxDate());
    this._viewMonth = firstOfMonth(this._cursor);
    this._view = 'days';
  }

  private _blocked(iso: string): boolean {
    const min = this._minDate();
    const max = this._maxDate();

    return Boolean((min && iso < min) || (max && iso > max) || this.isDateDisabled?.(iso));
  }

  private _monthOut(y: number, m: number): boolean {
    const min = this._minDate();
    const max = this._maxDate();

    return Boolean((min && toIso(y, m, 31) < min) || (max && toIso(y, m, 1) > max));
  }

  private _yearOut(y: number): boolean {
    const min = this._minDate();
    const max = this._maxDate();

    return Boolean((min && toIso(y, 11, 31) < min) || (max && toIso(y, 0, 1) > max));
  }

  private _ensureCursorVisible(): void {
    if (this._view !== 'days') {
      return;
    }

    const count = this._monthCount();
    const month = firstOfMonth(this._cursor);
    const last = addMonths(this._viewMonth, count - 1);

    if (month < this._viewMonth) {
      this._viewMonth = month;
    } else if (month > last) {
      this._viewMonth = addMonths(month, -(count - 1));
    }
  }

  protected willUpdate(changedProperties: PropertyValues<this>): void {
    if (changedProperties.has('range')) {
      this._pending = '';
      this._hover = '';
      this._syncValueState();
      this._resetCursorToValue();
    }

    if (changedProperties.has('min') || changedProperties.has('max')) {
      const clamped = clamp(this._cursor || todayIso(), this._minDate(), this._maxDate());

      if (clamped !== this._cursor) {
        this._cursor = clamped;
        this._viewMonth = firstOfMonth(clamped);
      }
    }

    if (!this._cursor) {
      this._resetCursorToValue();
    }

    if (!this._viewMonth) {
      this._viewMonth = firstOfMonth(this._cursor);
    }

    super.willUpdate(changedProperties);
  }

  private _pickerRangePreview(): { from: string; to: string } {
    return this._pending ? { from: this._pending, to: this._hover } : { from: this._from, to: this._to };
  }

  private _emitCommit(): void {
    this.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true }));
    this.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
  }

  private _applySelection(from: string, to: string, cursorIso: string, announcement: string): void {
    this._from = from;
    this._to = to;
    this._rawValue = this.range ? (from && to ? `${from}/${to}` : '') : from;
    this._pending = '';
    this._hover = '';
    this._cursor = cursorIso;
    this._view = 'days';
    this._viewMonth = firstOfMonth(cursorIso);
    this._announcement = announcement;
    this.requestUpdate();
    this._emitCommit();
  }

  private _pick(iso: string): void {
    if (this.disabled || this._blocked(iso)) {
      return;
    }

    this._cursor = iso;
    this._view = 'days';

    if (this.range) {
      const next = nextRange({ from: this._pending, to: '' }, iso);

      if (!next.to) {
        this._pending = iso;
        this._hover = '';
        this._announcement = this.localize.term('rangeStart');
        this.requestUpdate();
        void this._focusCursor();

        return;
      }

      const locale = this._locale();
      this._applySelection(next.from, next.to, iso, `${longDate(next.from, locale)} – ${longDate(next.to, locale)}`);

      return;
    }

    this._applySelection(iso, '', iso, longDate(iso, this._locale()));
  }

  private async _focusCursor(): Promise<void> {
    await this.updateComplete;

    if (typeof document === 'undefined' || !this.isConnected) {
      return;
    }

    const cell = this.shadowRoot?.querySelector<HTMLElement>('.cell[tabindex="0"]');
    cell?.focus();
  }

  private _handleCellFocus = (event: FocusEvent): void => {
    const target = event.target as HTMLElement | null;
    const iso = target?.dataset?.iso;

    if (!iso || this.disabled) {
      return;
    }

    if (this._cursor !== iso) {
      this._cursor = iso;
      this._ensureCursorVisible();
    }

    this.dispatchEvent(new WaFocusDayEvent({ date: isoToUtcDate(iso) }));
  };

  private _handleDayHover = (iso: string): void => {
    if (!this._pending || this.disabled || iso === this._hover) {
      return;
    }

    this._hover = iso;
  };

  private _stepKey(key: string, fallback: string): string {
    if (key === 'ArrowLeft' || key === 'ArrowRight' || key === 'ArrowUp' || key === 'ArrowDown') {
      return key;
    }

    if (key === 'PageUp' || key === 'PageDown') {
      return key;
    }

    return fallback;
  }

  private _nextAllowed(
    view: PcsCalendarView,
    key: string,
    cursor: string,
    options: { firstDay: number; rtl: boolean; shift: boolean },
  ): string | null {
    let candidate = nextCursor(view, key, cursor, options);

    if (!candidate) {
      return null;
    }

    const fallback = key === 'Home' ? 'ArrowRight' : key === 'End' ? 'ArrowLeft' : 'ArrowDown';

    for (let guard = 0; guard < 400; guard++) {
      const clamped = clamp(candidate, this._minDate(), this._maxDate());
      const parsed = parseIso(clamped);

      if (!parsed) {
        return null;
      }

      const allowed =
        view === 'days'
          ? !this._blocked(clamped)
          : view === 'months'
            ? !this._monthOut(parsed.y, parsed.m)
            : !this._yearOut(parsed.y);

      if (allowed) {
        return clamped;
      }

      const step = this._stepKey(key, fallback);
      const stepped = nextCursor(view, step, candidate, { ...options, shift: false });

      if (!stepped || stepped === candidate) {
        return clamped;
      }

      candidate = stepped;
    }

    return null;
  }

  private async _moveCursor(iso: string): Promise<void> {
    this._cursor = iso;
    this._ensureCursorVisible();
    await this._focusCursor();
  }

  private _handleKeyDown = (event: KeyboardEvent): void => {
    if (this.disabled || event.defaultPrevented) {
      return;
    }

    const target = event.target as HTMLElement | null;
    const currentCell = target?.closest?.('.cell') as HTMLElement | null;

    if (!currentCell) {
      return;
    }

    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this._activateCell(currentCell);

      return;
    }

    const firstDay = firstDayOf(this._locale());
    const rtl = this.localize.dir() === 'rtl';
    const next = this._nextAllowed(this._view, event.key, this._cursor, {
      firstDay,
      rtl,
      shift: event.shiftKey,
    });

    if (!next) {
      return;
    }

    event.preventDefault();
    void this._moveCursor(next);
  };

  private _activateCell(cell: HTMLElement): void {
    if (this.disabled || cell.getAttribute('aria-disabled') === 'true') {
      return;
    }

    const cursor = parseIso(this._cursor);

    if (!cursor) {
      return;
    }

    if (this._view === 'days') {
      const iso = cell.dataset.iso;

      if (iso) {
        this._pick(iso);
      }

      return;
    }

    if (this._view === 'months') {
      const month = Number(cell.dataset.month);

      if (Number.isFinite(month)) {
        this._cursor = withMonth(this._cursor, cursor.y, month);
        this._viewMonth = firstOfMonth(this._cursor);
        this._view = 'days';
        void this._focusCursor();
      }

      return;
    }

    const year = Number(cell.dataset.year);

    if (Number.isFinite(year)) {
      this._cursor = withMonth(this._cursor, year, cursor.m);
      this._view = 'months';
      void this._focusCursor();
    }
  }

  private _handleCellClick = (event: MouseEvent): void => {
    const target = event.target as HTMLElement | null;
    const cell = target?.closest?.('.cell') as HTMLElement | null;

    if (cell) {
      this._activateCell(cell);
    }
  };

  private _handleNavClick(direction: number): void {
    if (this.disabled) {
      return;
    }

    if (this._view === 'days') {
      this._viewMonth = addMonths(this._viewMonth, direction);
      this._cursor = clamp(addMonths(this._cursor, direction), this._minDate(), this._maxDate());
    } else if (this._view === 'months') {
      this._cursor = clamp(addMonths(this._cursor, direction * 12), this._minDate(), this._maxDate());
    } else {
      this._cursor = clamp(addMonths(this._cursor, direction * 120), this._minDate(), this._maxDate());
    }
  }

  private _handleTitleClick(): void {
    if (this.disabled) {
      return;
    }

    this._view = this._view === 'days' ? 'months' : this._view === 'months' ? 'years' : 'days';
    void this._focusCursor();
  }

  /** Sets focus on the current day cell (or the current month/year cell in those views). */
  focus(options?: FocusOptions): void {
    const cell = this.shadowRoot?.querySelector<HTMLElement>('.cell[tabindex="0"]');

    if (cell) {
      cell.focus(options);
    } else {
      void this._focusCursor();
    }
  }

  /** Moves the roving focus to an ISO day and focuses it. Emits `wa-focus-day` once focus lands on the cell. */
  focusDay(isoDay: string): void {
    if (!parseIso(isoDay)) {
      return;
    }

    const target = clamp(isoDay, this._minDate(), this._maxDate());
    this._cursor = target;
    this._view = 'days';
    this._viewMonth = firstOfMonth(target);
    this._ensureCursorVisible();
    void this._focusCursor();
  }

  private _renderNavigation(
    locale: string,
    view: PcsCalendarView,
    count: number,
  ): typeof nothing | ReturnType<typeof html> {
    const parsedCursor = parseIso(this._cursor) as PcsParsedDate;
    const year = parsedCursor.y;
    const start = decadeStart(year);
    let title = '';
    let unit: 'Month' | 'Year' | 'Decade' = 'Month';
    let previousOut = false;
    let nextOut = false;

    if (view === 'days') {
      const first = parseIso(this._viewMonth) ?? parsedCursor;
      const lastIso = addMonths(this._viewMonth, count - 1);
      const last = parseIso(lastIso) ?? first;
      const format = new Intl.DateTimeFormat(locale, {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
        calendar: 'gregory',
      });
      const withRange = format as unknown as { formatRange?: (from: number, to: number) => string };

      if (count > 1 && typeof withRange.formatRange === 'function') {
        title = withRange.formatRange(Date.UTC(first.y, first.m, 1), Date.UTC(last.y, last.m, 1));
      } else if (count > 1) {
        title = `${format.format(Date.UTC(first.y, first.m, 1))} – ${format.format(Date.UTC(last.y, last.m, 1))}`;
      } else {
        title = format.format(Date.UTC(first.y, first.m, 1));
      }

      const min = this._minDate();
      const max = this._maxDate();
      previousOut = Boolean(min) && this._viewMonth <= min;
      nextOut = Boolean(max) && toIso(last.y, last.m, daysInMonth(last.y, last.m)) >= max;
    } else if (view === 'months') {
      title = String(year);
      unit = 'Year';
      previousOut = this._yearOut(year - 1);
      nextOut = this._yearOut(year + 1);
    } else {
      title = `${start} – ${start + 9}`;
      unit = 'Decade';
      previousOut = this._yearOut(start - 1);
      nextOut = this._yearOut(start + 10);
    }

    const prevLabel = this.localize.term(`previous${unit}`);
    const nextLabel = this.localize.term(`next${unit}`);

    return html`
      <div part="navigation" class="navigation">
        <button
          class="nav prev"
          type="button"
          aria-label=${prevLabel}
          aria-disabled=${previousOut ? 'true' : 'false'}
          ?disabled=${previousOut || this.disabled}
          @click=${() => this._handleNavClick(-1)}
        >
          ${ICON_PREVIOUS}
        </button>
        <button
          class="title"
          type="button"
          aria-label=${this.localize.term('viewTitle', title)}
          ?disabled=${this.disabled}
          @click=${() => this._handleTitleClick()}
        >
          <span class="title-text">${title}</span>
          <span class=${classMap({ caret: true, open: this._view !== 'days' })}>${ICON_CARET}</span>
        </button>
        <button
          class="nav next"
          type="button"
          aria-label=${nextLabel}
          aria-disabled=${nextOut ? 'true' : 'false'}
          ?disabled=${nextOut || this.disabled}
          @click=${() => this._handleNavClick(1)}
        >
          ${ICON_NEXT}
        </button>
      </div>
    `;
  }

  private _renderDays(
    locale: string,
    today: string,
    firstDay: number,
    count: number,
    preview: { from: string; to: string },
  ): ReturnType<typeof html> {
    const names = weekdayNames(locale, firstDay);
    const sections = [];

    for (let i = 0; i < count; i++) {
      const monthIso = addMonths(this._viewMonth, i);
      const parsed = parseIso(monthIso);

      if (!parsed) {
        continue;
      }

      const { y, m } = parsed;
      const title = `${monthName(locale, m)} ${y}`;
      const cells = monthGrid(toIso(y, m, 1), firstDay);
      const rows = [];

      for (let row = 0; row < 6; row++) {
        const line = cells.slice(row * 7, row * 7 + 7);
        rows.push(html`
          <div class="week-row" role="row">
            ${line.map((cell, col) => {
              if (!cell.inMonth && count > 1) {
                return html`<span class="placeholder" role="gridcell" aria-hidden="true"></span>`;
              }

              const marks = dayMarks(cell.iso, {
                from: preview.from,
                to: preview.to,
                range: this.range,
                single: this._from,
                today,
                cursor: this._cursor,
              });
              const blocked = this._blocked(cell.iso);
              const current = cell.iso === this._cursor;
              const tabIndex = this.disabled ? -1 : current ? 0 : -1;

              return html`
                <div
                  part="day"
                  class=${classMap({
                    cell: true,
                    day: true,
                    selected: marks.selected,
                    'in-range': marks.inRange,
                    'range-start': marks.rangeStart,
                    'range-end': marks.rangeEnd,
                    'is-today': marks.today,
                    outside: !cell.inMonth,
                  })}
                  role="gridcell"
                  data-iso=${cell.iso}
                  data-col=${col}
                  aria-label=${longDate(cell.iso, locale)}
                  aria-selected=${marks.selected ? 'true' : 'false'}
                  aria-disabled=${blocked ? 'true' : 'false'}
                  aria-current=${marks.today ? 'date' : nothing}
                  tabindex=${tabIndex}
                  @focus=${this._handleCellFocus}
                  @pointerenter=${() => this._handleDayHover(cell.iso)}
                >
                  ${cell.day}
                </div>
              `;
            })}
          </div>
        `);
      }

      sections.push(html`
        <div part="month" class="month" role="grid" aria-label=${title}>
          <div part="weekdays" class="weekdays" role="row">
            ${names.map(
              name => html`<span class="weekday" role="columnheader" aria-label=${name.long}>${name.short}</span>`,
            )}
          </div>
          ${rows}
        </div>
      `);
    }

    return html` <div class="days" style=${`--pcs-months: ${count}`}>${sections}</div> `;
  }

  private _renderMonths(locale: string, cursor: PcsParsedDate): ReturnType<typeof html> {
    const cells = [];
    const chosen = parseIso(this._from);

    for (let month = 0; month < 12; month++) {
      const selected = Boolean(chosen && chosen.y === cursor.y && chosen.m === month);
      const blocked = this._monthOut(cursor.y, month);
      const current = month === cursor.m;
      const tabIndex = this.disabled ? -1 : current ? 0 : -1;

      cells.push(html`
        <button
          class=${classMap({ cell: true, month: true, selected })}
          type="button"
          data-month=${month}
          aria-label=${`${monthName(locale, month)} ${cursor.y}`}
          aria-pressed=${selected ? 'true' : 'false'}
          aria-disabled=${blocked ? 'true' : 'false'}
          tabindex=${tabIndex}
        >
          ${monthName(locale, month, 'short')}
        </button>
      `);
    }

    return html`<div class="months" role="group" aria-label=${`${cursor.y}`}>${cells}</div>`;
  }

  private _renderYears(cursor: PcsParsedDate): ReturnType<typeof html> {
    const start = decadeStart(cursor.y);
    const cells = [];
    const chosen = parseIso(this._from);

    for (let year = start - 1; year <= start + 10; year++) {
      const selected = Boolean(chosen && chosen.y === year);
      const outside = year < start || year > start + 9;
      const blocked = this._yearOut(year);
      const current = year === cursor.y;
      const tabIndex = this.disabled ? -1 : current ? 0 : -1;

      cells.push(html`
        <button
          class=${classMap({ cell: true, year: true, selected, outside })}
          type="button"
          data-year=${year}
          aria-pressed=${selected ? 'true' : 'false'}
          aria-disabled=${blocked ? 'true' : 'false'}
          tabindex=${tabIndex}
        >
          ${year}
        </button>
      `);
    }

    return html`<div class="years" role="group" aria-label=${`${start} – ${start + 9}`}>${cells}</div>`;
  }

  render() {
    const locale = this._locale();
    const dir = this.localize.dir() === 'rtl' ? 'rtl' : 'ltr';
    const today = todayIso();
    const count = this._monthCount();
    const cursor = parseIso(this._cursor) ?? parseIso(todayIso());
    const firstDay = firstDayOf(locale);
    const preview = this._pickerRangePreview();

    if (!cursor) {
      return html``;
    }

    return html`
      <div
        part="calendar"
        class="calendar"
        dir=${dir}
        role="group"
        aria-label=${this.localize.term('chooseDate')}
        aria-disabled=${this.disabled ? 'true' : 'false'}
        @keydown=${this._handleKeyDown}
        @click=${this._handleCellClick}
      >
        ${this._renderNavigation(locale, this._view, count)}
        ${this._view === 'days'
          ? this._renderDays(locale, today, firstDay, count, preview)
          : this._view === 'months'
            ? this._renderMonths(locale, cursor)
            : this._renderYears(cursor)}
        <div class="live" role="status" aria-live="polite" aria-atomic="true">${this._announcement}</div>
      </div>
    `;
  }
}

WaPcsDatePicker.disableWarning?.('change-in-update');

declare global {
  interface HTMLElementTagNameMap {
    'wa-pcs-date-picker': WaPcsDatePicker;
  }
}
