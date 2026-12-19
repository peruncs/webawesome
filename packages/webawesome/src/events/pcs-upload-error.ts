export interface WaPcsUploadErrorEventDetail {
  id: string;
  attempt: number;
  file: File;
  error: Error;
}

export class WaPcsUploadErrorEvent extends Event {
  readonly detail: WaPcsUploadErrorEventDetail;

  constructor(detail: WaPcsUploadErrorEventDetail) {
    super('wa-pcs-upload-error', { bubbles: true, cancelable: false, composed: true });
    this.detail = detail;
  }
}

declare global {
  interface GlobalEventHandlersEventMap {
    'wa-pcs-upload-error': WaPcsUploadErrorEvent;
  }
}
