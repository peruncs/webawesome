/*! Copyright 2026 Fonticons, Inc. - https://webawesome.com/license */

// src/events/pcs-upload-error.ts
var WaPcsUploadErrorEvent = class extends Event {
  constructor(detail) {
    super("wa-pcs-upload-error", { bubbles: true, cancelable: false, composed: true });
    this.detail = detail;
  }
};

export {
  WaPcsUploadErrorEvent
};
