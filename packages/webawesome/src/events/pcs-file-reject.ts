export interface WaPcsFileRejectEventDetail {
  rejected: { file: File; reason: string }[];
}

export class WaPcsFileRejectEvent extends Event {
  readonly detail: WaPcsFileRejectEventDetail;

  constructor(detail: WaPcsFileRejectEventDetail) {
    super('wa-pcs-file-reject', { bubbles: true, cancelable: false, composed: true });
    this.detail = detail;
  }
}

declare global {
  interface GlobalEventHandlersEventMap {
    'wa-pcs-file-reject': WaPcsFileRejectEvent;
  }
}
