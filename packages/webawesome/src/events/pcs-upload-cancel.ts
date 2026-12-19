export interface WaPcsUploadCancelEventDetail {
  id: string;
  attempt: number;
  file: File;
}

export class WaPcsUploadCancelEvent extends Event {
  readonly detail: WaPcsUploadCancelEventDetail;

  constructor(detail: WaPcsUploadCancelEventDetail) {
    super('wa-pcs-upload-cancel', { bubbles: true, cancelable: false, composed: true });
    this.detail = detail;
  }
}

declare global {
  interface GlobalEventHandlersEventMap {
    'wa-pcs-upload-cancel': WaPcsUploadCancelEvent;
  }
}
