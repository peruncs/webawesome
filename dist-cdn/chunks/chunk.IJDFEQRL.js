/*! Copyright 2026 Fonticons, Inc. - https://webawesome.com/license */
import {
  WaFocusDayEvent
} from "./chunk.KACYECWY.js";
import {
  PcsLocalized
} from "./chunk.YOVAZ6FZ.js";
import {
  pcs_date_picker_styles_default
} from "./chunk.XTYSDCPB.js";
import {
  announce
} from "./chunk.YQNBAO2Z.js";
import {
  e
} from "./chunk.KWDPKKFO.js";
import {
  WebAwesomeElement,
  n,
  r,
  t
} from "./chunk.ETMMT5QJ.js";
import {
  E,
  x
} from "./chunk.BKE5EYM3.js";
import {
  __decorateClass
} from "./chunk.BDMHJI3Z.js";

// src/internal/pcs/date-grid.ts
var pad = (n2, width = 2) => String(n2).padStart(width, "0");
var isLeap = (y) => y % 4 === 0 && y % 100 !== 0 || y % 400 === 0;
var daysInMonth = (y, m) => m === 1 ? isLeap(y) ? 29 : 28 : [3, 5, 8, 10].includes(m) ? 30 : 31;
var toIso = (y, m, d) => `${pad(y, 4)}-${pad(m + 1)}-${pad(d)}`;
function parseIso(text) {
  const match = /^([1-9]\d{3})-(\d{2})-(\d{2})$/.exec(text ?? "");
  if (!match) {
    return null;
  }
  const y = +match[1];
  const m = +match[2] - 1;
  const d = +match[3];
  return m >= 0 && m < 12 && d >= 1 && d <= daysInMonth(y, m) ? { y, m, d } : null;
}
var isIso = (text) => parseIso(text) !== null;
function parseTime(text) {
  const match = /^(\d{2}):(\d{2})$/.exec(text ?? "");
  return match && +match[1] < 24 && +match[2] < 60 ? { h: +match[1], mi: +match[2] } : null;
}
var snapMinutes = (mi, step) => {
  const safeStep = Math.max(1, Math.trunc(step) || 1);
  return Math.min(Math.floor(59 / safeStep) * safeStep, Math.round(mi / safeStep) * safeStep);
};
function stepTimeByMinutes(time, direction, step) {
  const parsed = parseTime(time);
  if (!parsed) {
    return time;
  }
  const safeStep = Math.max(1, Math.trunc(step) || 1);
  const { h, mi } = parsed;
  const total = h * 60 + mi;
  const remainder = total % safeStep;
  const next = direction > 0 ? total + (safeStep - remainder) : total - (remainder || safeStep);
  const wrapped = (next % 1440 + 1440) % 1440;
  return formatTime(Math.floor(wrapped / 60), wrapped % 60);
}
var formatTime = (h, mi) => `${pad(h)}:${pad(mi)}`;
function parseDateTime(text) {
  const match = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2})(?::(\d{2})(?:\.\d+)?)?)?$/.exec((text ?? "").trim());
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
var utcOf = (iso) => {
  const parsed = parseIso(iso);
  return parsed ? Date.UTC(parsed.y, parsed.m, parsed.d) : NaN;
};
var supported = (iso) => isIso(iso) ? iso : "";
var isoOfUtc = (ms) => {
  const dt = new Date(ms);
  return supported(toIso(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate()));
};
var addDays = (iso, n2) => {
  const utc = utcOf(iso);
  return Number.isNaN(utc) ? "" : isoOfUtc(utc + n2 * 864e5);
};
function addMonths(iso, n2) {
  const parsed = parseIso(iso);
  if (!parsed) {
    return "";
  }
  const { y, m, d } = parsed;
  const index = y * 12 + m + n2;
  const year = Math.floor(index / 12);
  const month = index - year * 12;
  return supported(toIso(year, month, Math.min(d, daysInMonth(year, month))));
}
var weekday = (iso) => {
  const utc = utcOf(iso);
  return Number.isNaN(utc) ? 0 : new Date(utc).getUTCDay();
};
function withMonth(iso, year, month) {
  const parsed = parseIso(iso);
  if (!parsed) {
    return "";
  }
  return toIso(year, month, Math.min(parsed.d, daysInMonth(year, month)));
}
var clamp = (iso, min = "", max = "") => min && iso < min ? min : max && iso > max ? max : iso;
function monthGrid(iso, firstDay) {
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
      inMonth: cellParsed ? cellParsed.y === y && cellParsed.m === m : false
    };
  });
}
function weekOf(iso, firstDay) {
  const column = (weekday(iso) - firstDay + 7) % 7;
  return Array.from({ length: 7 }, (_, i) => addDays(iso, i - column));
}
var decadeStart = (year) => Math.floor(year / 10) * 10;
function nextRange({ from, to }, iso) {
  if (!from || to) {
    return { from: iso, to: "" };
  }
  return iso < from ? { from: iso, to: from } : { from, to: iso };
}
var isBetween = (iso, from, to) => Boolean(from && to) && iso > from && iso < to;
function parseInterval(text) {
  const [from, to, ...rest] = (text ?? "").split("/").map((end) => parseDateTime(end)?.date);
  return rest.length === 0 && from && to && from <= to ? [from, to] : null;
}
function parseSelection(text, range) {
  if (range) {
    const [from, to] = parseInterval(text) ?? ["", ""];
    return { from, to, time: null };
  }
  const parsed = parseDateTime(text);
  return { from: parsed?.date ?? "", to: "", time: parsed?.time ?? null };
}
var formatSelection = ({ from, to }, range) => range ? from && to ? `${from}/${to}` : "" : from;
var isUnavailable = (iso, { min, max, isDateDisabled }) => Boolean(!iso || min && iso < min || max && iso > max || isDateDisabled?.(iso));
var todayIso = () => {
  const now = /* @__PURE__ */ new Date();
  return toIso(now.getFullYear(), now.getMonth(), now.getDate());
};
function rangePresets(today) {
  const parsed = parseIso(today);
  if (!parsed) {
    return [];
  }
  const { y, m } = parsed;
  const monthStart = toIso(y, m, 1);
  const monthEnd = (start) => addDays(addMonths(start, 1), -1);
  const previousStart = addMonths(monthStart, -1);
  return [
    { id: "today", from: today, to: today },
    { id: "yesterday", from: addDays(today, -1), to: addDays(today, -1) },
    { id: "last7", from: addDays(today, -6), to: today },
    { id: "last30", from: addDays(today, -29), to: today },
    { id: "thisMonth", from: monthStart, to: monthEnd(monthStart) },
    { id: "lastMonth", from: previousStart, to: monthEnd(previousStart) },
    { id: "next7", from: today, to: addDays(today, 6) },
    { id: "next30", from: today, to: addDays(today, 29) }
  ];
}
function resolveLocale(...wanted) {
  for (const locale of wanted.filter(Boolean)) {
    try {
      return new Intl.Locale(locale).toString();
    } catch {
    }
  }
  return "en";
}
var latin = (locale) => new Intl.Locale(locale, { numberingSystem: "latn" });
function normalizeDateBound(value) {
  return normalizeDateTimeBound(value).slice(0, 10);
}
function normalizeDateTimeBound(value) {
  if (typeof value !== "string") {
    return "";
  }
  const parsed = parseDateTime(value.trim());
  if (!parsed) {
    return "";
  }
  return parsed.time ? `${parsed.date}T${parsed.time}` : parsed.date;
}
var formatterCache = /* @__PURE__ */ new Map();
function getDateTimeFormat(locale, options) {
  const key = `${String(locale)}|${JSON.stringify(options)}`;
  let formatter = formatterCache.get(key);
  if (!formatter) {
    if (formatterCache.size >= 250) {
      formatterCache.clear();
    }
    formatter = new Intl.DateTimeFormat(locale, options);
    formatterCache.set(key, formatter);
  }
  return formatter;
}
function firstDayOf(locale) {
  try {
    const loc = new Intl.Locale(locale);
    const info = typeof loc.getWeekInfo === "function" ? loc.getWeekInfo() : loc.weekInfo;
    return (info?.firstDay ?? 1) % 7;
  } catch {
    return 1;
  }
}
var numericDate = (locale) => getDateTimeFormat(latin(locale), {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  timeZone: "UTC",
  calendar: "gregory"
});
var formatDate = (iso, locale) => {
  const utc = utcOf(iso);
  return Number.isNaN(utc) ? "" : numericDate(locale).format(utc);
};
var datePattern = (locale, tokens = {}) => {
  const names = { year: tokens.year ?? "yyyy", month: tokens.month ?? "mm", day: tokens.day ?? "dd" };
  return numericDate(locale).formatToParts(Date.UTC(2001, 1, 3)).map(({ type, value }) => type === "year" || type === "month" || type === "day" ? names[type] : value).join("").trim();
};
var dateOrder = (locale) => numericDate(locale).formatToParts(Date.UTC(2001, 1, 3)).map((part) => part.type).filter((type) => type === "year" || type === "month" || type === "day");
function parseTypedDate(text, locale) {
  const trimmed = (text ?? "").replace(/[\u200e\u200f\u061c]/g, "").trim().replace(/\D+$/, "");
  if (isIso(trimmed)) {
    return trimmed;
  }
  if (!/^\d{1,4}[./\-\s]+\d{1,4}[./\-\s]+\d{1,4}$/.test(trimmed)) {
    return null;
  }
  const numbers = trimmed.split(/\D+/).map(Number);
  const fields = {};
  dateOrder(locale).forEach((type, i) => {
    fields[type] = numbers[i];
  });
  if (fields.year === void 0 || fields.month === void 0 || fields.day === void 0) {
    return null;
  }
  const year = fields.year < 100 ? 2e3 + fields.year : fields.year;
  const iso = toIso(year, fields.month - 1, fields.day);
  const parsed = parseIso(iso);
  return fields.month >= 1 && fields.month <= 12 && parsed !== null && parsed.d === fields.day ? iso : null;
}
function parseTyped(text, locale, { range = false, withTime = false } = {}) {
  const value = (text ?? "").trim();
  if (range) {
    let parts = value.split(/\s+[–—-]\s+|\s*[–—]\s*/);
    if (parts.length < 2) {
      parts = value.split("/");
    }
    const [a, b, ...rest] = parts;
    if (rest.length > 0 || a === void 0 || b === void 0) {
      return null;
    }
    const from2 = parseTypedDate(a, locale);
    const to = parseTypedDate(b, locale);
    return from2 && to && from2 <= to ? { from: from2, to, time: null } : null;
  }
  const match = /^(.*?)(?:[T\s]+(\d{1,2}:\d{2}(?:\s*[^\d\s].*)?))?$/.exec(value);
  if (!match) {
    return null;
  }
  const from = parseTypedDate(match[1] ?? "", locale);
  if (!from) {
    return null;
  }
  if (!withTime || !match[2]) {
    return { from, to: "", time: null };
  }
  const time = parseClock(match[2], locale);
  return time ? { from, to: "", time } : null;
}
var monthFormat = (locale, style) => getDateTimeFormat(locale, { month: style, timeZone: "UTC", calendar: "gregory" });
var monthName = (locale, month, style = "long") => monthFormat(locale, style).format(Date.UTC(2001, month, 1));
function weekdayNames(locale, firstDay) {
  const short = getDateTimeFormat(locale, { weekday: "short", timeZone: "UTC" });
  const narrow = getDateTimeFormat(locale, { weekday: "narrow", timeZone: "UTC" });
  const long = getDateTimeFormat(locale, { weekday: "long", timeZone: "UTC" });
  const names = Array.from({ length: 7 }, (_, i) => {
    const day = Date.UTC(2001, 0, 7 + (firstDay + i) % 7);
    return { short: short.format(day), narrow: narrow.format(day), long: long.format(day) };
  });
  const useNarrow = names.every((name) => name.short.length > 4) && new Set(names.map((name) => name.narrow)).size === 7;
  return names.map(({ short: shortLabel, narrow: narrowLabel, long: longLabel }) => ({
    short: useNarrow ? narrowLabel : shortLabel,
    long: longLabel
  }));
}
var longDate = (iso, locale) => {
  const utc = utcOf(iso);
  return Number.isNaN(utc) ? "" : getDateTimeFormat(locale, { dateStyle: "full", timeZone: "UTC", calendar: "gregory" }).format(utc);
};
var longSelection = ({ from, to }, locale) => to ? `${longDate(from, locale)} \u2013 ${longDate(to, locale)}` : longDate(from, locale);
var usesHour12 = (locale) => {
  const resolved = getDateTimeFormat(locale, {
    hour: "numeric"
  }).resolvedOptions();
  const hourCycle = resolved.hourCycle;
  return hourCycle === "h11" || hourCycle === "h12";
};
function dayPeriods(locale) {
  const format = getDateTimeFormat(locale, { hour: "numeric", hour12: true, timeZone: "UTC" });
  const label = (hour, fallback) => format.formatToParts(Date.UTC(2001, 0, 1, hour)).find((part) => part.type === "dayPeriod")?.value ?? fallback;
  return { am: label(9, "AM"), pm: label(15, "PM") };
}
var hourOnClockFace = (hour) => hour % 12 || 12;
function formatClock(time, hour12, locale) {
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
function parseClock(text, locale) {
  const match = /^(\d{1,2}):(\d{2})(?:\s*([^\d\s].*))?$/.exec((text ?? "").trim());
  if (!match) {
    return null;
  }
  let h = +match[1];
  const mi = +match[2];
  if (mi > 59) {
    return null;
  }
  const token = match[3]?.toLowerCase().replace(/[\s.]/g, "");
  if (token) {
    const normalize = (label) => label.toLowerCase().replace(/[\s.]/g, "");
    const periods = dayPeriods(locale);
    const pm = [normalize(periods.pm), "pm", "p"].includes(token);
    const am = [normalize(periods.am), "am", "a"].includes(token);
    if (!pm && !am || h < 1 || h > 12) {
      return null;
    }
    h = h % 12 + (pm ? 12 : 0);
  } else if (h > 23) {
    return null;
  }
  return formatTime(h, mi);
}
var MONTHS_PER_KEY = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -4,
  ArrowDown: 4,
  PageUp: -12,
  PageDown: 12
};
var DAYS_PER_KEY = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
function nextCursor(view, key, cursor, { rtl = false, shift = false } = {}) {
  const parsed = parseIso(cursor);
  if (!parsed) {
    return null;
  }
  const sign = rtl && (key === "ArrowLeft" || key === "ArrowRight") ? -1 : 1;
  if (view === "days") {
    switch (key) {
      case "PageUp":
        return addMonths(cursor, shift ? -12 : -1);
      case "PageDown":
        return addMonths(cursor, shift ? 12 : 1);
      default:
        return key in DAYS_PER_KEY ? addDays(cursor, DAYS_PER_KEY[key] * sign) : null;
    }
  }
  if (view === "months" && (key === "Home" || key === "End")) {
    return withMonth(cursor, parsed.y, key === "Home" ? 0 : 11);
  }
  if (!(key in MONTHS_PER_KEY)) {
    return null;
  }
  const months = MONTHS_PER_KEY[key] * sign;
  return addMonths(cursor, view === "months" ? months : key.startsWith("Page") ? months * 10 : months * 12);
}
function dayMarks(iso, { from = "", to = "", range = false, today = "" }) {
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
    today: iso === today
  };
}
function isoToUtcDate(iso) {
  const parsed = parseIso(iso);
  return parsed ? new Date(Date.UTC(parsed.y, parsed.m, parsed.d)) : /* @__PURE__ */ new Date(NaN);
}

