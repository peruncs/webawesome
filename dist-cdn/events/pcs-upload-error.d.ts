export interface WaPcsUploadErrorEventDetail {
    id: string;
    attempt: number;
    file: File;
    error: Error;
}
export declare class WaPcsUploadErrorEvent extends Event {
    readonly detail: WaPcsUploadErrorEventDetail;
    constructor(detail: WaPcsUploadErrorEventDetail);
}
declare global {
    interface GlobalEventHandlersEventMap {
        'wa-pcs-upload-error': WaPcsUploadErrorEvent;
    }
}
