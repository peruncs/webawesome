import type { Validator } from '../webawesome-form-associated-element.js';
/**
 * Core's required check with the message in the element's own language. `hasValue` names a property that is true while
 * the control holds a value, because an empty list counts as a value for Core.
 */
export declare const pcsRequiredValidator: (hasValue?: string) => Validator;
