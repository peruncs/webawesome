import type { PcsImageCrop } from '../internal/pcs/image-geometry.js';
export interface WaPcsCropApplyEventDetail {
    /** The crop as fractions (0-1) of the oriented image. */
    crop: PcsImageCrop;
}
export declare class WaPcsCropApplyEvent extends Event {
    readonly detail: WaPcsCropApplyEventDetail;
    constructor(detail: WaPcsCropApplyEventDetail);
}
declare global {
    interface GlobalEventHandlersEventMap {
        'wa-pcs-crop-apply': WaPcsCropApplyEvent;
    }
}
