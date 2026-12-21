/*! Copyright 2026 Fonticons, Inc. - https://webawesome.com/license */

// src/events/pcs-upload-cancel.ts
var WaPcsUploadCancelEvent = class extends Event {
  constructor(detail) {
    super("wa-pcs-upload-cancel", { bubbles: true, cancelable: false, composed: true });
    this.detail = detail;
  }
};

export {
  WaPcsUploadCancelEvent
};
