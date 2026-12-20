// cspell:ignore Hijri

// Pure calendar logic shared by wa-pcs-date-picker and wa-pcs-date-input; no DOM, no time zones.
//
// A calendar date is an ISO string `yyyy-MM-dd`, a time is `HH:mm`. Strings of that shape sort
// chronologically, so plain string comparison is used throughout. Month numbers are zero-based
// (as in `Date`) only in the numeric helpers; ISO strings carry the human one-based month.
// The month-grid layout follows the approach of Air Datepicker (MIT, t1m0n/air-datepicker).

export interface PcsParsedDate {
  y: number;
  m: number;
  d: number;
}

export interface PcsParsedTime {
  h: number;
  mi: number;
}

export interface PcsMonthCell {
  iso: string;
  day: number;
  inMonth: boolean;
}

export interface PcsDateRange {
  from: string;
  to: string;
}

export type PcsRangePresetId =
  | 'today'
  | 'yesterday'
  | 'last7'
  | 'last30'
  | 'thisMonth'
  | 'lastMonth'
  | 'next7'
  | 'next30';

export interface PcsRangePreset {
  id: PcsRangePresetId;
  from: string;
  to: string;
}

export interface PcsTypedValue {
  from: string;
  to: string;
  time: string | null;
}

export interface PcsParseTypedOptions {
  range?: boolean;
  withTime?: boolean;
}

export interface PcsDatePatternTokens {
  year?: string;
  month?: string;
  day?: string;
}

export type PcsDatePart = 'year' | 'month' | 'day';

export type PcsCalendarView = 'days' | 'months' | 'years';

export interface PcsCursorOptions {
  rtl?: boolean;
  shift?: boolean;
}

export interface PcsDayMarkOptions {
  from?: string;
  to?: string;
  range?: boolean;
  today?: string;
}

export interface PcsDayMarks {
  selected: boolean;
  inRange: boolean;
  rangeStart: boolean;
  rangeEnd: boolean;
  today: boolean;
}

export interface PcsWeekdayName {
  short: string;
  long: string;
}

interface LocaleWithWeekInfo extends Intl.Locale {
  getWeekInfo?: () => { firstDay?: number };
  weekInfo?: { firstDay?: number };
}

const pad = (n: number, width = 2): string => String(n).padStart(width, '0');
const isLeap = (y: number): boolean => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

export const daysInMonth = (y: number, m: number): number =>
  m === 1 ? (isLeap(y) ? 29 : 28) : [3, 5, 8, 10].includes(m) ? 30 : 31;

export const toIso = (y: number, m: number, d: number): string => `${pad(y, 4)}-${pad(m + 1)}-${pad(d)}`;

/** Parses a strict `yyyy-MM-dd` (years 1000-9999, real calendar days only); null when invalid. */
export function parseIso(text: string | null | undefined): PcsParsedDate | null {
  const match = /^([1-9]\d{3})-(\d{2})-(\d{2})$/.exec(text ?? '');

  if (!match) {
    return null;
  }

  const y = +match[1];
  const m = +match[2] - 1;
  const d = +match[3];

  return m >= 0 && m < 12 && d >= 1 && d <= daysInMonth(y, m) ? { y, m, d } : null;
}

export const isIso = (text: string | null | undefined): boolean => parseIso(text) !== null;

/** Parses `HH:mm`; null when invalid. */
export function parseTime(text: string | null | undefined): PcsParsedTime | null {
  const match = /^(\d{2}):(\d{2})$/.exec(text ?? '');

  return match && +match[1] < 24 && +match[2] < 60 ? { h: +match[1], mi: +match[2] } : null;
}

/** Rounds minutes to the nearest step without ever reaching 60 (59 with step 30 gives 30). */
export const snapMinutes = (mi: number, step: number): number => {
  const safeStep = Math.max(1, Math.trunc(step) || 1);

  return Math.min(Math.floor(59 / safeStep) * safeStep, Math.round(mi / safeStep) * safeStep);
};

/**
 * One ArrowUp/ArrowDown step of the minutes field: snaps onto the `step` grid and carries into the hour, wrapping at
 * midnight (23:55 up by 5 gives 00:00; 14:33 up by 5 gives 14:35, down gives 14:30).
 */
