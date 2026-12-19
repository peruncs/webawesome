import { css } from 'lit';

export default css`
  :host {
    --show-duration: var(--wa-transition-fast);
    --hide-duration: var(--wa-transition-fast);
  }

  .combobox-popup {
    flex: 1 1 auto;
    display: inline-flex;
    inline-size: 100%;
    position: relative;
    vertical-align: middle;
  }

  .combobox-popup::part(popup) {
    z-index: 900;
  }

  .combobox {
    flex: 1;
    display: flex;
    inline-size: 100%;
    min-inline-size: 0;
    align-items: center;
    justify-content: start;
    min-block-size: var(--wa-form-control-height);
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
    padding: 0 var(--wa-form-control-padding-inline);
    position: relative;
    vertical-align: middle;
    transition:
      background-color var(--wa-transition-normal),
      border-color var(--wa-transition-normal),
      outline-color var(--wa-transition-fast);
    transition-timing-function: var(--wa-transition-easing);
    outline: var(--wa-focus-ring-style) var(--wa-focus-ring-width) transparent;
    outline-offset: var(--wa-focus-ring-offset);
  }

  :host(:focus-within:not(:disabled)) .combobox,
  :host([open]:not(:disabled)) .combobox {
    outline-color: var(--wa-color-focus);
  }

  :host([pill]) .combobox {
    border-radius: var(--wa-border-radius-pill);
  }

  :host([appearance='filled']) .combobox {
    background-color: var(--wa-color-neutral-fill-quiet);
    border-color: var(--wa-color-neutral-fill-quiet);
  }

  :host([appearance='filled-outlined']) .combobox {
    background-color: var(--wa-color-neutral-fill-quiet);
    border-color: var(--wa-form-control-border-color);
  }

  :host(:disabled) .combobox {
    opacity: 0.5;
    cursor: not-allowed;
    outline: none;
  }

  :host(:disabled) .combobox .input {
    cursor: not-allowed;
  }

  .input {
    flex: 1;
    inline-size: 100%;
    min-inline-size: 0;
    font: inherit;
    border: none;
    background: none;
    line-height: var(--wa-form-control-value-line-height);
    color: var(--wa-form-control-value-color);
    padding: 0;
    margin: 0;
    -webkit-appearance: none;
  }

  .input:focus {
    outline: none;
  }

  .input::placeholder {
    color: var(--wa-form-control-placeholder-color);
    opacity: 1;
  }

  .start,
  .end {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    color: var(--wa-color-neutral-on-quiet);
  }

  .start::slotted(*) {
    margin-inline-end: var(--wa-form-control-padding-inline);
  }

  .end::slotted(*) {
    margin-inline-start: var(--wa-form-control-padding-inline);
  }

  .clear-button {
    flex: 0 0 auto;
    display: inline-flex;
    align-self: stretch;
    align-items: center;
    justify-content: center;
    inline-size: 1.5em;
    font: inherit;
    color: var(--wa-color-neutral-on-quiet);
    border: none;
    background: none;
    padding: 0;
    cursor: pointer;
    margin-inline-start: calc(var(--wa-form-control-padding-inline) - 0.125em);
    transition: color var(--wa-transition-normal);
  }

  .clear-button:focus {
    outline: none;
  }

  @media (hover: hover) {
    .clear-button:hover {
      color: color-mix(in oklab, currentColor, var(--wa-color-mix-hover));
    }
  }

  .clear-button:active {
    color: color-mix(in oklab, currentColor, var(--wa-color-mix-active));
  }

  .expand-icon {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    color: var(--wa-color-neutral-on-quiet);
    transition: rotate var(--wa-transition-slow) var(--wa-transition-easing);
    rotate: 0deg;
    margin-inline-start: var(--wa-form-control-padding-inline);
    pointer-events: none;
  }

  :host([open]) .expand-icon {
    rotate: -180deg;
  }

  .tags {
    display: flex;
    flex: 1;
    min-inline-size: 0;
    max-inline-size: 100%;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.25em;
  }

  .tags:empty {
    display: none;
  }

  .tag {
    display: inline-flex;
    align-items: center;
    gap: 0.25em;
    min-inline-size: 0;
    max-inline-size: 100%;
    padding: 0.2em 0.5em;
    border-radius: var(--wa-border-radius-s);
    color: var(--wa-color-neutral-on-normal);
    background: var(--wa-color-neutral-fill-normal);
    line-height: var(--wa-line-height-condensed);
    font-size: var(--wa-font-size-smaller);
  }

  :host([pill]) .tag {
    border-radius: var(--wa-border-radius-pill);
  }

  .tag-label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .tag-remove {
    display: inline-grid;
    place-items: center;
    border: 0;
    padding: 0;
    color: inherit;
    background: transparent;
    font: inherit;
    line-height: 1;
    cursor: pointer;
  }

  .tag-remove:focus-visible {
    outline: var(--wa-focus-ring);
    outline-offset: 1px;
  }

  :host([multiple]) .combobox:has(.tags:not(:empty)) {
    flex-wrap: wrap;
    gap: 0.25em;
    padding-block: calc(var(--wa-form-control-height) * 0.1 - var(--wa-form-control-border-width));
    padding-inline-start: calc(var(--wa-form-control-height) * 0.1 - var(--wa-form-control-border-width));
  }

  :host([multiple]) .combobox:has(.tags:not(:empty)) .input {
    flex: 1 1 8em;
    inline-size: auto;
    min-inline-size: 6em;
  }

  :host([multiple]) .combobox:has(.tags:not(:empty)) .tags {
    flex: 1 0 100%;
  }

  .listbox {
    display: block;
    box-sizing: border-box;
    position: relative;
    inline-size: 100%;
    font: inherit;
    box-shadow: var(--wa-shadow-m);
    background: var(--wa-color-surface-raised);
    border-color: var(--wa-color-surface-border);
    border-radius: var(--wa-border-radius-m);
    border-style: var(--wa-border-style);
    border-width: var(--wa-border-width-s);
    padding-block: 0.25em;
    padding-inline: 0;
    overflow-x: hidden;
    overflow-y: auto;
    overscroll-behavior: none;
    max-inline-size: var(--auto-size-available-width);
    max-block-size: var(--auto-size-available-height, min(18em, 80dvh));
  }

  ::slotted(option) {
    position: relative;
    display: flex !important;
    inline-size: auto;
    box-sizing: border-box;
    align-items: center;
    font: inherit;
    padding: 0.5em 1em 0.5em 0.75em;
    line-height: var(--wa-line-height-condensed);
    cursor: pointer;
    -webkit-user-select: none;
    user-select: none;
    color: var(--wa-color-text-normal);
    background: transparent;
    border: 0;
    white-space: normal;
    overflow-wrap: anywhere;
  }

  ::slotted(option[hidden]),
  ::slotted(option[data-pcs-filtered]) {
    display: none !important;
  }

  ::slotted(option[aria-selected='true']) {
    background-color: var(--wa-color-brand-fill-normal);
    color: var(--wa-color-brand-on-normal);
  }

  ::slotted(option[data-pcs-current]) {
    background-color: var(--wa-color-brand-fill-loud);
    color: var(--wa-color-brand-on-loud);
  }

  ::slotted(option[disabled]) {
    opacity: 0.5;
    cursor: not-allowed;
  }

  @media (hover: hover) {
    ::slotted(option:not([disabled]):not([data-pcs-current]):hover) {
      background-color: var(--wa-color-neutral-fill-normal);
      color: var(--wa-color-neutral-on-normal);
    }
  }

  .create-option {
    position: relative;
    display: flex;
    align-items: center;
    font: inherit;
    padding: 0.5em 1em 0.5em 0.75em;
    line-height: var(--wa-line-height-condensed);
    cursor: pointer;
    color: var(--wa-color-brand-on-loud);
    background-color: var(--wa-color-brand-fill-quiet);
  }

  .create-option:hover,
  .create-option.current {
    background-color: var(--wa-color-brand-fill-loud);
    color: var(--wa-color-brand-on-loud);
  }

  .no-results {
    padding: 0.5em 1em;
    color: var(--wa-color-text-quiet);
    font-style: italic;
  }

  @media (prefers-reduced-motion: reduce) {
    .expand-icon {
      transition: none;
    }
  }

  @media (pointer: coarse) {
    .listbox {
      font-size: var(--wa-font-size-m);
      max-block-size: min(22em, 60dvh);
    }

    ::slotted(option),
    .create-option,
    .no-results {
      padding-block: 0.8em;
    }

    .tag {
      padding-block: 0.35em;
    }

    .tag-remove {
      position: relative;
    }

    .tag-remove::after {
      content: '';
      position: absolute;
      inset: -0.6em;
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
