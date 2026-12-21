export interface WaPcsUploadCompleteEventDetail {
    id: string;
    attempt: number;
    file: File;
    result: {
        status: number;
        body?: unknown;
    };
}
export declare class WaPcsUploadCompleteEvent extends Event {
    readonly detail: WaPcsUploadCompleteEventDetail;
    constructor(detail: WaPcsUploadCompleteEventDetail);
}
declare global {
    interface GlobalEventHandlersEventMap {
        'wa-pcs-upload-complete': WaPcsUploadCompleteEvent;
    }
}
