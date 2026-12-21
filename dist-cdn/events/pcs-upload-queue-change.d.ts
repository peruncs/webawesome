import type { PcsUploadItem } from '../utilities/pcs-upload.js';
export interface WaPcsUploadQueueChangeEventDetail {
    added: readonly PcsUploadItem[];
    removed: readonly PcsUploadItem[];
}
export declare class WaPcsUploadQueueChangeEvent extends Event {
    readonly detail: WaPcsUploadQueueChangeEventDetail;
    constructor(detail: WaPcsUploadQueueChangeEventDetail);
}
declare global {
    interface GlobalEventHandlersEventMap {
        'wa-pcs-upload-queue-change': WaPcsUploadQueueChangeEvent;
    }
}
