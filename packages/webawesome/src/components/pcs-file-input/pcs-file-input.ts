// cspell:ignore Perun

import { html } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { WaClearEvent } from '../../events/clear.js';
import { WaPcsFileRejectEvent } from '../../events/pcs-file-reject.js';
import { pcsLabelsConverter, samePcsLabels, sanitizePcsLabels, type PcsLabels } from '../../internal/pcs/labels.js';
import { HasSlotController } from '../../internal/slot.js';
import type { Validator } from '../../internal/webawesome-form-associated-element.js';
import { WebAwesomeFormAssociatedElement } from '../../internal/webawesome-form-associated-element.js';
import formControlStyles from '../../styles/component/form-control.styles.js';
import { getPcsDefaultLabels, PcsLocalizeController, setPcsDefaultLabels } from '../../utilities/pcs-localize.js';
import { validatePcsFiles, type PcsFileRejection } from '../../utilities/pcs-upload.js';
import styles from './pcs-file-input.styles.js';

/**
 * @summary File inputs let users choose files with a native picker or drop them on a target. Both paths apply the
 *  same accept, size and count validation and submit files with native forms.
 * @documentation https://peruncs.github.io/webawesome/components/pcs-file-input/
 * @status experimental
 * @since 1.0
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
 * @event wa-pcs-file-reject - Emitted once per picker or drop batch when files fail type, size or count validation.
 *
 * @csspart form-control - The form control wrapper.
 * @csspart form-control-label - The label.
 * @csspart form-control-input - The wrapper around the drop target and error text.
 * @csspart dropzone - The clickable and droppable area.
 * @csspart button - The button that opens the native file picker.
 * @csspart summary - The text summary of accepted files.
 * @csspart clear-button - The button that clears the selection.
 * @csspart hint - The hint's wrapper.
 * @csspart error - The localized validation or rejection message.
 *
 * @cssstate disabled - Applied when the form control is disabled.
 * @cssstate required - Applied when the form control is required.
 * @cssstate valid - Applied when the form control passes validation.
 * @cssstate invalid - Applied when the form control fails validation.
 * @cssstate user-valid - Applied when the form control passes validation after user interaction.
 * @cssstate user-invalid - Applied when the form control fails validation after user interaction.
 */
@customElement('wa-pcs-file-input')
export default class WaPcsFileInput extends WebAwesomeFormAssociatedElement {
  static css = [formControlStyles, styles];

  static shadowRootOptions = { ...WebAwesomeFormAssociatedElement.shadowRootOptions, delegatesFocus: true };

  static get defaultLabels(): PcsLabels {
    return getPcsDefaultLabels(WaPcsFileInput);
  }

  static set defaultLabels(value: unknown) {
    setPcsDefaultLabels(WaPcsFileInput, value);
  }

  private readonly hasSlotController = new HasSlotController(this, 'label', 'hint');
  private readonly localize = new PcsLocalizeController(this);

  @query('.native') private nativeInput!: HTMLInputElement;
  @query('.browse') private browseButton!: HTMLButtonElement;

  /** The input's label. If you need to display HTML, use the `label` slot instead. */
  @property() label = '';

  /** The input's hint. If you need to display HTML, use the `hint` slot instead. */
  @property() hint = '';

  /** Comma-separated list of accepted extensions or MIME types, e.g. `image/*,.pdf`. */
  @property() accept = '';

  /** Allows more than one file to be selected at a time. */
  @property({ type: Boolean, reflect: true }) multiple = false;

  /** The maximum number of accepted files per selection. Omitted or non-positive means unbounded. */
  @property({ attribute: 'max-files', type: Number }) maxFiles?: number;

  /** The maximum size of one file in bytes. Omitted or non-positive means unbounded. */
  @property({ attribute: 'max-file-size', type: Number }) maxFileSize?: number;

  /** @internal Remaining queue capacity supplied by a composing uploader. Property only. */
  @property({ attribute: false }) capacity?: number;

  /** @internal Live capacity resolver called at selection time by a composing uploader. Property only. */
  @property({ attribute: false }) getCapacity?: () => number;

  /** Adds a clear button when files are selected. */
  @property({ attribute: 'with-clear', type: Boolean }) withClear = false;

  /** Makes the field required. */
  @property({ type: Boolean, reflect: true }) required = false;

  private _labelsOverride: PcsLabels = {};

  /** PerunCS label overrides, as a property or a JSON attribute. Invalid entries are ignored. */
  @property({ attribute: 'labels', converter: pcsLabelsConverter })
  // @ts-expect-error PerunCS label overrides replace the base ElementInternals label list on this element.
  get labels(): PcsLabels {
    return this._labelsOverride;
  }
  // @ts-expect-error The base class only declares a getter for ElementInternals.labels.
  set labels(value: PcsLabels) {
    const next = sanitizePcsLabels(value);

    if (!samePcsLabels(this._labelsOverride, next)) {
      this._labelsOverride = next;
    }
  }

  /** @internal Form value mirror read by the form-associated base class. */
  @state() private value: File[] = [];

