export class WaPcsCropCancelEvent extends Event {
  constructor() {
    super('wa-pcs-crop-cancel', { bubbles: true, cancelable: false, composed: true });
  }
}

declare global {
  interface GlobalEventHandlersEventMap {
    'wa-pcs-crop-cancel': WaPcsCropCancelEvent;
  }
}
