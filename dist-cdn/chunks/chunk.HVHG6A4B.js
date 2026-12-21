/*! Copyright 2026 Fonticons, Inc. - https://webawesome.com/license */
import {
  WaPcsCropApplyEvent
} from "./chunk.V6YSE4YA.js";
import {
  WaPcsCropCancelEvent
} from "./chunk.X6TJH5FT.js";
import {
  fitCrop,
  largestCrop,
  moveCrop,
  normalizeImageCrop,
  resizeCrop
} from "./chunk.ZUJ6ZMD5.js";
import {
  pcs_image_cropper_styles_default
} from "./chunk.QMTXRWA6.js";
import {
  PcsLocalized
} from "./chunk.YOVAZ6FZ.js";
import {
  visually_hidden_styles_default
} from "./chunk.UK2M7WPO.js";
import {
  drag
} from "./chunk.LLYR675Q.js";
import {
  o as o3
} from "./chunk.3MSWQ3RG.js";
import {
  o as o2
} from "./chunk.BQNDCXAL.js";
import {
  WebAwesomeElement,
  e as e2,
  n,
  r,
  t
} from "./chunk.ETMMT5QJ.js";
import {
  e,
  i
} from "./chunk.H23DVATU.js";
import {
  m
} from "./chunk.Y42TKHJ6.js";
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

// ../../node_modules/lit-html/directives/keyed.js
var i2 = e(class extends i {
  constructor() {
    super(...arguments), this.key = E;
  }
  render(r2, t2) {
    return this.key = r2, t2;
  }
  update(r2, [t2, e3]) {
    return t2 !== this.key && (m(r2), this.key = t2), e3;
  }
});

