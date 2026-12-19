// cspell:ignore selectbar

import { css } from 'lit';

/**
 * Grid rules, scoped under `:where(wa-pcs-data-grid)` and adopted into Core's `@layer wa-base`. The host replaces
 * the old `.data-grid-container`; every rule applies only inside the element's own light DOM.
 */
export default css`
  @layer wa-base {
    :where(wa-pcs-data-grid) {
      display: block;
      min-inline-size: 0;
      font-size: var(--wa-font-size-m);
      font-variant-numeric: tabular-nums;
      container-type: inline-size;
      container-name: data-grid;

      &[size='xs'] {
        font-size: var(--wa-font-size-xs);
      }

      &[size='s'] {
        font-size: var(--wa-font-size-s);
      }

      &[size='m'] {
        font-size: var(--wa-font-size-m);
      }

      &[size='l'] {
        font-size: var(--wa-font-size-l);
      }

      &[size='xl'] {
        font-size: var(--wa-font-size-xl);
      }

      .data-grid-batch-actions {
        display: none;
        padding-block-end: var(--wa-space-s);

        .batch-count {
          font-size: var(--wa-font-size-s);
          color: var(--wa-color-text-quiet);
          margin-inline-end: auto;
        }
      }

      &:has(.row-select-checkbox:state(checked)) .data-grid-batch-actions {
        display: flex;
      }

      .data-grid-busy {
        position: absolute;
        inset: 0;
        margin: auto;
      }

      .data-grid-sort-select {
        display: none;
        padding-block-end: var(--wa-space-s);
      }

      &:has(.data-grid[data-layout='cards']) .data-grid-sort-select {
        display: block;
      }

      .data-grid-selectbar {
        display: none;
        align-items: center;
        gap: var(--wa-space-m);
        padding-block-end: var(--wa-space-s);
        min-block-size: 2.75rem;

        &:not([hidden]):has(+ .data-grid[data-layout='cards']) {
          display: flex;
        }

        .selection-count {
          margin-inline-start: auto;
          font-size: var(--wa-font-size-s);
          color: var(--wa-color-text-quiet);
        }
      }

      .data-grid-status,
      .data-grid-hidden {
        position: absolute;
        inline-size: 1px;
        block-size: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }

      .data-grid {
        --grid-radius: var(--wa-border-radius-m);
        --grid-border-color: var(--wa-color-surface-border);
        --grid-inner-border-color: color-mix(in oklab, var(--wa-color-surface-border) 60%, transparent);

        --header-bg-color: var(--wa-color-surface-lowered);
        --header-text-color: var(--wa-color-text-normal);
        --zebra-stripe-bg-color: color-mix(in oklab, var(--wa-color-neutral-fill-quiet) 55%, transparent);
        --row-hover-bg-color: var(--wa-color-neutral-fill-quiet);
        --row-selected-bg-color: color-mix(in oklab, var(--wa-color-brand-fill-loud) 12%, transparent);
        --row-selected-hover-bg-color: color-mix(in oklab, var(--wa-color-brand-fill-loud) 18%, transparent);

        --cell-padding-block: 0.55em;
        --cell-padding-inline: 0.75em;
        --card-label-width: clamp(7.5rem, 42%, 10rem);

        inline-size: 100%;
        border-collapse: separate;
        border-spacing: 0;
        border: var(--wa-border-width-s) var(--wa-border-style) var(--grid-border-color);
        border-radius: var(--grid-radius);

        &[data-density='compact'] {
          --cell-padding-block: 0.3em;
          --cell-padding-inline: 0.7em;
        }

        &[data-density='comfortable'] {
          --cell-padding-block: 0.85em;
          --cell-padding-inline: 1.1em;
        }

        th,
        td {
          padding: var(--cell-padding-block) var(--cell-padding-inline);
          text-align: start;
          vertical-align: middle;
          overflow-wrap: break-word;
          border-block-end: var(--wa-border-width-s) var(--wa-border-style) var(--grid-inner-border-color);
        }

        tbody tr:last-child > :is(td, th) {
          border-block-end: 0;
        }

        :is(thead tr:first-child, tbody:first-child tr:first-child) > :first-child {
          border-start-start-radius: calc(var(--grid-radius) - var(--wa-border-width-s));
        }

        :is(thead tr:first-child, tbody:first-child tr:first-child) > :last-child {
          border-start-end-radius: calc(var(--grid-radius) - var(--wa-border-width-s));
        }

        tbody:last-child tr:last-child > :first-child {
          border-end-start-radius: calc(var(--grid-radius) - var(--wa-border-width-s));
        }

        tbody:last-child tr:last-child > :last-child {
          border-end-end-radius: calc(var(--grid-radius) - var(--wa-border-width-s));
        }

        thead th {
          background-color: var(--header-bg-color);
          color: var(--header-text-color);
          font-weight: var(--wa-font-weight-semibold);
          white-space: nowrap;
          border-block-end-color: var(--grid-border-color);
        }

        thead th[hidden] {
          display: none;
        }

        thead th.wa-text-end {
          text-align: end;
        }

        &:not([data-layout='cards']) :is(th, td):has(> :is(.select-all-checkbox, .row-select-checkbox)) {
          inline-size: 1%;
          white-space: nowrap;
        }

        wa-checkbox {
          vertical-align: middle;
        }

        td wa-button[appearance='plain']::part(button) {
          min-inline-size: 2.25rem;
          min-block-size: 2.25rem;
        }

        td wa-button[appearance='plain'] wa-icon {
          font-size: 1.1rem;
        }

        &:not([data-layout='cards']) :is(td[data-amount], td[data-col='actions'], th[data-col='actions']) {
          text-align: end;
        }

        th.sortable {
          position: relative;
          padding: 0;
        }

        .sort-button {
          display: flex;
          align-items: center;
          justify-content: flex-start;
          gap: 0.45em;
          inline-size: 100%;
          padding: var(--cell-padding-block) var(--cell-padding-inline);
          border: 0;
          background: none;
          color: inherit;
          font: inherit;
          text-align: start;
          cursor: pointer;
          user-select: none;

          &:active {
            background: var(--wa-color-neutral-fill-quiet);
          }

          &::before {
            content: '';
            position: absolute;
            inset: 0;
          }

          &::after {
            content: '';
            flex: none;
            inline-size: 0.7em;
            block-size: 0.85em;
            background: currentColor;
            opacity: 0.5;
            clip-path: polygon(50% 0, 100% 38%, 0 38%, 50% 0, 0 62%, 100% 62%, 50% 100%, 0 62%);
          }

          &:focus-visible {
            outline: var(--wa-focus-ring);
            outline-offset: calc(var(--wa-focus-ring-offset) * -1);
          }

          @media (hover: hover) {
            &:hover {
              background-color: var(--row-hover-bg-color);
            }
          }
        }

        th.sortable.asc .sort-button::after {
          opacity: 1;
          clip-path: polygon(50% 8%, 100% 85%, 0 85%);
        }

        th.sortable.desc .sort-button::after {
          opacity: 1;
          clip-path: polygon(0 15%, 100% 15%, 50% 92%);
        }

        &[aria-busy='true'] tbody {
          opacity: 0.5;
        }

        tbody {
          transition: opacity var(--wa-transition-fast);
        }

        tbody tr {
          background-color: var(--row-bg, transparent);
          transition: background-color var(--wa-transition-fast);
        }

        &:where(.zebra-stripes) tbody tr:where(:nth-child(even)) {
          --row-bg: var(--zebra-stripe-bg-color);
        }

        @media (hover: hover) {
          tbody tr:hover {
            --row-bg: var(--row-hover-bg-color);
          }
        }

        tr.editing {
          --row-bg: color-mix(in oklab, var(--wa-color-brand-fill-loud) 8%, transparent);
          outline: var(--wa-border-width-l) var(--wa-border-style) var(--wa-color-brand-fill-loud);
          outline-offset: calc(-1 * var(--wa-border-width-l));
        }

        &.has-bulk-selection {
          tbody tr:has(.row-select-checkbox:state(checked)),
          &:has(thead .select-all-checkbox:state(checked)) tbody tr {
            --row-bg: var(--row-selected-bg-color);

            @media (hover: hover) {
              &:hover {
                --row-bg: var(--row-selected-hover-bg-color);
              }
            }
          }

          tbody tr:has(.row-select-checkbox:state(checked)) > td:first-child {
            box-shadow: inset var(--wa-border-width-l) 0 0 var(--wa-color-brand-fill-loud);

            &:dir(rtl) {
              box-shadow: inset calc(-1 * var(--wa-border-width-l)) 0 0 var(--wa-color-brand-fill-loud);
            }
          }
        }

        td pre {
          white-space: pre-wrap;
          overflow-wrap: anywhere;
        }

        td.empty-state-cell {
          padding: var(--wa-space-xl);
          text-align: center;
          color: var(--wa-color-text-quiet);
        }

        &:not([data-layout='cards']) td.data-grid-actions {
          text-align: end;
          white-space: nowrap;
          inline-size: 1%;

          > .wa-cluster {
            justify-content: flex-end;
            flex-wrap: nowrap;
          }
        }

        @media (pointer: coarse) {
          --cell-padding-block: 0.85em;

          td:has(> .row-select-checkbox) {
            min-inline-size: 2.75rem;
          }

          wa-button::part(button) {
            min-block-size: 2.75rem;
          }

          td a:not([class]) {
            display: inline-block;
            padding-block: 0.4em;
          }
        }

        &[data-layout='cards'] {
          display: block;
          border: 0;
          border-radius: 0;

          thead {
            display: none;
          }

          tbody {
            display: grid;
            grid-template-columns: minmax(0, 1fr);
            gap: var(--wa-space-s);
          }

          tbody tr {
            display: block;
            background-color: var(--row-bg, var(--wa-color-surface-default));
            border: var(--wa-border-width-s) var(--wa-border-style) var(--grid-border-color);
            border-radius: var(--grid-radius);
            padding-block: 0.25em;
            overflow: clip;
          }

          tbody tr:has(.row-select-checkbox:state(checked)) {
            border-color: var(--wa-color-brand-fill-loud);
          }

          td,
          tbody th:where([scope='row']) {
            display: flow-root;
            padding-block: 0.4em;
            padding-inline: calc(var(--cell-padding-inline) + var(--card-label-width) + var(--cell-padding-inline))
              var(--cell-padding-inline);
            border: 0;
            border-radius: 0;
            text-align: end;
            box-shadow: none;
            min-block-size: 2.25rem;
            overflow-wrap: anywhere;

            @media (pointer: coarse) {
              min-block-size: 2.75rem;
            }

            &::before {
              content: attr(data-label);
              float: inline-start;
              inline-size: var(--card-label-width);
              margin-inline-start: calc(-1 * (var(--card-label-width) + var(--cell-padding-inline)));
              font-weight: var(--wa-font-weight-semibold);
              color: var(--wa-color-text-quiet);
              text-align: start;
              overflow-wrap: break-word;
            }

            &:not([data-label]),
            &.data-grid-actions {
              padding-inline: var(--cell-padding-inline);
              text-align: start;

              &::before {
                content: none;
              }
            }

            &.data-grid-actions {
              border-block-start: var(--wa-border-width-s) var(--wa-border-style) var(--grid-inner-border-color);
              margin-block-start: 0.25em;

              > .wa-cluster {
                justify-content: flex-start;
              }
            }

            > .wa-cluster {
              justify-content: flex-end;
            }

            &:empty,
            &:has(> .wa-cluster:empty) {
              display: none;
            }
          }

          tbody tr:has(.row-select-checkbox:state(checked)) > :where(td, th):first-child {
            box-shadow: none;
          }

          td.empty-state-cell {
            text-align: center;
          }
        }
      }

      td.load-more-cell {
        text-align: center;
      }

      .load-more:not(td) {
        display: flex;
        justify-content: center;
        padding-block: var(--wa-space-s);
        list-style: none;
      }

      [data-grid-inert] {
        opacity: 0.5;
      }
    }

    :where(wa-pcs-data-grid[density='compact']) .data-grid {
      --cell-padding-block: 0.3em;
      --cell-padding-inline: 0.7em;
    }

    :where(wa-pcs-data-grid[density='comfortable']) .data-grid {
      --cell-padding-block: 0.85em;
      --cell-padding-inline: 1.1em;
    }

    :where(wa-pcs-data-grid[zebra]) .data-grid tbody tr:where(:nth-child(even)) {
      --row-bg: var(--zebra-stripe-bg-color);
    }
  }
`;
