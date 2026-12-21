/*! Copyright 2026 Fonticons, Inc. - https://webawesome.com/license */

// src/events/pcs-upload-complete.ts
var WaPcsUploadCompleteEvent = class extends Event {
  constructor(detail) {
    super("wa-pcs-upload-complete", { bubbles: true, cancelable: false, composed: true });
    this.detail = detail;
  }
};

export {
  WaPcsUploadCompleteEvent
};
