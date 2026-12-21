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
export type PcsRangePresetId = 'today' | 'yesterday' | 'last7' | 'last30' | 'thisMonth' | 'lastMonth' | 'next7' | 'next30';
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
export declare const daysInMonth: (y: number, m: number) => number;
export declare const toIso: (y: number, m: number, d: number) => string;
/** Parses a strict `yyyy-MM-dd` (years 1000-9999, real calendar days only); null when invalid. */
export declare function parseIso(text: string | null | undefined): PcsParsedDate | null;
export declare const isIso: (text: string | null | undefined) => boolean;
/** Parses `HH:mm`; null when invalid. */
export declare function parseTime(text: string | null | undefined): PcsParsedTime | null;
/** Rounds minutes to the nearest step without ever reaching 60 (59 with step 30 gives 30). */
export declare const snapMinutes: (mi: number, step: number) => number;
/**
 * One ArrowUp/ArrowDown step of the minutes field: snaps onto the `step` grid and carries into the hour, wrapping at
 * midnight (23:55 up by 5 gives 00:00; 14:33 up by 5 gives 14:35, down gives 14:30).
 */
export declare function stepTimeByMinutes(time: string, direction: number, step: number): string;
export declare const formatTime: (h: number, mi: number) => string;
/** Parses `yyyy-MM-dd` optionally followed by `T` or a space and `HH:mm[:ss]`; null when invalid. */
export declare function parseDateTime(text: string | null | undefined): {
    date: string;
    time: string | null;
} | null;
/** Adds days. Returns `''` for an invalid day, and for a result outside the supported years. */
export declare const addDays: (iso: string, n: number) => string;
/**
 * Adds calendar months, clamping the day to the target month's length (Jan 31 + 1 -> Feb 28/29). Returns `''` like
 * `addDays()`.
 */
export declare function addMonths(iso: string, n: number): string;
/** Weekday of an ISO date, 0 = Sunday. */
export declare const weekday: (iso: string) => number;
/** Same date with another year/month, day clamped; month is zero-based. */
export declare function withMonth(iso: string, year: number, month: number): string;
export declare const clamp: (iso: string, min?: string, max?: string) => string;
/**
 * The six-week grid for a month, so the picker keeps a constant height.
 *
 * @returns 42 cells, `firstDay` (0 = Sunday) first. Cells outside the supported years have no `iso`.
 */
export declare function monthGrid(iso: string, firstDay: number): PcsMonthCell[];
/** The seven days of the week around a day, `firstDay` (0 = Sunday) first. Days outside the supported years are `''`. */
export declare function weekOf(iso: string, firstDay: number): string[];
/** First year of the ten-year block shown by the years view (e.g. 2026 -> 2020). */
export declare const decadeStart: (year: number) => number;
/** Range selection: the first click starts, the second completes (swapped when earlier). */
export declare function nextRange({ from, to }: PcsDateRange, iso: string): PcsDateRange;
export declare const isBetween: (iso: string, from: string, to: string) => boolean;
/** Splits an interval `from/to`, ignoring times; null unless both ends are valid and ordered. */
export declare function parseInterval(text: string | null | undefined): [string, string] | null;
/** Reads the `value` of a date element: an interval in range mode, otherwise one day with an optional time. */
export declare function parseSelection(text: string | null | undefined, range: boolean): PcsTypedValue;
/** The `value` of a date element without its time: `from/to` in range mode, otherwise the day. */
export declare const formatSelection: ({ from, to }: PcsDateRange, range: boolean) => string;
/** Which days an element offers. Empty bounds are open. */
export interface PcsDayLimits {
    min: string;
    max: string;
    isDateDisabled?: (isoDay: string) => boolean;
}
/** True for a day that cannot be chosen, and for `''`, which is no day. */
export declare const isUnavailable: (iso: string, { min, max, isDateDisabled }: PcsDayLimits) => boolean;
/** The current day in the user's own time zone. */
export declare const todayIso: () => string;
/** Ready-made inclusive ranges relative to `today`, for quick-pick buttons. */
export declare function rangePresets(today: string): PcsRangePreset[];
/** The first wanted locale that is well formed, or English. */
export declare function resolveLocale(...wanted: string[]): string;
/** Normalizes a date bound (`min`/`max`) to a valid ISO day, or `''` for missing or malformed values. */
export declare function normalizeDateBound(value: unknown): string;
/**
 * Normalizes a date or date-time bound to `yyyy-MM-dd` or `yyyy-MM-ddTHH:mm`, or `''` for missing or malformed
 * values. Bounds with a time keep their time for date-time validation.
 */
