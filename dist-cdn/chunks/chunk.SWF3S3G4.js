/*! Copyright 2026 Fonticons, Inc. - https://webawesome.com/license */
import {
  o,
  require_react
} from "./chunk.T2TGK4AS.js";
import {
  WaPcsImageCropper
} from "./chunk.HVHG6A4B.js";
import {
  __toESM
} from "./chunk.BDMHJI3Z.js";

// src/react/pcs-image-cropper/index.ts
var React = __toESM(require_react(), 1);
var tagName = "wa-pcs-image-cropper";
var reactWrapper = o({
  tagName,
  elementClass: WaPcsImageCropper,
  react: React,
  events: {
    onWaPcsCropApply: "wa-pcs-crop-apply",
    onWaPcsCropCancel: "wa-pcs-crop-cancel"
  },
  displayName: "WaPcsImageCropper"
});
var pcs_image_cropper_default = reactWrapper;

export {
  pcs_image_cropper_default
};
