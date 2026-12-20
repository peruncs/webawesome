import { RequiredValidator } from '../validators/required-validator.js';
import type { Validator } from '../webawesome-form-associated-element.js';
import type { PcsLocalizedMembers } from './localized.js';

/**
 * Core's required check with the message in the element's own language. `hasValue` names a property that is true while
 * the control holds a value, because an empty list counts as a value for Core.
 */
export const pcsRequiredValidator = (hasValue = 'hasValue'): Validator =>
  Object.assign(RequiredValidator({ validationProperty: hasValue }), {
    message: (element: unknown) => (element as PcsLocalizedMembers).localize.term('required'),
  });
