/*! Copyright 2026 Fonticons, Inc. - https://webawesome.com/license */
import {
  clamp,
  computeTargetSize,
  cropSourceRect,
  replaceImageExtension
} from "./chunk.ZUJ6ZMD5.js";

// src/internal/pcs/image-processing.ts
var DEFAULT_IMAGE_QUALITY = 0.85;
async function renderImage(bitmap, sourceName, options, createSurface, checkpoint = () => {
}) {
  checkpoint();
  const { sx, sy, sw, sh } = cropSourceRect(bitmap.width, bitmap.height, options.crop);
  const { width, height } = computeTargetSize(sw, sh, options);
  const { canvas, encode } = createSurface(width, height);
  try {
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("Canvas 2D context is unavailable");
    }
    context.drawImage(bitmap, sx, sy, sw, sh, 0, 0, width, height);
    checkpoint();
    const requestedType = options.mimeType || "image/webp";
    const quality = typeof options.quality === "number" && Number.isFinite(options.quality) ? clamp(options.quality, 0, 1) : DEFAULT_IMAGE_QUALITY;
    const blob = await encode(requestedType, quality);
    checkpoint();
    if (!blob || blob.size === 0) {
      throw new Error(`The browser could not encode the image as ${requestedType}`);
    }
    const mimeType = blob.type || requestedType;
    return { blob, filename: replaceImageExtension(sourceName || "image", mimeType), mimeType, width, height };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
function imageLimitViolation(sourceWidth, sourceHeight, jobs, limits) {
  if (sourceWidth * sourceHeight > limits.sourcePixels) {
    return `the source image is ${sourceWidth}x${sourceHeight} pixels`;
  }
  if (jobs.length > limits.variants) {
    return `${jobs.length} variants were requested`;
  }
  let total = 0;
  for (const job of jobs) {
    const { sw, sh } = cropSourceRect(sourceWidth, sourceHeight, job.crop);
    const { width, height } = computeTargetSize(sw, sh, job);
    if (Math.max(width, height) > limits.outputDimension || width * height > limits.outputPixels) {
      return `an output is ${width}x${height} pixels`;
    }
    total += width * height;
  }
  return total > limits.totalOutputPixels ? `the outputs add up to ${total} pixels` : null;
}

export {
  DEFAULT_IMAGE_QUALITY,
  renderImage,
  imageLimitViolation
};
