import type { ReactiveController, ReactiveControllerHost } from 'lit';
type PopupHost = ReactiveControllerHost & HTMLElement & {
    open: boolean;
};
export interface PopupOptions {
    /** False while the popup must stay closed, for example when the control is disabled. */
    available(): boolean;
    /** Runs after `wa-show`, before the popup is used. */
    opened?(): void;
    /** Runs after the popup closed, also when the element left the page. */
    closed?(): void;
    /** Runs before the popup closes because the user pressed Escape. */
    escaped?(): void;
}
/** True while an input method composes text. Its keys confirm, navigate or cancel the composition. */
export declare const isComposingKey: (event: KeyboardEvent) => boolean;
export declare class PopupController implements ReactiveController {
    private readonly host;
    private readonly options;
    /** True between a `wa-show` and a `wa-hide` that were not canceled. */
    isOpen: boolean;
    private listeners?;
    constructor(host: PopupHost, options: PopupOptions);
    hostUpdated(): void;
    hostDisconnected(): void;
    private close;
    private listen;
}
export {};
