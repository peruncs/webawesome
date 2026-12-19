import { css } from 'lit';

export default css`
  :host {
    display: block;
    font-family: inherit;
    color: var(--wa-color-text-normal);
  }

  :host([disabled]) {
    opacity: 0.6;
  }

  .viewport {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--wa-space-s);
    min-block-size: 4rem;
  }

  .frame {
    position: relative;
    display: inline-block;
    max-inline-size: 100%;
    line-height: 0;
    touch-action: none;
    user-select: none;
    border-radius: var(--wa-border-radius-m);
    overflow: hidden;
    background-color: var(--wa-color-neutral-fill-quiet);
  }

  .image {
    display: block;
    max-inline-size: 100%;
    max-block-size: 60dvh;
    inline-size: auto;
    block-size: auto;
    pointer-events: none;
  }

  .selection {
    position: absolute;
    box-sizing: border-box;
    border: var(--wa-border-width-m, 2px) solid var(--wa-color-brand-fill-loud);
    box-shadow: 0 0 0 9999px color-mix(in oklab, var(--wa-color-neutral-05) 55%, transparent);
    cursor: move;
    touch-action: none;
    outline: none;
  }

  .selection:focus-visible {
    outline: var(--wa-focus-ring);
    outline-offset: 2px;
  }

  .handle {
    position: absolute;
    inset-inline-end: -0.375em;
    inset-block-end: -0.375em;
    inline-size: 0.75em;
    block-size: 0.75em;
    border-radius: var(--wa-border-radius-s);
    border: var(--wa-border-width-s) solid var(--wa-color-surface-default);
    background-color: var(--wa-color-brand-fill-loud);
    cursor: nwse-resize;
    touch-action: none;
  }

  .presets {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--wa-space-xs);
  }

  .preset {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-block-size: 2em;
    padding: 0.25em 0.65em;
    border: var(--wa-border-width-s) var(--wa-border-style) var(--wa-form-control-border-color);
    border-radius: var(--wa-border-radius-s);
    background-color: var(--wa-color-surface-default);
    color: var(--wa-color-text-normal);
    font: inherit;
    font-size: var(--wa-font-size-s);
    line-height: var(--wa-line-height-condensed);
    cursor: pointer;
    transition: background-color var(--wa-transition-fast);
  }

  .preset[aria-pressed='true'] {
    border-color: var(--wa-color-brand-fill-loud);
    background-color: var(--wa-color-brand-fill-quiet);
    color: var(--wa-color-brand-on-quiet);
    font-weight: var(--wa-font-weight-semibold);
  }

  .preset:hover:not(:disabled) {
    background-color: var(--wa-color-neutral-fill-quiet);
  }

  .preset:focus-visible {
    outline: var(--wa-focus-ring);
    outline-offset: var(--wa-focus-ring-offset);
  }

  .preset:disabled {
    cursor: not-allowed;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: var(--wa-space-xs);
  }

  .actions button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-block-size: 2em;
    padding: 0.3em 0.75em;
    border: var(--wa-border-width-s) var(--wa-border-style) var(--wa-form-control-border-color);
    border-radius: var(--wa-border-radius-s);
    background-color: var(--wa-color-surface-default);
    color: var(--wa-color-text-normal);
    font: inherit;
    font-size: var(--wa-font-size-s);
    line-height: var(--wa-line-height-condensed);
    cursor: pointer;
    transition: background-color var(--wa-transition-fast);
  }

  .actions button:hover:not(:disabled) {
    background-color: var(--wa-color-neutral-fill-quiet);
  }

  .actions button:focus-visible {
    outline: var(--wa-focus-ring);
    outline-offset: var(--wa-focus-ring-offset);
  }

  .actions button:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .actions .apply {
    border-color: var(--wa-color-brand-fill-loud);
    background-color: var(--wa-color-brand-fill-loud);
    color: var(--wa-color-brand-on-loud);
    font-weight: var(--wa-font-weight-semibold);
  }

  .actions .apply:hover:not(:disabled) {
    background-color: color-mix(in oklab, var(--wa-color-brand-fill-loud), var(--wa-color-mix-hover));
  }

  .note {
    margin: 0;
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-smaller);
    line-height: var(--wa-line-height-normal);
  }

  .note.error {
    color: var(--wa-color-danger-on-quiet);
  }

  @media (prefers-reduced-motion: reduce) {
    .preset,
    .actions button {
      transition: none;
    }
  }

  @media (pointer: coarse) {
    .preset,
    .actions button {
      min-inline-size: 2.75rem;
      min-block-size: 2.75rem;
    }

    .handle {
      inline-size: 1.25rem;
      block-size: 1.25rem;
      inset-inline-end: -0.625rem;
      inset-block-end: -0.625rem;
    }
  }

  @media (forced-colors: active) {
    .selection {
      border-color: Highlight;
      box-shadow: none;
      outline: 1px dashed CanvasText;
      outline-offset: 1px;
    }

    .handle {
      background-color: Highlight;
      border-color: CanvasText;
    }
  }
`;
