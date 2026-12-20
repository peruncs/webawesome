// cspell:ignore Perun

import { html, isServer, nothing, type PropertyValues } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { keyed } from 'lit/directives/keyed.js';
import { styleMap } from 'lit/directives/style-map.js';
import { WaPcsCropApplyEvent } from '../../events/pcs-crop-apply.js';
import { WaPcsCropCancelEvent } from '../../events/pcs-crop-cancel.js';
import { drag } from '../../internal/drag.js';
import {
  fitCrop,
  largestCrop,
  moveCrop,
  normalizeImageCrop,
  resizeCrop,
  type PcsImageCrop,
} from '../../internal/pcs/image-geometry.js';
import { PcsLocalized } from '../../internal/pcs/localized.js';
import WebAwesomeElement from '../../internal/webawesome-element.js';
import visuallyHidden from '../../styles/component/visually-hidden.styles.js';
import '../button/button.js';
import '../radio-group/radio-group.js';
import type WaRadioGroup from '../radio-group/radio-group.js';
import '../radio/radio.js';
import styles from './pcs-image-cropper.styles.js';

export type { PcsImageCrop } from '../../internal/pcs/image-geometry.js';

/** One aspect ratio choice. */
export interface PcsAspectRatio {
  /** The text of the choice. */
  label: string;
  /** Width / height, or `null` for a free crop. */
  value: number | null;
}

/** The image that is on screen, with its size in pixels. */
interface LoadedImage {
  file: File;
  ratio: number;
}

/** Crop movement for each arrow key, as horizontal and vertical steps. */
const KEY_STEPS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

const parseRatio = (value: unknown): number | 'free' => {
  const ratio = Number(value);

  return Number.isFinite(ratio) && ratio > 0 ? ratio : 'free';
};

/**
 * @summary Image croppers show an image preview with an interactive crop selection and optional aspect ratio presets.
 *  The host owns any dialog, dismissal and focus return.
 * @documentation https://peruncs.github.io/webawesome/components/pcs-image-cropper/
 * @status experimental
 * @since 1.0
 *
 * @dependency wa-button
 * @dependency wa-radio
 * @dependency wa-radio-group
 *
 * @slot actions - Extra action controls placed next to the built-in reset, apply and cancel buttons.
 *
 * @event {{ crop: PcsImageCrop }} wa-pcs-crop-apply - Emitted when `apply()` or the apply button commits the crop.
 * @event wa-pcs-crop-cancel - Emitted when `cancel()` or the cancel button is activated.
 *
 * @csspart viewport - The image preview and selection area.
 * @csspart selection - The crop selection on top of the image.
 * @csspart presets - The aspect ratio choices, a `<wa-radio-group>`.
 * @csspart actions - The container for the action slot and built-in buttons.
 * @csspart error - The message shown when the file is not a readable image.
 */
@customElement('wa-pcs-image-cropper')
export default class WaPcsImageCropper extends PcsLocalized(WebAwesomeElement) {
  static css = [visuallyHidden, styles];

  @query('.frame') private frame?: HTMLElement;
  @query('.selection') private selection?: HTMLElement;

  /** The crop aspect ratio as width / height, or `free`. Invalid values mean `free`. */
  @property({ attribute: 'aspect-ratio', reflect: true, converter: { fromAttribute: parseRatio, toAttribute: String } })
  aspectRatio: number | 'free' = 'free';

  /** Disables pointer and keyboard cropping and blocks `apply()`. */
  @property({ type: Boolean, reflect: true }) disabled = false;

  /** The image file to crop. The file is never modified. */
  @property({ attribute: false }) file?: File;

  /** Optional aspect ratio choices. A `null` value selects a free crop. */
  @property({ attribute: false }) aspectRatios?: readonly PcsAspectRatio[];

  @state() private objectUrl?: string;
  @state() private loaded?: LoadedImage;
  @state() private hasError = false;
  @state() private currentCrop: PcsImageCrop = largestCrop(null, 1);

  /** A crop that was assigned before its image finished loading. */
  private requested?: { file?: File; crop: PcsImageCrop };

  /** The loaded image, but only while it belongs to the current `file`. */
  private get image(): LoadedImage | undefined {
    return this.loaded?.file === this.file ? this.loaded : undefined;
  }

