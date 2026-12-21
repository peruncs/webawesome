/*! Copyright 2026 Fonticons, Inc. - https://webawesome.com/license */
import {
  WaShowEvent
} from "./chunk.4ZAKP7NY.js";
import {
  WaHideEvent
} from "./chunk.MS7V3TZI.js";
import {
  isTopDismissible,
  registerDismissible,
  unregisterDismissible
} from "./chunk.3H2FQERJ.js";
import {
  i
} from "./chunk.TLFIX76K.js";

// src/internal/pcs/control.styles.ts
var control_styles_default = i`
  .popup {
    flex: 1 1 auto;
    display: inline-flex;
    inline-size: 100%;
    position: relative;
    vertical-align: middle;

    &::part(popup) {
      z-index: 900;
    }
  }

  .control {
    flex: 1;
    display: flex;
    inline-size: 100%;
    min-inline-size: 0;
    align-items: center;
    min-block-size: var(--wa-form-control-height);
    padding: 0 var(--wa-form-control-padding-inline);
    background-color: var(--wa-form-control-background-color);
    border-color: var(--wa-form-control-border-color);
    border-radius: var(--wa-form-control-border-radius);
    border-style: var(--wa-form-control-border-style);
    border-width: var(--wa-form-control-border-width);
    color: var(--wa-form-control-value-color);
    cursor: text;
    font-family: inherit;
    font-weight: var(--wa-form-control-value-font-weight);
    line-height: var(--wa-form-control-value-line-height);
    transition:
      background-color var(--wa-transition-normal),
      border-color var(--wa-transition-normal),
      outline-color var(--wa-transition-fast);
    transition-timing-function: var(--wa-transition-easing);
    outline: var(--wa-focus-ring-style) var(--wa-focus-ring-width) transparent;
    outline-offset: var(--wa-focus-ring-offset);

    :host(:is(:focus-within, [open]):not(:disabled)) & {
      outline-color: var(--wa-color-focus);
    }

    /* Forced colors show a transparent outline, so every field would look focused. */
    @media (forced-colors: active) {
      :host(:not(:focus-within, [open])) & {
        outline-style: none;
      }
    }

    :host([pill]) & {
      border-radius: var(--wa-border-radius-pill);
    }

    :host([appearance='filled']) & {
      background-color: var(--wa-color-neutral-fill-quiet);
      border-color: var(--wa-color-neutral-fill-quiet);
    }

    :host([appearance='filled-outlined']) & {
      background-color: var(--wa-color-neutral-fill-quiet);
    }

    :host(:disabled) & {
      opacity: 0.5;
      cursor: not-allowed;
    }
  }

  .input {
    flex: 1;
    inline-size: 100%;
    min-inline-size: 0;
    padding: 0;
    margin: 0;
    border: none;
    background: none;
    color: inherit;
    cursor: inherit;
    font: inherit;
    line-height: inherit;
    -webkit-appearance: none;

    &:focus {
      outline: none;
    }

    &::placeholder {
      color: var(--wa-form-control-placeholder-color);
      opacity: 1;
    }
  }
`;

// src/internal/pcs/popup-controller.ts
var isComposingKey = (event) => (
  // Safari ends a composition before the key that confirmed it, and marks that key only with the legacy code 229.
  event.isComposing || event.keyCode === 229
);
var PopupController = class {
  constructor(host, options) {
    this.host = host;
    this.options = options;
    /** True between a `wa-show` and a `wa-hide` that were not canceled. */
    this.isOpen = false;
    host.addController(this);
  }
  hostUpdated() {
    const { host, options } = this;
    const available = options.available();
    if (!available) {
      host.open = false;
    }
    if (host.open === this.isOpen) {
      return;
    }
    const event = host.open ? new WaShowEvent() : new WaHideEvent(void 0, { cancelable: available });
    host.dispatchEvent(event);
    if (event.defaultPrevented) {
      host.open = this.isOpen;
    } else if (this.isOpen) {
      this.close();
    } else {
      this.isOpen = true;
      registerDismissible(host);
      this.listen();
      options.opened?.();
    }
  }
  hostDisconnected() {
    if (this.isOpen) {
      this.close();
    }
    this.host.open = false;
  }
  close() {
    this.isOpen = false;
    this.listeners?.abort();
    unregisterDismissible(this.host);
    this.options.closed?.();
  }
  listen() {
    const { host, options } = this;
    this.listeners = new AbortController();
    const { signal } = this.listeners;
    document.addEventListener(
      "pointerdown",
      (event) => {
        if (!event.composedPath().includes(host)) {
          host.open = false;
        }
      },
      { capture: true, signal }
    );
    document.addEventListener(
      "focusin",
      (event) => {
        if (!event.composedPath().includes(host)) {
          host.open = false;
        }
      },
      { signal }
    );
    document.addEventListener(
      "keydown",
      (event) => {
        if (event.key === "Escape" && !isComposingKey(event) && isTopDismissible(host)) {
          event.preventDefault();
          event.stopPropagation();
          options.escaped?.();
          host.open = false;
          host.focus({ preventScroll: true });
        }
      },
      { signal }
    );
  }
};

export {
  control_styles_default,
  isComposingKey,
  PopupController
};
