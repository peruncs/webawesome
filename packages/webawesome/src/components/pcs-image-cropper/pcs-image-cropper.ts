// cspell:ignore Perun

import { html, isServer, type PropertyValues } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { keyed } from 'lit/directives/keyed.js';
import { WaPcsCropApplyEvent } from '../../events/pcs-crop-apply.js';
import { WaPcsCropCancelEvent } from '../../events/pcs-crop-cancel.js';
import { pcsLabelsConverter, samePcsLabels, sanitizePcsLabels, type PcsLabels } from '../../internal/pcs/labels.js';
import WebAwesomeElement from '../../internal/webawesome-element.js';
import { getPcsDefaultLabels, PcsLocalizeController, setPcsDefaultLabels } from '../../utilities/pcs-localize.js';
import styles from './pcs-image-cropper.styles.js';

/** Normalized crop rectangle: x, y, width and height are fractions (0-1) of the oriented image. */
export interface PcsCropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** One aspect ratio choice shown as a preset button. `null` means free crop. */
export interface PcsAspectRatio {
  label: string;
  value: number | null;
}

/**
 * Host-supplied lazy loader for an optional cropper library. The module's default export is constructed with
 * the preview image element, matching `cropperjs` v2.
 */
export type PcsLoadCropper = () => Promise<{ default: new (el: HTMLImageElement) => unknown }>;

interface DragState {
  mode: 'move' | 'resize';
  pointerId: number;
  startX: number;
  startY: number;
  crop: PcsCropRect;
  frameWidth: number;
  frameHeight: number;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clampRect(input: Partial<PcsCropRect> | null | undefined): PcsCropRect {
  const x = clamp(finite(input?.x, 0), 0, 1);
  const y = clamp(finite(input?.y, 0), 0, 1);
  const width = clamp(finite(input?.width, 1 - x), 0.001, 1 - x);
  const height = clamp(finite(input?.height, 1 - y), 0.001, 1 - y);

  return { x, y, width, height };
}

function defaultCrop(ratio: number | null, imageWidth: number, imageHeight: number): PcsCropRect {
  if (ratio === null || imageWidth <= 0 || imageHeight <= 0) {
    return { x: 0, y: 0, width: 1, height: 1 };
  }

  const fractionRatio = (ratio * imageHeight) / imageWidth;

  if (fractionRatio >= 1) {
    const height = 1 / fractionRatio;

    return { x: 0, y: (1 - height) / 2, width: 1, height };
  }

  const width = fractionRatio;

  return { x: (1 - width) / 2, y: 0, width, height: 1 };
}

function fitToAspect(rect: PcsCropRect, ratio: number | null, imageWidth: number, imageHeight: number): PcsCropRect {
  const base = clampRect(rect);

  if (ratio === null || imageWidth <= 0 || imageHeight <= 0) {
    return base;
  }

  const fractionRatio = (ratio * imageHeight) / imageWidth;
  const centerX = base.x + base.width / 2;
  const centerY = base.y + base.height / 2;
  let width = base.width;
  let height = width / fractionRatio;

  if (height > 1) {
    height = 1;
    width = height * fractionRatio;
  }

  if (width > 1) {
    width = 1;
    height = width / fractionRatio;
  }

  width = Math.max(0.001, width);
  height = Math.max(0.001, height);

  return {
    x: clamp(centerX - width / 2, 0, 1 - width),
    y: clamp(centerY - height / 2, 0, 1 - height),
    width,
    height,
  };
}

/**
 * @summary Image croppers show an image preview with an interactive crop selection, optional aspect ratio presets,
 *  and an optional host-supplied cropper library adapter. The host owns any dialog, dismissal and focus return.
 * @documentation https://peruncs.github.io/webawesome/components/pcs-image-cropper/
 * @status experimental
 * @since 1.0
 *
 * @slot actions - Extra action controls placed next to the built-in reset, apply and cancel buttons.
 *
 * @event wa-pcs-crop-apply - Emitted when `apply()` or the apply button commits the normalized crop.
 * @event wa-pcs-crop-cancel - Emitted when `cancel()` or the cancel button is activated. Has no detail.
 *
 * @csspart viewport - The image preview and selection area.
 * @csspart presets - The container for aspect ratio preset buttons.
 * @csspart actions - The container for the action slot and built-in buttons.
 */
@customElement('wa-pcs-image-cropper')
export default class WaPcsImageCropper extends WebAwesomeElement {
  static css = styles;

