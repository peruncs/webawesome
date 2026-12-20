import { replaceImageExtension, type PcsImageCrop } from '../internal/pcs/image-geometry.js';
import {
  DEFAULT_IMAGE_QUALITY,
  imageLimitViolation,
  renderImage,
  type PcsImageLimits,
  type PcsImageSurface,
  type PcsImageWorkerOptions,
  type PcsImageWorkerPart,
  type PcsImageWorkerRequest,
  type PcsImageWorkerResponse,
} from '../internal/pcs/image-processing.js';
import { isBlob, isPreparedPart } from '../internal/pcs/prepared-part.js';
import { getBasePath } from './base-path.js';
import type { PcsPreparedPart, PcsUploadContext, PcsUploadPrepare } from './pcs-upload.js';
import { isPcsAbortError, pcsAbortError, throwIfPcsAborted } from './pcs-upload.js';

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
  /** Milliseconds to wait for the worker before it is terminated and the fallback runs. Default 30000; 0 waits forever. */
  workerTimeout?: number;
  /** Bounds for the main-thread fallback. Work above a bound fails with `PcsImagePrepareError`. */
  mainThreadLimits?: Partial<PcsImageLimits>;
  /** Optional AVIF support. Without an encoder, requests fall back to WebP unless disabled. */
  avif?: { encoder?: PcsAvifEncoder; fallbackToWebP?: boolean };
}

export type { PcsImageCrop } from '../internal/pcs/image-geometry.js';
export type { PcsImageLimits } from '../internal/pcs/image-processing.js';

/** Recoverable preparation failure. */
export class PcsImagePrepareError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PcsImagePrepareError';
  }
}

const DEFAULT_WORKER_TIMEOUT = 30_000;

/** One 50-megapixel phone photo fits; every output stays inside the canvas area that mobile Safari supports. */
const DEFAULT_MAIN_THREAD_LIMITS: PcsImageLimits = {
  fileBytes: 10 * 1024 * 1024,
  sourcePixels: 50_000_000,
  outputDimension: 8192,
  outputPixels: 16_777_216,
  variants: 8,
  totalOutputPixels: 50_000_000,
};

let nextRequestId = 0;

interface PrepareJob {
  name: string;
  options: PcsImageWorkerOptions;
  encodeAvif?: boolean;
}

type ProcessedPart = Pick<PcsImageWorkerPart, 'blob' | 'filename'>;

const SIZE_OPTIONS = ['width', 'height', 'maxWidth', 'maxHeight'] as const;

const sizeOf = (options: PcsImageWorkerOptions): PcsImageWorkerOptions =>
  Object.fromEntries(SIZE_OPTIONS.filter(name => Number(options[name]) > 0).map(name => [name, options[name]]));

const hasSize = (options: PcsImageWorkerOptions): boolean => Object.keys(sizeOf(options)).length > 0;

/** One job per variant, or one for the whole image. A variant without a size of its own gets the general size. */
function buildJobs(file: File, ctx: PcsUploadContext, options: PcsImagePrepareOptions): PrepareJob[] {
  const crop = options.crop ?? options.crops?.[ctx.id] ?? options.getCrop?.({ ...ctx, file });
  const variants: readonly PcsImageVariant[] = options.variants?.length ? options.variants : [{ name: 'original' }];

  return variants.map(variant =>
    resolveAvif(
      {
        name: variant.name,
        options: {
          crop,
          quality: variant.quality ?? options.quality,
          mimeType: variant.mimeType ?? options.mimeType,
          ...sizeOf(hasSize(variant) ? variant : options),
        },
      },
      options,
    ),
  );
}

