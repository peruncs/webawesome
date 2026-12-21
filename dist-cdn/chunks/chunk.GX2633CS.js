/*! Copyright 2026 Fonticons, Inc. - https://webawesome.com/license */

// src/events/pcs-upload-retry.ts
var WaPcsUploadRetryEvent = class extends Event {
  constructor(detail) {
    super("wa-pcs-upload-retry", { bubbles: true, cancelable: false, composed: true });
    this.detail = detail;
  }
};

export {
  WaPcsUploadRetryEvent
};
