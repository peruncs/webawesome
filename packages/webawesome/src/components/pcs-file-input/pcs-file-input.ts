// cspell:ignore Perun

import { html, isServer, nothing, type PropertyValues } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { WaClearEvent } from '../../events/clear.js';
import { WaPcsFileRejectEvent } from '../../events/pcs-file-reject.js';
import { announce } from '../../internal/live-announcer.js';
import { rejectionTerms, validatePcsFiles, type PcsFileRejection } from '../../internal/pcs/file-selection.js';
import { PcsLocalized } from '../../internal/pcs/localized.js';
import { isFile } from '../../internal/pcs/prepared-part.js';
import { pcsRequiredValidator } from '../../internal/pcs/required-validator.js';
import { HasSlotController } from '../../internal/slot.js';
import { WebAwesomeFormAssociatedElement } from '../../internal/webawesome-form-associated-element.js';
import formControlStyles from '../../styles/component/form-control.styles.js';
import sizeStyles from '../../styles/component/size.styles.js';
import '../button/button.js';
import type WaButton from '../button/button.js';
import '../icon/icon.js';
import styles from './pcs-file-input.styles.js';

/** True for an element that handles a click by itself, so the drop target must not open the picker. */
const handlesClick = (node: EventTarget) =>
  node instanceof Element &&
  ((node as HTMLElement).tabIndex >= 0 || node.shadowRoot?.delegatesFocus || node.matches('label, [data-no-pick]'));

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
@customElement('wa-pcs-file-input')
export default class WaPcsFileInput extends PcsLocalized(WebAwesomeFormAssociatedElement) {
  static css = [formControlStyles, sizeStyles, styles];

  static shadowRootOptions = { ...WebAwesomeFormAssociatedElement.shadowRootOptions, delegatesFocus: true };

  static get validators() {
    return [...super.validators, pcsRequiredValidator()];
  }

  private readonly hasSlotController = new HasSlotController(this, 'label', 'hint');

  @query('input') private nativeInput!: HTMLInputElement;
  @query('.browse') private browseButton!: WaButton;

  @state() private selection: readonly File[] = Object.freeze([]);
  @state() private rejected: readonly PcsFileRejection[] = [];
  @state() private dragging = false;

  /** The input's label. If you need to display HTML, use the `label` slot instead. */
  @property() label = '';

  /** The input's hint. If you need to display HTML, use the `hint` slot instead. */
  @property() hint = '';

  /** The input's size. */
  @property({ reflect: true }) size: 'xs' | 's' | 'm' | 'l' | 'xl' = 'm';

  /** Comma-separated list of accepted extensions or MIME types, e.g. `image/*,.pdf`. */
  @property() accept = '';

  /** Allows more than one file to be selected at a time. */
  @property({ type: Boolean, reflect: true }) multiple = false;

  /** The maximum number of accepted files per selection. Omitted or non-positive means unbounded. */
  @property({ attribute: 'max-files', type: Number }) maxFiles?: number;

  /** The maximum size of one file in bytes. Omitted or non-positive means unbounded. */
  @property({ attribute: 'max-file-size', type: Number }) maxFileSize?: number;

  /** Adds a clear button when files are selected. */
  @property({ attribute: 'with-clear', type: Boolean }) withClear = false;

  /** Makes the field required. */
  @property({ type: Boolean, reflect: true }) required = false;

  /**
   * Only required for SSR. Set to `true` if you're slotting in a `label` element so the server-rendered markup includes
   * the label before the component hydrates on the client.
   */
  @property({ attribute: 'with-label', type: Boolean }) withLabel = false;

  /**
   * Only required for SSR. Set to `true` if you're slotting in a `hint` element so the server-rendered markup includes
   * the hint before the component hydrates on the client.
   */
  @property({ attribute: 'with-hint', type: Boolean }) withHint = false;

  /**
   * @internal Takes over picked and dropped files for a composing element, which then validates, stores and reports
   * them itself. The input keeps no selection and emits no selection events.
   */
  @property({ attribute: false }) selectionHandler?: (files: readonly File[]) => void;

  /** The current selection. Read-only and frozen; change it with user input, `pick()` or `clear()`. */
  get files(): readonly File[] {
    return this.selection;
  }

  /** @internal The value that the form-associated base class submits. */
  get value(): readonly File[] {
    return this.selection;
  }

  /** @internal Read by the required check. */
  get hasValue(): boolean {
    return this.selection.length > 0;
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    this.dragging = false;
  }

  protected override willUpdate(changedProperties: PropertyValues<this>) {
    if (!isServer && (changedProperties.has('multiple') || changedProperties.has('name'))) {
      this.setSelection(this.multiple ? this.selection : this.selection.slice(0, 1));
    }

    super.willUpdate(changedProperties);
    this.customStates.set('blank', !this.hasValue);
  }

  /** @internal Submits one `File` in single mode and repeated named `File` entries in multiple mode. */
  protected override updateFormValue(files: readonly File[]) {
    let value: File | FormData | null = files[0] ?? null;

    if (value && this.multiple && this.name) {
      value = new FormData();

      for (const file of files) {
        value.append(this.name, file);
      }
    }

    this.setValue(value, value);
  }

