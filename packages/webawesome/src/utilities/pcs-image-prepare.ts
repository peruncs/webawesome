import { getBasePath } from './base-path.js';
import type { PcsImageWorkerOptions, PcsImageWorkerRequest, PcsImageWorkerResponse } from './pcs-image-worker.js';
import { computeTargetSize, replaceImageExtension } from './pcs-image-worker.js';
import type { PcsPreparedPart, PcsUploadContext, PcsUploadPrepare } from './pcs-upload.js';
import { pcsAbortError, throwIfPcsAborted } from './pcs-upload.js';

/** Normalized crop rectangle: x, y, width and height are fractions (0-1) of the oriented image. */
export interface PcsImageCrop {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** One prepared output variant. */
export interface PcsImageVariant {
  name: string;
  maxWidth?: number;
  maxHeight?: number;
  width?: number;
  height?: number;
  mimeType?: string;
  quality?: number;
}

/** Host-supplied AVIF encoder adapter. Keeps WASM loading under the host's control. */
export interface PcsAvifEncoder {
  (blob: Blob, options: { quality: number; signal?: AbortSignal }): Promise<Blob>;
}

/** Options for `createImagePrepare()`. */
export interface PcsImagePrepareOptions {
  /** Explicit worker script URL (or cross-origin URL, bootstrapped through a short module Blob). */
  workerUrl?: string;
  /** Host worker factory; takes priority over `workerUrl`. */
  createWorker?: () => Worker;
  maxWidth?: number;
  maxHeight?: number;
  width?: number;
  height?: number;
  quality?: number;
  mimeType?: string;
  crop?: PcsImageCrop;
  /** Crops keyed by queue item ID (from `PcsUploadContext.id`). */
  crops?: Record<string, PcsImageCrop>;
  /** Resolves a crop from the queue context when `crops` has no entry. */
  getCrop?: (ctx: PcsUploadContext & { file: File }) => PcsImageCrop | undefined;
  variants?: readonly PcsImageVariant[];
  /** Largest file (bytes) allowed to fall back to main-thread processing; default 10 MiB. */
  mainThreadLimitBytes?: number;
  /** Optional AVIF support. Without an encoder, requests fall back to WebP unless disabled. */
  avif?: { encoder?: PcsAvifEncoder; fallbackToWebP?: boolean };
}

/** Recoverable preparation failure. */
export class PcsImagePrepareError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PcsImagePrepareError';
  }
}

const DEFAULT_MAIN_THREAD_LIMIT = 10 * 1024 * 1024;
let nextRequestId = 0;

interface PrepareJob {
  name: string;
  options: PcsImageWorkerOptions;
  encodeAvif?: boolean;
}

interface ProcessedPart {
  blob: Blob;
  filename: string;
  width?: number;
  height?: number;
  mimeType: string;
}

function isCdnBuild(): boolean {
  try {
    return import.meta.url.includes('/dist-cdn/');
  } catch {
    return false;
  }
}

function abortError(): Error {
  return pcsAbortError();
}

function clampCrop(crop: PcsImageCrop | undefined): PcsImageCrop {
  if (!crop || typeof crop !== 'object') {
    return { x: 0, y: 0, width: 1, height: 1 };
  }

  const finite = (value: unknown, fallback: number) =>
    typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  const x = Math.min(1, Math.max(0, finite(crop.x, 0)));
  const y = Math.min(1, Math.max(0, finite(crop.y, 0)));
  const width = Math.min(1 - x, Math.max(0.0001, finite(crop.width, 1)));
  const height = Math.min(1 - y, Math.max(0.0001, finite(crop.height, 1)));

  return { x, y, width, height };
}

function hasDimensions(options: PcsImagePrepareOptions): boolean {
  return [options.width, options.height, options.maxWidth, options.maxHeight].some(
    value => typeof value === 'number' && Number.isFinite(value) && value > 0,
  );
}

