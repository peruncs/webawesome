/*! Copyright 2026 Fonticons, Inc. - https://webawesome.com/license */

// src/events/pcs-crop-apply.ts
var WaPcsCropApplyEvent = class extends Event {
  constructor(detail) {
    super("wa-pcs-crop-apply", { bubbles: true, cancelable: false, composed: true });
    this.detail = detail;
  }
};

export {
  WaPcsCropApplyEvent
};