  override formResetCallback() {
    this.clear();
    super.formResetCallback();
  }

  /** @internal */
  override formStateRestoreCallback(restored: string | File | FormData | null) {
    const entries = restored instanceof FormData ? restored.getAll(this.name ?? '') : [restored];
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
  override focus(options?: FocusOptions) {
    this.browseButton?.focus(options);
  }

  /** Removes focus from the button that opens the picker. */
  override blur() {
    this.browseButton?.blur();
  }

  /** Updates the selection, the form value and the validity together, so every listener reads the final state. */
  private setSelection(files: readonly File[]) {
    this.selection = Object.freeze([...files]);
    this.updateFormValue(this.selection);
    this.updateValidity();
  }

  private emitCommit() {
    this.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true }));
    this.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
  }

  private rejectionMessage() {
    return rejectionTerms(this.rejected)
      .map(term => this.localize.term(term))
      .join(' ');
  }

  private processFiles(files: FileList | null | undefined) {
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
    announce([this.rejectionMessage(), ...accepted.map(file => file.name)].filter(Boolean).join(' '));

    if (rejected.length) {
      this.dispatchEvent(new WaPcsFileRejectEvent({ rejected: [...rejected] }));
    }

    // A reject listener may have cleared the selection; do not report a selection that is gone.
    if (accepted.length && this.selection === committed) {
      this.emitCommit();
    }
  }

  private handleDropzoneClick = (event: Event) => {
    const path = event.composedPath();

    // Only the path inside the drop target counts. A focusable ancestor is a container, not a control in the target.
    if (!path.slice(0, path.indexOf(event.currentTarget!)).some(handlesClick)) {
      this.pick();
    }
  };

  private handleNativeChange = () => {
    this.processFiles(this.nativeInput.files);
    // Reset so choosing the same file again fires another change event.
    this.nativeInput.value = '';
  };

  private handleDrag = (event: DragEvent) => {
    // A disabled target also prevents the default, otherwise the browser leaves the page to open the dropped file.
    event.preventDefault();
    this.dragging = !this.disabled;

    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = this.disabled ? 'none' : 'copy';
    }
  };

  private handleDragLeave = (event: DragEvent) => {
    if (!(event.currentTarget as Element).contains(event.relatedTarget as Node | null)) {
      this.dragging = false;
    }
  };

  private handleDrop = (event: DragEvent) => {
    event.preventDefault();
    this.dragging = false;
    this.processFiles(event.dataTransfer?.files);
  };

  private handleClearClick = () => {
    // The clear button goes away with the selection, so move focus first.
    this.focus({ preventScroll: true });
    this.clear();
    this.dispatchEvent(new WaClearEvent());
    this.emitCommit();
  };

  render() {
    const hasLabel = Boolean(this.label) || this.hasSlotController.test('label', 'withLabel');
    const hasHint = Boolean(this.hint) || this.hasSlotController.test('hint', 'withHint');
    const validationText = this.hasInteracted && !this.validity.valid ? this.validationMessage : '';
    const errorText = [this.rejectionMessage(), validationText].filter(Boolean).join(' ');
    const chooseText = this.localize.term('chooseFiles');

    return html`
      <div part="form-control" class="form-control">
        <label
          part="form-control-label"
          id="label"
          class=${classMap({ label: true, 'has-label': hasLabel })}
          aria-hidden=${hasLabel ? 'false' : 'true'}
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
            accept=${ifDefined(this.accept || undefined)}
            @input=${(event: Event) => event.stopPropagation()}
            @change=${this.handleNativeChange}
          />

          <div
            part="dropzone"
            class=${classMap({ dropzone: true, dragging: this.dragging })}
            role="group"
            aria-label=${ifDefined(hasLabel ? undefined : chooseText)}
            aria-labelledby=${ifDefined(hasLabel ? 'label' : undefined)}
            aria-describedby="hint error"
            aria-disabled=${this.disabled ? 'true' : 'false'}
            @click=${this.handleDropzoneClick}
            @dragenter=${this.handleDrag}
            @dragover=${this.handleDrag}
            @dragleave=${this.handleDragLeave}
            @drop=${this.handleDrop}
          >
            <slot name="dropzone">
              <span class="drop-text">${this.localize.term(this.multiple ? 'dropFilesHere' : 'dropFileHere')}</span>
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

            <span part="summary" class="summary">${this.selection.map(file => file.name).join(', ')}</span>

            ${this.withClear && !this.disabled && this.hasValue
              ? html`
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
                      label=${this.localize.term('clearEntry')}
                    ></wa-icon>
                  </wa-button>
                `
              : nothing}
          </div>

          <div part="error" id="error" class="error" ?hidden=${!errorText}>${errorText}</div>
        </div>

        <slot
          id="hint"
          name="hint"
          part="hint"
          class=${classMap({ 'has-slotted': hasHint })}
          aria-hidden=${hasHint ? 'false' : 'true'}
          >${this.hint}</slot
        >
      </div>
    `;
  }
}

// The form-associated base calls updateValidity() in firstUpdated(), which requests another update.
WaPcsFileInput.disableWarning?.('change-in-update');

declare global {
  interface HTMLElementTagNameMap {
    'wa-pcs-file-input': WaPcsFileInput;
  }
}
