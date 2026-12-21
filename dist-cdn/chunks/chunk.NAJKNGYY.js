/*! Copyright 2026 Fonticons, Inc. - https://webawesome.com/license */
import {
  WaPcsFileRejectEvent
} from "./chunk.GUCZV5SO.js";
import {
  isFile
} from "./chunk.W5RF573T.js";
import {
  rejectionTerms,
  validatePcsFiles
} from "./chunk.Y32FJWPO.js";
import {
  pcs_file_input_styles_default
} from "./chunk.ZIEWEIXJ.js";
import {
  pcsRequiredValidator
} from "./chunk.KLVFDM6D.js";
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
  WebAwesomeFormAssociatedElement
} from "./chunk.BPGAQEMR.js";
import {
  HasSlotController
} from "./chunk.RWNXKUCF.js";
import {
  size_styles_default
} from "./chunk.JB5Y2AN3.js";
import {
  o as o2
} from "./chunk.3MSWQ3RG.js";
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

// src/components/pcs-file-input/pcs-file-input.ts
var handlesClick = (node) => node instanceof Element && (node.tabIndex >= 0 || node.shadowRoot?.delegatesFocus || node.matches("label, [data-no-pick]"));
var WaPcsFileInput = class extends PcsLocalized(WebAwesomeFormAssociatedElement) {
  constructor() {
    super(...arguments);
    this.hasSlotController = new HasSlotController(this, "label", "hint");
    this.selection = Object.freeze([]);
    this.rejected = [];
    this.dragging = false;
    this.label = "";
    this.hint = "";
    this.size = "m";
    this.accept = "";
    this.multiple = false;
    this.withClear = false;
    this.required = false;
    this.withLabel = false;
    this.withHint = false;
    this.handleDropzoneClick = (event) => {
      const path = event.composedPath();
      if (!path.slice(0, path.indexOf(event.currentTarget)).some(handlesClick)) {
        this.pick();
      }
    };
    this.handleNativeChange = () => {
      this.processFiles(this.nativeInput.files);
      this.nativeInput.value = "";
    };
    this.handleDrag = (event) => {
      event.preventDefault();
      this.dragging = !this.disabled;
      if (event.dataTransfer) {
        event.dataTransfer.dropEffect = this.disabled ? "none" : "copy";
      }
    };
    this.handleDragLeave = (event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) {
        this.dragging = false;
      }
    };
    this.handleDrop = (event) => {
      event.preventDefault();
      this.dragging = false;
      this.processFiles(event.dataTransfer?.files);
    };
    this.handleClearClick = () => {
      this.focus({ preventScroll: true });
      this.clear();
      this.dispatchEvent(new WaClearEvent());
      this.emitCommit();
    };
  }
  static get validators() {
    return [...super.validators, pcsRequiredValidator()];
  }
  /** The current selection. Read-only and frozen; change it with user input, `pick()` or `clear()`. */
  get files() {
    return this.selection;
  }
  /** @internal The value that the form-associated base class submits. */
  get value() {
    return this.selection;
  }
  /** @internal Read by the required check. */
  get hasValue() {
    return this.selection.length > 0;
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    this.dragging = false;
  }
  willUpdate(changedProperties) {
    if (!o && (changedProperties.has("multiple") || changedProperties.has("name"))) {
      this.setSelection(this.multiple ? this.selection : this.selection.slice(0, 1));
    }
    super.willUpdate(changedProperties);
    this.customStates.set("blank", !this.hasValue);
  }
  /** @internal Submits one `File` in single mode and repeated named `File` entries in multiple mode. */
  updateFormValue(files) {
    let value = files[0] ?? null;
    if (value && this.multiple && this.name) {
      value = new FormData();
      for (const file of files) {
        value.append(this.name, file);
      }
    }
    this.setValue(value, value);
  }
  formResetCallback() {
    this.clear();
    super.formResetCallback();
  }
  /** @internal */
  formStateRestoreCallback(restored) {
    const entries = restored instanceof FormData ? restored.getAll(this.name ?? "") : [restored];
    this.rejected = [];
    this.setSelection(entries.filter(isFile));
  }
  /** Opens the native file picker. Does nothing when the control is disabled. */
  pick() {
    if (!this.disabled) {
      this.nativeInput.click();
    }
  }
  /** Clears the selection and its messages without emitting events. */
  clear() {
    this.rejected = [];
    this.setSelection([]);
  }
  /** Sets focus on the button that opens the picker. */
  focus(options) {
    this.browseButton?.focus(options);
  }
  /** Removes focus from the button that opens the picker. */
  blur() {
    this.browseButton?.blur();
  }
  /** Updates the selection, the form value and the validity together, so every listener reads the final state. */
  setSelection(files) {
    this.selection = Object.freeze([...files]);
    this.updateFormValue(this.selection);
    this.updateValidity();
  }
  emitCommit() {
    this.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true }));
    this.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
  }
  rejectionMessage() {
    return rejectionTerms(this.rejected).map((term) => this.localize.term(term)).join(" ");
  }
  processFiles(files) {
    if (this.disabled || !files?.length) {
      return;
    }
    if (this.selectionHandler) {
      this.selectionHandler([...files]);
      return;
    }
    const { accepted, rejected } = validatePcsFiles(files, this);
    this.rejected = rejected;
    if (accepted.length) {
      this.setSelection(accepted);
    }
    const committed = this.selection;
    announce([this.rejectionMessage(), ...accepted.map((file) => file.name)].filter(Boolean).join(" "));
    if (rejected.length) {
      this.dispatchEvent(new WaPcsFileRejectEvent({ rejected: [...rejected] }));
    }
    if (accepted.length && this.selection === committed) {
      this.emitCommit();
    }
  }
  render() {
    const hasLabel = Boolean(this.label) || this.hasSlotController.test("label", "withLabel");
    const hasHint = Boolean(this.hint) || this.hasSlotController.test("hint", "withHint");
    const validationText = this.hasInteracted && !this.validity.valid ? this.validationMessage : "";
    const errorText = [this.rejectionMessage(), validationText].filter(Boolean).join(" ");
    const chooseText = this.localize.term("chooseFiles");
    return x`
      <div part="form-control" class="form-control">
        <label
          part="form-control-label"
          id="label"
          class=${e2({ label: true, "has-label": hasLabel })}
          aria-hidden=${hasLabel ? "false" : "true"}
          @click=${() => this.focus()}
        >
          <slot name="label">${this.label}</slot>
        </label>

        <div part="form-control-input" class="form-control-input">
          <input
            type="file"
            hidden
            ?disabled=${this.disabled}
            ?multiple=${this.multiple}
            accept=${o2(this.accept || void 0)}
            @input=${(event) => event.stopPropagation()}
            @change=${this.handleNativeChange}
          />

          <div
            part="dropzone"
            class=${e2({ dropzone: true, dragging: this.dragging })}
            role="group"
            aria-label=${o2(hasLabel ? void 0 : chooseText)}
            aria-labelledby=${o2(hasLabel ? "label" : void 0)}
            aria-describedby="hint error"
            aria-disabled=${this.disabled ? "true" : "false"}
            @click=${this.handleDropzoneClick}
            @dragenter=${this.handleDrag}
            @dragover=${this.handleDrag}
            @dragleave=${this.handleDragLeave}
            @drop=${this.handleDrop}
          >
            <slot name="dropzone">
              <span class="drop-text">${this.localize.term(this.multiple ? "dropFilesHere" : "dropFileHere")}</span>
            </slot>

            <wa-button
              part="button"
              exportparts="button:button__button"
              class="browse"
              appearance="outlined"
              size=${this.size}
              ?disabled=${this.disabled}
              @click=${this.pick}
            >
              ${chooseText}
            </wa-button>

            <span part="summary" class="summary">${this.selection.map((file) => file.name).join(", ")}</span>

            ${this.withClear && !this.disabled && this.hasValue ? x`
                  <wa-button
                    part="clear-button"
                    exportparts="button:clear-button__button"
                    appearance="plain"
                    size=${this.size}
                    @click=${this.handleClearClick}
                  >
                    <wa-icon
                      name="circle-xmark"
                      library="system"
                      variant="regular"
                      label=${this.localize.term("clearEntry")}
                    ></wa-icon>
                  </wa-button>
                ` : E}
          </div>

          <div part="error" id="error" class="error" ?hidden=${!errorText}>${errorText}</div>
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
WaPcsFileInput.css = [form_control_styles_default, size_styles_default, pcs_file_input_styles_default];
WaPcsFileInput.shadowRootOptions = { ...WebAwesomeFormAssociatedElement.shadowRootOptions, delegatesFocus: true };
__decorateClass([
  e("input")
], WaPcsFileInput.prototype, "nativeInput", 2);
__decorateClass([
  e(".browse")
], WaPcsFileInput.prototype, "browseButton", 2);
__decorateClass([
  r()
], WaPcsFileInput.prototype, "selection", 2);
__decorateClass([
  r()
], WaPcsFileInput.prototype, "rejected", 2);
__decorateClass([
  r()
], WaPcsFileInput.prototype, "dragging", 2);
__decorateClass([
  n()
], WaPcsFileInput.prototype, "label", 2);
__decorateClass([
  n()
], WaPcsFileInput.prototype, "hint", 2);
__decorateClass([
  n({ reflect: true })
], WaPcsFileInput.prototype, "size", 2);
__decorateClass([
  n()
], WaPcsFileInput.prototype, "accept", 2);
__decorateClass([
  n({ type: Boolean, reflect: true })
], WaPcsFileInput.prototype, "multiple", 2);
__decorateClass([
  n({ attribute: "max-files", type: Number })
], WaPcsFileInput.prototype, "maxFiles", 2);
__decorateClass([
  n({ attribute: "max-file-size", type: Number })
], WaPcsFileInput.prototype, "maxFileSize", 2);
__decorateClass([
  n({ attribute: "with-clear", type: Boolean })
], WaPcsFileInput.prototype, "withClear", 2);
__decorateClass([
  n({ type: Boolean, reflect: true })
], WaPcsFileInput.prototype, "required", 2);
__decorateClass([
  n({ attribute: "with-label", type: Boolean })
], WaPcsFileInput.prototype, "withLabel", 2);
__decorateClass([
  n({ attribute: "with-hint", type: Boolean })
], WaPcsFileInput.prototype, "withHint", 2);
__decorateClass([
  n({ attribute: false })
], WaPcsFileInput.prototype, "selectionHandler", 2);
WaPcsFileInput = __decorateClass([
  t("wa-pcs-file-input")
], WaPcsFileInput);
WaPcsFileInput.disableWarning?.("change-in-update");

export {
  WaPcsFileInput
};
