export interface WaPcsGridSelectionChangeEventDetail {
    selectedIds: string[];
}
export declare class WaPcsGridSelectionChangeEvent extends Event {
    readonly detail: WaPcsGridSelectionChangeEventDetail;
    constructor(detail: WaPcsGridSelectionChangeEventDetail);
}
declare global {
    interface GlobalEventHandlersEventMap {
        'wa-pcs-grid-selection-change': WaPcsGridSelectionChangeEvent;
    }
}
