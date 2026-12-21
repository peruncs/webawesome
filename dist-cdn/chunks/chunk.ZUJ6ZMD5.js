/*! Copyright 2026 Fonticons, Inc. - https://webawesome.com/license */

// src/internal/pcs/image-geometry.ts
var clamp = (value, min, max) => Math.min(max, Math.max(min, value));
var EXTENSIONS = {
  "image/webp": ".webp",
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/avif": ".avif",
  "image/gif": ".gif"
};
function replaceImageExtension(filename, mimeType) {
  const base = (filename || "image").replace(/\.[a-zA-Z0-9]{1,8}$/, "") || "image";
  const extension = EXTENSIONS[(mimeType || "").toLowerCase()] ?? ".webp";
  return `${base}${extension}`;
}
function normalizeImageCrop(crop) {
  if (!crop || typeof crop !== "object") {
    return { x: 0, y: 0, width: 1, height: 1 };
  }
  const finite = (value, fallback) => typeof value === "number" && Number.isFinite(value) ? value : fallback;
  const x = clamp(finite(crop.x, 0), 0, 0.999);
  const y = clamp(finite(crop.y, 0), 0, 0.999);
  const width = clamp(finite(crop.width, 1 - x), 1e-4, 1 - x);
  const height = clamp(finite(crop.height, 1 - y), 1e-4, 1 - y);
  return { x, y, width, height };
}
function cropSourceRect(sourceWidth, sourceHeight, crop) {
  const normalized = normalizeImageCrop(crop);
  const width = Math.max(1, Math.round(sourceWidth));
  const height = Math.max(1, Math.round(sourceHeight));
  const sx = clamp(Math.round(normalized.x * width), 0, Math.max(0, width - 1));
  const sy = clamp(Math.round(normalized.y * height), 0, Math.max(0, height - 1));
  return {
    sx,
    sy,
    sw: Math.max(1, Math.min(width - sx, Math.round(normalized.width * width))),
    sh: Math.max(1, Math.min(height - sy, Math.round(normalized.height * height)))
  };
}
var positive = (value, fallback) => typeof value === "number" && Number.isFinite(value) && value > 0 ? value : fallback;
function computeTargetSize(sourceWidth, sourceHeight, options = {}) {
  const sw = Math.max(1, Math.round(sourceWidth));
  const sh = Math.max(1, Math.round(sourceHeight));
  const requestedWidth = Math.round(positive(options.width, 0));
  const requestedHeight = Math.round(positive(options.height, 0));
  if (requestedWidth && requestedHeight) {
    return { width: requestedWidth, height: requestedHeight };
  }
  if (requestedWidth) {
    return { width: requestedWidth, height: Math.max(1, Math.round(sh * requestedWidth / sw)) };
  }
  if (requestedHeight) {
    return { width: Math.max(1, Math.round(sw * requestedHeight / sh)), height: requestedHeight };
  }
  const maxWidth = positive(options.maxWidth, Number.POSITIVE_INFINITY);
  const maxHeight = positive(options.maxHeight, Number.POSITIVE_INFINITY);
  const scale = Math.min(maxWidth / sw, maxHeight / sh, 1);
  return {
    width: Math.max(1, Math.round(sw * scale)),
    height: Math.max(1, Math.round(sh * scale))
  };
}
var MIN_CROP_SIDE = 0.02;
var FULL_CROP = { x: 0, y: 0, width: 1, height: 1 };
function fitCrop(crop, ratio, imageRatio) {
  const { x, y, width: wanted, height: free } = normalizeImageCrop(crop);
  if (ratio === null) {
    return { x, y, width: wanted, height: free };
  }
  const fractionRatio = ratio / imageRatio;
  const width = Math.min(wanted, 1, fractionRatio);
  const height = width / fractionRatio;
  return {
    x: clamp(x + (wanted - width) / 2, 0, 1 - width),
    y: clamp(y + (free - height) / 2, 0, 1 - height),
    width,
    height
  };
}
var largestCrop = (ratio, imageRatio) => fitCrop(FULL_CROP, ratio, imageRatio);
function moveCrop(crop, dx, dy) {
  return {
    ...crop,
    x: clamp(crop.x + dx, 0, 1 - crop.width),
    y: clamp(crop.y + dy, 0, 1 - crop.height)
  };
}
function resizeCrop(crop, dx, dy, ratio, imageRatio) {
  const maxWidth = 1 - crop.x;
  const maxHeight = 1 - crop.y;
  const width = clamp(crop.width + dx, Math.min(MIN_CROP_SIDE, maxWidth), maxWidth);
  if (ratio === null) {
    return { ...crop, width, height: clamp(crop.height + dy, Math.min(MIN_CROP_SIDE, maxHeight), maxHeight) };
  }
  const fractionRatio = ratio / imageRatio;
  const height = Math.min(width / fractionRatio, maxHeight);
  return { ...crop, width: height * fractionRatio, height };
}

export {
  clamp,
  replaceImageExtension,
  normalizeImageCrop,
  cropSourceRect,
  computeTargetSize,
  fitCrop,
  largestCrop,
  moveCrop,
  resizeCrop
};
