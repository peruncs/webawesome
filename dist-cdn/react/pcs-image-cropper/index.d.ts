import Component from '../../components/pcs-image-cropper/pcs-image-cropper.js';
import { type EventName } from '@lit/react';
import type { WaPcsCropApplyEvent, WaPcsCropCancelEvent } from '../../events/events.js';
export type { WaPcsCropApplyEvent, WaPcsCropCancelEvent } from '../../events/events.js';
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
declare const reactWrapper: import("@lit/react").ReactWebComponent<Component, {
    onWaPcsCropApply: EventName<WaPcsCropApplyEvent>;
    onWaPcsCropCancel: EventName<WaPcsCropCancelEvent>;
}>;
export default reactWrapper;