export function stepTimeByMinutes(time: string, direction: number, step: number): string {
  const parsed = parseTime(time);

  if (!parsed) {
    return time;
  }

  const safeStep = Math.max(1, Math.trunc(step) || 1);
  const { h, mi } = parsed;
  const total = h * 60 + mi;
  const remainder = total % safeStep;
  const next = direction > 0 ? total + (safeStep - remainder) : total - (remainder || safeStep);
  const wrapped = ((next % 1440) + 1440) % 1440;

  return formatTime(Math.floor(wrapped / 60), wrapped % 60);
}

export const formatTime = (h: number, mi: number): string => `${pad(h)}:${pad(mi)}`;

/** Parses `yyyy-MM-dd` optionally followed by `T` or a space and `HH:mm[:ss]`; null when invalid. */
export function parseDateTime(text: string | null | undefined): { date: string; time: string | null } | null {
  const match = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2})(?::(\d{2})(?:\.\d+)?)?)?$/.exec((text ?? '').trim());

  if (!match || !isIso(match[1])) {
    return null;
  }

  if (match[2] && !parseTime(match[2])) {
    return null;
  }

  if (match[3] && Number(match[3]) > 59) {
    return null;
  }

  return { date: match[1], time: match[2] ?? null };
}

const utcOf = (iso: string): number => {
  const parsed = parseIso(iso);

  return parsed ? Date.UTC(parsed.y, parsed.m, parsed.d) : NaN;
};

/** The calendar ends where `parseIso()` does, at the years 1000 and 9999. A day beyond that is `''`, like no day. */
const supported = (iso: string): string => (isIso(iso) ? iso : '');

const isoOfUtc = (ms: number): string => {
  const dt = new Date(ms);

  return supported(toIso(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate()));
};

/** Adds days. Returns `''` for an invalid day, and for a result outside the supported years. */
export const addDays = (iso: string, n: number): string => {
  const utc = utcOf(iso);

  return Number.isNaN(utc) ? '' : isoOfUtc(utc + n * 86_400_000);
};

/**
 * Adds calendar months, clamping the day to the target month's length (Jan 31 + 1 -> Feb 28/29). Returns `''` like
 * `addDays()`.
 */
export function addMonths(iso: string, n: number): string {
  const parsed = parseIso(iso);

  if (!parsed) {
    return '';
  }

  const { y, m, d } = parsed;
  const index = y * 12 + m + n;
  const year = Math.floor(index / 12);
  const month = index - year * 12;

  return supported(toIso(year, month, Math.min(d, daysInMonth(year, month))));
}

/** Weekday of an ISO date, 0 = Sunday. */
export const weekday = (iso: string): number => {
  const utc = utcOf(iso);

  return Number.isNaN(utc) ? 0 : new Date(utc).getUTCDay();
};

/** Same date with another year/month, day clamped; month is zero-based. */
export function withMonth(iso: string, year: number, month: number): string {
  const parsed = parseIso(iso);

  if (!parsed) {
    return '';
  }

  return toIso(year, month, Math.min(parsed.d, daysInMonth(year, month)));
}

export const clamp = (iso: string, min = '', max = ''): string =>
  min && iso < min ? min : max && iso > max ? max : iso;

/**
 * The six-week grid for a month, so the picker keeps a constant height.
 *
 * @returns 42 cells, `firstDay` (0 = Sunday) first. Cells outside the supported years have no `iso`.
 */
export function monthGrid(iso: string, firstDay: number): PcsMonthCell[] {
  const parsed = parseIso(iso);

  if (!parsed) {
    return [];
  }

  const { y, m } = parsed;
  const first = toIso(y, m, 1);
  const before = (weekday(first) - firstDay + 7) % 7;

  return Array.from({ length: 42 }, (_, i) => {
    const cell = addDays(first, i - before);
    const cellParsed = parseIso(cell);

    return {
      iso: cell,
      day: cellParsed ? cellParsed.d : 0,
      inMonth: cellParsed ? cellParsed.y === y && cellParsed.m === m : false,
    };
  });
}

/** The seven days of the week around a day, `firstDay` (0 = Sunday) first. Days outside the supported years are `''`. */
export function weekOf(iso: string, firstDay: number): string[] {
  const column = (weekday(iso) - firstDay + 7) % 7;

  return Array.from({ length: 7 }, (_, i) => addDays(iso, i - column));
}

/** First year of the ten-year block shown by the years view (e.g. 2026 -> 2020). */
export const decadeStart = (year: number): number => Math.floor(year / 10) * 10;

