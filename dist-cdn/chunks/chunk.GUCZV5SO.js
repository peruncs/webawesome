/*! Copyright 2026 Fonticons, Inc. - https://webawesome.com/license */

// src/events/pcs-file-reject.ts
var WaPcsFileRejectEvent = class extends Event {
  constructor(detail) {
    super("wa-pcs-file-reject", { bubbles: true, cancelable: false, composed: true });
    this.detail = detail;
  }
};

export {
  WaPcsFileRejectEvent
};
