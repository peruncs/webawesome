import { css } from 'lit';

export default css`
  :host {
    display: flex;
    flex-direction: column;
  }

  :host(:focus) {
    outline: none;
  }

  .dropzone {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--wa-space-s);
    box-sizing: border-box;
    width: 100%;
    min-height: var(--wa-form-control-height);
    padding: var(--wa-form-control-padding-block) var(--wa-form-control-padding-inline);
    border: var(--wa-form-control-border-width) dashed var(--wa-form-control-border-color);
    border-radius: var(--wa-form-control-border-radius);
    background-color: var(--wa-form-control-background-color);
    color: var(--wa-form-control-value-color);
    font-family: inherit;
    font-weight: var(--wa-form-control-value-font-weight);
    line-height: var(--wa-form-control-value-line-height);
    cursor: pointer;
    outline: var(--wa-focus-ring-style) var(--wa-focus-ring-width) transparent;
    outline-offset: var(--wa-focus-ring-offset);
    transition:
      background-color var(--wa-transition-normal),
      border-color var(--wa-transition-normal),
      outline-color var(--wa-transition-fast);
    transition-timing-function: var(--wa-transition-easing);
  }

  .dropzone:focus-within {
    outline-color: var(--wa-color-focus);
  }

  .dropzone.dragging {
    border-color: var(--wa-color-brand-fill-loud);
    background-color: var(--wa-color-brand-fill-quiet);
    outline-color: var(--wa-color-focus);
  }

  .dropzone.disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .drop-text {
    flex: 1 1 10em;
    min-width: 0;
    color: var(--wa-color-text-quiet);
  }

  .browse {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 2em;
    padding: 0.35em 0.75em;
    border: var(--wa-border-width-s) var(--wa-border-style) var(--wa-form-control-border-color);
    border-radius: var(--wa-border-radius-s);
    background-color: var(--wa-color-surface-default);
    color: var(--wa-color-text-normal);
    font: inherit;
    font-weight: var(--wa-font-weight-semibold);
    line-height: var(--wa-line-height-condensed);
    cursor: pointer;
    transition: background-color var(--wa-transition-fast);
  }

  .browse:hover:not(:disabled) {
    background-color: var(--wa-color-neutral-fill-quiet);
  }

  .browse:focus-visible {
    outline: var(--wa-focus-ring);
    outline-offset: var(--wa-focus-ring-offset);
  }

  .browse:disabled {
    cursor: not-allowed;
  }

  .summary {
    flex: 1 1 8em;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--wa-form-control-value-color);
  }

  .summary:empty {
    display: none;
  }

  .clear {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    inline-size: 1.5em;
    block-size: 1.5em;
    padding: 0;
    border: none;
    border-radius: var(--wa-border-radius-s);
    background: none;
    color: var(--wa-color-neutral-on-quiet);
    font: inherit;
    line-height: 1;
    cursor: pointer;
    transition: color var(--wa-transition-normal);
  }

  .clear:hover {
    color: color-mix(in oklab, currentColor, var(--wa-color-mix-hover));
  }

  .clear:focus-visible {
    outline: var(--wa-focus-ring);
    outline-offset: var(--wa-focus-ring-offset);
  }

  .native {
    position: absolute;
    inline-size: 1px;
    block-size: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
    border: 0;
  }

  .error {
    margin-block-start: 0.5em;
    color: var(--wa-color-danger-on-quiet);
    font-size: var(--wa-font-size-smaller);
    font-weight: var(--wa-form-control-hint-font-weight);
    line-height: var(--wa-line-height-normal);
  }

  .error[hidden] {
    display: none;
  }

  .live-region {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }

  @media (prefers-reduced-motion: reduce) {
    .dropzone,
    .browse,
    .clear {
      transition: none;
    }
  }

  @media (pointer: coarse) {
    .dropzone {
      min-block-size: 2.75rem;
    }

    .browse,
    .clear {
      min-inline-size: 2.75rem;
      min-block-size: 2.75rem;
    }
  }

  @media (forced-colors: active) {
    .dropzone.dragging {
      outline: dashed 2px Highlight;
      outline-offset: 2px;
    }

    .browse {
      border-color: ButtonText;
    }
  }
`;
