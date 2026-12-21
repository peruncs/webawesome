/*! Copyright 2026 Fonticons, Inc. - https://webawesome.com/license */
import {
  i
} from "./chunk.TLFIX76K.js";

// src/components/pcs-date-input/pcs-date-input.styles.ts
var pcs_date_input_styles_default = i`
  .input {
    /* The text stays clickable over the full height of the box. */
    align-self: stretch;

    &[aria-invalid='true'] {
      color: var(--wa-color-danger-on-quiet);
    }
  }

  .panel {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    grid-template-areas:
      'presets body'
      'presets footer';
    /* The content gives the width, because the quick ranges differ by language. 10px is the padding of the popup. */
    max-width: calc(100vw - 20px);
    max-height: var(--auto-size-available-height, 80dvh);
    overflow: auto;
    overscroll-behavior: none;
    background: var(--wa-color-surface-raised);
    color: var(--wa-color-text-normal);
    border: var(--wa-border-width-s) var(--wa-border-style) var(--wa-color-surface-border);
    border-radius: var(--wa-border-radius-m);
    box-shadow: var(--wa-shadow-m);
    font-size: var(--wa-font-size-m);
    line-height: var(--wa-line-height-condensed);
  }

  .body {
    grid-area: body;
    display: flex;
    flex-direction: column;
    gap: var(--wa-space-s);
    padding: var(--wa-space-m);
    min-inline-size: 0;
  }

  /* The time controls and the quick ranges use plain buttons, because wa-button cannot show a pressed state. */
  .step,
  .toggle {
    border: 0;
    border-radius: var(--wa-border-radius-s);
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
    transition: background-color var(--wa-transition-fast);

    &:focus-visible {
      outline: var(--wa-focus-ring);
      outline-offset: calc(var(--wa-focus-ring-offset) * -1);
    }

    @media (hover: hover) {
      &:hover:not(:disabled, [aria-pressed='true']) {
        background: var(--wa-color-neutral-fill-normal);
      }
    }

    &:disabled {
      cursor: not-allowed;
      opacity: 0.5;
    }
  }

  .toggle {
    padding: var(--wa-space-xs) var(--wa-space-s);

    &[aria-pressed='true'] {
      background: var(--wa-color-brand-fill-quiet);
      color: var(--wa-color-brand-on-quiet);
      font-weight: var(--wa-font-weight-semibold);
    }
  }

  .presets {
    grid-area: presets;
    display: flex;
    flex-direction: column;
    gap: var(--wa-space-3xs);
    padding: var(--wa-space-m) var(--wa-space-s);
    min-inline-size: 9.5em;
    background: var(--wa-color-neutral-fill-quiet);
    border-inline-end: var(--wa-border-width-s) var(--wa-border-style) var(--wa-color-surface-border);
  }

  .preset {
    text-align: start;
    white-space: nowrap;
  }

  .time {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--wa-space-s);
    padding-block-start: var(--wa-space-s);
    border-block-start: var(--wa-border-width-s) var(--wa-border-style) var(--wa-color-surface-border);
  }

  .time-label {
    display: inline-flex;
    align-items: center;
    gap: var(--wa-space-xs);
    margin-inline-end: auto;
    color: var(--wa-color-text-quiet);
  }

  .time-field {
    display: inline-flex;
    align-items: center;
    padding-inline: var(--wa-space-3xs);
    background: var(--wa-form-control-background-color);
    border: var(--wa-form-control-border-width) var(--wa-form-control-border-style) var(--wa-form-control-border-color);
    border-radius: var(--wa-form-control-border-radius);

    &:focus-within {
      outline: var(--wa-focus-ring);
      outline-offset: var(--wa-focus-ring-offset);
    }

    input {
      inline-size: 2.25em;
      padding: var(--wa-space-xs) 0;
      border: 0;
      outline: none;
      background: transparent;
      color: var(--wa-form-control-value-color);
      font: inherit;
      font-variant-numeric: tabular-nums;
      text-align: center;
      -webkit-appearance: none;
    }
  }

  .step {
    display: inline-grid;
    place-items: center;
    inline-size: 1.75em;
    block-size: 1.75em;
    padding: 0;
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-smaller);
  }

  .period {
    display: inline-flex;
    gap: var(--wa-space-3xs);
  }

  .footer {
    grid-area: footer;
    position: sticky;
    inset-block-end: 0;
    display: flex;
    gap: var(--wa-space-xs);
    padding: 0 var(--wa-space-m) var(--wa-space-s);
    background: var(--wa-color-surface-raised);
  }

  .space {
    flex: 1;
  }

  /* With one month the quick ranges are above the calendar. The component decides, so both change together. */
  .panel.stacked {
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas:
      'presets'
      'body'
      'footer';

    .presets {
      flex-flow: row wrap;
      padding: var(--wa-space-s);
      border-inline-end: 0;
      border-block-end: var(--wa-border-width-s) var(--wa-border-style) var(--wa-color-surface-border);
    }
  }

  @media (pointer: coarse) {
    .toggle,
    .step {
      min-block-size: max(2.75em, 2.75rem);
      min-inline-size: max(2.75em, 2.75rem);
    }
  }

  @media (forced-colors: active) {
    .toggle[aria-pressed='true'] {
      forced-color-adjust: none;
      background: Highlight;
      color: HighlightText;
    }
  }
`;

export {
  pcs_date_input_styles_default
};
