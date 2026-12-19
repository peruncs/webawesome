export interface WaPcsUploadRetryEventDetail {
  id: string;
  attempt: number;
  file: File;
}

export class WaPcsUploadRetryEvent extends Event {
  readonly detail: WaPcsUploadRetryEventDetail;

  constructor(detail: WaPcsUploadRetryEventDetail) {
    super('wa-pcs-upload-retry', { bubbles: true, cancelable: false, composed: true });
    this.detail = detail;
  }
}

declare global {
  interface GlobalEventHandlersEventMap {
    'wa-pcs-upload-retry': WaPcsUploadRetryEvent;
  }
}