export declare function normalizeDateTimeBound(value: unknown): string;
/** Returns a cached `Intl.DateTimeFormat` for the locale and options. */
export declare function getDateTimeFormat(locale: string | Intl.Locale, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat;
/** First day of the week for a locale, 0 = Sunday (Monday when the runtime cannot tell). */
export declare function firstDayOf(locale: string): number;
/** Locale-ordered numeric date, e.g. `10/10/2026` or `10.10.2026 г.`; the parser below reads it back. */
export declare const formatDate: (iso: string, locale: string) => string;
/** Placeholder-style pattern of the locale's numeric format, e.g. `dd.mm.yyyy г.`; `tokens` renames the letters. */
export declare const datePattern: (locale: string, tokens?: PcsDatePatternTokens) => string;
/** Field order of the locale's numeric date format, e.g. ['day', 'month', 'year']. */
export declare const dateOrder: (locale: string) => PcsDatePart[];
/** Parses ISO or locale-ordered numeric text (`3/2/2001`, `03.02.01`); null when not a real date. */
export declare function parseTypedDate(text: string | null | undefined, locale: string): string | null;
/** Parses typed single (`date [HH:mm]`) or range (`date – date`) text into {from, to, time}; null when invalid. */
export declare function parseTyped(text: string | null | undefined, locale: string, { range, withTime }?: PcsParseTypedOptions): PcsTypedValue | null;
export declare const monthName: (locale: string, month: number, style?: "long" | "short" | "narrow") => string;
/** Weekday headers starting at `firstDay`, as {short, long}. */
export declare function weekdayNames(locale: string, firstDay: number): PcsWeekdayName[];
/** Long accessible date label, e.g. "Saturday, October 10, 2026". */
export declare const longDate: (iso: string, locale: string) => string;
/** Accessible text of a selection: the long date, or both ends of a range. */
export declare const longSelection: ({ from, to }: PcsDateRange, locale: string) => string;
/** True when the locale shows a 12-hour clock with a day period (AM/PM). */
export declare const usesHour12: (locale: string) => boolean;
/** Localized day-period labels, e.g. {am: 'AM', pm: 'PM'}. */
export declare function dayPeriods(locale: string): {
    am: string;
    pm: string;
};
/** 24-hour hour to the 1-12 face of a 12-hour clock. */
export declare const hourOnClockFace: (hour: number) => number;
/** `HH:mm` shown as the locale's clock: unchanged for 24-hour, `2:30 PM` for 12-hour. */
export declare function formatClock(time: string, hour12: boolean, locale: string): string;
/** Parses `14:30`, `2:30 PM` or `2:30 pm` (localized or a/p/am/pm) into `HH:mm`; null when invalid. */
export declare function parseClock(text: string | null | undefined, locale: string): string | null;
/**
 * Where the keyboard cursor goes for a key press in the calendar. Null when the key does nothing here, and `''` when it
 * leaves the supported years. `Home` and `End` in the days view depend on the days that can be chosen, see `weekOf()`.
 * `rtl` swaps left and right; `shift` makes the Page keys jump a year in the days view.
 */
export declare function nextCursor(view: PcsCalendarView, key: string, cursor: string, { rtl, shift }?: PcsCursorOptions): string | null;
/**
 * Visual state of one day cell. `from`/`to` are the effective selection (the pending range with the hovered end
 * while choosing); an inverted pair is read as ordered.
 */
export declare function dayMarks(iso: string, { from, to, range, today }: PcsDayMarkOptions): PcsDayMarks;
/** Converts an ISO day to a JS Date at UTC midnight (the `wa-focus-day` detail contract). */
export declare function isoToUtcDate(iso: string): Date;
