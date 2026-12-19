export interface WaPcsGridSelectionChangeEventDetail {
  selectedIds: string[];
}

export class WaPcsGridSelectionChangeEvent extends Event {
  readonly detail: WaPcsGridSelectionChangeEventDetail;

  constructor(detail: WaPcsGridSelectionChangeEventDetail) {
    super('wa-pcs-grid-selection-change', { bubbles: true, cancelable: false, composed: true });
    this.detail = detail;
  }
}

declare global {
  interface GlobalEventHandlersEventMap {
    'wa-pcs-grid-selection-change': WaPcsGridSelectionChangeEvent;
  }
}
