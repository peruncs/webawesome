/*! Copyright 2026 Fonticons, Inc. - https://webawesome.com/license */
import {
  i
} from "./chunk.TLFIX76K.js";

// src/components/pcs-file-input/pcs-file-input.styles.ts
var pcs_file_input_styles_default = i`
  .dropzone {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--wa-space-s);
    min-block-size: var(--wa-form-control-height);
    padding: var(--wa-form-control-padding-block) var(--wa-form-control-padding-inline);
    border: var(--wa-form-control-border-width) dashed var(--wa-form-control-border-color);
    border-radius: var(--wa-form-control-border-radius);
    background-color: var(--wa-form-control-background-color);
    color: var(--wa-form-control-value-color);
    font-weight: var(--wa-form-control-value-font-weight);
    line-height: var(--wa-form-control-value-line-height);
    cursor: pointer;
    transition:
      background-color var(--wa-transition-normal),
      border-color var(--wa-transition-normal);
    transition-timing-function: var(--wa-transition-easing);

    &.dragging {
      border-color: var(--wa-color-brand-fill-loud);
      background-color: var(--wa-color-brand-fill-quiet);
    }

    :host(:disabled) & {
      cursor: not-allowed;
    }
  }

  /* The buttons fade by themselves. */
  :host(:disabled) :is(.drop-text, .summary) {
    opacity: 0.5;
  }

  .drop-text {
    flex: 1 1 10em;
    min-inline-size: 0;
    color: var(--wa-color-text-quiet);
  }

  .summary {
    flex: 1 1 8em;
    min-inline-size: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;

    &:empty {
      display: none;
    }
  }

  .error {
    margin-block-start: 0.5em;
    color: var(--wa-color-danger-on-quiet);
    font-size: var(--wa-font-size-smaller);
    line-height: var(--wa-form-control-hint-line-height);
  }

  @media (prefers-reduced-motion: reduce) {
    .dropzone {
      transition: none;
    }
  }

  @media (forced-colors: active) {
    .dropzone.dragging {
      outline: dashed 2px Highlight;
      outline-offset: 2px;
    }
  }
`;

export {
  pcs_file_input_styles_default
};
