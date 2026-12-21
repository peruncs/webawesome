export interface WaPcsUploadProgressEventDetail {
    id: string;
    attempt: number;
    file: File;
    loaded: number;
    total?: number;
}
export declare class WaPcsUploadProgressEvent extends Event {
    readonly detail: WaPcsUploadProgressEventDetail;
    constructor(detail: WaPcsUploadProgressEventDetail);
}
declare global {
    interface GlobalEventHandlersEventMap {
        'wa-pcs-upload-progress': WaPcsUploadProgressEvent;
    }
}
