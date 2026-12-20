import type { PcsUploadItem } from '../utilities/pcs-upload.js';

export interface WaPcsUploadQueueChangeEventDetail {
  added: readonly PcsUploadItem[];
  removed: readonly PcsUploadItem[];
}

export class WaPcsUploadQueueChangeEvent extends Event {
  readonly detail: WaPcsUploadQueueChangeEventDetail;

  constructor(detail: WaPcsUploadQueueChangeEventDetail) {
    super('wa-pcs-upload-queue-change', { bubbles: true, cancelable: false, composed: true });
    // Listeners share these lists with each other.
    this.detail = Object.freeze({ added: Object.freeze(detail.added), removed: Object.freeze(detail.removed) });
  }
}

declare global {
  interface GlobalEventHandlersEventMap {
    'wa-pcs-upload-queue-change': WaPcsUploadQueueChangeEvent;
  }
}
