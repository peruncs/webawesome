/*! Copyright 2026 Fonticons, Inc. - https://webawesome.com/license */

// src/events/pcs-grid-selection-change.ts
var WaPcsGridSelectionChangeEvent = class extends Event {
  constructor(detail) {
    super("wa-pcs-grid-selection-change", { bubbles: true, cancelable: false, composed: true });
    this.detail = detail;
  }
};

export {
  WaPcsGridSelectionChangeEvent
};
