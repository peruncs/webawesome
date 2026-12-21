import type { LitElement } from 'lit';
import { PcsLocalizeController } from '../../utilities/pcs-localize.js';
import type { WebAwesomeFormAssociatedElement } from '../webawesome-form-associated-element.js';
import { type PcsFormLabels, type PcsLabels } from './labels.js';
type Constructor<T> = new (...args: any[]) => T;
/** What `PcsLocalized` adds to an element. */
export interface PcsLocalizedMembers {
    readonly localize: PcsLocalizeController;
    labels: PcsLabels;
}
/**
 * @internal Form controls inherit a `labels` getter for their `<label>` elements. The label map replaces it on purpose;
 * reading gives both types, so the subclass stays compatible, and writing takes a plain label map.
 */
export declare class PcsLocalizedFormElement extends WebAwesomeFormAssociatedElement {
    static defaultLabels: PcsLabels;
    readonly localize: PcsLocalizeController;
    get labels(): PcsFormLabels;
    set labels(value: PcsLabels);
}
type PcsLocalizedClass<T extends Constructor<LitElement>> = T extends typeof WebAwesomeFormAssociatedElement ? typeof PcsLocalizedFormElement : Constructor<PcsLocalizedMembers> & T & {
    defaultLabels: PcsLabels;
};
/**
 * Adds the localization controller, the `labels` property and attribute, and the static `defaultLabels`.
 *
 * @internal
 */
export declare function PcsLocalized<T extends Constructor<LitElement>>(Base: T): PcsLocalizedClass<T>;
export {};
