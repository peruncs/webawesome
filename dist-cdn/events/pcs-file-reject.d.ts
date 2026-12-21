import type { PcsFileRejection } from '../utilities/pcs-upload.js';
export interface WaPcsFileRejectEventDetail {
    rejected: readonly PcsFileRejection[];
}
export declare class WaPcsFileRejectEvent extends Event {
    readonly detail: WaPcsFileRejectEventDetail;
    constructor(detail: WaPcsFileRejectEventDetail);
}
declare global {
    interface GlobalEventHandlersEventMap {
        'wa-pcs-file-reject': WaPcsFileRejectEvent;
    }
}