  private get ratio(): number | null {
    const ratio = parseRatio(this.aspectRatio);

    return ratio === 'free' ? null : ratio;
  }

  /**
   * The crop as fractions (0-1) of the oriented image, or `undefined` until the image is ready. A crop assigned earlier
   * is kept for the current `file` and applied when it loads. Assign `undefined` to reset.
   */
  @property({ attribute: false })
  get crop(): PcsImageCrop | undefined {
    return this.image && { ...this.currentCrop };
  }

  set crop(value: PcsImageCrop | undefined) {
    if (!value) {
      this.reset();
    } else if (this.image) {
      this.currentCrop = fitCrop(value, this.ratio, this.image.ratio);
    } else {
      this.requested = { file: this.file, crop: normalizeImageCrop(value) };
    }
  }

  override connectedCallback() {
    super.connectedCallback();

    if (this.hasUpdated && !this.objectUrl) {
      this.loadFile();
    }
  }

  override disconnectedCallback() {
    super.disconnectedCallback();

    // Moving the element disconnects and reconnects it in one task. Only a real removal unloads the image.
    queueMicrotask(() => {
      if (!this.isConnected) {
        // The user's crop comes back with the image when the element is added again.
        if (this.image) {
          this.requested = { file: this.image.file, crop: this.currentCrop };
        }

        this.unloadFile();
      }
    });
  }

  protected override willUpdate(changedProperties: PropertyValues<this>) {
    super.willUpdate(changedProperties);

    if (!isServer && changedProperties.has('file')) {
      // A crop belongs to the file that it was made for.
      if (this.requested?.file !== this.file) {
        this.requested = undefined;
      }

      // Outside the page nobody would release the image. It loads when the element comes back.
      if (this.isConnected) {
        this.loadFile();
      }
    }

    if (changedProperties.has('aspectRatio') && this.image) {
      this.currentCrop = fitCrop(this.currentCrop, this.ratio, this.image.ratio);
    }
  }

  /** Moves focus to the crop selection when an image is ready and the cropper is enabled. */
  override focus(options?: FocusOptions) {
    if (!this.disabled) {
      this.selection?.focus(options);
    }
  }

  /** Restores the largest centered crop for the current aspect ratio. */
  reset() {
    this.requested = undefined;

    if (this.image) {
      this.currentCrop = largestCrop(this.ratio, this.image.ratio);
    }
  }

  /** Emits `wa-pcs-crop-apply` with the current crop. Does nothing while disabled or before the image is ready. */
  apply() {
    if (this.disabled || !this.image) {
      return;
    }

    // The aspect ratio may have changed in this task, before the next render.
    this.currentCrop = fitCrop(this.currentCrop, this.ratio, this.image.ratio);
    this.dispatchEvent(new WaPcsCropApplyEvent({ crop: { ...this.currentCrop } }));
  }

  /** Emits `wa-pcs-crop-cancel`. */
  cancel() {
    this.dispatchEvent(new WaPcsCropCancelEvent());
  }

  private loadFile() {
    this.unloadFile();

    if (!this.file) {
      return;
    }

    if (this.file.type && !this.file.type.startsWith('image/')) {
      this.hasError = true;
    } else {
      this.objectUrl = URL.createObjectURL(this.file);
    }
  }

  private unloadFile() {
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
    }

