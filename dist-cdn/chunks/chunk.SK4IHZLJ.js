/*! Copyright 2026 Fonticons, Inc. - https://webawesome.com/license */
import {
  i
} from "./chunk.TLFIX76K.js";

// src/components/pcs-combobox/pcs-combobox.styles.ts
var pcs_combobox_styles_default = i`
  /* Core's date and time inputs use a button here; this is only an icon, as in wa-select. */
  [part~='expand-icon'] {
    flex: 0 0 auto;
    margin-inline-start: var(--wa-form-control-padding-inline);
    color: var(--wa-color-neutral-on-quiet);
    font-size: inherit;
    pointer-events: none;
    transition: rotate var(--wa-transition-slow) var(--wa-transition-easing);

    :host([open]) & {
      rotate: -180deg;
    }
  }

  .tags {
    display: flex;
    flex: 1 0 100%;
    min-inline-size: 0;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.25em;
  }

  wa-tag {
    max-inline-size: 100%;

    &:not([pill]) {
      border-radius: var(--wa-border-radius-s);
    }

    &::part(content) {
      display: initial;
      overflow: hidden;
      text-overflow: ellipsis;
    }
  }

  .control.has-tags {
    --_padding: calc(var(--wa-form-control-height) * 0.1 - var(--wa-form-control-border-width));
    flex-wrap: wrap;
    gap: 0.25em;
    padding-block: var(--_padding);
    padding-inline-start: var(--_padding);

    .input {
      flex: 1 1 6em;
      inline-size: auto;
      min-block-size: calc(var(--wa-form-control-height) * 0.8);
      padding-inline-start: var(--_padding);
    }
  }

  .listbox {
    box-sizing: border-box;
    position: relative;
    inline-size: 100%;
    font: inherit;
    box-shadow: var(--wa-shadow-m);
    background: var(--wa-color-surface-raised);
    border: var(--wa-border-width-s) var(--wa-border-style) var(--wa-color-surface-border);
    border-radius: var(--wa-border-radius-m);
    padding-block: 0.25em;
    overflow: hidden auto;
    overscroll-behavior: none;
    max-inline-size: var(--auto-size-available-width);
    max-block-size: var(--auto-size-available-height, min(18em, 80dvh));
  }

  ::slotted(option),
  .create-option,
  .no-results {
    display: flex;
    align-items: center;
    padding: 0.5em 1em 0.5em 0.75em;
    font: inherit;
    line-height: var(--wa-line-height-condensed);
    white-space: normal;
    overflow-wrap: anywhere;
  }

  ::slotted(option),
  .create-option {
    color: var(--wa-color-text-normal);
    cursor: pointer;
    user-select: none;
    -webkit-user-select: none;
  }

  ::slotted(option[hidden]),
  ::slotted(option[data-pcs-filtered]) {
    display: none;
  }

  ::slotted(option[aria-selected='true']) {
    background-color: var(--wa-color-brand-fill-normal);
    color: var(--wa-color-brand-on-normal);
  }

  .create-option {
    background-color: var(--wa-color-brand-fill-quiet);
    color: var(--wa-color-brand-on-quiet);
  }

  ::slotted(option[data-pcs-current]),
  .create-option.current {
    background-color: var(--wa-color-brand-fill-loud);
    color: var(--wa-color-brand-on-loud);
  }

  /* A disabled option gets no mouse events, so the listbox could not keep the focus in the input. It takes the click. */
  ::slotted(option[disabled]) {
    opacity: 0.5;
    pointer-events: none;
  }

  .no-results {
    color: var(--wa-color-text-quiet);
    font-style: italic;
  }

  @media (pointer: coarse) {
    .listbox {
      font-size: var(--wa-font-size-m);
    }

    ::slotted(option),
    .create-option,
    .no-results {
      padding-block: 0.8em;
    }
  }

  @media (forced-colors: active) {
    ::slotted(option[data-pcs-current]),
    .create-option.current {
      outline: dashed 1px SelectedItem;
      outline-offset: -1px;
    }
  }
`;

export {
  pcs_combobox_styles_default
};
