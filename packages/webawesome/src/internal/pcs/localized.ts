// Shared label support for every `wa-pcs-*` element.

import type { LitElement } from 'lit';
import { property } from 'lit/decorators.js';
import { getPcsDefaultLabels, PcsLocalizeController, setPcsDefaultLabels } from '../../utilities/pcs-localize.js';
import type { WebAwesomeFormAssociatedElement } from '../webawesome-form-associated-element.js';
import { pcsLabelsConverter, samePcsLabels, sanitizePcsLabels, type PcsFormLabels, type PcsLabels } from './labels.js';

// Mixins need a constructor type that accepts any arguments.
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

type PcsLocalizedClass<T extends Constructor<LitElement>> = T extends typeof WebAwesomeFormAssociatedElement
  ? typeof PcsLocalizedFormElement
  : Constructor<PcsLocalizedMembers> & T & { defaultLabels: PcsLabels };

/**
 * Adds the localization controller, the `labels` property and attribute, and the static `defaultLabels`.
 *
 * @internal
 */
export function PcsLocalized<T extends Constructor<LitElement>>(Base: T) {
  // The manifest analyzer finds the members of a mixin only when the class has the name of the function.
  class PcsLocalized extends Base {
    /** Label overrides for every instance of this element. Set it once, for example at page start. */
    static get defaultLabels(): PcsLabels {
      return getPcsDefaultLabels(this);
    }

    static set defaultLabels(value: PcsLabels) {
      setPcsDefaultLabels(this, value);
    }

    /** @internal Resolves labels, the language and the text direction. */
    readonly localize = new PcsLocalizeController(this);

    private labelOverrides: PcsLabels = {};

    /**
     * Label overrides for this element, as an object or a JSON attribute. Unknown keys and invalid entries are ignored
     * and fall back to `defaultLabels`, then to the registered translations.
     */
    @property({ attribute: 'labels', converter: pcsLabelsConverter })
    get labels(): PcsLabels {
      return this.labelOverrides;
    }

    set labels(value: PcsLabels) {
      const next = sanitizePcsLabels(value);

      if (!samePcsLabels(this.labelOverrides, next)) {
        this.labelOverrides = next;
      }
    }
  }

  return PcsLocalized as unknown as PcsLocalizedClass<T>;
}