    this.objectUrl = undefined;
    this.loaded = undefined;
    this.hasError = false;
  }

  private handleImageLoad = (event: Event) => {
    const { naturalWidth, naturalHeight, src } = event.target as HTMLImageElement;

    // The event of a replaced image can still be on its way.
    if (!this.file || src !== this.objectUrl) {
      return;
    }

    if (!naturalWidth || !naturalHeight) {
      this.hasError = true;
      return;
    }

    const ratio = naturalWidth / naturalHeight;
    const requested = this.requested?.file === this.file ? this.requested.crop : undefined;
    this.requested = undefined;
    this.loaded = { file: this.file, ratio };
    this.currentCrop = requested ? fitCrop(requested, this.ratio, ratio) : largestCrop(this.ratio, ratio);
  };

  private handleImageError = (event: Event) => {
    if ((event.target as HTMLImageElement).src === this.objectUrl) {
      this.hasError = true;
    }
  };

  private handlePointerDown = (event: PointerEvent) => {
    const { image, frame } = this;

    if (this.disabled || !image || !frame || event.button !== 0) {
      return;
    }

    event.preventDefault();
    this.selection?.focus({ preventScroll: true });

    const { width, height } = frame.getBoundingClientRect();
    const resizing = (event.target as Element).matches('.handle');
    const initial = this.currentCrop;
    let start: { x: number; y: number } | undefined;

    drag(frame, {
      initialEvent: event,
      onMove: (x, y) => {
        start ??= { x, y };

        if (this.disabled || this.image !== image) {
          return;
        }

        const dx = (x - start.x) / width;
        const dy = (y - start.y) / height;
        this.currentCrop = resizing ? resizeCrop(initial, dx, dy, this.ratio, image.ratio) : moveCrop(initial, dx, dy);
      },
    });
  };

  private handleKeyDown = (event: KeyboardEvent) => {
    const direction = KEY_STEPS[event.key];

    if (this.disabled || !this.image || !direction) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    const step = event.altKey ? 0.05 : 0.02;
    const [dx, dy] = direction.map(part => part * step);
    this.currentCrop = event.shiftKey
      ? resizeCrop(this.currentCrop, dx, dy, this.ratio, this.image.ratio)
      : moveCrop(this.currentCrop, dx, dy);
  };

  private handlePresetChange = (event: Event) => {
    event.stopPropagation();
    this.aspectRatio = parseRatio((event.target as WaRadioGroup).value);
  };

  private renderPresets(disabled: boolean) {
    if (!this.aspectRatios?.length) {
      return nothing;
    }

    return html`
      <wa-radio-group
        part="presets"
        class="wa-visually-hidden-label"
        orientation="horizontal"
        size="s"
        .label=${this.localize.term('cropPreset')}
        .value=${String(this.ratio ?? 'free')}
        ?disabled=${disabled}
        @input=${(event: Event) => event.stopPropagation()}
        @change=${this.handlePresetChange}
      >
        ${this.aspectRatios.map(
          ({ label, value }) =>
            html`<wa-radio appearance="button" value=${String(parseRatio(value))}>${label}</wa-radio>`,
        )}
      </wa-radio-group>
    `;
  }

  render() {
    const { x, y, width, height } = this.currentCrop;
    const disabled = this.disabled || !this.image;

    return html`
      <div part="viewport" class="viewport">
        ${this.file && !this.hasError
          ? html`
              <div class="frame">
                ${keyed(
                  this.objectUrl,
                  html`<img
                    class="image"
                    src=${ifDefined(this.objectUrl)}
                    alt=${this.file.name}
                    draggable="false"
                    @load=${this.handleImageLoad}
                    @error=${this.handleImageError}
                  />`,
                )}
                ${this.image
                  ? html`
                      <div
                        part="selection"
                        class="selection"
                        tabindex=${this.disabled ? '-1' : '0'}
                        role="group"
                        aria-label=${this.localize.term('cropSelection')}
                        aria-disabled=${this.disabled ? 'true' : 'false'}
                        style=${styleMap({
                          left: `${x * 100}%`,
                          top: `${y * 100}%`,
                          width: `${width * 100}%`,
                          height: `${height * 100}%`,
                        })}
                        @pointerdown=${this.handlePointerDown}
                        @keydown=${this.handleKeyDown}
                      >
                        <span class="handle" aria-hidden="true"></span>
                      </div>
                    `
                  : nothing}
              </div>
            `
          : nothing}
        ${this.hasError
          ? html`<p part="error" class="error" role="alert">${this.localize.term('imageInvalid')}</p>`
          : nothing}
      </div>

      ${this.renderPresets(disabled)}

      <div part="actions" class="actions">
        <slot name="actions"></slot>
        <wa-button size="s" appearance="outlined" data-action="reset" ?disabled=${disabled} @click=${this.reset}>
          ${this.localize.term('cropReset')}
        </wa-button>
        <wa-button size="s" appearance="outlined" data-action="cancel" @click=${this.cancel}>
          ${this.localize.term('cropCancel')}
        </wa-button>
        <wa-button size="s" variant="brand" data-action="apply" ?disabled=${disabled} @click=${this.apply}>
          ${this.localize.term('cropApply')}
        </wa-button>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wa-pcs-image-cropper': WaPcsImageCropper;
  }
}