  static get defaultLabels(): PcsLabels {
    return getPcsDefaultLabels(WaPcsImageCropper);
  }

  static set defaultLabels(value: unknown) {
    setPcsDefaultLabels(WaPcsImageCropper, value);
  }

  private readonly localize = new PcsLocalizeController(this);

  @query('.frame') private frameEl?: HTMLElement;
  @query('.image') private imageEl?: HTMLImageElement;
  @query('.selection') private selectionEl?: HTMLElement;

  /** The preferred crop aspect ratio as width / height, or `free`. */
  @property({
    attribute: 'aspect-ratio',
    reflect: true,
    converter: {
      fromAttribute: (value: string | null): number | 'free' => {
        if (!value || value.trim().toLowerCase() === 'free') {
          return 'free';
        }

        const parsed = Number(value);

        return Number.isFinite(parsed) && parsed > 0 ? parsed : 'free';
      },
      toAttribute: (value: number | 'free'): string => String(value),
    },
  })
  aspectRatio: number | 'free' = 'free';

  /** Disables pointer and keyboard crop interactions and blocks `apply()`. */
  @property({ type: Boolean, reflect: true }) disabled = false;

  private _labelsOverride: PcsLabels = {};

  /** PerunCS label overrides, as a property or a JSON attribute. Invalid entries are ignored. */
  @property({ attribute: 'labels', converter: pcsLabelsConverter })
  get labels(): PcsLabels {
    return this._labelsOverride;
  }
  set labels(value: PcsLabels) {
    const next = sanitizePcsLabels(value);

    if (!samePcsLabels(this._labelsOverride, next)) {
      this._labelsOverride = next;
    }
  }

  /** The image file to crop. The original `File` is never modified. */
  @property({ attribute: false }) file?: File;

  /** Optional aspect ratio preset buttons. `null` values select free crop. */
  @property({ attribute: false }) aspectRatios?: readonly PcsAspectRatio[];

  /** Optional lazy cropper library adapter, called only after a file is ready. */
  @property({ attribute: false }) loadCropper?: PcsLoadCropper;

  @state() private _objectUrl?: string;
  @state() private _ready = false;
  @state() private _imageError = false;
  @state() private _adapterUnavailable = false;
  @state() private _crop: PcsCropRect = { x: 0, y: 0, width: 1, height: 1 };

  private _naturalWidth = 0;
  private _naturalHeight = 0;
  private _currentFile?: File;
  private _loadToken = 0;
  private _adapterToken = 0;
  private _adapterInstance?: { destroy?: () => void };
  private _pendingCrop?: PcsCropRect;
  private _drag?: DragState;

  /** The normalized crop rectangle within the oriented image, or `undefined` until the image is ready. */
  get crop(): PcsCropRect | undefined {
    return this._ready ? { ...this._crop } : undefined;
  }

  set crop(value: PcsCropRect | undefined) {
    if (!value) {
      this.reset();

      return;
    }

    const ratio = this.currentRatio();

    if (this._ready) {
      this._crop = fitToAspect(clampRect(value), ratio, this._naturalWidth, this._naturalHeight);
      this._pendingCrop = undefined;
    } else {
      this._pendingCrop = clampRect(value);
      this._crop = this._pendingCrop;
    }

    this.requestUpdate('crop');
  }

  override connectedCallback() {
    super.connectedCallback();

    if (!isServer && this.file && this._currentFile !== this.file) {
      this.syncFile();
    }
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    this._loadToken++;
    this._adapterToken++;
    this._drag = undefined;
    this.destroyAdapter();
    this.revokeObjectUrl();
    this._currentFile = undefined;
    this._ready = false;
  }