  @state() private _files: File[] = [];
  @state() private _rejected: PcsFileRejection[] = [];
  @state() private _dragging = false;
  @state() private _announcement = '';

  /** @internal Validates the required state with the current localized message. */
  validators: Validator[] = [
    {
      checkValidity: el => {
        const input = el as unknown as WaPcsFileInput;

        if (input.required && input._files.length === 0) {
          return {
            isValid: false,
            message: input.localize.term('required'),
            invalidKeys: ['valueMissing' as const],
          };
        }

        return { isValid: true, message: '', invalidKeys: [] };
      },
    },
  ];

  /** The current selection. Read-only; change it with user input, `pick()` or `clear()`. */
  get files(): readonly File[] {
    return Object.freeze([...this._files]);
  }

  override connectedCallback() {
    super.connectedCallback();
    this._files = this.value ? [...this.value] : [];
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    this._dragging = false;
  }

  /** @internal Submits one `File` in single mode and repeated named `File` entries in multiple mode. */
  protected override updateFormValue(value: unknown) {
    const files = Array.isArray(value) ? (value as File[]) : value instanceof File ? [value] : [];

    if (files.length === 0) {
      this.setValue(null);

      return;
    }

    if (this.multiple) {
      if (!this.name) {
        this.setValue(null);

        return;
      }

      const formData = new FormData();

      for (const file of files) {
        formData.append(this.name, file, file.name);
      }

      this.setValue(formData, formData);

      return;
    }

    this.setValue(files[0], files[0]);
  }

  override formResetCallback() {
    this.clearSilently();
    super.formResetCallback();
  }

  override formStateRestoreCallback(state: string | File | FormData | null, reason: 'autocomplete' | 'restore') {
    const files: File[] = [];

    if (typeof File !== 'undefined') {
      if (state instanceof File) {
        files.push(state);
      } else if (typeof FormData !== 'undefined' && state instanceof FormData) {
        for (const value of state.getAll(this.name ?? '')) {
          if (value instanceof File) {
            files.push(value);
          }
        }
      }
    }

    this._files = files;
    this.value = [...files];
    this._rejected = [];
    this._announcement = '';

    if (reason === 'restore') {
      this.resetValidity();
    }

    this.updateValidity();
    this.requestUpdate();
  }

  /** Opens the native file picker. Does nothing when the control is disabled. */
  pick() {
    if (this.disabled) {
      return;
    }

    this.nativeInput?.click();
  }

  /** Clears the selection silently, without emitting user events. */
  clear() {
    this.clearSilently();
  }

  /** Sets focus on the drop target's button. */
  focus(options?: FocusOptions) {
    this.browseButton?.focus(options);
  }

  /** Removes focus from the drop target's button. */
  blur() {
    this.browseButton?.blur();
  }

  private clearSilently() {
    const hadSomething = this._files.length > 0 || this._rejected.length > 0 || this._announcement !== '';

    this._files = [];
    this._rejected = [];
    this._announcement = '';
    this._dragging = false;

    if (this.value.length > 0 || hadSomething) {
      this.value = [];
    }

    this.requestUpdate();
    this.updateValidity();
  }

  private rejectionMessage(rejected: PcsFileRejection[] = this._rejected): string {
    if (rejected.length === 0) {
      return '';
    }

    const reasons = new Set(rejected.map(entry => entry.reason));
    const messages: string[] = [];

    if (reasons.has('type')) {
      messages.push(this.localize.term('fileTypeNotAllowed'));
    }

    if (reasons.has('size')) {
      messages.push(this.localize.term('fileTooLarge'));
    }

    if (reasons.has('count')) {
      messages.push(this.localize.term('tooManyFiles'));
    }

    return messages.join(' ');
  }

