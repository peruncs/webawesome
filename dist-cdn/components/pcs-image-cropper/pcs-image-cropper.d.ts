import { type PropertyValues } from 'lit';
import { type PcsImageCrop } from '../../internal/pcs/image-geometry.js';
import WebAwesomeElement from '../../internal/webawesome-element.js';
import '../button/button.js';
import '../radio-group/radio-group.js';
import '../radio/radio.js';
export type { PcsImageCrop } from '../../internal/pcs/image-geometry.js';
/** One aspect ratio choice. */
export interface PcsAspectRatio {
    /** The text of the choice. */
    label: string;
    /** Width / height, or `null` for a free crop. */
    value: number | null;
}
declare const WaPcsImageCropper_base: (new (...args: any[]) => import("../../internal/pcs/localized.js").PcsLocalizedMembers) & typeof WebAwesomeElement & {
    defaultLabels: import("../../utilities/pcs-localize.js").PcsLabels;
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
export default class WaPcsImageCropper extends WaPcsImageCropper_base {
    static css: import("lit").CSSResult[];
    private frame?;
    private selection?;
    /** The crop aspect ratio as width / height, or `free`. Invalid values mean `free`. */
    aspectRatio: number | 'free';
    /** Disables pointer and keyboard cropping and blocks `apply()`. */
    disabled: boolean;
    /** The image file to crop. The file is never modified. */
    file?: File;
    /** Optional aspect ratio choices. A `null` value selects a free crop. */
    aspectRatios?: readonly PcsAspectRatio[];
    private objectUrl?;
    private loaded?;
    private hasError;
    private currentCrop;
    /** A crop that was assigned before its image finished loading. */
    private requested?;
    /** The loaded image, but only while it belongs to the current `file`. */
    private get image();
    private get ratio();
    /**
     * The crop as fractions (0-1) of the oriented image, or `undefined` until the image is ready. A crop assigned earlier
     * is kept for the current `file` and applied when it loads. Assign `undefined` to reset.
     */
    get crop(): PcsImageCrop | undefined;
    set crop(value: PcsImageCrop | undefined);
    connectedCallback(): void;
    disconnectedCallback(): void;
    protected willUpdate(changedProperties: PropertyValues<this>): void;
    /** Moves focus to the crop selection when an image is ready and the cropper is enabled. */
    focus(options?: FocusOptions): void;
    /** Restores the largest centered crop for the current aspect ratio. */
    reset(): void;
    /** Emits `wa-pcs-crop-apply` with the current crop. Does nothing while disabled or before the image is ready. */
    apply(): void;
    /** Emits `wa-pcs-crop-cancel`. */
    cancel(): void;
    private loadFile;
    private unloadFile;
    private handleImageLoad;
    private handleImageError;
    private handlePointerDown;
    private handleKeyDown;
    private handlePresetChange;
    private renderPresets;
    render(): import("lit-html").TemplateResult<1>;
}
declare global {
    interface HTMLElementTagNameMap {
        'wa-pcs-image-cropper': WaPcsImageCropper;
    }
}