  protected override updated(changedProperties: PropertyValues<this>) {
    super.updated(changedProperties);

    if (isServer) {
      return;
    }

    if (changedProperties.has('file') && this.isConnected) {
      this.syncFile();
    }

    if (changedProperties.has('aspectRatio') && this._ready) {
      if (this._pendingCrop) {
        const pending = this._pendingCrop;
        this._pendingCrop = undefined;
        this._crop = fitToAspect(pending, this.currentRatio(), this._naturalWidth, this._naturalHeight);
      } else {
        this._crop = fitToAspect(this._crop, this.currentRatio(), this._naturalWidth, this._naturalHeight);
      }
    }

    if (
      (changedProperties.has('loadCropper') || changedProperties.has('file')) &&
      this._ready &&
      this._objectUrl &&
      this.isConnected
    ) {
      void this.loadAdapter();
    }
  }

  /** Restores the largest centered crop for the current aspect ratio. */
  reset() {
    this._pendingCrop = undefined;

    if (!isServer) {
      this._crop = defaultCrop(this.currentRatio(), this._naturalWidth, this._naturalHeight);
    } else {
      this._crop = { x: 0, y: 0, width: 1, height: 1 };
    }

    this.requestUpdate();
  }

  /** Emits `wa-pcs-crop-apply` with the normalized crop when the image is ready and the cropper is enabled. */
  apply() {
    if (this.disabled || !this.file || !this._ready) {
      return;
    }

    const rect = fitToAspect(clampRect(this._crop), this.currentRatio(), this._naturalWidth, this._naturalHeight);
    this._crop = rect;
    this.dispatchEvent(new WaPcsCropApplyEvent({ crop: { ...rect } }));
  }

  /** Emits `wa-pcs-crop-cancel` without detail. */
  cancel() {
    this.dispatchEvent(new WaPcsCropCancelEvent());
  }

  private currentRatio(): number | null {
    return typeof this.aspectRatio === 'number' && Number.isFinite(this.aspectRatio) && this.aspectRatio > 0
      ? this.aspectRatio
      : null;
  }

  private revokeObjectUrl() {
    const url = this._objectUrl;

    if (url && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Revoking an already released URL must not break cleanup.
      }
    }

    this._objectUrl = undefined;
  }

  private destroyAdapter() {
    const adapter = this._adapterInstance;
    this._adapterInstance = undefined;

    if (adapter && typeof adapter.destroy === 'function') {
      try {
        adapter.destroy();
      } catch {
        // A failing adapter must not prevent cleanup.
      }
    }
  }

  private syncFile() {
    const file = this.file;

    if (file === this._currentFile && (this._objectUrl !== undefined || this._imageError)) {
      return;
    }

    this._loadToken++;
    this._adapterToken++;
    this.destroyAdapter();
    this.revokeObjectUrl();
    this._ready = false;
    this._imageError = false;
    this._adapterUnavailable = false;
    this._naturalWidth = 0;
    this._naturalHeight = 0;
    this._pendingCrop = undefined;
    this._crop = defaultCrop(this.currentRatio(), 0, 0);
    this._currentFile = file;

    if (!file) {
      this.requestUpdate();

      return;
    }

    const canCreate =
      typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function' && typeof File !== 'undefined';
    const looksLikeImage = typeof file.type !== 'string' || file.type === '' || file.type.startsWith('image/');

    if (!canCreate || !looksLikeImage) {
      this._imageError = true;
      this.requestUpdate();

      return;
    }

    try {
      this._objectUrl = URL.createObjectURL(file);
    } catch {
      this._imageError = true;
    }

    this.requestUpdate();
  }

  private handleImageLoad = (event: Event) => {
    const image = this.imageEl;

    if (!image || event.target !== image || !this._objectUrl || image.getAttribute('src') !== this._objectUrl) {
      return;
    }

    if (!image.naturalWidth || !image.naturalHeight) {
      this._imageError = true;
      this.requestUpdate();

      return;
    }

    this._naturalWidth = image.naturalWidth;
    this._naturalHeight = image.naturalHeight;
    this._ready = true;
    this._imageError = false;

    if (this._pendingCrop) {
      const pending = this._pendingCrop;
      this._pendingCrop = undefined;
      this._crop = fitToAspect(pending, this.currentRatio(), this._naturalWidth, this._naturalHeight);
    } else {
      this._crop = defaultCrop(this.currentRatio(), this._naturalWidth, this._naturalHeight);
    }

    this.requestUpdate();
    void this.loadAdapter();
  };

