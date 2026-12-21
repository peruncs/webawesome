export interface WaPcsUploadCancelEventDetail {
    id: string;
    attempt: number;
    file: File;
}
export declare class WaPcsUploadCancelEvent extends Event {
    readonly detail: WaPcsUploadCancelEventDetail;
    constructor(detail: WaPcsUploadCancelEventDetail);
}
declare global {
    interface GlobalEventHandlersEventMap {
        'wa-pcs-upload-cancel': WaPcsUploadCancelEvent;
    }
}
