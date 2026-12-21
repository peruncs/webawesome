/*! Copyright 2026 Fonticons, Inc. - https://webawesome.com/license */

// src/events/pcs-upload-start.ts
var WaPcsUploadStartEvent = class extends Event {
  constructor(detail) {
    super("wa-pcs-upload-start", { bubbles: true, cancelable: false, composed: true });
    this.detail = detail;
  }
};

export {
  WaPcsUploadStartEvent
};
