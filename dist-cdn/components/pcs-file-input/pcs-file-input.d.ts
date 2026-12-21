import { type PropertyValues } from 'lit';
import { WebAwesomeFormAssociatedElement } from '../../internal/webawesome-form-associated-element.js';
import '../button/button.js';
import '../icon/icon.js';
declare const WaPcsFileInput_base: typeof import("../../internal/pcs/localized.js").PcsLocalizedFormElement;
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
export default class WaPcsFileInput extends WaPcsFileInput_base {
    static css: import("lit").CSSResult[];
    static shadowRootOptions: {
        delegatesFocus: boolean;
        clonable?: boolean;
        customElementRegistry?: CustomElementRegistry;
        mode: ShadowRootMode;
        serializable?: boolean;
        slotAssignment?: SlotAssignmentMode;
    };
    static get validators(): import("../../internal/webawesome-form-associated-element.js").Validator<WebAwesomeFormAssociatedElement>[];
    private readonly hasSlotController;
    private nativeInput;
    private browseButton;
    private selection;
    private rejected;
    private dragging;
    /** The input's label. If you need to display HTML, use the `label` slot instead. */
    label: string;
    /** The input's hint. If you need to display HTML, use the `hint` slot instead. */
    hint: string;
    /** The input's size. */
    size: 'xs' | 's' | 'm' | 'l' | 'xl';
    /** Comma-separated list of accepted extensions or MIME types, e.g. `image/*,.pdf`. */
    accept: string;
    /** Allows more than one file to be selected at a time. */
    multiple: boolean;
    /** The maximum number of accepted files per selection. Omitted or non-positive means unbounded. */
    maxFiles?: number;
    /** The maximum size of one file in bytes. Omitted or non-positive means unbounded. */
    maxFileSize?: number;
    /** Adds a clear button when files are selected. */
    withClear: boolean;
    /** Makes the field required. */
    required: boolean;
    /**
     * Only required for SSR. Set to `true` if you're slotting in a `label` element so the server-rendered markup includes
     * the label before the component hydrates on the client.
     */
    withLabel: boolean;
    /**
     * Only required for SSR. Set to `true` if you're slotting in a `hint` element so the server-rendered markup includes
     * the hint before the component hydrates on the client.
     */
    withHint: boolean;
    /**
     * @internal Takes over picked and dropped files for a composing element, which then validates, stores and reports
     * them itself. The input keeps no selection and emits no selection events.
     */
    selectionHandler?: (files: readonly File[]) => void;
    /** The current selection. Read-only and frozen; change it with user input, `pick()` or `clear()`. */
    get files(): readonly File[];
    /** @internal The value that the form-associated base class submits. */
    get value(): readonly File[];
    /** @internal Read by the required check. */
    get hasValue(): boolean;
    disconnectedCallback(): void;
    protected willUpdate(changedProperties: PropertyValues<this>): void;
    /** @internal Submits one `File` in single mode and repeated named `File` entries in multiple mode. */
    protected updateFormValue(files: readonly File[]): void;
    formResetCallback(): void;
    /** @internal */
    formStateRestoreCallback(restored: string | File | FormData | null): void;
    /** Opens the native file picker. Does nothing when the control is disabled. */
    pick(): void;
    /** Clears the selection and its messages without emitting events. */
    clear(): void;
    /** Sets focus on the button that opens the picker. */
    focus(options?: FocusOptions): void;
    /** Removes focus from the button that opens the picker. */
    blur(): void;
    /** Updates the selection, the form value and the validity together, so every listener reads the final state. */
    private setSelection;
    private emitCommit;
    private rejectionMessage;
    private processFiles;
    private handleDropzoneClick;
    private handleNativeChange;
    private handleDrag;
    private handleDragLeave;
    private handleDrop;
    private handleClearClick;
    render(): import("lit-html").TemplateResult<1>;
}
declare global {
    interface HTMLElementTagNameMap {
        'wa-pcs-file-input': WaPcsFileInput;
    }
}
export {};
