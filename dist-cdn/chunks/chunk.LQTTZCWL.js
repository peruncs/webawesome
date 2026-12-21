/*! Copyright 2026 Fonticons, Inc. - https://webawesome.com/license */

// src/utilities/pcs-upload.ts
var pcsAbortError = () => new DOMException("The operation was aborted.", "AbortError");
function isPcsAbortError(error) {
  return Boolean(error && typeof error === "object" && error.name === "AbortError");
}
function throwIfPcsAborted(signal) {
  if (signal?.aborted) {
    throw pcsAbortError();
  }
}
var DEFAULT_MESSAGES = {
  configuration: "The upload request is not configured correctly.",
  preparation: "The file could not be prepared for upload.",
  "invalid-result": "The upload transport returned an invalid result.",
  http: "The server refused the upload.",
  network: "The network connection failed.",
  timeout: "The upload timed out."
};
var PcsUploadError = class extends Error {
  /**
   * Recognizes errors by name and code, because a page can load this module twice, for example as a component bundle and
   * as a utility bundle.
   */
  static [Symbol.hasInstance](instance) {
    return instance instanceof Error && instance.name === "PcsUploadError";
  }
  constructor(code, messageOrOptions = {}) {
    const { message, status, retryAfterMs, cause } = typeof messageOrOptions === "string" ? { message: messageOrOptions } : messageOrOptions;
    super(message ?? (status === void 0 ? DEFAULT_MESSAGES[code] : `Upload failed with status ${status}.`));
    this.name = "PcsUploadError";
    this.code = code;
    this.status = status;
    this.retryAfterMs = retryAfterMs;
    this.cause = cause;
  }
};
function isPcsUploadSuccessStatus(status) {
  return typeof status === "number" && Number.isInteger(status) && status >= 200 && status <= 299;
}
function isPcsHttpStatus(status) {
  return typeof status === "number" && Number.isInteger(status) && status >= 100 && status <= 599;
}

export {
  pcsAbortError,
  isPcsAbortError,
  throwIfPcsAborted,
  PcsUploadError,
  isPcsUploadSuccessStatus,
  isPcsHttpStatus
};