// src/components/pcs-date-picker/pcs-date-picker.ts
var firstOfMonth = (iso) => `${iso.slice(0, 8)}01`;
var yearOf = (iso) => Number(iso.slice(0, 4));
var PAGES = {
  days: { months: 1, previous: "previousMonth", next: "nextMonth" },
  months: { months: 12, previous: "previousYear", next: "nextYear" },
  years: { months: 120, previous: "previousDecade", next: "nextDecade" }
};
var WaPcsDatePicker = class extends PcsLocalized(WebAwesomeElement) {
  constructor() {
    super(...arguments);
    this.rawValue = "";
    this.fromDay = "";
    this.toDay = "";
    this.view = "days";
    this.cursor = "";
    this.shownMonth = "";
    this.pending = "";
    this.hovered = "";
    this.range = false;
    this.min = "";
    this.max = "";
    this.disabled = false;
    this.locale = "";
    this.months = 1;
    this.handleKeyDown = (event) => {
      const cell = event.target.closest(".cell");
      if (this.disabled || !cell) {
        return;
      }
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        this.activate(cell);
        return;
      }
      const next = this.nextAllowed(event, cell.dataset.iso ?? "");
      if (next === null) {
        return;
      }
      event.preventDefault();
      if (next) {
        if (this.view === "days") {
          this.showDay(next);
        } else {
          this.cursor = next;
        }
        this.focusCursor();
      }
    };
    this.handleClick = (event) => {
      const cell = event.target.closest(".cell");
      if (cell) {
        this.activate(cell);
      }
    };
    /** Drops an unfinished range when focus leaves the calendar. */
    this.handleFocusOut = (event) => {
      if (!this.contains(event.relatedTarget)) {
        this.pending = "";
        this.hovered = "";
      }
    };
    this.handleDayFocus = (event) => {
      const { iso = "" } = event.target.dataset;
      if (!this.disabled) {
        this.cursor = this.clampDay(iso);
        this.dispatchEvent(new WaFocusDayEvent({ date: isoToUtcDate(iso) }));
      }
    };
    this.handleDayHover = (event) => {
      if (this.pending) {
        this.hovered = event.target.dataset.iso ?? "";
      }
    };
  }
  get value() {
    return formatSelection({ from: this.fromDay, to: this.toDay }, this.range);
  }
  set value(raw) {
    const next = raw ?? "";
    if (next !== this.rawValue) {
      this.rawValue = next;
      this.readValue();
    }
  }
  /** The first day of the range, or the selected day in single mode. Empty when there is no value. */
  get from() {
    return this.fromDay;
  }
  /** The last day of the range. Empty when there is no value, and in single mode. */
  get to() {
    return this.toDay;
  }
  connectedCallback() {
    super.connectedCallback();
    this.addEventListener("focusout", this.handleFocusOut);
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    this.removeEventListener("focusout", this.handleFocusOut);
  }
  willUpdate(changedProperties) {
    if (changedProperties.has("range")) {
      this.readValue();
    }
    this.checkPending();
    const cursor = this.clampDay(this.cursor || this.fromDay || todayIso());
    if (cursor !== this.cursor) {
      this.cursor = cursor;
      this.shownMonth = firstOfMonth(cursor);
    } else if (changedProperties.has("months") && this.view === "days") {
      this.showDay(cursor);
    }
    if (!addMonths(this.shownMonth, this.shownMonths - 1)) {
      this.shownMonth = addMonths(this.shownMonth, -1);
    }
    super.willUpdate(changedProperties);
  }
  /** Sets focus on the current day, month or year. */
  focus(options) {
    this.shadowRoot?.querySelector('.cell[tabindex="0"]')?.focus(options);
  }
  /** Shows an ISO day and sets focus on it. The value does not change. */
  focusDay(isoDay) {
    if (parseIso(isoDay)) {
      this.showDay(this.clampDay(isoDay));
      this.focusCursor();
    }
  }
  readValue() {
    const { from, to } = parseSelection(this.rawValue, this.range);
    this.fromDay = from;
    this.toDay = to;
    this.pending = "";
    this.hovered = "";
    this.cursor = "";
    this.view = "days";
  }
  get limits() {
    const { isDateDisabled } = this;
    return { min: normalizeDateBound(this.min), max: normalizeDateBound(this.max), isDateDisabled };
  }
  /** Drops a started range when its first day cannot be chosen any more. */
  checkPending() {
    if (this.pending && isUnavailable(this.pending, this.limits)) {
      this.pending = "";
      this.hovered = "";
    }
  }
  clampDay(iso) {
    return clamp(iso, this.limits.min, this.limits.max);
  }
  get shownMonths() {
    return Math.min(2, Math.max(1, Math.trunc(this.months) || 1));
  }
  /** Moves the cursor to a day in the days view and scrolls the shown months only when they do not include it. */
  showDay(iso) {
    const month = firstOfMonth(iso);
    const last = this.shownMonths - 1;
    this.cursor = iso;
    this.view = "days";
    if (month < this.shownMonth) {
      this.shownMonth = month;
    } else if (month > addMonths(this.shownMonth, last)) {
      this.shownMonth = addMonths(month, -last);
    }
  }
  focusCursor() {
    void this.updateComplete.then(() => this.focus());
  }
  /** True when the whole day, month or year around an ISO day cannot be chosen in the view. */
  isOut(view, iso) {
    if (view === "days") {
      return isUnavailable(iso, this.limits);
    }
    const length = view === "months" ? 7 : 4;
    const { min, max } = this.limits;
    const cell = iso.slice(0, length);
    return Boolean(!cell || min && cell < min.slice(0, length) || max && cell > max.slice(0, length));
  }
  select(from, to, cursor) {
    const locale = resolveLocale(this.locale, this.localize.lang());
    this.fromDay = from;
    this.toDay = to;
    this.rawValue = this.value;
    this.pending = "";
    this.hovered = "";
    this.showDay(cursor);
    announce(longSelection({ from, to }, locale));
    this.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true }));
    this.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
    void this.updateComplete.then(() => {
      if (this.shadowRoot?.activeElement) {
        this.focus();
      }
    });
  }
  pick(iso) {
    if (!this.range) {
      this.select(iso, "", iso);
      return;
    }
    this.checkPending();
    const { from, to } = nextRange({ from: this.pending, to: "" }, iso);
    if (to) {
      this.select(from, to, iso);
      return;
    }
    this.pending = from;
    this.hovered = "";
    this.showDay(iso);
    this.focusCursor();
    announce(this.localize.term("rangeStart"));
  }
  activate(cell) {
    const { iso = "" } = cell.dataset;
    if (this.disabled || this.isOut(this.view, iso)) {
      return;
    }
    if (this.view === "days") {
      this.pick(iso);
      return;
    }
    if (this.view === "months") {
      this.showDay(this.clampDay(iso));
    } else {
      this.cursor = this.clampDay(iso);
      this.view = "months";
    }
    this.focusCursor();
  }
  /**
   * Where a key moves to from the focused cell, past cells that cannot be chosen. `''` when there is nothing to move to, and
   * null when the key does not move. The focused cell is not always the cursor: a click also focuses an unavailable day.
   */
  nextAllowed({ key, shiftKey }, from) {
    const isEnd = key === "Home" || key === "End";
    if (this.view === "days" && isEnd) {
      const firstDay = firstDayOf(resolveLocale(this.locale, this.localize.lang()));
      const allowed = weekOf(from, firstDay).filter((day2) => !this.isOut("days", day2));
      return allowed[key === "Home" ? 0 : allowed.length - 1] ?? "";
    }
    const options = { rtl: this.localize.dir() === "rtl", shift: shiftKey };
    let candidate = nextCursor(this.view, key, from, options);
    if (!candidate || isEnd) {
      return candidate && this.clampDay(candidate);
    }
    let day = from;
    for (let steps = 0; candidate && steps < 366; steps++) {
      const next = this.clampDay(candidate);
      if (next === day || next > day !== candidate > day) {
        return "";
      }
      if (!this.isOut(this.view, next)) {
        return next;
      }
      day = next;
      candidate = nextCursor(this.view, key, day, options);
    }
    return "";
  }
  turnPage(direction) {
    let months = PAGES[this.view].months * direction;
    if (this.view === "days") {
      const month = firstOfMonth(this.cursor);
      const first = this.shownMonth;
      const last = addMonths(first, this.shownMonths - 1);
      this.shownMonth = addMonths(first, months);
      if (month > last) {
        months -= 1;
      } else if (month < first) {
        months += 1;
      }
    }
    this.cursor = this.clampDay(addMonths(this.cursor, months));
  }
  handleTitleClick() {
    if (this.view === "years") {
      this.showDay(this.cursor);
    } else {
      this.view = this.view === "days" ? "months" : "years";
    }
    this.focusCursor();
  }
  /** The current day in another year, or `''` when the calendar does not have that year. */
  inYear(year) {
    return addMonths(this.cursor, (year - yearOf(this.cursor)) * 12);
  }
  renderNavigation(locale) {
    const { view, cursor, shownMonth } = this;
    const year = yearOf(cursor);
    const decade = decadeStart(year);
    const last = addMonths(shownMonth, this.shownMonths - 1);
    const page = PAGES[view];
    const [back, forward] = this.localize.dir() === "rtl" ? ["right", "left"] : ["left", "right"];
    let title = String(year);
    const isYearOut = (other) => this.isOut("years", this.inYear(other));
    let previousOut = isYearOut(year - 1);
    let nextOut = isYearOut(year + 1);
    if (view === "days") {
      const format = getDateTimeFormat(locale, {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
        calendar: "gregory"
      });
      title = format.formatRange(isoToUtcDate(shownMonth), isoToUtcDate(last));
      previousOut = this.isOut("months", addMonths(shownMonth, -1));
      nextOut = this.isOut("months", addMonths(last, 1));
    } else if (view === "years") {
      title = `${decade} \u2013 ${decade + 9}`;
      previousOut = isYearOut(decade - 1);
      nextOut = isYearOut(decade + 10);
    }
    return x`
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
          aria-label=${this.localize.term("viewTitle", title)}
          ?disabled=${this.disabled}
          @click=${this.handleTitleClick}
        >
          <span class="title-text">${title}</span>
          <wa-icon
            class=${e({ caret: true, open: view !== "days" })}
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
  renderMonth(locale, firstDay, monthIso) {
    const month = parseIso(monthIso);
    if (!month) {
      return E;
    }
    const cells = monthGrid(monthIso, firstDay);
    const marks = {
      from: this.pending || this.fromDay,
      to: this.pending ? this.hovered : this.toDay,
      range: this.range,
      today: todayIso()
    };
    return x`
      <div part="month" class="month" role="grid" aria-label=${`${monthName(locale, month.m)} ${month.y}`}>
        <div part="weekdays" class="weekdays" role="row">
          ${weekdayNames(locale, firstDay).map(
      ({ short, long }) => x`<span class="weekday" role="columnheader" aria-label=${long} title=${long}>${short}</span>`
    )}
        </div>
        ${[0, 7, 14, 21, 28, 35].map(
      (start) => x`<div class="week-row" role="row">
              ${cells.slice(start, start + 7).map((cell, column) => this.renderDay(cell, column, locale, marks))}
            </div>`
    )}
      </div>
    `;
  }
  renderDay({ iso, day, inMonth }, column, locale, marks) {
    if (!iso || !inMonth && this.shownMonths > 1) {
      return x`<span class="placeholder" role="gridcell" aria-hidden="true"></span>`;
    }
    const { selected, inRange, rangeStart, rangeEnd, today } = dayMarks(iso, marks);
    return x`
      <div
        part="day"
        class=${e({
      cell: true,
      day: true,
      selected,
      "in-range": inRange,
      "range-start": rangeStart,
      "range-end": rangeEnd,
      "is-today": today,
      outside: !inMonth
    })}
        role="gridcell"
        data-iso=${iso}
        data-col=${column}
        aria-label=${longDate(iso, locale)}
        aria-selected=${selected ? "true" : "false"}
        aria-disabled=${this.isOut("days", iso) ? "true" : "false"}
        aria-current=${today ? "date" : E}
        tabindex=${iso === this.cursor && !this.disabled ? 0 : -1}
        @focus=${this.handleDayFocus}
        @pointerenter=${this.handleDayHover}
      >
        ${day}
      </div>
    `;
  }
  /** A month or year button. `iso` is the day that the cursor moves to when it is chosen. */
  renderCell(view, iso, text, label, outside = false) {
    if (!iso) {
      return x`<span aria-hidden="true"></span>`;
    }
    const length = view === "months" ? 7 : 4;
    const isCell = (day) => day.slice(0, length) === iso.slice(0, length);
    return x`
      <button
        class=${e({ cell: true, [view === "months" ? "month" : "year"]: true, outside })}
        type="button"
        data-iso=${iso}
        aria-label=${label ?? E}
        aria-pressed=${isCell(this.fromDay) ? "true" : "false"}
        aria-disabled=${this.isOut(view, iso) ? "true" : "false"}
        tabindex=${isCell(this.cursor) && !this.disabled ? 0 : -1}
      >
        ${text}
      </button>
    `;
  }
  renderView(locale) {
    const year = yearOf(this.cursor);
    if (this.view === "days") {
      const firstDay = firstDayOf(locale);
      return x`<div class="days">
        ${Array.from(
        { length: this.shownMonths },
        (_, index) => this.renderMonth(locale, firstDay, addMonths(this.shownMonth, index))
      )}
      </div>`;
    }
    if (this.view === "months") {
      return x`<div class="months" role="group" aria-label=${year}>
        ${Array.from(
        { length: 12 },
        (_, month) => this.renderCell(
          "months",
          withMonth(this.cursor, year, month),
          monthName(locale, month, "short"),
          `${monthName(locale, month)} ${year}`
        )
      )}
      </div>`;
    }
    const decade = decadeStart(year);
    return x`<div class="years" role="group" aria-label=${`${decade} \u2013 ${decade + 9}`}>
      ${Array.from({ length: 12 }, (_, index) => {
      const cellYear = decade - 1 + index;
      return this.renderCell(
        "years",
        this.inYear(cellYear),
        String(cellYear),
        void 0,
        index === 0 || index === 11
      );
    })}
    </div>`;
  }
  render() {
    const locale = resolveLocale(this.locale, this.localize.lang());
    return x`
      <div
        part="calendar"
        class="calendar"
        dir=${this.localize.dir() === "rtl" ? "rtl" : "ltr"}
        role="group"
        aria-label=${this.localize.term("chooseDate")}
        aria-disabled=${this.disabled ? "true" : "false"}
        @keydown=${this.handleKeyDown}
        @click=${this.handleClick}
      >
        ${this.renderNavigation(locale)} ${this.renderView(locale)}
      </div>
    `;
  }
};
WaPcsDatePicker.css = pcs_date_picker_styles_default;
__decorateClass([
  r()
], WaPcsDatePicker.prototype, "fromDay", 2);
__decorateClass([
  r()
], WaPcsDatePicker.prototype, "toDay", 2);
__decorateClass([
  r()
], WaPcsDatePicker.prototype, "view", 2);
__decorateClass([
  r()
], WaPcsDatePicker.prototype, "cursor", 2);
__decorateClass([
  r()
], WaPcsDatePicker.prototype, "shownMonth", 2);
__decorateClass([
  r()
], WaPcsDatePicker.prototype, "pending", 2);
__decorateClass([
  r()
], WaPcsDatePicker.prototype, "hovered", 2);
__decorateClass([
  n({ attribute: "value" })
], WaPcsDatePicker.prototype, "value", 1);
__decorateClass([
  n({ type: Boolean, reflect: true })
], WaPcsDatePicker.prototype, "range", 2);
__decorateClass([
  n()
], WaPcsDatePicker.prototype, "min", 2);
__decorateClass([
  n()
], WaPcsDatePicker.prototype, "max", 2);
__decorateClass([
  n({ type: Boolean, reflect: true })
], WaPcsDatePicker.prototype, "disabled", 2);
__decorateClass([
  n()
], WaPcsDatePicker.prototype, "locale", 2);
__decorateClass([
  n({ attribute: false })
], WaPcsDatePicker.prototype, "isDateDisabled", 2);
__decorateClass([
  n({ attribute: false })
], WaPcsDatePicker.prototype, "months", 2);
WaPcsDatePicker = __decorateClass([
  t("wa-pcs-date-picker")
], WaPcsDatePicker);
WaPcsDatePicker.disableWarning?.("change-in-update");

export {
  parseTime,
  snapMinutes,
  stepTimeByMinutes,
  formatTime,
  parseInterval,
  parseSelection,
  formatSelection,
  isUnavailable,
  todayIso,
  rangePresets,
  resolveLocale,
  normalizeDateTimeBound,
  formatDate,
  datePattern,
  parseTyped,
  longSelection,
  usesHour12,
  dayPeriods,
  hourOnClockFace,
  formatClock,
  WaPcsDatePicker
};
