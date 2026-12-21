/*! Copyright 2026 Fonticons, Inc. - https://webawesome.com/license */
import {
  WaCreateEvent
} from "./chunk.MBU7SJFC.js";
import {
  pcsRequiredValidator
} from "./chunk.KLVFDM6D.js";
import {
  pcs_combobox_styles_default
} from "./chunk.SK4IHZLJ.js";
import {
  PopupController,
  control_styles_default,
  isComposingKey
} from "./chunk.ME7NRSTO.js";
import {
  segmented_field_styles_default
} from "./chunk.IJRIS73K.js";
import {
  PcsLocalized
} from "./chunk.YOVAZ6FZ.js";
import {
  scrollIntoView
} from "./chunk.GJHWGHPP.js";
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

// src/internal/pcs/option-filter.ts
function filterOptions(options, request) {
  const { query, label, hidden, disabled, matches, allowCreate = false } = request;
  const normalized = (option) => label(option).toLocaleLowerCase();
  const visible = options.filter(
    (option) => !hidden(option) && (query === "" || (matches ? Boolean(matches(option, query)) : normalized(option).includes(query)))
  );
  const exactMatch = query !== "" && visible.some((option) => normalized(option).trim() === query);
  return {
    visible,
    navigable: visible.filter((option) => !disabled(option)),
    exactMatch,
    canCreate: allowCreate && query !== "" && !exactMatch
  };
}

