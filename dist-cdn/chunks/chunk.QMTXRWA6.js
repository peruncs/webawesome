/*! Copyright 2026 Fonticons, Inc. - https://webawesome.com/license */
import {
  i
} from "./chunk.TLFIX76K.js";

// src/components/pcs-image-cropper/pcs-image-cropper.styles.ts
var pcs_image_cropper_styles_default = i`
  :host {
    display: flex;
    flex-direction: column;
    gap: var(--wa-space-m);
    color: var(--wa-color-text-normal);
  }

  .viewport {
    display: grid;
    place-items: center;
    min-block-size: 4rem;
  }

  .frame {
    position: relative;
    max-inline-size: 100%;
    overflow: hidden;
    border-radius: var(--wa-border-radius-m);
    background-color: var(--wa-color-neutral-fill-quiet);
    -webkit-user-select: none;
    user-select: none;

    :host([disabled]) & {
      opacity: 0.5;
    }
  }

  .image {
    display: block;
    max-inline-size: 100%;
    max-block-size: 60dvh;
    pointer-events: none;
  }

  /* An image does not mirror in RTL, so the selection is placed from the physical top left corner. */
  .selection {
    position: absolute;
    border: var(--wa-border-width-m) solid var(--wa-color-brand-fill-loud);
    box-shadow: 0 0 0 100vmax color-mix(in oklab, var(--wa-color-overlay-media, black) 55%, transparent);
    cursor: move;
    outline: none;
    touch-action: none;

    :host([disabled]) & {
      cursor: not-allowed;
    }
  }

  .selection:focus-visible {
    outline: var(--wa-focus-ring);
    outline-offset: var(--wa-focus-ring-offset);
  }

  .handle {
    --size: 0.75rem;

    position: absolute;
    right: 0;
    bottom: 0;
    inline-size: var(--size);
    block-size: var(--size);
    border: var(--wa-border-width-s) solid var(--wa-color-surface-default);
    border-radius: var(--wa-border-radius-s);
    background-color: var(--wa-color-brand-fill-loud);
    cursor: inherit;

    :host(:not([disabled])) & {
      cursor: nwse-resize;
    }
  }

  .error {
    margin: 0;
    color: var(--wa-color-danger-on-quiet);
    font-size: var(--wa-font-size-smaller);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: var(--wa-space-xs);
  }

  @media (pointer: coarse) {
    .handle {
      --size: 1.5rem;
    }
  }

  @media (forced-colors: active) {
    .selection {
      border-color: Highlight;
    }

    .handle {
      background-color: Highlight;
      border-color: CanvasText;
    }
  }
`;

export {
  pcs_image_cropper_styles_default
};
