import { css } from 'lit';

/**
 * Grid rules for the light DOM, adopted into the owning document inside Core's `@layer wa-base`. Child selectors keep
 * them off nested tables and nested grids. Layout and selection come from the host's custom states, so patching the
 * markup cannot lose them.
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

      &[size='l'] {
        font-size: var(--wa-font-size-l);
      }

      &[size='xl'] {
        font-size: var(--wa-font-size-xl);
      }

      > :is([data-grid-actions], [data-grid-sort]) {
        display: none;
        padding-block-end: var(--wa-space-s);
      }

      /* What the busy lock made inert (row bodies, select-all, batch actions) dims, so the wait shows. */
      [data-grid-inert] {
        opacity: 0.5;
      }

      &:state(has-selection) > [data-grid-actions] {
        display: flex;
        align-items: center;
        gap: var(--wa-space-s);
      }

      &:state(cards) > [data-grid-sort] {
        display: block;
      }

      > [data-grid-generated='select-bar'] {
        display: none;
        align-items: center;
        justify-content: space-between;
        gap: var(--wa-space-m);
        padding-block-end: var(--wa-space-s);
        min-block-size: 2.75rem;

        > span {
          font-size: var(--wa-font-size-s);
          color: var(--wa-color-text-quiet);
        }
      }

      &:state(cards) > [data-grid-generated='select-bar']:not([hidden]) {
        display: flex;
      }

      [data-grid-inert] {
        opacity: 0.5;
        transition: opacity var(--wa-transition-fast);
      }

      > table {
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

        > :is(thead, tbody, tfoot) > tr > :is(th, td) {
          padding: var(--cell-padding-block) var(--cell-padding-inline);
          vertical-align: middle;
          overflow-wrap: break-word;
          text-align: start;
          border-block-end: var(--wa-border-width-s) var(--wa-border-style) var(--grid-inner-border-color);
        }

        > tbody > tr:last-child > :is(td, th) {
          border-block-end: 0;
        }

        > :is(thead, tbody:first-child) > tr:first-child > :first-child {
          border-start-start-radius: calc(var(--grid-radius) - var(--wa-border-width-s));
        }

        > :is(thead, tbody:first-child) > tr:first-child > :last-child {
          border-start-end-radius: calc(var(--grid-radius) - var(--wa-border-width-s));
        }

        > tbody:last-child > tr:last-child > :first-child {
          border-end-start-radius: calc(var(--grid-radius) - var(--wa-border-width-s));
        }

        > tbody:last-child > tr:last-child > :last-child {
          border-end-end-radius: calc(var(--grid-radius) - var(--wa-border-width-s));
        }

        > thead > tr > th {
          background-color: var(--header-bg-color);
          color: var(--header-text-color);
          font-weight: var(--wa-font-weight-semibold);
          white-space: nowrap;
          border-block-end-color: var(--grid-border-color);
        }

        > thead > tr > th[hidden] {
          display: none;
        }

        > :is(thead, tbody, tfoot) > tr > :is(th, td) > wa-checkbox {
          vertical-align: middle;
        }

        > thead > tr > th[aria-sort]:has(> button) {
          position: relative;
          padding: 0;

          > button {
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

          &[aria-sort='ascending'] > button::after {
            opacity: 1;
            clip-path: polygon(50% 8%, 100% 85%, 0 85%);
          }

          &[aria-sort='descending'] > button::after {
            opacity: 1;
            clip-path: polygon(0 15%, 100% 15%, 50% 92%);
          }
        }

        > tbody {
          transition: opacity var(--wa-transition-fast);
        }

        > tbody > tr {
          background-color: var(--row-bg, transparent);
          transition: background-color var(--wa-transition-fast);
        }

        @media (hover: hover) {
          > tbody > tr:hover {
            --row-bg: var(--row-hover-bg-color);
          }
        }

        > tbody > tr[data-selected] {
          --row-bg: var(--row-selected-bg-color);

          @media (hover: hover) {
            &:hover {
              --row-bg: var(--row-selected-hover-bg-color);
            }
          }
        }

        > tbody > tr > td[colspan] {
          padding: var(--wa-space-xl);
          text-align: center;
          color: var(--wa-color-text-quiet);
        }

        @media (pointer: coarse) {
          --cell-padding-block: 0.85em;

          wa-button::part(button) {
            min-block-size: 2.75rem;
          }
        }
      }

      &[density='compact'] > table {
        --cell-padding-block: 0.3em;
        --cell-padding-inline: 0.7em;
      }

      &[density='comfortable'] > table {
        --cell-padding-block: 0.85em;
        --cell-padding-inline: 1.1em;
      }

      &[zebra] > table > tbody > tr:nth-child(even):not(:hover, [data-selected]) {
        --row-bg: var(--zebra-stripe-bg-color);
      }

      &:not(:state(cards)) > table {
        > :is(thead, tbody, tfoot) > tr > :is(th, td):is(:has(> wa-checkbox:first-child), [data-row-actions]) {
          inline-size: 1%;
          white-space: nowrap;
        }

        > :is(thead, tbody, tfoot) > tr > [data-row-actions] {
          text-align: end;
        }

        > tbody > tr[data-selected] > :first-child {
          box-shadow: inset var(--wa-border-width-l) 0 0 var(--wa-color-brand-fill-loud);

          &:dir(rtl) {
            box-shadow: inset calc(-1 * var(--wa-border-width-l)) 0 0 var(--wa-color-brand-fill-loud);
          }
        }
      }

      &:state(cards) > table {
        display: block;
        border: 0;
        border-radius: 0;

        > thead {
          display: none;
        }

        > tbody {
          display: grid;
          grid-template-columns: minmax(0, 1fr);
          gap: var(--wa-space-s);
        }

        > tbody > tr {
          display: block;
          background-color: var(--row-bg, var(--wa-color-surface-default));
          border: var(--wa-border-width-s) var(--wa-border-style) var(--grid-border-color);
          border-radius: var(--grid-radius);
          padding-block: 0.25em;
          overflow: clip;
        }

        > tbody > tr[data-selected] {
          border-color: var(--wa-color-brand-fill-loud);
        }

        > tbody > tr > :is(td, th) {
          display: flow-root;
          padding-block: 0.4em;
          padding-inline: var(--cell-padding-inline);
          border: 0;
          border-radius: 0;
          min-block-size: 2.25rem;
          overflow-wrap: anywhere;

          @media (pointer: coarse) {
            min-block-size: 2.75rem;
          }

          &:empty {
            display: none;
          }
        }

        > tbody > tr > :is(td, th)[data-label]:not([data-row-actions]) {
          padding-inline-start: calc(var(--cell-padding-inline) + var(--card-label-width) + var(--cell-padding-inline));
          text-align: end;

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
        }

        > tbody > tr > [data-row-actions] {
          border-block-start: var(--wa-border-width-s) var(--wa-border-style) var(--grid-inner-border-color);
          margin-block-start: 0.25em;
        }
      }
    }
  }
`;
