export interface WaPcsUploadProgressEventDetail {
  id: string;
  attempt: number;
  file: File;
  loaded: number;
  total?: number;
}

export class WaPcsUploadProgressEvent extends Event {
  readonly detail: WaPcsUploadProgressEventDetail;

  constructor(detail: WaPcsUploadProgressEventDetail) {
    super('wa-pcs-upload-progress', { bubbles: true, cancelable: false, composed: true });
    this.detail = detail;
  }
}

declare global {
  interface GlobalEventHandlersEventMap {
    'wa-pcs-upload-progress': WaPcsUploadProgressEvent;
  }
}
