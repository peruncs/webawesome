/*! Copyright 2026 Fonticons, Inc. - https://webawesome.com/license */
import {
  o,
  require_react
} from "./chunk.T2TGK4AS.js";
import {
  WaPcsFileUpload
} from "./chunk.FYND6KZZ.js";
import {
  __toESM
} from "./chunk.BDMHJI3Z.js";

// src/react/pcs-file-upload/index.ts
var React = __toESM(require_react(), 1);
var tagName = "wa-pcs-file-upload";
var reactWrapper = o({
  tagName,
  elementClass: WaPcsFileUpload,
  react: React,
  events: {
    onWaPcsFileReject: "wa-pcs-file-reject",
    onWaPcsUploadQueueChange: "wa-pcs-upload-queue-change",
    onWaPcsUploadStart: "wa-pcs-upload-start",
    onWaPcsUploadProgress: "wa-pcs-upload-progress",
    onWaPcsUploadComplete: "wa-pcs-upload-complete",
    onWaPcsUploadError: "wa-pcs-upload-error",
    onWaPcsUploadCancel: "wa-pcs-upload-cancel",
    onWaPcsUploadRetry: "wa-pcs-upload-retry"
  },
  displayName: "WaPcsFileUpload"
});
var pcs_file_upload_default = reactWrapper;

export {
  pcs_file_upload_default
};