function resolveAvif(job: PrepareJob, options: PcsImagePrepareOptions): PrepareJob {
  if (job.options.mimeType !== 'image/avif') {
    return job;
  }

  if (options.avif?.encoder) {
    // PNG is lossless, so the encoder does not transcode lossy WebP output. `applyAvifEncoder()` validates the result.
    return { ...job, encodeAvif: true, options: { ...job.options, mimeType: 'image/png' } };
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

  return encoder(processed.blob, { quality: job.options.quality ?? DEFAULT_IMAGE_QUALITY, signal }).then(encoded => {
    if (!isBlob(encoded) || encoded.size === 0) {
      throw new PcsImagePrepareError('The AVIF encoder returned no image data');
    }

    if (encoded.type.toLowerCase() !== 'image/avif') {
      throw new PcsImagePrepareError('The AVIF encoder must return an image/avif Blob');
    }

    return { blob: encoded, filename: replaceImageExtension(processed.filename, 'image/avif') };
  });
}

/** Creates the worker, or answers null when there is no script for it: only the CDN build ships one next to itself. */
function startWorker({ createWorker, workerUrl }: PcsImagePrepareOptions): { worker: Worker; revoke(): void } | null {
  if (createWorker) {
    return { worker: createWorker(), revoke() {} };
  }

  const script =
    workerUrl ?? (import.meta.url.includes('/dist-cdn/') ? getBasePath('utilities/pcs-image-worker.js') : null);

  if (!script) {
    return null;
  }

  const url = new URL(script, document.baseURI);

  if (url.origin === new URL(document.baseURI).origin) {
    return { worker: new Worker(url, { type: 'module' }), revoke() {} };
  }

  // A worker script must come from the page's own origin, so a script of that origin imports the other one.
  const bootstrap = new Blob([`import ${JSON.stringify(url.href)};`], { type: 'text/javascript' });
  const bootstrapUrl = URL.createObjectURL(bootstrap);

  try {
    return { worker: new Worker(bootstrapUrl, { type: 'module' }), revoke: () => URL.revokeObjectURL(bootstrapUrl) };
  } catch (error) {
    URL.revokeObjectURL(bootstrapUrl);
    throw error;
  }
}

/** Runs all jobs in one worker request. The worker is terminated and its URL revoked on every outcome. */
async function processInWorker(
  { worker, revoke }: { worker: Worker; revoke(): void },
  file: File,
  jobs: PrepareJob[],
  options: PcsImagePrepareOptions,
  signal: AbortSignal,
): Promise<ProcessedPart[]> {
  const id = `pcs-image-${++nextRequestId}`;
  const timeout = options.workerTimeout ?? DEFAULT_WORKER_TIMEOUT;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let onAbort: (() => void) | undefined;

  try {
    return await new Promise<ProcessedPart[]>((resolve, reject) => {
      const fail = (message: string) => reject(new PcsImagePrepareError(message));

      // The worker serves this request only and is terminated below, so it needs no message.
      onAbort = () => reject(pcsAbortError());
      signal.addEventListener('abort', onAbort, { once: true });

      if (timeout > 0 && Number.isFinite(timeout)) {
        timer = setTimeout(() => fail(`The image worker did not answer within ${timeout}ms`), timeout);
      }

      worker.onerror = event => fail(event.message || 'Image worker failed');
      worker.onmessageerror = () => fail('The image worker sent an unreadable message');
      // Replies for another request are ignored; the timeout covers a worker that never answers this one.
      worker.onmessage = (event: MessageEvent) => {
        const data = event.data as PcsImageWorkerResponse | null | undefined;

        if (data?.id !== id) {
          return;
        }

        if (!data.ok) {
          fail(data.error || 'Image preparation failed');
          return;
        }

        // One job is answered with `part`, several with one named entry for each job, in the same order.
        const results = jobs.length > 1 ? data.parts : [{ name: jobs[0].name, part: data.part }];
        const isComplete =
          Array.isArray(results) &&
          results.length === jobs.length &&
          jobs.every((job, index) => results[index]?.name === job.name && isPreparedPart(results[index].part));

        if (isComplete) {
          resolve(results.map(result => result.part!));
        } else {
          fail('The image worker returned incomplete image data');
        }
      };

      worker.postMessage(
        (jobs.length > 1
          ? { id, file, jobs: jobs.map(job => ({ name: job.name, options: job.options })) }
          : { id, file, options: jobs[0].options }) satisfies PcsImageWorkerRequest,
      );
    });
  } finally {
    clearTimeout(timer);

    if (onAbort) {
      signal.removeEventListener('abort', onAbort);
    }

    worker.terminate();
    revoke();
  }
}

/** Reads the image size without decoding the pixels. Answers `null` when the browser or page policy blocks it. */
async function probeImageSize(file: Blob): Promise<{ width: number; height: number } | null> {
  const url = URL.createObjectURL(file);

  try {
    return await new Promise(resolve => {
      const image = new Image();
      image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
      image.onerror = () => resolve(null);
      image.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

function createCanvasSurface(width: number, height: number): PcsImageSurface {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  return { canvas, encode: (type, quality) => new Promise(resolve => canvas.toBlob(resolve, type, quality)) };
}

async function processOnMainThread(
  file: File,
  jobs: PrepareJob[],
  limits: PcsImageLimits,
  signal: AbortSignal,
): Promise<ProcessedPart[]> {
  if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') {
    throw new Error('main-thread image processing is not available');
  }

  const checkpoint = () => throwIfPcsAborted(signal);
  const jobOptions = jobs.map(job => job.options);
  const checkLimits = (size: { width: number; height: number }) => {
    const violation = imageLimitViolation(size.width, size.height, jobOptions, limits);

    if (violation) {
      throw new Error(`too large for main-thread processing: ${violation}`);
    }
  };

  if (file.size > limits.fileBytes) {
    throw new Error('the file is too large for main-thread processing');
  }

  checkpoint();

  // A small file can decode to a very large image, so check the size before decoding whenever it can be read.
  const size = await probeImageSize(file);
  checkpoint();

  if (size) {
    checkLimits(size);
  }

  const bitmap = await createImageBitmap(file);

  try {
    checkLimits(bitmap);
    const results: ProcessedPart[] = [];

    for (const options of jobOptions) {
      results.push(await renderImage(bitmap, file.name, options, createCanvasSurface, checkpoint));
    }

    return results;
  } finally {
    bitmap.close();
  }
}

/** Runs the worker when one can be created, then the bounded main-thread fallback. */
async function processImage(
  file: File,
  jobs: PrepareJob[],
  options: PcsImagePrepareOptions,
  signal: AbortSignal,
): Promise<ProcessedPart[]> {
  let reason = 'worker unavailable';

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
      signal,
    );
  } catch (error) {
    throwIfPcsAborted(signal);

    throw new PcsImagePrepareError(`Image preparation failed (${reason}): ${errorMessage(error)}`);
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Creates a `PcsUploadPrepare` that crops, resizes and encodes images through the fork's module worker,
 * with a bounded main-thread fallback. Without any transform option the original file is returned
 * unchanged and no worker is created.
 */
export function createImagePrepare(options: PcsImagePrepareOptions = {}): PcsUploadPrepare {
  return async (file: File, ctx: PcsUploadContext): Promise<readonly PcsPreparedPart[]> => {
    throwIfPcsAborted(ctx.signal);

    const { crop, crops, getCrop, variants, mimeType } = options;

    if (!(crop || crops || getCrop || variants?.length || mimeType || hasSize(options))) {
      return [{ name: 'original', blob: file, filename: file.name }];
    }

    const jobs = buildJobs(file, ctx, options);
    const processed = await processImage(file, jobs, options, ctx.signal);
    const parts: PcsPreparedPart[] = [];

    for (const [index, job] of jobs.entries()) {
      const { blob, filename } = await applyAvifEncoder(job, processed[index], options, ctx.signal);
      throwIfPcsAborted(ctx.signal);
      parts.push({ name: job.name, blob, filename });
    }

    return parts;
  };
}
