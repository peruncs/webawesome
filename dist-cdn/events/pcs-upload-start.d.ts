export interface WaPcsUploadStartEventDetail {
    id: string;
    attempt: number;
    file: File;
}
export declare class WaPcsUploadStartEvent extends Event {
    readonly detail: WaPcsUploadStartEventDetail;
    constructor(detail: WaPcsUploadStartEventDetail);
}
declare global {
    interface GlobalEventHandlersEventMap {
        'wa-pcs-upload-start': WaPcsUploadStartEvent;
    }
}
