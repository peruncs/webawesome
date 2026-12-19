import { css } from 'lit';

export default css`
  :host {
    --pcs-panel-radius: var(--wa-border-radius-m);
    --pcs-band: color-mix(in oklab, var(--wa-color-brand-fill-loud) 16%, transparent);
  }

  [hidden] {
    display: none !important;
  }

  .live {
    position: absolute;
    inline-size: 1px;
    block-size: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  /* ---- control ---------------------------------------------------------------------------- */

  .control {
    display: flex;
    align-items: stretch;
    justify-content: start;
    position: relative;
    min-inline-size: 0;
    width: 100%;
    height: var(--wa-form-control-height);
    border-color: var(--wa-form-control-border-color);
    border-radius: var(--wa-form-control-border-radius);
    border-style: var(--wa-form-control-border-style);
    border-width: var(--wa-form-control-border-width);
    background-color: var(--wa-form-control-background-color);
    color: var(--wa-form-control-value-color);
    font-family: inherit;
    font-weight: var(--wa-form-control-value-font-weight);
    line-height: var(--wa-form-control-value-line-height);
    vertical-align: middle;
    transition:
      background-color var(--wa-transition-normal),
      border-color var(--wa-transition-normal),
      outline-color var(--wa-transition-fast);
    transition-timing-function: var(--wa-transition-easing);
    outline: var(--wa-focus-ring-style) var(--wa-focus-ring-width) transparent;
    outline-offset: var(--wa-focus-ring-offset);

    &:has(input:focus),
    &.open {
      outline-color: var(--wa-color-focus);
    }

    &:has(:disabled),
    &.disabled {
      cursor: not-allowed;
      opacity: 0.5;
    }
  }

  :host([appearance='outlined']) .control {
    background-color: var(--wa-form-control-background-color);
    border-color: var(--wa-form-control-border-color);
  }

  :host([appearance='filled']) .control {
    background-color: var(--wa-color-neutral-fill-quiet);
    border-color: var(--wa-color-neutral-fill-quiet);
  }

  :host([appearance='filled-outlined']) .control {
    background-color: var(--wa-color-neutral-fill-quiet);
    border-color: var(--wa-form-control-border-color);
  }

  :host([pill]) .control {
    border-radius: var(--wa-border-radius-pill);
  }

  .display-input {
    flex: 1 1 auto;
    min-width: 0;
    height: 100%;
    padding: 0 var(--wa-form-control-padding-inline);
    border: none;
    outline: none;
    box-shadow: none;
    margin: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: inherit;
    -webkit-appearance: none;

    &::placeholder {
      color: var(--wa-form-control-placeholder-color);
      opacity: 1;
    }

    &:focus {
      outline: none;
    }

    &:disabled {
      cursor: not-allowed;
    }

    &[aria-invalid='true'] {
      color: var(--wa-color-danger-on-quiet, var(--wa-form-control-value-color));
    }
  }

  .start,
  .end {
    display: inline-flex;
    flex: 0 0 auto;
    align-items: center;
    cursor: default;
  }

  .start::slotted(*) {
    margin-inline-start: var(--wa-form-control-padding-inline);
  }

  .end::slotted(*) {
    margin-inline-end: var(--wa-form-control-padding-inline);
  }

  .icon-button {
    display: inline-flex;
    align-self: center;
    align-items: center;
    justify-content: center;
    flex: 0 0 auto;
    aspect-ratio: 1;
    height: 1.5em;
    padding: 0;
    border: none;
    border-radius: var(--wa-border-radius-s);
    background: none;
    color: var(--wa-color-neutral-on-quiet);
    font-size: inherit;
    transition: var(--wa-transition-normal) color;
    cursor: pointer;

    @media (hover: hover) {
      &:hover:not(:disabled) {
        color: color-mix(in oklab, currentColor, var(--wa-color-mix-hover));
      }
    }

    &:active:not(:disabled) {
      color: color-mix(in oklab, currentColor, var(--wa-color-mix-active));
    }

    &:focus {
      outline: none;
    }

    &:focus-visible {
      outline: var(--wa-focus-ring);
      outline-offset: var(--wa-focus-ring-offset);
    }

    &:disabled {
      cursor: not-allowed;
    }
  }

  .clear {
    margin-inline-end: calc(var(--wa-form-control-padding-inline) - 0.125em);
  }

  .toggle {
    margin-inline-start: calc(var(--wa-form-control-padding-inline) - 0.25em);
    margin-inline-end: calc(var(--wa-form-control-padding-inline) - 0.125em);
  }

  /* ---- popup panel ------------------------------------------------------------------------ */

  .date-popup {
    display: contents;

    &::part(popup) {
      z-index: 900;
    }
  }

  .panel {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    grid-template-areas:
      'presets body'
      'presets footer';
    max-width: var(--auto-size-available-width, min(100vw - 1em, 36rem));
    max-height: var(--auto-size-available-height, 80dvh);
    overflow: auto;
    overscroll-behavior: none;
    background: var(--wa-color-surface-raised);
    color: var(--wa-color-text-normal);
    border: var(--wa-border-width-s) var(--wa-border-style) var(--wa-color-surface-border);
    border-radius: var(--pcs-panel-radius);
    box-shadow: var(--wa-shadow-m);
    font-size: var(--wa-font-size-m);
    line-height: var(--wa-line-height-condensed);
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
    padding: var(--wa-space-xs) var(--wa-space-s);
    text-align: start;
    white-space: nowrap;
    font: inherit;
    color: var(--wa-color-text-normal);
    background: transparent;
    border: 0;
    border-radius: var(--wa-border-radius-s);
    cursor: pointer;
    transition: background-color var(--wa-transition-fast);

    &:focus-visible {
      outline: var(--wa-focus-ring);
      outline-offset: calc(var(--wa-focus-ring-offset) * -1);
    }

    @media (hover: hover) {
      &:hover:not([aria-disabled='true'], :disabled) {
        background: var(--wa-color-neutral-fill-normal);
      }
    }

    &[aria-pressed='true'] {
      background: var(--wa-color-brand-fill-quiet);
      color: var(--wa-color-brand-on-quiet);
      font-weight: var(--wa-font-weight-semibold);
    }

    &[aria-disabled='true'],
    &:disabled {
      cursor: not-allowed;
      opacity: 0.4;
    }
  }

  .panel-body {
    grid-area: body;
    display: flex;
    flex-direction: column;
    gap: var(--wa-space-s);
    padding: var(--wa-space-m);
    min-inline-size: 0;
  }

  wa-pcs-date-picker {
    display: block;
    max-inline-size: 100%;
  }

  /* ---- time ------------------------------------------------------------------------------- */

  .time {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--wa-space-s);
    padding-block-start: var(--wa-space-s);
    border-block-start: var(--wa-border-width-s) var(--wa-border-style) var(--wa-color-surface-border);

    .time-label {
      display: inline-flex;
      align-items: center;
      gap: var(--wa-space-xs);
      color: var(--wa-color-text-quiet);
      margin-inline-end: auto;
    }
  }

  .time-field {
    display: inline-flex;
    align-items: center;
    gap: 0.125em;
    padding-inline: var(--wa-space-3xs);
    background: var(--wa-form-control-background-color);
    border: var(--wa-form-control-border-width) var(--wa-form-control-border-style) var(--wa-form-control-border-color);
    border-radius: var(--wa-form-control-border-radius);
    outline: var(--wa-focus-ring-style) var(--wa-focus-ring-width) transparent;
    outline-offset: var(--wa-focus-ring-offset);

    &:focus-within {
      outline-color: var(--wa-color-focus);
    }

    input {
      inline-size: 2.25em;
      padding: var(--wa-space-xs) 0;
      text-align: center;
      font: inherit;
      font-variant-numeric: tabular-nums;
      color: var(--wa-form-control-value-color);
      background: transparent;
      border: 0;
      outline: none;
      -webkit-appearance: none;
    }

    .colon {
      color: var(--wa-color-text-quiet);
    }
  }

  .step {
    display: inline-grid;
    place-items: center;
    inline-size: 1.75em;
    block-size: 1.75em;
    padding: 0;
    border: 0;
    border-radius: var(--wa-border-radius-circle, 50%);
    background: transparent;
    color: var(--wa-color-text-quiet);
    font: inherit;
    line-height: 1;
    cursor: pointer;

    &:focus-visible {
      outline: var(--wa-focus-ring);
      outline-offset: calc(var(--wa-focus-ring-offset) * -1);
    }

    @media (hover: hover) {
      &:hover:not(:disabled) {
        background: var(--wa-color-neutral-fill-normal);
      }
    }

    &:disabled {
      cursor: not-allowed;
      opacity: 0.35;
    }
  }

  .period {
    display: inline-flex;
    gap: var(--wa-space-3xs);
    padding: var(--wa-space-3xs);
    background: var(--wa-color-neutral-fill-quiet);
    border-radius: var(--wa-form-control-border-radius);
  }

  .period-button {
    padding: var(--wa-space-xs) var(--wa-space-s);
    border: 0;
    border-radius: var(--wa-border-radius-s);
    background: transparent;
    color: inherit;
    font: inherit;
    font-size: var(--wa-font-size-smaller);
    font-weight: var(--wa-font-weight-semibold);
    cursor: pointer;

    &[aria-pressed='true'] {
      background: var(--wa-color-surface-raised);
      box-shadow: var(--wa-shadow-s);
    }

    &:focus-visible {
      outline: var(--wa-focus-ring);
      outline-offset: calc(var(--wa-focus-ring-offset) * -1);
    }

    &:disabled {
      cursor: not-allowed;
      opacity: 0.35;
    }
  }

  /* ---- footer ----------------------------------------------------------------------------- */

  .footer {
    grid-area: footer;
    position: sticky;
    inset-block-end: 0;
    display: flex;
    align-items: center;
    gap: var(--wa-space-xs);
    padding: 0 var(--wa-space-m) var(--wa-space-s);
    background: var(--wa-color-surface-raised);
  }

  .footer-end {
    display: flex;
    gap: var(--wa-space-xs);
    margin-inline-start: auto;
  }

  .action {
    padding: var(--wa-space-xs) var(--wa-space-s);
    border: 0;
    border-radius: var(--wa-border-radius-s);
    background: transparent;
    color: var(--wa-color-brand-on-quiet);
    font: inherit;
    font-weight: var(--wa-font-weight-semibold);
    cursor: pointer;

    &:focus-visible {
      outline: var(--wa-focus-ring);
      outline-offset: calc(var(--wa-focus-ring-offset) * -1);
    }

    &.done {
      color: var(--wa-color-brand-on-loud);
      background: var(--wa-color-brand-fill-loud);

      @media (hover: hover) {
        &:hover:not(:disabled, [aria-disabled='true']) {
          background: color-mix(in oklab, var(--wa-color-brand-fill-loud), var(--wa-color-mix-hover));
        }
      }
    }

    &[aria-disabled='true'],
    &:disabled {
      cursor: not-allowed;
      opacity: 0.4;
    }
  }

  /* ---- responsive ------------------------------------------------------------------------- */

  @media (max-width: 44em) {
    .panel {
      grid-template-columns: minmax(0, 1fr);
      grid-template-areas:
        'presets'
        'body'
        'footer';
    }

    .presets {
      flex-direction: row;
      flex-wrap: wrap;
      min-inline-size: 0;
      padding: var(--wa-space-s);
      border-inline-end: 0;
      border-block-end: var(--wa-border-width-s) var(--wa-border-style) var(--wa-color-surface-border);
    }

    .preset {
      white-space: normal;
    }
  }

  @media (pointer: coarse) {
    .icon-button,
    .step {
      min-block-size: 2.5em;
    }

    .action,
    .period-button {
      min-block-size: 2.75em;
    }

    .step {
      inline-size: 2.25em;
      block-size: 2.25em;
    }
  }

  @media (forced-colors: active) {
    .action.done {
      forced-color-adjust: none;
      background: Highlight;
      color: HighlightText;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .control,
    .icon-button,
    .preset {
      transition: none;
    }
  }
`;
