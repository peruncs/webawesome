export interface WaPcsUploadRetryEventDetail {
    id: string;
    attempt: number;
    file: File;
}
export declare class WaPcsUploadRetryEvent extends Event {
    readonly detail: WaPcsUploadRetryEventDetail;
    constructor(detail: WaPcsUploadRetryEventDetail);
}
declare global {
    interface GlobalEventHandlersEventMap {
        'wa-pcs-upload-retry': WaPcsUploadRetryEvent;
    }
}
