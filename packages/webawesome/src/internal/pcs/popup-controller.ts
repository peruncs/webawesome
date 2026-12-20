// The open state of a `wa-pcs-*` element with a popup: show and hide events, outside presses, focus and Escape.

import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { WaHideEvent } from '../../events/hide.js';
import { WaShowEvent } from '../../events/show.js';
import { isTopDismissible, registerDismissible, unregisterDismissible } from '../dismissible-stack.js';

type PopupHost = ReactiveControllerHost & HTMLElement & { open: boolean };

export interface PopupOptions {
  /** False while the popup must stay closed, for example when the control is disabled. */
  available(): boolean;
  /** Runs after `wa-show`, before the popup is used. */
  opened?(): void;
  /** Runs after the popup closed, also when the element left the page. */
  closed?(): void;
  /** Runs before the popup closes because the user pressed Escape. */
  escaped?(): void;
}

/** True while an input method composes text. Its keys confirm, navigate or cancel the composition. */
export const isComposingKey = (event: KeyboardEvent): boolean =>
  // Safari ends a composition before the key that confirmed it, and marks that key only with the legacy code 229.
  event.isComposing || event.keyCode === 229;

export class PopupController implements ReactiveController {
  /** True between a `wa-show` and a `wa-hide` that were not canceled. */
  isOpen = false;

  private listeners?: AbortController;

  constructor(
    private readonly host: PopupHost,
    private readonly options: PopupOptions,
  ) {
    host.addController(this);
  }

  hostUpdated(): void {
    const { host, options } = this;
    const available = options.available();

    if (!available) {
      host.open = false;
    }

    if (host.open === this.isOpen) {
      return;
    }

    // An unavailable control is never open, so `wa-hide` cannot cancel that close.
    const event = host.open ? new WaShowEvent() : new WaHideEvent(undefined, { cancelable: available });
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

  hostDisconnected(): void {
    if (this.isOpen) {
      this.close();
    }

    this.host.open = false;
  }

  private close(): void {
    this.isOpen = false;
    this.listeners?.abort();
    unregisterDismissible(this.host);
    this.options.closed?.();
  }

  private listen(): void {
    const { host, options } = this;
    this.listeners = new AbortController();
    const { signal } = this.listeners;

    document.addEventListener(
      'pointerdown',
      event => {
        if (!event.composedPath().includes(host)) {
          host.open = false;
        }
      },
      { capture: true, signal },
    );
    document.addEventListener(
      'focusin',
      event => {
        if (!event.composedPath().includes(host)) {
          host.open = false;
        }
      },
      { signal },
    );
    document.addEventListener(
      'keydown',
      event => {
        if (event.key === 'Escape' && !isComposingKey(event) && isTopDismissible(host)) {
          event.preventDefault();
          event.stopPropagation();
          options.escaped?.();
          host.open = false;
          host.focus({ preventScroll: true });
        }
      },
      { signal },
    );
  }
}
