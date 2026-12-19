export interface WaPcsCropApplyEventDetail {
  crop: { x: number; y: number; width: number; height: number };
}

export class WaPcsCropApplyEvent extends Event {
  readonly detail: WaPcsCropApplyEventDetail;

  constructor(detail: WaPcsCropApplyEventDetail) {
    super('wa-pcs-crop-apply', { bubbles: true, cancelable: false, composed: true });
    this.detail = detail;
  }
}

declare global {
  interface GlobalEventHandlersEventMap {
    'wa-pcs-crop-apply': WaPcsCropApplyEvent;
  }
}