  private handleImageError = (event: Event) => {
    const image = this.imageEl;

    if (!image || event.target !== image || !this._objectUrl || image.getAttribute('src') !== this._objectUrl) {
      return;
    }

    this._ready = false;
    this._imageError = true;
    this.requestUpdate();
  };

  private async loadAdapter() {
    const loader = this.loadCropper;
    const token = ++this._adapterToken;

    this.destroyAdapter();

    if (!loader || !this._ready || !this.imageEl) {
      this._adapterUnavailable = false;

      return;
    }

    // Existing library registrations are respected; this element never defines cropper-* elements itself.
    const hasExistingLibraryRegistration =
      typeof customElements !== 'undefined' && Boolean(customElements.get('cropper-canvas'));
    void hasExistingLibraryRegistration;

    try {
      const module = await loader();

      if (token !== this._adapterToken || !this._ready || !this.imageEl || !this.isConnected) {
        return;
      }

      const Adapter = module?.default;

      if (typeof Adapter !== 'function') {
        throw new Error('The cropper adapter has no default export');
      }

      this._adapterInstance = new Adapter(this.imageEl) as { destroy?: () => void };
      this._adapterUnavailable = false;
      this.requestUpdate();
    } catch {
      if (token !== this._adapterToken) {
        return;
      }

      this._adapterUnavailable = true;
      this.requestUpdate();
    }
  }

  private moveCropFrom(base: PcsCropRect, dx: number, dy: number) {
    const x = clamp(base.x + dx, 0, 1 - base.width);
    const y = clamp(base.y + dy, 0, 1 - base.height);
    this._crop = { ...base, x, y };
  }

  private resizeCropFrom(base: PcsCropRect, width: number, height: number) {
    const ratio = this.currentRatio();
    const W = this._naturalWidth;
    const H = this._naturalHeight;
    let w = clamp(width, 0.02, 1 - base.x);
    let h = clamp(height, 0.02, 1 - base.y);

    if (ratio !== null && W > 0 && H > 0) {
      const fractionRatio = (ratio * H) / W;

      h = w / fractionRatio;

      if (h > 1 - base.y) {
        h = 1 - base.y;
        w = h * fractionRatio;
      }

      if (w > 1 - base.x) {
        w = 1 - base.x;
        h = w / fractionRatio;
      }
    }

    this._crop = {
      x: base.x,
      y: base.y,
      width: Math.max(0.01, Math.min(w, 1 - base.x)),
      height: Math.max(0.01, Math.min(h, 1 - base.y)),
    };
  }

  private handleSelectionPointerDown = (event: PointerEvent) => {
    if (this.disabled || !this._ready) {
      return;
    }

    if (event.button !== undefined && event.button !== 0) {
      return;
    }

    const frame = this.frameEl;

    if (!frame) {
      return;
    }

    const rect = frame.getBoundingClientRect();

    if (rect.width <= 0 || rect.height <= 0) {
      return;
    }

    const target = event.target as HTMLElement | null;
    const mode: DragState['mode'] = target?.dataset?.handle ? 'resize' : 'move';
    event.preventDefault();
    event.stopPropagation();
    this._drag = {
      mode,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      crop: { ...this._crop },
      frameWidth: rect.width,
      frameHeight: rect.height,
    };

    const selection = event.currentTarget as HTMLElement;

    try {
      selection.setPointerCapture?.(event.pointerId);
    } catch {
      // Pointer capture may be unavailable for synthetic events.
    }

    selection.focus?.({ preventScroll: true });
  };

  private handleSelectionPointerMove = (event: PointerEvent) => {
    const drag = this._drag;

    if (!drag || drag.pointerId !== event.pointerId || this.disabled) {
      return;
    }

    event.preventDefault();
    const dx = (event.clientX - drag.startX) / drag.frameWidth;
    const dy = (event.clientY - drag.startY) / drag.frameHeight;

    if (drag.mode === 'move') {
      this.moveCropFrom(drag.crop, dx, dy);
    } else {
      this.resizeCropFrom(drag.crop, drag.crop.width + dx, drag.crop.height + dy);
    }
  };

  private handleSelectionPointerUp = (event: PointerEvent) => {
    const drag = this._drag;

    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }

    this._drag = undefined;

