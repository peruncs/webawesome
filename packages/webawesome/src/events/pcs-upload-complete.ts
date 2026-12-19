export interface WaPcsUploadCompleteEventDetail {
  id: string;
  attempt: number;
  file: File;
  result: { status: number; body?: unknown };
}

export class WaPcsUploadCompleteEvent extends Event {
  readonly detail: WaPcsUploadCompleteEventDetail;

  constructor(detail: WaPcsUploadCompleteEventDetail) {
    super('wa-pcs-upload-complete', { bubbles: true, cancelable: false, composed: true });
    this.detail = detail;
  }
}

declare global {
  interface GlobalEventHandlersEventMap {
    'wa-pcs-upload-complete': WaPcsUploadCompleteEvent;
  }
}