/** Range selection: the first click starts, the second completes (swapped when earlier). */
export function nextRange({ from, to }: PcsDateRange, iso: string): PcsDateRange {
  if (!from || to) {
    return { from: iso, to: '' };
  }

  return iso < from ? { from: iso, to: from } : { from, to: iso };
}

export const isBetween = (iso: string, from: string, to: string): boolean =>
  Boolean(from && to) && iso > from && iso < to;

/** Splits an interval `from/to`, ignoring times; null unless both ends are valid and ordered. */
export function parseInterval(text: string | null | undefined): [string, string] | null {
  const [from, to, ...rest] = (text ?? '').split('/').map(end => parseDateTime(end)?.date);

  return rest.length === 0 && from && to && from <= to ? [from, to] : null;
}

/** Reads the `value` of a date element: an interval in range mode, otherwise one day with an optional time. */
export function parseSelection(text: string | null | undefined, range: boolean): PcsTypedValue {
  if (range) {
    const [from, to] = parseInterval(text) ?? ['', ''];

    return { from, to, time: null };
  }

  const parsed = parseDateTime(text);

  return { from: parsed?.date ?? '', to: '', time: parsed?.time ?? null };
}

/** The `value` of a date element without its time: `from/to` in range mode, otherwise the day. */
export const formatSelection = ({ from, to }: PcsDateRange, range: boolean): string =>
  range ? (from && to ? `${from}/${to}` : '') : from;

/** Which days an element offers. Empty bounds are open. */
export interface PcsDayLimits {
  min: string;
  max: string;
  isDateDisabled?: (isoDay: string) => boolean;
}

/** True for a day that cannot be chosen, and for `''`, which is no day. */
export const isUnavailable = (iso: string, { min, max, isDateDisabled }: PcsDayLimits): boolean =>
  Boolean(!iso || (min && iso < min) || (max && iso > max) || isDateDisabled?.(iso));

/** The current day in the user's own time zone. */
export const todayIso = (): string => {
  const now = new Date();

  return toIso(now.getFullYear(), now.getMonth(), now.getDate());
};

/** Ready-made inclusive ranges relative to `today`, for quick-pick buttons. */
export function rangePresets(today: string): PcsRangePreset[] {
  const parsed = parseIso(today);

  if (!parsed) {
    return [];
  }

  const { y, m } = parsed;
  const monthStart = toIso(y, m, 1);
  const monthEnd = (start: string): string => addDays(addMonths(start, 1), -1);
  const previousStart = addMonths(monthStart, -1);

  return [
    { id: 'today', from: today, to: today },
    { id: 'yesterday', from: addDays(today, -1), to: addDays(today, -1) },
    { id: 'last7', from: addDays(today, -6), to: today },
    { id: 'last30', from: addDays(today, -29), to: today },
    { id: 'thisMonth', from: monthStart, to: monthEnd(monthStart) },
    { id: 'lastMonth', from: previousStart, to: monthEnd(previousStart) },
    { id: 'next7', from: today, to: addDays(today, 6) },
    { id: 'next30', from: today, to: addDays(today, 29) },
  ];
}

// ---- locale helpers -------------------------------------------------------------------------

/** The first wanted locale that is well formed, or English. */
export function resolveLocale(...wanted: string[]): string {
  for (const locale of wanted.filter(Boolean)) {
    try {
      return new Intl.Locale(locale).toString();
    } catch {
      // Try the next one.
    }
  }

  return 'en';
}

const latin = (locale: string): Intl.Locale => new Intl.Locale(locale, { numberingSystem: 'latn' });

/** Normalizes a date bound (`min`/`max`) to a valid ISO day, or `''` for missing or malformed values. */
export function normalizeDateBound(value: unknown): string {
  return normalizeDateTimeBound(value).slice(0, 10);
}

/**
 * Normalizes a date or date-time bound to `yyyy-MM-dd` or `yyyy-MM-ddTHH:mm`, or `''` for missing or malformed
 * values. Bounds with a time keep their time for date-time validation.
 */
export function normalizeDateTimeBound(value: unknown): string {
  if (typeof value !== 'string') {
    return '';
  }

  const parsed = parseDateTime(value.trim());

  if (!parsed) {
    return '';
  }

  return parsed.time ? `${parsed.date}T${parsed.time}` : parsed.date;
}

const formatterCache = new Map<string, Intl.DateTimeFormat>();