    try {
      const selection = this.selectionEl;

      if (selection?.hasPointerCapture?.(event.pointerId)) {
        selection.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore capture release failures.
    }
  };

  private handleSelectionKeyDown = (event: KeyboardEvent) => {
    if (this.disabled || !this._ready) {
      return;
    }

    const directions: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const direction = directions[event.key];

    if (!direction) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    const step = event.altKey ? 0.05 : 0.02;

    if (event.shiftKey) {
      this.resizeCropFrom(this._crop, this._crop.width + direction[0] * step, this._crop.height + direction[1] * step);
    } else {
      this.moveCropFrom(this._crop, direction[0] * step, direction[1] * step);
    }
  };

  private selectPreset(value: number | null) {
    if (this.disabled) {
      return;
    }

    const ratio = value === null || !Number.isFinite(value) || value <= 0 ? 'free' : value;
    this.aspectRatio = ratio;

    if (this._ready) {
      this._crop = fitToAspect(this._crop, this.currentRatio(), this._naturalWidth, this._naturalHeight);
    }

    this.requestUpdate();
  }

  private isPresetActive(value: number | null): boolean {
    const ratio = this.currentRatio();

    if (value === null) {
      return ratio === null;
    }

    return ratio !== null && Math.abs(ratio - value) < 1e-6;
  }

  render() {
    const presets = this.aspectRatios ?? [];
    const crop = this._crop;
    const disabled = this.disabled || !this._ready;
    const selectionStyle = `inset-inline-start:${crop.x * 100}%;inset-block-start:${crop.y * 100}%;inline-size:${crop.width * 100}%;block-size:${crop.height * 100}%`;

    return html`
      <div part="viewport" class="viewport">
        ${this.file
          ? html`
              <div class="frame">
                ${keyed(
                  this._objectUrl ?? this.file,
                  html`<img
                    class="image"
                    src=${ifDefined(this._objectUrl)}
                    alt=${this.file.name}
                    draggable="false"
                    @load=${this.handleImageLoad}
                    @error=${this.handleImageError}
                  />`,
                )}
                ${this._ready
                  ? html`
                      <div
                        class="selection"
                        tabindex=${this.disabled ? '-1' : '0'}
                        role="group"
                        aria-label=${this.localize.term('cropPreset')}
                        aria-disabled=${this.disabled ? 'true' : 'false'}
                        style=${selectionStyle}
                        @pointerdown=${this.handleSelectionPointerDown}
                        @pointermove=${this.handleSelectionPointerMove}
                        @pointerup=${this.handleSelectionPointerUp}
                        @pointercancel=${this.handleSelectionPointerUp}
                        @keydown=${this.handleSelectionKeyDown}
                      >
                        <span class="handle" data-handle="se" aria-hidden="true"></span>
                      </div>
                    `
                  : ''}
              </div>
            `
          : ''}
        ${this._imageError ? html`<p class="note error" role="alert">${this.localize.term('imageInvalid')}</p>` : ''}
        ${this._adapterUnavailable
          ? html`<p class="note" role="status">${this.localize.term('cropperUnavailable')}</p>`
          : ''}
      </div>

      <div part="presets" class="presets" role="group" aria-label=${this.localize.term('cropPreset')}>
        ${presets.map(
          preset => html`
            <button
              type="button"
              class="preset"
              data-ratio=${preset.value === null ? 'free' : String(preset.value)}
              aria-pressed=${this.isPresetActive(preset.value) ? 'true' : 'false'}
              ?disabled=${this.disabled || !this._ready}
              @click=${() => this.selectPreset(preset.value)}
            >
              ${preset.label}
            </button>
          `,
        )}
      </div>

      <div part="actions" class="actions">
        <slot name="actions"></slot>
        <button type="button" data-action="reset" ?disabled=${disabled} @click=${() => this.reset()}>
          ${this.localize.term('cropReset')}
        </button>
        <button type="button" class="apply" data-action="apply" ?disabled=${disabled} @click=${() => this.apply()}>
          ${this.localize.term('cropApply')}
        </button>
        <button type="button" data-action="cancel" @click=${() => this.cancel()}>
          ${this.localize.term('cropCancel')}
        </button>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wa-pcs-image-cropper': WaPcsImageCropper;
  }
}
