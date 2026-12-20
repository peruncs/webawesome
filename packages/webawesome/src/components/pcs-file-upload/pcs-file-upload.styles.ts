import { css } from 'lit';

export default css`
  :host {
    display: flex;
    flex-direction: column;
    gap: var(--wa-space-s);
    font-family: inherit;
  }

  .picker {
    display: block;
  }

  .selection-error {
    margin-block-start: var(--wa-space-xs);
    color: var(--wa-color-danger-on-quiet);
    font-size: var(--wa-font-size-smaller);
    line-height: var(--wa-line-height-normal);
    overflow-wrap: anywhere;
  }

  .queue {
    display: flex;
    flex-direction: column;
    gap: var(--wa-space-s);
  }

  .empty-text {
    margin: 0;
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-s);
    line-height: var(--wa-line-height-normal);
  }

  .aggregate {
    display: flex;
    align-items: center;
    gap: var(--wa-space-s);
    font-size: var(--wa-font-size-s);
    color: var(--wa-color-text-quiet);
  }

  .aggregate-track {
    flex: 1 1 auto;
    block-size: 0.375rem;
    border-radius: var(--wa-border-radius-pill);
    background-color: var(--wa-color-neutral-fill-quiet);
    overflow: hidden;
  }

  .aggregate-bar {
    block-size: 100%;
    border-radius: inherit;
    background-color: var(--wa-color-brand-fill-loud);
    transition: inline-size var(--wa-transition-fast);
  }

  .bar.indeterminate,
  .aggregate-bar.indeterminate {
    animation: pcs-upload-indeterminate 1.2s ease-in-out infinite alternate;
  }

  @keyframes pcs-upload-indeterminate {
    from {
      margin-inline-start: 0;
    }

    to {
      margin-inline-start: 65%;
    }
  }

  .item {
    display: flex;
    flex-direction: column;
    gap: 0.375em;
    padding: var(--wa-space-s);
    border: var(--wa-border-width-s) var(--wa-border-style) var(--wa-color-surface-border);
    border-radius: var(--wa-border-radius-m);
    background-color: var(--wa-color-surface-default);
    color: var(--wa-color-text-normal);
  }

  .item[data-status='failed'] {
    border-color: var(--wa-color-danger-border-loud);
  }

  .item[data-status='canceled'] .filename {
    color: var(--wa-color-text-quiet);
    text-decoration: line-through;
  }

  .item-header {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--wa-space-s);
    min-width: 0;
  }

  .filename {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: var(--wa-font-weight-semibold);
    line-height: var(--wa-line-height-condensed);
  }

  .status {
    flex: 0 0 auto;
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-smaller);
    line-height: var(--wa-line-height-condensed);
    white-space: nowrap;
  }

  .progress {
    block-size: 0.375rem;
    border-radius: var(--wa-border-radius-pill);
    background-color: var(--wa-color-neutral-fill-quiet);
    overflow: hidden;
  }

  .bar {
    block-size: 100%;
    border-radius: inherit;
    background-color: var(--wa-color-brand-fill-loud);
    transition: inline-size var(--wa-transition-fast);
  }

  .item[data-status='completed'] .bar {
    background-color: var(--wa-color-success-fill-loud);
  }

  .item[data-status='failed'] .bar {
    background-color: var(--wa-color-danger-fill-loud);
  }

  .item[data-status='preparing'] .bar,
  .item[data-status='canceled'] .bar {
    background-color: var(--wa-color-neutral-fill-loud);
  }

  .error {
    color: var(--wa-color-danger-on-quiet);
    font-size: var(--wa-font-size-smaller);
    line-height: var(--wa-line-height-normal);
    overflow-wrap: anywhere;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--wa-space-xs);
    justify-content: flex-end;
  }

  .action {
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

  .action:hover:not(:disabled) {
    background-color: var(--wa-color-neutral-fill-quiet);
  }

  .action:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .action:focus-visible {
    outline: var(--wa-focus-ring);
    outline-offset: var(--wa-focus-ring-offset);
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
    .bar,
    .aggregate-bar,
    .action {
      transition: none;
    }

    .bar.indeterminate,
    .aggregate-bar.indeterminate {
      animation: none;
    }
  }

  @media (pointer: coarse) {
    .action {
      min-inline-size: 2.75rem;
      min-block-size: 2.75rem;
    }
  }

  @media (forced-colors: active) {
    .progress,
    .aggregate-track {
      border: 1px solid CanvasText;
    }

    .bar,
    .aggregate-bar {
      background-color: Highlight;
    }
  }
`;