/** Returns a cached `Intl.DateTimeFormat` for the locale and options. */
export function getDateTimeFormat(
  locale: string | Intl.Locale,
  options: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormat {
  const key = `${String(locale)}|${JSON.stringify(options)}`;
  let formatter = formatterCache.get(key);

  if (!formatter) {
    if (formatterCache.size >= 250) {
      formatterCache.clear();
    }
    formatter = new Intl.DateTimeFormat(locale as unknown as string, options);
    formatterCache.set(key, formatter);
  }

  return formatter;
}

/** First day of the week for a locale, 0 = Sunday (Monday when the runtime cannot tell). */
export function firstDayOf(locale: string): number {
  try {
    const loc = new Intl.Locale(locale) as LocaleWithWeekInfo;
    const info = typeof loc.getWeekInfo === 'function' ? loc.getWeekInfo() : loc.weekInfo;

    return (info?.firstDay ?? 1) % 7;
  } catch {
    return 1;
  }
}

// The value contract is Gregorian (ISO), so a locale whose default calendar is not (Thai Buddhist, Persian, Hijri)
// must still show and read the Gregorian date. Otherwise the field shows 2569 for 2026 and typing it back reads 2569.
const numericDate = (locale: string): Intl.DateTimeFormat =>
  getDateTimeFormat(latin(locale), {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: 'UTC',
    calendar: 'gregory',
  });

/** Locale-ordered numeric date, e.g. `10/10/2026` or `10.10.2026 г.`; the parser below reads it back. */
export const formatDate = (iso: string, locale: string): string => {
  const utc = utcOf(iso);

  return Number.isNaN(utc) ? '' : numericDate(locale).format(utc);
};

/** Placeholder-style pattern of the locale's numeric format, e.g. `dd.mm.yyyy г.`; `tokens` renames the letters. */
export const datePattern = (locale: string, tokens: PcsDatePatternTokens = {}): string => {
  const names = { year: tokens.year ?? 'yyyy', month: tokens.month ?? 'mm', day: tokens.day ?? 'dd' };

  return numericDate(locale)
    .formatToParts(Date.UTC(2001, 1, 3))
    .map(({ type, value }) => (type === 'year' || type === 'month' || type === 'day' ? names[type] : value))
    .join('')
    .trim();
};

/** Field order of the locale's numeric date format, e.g. ['day', 'month', 'year']. */
export const dateOrder = (locale: string): PcsDatePart[] =>
  numericDate(locale)
    .formatToParts(Date.UTC(2001, 1, 3))
    .map(part => part.type)
    .filter((type): type is PcsDatePart => type === 'year' || type === 'month' || type === 'day');

/** Parses ISO or locale-ordered numeric text (`3/2/2001`, `03.02.01`); null when not a real date. */
export function parseTypedDate(text: string | null | undefined, locale: string): string | null {
  const trimmed = (text ?? '')
    .replace(/[\u200e\u200f\u061c]/g, '')
    .trim()
    .replace(/\D+$/, '');

  if (isIso(trimmed)) {
    return trimmed;
  }

  if (!/^\d{1,4}[./\-\s]+\d{1,4}[./\-\s]+\d{1,4}$/.test(trimmed)) {
    return null;
  }

  const numbers = trimmed.split(/\D+/).map(Number);
  const fields: Partial<Record<PcsDatePart, number>> = {};

  dateOrder(locale).forEach((type, i) => {
    fields[type] = numbers[i];
  });

  if (fields.year === undefined || fields.month === undefined || fields.day === undefined) {
    return null;
  }

  const year = fields.year < 100 ? 2000 + fields.year : fields.year;
  const iso = toIso(year, fields.month - 1, fields.day);
  const parsed = parseIso(iso);

  return fields.month >= 1 && fields.month <= 12 && parsed !== null && parsed.d === fields.day ? iso : null;
}

/** Parses typed single (`date [HH:mm]`) or range (`date – date`) text into {from, to, time}; null when invalid. */
export function parseTyped(
  text: string | null | undefined,
  locale: string,
  { range = false, withTime = false }: PcsParseTypedOptions = {},
): PcsTypedValue | null {
  const value = (text ?? '').trim();

  if (range) {
    // Locale dates contain "/" and "-", so only a dash with spaces (or a lone en/em dash) separates the ends;
    // the ISO interval form `from/to` is the one place a slash does.
    let parts = value.split(/\s+[–—-]\s+|\s*[–—]\s*/);

    if (parts.length < 2) {
      parts = value.split('/');
    }

    const [a, b, ...rest] = parts;

    if (rest.length > 0 || a === undefined || b === undefined) {
      return null;
    }

    const from = parseTypedDate(a, locale);
    const to = parseTypedDate(b, locale);

    return from && to && from <= to ? { from, to, time: null } : null;
  }

  const match = /^(.*?)(?:[T\s]+(\d{1,2}:\d{2}(?:\s*[^\d\s].*)?))?$/.exec(value);

  if (!match) {
    return null;
  }

  const from = parseTypedDate(match[1] ?? '', locale);

  if (!from) {
    return null;
  }

  if (!withTime || !match[2]) {
    return { from, to: '', time: null };
  }

  const time = parseClock(match[2], locale);

  return time ? { from, to: '', time } : null;
}

const monthFormat = (locale: string, style: 'long' | 'short' | 'narrow'): Intl.DateTimeFormat =>
  getDateTimeFormat(locale, { month: style, timeZone: 'UTC', calendar: 'gregory' });

export const monthName = (locale: string, month: number, style: 'long' | 'short' | 'narrow' = 'long'): string =>
  monthFormat(locale, style).format(Date.UTC(2001, month, 1));

/** Weekday headers starting at `firstDay`, as {short, long}. */
export function weekdayNames(locale: string, firstDay: number): PcsWeekdayName[] {
  const short = getDateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' });
  const narrow = getDateTimeFormat(locale, { weekday: 'narrow', timeZone: 'UTC' });
  const long = getDateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' });
  const names = Array.from({ length: 7 }, (_, i) => {
    const day = Date.UTC(2001, 0, 7 + ((firstDay + i) % 7)); // 2001-01-07 was a Sunday

    return { short: short.format(day), narrow: narrow.format(day), long: long.format(day) };
  });
  // Long short-form names (for example Arabic) overflow the 7-column header. Use narrow names only when they
  // shorten every label and stay distinct; other locales keep short names and the CSS header clamps them.
  const useNarrow = names.every(name => name.short.length > 4) && new Set(names.map(name => name.narrow)).size === 7;

  return names.map(({ short: shortLabel, narrow: narrowLabel, long: longLabel }) => ({
    short: useNarrow ? narrowLabel : shortLabel,
    long: longLabel,
  }));
}

/** Long accessible date label, e.g. "Saturday, October 10, 2026". */
export const longDate = (iso: string, locale: string): string => {
  const utc = utcOf(iso);

  return Number.isNaN(utc)
    ? ''
    : getDateTimeFormat(locale, { dateStyle: 'full', timeZone: 'UTC', calendar: 'gregory' }).format(utc);
};

/** Accessible text of a selection: the long date, or both ends of a range. */
export const longSelection = ({ from, to }: PcsDateRange, locale: string): string =>
  to ? `${longDate(from, locale)} – ${longDate(to, locale)}` : longDate(from, locale);

// ---- clock (12/24 hour) ---------------------------------------------------------------------

/** True when the locale shows a 12-hour clock with a day period (AM/PM). */
export const usesHour12 = (locale: string): boolean => {
  const resolved = getDateTimeFormat(locale, {
    hour: 'numeric',
  }).resolvedOptions() as Intl.ResolvedDateTimeFormatOptions & {
    hourCycle?: string;
  };
  const hourCycle = resolved.hourCycle;

  return hourCycle === 'h11' || hourCycle === 'h12';
};

/** Localized day-period labels, e.g. {am: 'AM', pm: 'PM'}. */
export function dayPeriods(locale: string): { am: string; pm: string } {
  const format = getDateTimeFormat(locale, { hour: 'numeric', hour12: true, timeZone: 'UTC' });
  const label = (hour: number, fallback: string): string =>
    format.formatToParts(Date.UTC(2001, 0, 1, hour)).find(part => part.type === 'dayPeriod')?.value ?? fallback;

  return { am: label(9, 'AM'), pm: label(15, 'PM') };
}

/** 24-hour hour to the 1-12 face of a 12-hour clock. */
export const hourOnClockFace = (hour: number): number => hour % 12 || 12;

/** `HH:mm` shown as the locale's clock: unchanged for 24-hour, `2:30 PM` for 12-hour. */
export function formatClock(time: string, hour12: boolean, locale: string): string {
  if (!hour12) {
    return time;
  }

  const parsed = parseTime(time);

  if (!parsed) {
    return time;
  }

  const { h, mi } = parsed;
  const periods = dayPeriods(locale);

  return `${hourOnClockFace(h)}:${pad(mi)} ${h < 12 ? periods.am : periods.pm}`;
}

/** Parses `14:30`, `2:30 PM` or `2:30 pm` (localized or a/p/am/pm) into `HH:mm`; null when invalid. */
export function parseClock(text: string | null | undefined, locale: string): string | null {
  const match = /^(\d{1,2}):(\d{2})(?:\s*([^\d\s].*))?$/.exec((text ?? '').trim());

  if (!match) {
    return null;
  }

  let h = +match[1];
  const mi = +match[2];

  if (mi > 59) {
    return null;
  }

  const token = match[3]?.toLowerCase().replace(/[\s.]/g, '');

  if (token) {
    const normalize = (label: string): string => label.toLowerCase().replace(/[\s.]/g, '');
    const periods = dayPeriods(locale);
    const pm = [normalize(periods.pm), 'pm', 'p'].includes(token);
    const am = [normalize(periods.am), 'am', 'a'].includes(token);

    if ((!pm && !am) || h < 1 || h > 12) {
      return null;
    }

    h = (h % 12) + (pm ? 12 : 0);
  } else if (h > 23) {
    return null;
  }

  return formatTime(h, mi);
}

// ---- keyboard movement and day state (pure, so they are unit-tested without a DOM) -----------

/** Months that a key moves the cursor in the views that show months or years, four cells to a row. */
const MONTHS_PER_KEY: Readonly<Record<string, number>> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -4,
  ArrowDown: 4,
  PageUp: -12,
  PageDown: 12,
};
const DAYS_PER_KEY: Readonly<Record<string, number>> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

