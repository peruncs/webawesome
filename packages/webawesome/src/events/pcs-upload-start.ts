export interface WaPcsUploadStartEventDetail {
  id: string;
  attempt: number;
  file: File;
}

export class WaPcsUploadStartEvent extends Event {
  readonly detail: WaPcsUploadStartEventDetail;

  constructor(detail: WaPcsUploadStartEventDetail) {
    super('wa-pcs-upload-start', { bubbles: true, cancelable: false, composed: true });
    this.detail = detail;
  }
}

declare global {
  interface GlobalEventHandlersEventMap {
    'wa-pcs-upload-start': WaPcsUploadStartEvent;
  }
}
