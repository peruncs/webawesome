/*! Copyright 2026 Fonticons, Inc. - https://webawesome.com/license */
import {
  i
} from "./chunk.TLFIX76K.js";

// src/components/pcs-file-upload/pcs-file-upload.styles.ts
var pcs_file_upload_styles_default = i`
  :host {
    display: flex;
    flex-direction: column;
    gap: var(--wa-space-s);
  }

  .queue {
    display: flex;
    flex-direction: column;
    gap: var(--wa-space-s);
  }

  .empty {
    margin: 0;
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-s);
  }

  .total {
    display: flex;
    align-items: center;
    gap: var(--wa-space-s);
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-s);
    font-variant-numeric: tabular-nums;
  }

  wa-progress-bar {
    --track-height: 0.375rem;

    flex: 1 1 auto;
  }

  .item {
    display: flex;
    flex-direction: column;
    gap: var(--wa-space-2xs);
    padding: var(--wa-space-s);
    border: var(--wa-border-width-s) var(--wa-border-style) var(--wa-color-surface-border);
    border-radius: var(--wa-border-radius-m);
    background-color: var(--wa-color-surface-default);
    color: var(--wa-color-text-normal);

    &[data-status='preparing'] wa-progress-bar {
      --indicator-color: var(--wa-color-neutral-fill-loud);
    }

    &[data-status='completed'] wa-progress-bar {
      --indicator-color: var(--wa-color-success-fill-loud);
    }

    &[data-status='failed'] {
      border-color: var(--wa-color-danger-border-loud);
    }

    &[data-status='canceled'] .filename {
      color: var(--wa-color-text-quiet);
      text-decoration: line-through;
    }
  }

  .item-header {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--wa-space-s);
  }

  .filename {
    min-inline-size: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: var(--wa-font-weight-semibold);
  }

  .status {
    flex: 0 0 auto;
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-smaller);
    font-variant-numeric: tabular-nums;
  }

  .error {
    color: var(--wa-color-danger-on-quiet);
    font-size: var(--wa-font-size-smaller);
    overflow-wrap: anywhere;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--wa-space-xs);
    justify-content: flex-end;
  }
`;

export {
  pcs_file_upload_styles_default
};
