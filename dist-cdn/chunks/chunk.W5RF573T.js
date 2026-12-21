/*! Copyright 2026 Fonticons, Inc. - https://webawesome.com/license */

// src/internal/pcs/prepared-part.ts
var hasBrand = (type, key) => (value) => {
  try {
    Object.getOwnPropertyDescriptor(type().prototype, key).get.call(value);
    return true;
  } catch {
    return false;
  }
};
var isBlob = hasBrand(() => Blob, "size");
var isFile = hasBrand(() => File, "lastModified");
function isPreparedPart(value) {
  const part = value;
  return Boolean(
    part && typeof part.name === "string" && part.name && typeof part.filename === "string" && isBlob(part.blob)
  );
}

export {
  isBlob,
  isFile,
  isPreparedPart
};
