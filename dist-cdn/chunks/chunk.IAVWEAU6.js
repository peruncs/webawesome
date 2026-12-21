/*! Copyright 2026 Fonticons, Inc. - https://webawesome.com/license */
import {
  PopupController,
  control_styles_default,
  isComposingKey
} from "./chunk.ME7NRSTO.js";
import {
  segmented_field_styles_default
} from "./chunk.IJRIS73K.js";
import {
  pcs_date_input_styles_default
} from "./chunk.OPKW5F2L.js";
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
  usesHour12
} from "./chunk.IJDFEQRL.js";
import {
  PcsLocalized
} from "./chunk.YOVAZ6FZ.js";
import {
  announce
} from "./chunk.YQNBAO2Z.js";
import {
  WaClearEvent
} from "./chunk.JTOY5KP3.js";
import {
  form_control_styles_default
} from "./chunk.HJ65SLMP.js";
import {
  l
} from "./chunk.2ESW7NYM.js";
import {
  WebAwesomeFormAssociatedElement
} from "./chunk.BPGAQEMR.js";
import {
  HasSlotController
} from "./chunk.RWNXKUCF.js";
import {
  size_styles_default
} from "./chunk.JB5Y2AN3.js";
import {
  e as e2
} from "./chunk.KWDPKKFO.js";
import {
  e,
  n,
  r,
  t
} from "./chunk.ETMMT5QJ.js";
import {
  o
} from "./chunk.TLFIX76K.js";
import {
  E,
  x
} from "./chunk.BKE5EYM3.js";
import {
  __decorateClass
} from "./chunk.BDMHJI3Z.js";

