import { html, nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';
import { WaFocusDayEvent } from '../../events/focus-day.js';
import { announce } from '../../internal/live-announcer.js';
import {
  addMonths,
  clamp,
  dayMarks,
  decadeStart,
  firstDayOf,
  formatSelection,
  getDateTimeFormat,
  isoToUtcDate,
  isUnavailable,
  longDate,
  longSelection,
  monthGrid,
  monthName,
  nextCursor,
  nextRange,
  normalizeDateBound,
  parseIso,
  parseSelection,
  resolveLocale,
  todayIso,
  weekdayNames,
  weekOf,
  withMonth,
  type PcsCalendarView,
  type PcsDayLimits,
  type PcsMonthCell,
} from '../../internal/pcs/date-grid.js';
import { PcsLocalized } from '../../internal/pcs/localized.js';
import WebAwesomeElement from '../../internal/webawesome-element.js';
import '../icon/icon.js';
import styles from './pcs-date-picker.styles.js';

const firstOfMonth = (iso: string): string => `${iso.slice(0, 8)}01`;
const yearOf = (iso: string): number => Number(iso.slice(0, 4));

/** Months that the previous and next buttons move in each view, and the words in their labels. */
const PAGES = {
  days: { months: 1, previous: 'previousMonth', next: 'nextMonth' },
  months: { months: 12, previous: 'previousYear', next: 'nextYear' },
  years: { months: 120, previous: 'previousDecade', next: 'nextDecade' },
} as const;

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
@customElement('wa-pcs-date-picker')
export default class WaPcsDatePicker extends PcsLocalized(WebAwesomeElement) {
  static css = styles;

  private rawValue = '';

  @state() private fromDay = '';
  @state() private toDay = '';
  @state() private view: PcsCalendarView = 'days';
  /** The day, month or year that holds the roving focus. Empty until the next update places it on the value. */
  @state() private cursor = '';
  /** The first day of the first month shown. */
  @state() private shownMonth = '';
  /** The first end of a range while the user chooses the second one. */
  @state() private pending = '';
  @state() private hovered = '';

  /**
   * The selected value: an ISO day (`yyyy-MM-dd`), or an ISO interval (`from/to`) in range mode. It is empty when nothing
   * is selected. A started range changes it only when the second day is chosen. Setting it emits no events.
   */
  @property({ attribute: 'value' })
  get value(): string {
    return formatSelection({ from: this.fromDay, to: this.toDay }, this.range);
  }

  set value(raw: string | null | undefined) {
    const next = raw ?? '';

    if (next !== this.rawValue) {
      this.rawValue = next;
      this.readValue();
    }
  }

  /** The first day of the range, or the selected day in single mode. Empty when there is no value. */
  get from(): string {
    return this.fromDay;
  }

  /** The last day of the range. Empty when there is no value, and in single mode. */
  get to(): string {
    return this.toDay;
  }

  /** Selects a range of days instead of one day. */
  @property({ type: Boolean, reflect: true }) range = false;

  /** The earliest selectable ISO day. */
  @property() min = '';

  /** The latest selectable ISO day. */
  @property() max = '';

  /** Disables the calendar. */
  @property({ type: Boolean, reflect: true }) disabled = false;

  /** The locale of month names, weekday names and the first day of the week. Defaults to the page language. */
  @property() locale = '';

  /** Marks single days unavailable. Called with an ISO day; return `true` to block it. */
  @property({ attribute: false }) isDateDisabled?: (isoDay: string) => boolean;

  /** The number of months shown side by side, `1` or `2`. */
  @property({ attribute: false }) months = 1;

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

    this.checkPending();
    const cursor = this.clampDay(this.cursor || this.fromDay || todayIso());

    if (cursor !== this.cursor) {
      this.cursor = cursor;
      this.shownMonth = firstOfMonth(cursor);
    } else if (changedProperties.has('months') && this.view === 'days') {
      // With fewer months, the month of the current day may be the one that went away.
      this.showDay(cursor);
    }

    // At the end of the calendar the last month goes last, because there is none after it.
    if (!addMonths(this.shownMonth, this.shownMonths - 1)) {
      this.shownMonth = addMonths(this.shownMonth, -1);
    }

    super.willUpdate(changedProperties);
  }

  /** Sets focus on the current day, month or year. */
  override focus(options?: FocusOptions) {
    this.shadowRoot?.querySelector<HTMLElement>('.cell[tabindex="0"]')?.focus(options);
  }

  /** Shows an ISO day and sets focus on it. The value does not change. */
  focusDay(isoDay: string) {
    if (parseIso(isoDay)) {
      this.showDay(this.clampDay(isoDay));
      this.focusCursor();
    }
  }

  private readValue() {
    const { from, to } = parseSelection(this.rawValue, this.range);
    this.fromDay = from;
    this.toDay = to;
    this.pending = '';
    this.hovered = '';
    this.cursor = '';
    this.view = 'days';
  }

  private get limits(): PcsDayLimits {
    const { isDateDisabled } = this;

    return { min: normalizeDateBound(this.min), max: normalizeDateBound(this.max), isDateDisabled };
  }

  /** Drops a started range when its first day cannot be chosen any more. */
  private checkPending() {
    if (this.pending && isUnavailable(this.pending, this.limits)) {
      this.pending = '';
      this.hovered = '';
    }
  }

  private clampDay(iso: string) {
    return clamp(iso, this.limits.min, this.limits.max);
  }

  private get shownMonths() {
    return Math.min(2, Math.max(1, Math.trunc(this.months) || 1));
  }

  /** Moves the cursor to a day in the days view and scrolls the shown months only when they do not include it. */
  private showDay(iso: string) {
    const month = firstOfMonth(iso);
    const last = this.shownMonths - 1;
    this.cursor = iso;
    this.view = 'days';

    if (month < this.shownMonth) {
      this.shownMonth = month;
    } else if (month > addMonths(this.shownMonth, last)) {
      this.shownMonth = addMonths(month, -last);
    }
  }

  private focusCursor() {
    void this.updateComplete.then(() => this.focus());
  }

  /** True when the whole day, month or year around an ISO day cannot be chosen in the view. */
  private isOut(view: PcsCalendarView, iso: string): boolean {
    if (view === 'days') {
      return isUnavailable(iso, this.limits);
    }

    const length = view === 'months' ? 7 : 4;
    const { min, max } = this.limits;
    const cell = iso.slice(0, length);

    return Boolean(!cell || (min && cell < min.slice(0, length)) || (max && cell > max.slice(0, length)));
  }

  private select(from: string, to: string, cursor: string) {
    const locale = resolveLocale(this.locale, this.localize.lang());
    this.fromDay = from;
    this.toDay = to;
    this.rawValue = this.value;
    this.pending = '';
    this.hovered = '';
    this.showDay(cursor);
    announce(longSelection({ from, to }, locale));
    this.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true }));
    this.dispatchEvent(new Event('change', { bubbles: true, composed: true }));

    // In another month the focused cell is another day. Focus that a listener moved away stays there.
    void this.updateComplete.then(() => {
      if (this.shadowRoot?.activeElement) {
        this.focus();
      }
    });
  }

  private pick(iso: string) {
    if (!this.range) {
      this.select(iso, '', iso);
      return;
    }

    // `isDateDisabled` can answer differently without a new render.
    this.checkPending();
    const { from, to } = nextRange({ from: this.pending, to: '' }, iso);

    if (to) {
      this.select(from, to, iso);
      return;
    }

    this.pending = from;
    this.hovered = '';
    this.showDay(iso);
    this.focusCursor();
    announce(this.localize.term('rangeStart'));
  }

  private activate(cell: HTMLElement) {
    const { iso = '' } = cell.dataset;

    if (this.disabled || this.isOut(this.view, iso)) {
      return;
    }

    if (this.view === 'days') {
      this.pick(iso);
      return;
    }

    if (this.view === 'months') {
      this.showDay(this.clampDay(iso));
    } else {
      this.cursor = this.clampDay(iso);
      this.view = 'months';
    }

    this.focusCursor();
  }

  /**
   * Where a key moves to from the focused cell, past cells that cannot be chosen. `''` when there is nothing to move to, and
   * null when the key does not move. The focused cell is not always the cursor: a click also focuses an unavailable day.
   */
  private nextAllowed({ key, shiftKey }: KeyboardEvent, from: string): string | null {
    const isEnd = key === 'Home' || key === 'End';

    if (this.view === 'days' && isEnd) {
      const firstDay = firstDayOf(resolveLocale(this.locale, this.localize.lang()));
      const allowed = weekOf(from, firstDay).filter(day => !this.isOut('days', day));

      return allowed[key === 'Home' ? 0 : allowed.length - 1] ?? '';
    }

    const options = { rtl: this.localize.dir() === 'rtl', shift: shiftKey };
    let candidate = nextCursor(this.view, key, from, options);

    if (!candidate || isEnd) {
      return candidate && this.clampDay(candidate);
    }

    let day = from;

    // A custom check can block every day, so the search stops after a year of steps.
    for (let steps = 0; candidate && steps < 366; steps++) {
      const next = this.clampDay(candidate);

      // Beyond a limit the nearest day that can be chosen lies behind, and a key never moves the other way.
      if (next === day || next > day !== candidate > day) {
        return '';
      }

      if (!this.isOut(this.view, next)) {
        return next;
      }

      day = next;
      candidate = nextCursor(this.view, key, day, options);
    }

    return '';
  }

  private handleKeyDown = (event: KeyboardEvent) => {
    const cell = (event.target as Element).closest<HTMLElement>('.cell');

    if (this.disabled || !cell) {
      return;
    }

    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.activate(cell);
      return;
    }

    const next = this.nextAllowed(event, cell.dataset.iso ?? '');

    if (next === null) {
      return;
    }

    // Also without a move, or the key would scroll the page.
    event.preventDefault();

    if (next) {
      if (this.view === 'days') {
        this.showDay(next);
      } else {
        this.cursor = next;
      }

      this.focusCursor();
    }
  };

  private handleClick = (event: MouseEvent) => {
    const cell = (event.target as Element).closest<HTMLElement>('.cell');

    if (cell) {
      this.activate(cell);
    }
  };

  /** Drops an unfinished range when focus leaves the calendar. */
  private handleFocusOut = (event: FocusEvent) => {
    if (!this.contains(event.relatedTarget as Node | null)) {
      this.pending = '';
      this.hovered = '';
    }
  };

  private handleDayFocus = (event: FocusEvent) => {
    const { iso = '' } = (event.target as HTMLElement).dataset;

    if (!this.disabled) {
      // The focus comes before the click. Showing another month here would put another day under the pointer.
      this.cursor = this.clampDay(iso);
      this.dispatchEvent(new WaFocusDayEvent({ date: isoToUtcDate(iso) }));
    }
  };

  private handleDayHover = (event: PointerEvent) => {
    if (this.pending) {
      this.hovered = (event.target as HTMLElement).dataset.iso ?? '';
    }
  };

  private turnPage(direction: 1 | -1) {
    let months = PAGES[this.view].months * direction;

    if (this.view === 'days') {
      const month = firstOfMonth(this.cursor);
      const first = this.shownMonth;
      const last = addMonths(first, this.shownMonths - 1);
      this.shownMonth = addMonths(first, months);

      // The cursor can be on a visible day of the month before or after the shown ones. It goes to a shown month too.
      if (month > last) {
        months -= 1;
      } else if (month < first) {
        months += 1;
      }
    }

    this.cursor = this.clampDay(addMonths(this.cursor, months));
  }

  private handleTitleClick() {
    if (this.view === 'years') {
      // The other views may have moved to another year.
      this.showDay(this.cursor);
    } else {
      this.view = this.view === 'days' ? 'months' : 'years';
    }

    this.focusCursor();
  }

  /** The current day in another year, or `''` when the calendar does not have that year. */
  private inYear(year: number) {
    return addMonths(this.cursor, (year - yearOf(this.cursor)) * 12);
  }

  private renderNavigation(locale: string) {
    const { view, cursor, shownMonth } = this;
    const year = yearOf(cursor);
    const decade = decadeStart(year);
    const last = addMonths(shownMonth, this.shownMonths - 1);
    const page = PAGES[view];
    const [back, forward] = this.localize.dir() === 'rtl' ? ['right', 'left'] : ['left', 'right'];
    let title = String(year);
    const isYearOut = (other: number) => this.isOut('years', this.inYear(other));
    let previousOut = isYearOut(year - 1);
    let nextOut = isYearOut(year + 1);

    if (view === 'days') {
      const format = getDateTimeFormat(locale, {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
        calendar: 'gregory',
      }) as Intl.DateTimeFormat & { formatRange(start: Date, end: Date): string };
      title = format.formatRange(isoToUtcDate(shownMonth), isoToUtcDate(last));
      previousOut = this.isOut('months', addMonths(shownMonth, -1));
      nextOut = this.isOut('months', addMonths(last, 1));
    } else if (view === 'years') {
      title = `${decade} – ${decade + 9}`;
      previousOut = isYearOut(decade - 1);
      nextOut = isYearOut(decade + 10);
    }

    return html`
      <div part="navigation" class="navigation">
        <button
          class="nav prev"
          type="button"
          aria-label=${this.localize.term(page.previous)}
          ?disabled=${previousOut || this.disabled}
          @click=${() => this.turnPage(-1)}
        >
          <wa-icon library="system" name="chevron-${back}"></wa-icon>
        </button>
        <button
          class="title"
          type="button"
          aria-label=${this.localize.term('viewTitle', title)}
          ?disabled=${this.disabled}
          @click=${this.handleTitleClick}
        >
          <span class="title-text">${title}</span>
          <wa-icon
            class=${classMap({ caret: true, open: view !== 'days' })}
            library="system"
            name="chevron-down"
          ></wa-icon>
        </button>
        <button
          class="nav next"
          type="button"
          aria-label=${this.localize.term(page.next)}
          ?disabled=${nextOut || this.disabled}
          @click=${() => this.turnPage(1)}
        >
          <wa-icon library="system" name="chevron-${forward}"></wa-icon>
        </button>
      </div>
    `;
  }

  private renderMonth(locale: string, firstDay: number, monthIso: string) {
    const month = parseIso(monthIso);

    if (!month) {
      return nothing;
    }

    const cells = monthGrid(monthIso, firstDay);
    const marks = {
      from: this.pending || this.fromDay,
      to: this.pending ? this.hovered : this.toDay,
      range: this.range,
      today: todayIso(),
    };

    return html`
      <div part="month" class="month" role="grid" aria-label=${`${monthName(locale, month.m)} ${month.y}`}>
        <div part="weekdays" class="weekdays" role="row">
          ${weekdayNames(locale, firstDay).map(
            ({ short, long }) =>
              html`<span class="weekday" role="columnheader" aria-label=${long} title=${long}>${short}</span>`,
          )}
        </div>
        ${[0, 7, 14, 21, 28, 35].map(
          start =>
            html`<div class="week-row" role="row">
              ${cells.slice(start, start + 7).map((cell, column) => this.renderDay(cell, column, locale, marks))}
            </div>`,
        )}
      </div>
    `;
  }

  private renderDay(
    { iso, day, inMonth }: PcsMonthCell,
    column: number,
    locale: string,
    marks: Parameters<typeof dayMarks>[1],
  ) {
    // Two months side by side would show the days around the month change twice. A day without `iso` is none.
    if (!iso || (!inMonth && this.shownMonths > 1)) {
      return html`<span class="placeholder" role="gridcell" aria-hidden="true"></span>`;
    }

    const { selected, inRange, rangeStart, rangeEnd, today } = dayMarks(iso, marks);

    return html`
      <div
        part="day"
        class=${classMap({
          cell: true,
          day: true,
          selected,
          'in-range': inRange,
          'range-start': rangeStart,
          'range-end': rangeEnd,
          'is-today': today,
          outside: !inMonth,
        })}
        role="gridcell"
        data-iso=${iso}
        data-col=${column}
        aria-label=${longDate(iso, locale)}
        aria-selected=${selected ? 'true' : 'false'}
        aria-disabled=${this.isOut('days', iso) ? 'true' : 'false'}
        aria-current=${today ? 'date' : nothing}
        tabindex=${iso === this.cursor && !this.disabled ? 0 : -1}
        @focus=${this.handleDayFocus}
        @pointerenter=${this.handleDayHover}
      >
        ${day}
      </div>
    `;
  }

  /** A month or year button. `iso` is the day that the cursor moves to when it is chosen. */
  private renderCell(view: 'months' | 'years', iso: string, text: string, label?: string, outside = false) {
    if (!iso) {
      return html`<span aria-hidden="true"></span>`;
    }

    const length = view === 'months' ? 7 : 4;
    const isCell = (day: string) => day.slice(0, length) === iso.slice(0, length);

    return html`
      <button
        class=${classMap({ cell: true, [view === 'months' ? 'month' : 'year']: true, outside })}
        type="button"
        data-iso=${iso}
        aria-label=${label ?? nothing}
        aria-pressed=${isCell(this.fromDay) ? 'true' : 'false'}
        aria-disabled=${this.isOut(view, iso) ? 'true' : 'false'}
        tabindex=${isCell(this.cursor) && !this.disabled ? 0 : -1}
      >
        ${text}
      </button>
    `;
  }

  private renderView(locale: string) {
    const year = yearOf(this.cursor);

    if (this.view === 'days') {
      const firstDay = firstDayOf(locale);

      return html`<div class="days">
        ${Array.from({ length: this.shownMonths }, (_, index) =>
          this.renderMonth(locale, firstDay, addMonths(this.shownMonth, index)),
        )}
      </div>`;
    }

    if (this.view === 'months') {
      return html`<div class="months" role="group" aria-label=${year}>
        ${Array.from({ length: 12 }, (_, month) =>
          this.renderCell(
            'months',
            withMonth(this.cursor, year, month),
            monthName(locale, month, 'short'),
            `${monthName(locale, month)} ${year}`,
          ),
        )}
      </div>`;
    }

    const decade = decadeStart(year);

    return html`<div class="years" role="group" aria-label=${`${decade} – ${decade + 9}`}>
      ${Array.from({ length: 12 }, (_, index) => {
        const cellYear = decade - 1 + index;

        return this.renderCell(
          'years',
          this.inYear(cellYear),
          String(cellYear),
          undefined,
          index === 0 || index === 11,
        );
      })}
    </div>`;
  }

  override render() {
    const locale = resolveLocale(this.locale, this.localize.lang());

    return html`
      <div
        part="calendar"
        class="calendar"
        dir=${this.localize.dir() === 'rtl' ? 'rtl' : 'ltr'}
        role="group"
        aria-label=${this.localize.term('chooseDate')}
        aria-disabled=${this.disabled ? 'true' : 'false'}
        @keydown=${this.handleKeyDown}
        @click=${this.handleClick}
      >
        ${this.renderNavigation(locale)} ${this.renderView(locale)}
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