  private emitCommit() {
    this.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true }));
    this.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
  }

  private processFiles(inputFiles: File[]): boolean {
    if (this.disabled || inputFiles.length === 0) {
      return false;
    }

    const resolvedCapacity = typeof this.getCapacity === 'function' ? this.getCapacity() : this.capacity;
    const { accepted, rejected } = validatePcsFiles(inputFiles, {
      accept: this.accept,
      maxFiles: this.maxFiles,
      maxFileSize: this.maxFileSize,
      multiple: this.multiple,
      ...(typeof resolvedCapacity === 'number' ? { capacity: resolvedCapacity } : {}),
    });

    if (rejected.length > 0) {
      this._rejected = rejected;
      this._announcement = this.rejectionMessage(rejected);
      this.dispatchEvent(new WaPcsFileRejectEvent({ rejected }));
    } else {
      this._rejected = [];
    }

    if (accepted.length === 0) {
      this.requestUpdate();

      return false;
    }

    this.hasInteracted = true;
    this._dragging = false;
    this._files = accepted.slice();
    this.value = [...accepted];
    this._announcement = rejected.length > 0 ? this.rejectionMessage(rejected) : '';
    this.emitCommit();
    this.updateValidity();
    this.requestUpdate();

    return true;
  }

  private handleLabelClick = () => {
    this.focus();
  };

  private handleBrowseClick = (event: Event) => {
    event.stopPropagation();
    this.pick();
  };

  private handleDropzoneClick = (event: Event) => {
    const target = event.target as HTMLElement | null;

    if (event.target === event.currentTarget || target?.classList.contains('drop-text')) {
      this.pick();
    }
  };

  private handleNativeChange = () => {
    const input = this.nativeInput;

    if (!input) {
      return;
    }

    const chosen = input.files ? Array.from(input.files) : [];

    // Reset so choosing the same file again fires another change event.
    input.value = '';
    this.processFiles(chosen);
  };

  private handleDragEnter = (event: DragEvent) => {
    if (this.disabled) {
      return;
    }

    event.preventDefault();
    this._dragging = true;
  };

  private handleDragOver = (event: DragEvent) => {
    if (this.disabled) {
      return;
    }

    event.preventDefault();

    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'copy';
    }

    this._dragging = true;
  };

  private handleDragLeave = (event: DragEvent) => {
    if (this.disabled) {
      return;
    }

    const related = event.relatedTarget as Node | null;

    if (!related || !(event.currentTarget as HTMLElement).contains(related)) {
      this._dragging = false;
    }
  };

  private handleDrop = (event: DragEvent) => {
    event.preventDefault();
    this._dragging = false;

    if (this.disabled) {
      return;
    }

    const dropped = event.dataTransfer?.files ? Array.from(event.dataTransfer.files) : [];

    if (dropped.length > 0) {
      this.processFiles(dropped);
    }
  };

  private handleClearClick = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();

    if (this._files.length === 0) {
      return;
    }

    this.clearSilently();
    this.hasInteracted = true;
    this.browseButton?.focus({ preventScroll: true });

    this.updateComplete.then(() => {
      this.dispatchEvent(new WaClearEvent());
      this.emitCommit();
    });
  };

  render() {
    const hasLabelSlot = this.hasSlotController.test('label');
    const hasHintSlot = this.hasSlotController.test('hint');
    const hasLabel = this.label ? true : Boolean(hasLabelSlot);
    const hasHint = this.hint ? true : Boolean(hasHintSlot);
    const errorText = this.rejectionMessage();
    const summary = this._files.map(file => file.name).join(', ');
    const showClear = this.withClear && !this.disabled && this._files.length > 0;
    const chooseText = this.localize.term('chooseFiles');
    const dropText = this.localize.term(this.multiple ? 'dropFilesHere' : 'dropFileHere');
    const clearLabel = this.localize.term('clearEntry');
    const dropzoneLabel = hasLabel ? undefined : chooseText;
    const invalid = Boolean(errorText) || (this.required && this._files.length === 0);

    return html`
      <div part="form-control" class="form-control">
        <label
          part="form-control-label"
          class=${classMap({ label: true, 'has-label': hasLabel })}
          aria-hidden=${hasLabel ? 'false' : 'true'}
          @click=${this.handleLabelClick}
        >
          <slot name="label">${this.label}</slot>
        </label>

        <div part="form-control-input" class="form-control-input">
          <input
            class="native"
            type="file"
            tabindex="-1"
            aria-hidden="true"
            ?disabled=${this.disabled}
            ?multiple=${this.multiple}
            accept=${ifDefined(this.accept || undefined)}
            @change=${this.handleNativeChange}
          />

          <div
            part="dropzone"
            class=${classMap({
              dropzone: true,
              dragging: this._dragging,
              disabled: this.disabled,
              invalid,
            })}
            role="group"
            aria-label=${ifDefined(dropzoneLabel)}
            aria-describedby="hint error"
            aria-invalid=${invalid ? 'true' : 'false'}
            aria-disabled=${this.disabled ? 'true' : 'false'}
            @click=${this.handleDropzoneClick}
            @dragenter=${this.handleDragEnter}
            @dragover=${this.handleDragOver}
            @dragleave=${this.handleDragLeave}
            @drop=${this.handleDrop}
          >
            <slot name="dropzone"><span class="drop-text">${dropText}</span></slot>

            <button
              part="button"
              class="browse"
              type="button"
              ?disabled=${this.disabled}
              aria-describedby="hint error"
              @click=${this.handleBrowseClick}
            >
              ${chooseText}
            </button>

            <span part="summary" class="summary" aria-live="off">${summary}</span>

            ${showClear
              ? html`
                  <button
                    part="clear-button"
                    class="clear"
                    type="button"
                    aria-label=${clearLabel}
                    @click=${this.handleClearClick}
                  >
                    ×
                  </button>
                `
              : ''}
          </div>

          <div part="error" id="error" class="error" role=${errorText ? 'alert' : 'presentation'} ?hidden=${!errorText}>
            ${errorText}
          </div>
        </div>

        <slot
          id="hint"
          name="hint"
          part="hint"
          class=${classMap({ 'has-slotted': hasHint })}
          aria-hidden=${hasHint ? 'false' : 'true'}
          >${this.hint}</slot
        >

        <div class="live-region" role="status" aria-live="polite" aria-atomic="true">${this._announcement}</div>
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