// src/components/pcs-date-input/pcs-date-input.ts
var contain = (event) => event.stopPropagation();
var keepFocus = (event) => event.preventDefault();
var WaPcsDateInput = class extends PcsLocalized(WebAwesomeFormAssociatedElement) {
  constructor() {
    super(...arguments);
    this.hasSlotController = new HasSlotController(this, "hint", "label");
    this.popup = new PopupController(this, {
      available: () => !this.disabled && !this.readOnly,
      opened: () => this.wide.addEventListener("change", this.handleWidthChange),
      closed: () => this.wide.removeEventListener("change", this.handleWidthChange),
      escaped: () => this.discardDraft()
    });
    /** @internal */
    this.validators = [{ checkValidity: () => this.check() }];
    this.rawValue = "";
    this.selection = { from: "", to: "" };
    this.time = "00:00";
    this.draft = null;
    this.draftError = null;
    this.label = "";
    this.hint = "";
    this.placeholder = "";
    this.readOnly = false;
    this.required = false;
    this.withClear = false;
    this.open = false;
    this.mode = "date";
    this.range = false;
    this.presets = false;
    this.customPresets = [];
    this.min = "";
    this.max = "";
    this.locale = "";
    this.size = "m";
    this.appearance = "outlined";
    this.pill = false;
    this.minutesStep = 1;
    this.hourCycle = "locale";
    this.withLabel = false;
    this.withHint = false;
    this.handleWidthChange = () => this.requestUpdate();
    this.handleFocusOut = (event) => {
      if (!this.contains(event.relatedTarget)) {
        this.commitDraft();
      }
    };
    this.handleTyping = (event) => {
      event.stopPropagation();
      this.draft = this.input.value;
      this.setDraftError(null);
    };
    this.handleKeyDown = (event) => {
      if (isComposingKey(event)) {
        return;
      }
      if (event.key === "Enter" && this.draft !== null) {
        event.preventDefault();
        this.commitDraft();
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        this.commitDraft();
        void this.openCalendar();
      } else if (event.key === "Escape" && this.draft !== null && !this.open) {
        event.preventDefault();
        event.stopPropagation();
        this.discardDraft();
      }
    };
    this.handleInputClick = () => {
      this.open = true;
    };
    this.handleClearClick = () => {
      this.clear();
      this.focus();
    };
    this.handleExpandClick = () => {
      if (this.open) {
        this.close();
      } else {
        void this.openCalendar();
      }
    };
    this.handleCalendarChange = () => {
      const { from, to } = this.calendar;
      this.choose({ from, to });
    };
    this.handleTimeChange = () => {
      const [hour, minute] = [this.hourInput, this.minuteInput].map((input) => input?.value.trim() ?? "");
      if (!/^\d{1,2}$/.test(hour) || !/^\d{1,2}$/.test(minute)) {
        this.requestUpdate();
        return;
      }
      const isPm = this.time >= "12:00";
      const hours = this.hour12 ? Math.min(12, Math.max(1, Number(hour))) % 12 + (isPm ? 12 : 0) : Math.min(23, Number(hour));
      this.choose(this.selection, formatTime(hours, snapMinutes(Math.min(59, Number(minute)), this.minuteStep)));
      this.requestUpdate();
    };
  }
  get value() {
    const days = formatSelection(this.selection, this.range);
    return days && this.hasTime ? `${days}T${this.time}` : days;
  }
  set value(raw) {
    this.rawValue = raw ?? "";
    this.readValue();
  }
  /** The first day of the range, or the selected day in single mode. Empty when there is no value. */
  get from() {
    return this.selection.from;
  }
  /** The last day of the range. Empty when there is no value, and in single mode. */
  get to() {
    return this.selection.to;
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
    if (changedProperties.has("range") || changedProperties.has("mode")) {
      this.updateFormValue(this.value);
    }
    if (this.open && !o) {
      this.wide ?? (this.wide = window.matchMedia("(min-width: 60em)"));
    }
    super.willUpdate(changedProperties);
    this.customStates.set("blank", !this.value);
  }
  get willValidate() {
    return super.willValidate && !this.readOnly;
  }
  /** @internal An empty field submits nothing. */
  updateFormValue(value) {
    super.updateFormValue(value || null);
  }
  formResetCallback() {
    this.value = this.getAttribute("value");
    this.updateFormValue(this.value);
    super.formResetCallback();
  }
  /** Sets focus on the text input. */
  focus(options) {
    this.input?.focus(options);
  }
  /** Removes focus from the text input. */
  blur() {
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
  get hasTime() {
    return this.mode === "datetime" && !this.range;
  }
  get activeLocale() {
    return resolveLocale(this.locale, this.localize.lang());
  }
  get hour12() {
    return this.hourCycle === "12" || this.hourCycle !== "24" && usesHour12(this.activeLocale);
  }
  get limits() {
    const { isDateDisabled } = this;
    const [min, max] = [this.min, this.max].map((bound) => normalizeDateTimeBound(bound).slice(0, 10));
    return { min, max, isDateDisabled };
  }
  /** True when an end of the selection cannot be chosen. */
  isBlocked({ from, to }) {
    return [from, to].some((day) => day && isUnavailable(day, this.limits));
  }
  get text() {
    const { from, to } = this.selection;
    const locale = this.activeLocale;
    if (!this.value) {
      return "";
    }
    if (this.range) {
      return `${formatDate(from, locale)} \u2013 ${formatDate(to, locale)}`;
    }
    return this.hasTime ? `${formatDate(from, locale)} ${formatClock(this.time, this.hour12, locale)}` : formatDate(from, locale);
  }
  get pattern() {
    const term = (key) => this.localize.term(key);
    const day = datePattern(this.activeLocale, {
      year: term("patternYear"),
      month: term("patternMonth"),
      day: term("patternDay")
    });
    if (this.range) {
      return `${day} \u2013 ${day}`;
    }
    return this.hasTime ? `${day} ${term("patternHour")}:${term("patternMinute")}` : day;
  }
  get quickRanges() {
    if (!this.range) {
      return [];
    }
    if (this.customPresets?.length) {
      return this.customPresets.filter(({ from, to }) => parseInterval(`${from}/${to}`));
    }
    return this.presets ? rangePresets(todayIso()).map(({ id, from, to }) => ({ label: this.localize.term(`presets.${id}`), from, to })) : [];
  }
  /** The first failed constraint, as the validity flag and the label key of its message. */
  get problem() {
    const { from, to } = this.selection;
    if (this.draftError) {
      return ["badInput", this.draftError];
    }
    if (!this.value) {
      return this.required ? ["valueMissing", "missing"] : null;
    }
    const [min, max] = [this.min, this.max].map(
      (bound) => normalizeDateTimeBound(bound).slice(0, this.hasTime ? void 0 : 10)
    );
    const comparable = (day, bound) => `${day}T${this.time}`.slice(0, bound.length);
    if (min && comparable(from, min) < min) {
      return ["rangeUnderflow", "before"];
    }
    if (max && comparable(to || from, max) > max) {
      return ["rangeOverflow", "after"];
    }
    return this.isBlocked(this.selection) ? ["customError", "unavailable"] : null;
  }
  check() {
    const { problem } = this;
    return problem ? { isValid: false, message: this.localize.term(problem[1]), invalidKeys: [problem[0]] } : { isValid: true, message: "", invalidKeys: [] };
  }
  readValue() {
    const { from, to, time } = parseSelection(this.rawValue, this.range);
    this.selection = { from, to };
    this.time = time ?? "00:00";
    this.discardDraft();
  }
  discardDraft() {
    this.draft = null;
    this.setDraftError(null);
  }
  /** The form may be submitted in the same task, so the validity cannot wait for the next render. */
  setDraftError(error) {
    if (error !== this.draftError) {
      this.draftError = error;
      this.updateValidity();
    }
  }
  /** Applies a user's choice. The form value is current before the events, so listeners can read the form. */
  commit(selection, time = this.time, isClear = false) {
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
      this.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true }));
      this.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
    }
  }
  commitDraft() {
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
      this.commit({ from: "", to: "" });
      return;
    }
    const typed = parseTyped(text, this.activeLocale, { range: this.range, withTime: this.hasTime });
    if (!typed || this.isBlocked(typed)) {
      this.setDraftError(typed ? "unavailable" : "invalid");
      return;
    }
    this.commit({ from: typed.from, to: typed.to }, typed.time ?? this.time);
    announce(longSelection(typed, this.activeLocale));
  }
  close() {
    this.open = false;
    this.focus({ preventScroll: true });
  }
  clear() {
    this.commit({ from: "", to: "" }, this.time, true);
  }
  async openCalendar() {
    await this.show();
    if (this.popup.isOpen) {
      await this.calendar?.updateComplete;
      this.calendar?.focus();
    }
  }
  /**
   * Commits days or a time from the popup, which then closes unless a time may follow. Answers false, and keeps the popup
   * open, for days that became unavailable after the popup was rendered.
   */
  choose(selection, time = this.time) {
    if (this.isBlocked(selection)) {
      this.calendar.value = formatSelection(this.selection, this.range);
      this.updateValidity();
      this.requestUpdate();
      announce(this.localize.term("unavailable"));
      return false;
    }
    this.commit(selection, time);
    if (!this.hasTime) {
      this.close();
    }
    return true;
  }
  get minuteStep() {
    return Math.min(30, Math.max(1, Math.trunc(this.minutesStep) || 1));
  }
  stepTime(field, direction) {
    const { h, mi } = parseTime(this.time);
    this.choose(
      this.selection,
      field === "hour" ? formatTime((h + direction + 24) % 24, mi) : stepTimeByMinutes(this.time, direction, this.minuteStep)
    );
  }
  renderTimeField(field, value) {
    const name = field === "hour" ? "Hour" : "Minute";
    const step = (direction) => x`
      <button
        class="step"
        type="button"
        tabindex="-1"
        aria-label=${this.localize.term(`${direction > 0 ? "increase" : "decrease"}${name}`)}
        @mousedown=${keepFocus}
        @click=${() => this.stepTime(field, direction)}
      >
        <wa-icon library="system" name=${direction > 0 ? "plus" : "minus"}></wa-icon>
      </button>
    `;
    return x`
      ${step(-1)}
      <input
        class=${field}
        type="text"
        inputmode="numeric"
        maxlength="2"
        autocomplete="off"
        aria-label=${this.localize.term(field)}
        .value=${l(value)}
        @change=${this.handleTimeChange}
        @keydown=${(event) => {
      if (isComposingKey(event)) {
        return;
      }
      if (event.key === "ArrowUp" || event.key === "ArrowDown") {
        event.preventDefault();
        this.stepTime(field, event.key === "ArrowUp" ? 1 : -1);
      } else if (event.key === "Enter") {
        event.preventDefault();
        this.handleTimeChange();
      }
    }}
      />
      ${step(1)}
    `;
  }
  renderTime() {
    const { h, mi } = parseTime(this.time);
    const { hour12 } = this;
    const { am, pm } = dayPeriods(this.activeLocale);
    const period = (label, isPm) => x`
      <button
        class="toggle"
        type="button"
        aria-pressed=${isPm === h >= 12 ? "true" : "false"}
        @click=${() => this.choose(this.selection, formatTime(h % 12 + (isPm ? 12 : 0), mi))}
      >
        ${label}
      </button>
    `;
    return x`
      <div part="time" class="time" role="group" aria-label=${this.localize.term("time")}>
        <span class="time-label">
          <wa-icon library="system" name="clock" variant="regular"></wa-icon>
          ${this.localize.term("time")}
        </span>
        <div class="time-field">
          ${this.renderTimeField("hour", hour12 ? String(hourOnClockFace(h)) : this.time.slice(0, 2))}
          <span aria-hidden="true">:</span>
          ${this.renderTimeField("minute", this.time.slice(3))}
        </div>
        ${hour12 ? x`<div class="period" role="group" aria-label=${this.localize.term("period")}>
              ${period(am, false)} ${period(pm, true)}
            </div>` : E}
      </div>
    `;
  }
  renderPresets(presets) {
    return x`
      <div part="presets" class="presets" role="group" aria-label=${this.localize.term("quickRanges")}>
        ${presets.map(
      (preset) => x`
            <button
              class="toggle preset"
              type="button"
              aria-pressed=${preset.from === this.from && preset.to === this.to ? "true" : "false"}
              ?disabled=${this.isBlocked(preset)}
              @click=${() => {
        if (this.choose({ from: preset.from, to: preset.to })) {
          announce(`${preset.label}: ${longSelection(preset, this.activeLocale)}`);
        }
      }}
            >
              ${preset.label}
            </button>
          `
    )}
      </div>
    `;
  }
  renderFooter() {
    const today = { from: todayIso(), to: "" };
    return x`
      <div class="footer">
        ${this.range ? E : x`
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
                ${this.localize.term("today")}
              </wa-button>
            `}
        <span class="space"></span>
        ${this.required || !this.value ? E : x`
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
                ${this.localize.term("clearEntry")}
              </wa-button>
            `}
        ${this.hasTime ? x`
              <wa-button class="done" appearance="accent" variant="brand" size="s" @click=${this.close}>
                ${this.localize.term("done")}
              </wa-button>
            ` : E}
      </div>
    `;
  }
  /** The popup content exists only while the popup is open, so a page with many date fields stays light. */
  renderPanel(months) {
    const presets = this.quickRanges;
    return x`
      ${presets.length > 0 ? this.renderPresets(presets) : E}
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
        ${this.hasTime ? this.renderTime() : E}
      </div>
      ${this.renderFooter()}
    `;
  }
  render() {
    const hasLabel = Boolean(this.label) || this.hasSlotController.test("label", "withLabel");
    const hasHint = Boolean(this.hint) || this.hasSlotController.test("hint", "withHint");
    const isEditable = !this.disabled && !this.readOnly;
    const chooseDate = this.localize.term("chooseDate");
    const text = this.draft ?? this.text;
    const months = this.range && this.wide?.matches ? 2 : 1;
    return x`
      <div part="form-control" class="form-control">
        <label
          part="form-control-label"
          class=${e2({ label: true, "has-label": hasLabel })}
          for="input"
          aria-hidden=${hasLabel ? "false" : "true"}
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
                aria-expanded=${this.open ? "true" : "false"}
                aria-controls="popup"
                aria-describedby="hint"
                aria-label=${hasLabel ? E : chooseDate}
                aria-invalid=${this.hasInteracted && !this.validity?.valid ? "true" : E}
                aria-required=${this.required ? "true" : "false"}
                placeholder=${this.placeholder || this.pattern}
                ?disabled=${this.disabled}
                ?readonly=${this.readOnly}
                .value=${l(text)}
                @input=${this.handleTyping}
                @keydown=${this.handleKeyDown}
                @click=${this.handleInputClick}
              />

              ${this.withClear && isEditable && text ? x`
                    <button
                      part="clear-button"
                      type="button"
                      tabindex="-1"
                      aria-label=${this.localize.term("clearEntry")}
                      @mousedown=${keepFocus}
                      @click=${this.handleClearClick}
                    >
                      <slot name="clear-icon">
                        <wa-icon library="system" name="circle-xmark" variant="regular"></wa-icon>
                      </slot>
                    </button>
                  ` : E}

              <slot name="end" part="end" class="end"></slot>

              <button
                part="expand-button"
                type="button"
                aria-label=${chooseDate}
                aria-haspopup="dialog"
                aria-expanded=${this.open ? "true" : "false"}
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
              class=${e2({ panel: true, stacked: months === 1 })}
              role="dialog"
              aria-label=${chooseDate}
              @input=${contain}
              @change=${contain}
            >
              ${this.open ? this.renderPanel(months) : E}
            </div>
          </wa-popup>
        </div>

        <slot
          id="hint"
          part="hint"
          name="hint"
          class=${e2({ "has-slotted": hasHint })}
          aria-hidden=${hasHint ? "false" : "true"}
          >${this.hint}</slot
        >
      </div>
    `;
  }
};
WaPcsDateInput.css = [size_styles_default, form_control_styles_default, segmented_field_styles_default, control_styles_default, pcs_date_input_styles_default];
WaPcsDateInput.shadowRootOptions = { ...WebAwesomeFormAssociatedElement.shadowRootOptions, delegatesFocus: true };
__decorateClass([
  e("input.input")
], WaPcsDateInput.prototype, "input", 2);
__decorateClass([
  e("wa-pcs-date-picker")
], WaPcsDateInput.prototype, "calendar", 2);
__decorateClass([
  e(".hour")
], WaPcsDateInput.prototype, "hourInput", 2);
__decorateClass([
  e(".minute")
], WaPcsDateInput.prototype, "minuteInput", 2);
__decorateClass([
  r()
], WaPcsDateInput.prototype, "selection", 2);
__decorateClass([
  r()
], WaPcsDateInput.prototype, "time", 2);
__decorateClass([
  r()
], WaPcsDateInput.prototype, "draft", 2);
__decorateClass([
  r()
], WaPcsDateInput.prototype, "draftError", 2);
__decorateClass([
  n({ attribute: "value" })
], WaPcsDateInput.prototype, "value", 1);
__decorateClass([
  n()
], WaPcsDateInput.prototype, "label", 2);
__decorateClass([
  n()
], WaPcsDateInput.prototype, "hint", 2);
__decorateClass([
  n()
], WaPcsDateInput.prototype, "placeholder", 2);
__decorateClass([
  n({ attribute: "readonly", type: Boolean, reflect: true })
], WaPcsDateInput.prototype, "readOnly", 2);
__decorateClass([
  n({ type: Boolean, reflect: true })
], WaPcsDateInput.prototype, "required", 2);
__decorateClass([
  n({ attribute: "with-clear", type: Boolean })
], WaPcsDateInput.prototype, "withClear", 2);
__decorateClass([
  n({ type: Boolean, reflect: true })
], WaPcsDateInput.prototype, "open", 2);
__decorateClass([
  n({ reflect: true })
], WaPcsDateInput.prototype, "mode", 2);
__decorateClass([
  n({ type: Boolean, reflect: true })
], WaPcsDateInput.prototype, "range", 2);
__decorateClass([
  n({ type: Boolean })
], WaPcsDateInput.prototype, "presets", 2);
__decorateClass([
  n({ attribute: false })
], WaPcsDateInput.prototype, "customPresets", 2);
__decorateClass([
  n()
], WaPcsDateInput.prototype, "min", 2);
__decorateClass([
  n()
], WaPcsDateInput.prototype, "max", 2);
__decorateClass([
  n()
], WaPcsDateInput.prototype, "locale", 2);
__decorateClass([
  n({ attribute: false })
], WaPcsDateInput.prototype, "isDateDisabled", 2);
__decorateClass([
  n({ reflect: true })
], WaPcsDateInput.prototype, "size", 2);
__decorateClass([
  n({ reflect: true })
], WaPcsDateInput.prototype, "appearance", 2);
__decorateClass([
  n({ type: Boolean, reflect: true })
], WaPcsDateInput.prototype, "pill", 2);
__decorateClass([
  n({ attribute: "minutes-step", type: Number })
], WaPcsDateInput.prototype, "minutesStep", 2);
__decorateClass([
  n({ attribute: "hour-cycle" })
], WaPcsDateInput.prototype, "hourCycle", 2);
__decorateClass([
  n({ attribute: "with-label", type: Boolean })
], WaPcsDateInput.prototype, "withLabel", 2);
__decorateClass([
  n({ attribute: "with-hint", type: Boolean })
], WaPcsDateInput.prototype, "withHint", 2);
WaPcsDateInput = __decorateClass([
  t("wa-pcs-date-input")
], WaPcsDateInput);
WaPcsDateInput.disableWarning?.("change-in-update");

export {
  WaPcsDateInput
};
