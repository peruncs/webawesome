/*! Copyright 2026 Fonticons, Inc. - https://webawesome.com/license */
import {
  PcsLocalizeController,
  getPcsDefaultLabels,
  pcsLabelsConverter,
  samePcsLabels,
  sanitizePcsLabels,
  setPcsDefaultLabels
} from "./chunk.SO4PKESG.js";
import {
  n
} from "./chunk.ETMMT5QJ.js";
import {
  __decorateClass
} from "./chunk.BDMHJI3Z.js";

// src/internal/pcs/localized.ts
function PcsLocalized(Base) {
  class PcsLocalized2 extends Base {
    constructor() {
      super(...arguments);
      /** @internal Resolves labels, the language and the text direction. */
      this.localize = new PcsLocalizeController(this);
      this.labelOverrides = {};
    }
    /** Label overrides for every instance of this element. Set it once, for example at page start. */
    static get defaultLabels() {
      return getPcsDefaultLabels(this);
    }
    static set defaultLabels(value) {
      setPcsDefaultLabels(this, value);
    }
    get labels() {
      return this.labelOverrides;
    }
    set labels(value) {
      const next = sanitizePcsLabels(value);
      if (!samePcsLabels(this.labelOverrides, next)) {
        this.labelOverrides = next;
      }
    }
  }
  __decorateClass([
    n({ attribute: "labels", converter: pcsLabelsConverter })
  ], PcsLocalized2.prototype, "labels", 1);
  return PcsLocalized2;
}

export {
  PcsLocalized
};