function buildJobs(file: File, ctx: PcsUploadContext, options: PcsImagePrepareOptions): PrepareJob[] {
  const crop =
    options.crop ??
    (options.crops && ctx.id ? options.crops[ctx.id] : undefined) ??
    options.getCrop?.({ ...ctx, file });

  const jobs: PrepareJob[] = [];

  if (options.variants && options.variants.length > 0) {
    for (const variant of options.variants) {
      const variantHasDimensions = [variant.width, variant.height, variant.maxWidth, variant.maxHeight].some(
        value => typeof value === 'number' && Number.isFinite(value) && value > 0,
      );
      const jobOptions: PcsImageWorkerOptions = {
        crop,
        quality: variant.quality ?? options.quality,
        mimeType: variant.mimeType ?? options.mimeType,
        ...(variantHasDimensions
          ? {}
          : {
              maxWidth: options.maxWidth,
              maxHeight: options.maxHeight,
              width: options.width,
              height: options.height,
            }),
        ...(variant.maxWidth !== undefined ? { maxWidth: variant.maxWidth } : {}),
        ...(variant.maxHeight !== undefined ? { maxHeight: variant.maxHeight } : {}),
        ...(variant.width !== undefined ? { width: variant.width } : {}),
        ...(variant.height !== undefined ? { height: variant.height } : {}),
      };
      jobs.push({ name: variant.name || 'variant', options: jobOptions });
    }
  } else {
    jobs.push({
      name: 'original',
      options: {
        crop,
        maxWidth: options.maxWidth,
        maxHeight: options.maxHeight,
        width: options.width,
        height: options.height,
        quality: options.quality,
        mimeType: options.mimeType,
      },
    });
  }

  return jobs.map(job => resolveAvif(job, options));
}

function resolveAvif(job: PrepareJob, options: PcsImagePrepareOptions): PrepareJob {
  if (job.options.mimeType !== 'image/avif') {
    return job;
  }

  if (options.avif?.encoder) {
    return { ...job, encodeAvif: true, options: { ...job.options, mimeType: 'image/webp' } };
  }

  if (options.avif?.fallbackToWebP === false) {
    throw new PcsImagePrepareError('AVIF encoding is not available');
  }

  return { ...job, options: { ...job.options, mimeType: 'image/webp' } };
}

function applyAvifEncoder(
  job: PrepareJob,
  processed: ProcessedPart,
  options: PcsImagePrepareOptions,
  signal: AbortSignal,
): Promise<ProcessedPart> {
  const encoder = options.avif?.encoder;

  if (!job.encodeAvif || !encoder) {
    return Promise.resolve(processed);
  }

  return encoder(processed.blob, { quality: job.options.quality ?? 0.85, signal }).then(encoded => {
    if (!(encoded instanceof Blob) || encoded.size === 0) {
      throw new PcsImagePrepareError('The AVIF encoder returned no image data');
    }

    const blob = encoded.type === 'image/avif' ? encoded : new Blob([encoded], { type: 'image/avif' });

    return {
      blob,
      filename: replaceImageExtension(processed.filename, 'image/avif'),
      width: processed.width,
      height: processed.height,
      mimeType: 'image/avif',
    };
  });
}

function resolveWorkerUrl(options: PcsImagePrepareOptions): string | null {
  if (options.createWorker) {
    return null;
  }

  if (options.workerUrl) {
    return options.workerUrl;
  }

  if (isCdnBuild() && typeof document !== 'undefined') {
    const raw = getBasePath('utilities/pcs-image-worker.js');

    try {
      return new URL(raw, document.baseURI).href;
    } catch {
      return raw;
    }
  }

  return null;
}

function createWorkerInstance(url: string, options: PcsImagePrepareOptions): { worker: Worker; revoke: () => void } {
  if (options.createWorker) {
    return { worker: options.createWorker(), revoke: () => {} };
  }

  let target = url;
  let bootstrapUrl: string | null = null;
  const canUseUrls =
    typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function' && typeof Blob !== 'undefined';

  try {
    if (typeof document !== 'undefined' && canUseUrls) {
      const resolved = new URL(url, document.baseURI);
      const pageOrigin = new URL(document.baseURI).origin;

      if (resolved.origin !== pageOrigin) {
        const code = `import ${JSON.stringify(resolved.href)};`;
        bootstrapUrl = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
        target = bootstrapUrl;
      } else {
        target = resolved.href;
      }
    }
  } catch {
    target = url;
  }

  let revoked = false;
  const revoke = () => {
    if (revoked || !bootstrapUrl) {
      return;
    }

    revoked = true;

    try {
      URL.revokeObjectURL(bootstrapUrl);
    } catch {
      // Revoking an already released URL must not mask the real result.
    }
  };

  try {
    return { worker: new Worker(target, { type: 'module' }), revoke };
  } catch (error) {
    revoke();
    throw error;
  }
}

