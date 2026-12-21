/*! Copyright 2026 Fonticons, Inc. - https://webawesome.com/license */

// src/internal/pcs/file-selection.ts
function fileMatchesAccept(file, accept) {
  const tokens = (accept ?? "").split(",").map((token) => token.trim().toLowerCase()).filter(Boolean);
  if (tokens.length === 0) {
    return true;
  }
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return tokens.some((token) => {
    if (token.endsWith("/*")) {
      return type.startsWith(token.slice(0, -1));
    }
    return token.includes("/") ? type === token : name.endsWith(token.startsWith(".") ? token : `.${token}`);
  });
}
var limitOf = (value) => typeof value === "number" && Number.isFinite(value) && value > 0 ? value : Number.POSITIVE_INFINITY;
function validatePcsFiles(files, limits = {}) {
  const maxFileSize = limitOf(limits.maxFileSize);
  const batchCapacity = limits.multiple ? Math.floor(limitOf(limits.maxFiles)) : 1;
  const capacity = Math.min(batchCapacity, Math.max(0, Math.floor(limits.capacity ?? batchCapacity)));
  const accepted = [];
  const rejected = [];
  for (const file of Array.from(files)) {
    if (!fileMatchesAccept(file, limits.accept)) {
      rejected.push({ file, reason: "type" });
    } else if (file.size > maxFileSize) {
      rejected.push({ file, reason: "size" });
    } else if (accepted.length >= capacity) {
      rejected.push({ file, reason: "count" });
    } else {
      accepted.push(file);
    }
  }
  return { accepted, rejected };
}
var REJECTION_TERMS = { type: "fileTypeNotAllowed", size: "fileTooLarge", count: "tooManyFiles" };
function rejectionTerms(rejected) {
  const reasons = Object.keys(REJECTION_TERMS);
  return reasons.filter((reason) => rejected.some((entry) => entry.reason === reason)).map((reason) => REJECTION_TERMS[reason]);
}

export {
  fileMatchesAccept,
  validatePcsFiles,
  rejectionTerms
};
