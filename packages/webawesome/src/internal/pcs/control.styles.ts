import { css } from 'lit';

/** The bordered control box and popup layer of `wa-pcs-*` form controls, matching Core's select and input. */
export default css`
  .popup {
    flex: 1 1 auto;
    display: inline-flex;
    inline-size: 100%;
    position: relative;
    vertical-align: middle;

    &::part(popup) {
      z-index: 900;
    }
  }

  .control {
    flex: 1;
    display: flex;
    inline-size: 100%;
    min-inline-size: 0;
    align-items: center;
    min-block-size: var(--wa-form-control-height);
    padding: 0 var(--wa-form-control-padding-inline);
    background-color: var(--wa-form-control-background-color);
    border-color: var(--wa-form-control-border-color);
    border-radius: var(--wa-form-control-border-radius);
    border-style: var(--wa-form-control-border-style);
    border-width: var(--wa-form-control-border-width);
    color: var(--wa-form-control-value-color);
    cursor: text;
    font-family: inherit;
    font-weight: var(--wa-form-control-value-font-weight);
    line-height: var(--wa-form-control-value-line-height);
    transition:
      background-color var(--wa-transition-normal),
      border-color var(--wa-transition-normal),
      outline-color var(--wa-transition-fast);
    transition-timing-function: var(--wa-transition-easing);
    outline: var(--wa-focus-ring-style) var(--wa-focus-ring-width) transparent;
    outline-offset: var(--wa-focus-ring-offset);

    :host(:is(:focus-within, [open]):not(:disabled)) & {
      outline-color: var(--wa-color-focus);
    }

    /* Forced colors show a transparent outline, so every field would look focused. */
    @media (forced-colors: active) {
      :host(:not(:focus-within, [open])) & {
        outline-style: none;
      }
    }

    :host([pill]) & {
      border-radius: var(--wa-border-radius-pill);
    }

    :host([appearance='filled']) & {
      background-color: var(--wa-color-neutral-fill-quiet);
      border-color: var(--wa-color-neutral-fill-quiet);
    }

    :host([appearance='filled-outlined']) & {
      background-color: var(--wa-color-neutral-fill-quiet);
    }

    :host(:disabled) & {
      opacity: 0.5;
      cursor: not-allowed;
    }
  }

  .input {
    flex: 1;
    inline-size: 100%;
    min-inline-size: 0;
    padding: 0;
    margin: 0;
    border: none;
    background: none;
    color: inherit;
    cursor: inherit;
    font: inherit;
    line-height: inherit;
    -webkit-appearance: none;

    &:focus {
      outline: none;
    }

    &::placeholder {
      color: var(--wa-form-control-placeholder-color);
      opacity: 1;
    }
  }
`;
