/*! Copyright 2026 Fonticons, Inc. - https://webawesome.com/license */

// src/events/pcs-crop-cancel.ts
var WaPcsCropCancelEvent = class extends Event {
  constructor() {
    super("wa-pcs-crop-cancel", { bubbles: true, cancelable: false, composed: true });
  }
};

export {
  WaPcsCropCancelEvent
};
