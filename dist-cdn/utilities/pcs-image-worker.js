/*! Copyright 2026 Fonticons, Inc. - https://webawesome.com/license */
import {
  renderImage
} from "../chunks/chunk.JX6U4FZF.js";
import "../chunks/chunk.ZUJ6ZMD5.js";
import "../chunks/chunk.BDMHJI3Z.js";

// src/utilities/pcs-image-worker.ts
var scope = globalThis;
function createSurface(width, height) {
  if (typeof OffscreenCanvas === "undefined") {
    throw new Error("OffscreenCanvas is not available");
  }
  const canvas = new OffscreenCanvas(width, height);
  return { canvas, encode: (type, quality) => canvas.convertToBlob({ type, quality }) };
}
async function processRequest(file, request) {
  const { id } = request;
  const render = async (bitmap2, name, options = {}) => {
    const { width, height, ...part } = await renderImage(bitmap2, file.name, options, createSurface);
    return { name, part: { name, ...part }, width, height };
  };
  let bitmap;
  try {
    if (typeof createImageBitmap !== "function") {
      throw new Error("createImageBitmap is not available");
    }
    bitmap = await createImageBitmap(file);
    if (Array.isArray(request.jobs) && request.jobs.length > 0) {
      const parts = [];
      for (const [index, job] of request.jobs.entries()) {
        parts.push(await render(bitmap, job?.name || `variant-${index + 1}`, job?.options));
      }
      scope.postMessage({ id, ok: true, parts });
    } else {
      const { part, width, height } = await render(bitmap, "prepared", request.options);
      scope.postMessage({ id, ok: true, part, width, height });
    }
  } catch (error) {
    scope.postMessage({ id, ok: false, error: error instanceof Error ? error.message : String(error) });
  } finally {
    bitmap?.close?.();
  }
}
function handleMessage(event) {
  const request = event.data;
  if (!request || typeof request.id !== "string") {
    return;
  }
  if (request.file) {
    void processRequest(request.file, request);
  } else {
    scope.postMessage({ id: request.id, ok: false, error: "Missing file" });
  }
}
var isWorkerScope = typeof scope.postMessage === "function" && typeof document === "undefined" && typeof globalThis.process === "undefined";
if (isWorkerScope) {
  scope.onmessage = handleMessage;
}
