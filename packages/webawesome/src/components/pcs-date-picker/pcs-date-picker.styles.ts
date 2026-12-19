import { css } from 'lit';

export default css`
  :host {
    --pcs-cell: min(2.5em, 3.25rem);
    --pcs-radius: var(--wa-border-radius-m);
    --pcs-band: color-mix(in oklab, var(--wa-color-brand-fill-loud) 16%, transparent);

    display: inline-block;
    font-size: var(--wa-font-size-m);
    color: var(--wa-color-text-normal);
    line-height: var(--wa-line-height-condensed);
  }

  .calendar {
    display: flex;
    flex-direction: column;
    gap: var(--wa-space-xs);
    min-inline-size: 0;
  }

  .live {
    position: absolute;
    inline-size: 1px;
    block-size: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  button {
    font: inherit;
    color: inherit;
    background: transparent;
    border: 0;
    cursor: pointer;
    border-radius: var(--pcs-radius);
    transition:
      background-color var(--wa-transition-fast),
      color var(--wa-transition-fast);

    &:focus-visible {
      outline: var(--wa-focus-ring);
      outline-offset: calc(var(--wa-focus-ring-offset) * -1);
    }

    &[aria-disabled='true'],
    &:disabled {
      cursor: not-allowed;
      opacity: 0.35;
    }
  }

  .navigation {
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: var(--wa-space-2xs);
  }

  .nav {
    display: inline-grid;
    place-items: center;
    inline-size: var(--pcs-cell);
    block-size: var(--pcs-cell);
    font-size: 1.1em;
    color: var(--wa-color-text-quiet);
    border-radius: var(--wa-border-radius-circle, 50%);

    @media (hover: hover) {
      &:hover:not(:disabled, [aria-disabled='true']) {
        background: var(--wa-color-neutral-fill-normal);
      }
    }
  }

  .title {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    justify-self: center;
    gap: var(--wa-space-2xs);
    padding: var(--wa-space-xs) var(--wa-space-s);
    font-weight: var(--wa-font-weight-semibold);

    @media (hover: hover) {
      &:hover:not(:disabled) {
        background: var(--wa-color-neutral-fill-normal);
      }
    }

    .caret {
      display: inline-flex;
      font-size: 0.8em;
      color: var(--wa-color-text-quiet);
      transition: rotate var(--wa-transition-fast);
      rotate: 0deg;
    }

    .caret.open {
      rotate: 180deg;
    }
  }

  .days {
    display: grid;
    grid-template-columns: repeat(var(--pcs-months, 1), auto);
    gap: var(--wa-space-l);
    justify-content: center;
  }

  .month {
    display: grid;
    grid-template-columns: repeat(7, var(--pcs-cell));
    row-gap: var(--wa-space-3xs);
    align-content: start;
  }

  .weekdays,
  .week-row {
    display: contents;
  }

  .weekday {
    display: grid;
    place-items: center;
    block-size: 2em;
    font-size: var(--wa-font-size-smaller);
    font-weight: var(--wa-font-weight-semibold);
    color: var(--wa-color-text-quiet);
  }

  .placeholder {
    inline-size: var(--pcs-cell);
    block-size: var(--pcs-cell);
  }

  .cell {
    position: relative;
    display: grid;
    place-items: center;
    font: inherit;
    font-variant-numeric: tabular-nums;
    color: inherit;
    background: transparent;
    border: 0;
    border-radius: var(--pcs-radius);
    cursor: pointer;
    user-select: none;
    transition:
      background-color var(--wa-transition-fast),
      color var(--wa-transition-fast);

    &:focus-visible {
      outline: var(--wa-focus-ring);
      outline-offset: calc(var(--wa-focus-ring-offset) * -1);
    }

    &[aria-disabled='true'],
    &:disabled {
      cursor: not-allowed;
      opacity: 0.35;
    }

    @media (hover: hover) {
      &:hover:not(:disabled, [aria-disabled='true'], .selected, [aria-pressed='true']) {
        background: var(--wa-color-neutral-fill-normal);
      }
    }
  }

  .day {
    inline-size: var(--pcs-cell);
    block-size: var(--pcs-cell);

    &.outside {
      color: var(--wa-color-text-quiet);
    }

    &.is-today::after {
      content: '';
      position: absolute;
      inset-block-end: 0.35em;
      inline-size: 0.3em;
      block-size: 0.3em;
      border-radius: 50%;
      background: var(--wa-color-brand-fill-loud);
    }

    &[aria-disabled='true']:not(.selected) {
      text-decoration: line-through;
    }

    /* Range band: square cells that join into one strip, capped at the week edges and at both ends. */
    &.in-range {
      background: var(--pcs-band);
      border-radius: 0;
    }

    &.in-range[data-col='0'] {
      border-start-start-radius: var(--pcs-radius);
      border-end-start-radius: var(--pcs-radius);
    }

    &.in-range[data-col='6'] {
      border-start-end-radius: var(--pcs-radius);
      border-end-end-radius: var(--pcs-radius);
    }

    &.range-start:not(.range-end) {
      border-start-end-radius: 0;
      border-end-end-radius: 0;
    }

    &.range-end:not(.range-start) {
      border-start-start-radius: 0;
      border-end-start-radius: 0;
    }

    &.selected,
    &.selected:hover:not([aria-disabled='true']) {
      background: var(--wa-color-brand-fill-loud);
      color: var(--wa-color-brand-on-loud);
      font-weight: var(--wa-font-weight-semibold);
    }

    &.selected.is-today::after {
      background: currentColor;
    }
  }

  .months,
  .years {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: var(--wa-space-2xs);
    inline-size: calc(var(--pcs-cell) * 7);
    margin-inline: auto;
  }

  .cell.month,
  .cell.year {
    block-size: calc(var(--pcs-cell) * 1.3);

    &.outside {
      color: var(--wa-color-text-quiet);
    }

    &.selected,
    &[aria-pressed='true'],
    &.selected:hover:not([aria-disabled='true']) {
      background: var(--wa-color-brand-fill-loud);
      color: var(--wa-color-brand-on-loud);
      font-weight: var(--wa-font-weight-semibold);
    }
  }

  @media (pointer: coarse) {
    :host {
      --pcs-cell: min(3em, 3.5rem);
    }
  }

  @media (forced-colors: active) {
    .day.selected,
    .cell.month.selected,
    .cell.year.selected {
      forced-color-adjust: none;
      background: Highlight;
      color: HighlightText;
    }

    .day.in-range {
      outline: 1px dashed Highlight;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .title .caret {
      transition: none;
    }
  }
`;