/**
 * Where the keyboard cursor goes for a key press in the calendar. Null when the key does nothing here, and `''` when it
 * leaves the supported years. `Home` and `End` in the days view depend on the days that can be chosen, see `weekOf()`.
 * `rtl` swaps left and right; `shift` makes the Page keys jump a year in the days view.
 */
export function nextCursor(
  view: PcsCalendarView,
  key: string,
  cursor: string,
  { rtl = false, shift = false }: PcsCursorOptions = {},
): string | null {
  const parsed = parseIso(cursor);

  if (!parsed) {
    return null;
  }

  const sign = rtl && (key === 'ArrowLeft' || key === 'ArrowRight') ? -1 : 1;

  if (view === 'days') {
    switch (key) {
      case 'PageUp':
        return addMonths(cursor, shift ? -12 : -1);
      case 'PageDown':
        return addMonths(cursor, shift ? 12 : 1);
      default:
        return key in DAYS_PER_KEY ? addDays(cursor, DAYS_PER_KEY[key] * sign) : null;
    }
  }

  if (view === 'months' && (key === 'Home' || key === 'End')) {
    return withMonth(cursor, parsed.y, key === 'Home' ? 0 : 11);
  }

  if (!(key in MONTHS_PER_KEY)) {
    return null;
  }

  // A page of the years view is a decade, so its keys move years and its Page keys ten of them.
  const months = MONTHS_PER_KEY[key] * sign;

  return addMonths(cursor, view === 'months' ? months : key.startsWith('Page') ? months * 10 : months * 12);
}

/**
 * Visual state of one day cell. `from`/`to` are the effective selection (the pending range with the hovered end
 * while choosing); an inverted pair is read as ordered.
 */
export function dayMarks(
  iso: string,
  { from = '', to = '', range = false, today = '' }: PcsDayMarkOptions,
): PcsDayMarks {
  let start = from;
  let end = to;

  if (start && end && end < start) {
    [start, end] = [end, start];
  }

  return {
    selected: iso === start || iso === end,
    inRange: range && isBetween(iso, start, end),
    rangeStart: range && iso === start && Boolean(end),
    rangeEnd: range && iso === end && Boolean(start),
    today: iso === today,
  };
}

// ---- date conversion helpers for focus events ------------------------------------------------

/** Converts an ISO day to a JS Date at UTC midnight (the `wa-focus-day` detail contract). */
export function isoToUtcDate(iso: string): Date {
  const parsed = parseIso(iso);

  return parsed ? new Date(Date.UTC(parsed.y, parsed.m, parsed.d)) : new Date(NaN);
}
