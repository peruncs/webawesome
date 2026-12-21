/*! Copyright 2026 Fonticons, Inc. - https://webawesome.com/license */

// src/events/pcs-upload-progress.ts
var WaPcsUploadProgressEvent = class extends Event {
  constructor(detail) {
    super("wa-pcs-upload-progress", { bubbles: true, cancelable: false, composed: true });
    this.detail = detail;
  }
};

export {
  WaPcsUploadProgressEvent
};