// src/components/pcs-combobox/pcs-combobox.ts
var isSame = (a, b) => a.length === b.length && a.every((value, index) => value === b[index]);
var keepFocus = (event) => event.preventDefault();
var WaPcsCombobox = class extends PcsLocalized(WebAwesomeFormAssociatedElement) {
  constructor() {
    super(...arguments);
    this.assumeInteractionOn = ["blur", "input"];
    this.hasSlotController = new HasSlotController(this, "hint", "label");
    this.popup = new PopupController(this, {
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
        this.announced = "";
        this.input.ariaActiveDescendantElement = null;
        this.markCurrent(null);
        this.options.forEach((option) => option.removeAttribute("data-pcs-filtered"));
      }
    });
    /** Values set by the user or a script. They count only while `valueHasChanged` is true. */
    this.ownValues = [];
    /** All `<option>` children, as `syncOptions()` last read them. */
    this.options = [];
    /** The options that count, by value. Of several options with the same value only the first one does. */
    this.optionOf = /* @__PURE__ */ new Map();
    this.rows = [];
    /** False when the rows have to be worked out again. Moving the active row alone does not need it. */
    this.isFiltered = false;
    this.current = null;
    this.announced = "";
    this.selectedValues = [];
    this.typed = null;
    this.active = null;
    this.isEmpty = false;
    this.label = "";
    this.hint = "";
    this.placeholder = "";
    this.size = "m";
    this.appearance = "outlined";
    this.pill = false;
    this.placement = "bottom";
    this.multiple = false;
    this.allowCustomValue = false;
    this.allowCreate = false;
    this.withClear = false;
    this.required = false;
    this.open = false;
    this.maxOptionsVisible = 3;
    this.filter = null;
    this.withLabel = false;
    this.withHint = false;
    this.defaultValue = null;
    this.handleRowClick = (event) => {
      const row = this.rowOf(event);
      if (row && this.rows.includes(row)) {
        this.choose(row);
        this.focus({ preventScroll: true });
      }
    };
    this.handleRowHover = (event) => {
      const row = this.rowOf(event);
      if (row && this.rows.includes(row)) {
        this.active = row;
      }
    };
    /** Opens or closes the listbox from anywhere in the box, and leaves the caret alone while the listbox is open. */
    this.handleBoxMouseDown = (event) => {
      const path = event.composedPath();
      const isButton = path.some((node) => /^(wa-)?button$/.test(node.localName));
      if (this.disabled || isButton || this.open && path.includes(this.input)) {
        return;
      }
      event.preventDefault();
      const wasOpen = this.open;
      this.focus({ preventScroll: true });
      this.open = !wasOpen;
    };
    this.handleFocus = () => {
      this.open = true;
    };
    this.handleTyping = (event) => {
      event.stopPropagation();
      this.typed = this.input.value;
      this.open = true;
      if (this.active === "create") {
        this.active = null;
      }
    };
    this.handleKeyDown = (event) => {
      if (isComposingKey(event)) {
        return;
      }
      const { key } = event;
      if (key === "Tab") {
        this.open = false;
      } else if (key === "Backspace") {
        if (this.multiple && this.input.value === "" && this.hasValue) {
          this.commit(this.selectedValues.slice(0, -1));
        }
      } else if (!this.open) {
        if (key === "ArrowDown" || key === "ArrowUp" || key === "Enter") {
          event.preventDefault();
          this.open = true;
        }
      } else if (key === "ArrowDown" || key === "ArrowUp") {
        event.preventDefault();
        this.move(key === "ArrowDown" ? 1 : -1);
      } else if (key === "Home" || key === "End") {
        event.preventDefault();
        this.active = (key === "Home" ? this.rows[0] : this.rows[this.rows.length - 1]) ?? null;
      } else if (key === "Enter") {
        event.preventDefault();
        if (this.active) {
          this.choose(this.active);
        } else if (this.allowCustomValue && this.query && !this.optionOf.get(this.query)?.disabled) {
          this.select(this.query);
        }
      }
    };
    this.handleClearClick = () => {
      this.commit(this.multiple ? [] : [""], true);
      this.focus({ preventScroll: true });
    };
  }
  static get validators() {
    return o ? [] : [...super.validators, pcsRequiredValidator()];
  }
  get value() {
    return this.multiple ? [...this.selectedValues] : this.selectedValues[0] ?? null;
  }
  set value(value) {
    this.setValues([value ?? []].flat().map(String));
  }
  /** The text in the input. */
  get inputValue() {
    return this.input?.value ?? "";
  }
  /** @internal Read by the required check. As in a native select, an empty value is a placeholder and no choice. */
  get hasValue() {
    return this.multiple ? this.selectedValues.length > 0 : Boolean(this.selectedValues[0]);
  }
  connectedCallback() {
    super.connectedCallback();
    if (!o) {
      this.optionObserver = new MutationObserver(() => this.syncOptions());
      this.optionObserver.observe(this, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ["value", "label", "disabled", "selected", "hidden"]
      });
      this.syncOptions();
    }
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    this.optionObserver?.disconnect();
  }
  willUpdate(changedProperties) {
    if (changedProperties.has("multiple") || changedProperties.has("defaultValue") || changedProperties.has("name")) {
      this.syncOptions();
    }
    if (this.popup.isOpen) {
      const request = ["typed", "filter", "allowCreate"];
      if (!this.isFiltered || request.some((name) => changedProperties.has(name))) {
        this.filterRows();
      }
    } else if (!this.open) {
      this.typed = null;
    }
    super.willUpdate(changedProperties);
    this.customStates.set("blank", !this.hasValue);
  }
  firstUpdated(changedProperties) {
    super.firstUpdated(changedProperties);
    if (this.didSSR) {
      this.syncOptions();
    }
  }
  updated(changedProperties) {
    super.updated(changedProperties);
    if (this.popup.isOpen && changedProperties.has("active")) {
      this.showActive();
    }
  }
  formResetCallback() {
    super.formResetCallback();
    this.typed = null;
    this.syncOptions();
  }
  /** @internal */
  formStateRestoreCallback(restored, reason) {
    const values = restored instanceof FormData ? restored.getAll(this.name ?? "") : restored;
    super.formStateRestoreCallback(values, reason);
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
  focus(options) {
    this.input?.focus(options);
  }
  /** Removes focus from the text input. */
  blur() {
    this.input?.blur();
  }
  labelOf(value) {
    return this.optionOf.get(value)?.label || value;
  }
  get query() {
    return (this.typed ?? "").trim();
  }
  setValues(values) {
    this.ownValues = [...new Set(values)];
    this.valueHasChanged = true;
    this.syncOptions();
  }
  /** Works out the selection from the options and the value, and passes it to the options and the form. */
  syncOptions() {
    if (o || this.didSSR && !this.hasUpdated) {
      return;
    }
    const options = [...this.children].filter((child) => child instanceof HTMLOptionElement);
    const optionOf = /* @__PURE__ */ new Map();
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
      values = this.defaultValue !== null && !this.multiple ? [this.defaultValue] : [...optionOf.values()].filter((option) => option.defaultSelected).map((option) => option.value);
    }
    values = [...new Set(values)].filter((value) => value !== "" || optionOf.has(""));
    if (!this.multiple) {
      values = values.slice(0, 1);
    }
    const selected = new Set(values);
    for (const option of options) {
      const isSelected = selected.has(option.value) && optionOf.get(option.value) === option;
      option.role = "option";
      option.selected = isSelected;
      option.ariaSelected = String(isSelected);
    }
    if (!isSame(values, this.selectedValues)) {
      this.selectedValues = values;
    }
    this.updateFormValue(this.value);
    this.updateValidity();
    this.requestUpdate();
  }
  /** Applies a user's choice. The form value is current before the events, so listeners can read the form. */
  commit(values, isClear = false) {
    const before = this.selectedValues;
    this.typed = null;
    this.setValues(values);
    if (isClear) {
      this.dispatchEvent(new WaClearEvent());
    }
    if (!isSame(before, this.selectedValues)) {
      this.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true }));
      this.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
    }
  }
  /** Adds a value in multiple mode. In single mode, replaces the value and closes the listbox. */
  select(value) {
    this.commit(this.multiple ? [...this.selectedValues, value] : [value]);
    this.open = this.multiple;
  }
  deselect(value) {
    this.commit(this.selectedValues.filter((selected) => selected !== value));
  }
  choose(row) {
    if (row === "create") {
      this.createOption();
    } else if (this.multiple && this.selectedValues.includes(row.value)) {
      this.deselect(row.value);
    } else {
      this.select(row.value);
    }
  }
  createOption() {
    const inputValue = this.query;
    if (this.dispatchEvent(new WaCreateEvent({ inputValue }))) {
      const option = document.createElement("option");
      option.value = inputValue;
      option.textContent = inputValue;
      this.append(option);
      this.select(inputValue);
    }
  }
  filterRows() {
    const { visible, navigable, ...result } = filterOptions([...this.optionOf.values()], {
      query: this.query.toLocaleLowerCase(),
      label: (option) => option.label,
      matches: this.filter,
      hidden: (option) => option.hidden,
      disabled: (option) => option.disabled,
      allowCreate: this.allowCreate
    });
    const canCreate = result.canCreate && !this.optionOf.has(this.query);
    const shown = new Set(visible);
    this.options.forEach((option) => option.toggleAttribute("data-pcs-filtered", !shown.has(option)));
    this.isFiltered = true;
    this.rows = canCreate ? [...navigable, "create"] : navigable;
    this.isEmpty = this.query !== "" && visible.length === 0 && !canCreate;
    if (!this.active || !this.rows.includes(this.active)) {
      const selected = new Set(this.selectedValues);
      this.active = navigable.find((option) => selected.has(option.value)) ?? this.rows[0] ?? null;
    }
    this.announceResults(visible.length + (canCreate ? 1 : 0));
  }
  announceResults(count) {
    const term = count === 0 ? "noResultsAnnouncement" : count === 1 ? "oneResult" : "results";
    const message = this.localize.term(term, count);
    if (message !== this.announced) {
      this.announced = message;
      announce(message);
    }
  }
  markCurrent(option) {
    this.current?.removeAttribute("data-pcs-current");
    this.current = option;
    option?.setAttribute("data-pcs-current", "");
  }
  showActive() {
    const { active } = this;
    this.markCurrent(active === "create" ? null : active);
    if (active !== "create") {
      this.input.ariaActiveDescendantElement = active;
    }
    const row = active === "create" ? this.listbox.querySelector(".create-option") : active;
    if (row) {
      scrollIntoView(row, this.listbox, "vertical", "auto");
    }
  }
  move(direction) {
    const { rows } = this;
    const index = this.active ? rows.indexOf(this.active) : -1;
    this.active = rows[(index + direction + rows.length) % rows.length] ?? null;
  }
  rowOf(event) {
    const row = event.target.closest("option, .create-option");
    return row instanceof HTMLOptionElement ? row : row && "create";
  }
  renderTags() {
    const { selectedValues, maxOptionsVisible, pill, size } = this;
    const max = Number.isNaN(maxOptionsVisible) ? 3 : Math.max(0, maxOptionsVisible ?? 3);
    const shown = max ? selectedValues.slice(0, max) : selectedValues;
    const hiddenCount = selectedValues.length - shown.length;
    return x`
      <div part="tags" class="tags">
        ${shown.map(
      (value) => x`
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
              @wa-remove=${(event) => {
        event.stopPropagation();
        if (!this.disabled) {
          this.deselect(value);
          this.focus({ preventScroll: true });
        }
      }}
              >${this.labelOf(value)}</wa-tag
            >
          `
    )}
        ${hiddenCount > 0 ? x`<wa-tag part="tag" exportparts="content:tag__content" size=${size} ?pill=${pill}
              >+${hiddenCount}</wa-tag
            >` : E}
      </div>
    `;
  }
  render() {
    const hasLabel = Boolean(this.label) || this.hasSlotController.test("label", "withLabel");
    const hasHint = Boolean(this.hint) || this.hasSlotController.test("hint", "withHint");
    const name = hasLabel ? E : this.localize.term("searchOptions");
    const isCreateActive = this.active === "create";
    const [value] = this.selectedValues;
    const text = this.typed ?? (this.multiple || value === void 0 ? "" : this.labelOf(value));
    return x`
      <div part="form-control" class="form-control">
        <label
          id="label"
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
              class=${e2({ control: true, "has-tags": this.multiple && this.hasValue })}
              @mousedown=${this.handleBoxMouseDown}
            >
              <slot name="start" part="start" class="start"></slot>

              ${this.multiple && this.hasValue ? this.renderTags() : E}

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
                aria-expanded=${this.open ? "true" : "false"}
                aria-activedescendant=${isCreateActive ? "create-option" : E}
                aria-describedby="hint"
                aria-label=${name}
                aria-invalid=${this.hasInteracted && !this.validity?.valid ? "true" : E}
                aria-required=${this.required ? "true" : "false"}
                placeholder=${this.placeholder || E}
                ?disabled=${this.disabled}
                .value=${l(text)}
                @input=${this.handleTyping}
                @focus=${this.handleFocus}
                @keydown=${this.handleKeyDown}
              />

              ${this.withClear && !this.disabled && (this.hasValue || this.typed) ? x`
                    <button
                      part="clear-button"
                      type="button"
                      tabindex="-1"
                      aria-label=${this.localize.term("clearEntry")}
                      @mousedown=${keepFocus}
                      @click=${this.handleClearClick}
                    >
                      <slot name="clear-icon">
                        <wa-icon name="circle-xmark" library="system" variant="regular"></wa-icon>
                      </slot>
                    </button>
                  ` : E}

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
              aria-labelledby=${hasLabel ? "label" : E}
              aria-label=${name}
              aria-multiselectable=${this.multiple ? "true" : "false"}
              tabindex="-1"
              @mousedown=${keepFocus}
              @mouseover=${this.handleRowHover}
              @click=${this.handleRowClick}
            >
              <slot></slot>
              ${this.popup.isOpen && this.rows.includes("create") ? x`
                    <div
                      id="create-option"
                      part="create-option"
                      class=${e2({ "create-option": true, current: isCreateActive })}
                      role="option"
                      aria-selected=${isCreateActive ? "true" : "false"}
                    >
                      ${this.localize.term("createOption", this.query)}
                    </div>
                  ` : E}
              ${this.popup.isOpen && this.isEmpty ? x`<div part="no-results" class="no-results">${this.localize.term("noResults")}</div>` : E}
            </div>
          </wa-popup>
        </div>

        <slot
          id="hint"
          name="hint"
          part="hint"
          class=${e2({ "has-slotted": hasHint })}
          aria-hidden=${hasHint ? "false" : "true"}
          >${this.hint}</slot
        >
      </div>
    `;
  }
};
WaPcsCombobox.css = [size_styles_default, form_control_styles_default, segmented_field_styles_default, control_styles_default, pcs_combobox_styles_default];
WaPcsCombobox.shadowRootOptions = { ...WebAwesomeFormAssociatedElement.shadowRootOptions, delegatesFocus: true };
__decorateClass([
  e("input")
], WaPcsCombobox.prototype, "input", 2);
__decorateClass([
  e(".listbox")
], WaPcsCombobox.prototype, "listbox", 2);
__decorateClass([
  r()
], WaPcsCombobox.prototype, "selectedValues", 2);
__decorateClass([
  r()
], WaPcsCombobox.prototype, "typed", 2);
__decorateClass([
  r()
], WaPcsCombobox.prototype, "active", 2);
__decorateClass([
  r()
], WaPcsCombobox.prototype, "isEmpty", 2);
__decorateClass([
  n()
], WaPcsCombobox.prototype, "label", 2);
__decorateClass([
  n()
], WaPcsCombobox.prototype, "hint", 2);
__decorateClass([
  n()
], WaPcsCombobox.prototype, "placeholder", 2);
__decorateClass([
  n({ reflect: true })
], WaPcsCombobox.prototype, "size", 2);
__decorateClass([
  n({ reflect: true })
], WaPcsCombobox.prototype, "appearance", 2);
__decorateClass([
  n({ type: Boolean, reflect: true })
], WaPcsCombobox.prototype, "pill", 2);
__decorateClass([
  n({ reflect: true })
], WaPcsCombobox.prototype, "placement", 2);
__decorateClass([
  n({ type: Boolean, reflect: true })
], WaPcsCombobox.prototype, "multiple", 2);
__decorateClass([
  n({ attribute: "allow-custom-value", type: Boolean, reflect: true })
], WaPcsCombobox.prototype, "allowCustomValue", 2);
__decorateClass([
  n({ attribute: "allow-create", type: Boolean, reflect: true })
], WaPcsCombobox.prototype, "allowCreate", 2);
__decorateClass([
  n({ attribute: "with-clear", type: Boolean })
], WaPcsCombobox.prototype, "withClear", 2);
__decorateClass([
  n({ type: Boolean, reflect: true })
], WaPcsCombobox.prototype, "required", 2);
__decorateClass([
  n({ type: Boolean, reflect: true })
], WaPcsCombobox.prototype, "open", 2);
__decorateClass([
  n({ attribute: "max-options-visible", type: Number })
], WaPcsCombobox.prototype, "maxOptionsVisible", 2);
__decorateClass([
  n({ attribute: false })
], WaPcsCombobox.prototype, "filter", 2);
__decorateClass([
  n({ attribute: "with-label", type: Boolean })
], WaPcsCombobox.prototype, "withLabel", 2);
__decorateClass([
  n({ attribute: "with-hint", type: Boolean })
], WaPcsCombobox.prototype, "withHint", 2);
__decorateClass([
  n({ attribute: "value" })
], WaPcsCombobox.prototype, "defaultValue", 2);
__decorateClass([
  n({ attribute: false })
], WaPcsCombobox.prototype, "value", 1);
WaPcsCombobox = __decorateClass([
  t("wa-pcs-combobox")
], WaPcsCombobox);
WaPcsCombobox.disableWarning?.("change-in-update");

export {
  WaPcsCombobox
};
