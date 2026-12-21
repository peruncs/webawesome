/*! Copyright 2026 Fonticons, Inc. - https://webawesome.com/license */
import {
  DEFAULT_IMAGE_QUALITY,
  imageLimitViolation,
  renderImage
} from "../chunks/chunk.JX6U4FZF.js";
import {
  isPcsAbortError,
  pcsAbortError,
  throwIfPcsAborted
} from "../chunks/chunk.LQTTZCWL.js";
import {
  isBlob,
  isPreparedPart
} from "../chunks/chunk.W5RF573T.js";
import "../chunks/chunk.Y32FJWPO.js";
import {
  replaceImageExtension
} from "../chunks/chunk.ZUJ6ZMD5.js";
import {
  getBasePath
} from "../chunks/chunk.NX2QTWKA.js";
import "../chunks/chunk.BDMHJI3Z.js";

// src/utilities/pcs-image-prepare.ts
var PcsImagePrepareError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "PcsImagePrepareError";
  }
};
var DEFAULT_WORKER_TIMEOUT = 3e4;
var DEFAULT_MAIN_THREAD_LIMITS = {
  fileBytes: 10 * 1024 * 1024,
  sourcePixels: 5e7,
  outputDimension: 8192,
  outputPixels: 16777216,
  variants: 8,
  totalOutputPixels: 5e7
};
var nextRequestId = 0;
var SIZE_OPTIONS = ["width", "height", "maxWidth", "maxHeight"];
var sizeOf = (options) => Object.fromEntries(SIZE_OPTIONS.filter((name) => Number(options[name]) > 0).map((name) => [name, options[name]]));
var hasSize = (options) => Object.keys(sizeOf(options)).length > 0;
function buildJobs(file, ctx, options) {
  const crop = options.crop ?? options.crops?.[ctx.id] ?? options.getCrop?.({ ...ctx, file });
  const variants = options.variants?.length ? options.variants : [{ name: "original" }];
  return variants.map(
    (variant) => resolveAvif(
      {
        name: variant.name,
        options: {
          crop,
          quality: variant.quality ?? options.quality,
          mimeType: variant.mimeType ?? options.mimeType,
          ...sizeOf(hasSize(variant) ? variant : options)
        }
      },
      options
    )
  );
}
function resolveAvif(job, options) {
  if (job.options.mimeType !== "image/avif") {
    return job;
  }
  if (options.avif?.encoder) {
    return { ...job, encodeAvif: true, options: { ...job.options, mimeType: "image/png" } };
  }
  if (options.avif?.fallbackToWebP === false) {
    throw new PcsImagePrepareError("AVIF encoding is not available");
  }
  return { ...job, options: { ...job.options, mimeType: "image/webp" } };
}
function applyAvifEncoder(job, processed, options, signal) {
  const encoder = options.avif?.encoder;
  if (!job.encodeAvif || !encoder) {
    return Promise.resolve(processed);
  }
  return encoder(processed.blob, { quality: job.options.quality ?? DEFAULT_IMAGE_QUALITY, signal }).then((encoded) => {
    if (!isBlob(encoded) || encoded.size === 0) {
      throw new PcsImagePrepareError("The AVIF encoder returned no image data");
    }
    if (encoded.type.toLowerCase() !== "image/avif") {
      throw new PcsImagePrepareError("The AVIF encoder must return an image/avif Blob");
    }
    return { blob: encoded, filename: replaceImageExtension(processed.filename, "image/avif") };
  });
}
function startWorker({ createWorker, workerUrl }) {
  if (createWorker) {
    return { worker: createWorker(), revoke() {
    } };
  }
  const script = workerUrl ?? (import.meta.url.includes("/dist-cdn/") ? getBasePath("utilities/pcs-image-worker.js") : null);
  if (!script) {
    return null;
  }
  const url = new URL(script, document.baseURI);
  if (url.origin === new URL(document.baseURI).origin) {
    return { worker: new Worker(url, { type: "module" }), revoke() {
    } };
  }
  const bootstrap = new Blob([`import ${JSON.stringify(url.href)};`], { type: "text/javascript" });
  const bootstrapUrl = URL.createObjectURL(bootstrap);
  try {
    return { worker: new Worker(bootstrapUrl, { type: "module" }), revoke: () => URL.revokeObjectURL(bootstrapUrl) };
  } catch (error) {
    URL.revokeObjectURL(bootstrapUrl);
    throw error;
  }
}
async function processInWorker({ worker, revoke }, file, jobs, options, signal) {
  const id = `pcs-image-${++nextRequestId}`;
  const timeout = options.workerTimeout ?? DEFAULT_WORKER_TIMEOUT;
  let timer;
  let onAbort;
  try {
    return await new Promise((resolve, reject) => {
      const fail = (message) => reject(new PcsImagePrepareError(message));
      onAbort = () => reject(pcsAbortError());
      signal.addEventListener("abort", onAbort, { once: true });
      if (timeout > 0 && Number.isFinite(timeout)) {
        timer = setTimeout(() => fail(`The image worker did not answer within ${timeout}ms`), timeout);
      }
      worker.onerror = (event) => fail(event.message || "Image worker failed");
      worker.onmessageerror = () => fail("The image worker sent an unreadable message");
      worker.onmessage = (event) => {
        const data = event.data;
        if (data?.id !== id) {
          return;
        }
        if (!data.ok) {
          fail(data.error || "Image preparation failed");
          return;
        }
        const results = jobs.length > 1 ? data.parts : [{ name: jobs[0].name, part: data.part }];
        const isComplete = Array.isArray(results) && results.length === jobs.length && jobs.every((job, index) => results[index]?.name === job.name && isPreparedPart(results[index].part));
        if (isComplete) {
          resolve(results.map((result) => result.part));
        } else {
          fail("The image worker returned incomplete image data");
        }
      };
      worker.postMessage(
        jobs.length > 1 ? { id, file, jobs: jobs.map((job) => ({ name: job.name, options: job.options })) } : { id, file, options: jobs[0].options }
      );
    });
  } finally {
    clearTimeout(timer);
    if (onAbort) {
      signal.removeEventListener("abort", onAbort);
    }
    worker.terminate();
    revoke();
  }
}
async function probeImageSize(file) {
  const url = URL.createObjectURL(file);
  try {
    return await new Promise((resolve) => {
      const image = new Image();
      image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
      image.onerror = () => resolve(null);
      image.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}
function createCanvasSurface(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return { canvas, encode: (type, quality) => new Promise((resolve) => canvas.toBlob(resolve, type, quality)) };
}
async function processOnMainThread(file, jobs, limits, signal) {
  if (typeof createImageBitmap !== "function" || typeof document === "undefined") {
    throw new Error("main-thread image processing is not available");
  }
  const checkpoint = () => throwIfPcsAborted(signal);
  const jobOptions = jobs.map((job) => job.options);
  const checkLimits = (size2) => {
    const violation = imageLimitViolation(size2.width, size2.height, jobOptions, limits);
    if (violation) {
      throw new Error(`too large for main-thread processing: ${violation}`);
    }
  };
  if (file.size > limits.fileBytes) {
    throw new Error("the file is too large for main-thread processing");
  }
  checkpoint();
  const size = await probeImageSize(file);
  checkpoint();
  if (size) {
    checkLimits(size);
  }
  const bitmap = await createImageBitmap(file);
  try {
    checkLimits(bitmap);
    const results = [];
    for (const options of jobOptions) {
      results.push(await renderImage(bitmap, file.name, options, createCanvasSurface, checkpoint));
    }
    return results;
  } finally {
    bitmap.close();
  }
}
async function processImage(file, jobs, options, signal) {
  let reason = "worker unavailable";
  try {
    const worker = startWorker(options);
    if (worker) {
      return await processInWorker(worker, file, jobs, options, signal);
    }
  } catch (error) {
    if (isPcsAbortError(error)) {
      throw error;
    }
    reason = errorMessage(error);
  }
  try {
    return await processOnMainThread(
      file,
      jobs,
      { ...DEFAULT_MAIN_THREAD_LIMITS, ...options.mainThreadLimits },
      signal
    );
  } catch (error) {
    throwIfPcsAborted(signal);
    throw new PcsImagePrepareError(`Image preparation failed (${reason}): ${errorMessage(error)}`);
  }
}
function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}
function createImagePrepare(options = {}) {
  return async (file, ctx) => {
    throwIfPcsAborted(ctx.signal);
    const { crop, crops, getCrop, variants, mimeType } = options;
    if (!(crop || crops || getCrop || variants?.length || mimeType || hasSize(options))) {
      return [{ name: "original", blob: file, filename: file.name }];
    }
    const jobs = buildJobs(file, ctx, options);
    const processed = await processImage(file, jobs, options, ctx.signal);
    const parts = [];
    for (const [index, job] of jobs.entries()) {
      const { blob, filename } = await applyAvifEncoder(job, processed[index], options, ctx.signal);
      throwIfPcsAborted(ctx.signal);
      parts.push({ name: job.name, blob, filename });
    }
    return parts;
  };
}
export {
  PcsImagePrepareError,
  createImagePrepare
};