interface WorkerSession {
  worker: Worker;
  revoke: () => void;
  requestId: string;
}

function runWorkerJob(
  session: WorkerSession,
  job: PrepareJob,
  file: Blob,
  signal: AbortSignal,
): Promise<PcsImageWorkerResponse> {
  const { worker, requestId } = session;

  return new Promise<PcsImageWorkerResponse>((resolve, reject) => {
    let settled = false;

    const cleanup = () => {
      worker.onmessage = null;
      worker.onerror = null;
      signal.removeEventListener('abort', onAbort);
    };
    const finish = (fn: () => void) => {
      if (settled) {
        return;
      }

      settled = true;
      cleanup();
      fn();
    };
    const onAbort = () => {
      try {
        const cancel: PcsImageWorkerRequest = { id: requestId, cancel: true };
        worker.postMessage(cancel);
      } catch {
        // The worker may already be gone; abort still resolves the promise.
      }
      finish(() => reject(abortError()));
    };

    if (signal.aborted) {
      onAbort();
      return;
    }

    worker.onmessage = (event: MessageEvent) => {
      const data = event.data as PcsImageWorkerResponse | null | undefined;

      if (!data || data.id !== requestId) {
        return;
      }

      if (data.ok && data.part) {
        finish(() => resolve(data));
      } else {
        finish(() => reject(new PcsImagePrepareError(data.error || 'Image preparation failed')));
      }
    };
    worker.onerror = (event: ErrorEvent) => {
      finish(() => reject(new PcsImagePrepareError(event.message || 'Image worker failed')));
    };
    signal.addEventListener('abort', onAbort, { once: true });

    try {
      const request: PcsImageWorkerRequest = { id: requestId, file, options: job.options };
      worker.postMessage(request);
    } catch (error) {
      finish(() => reject(error instanceof Error ? error : new PcsImagePrepareError(String(error))));
    }
  });
}

function processedPartFromResponse(response: PcsImageWorkerResponse): ProcessedPart {
  const part = response.part;

  if (!part || !(part.blob instanceof Blob)) {
    throw new PcsImagePrepareError('The image worker returned no image data');
  }

  return {
    blob: part.blob,
    filename: part.filename,
    width: response.width,
    height: response.height,
    mimeType: part.mimeType || part.blob.type || 'image/webp',
  };
}

async function processOnMainThread(file: File, job: PrepareJob, signal: AbortSignal): Promise<ProcessedPart> {
  throwIfPcsAborted(signal);

  if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') {
    throw new PcsImagePrepareError('Main-thread image processing is not available');
  }

  const bitmap = await createImageBitmap(file);

  try {
    throwIfPcsAborted(signal);
    const crop = clampCrop(job.options.crop);
    const sx = Math.min(bitmap.width - 1, Math.max(0, Math.round(crop.x * bitmap.width)));
    const sy = Math.min(bitmap.height - 1, Math.max(0, Math.round(crop.y * bitmap.height)));
    const sw = Math.max(1, Math.min(bitmap.width - sx, Math.round(crop.width * bitmap.width)));
    const sh = Math.max(1, Math.min(bitmap.height - sy, Math.round(crop.height * bitmap.height)));
    const size = computeTargetSize(sw, sh, job.options);
    const canvas = document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext('2d');

    if (!context) {
      throw new PcsImagePrepareError('Canvas 2D context is unavailable');
    }

    context.drawImage(bitmap, sx, sy, sw, sh, 0, 0, size.width, size.height);
    throwIfPcsAborted(signal);

    const mimeType = job.options.mimeType || 'image/webp';
    const quality =
      typeof job.options.quality === 'number' && Number.isFinite(job.options.quality)
        ? Math.min(1, Math.max(0, job.options.quality))
        : 0.85;
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, mimeType, quality));

    throwIfPcsAborted(signal);

    if (!blob || blob.size === 0) {
      throw new PcsImagePrepareError(`The browser could not encode the image as ${mimeType}`);
    }

    const outputType = blob.type || mimeType;

    return {
      blob,
      filename: replaceImageExtension(file.name || 'image', outputType),
      width: size.width,
      height: size.height,
      mimeType: outputType,
    };
  } finally {
    bitmap.close?.();
  }
}

