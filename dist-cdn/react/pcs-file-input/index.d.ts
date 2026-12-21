import Component from '../../components/pcs-file-input/pcs-file-input.js';
import { type EventName } from '@lit/react';
import type { WaClearEvent, WaInvalidEvent, WaPcsFileRejectEvent } from '../../events/events.js';
export type { WaClearEvent, WaInvalidEvent, WaPcsFileRejectEvent } from '../../events/events.js';
/**
 * @summary File inputs let users choose files with a native picker or drop them on a target. Both paths apply the
 *  same accept, size and count validation and submit files with native forms.
 * @documentation https://peruncs.github.io/webawesome/components/pcs-file-input/
 * @status experimental
 * @since 1.0
 *
 * @dependency wa-button
 * @dependency wa-icon
 *
 * @slot label - The file input's label. Alternatively, use the `label` attribute.
 * @slot hint - Text that describes the input. Alternatively, use the `hint` attribute.
 * @slot dropzone - Custom content shown inside the drop target instead of the default drop text.
 *
 * @event blur - Emitted when the control loses focus.
 * @event change - Emitted when the selection is committed by the user.
 * @event focus - Emitted when the control gains focus.
 * @event input - Emitted when the selection is changed by the user.
 * @event wa-clear - Emitted when the clear button is activated.
 * @event wa-invalid - Emitted when the form control has been checked for validity and its constraints aren't satisfied.
 * @event {{ rejected: PcsFileRejection[] }} wa-pcs-file-reject - Emitted once per selection when files fail the type, size
 *  or count check. Each rejection has the `file` and a `reason`: `type`, `size` or `count`.
 *
 * @csspart form-control - The form control wrapper.
 * @csspart form-control-label - The label.
 * @csspart form-control-input - The wrapper around the drop target and error text.
 * @csspart dropzone - The clickable and droppable area.
 * @csspart button - The `<wa-button>` that opens the native file picker.
 * @csspart summary - The text summary of accepted files.
 * @csspart clear-button - The `<wa-button>` that clears the selection.
 * @csspart hint - The hint's wrapper.
 * @csspart error - The localized validation or rejection message.
 *
 * @cssstate blank - No file is selected.
 */
declare const reactWrapper: import("@lit/react").ReactWebComponent<Component, {
    onWaClear: EventName<WaClearEvent>;
    onWaInvalid: EventName<WaInvalidEvent>;
    onWaPcsFileReject: EventName<WaPcsFileRejectEvent>;
}>;
export default reactWrapper;
