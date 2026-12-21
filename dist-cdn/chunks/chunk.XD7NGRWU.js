/*! Copyright 2026 Fonticons, Inc. - https://webawesome.com/license */

// src/events/pcs-upload-queue-change.ts
var WaPcsUploadQueueChangeEvent = class extends Event {
  constructor(detail) {
    super("wa-pcs-upload-queue-change", { bubbles: true, cancelable: false, composed: true });
    this.detail = Object.freeze({ added: Object.freeze(detail.added), removed: Object.freeze(detail.removed) });
  }
};

export {
  WaPcsUploadQueueChangeEvent
};