async function processOnMainThreadBounded(
  file: File,
  jobs: PrepareJob[],
  signal: AbortSignal,
  limitBytes: number,
  cause?: unknown,
): Promise<ProcessedPart[]> {
  const reason = cause instanceof Error ? cause.message : 'worker unavailable';

  if (file.size > limitBytes) {
    throw new PcsImagePrepareError(
      `Image preparation failed (${reason}) and the file is too large for main-thread processing`,
    );
  }

  const results: ProcessedPart[] = [];

  for (const job of jobs) {
    try {
      results.push(await processOnMainThread(file, job, signal));
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        throw error;
      }

      throw new PcsImagePrepareError(
        `Image preparation failed (${reason}): ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  return results;
}

function defaultPart(file: File): PcsPreparedPart[] {
  return [{ name: 'original', blob: file, filename: file.name }];
}

/**
 * Creates a `PcsUploadPrepare` that crops, resizes and encodes images through the fork's module worker,
 * with a bounded main-thread fallback. Without any transform option the original file is returned
 * unchanged and no worker is created.
 */
export function createImagePrepare(options: PcsImagePrepareOptions = {}): PcsUploadPrepare {
  return async (file: File, ctx: PcsUploadContext): Promise<readonly PcsPreparedPart[]> => {
    throwIfPcsAborted(ctx.signal);

    const transformsRequested =
      Boolean(options.crop) ||
      Boolean(options.crops) ||
      Boolean(options.getCrop) ||
      (options.variants?.length ?? 0) > 0 ||
      hasDimensions(options) ||
      Boolean(options.mimeType);

    if (!transformsRequested) {
      return defaultPart(file);
    }

    const jobs = buildJobs(file, ctx, options);
    const limit = options.mainThreadLimitBytes ?? DEFAULT_MAIN_THREAD_LIMIT;
    let processed: ProcessedPart[] = [];
    let session: WorkerSession | undefined;

    try {
      const url = resolveWorkerUrl(options);

      if (url === null && !options.createWorker) {
        processed = await processOnMainThreadBounded(file, jobs, ctx.signal, limit);
      } else {
        try {
          const instance = createWorkerInstance(url ?? '', options);
          session = { ...instance, requestId: `pcs-image-${++nextRequestId}` };

          for (const job of jobs) {
            throwIfPcsAborted(ctx.signal);
            const response = await runWorkerJob(session, job, file, ctx.signal);
            processed.push(processedPartFromResponse(response));
          }
        } catch (error) {
          if (error instanceof Error && error.name === 'AbortError') {
            throw error;
          }

          processed = await processOnMainThreadBounded(file, jobs, ctx.signal, limit, error);
        }
      }

      const parts: PcsPreparedPart[] = [];

      for (let index = 0; index < jobs.length; index++) {
        const job = jobs[index];
        const result = await applyAvifEncoder(job, processed[index], options, ctx.signal);
        throwIfPcsAborted(ctx.signal);
        parts.push({ name: job.name, blob: result.blob, filename: result.filename });
      }

      return parts.length > 0 ? parts : defaultPart(file);
    } finally {
      if (session) {
        try {
          session.worker.terminate();
        } catch {
          // Terminating an already closed worker must not mask the result.
        }
        session.worker.onmessage = null;
        session.worker.onerror = null;
        session.revoke();
      }
    }
  };
}
