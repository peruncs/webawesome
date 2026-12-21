/*! Copyright 2026 Fonticons, Inc. - https://webawesome.com/license */
import {
  RequiredValidator
} from "./chunk.GWSUX3V5.js";

// src/internal/pcs/required-validator.ts
var pcsRequiredValidator = (hasValue = "hasValue") => Object.assign(RequiredValidator({ validationProperty: hasValue }), {
  message: (element) => element.localize.term("required")
});

export {
  pcsRequiredValidator
};