// src/components/pcs-image-cropper/pcs-image-cropper.ts
var KEY_STEPS = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1]
};
var parseRatio = (value) => {
  const ratio = Number(value);
  return Number.isFinite(ratio) && ratio > 0 ? ratio : "free";
};
var WaPcsImageCropper = class extends PcsLocalized(WebAwesomeElement) {
  constructor() {
    super(...arguments);
    this.aspectRatio = "free";
    this.disabled = false;
    this.hasError = false;
    this.currentCrop = largestCrop(null, 1);
    this.handleImageLoad = (event) => {
      const { naturalWidth, naturalHeight, src } = event.target;
      if (!this.file || src !== this.objectUrl) {
        return;
      }
      if (!naturalWidth || !naturalHeight) {
        this.hasError = true;
        return;
      }
      const ratio = naturalWidth / naturalHeight;
      const requested = this.requested?.file === this.file ? this.requested.crop : void 0;
      this.requested = void 0;
      this.loaded = { file: this.file, ratio };
      this.currentCrop = requested ? fitCrop(requested, this.ratio, ratio) : largestCrop(this.ratio, ratio);
    };
    this.handleImageError = (event) => {
      if (event.target.src === this.objectUrl) {
        this.hasError = true;
      }
    };
    this.handlePointerDown = (event) => {
      const { image, frame } = this;
      if (this.disabled || !image || !frame || event.button !== 0) {
        return;
      }
      event.preventDefault();
      this.selection?.focus({ preventScroll: true });
      const { width, height } = frame.getBoundingClientRect();
      const resizing = event.target.matches(".handle");
      const initial = this.currentCrop;
      let start;
      drag(frame, {
        initialEvent: event,
        onMove: (x2, y) => {
          start ?? (start = { x: x2, y });
          if (this.disabled || this.image !== image) {
            return;
          }
          const dx = (x2 - start.x) / width;
          const dy = (y - start.y) / height;
          this.currentCrop = resizing ? resizeCrop(initial, dx, dy, this.ratio, image.ratio) : moveCrop(initial, dx, dy);
        }
      });
    };
    this.handleKeyDown = (event) => {
      const direction = KEY_STEPS[event.key];
      if (this.disabled || !this.image || !direction) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      const step = event.altKey ? 0.05 : 0.02;
      const [dx, dy] = direction.map((part) => part * step);
      this.currentCrop = event.shiftKey ? resizeCrop(this.currentCrop, dx, dy, this.ratio, this.image.ratio) : moveCrop(this.currentCrop, dx, dy);
    };
    this.handlePresetChange = (event) => {
      event.stopPropagation();
      this.aspectRatio = parseRatio(event.target.value);
    };
  }
  /** The loaded image, but only while it belongs to the current `file`. */
  get image() {
    return this.loaded?.file === this.file ? this.loaded : void 0;
  }
  get ratio() {
    const ratio = parseRatio(this.aspectRatio);
    return ratio === "free" ? null : ratio;
  }
  get crop() {
    return this.image && { ...this.currentCrop };
  }
  set crop(value) {
    if (!value) {
      this.reset();
    } else if (this.image) {
      this.currentCrop = fitCrop(value, this.ratio, this.image.ratio);
    } else {
      this.requested = { file: this.file, crop: normalizeImageCrop(value) };
    }
  }
  connectedCallback() {
    super.connectedCallback();
    if (this.hasUpdated && !this.objectUrl) {
      this.loadFile();
    }
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    queueMicrotask(() => {
      if (!this.isConnected) {
        if (this.image) {
          this.requested = { file: this.image.file, crop: this.currentCrop };
        }
        this.unloadFile();
      }
    });
  }
  willUpdate(changedProperties) {
    super.willUpdate(changedProperties);
    if (!o && changedProperties.has("file")) {
      if (this.requested?.file !== this.file) {
        this.requested = void 0;
      }
      if (this.isConnected) {
        this.loadFile();
      }
    }
    if (changedProperties.has("aspectRatio") && this.image) {
      this.currentCrop = fitCrop(this.currentCrop, this.ratio, this.image.ratio);
    }
  }
  /** Moves focus to the crop selection when an image is ready and the cropper is enabled. */
  focus(options) {
    if (!this.disabled) {
      this.selection?.focus(options);
    }
  }
  /** Restores the largest centered crop for the current aspect ratio. */
  reset() {
    this.requested = void 0;
    if (this.image) {
      this.currentCrop = largestCrop(this.ratio, this.image.ratio);
    }
  }
  /** Emits `wa-pcs-crop-apply` with the current crop. Does nothing while disabled or before the image is ready. */
  apply() {
    if (this.disabled || !this.image) {
      return;
    }
    this.currentCrop = fitCrop(this.currentCrop, this.ratio, this.image.ratio);
    this.dispatchEvent(new WaPcsCropApplyEvent({ crop: { ...this.currentCrop } }));
  }
  /** Emits `wa-pcs-crop-cancel`. */
  cancel() {
    this.dispatchEvent(new WaPcsCropCancelEvent());
  }
  loadFile() {
    this.unloadFile();
    if (!this.file) {
      return;
    }
    if (this.file.type && !this.file.type.startsWith("image/")) {
      this.hasError = true;
    } else {
      this.objectUrl = URL.createObjectURL(this.file);
    }
  }
  unloadFile() {
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
    }
    this.objectUrl = void 0;
    this.loaded = void 0;
    this.hasError = false;
  }
  renderPresets(disabled) {
    if (!this.aspectRatios?.length) {
      return E;
    }
    return x`
      <wa-radio-group
        part="presets"
        class="wa-visually-hidden-label"
        orientation="horizontal"
        size="s"
        .label=${this.localize.term("cropPreset")}
        .value=${String(this.ratio ?? "free")}
        ?disabled=${disabled}
        @input=${(event) => event.stopPropagation()}
        @change=${this.handlePresetChange}
      >
        ${this.aspectRatios.map(
      ({ label, value }) => x`<wa-radio appearance="button" value=${String(parseRatio(value))}>${label}</wa-radio>`
    )}
      </wa-radio-group>
    `;
  }
  render() {
    const { x: x2, y, width, height } = this.currentCrop;
    const disabled = this.disabled || !this.image;
    return x`
      <div part="viewport" class="viewport">
        ${this.file && !this.hasError ? x`
              <div class="frame">
                ${i2(
      this.objectUrl,
      x`<img
                    class="image"
                    src=${o3(this.objectUrl)}
                    alt=${this.file.name}
                    draggable="false"
                    @load=${this.handleImageLoad}
                    @error=${this.handleImageError}
                  />`
    )}
                ${this.image ? x`
                      <div
                        part="selection"
                        class="selection"
                        tabindex=${this.disabled ? "-1" : "0"}
                        role="group"
                        aria-label=${this.localize.term("cropSelection")}
                        aria-disabled=${this.disabled ? "true" : "false"}
                        style=${o2({
      left: `${x2 * 100}%`,
      top: `${y * 100}%`,
      width: `${width * 100}%`,
      height: `${height * 100}%`
    })}
                        @pointerdown=${this.handlePointerDown}
                        @keydown=${this.handleKeyDown}
                      >
                        <span class="handle" aria-hidden="true"></span>
                      </div>
                    ` : E}
              </div>
            ` : E}
        ${this.hasError ? x`<p part="error" class="error" role="alert">${this.localize.term("imageInvalid")}</p>` : E}
      </div>

      ${this.renderPresets(disabled)}

      <div part="actions" class="actions">
        <slot name="actions"></slot>
        <wa-button size="s" appearance="outlined" data-action="reset" ?disabled=${disabled} @click=${this.reset}>
          ${this.localize.term("cropReset")}
        </wa-button>
        <wa-button size="s" appearance="outlined" data-action="cancel" @click=${this.cancel}>
          ${this.localize.term("cropCancel")}
        </wa-button>
        <wa-button size="s" variant="brand" data-action="apply" ?disabled=${disabled} @click=${this.apply}>
          ${this.localize.term("cropApply")}
        </wa-button>
      </div>
    `;
  }
};
WaPcsImageCropper.css = [visually_hidden_styles_default, pcs_image_cropper_styles_default];
__decorateClass([
  e2(".frame")
], WaPcsImageCropper.prototype, "frame", 2);
__decorateClass([
  e2(".selection")
], WaPcsImageCropper.prototype, "selection", 2);
__decorateClass([
  n({ attribute: "aspect-ratio", reflect: true, converter: { fromAttribute: parseRatio, toAttribute: String } })
], WaPcsImageCropper.prototype, "aspectRatio", 2);
__decorateClass([
  n({ type: Boolean, reflect: true })
], WaPcsImageCropper.prototype, "disabled", 2);
__decorateClass([
  n({ attribute: false })
], WaPcsImageCropper.prototype, "file", 2);
__decorateClass([
  n({ attribute: false })
], WaPcsImageCropper.prototype, "aspectRatios", 2);
__decorateClass([
  r()
], WaPcsImageCropper.prototype, "objectUrl", 2);
__decorateClass([
  r()
], WaPcsImageCropper.prototype, "loaded", 2);
__decorateClass([
  r()
], WaPcsImageCropper.prototype, "hasError", 2);
__decorateClass([
  r()
], WaPcsImageCropper.prototype, "currentCrop", 2);
__decorateClass([
  n({ attribute: false })
], WaPcsImageCropper.prototype, "crop", 1);
WaPcsImageCropper = __decorateClass([
  t("wa-pcs-image-cropper")
], WaPcsImageCropper);

export {
  WaPcsImageCropper
};
/*! Bundled license information:

lit-html/directives/keyed.js:
  (**
   * @license
   * Copyright 2021 Google LLC
   * SPDX-License-Identifier: BSD-3-Clause
   *)
*/
