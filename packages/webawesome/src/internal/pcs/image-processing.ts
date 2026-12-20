// Image rendering and the worker message contract, shared by `pcs-image-prepare` and the image worker. This module
// installs no handlers and reads no globals on import, so any document or worker can load it.

import {
  clamp,
  computeTargetSize,
  cropSourceRect,
  replaceImageExtension,
  type PcsImageCrop,
  type PcsImageSizeOptions,
} from './image-geometry.js';

/** Options for cropping and sizing one image. */
export interface PcsImageWorkerOptions extends PcsImageSizeOptions {
  crop?: PcsImageCrop;
  mimeType?: string;
  quality?: number;
}

/** One output variant in a batched worker request. */
export interface PcsImageWorkerJob {
  name?: string;
  options?: PcsImageWorkerOptions;
}

/** Message sent to the worker. Use `jobs` to decode the source once for several variants. */
export interface PcsImageWorkerRequest {
  id: string;
  file?: Blob;
  options?: PcsImageWorkerOptions;
  jobs?: PcsImageWorkerJob[];
}

/** A prepared image part returned by the worker. */
export interface PcsImageWorkerPart {
  name: string;
  blob: Blob;
  filename: string;
  mimeType: string;
}

/** One prepared variant returned in a batched worker response. */
export interface PcsImageWorkerPartResult {
  name: string;
  part: PcsImageWorkerPart;
  width: number;
  height: number;
}

/** Message posted back by the worker. */
export interface PcsImageWorkerResponse {
  id: string;
  ok: boolean;
  part?: PcsImageWorkerPart;
  parts?: PcsImageWorkerPartResult[];
  width?: number;
  height?: number;
  error?: string;
}

/** Output encoding quality used when a job sets none. */
export const DEFAULT_IMAGE_QUALITY = 0.85;

/** A canvas of either kind, with the encoder that matches it. */
export interface PcsImageSurface {
  canvas: HTMLCanvasElement | OffscreenCanvas;
  encode(mimeType: string, quality: number): Promise<Blob | null>;
}

/** One rendered and encoded image. */
export interface PcsRenderedImage {
  blob: Blob;
  filename: string;
  mimeType: string;
  width: number;
  height: number;
}

/**
 * Crops, resizes and encodes a decoded image. `checkpoint` runs between the expensive steps and throws to stop the
 * work. The canvas memory is released before the result is returned, also after a failure.
 */
export async function renderImage(
  bitmap: ImageBitmap,
  sourceName: string,
  options: PcsImageWorkerOptions,
  createSurface: (width: number, height: number) => PcsImageSurface,
  checkpoint: () => void = () => {},
): Promise<PcsRenderedImage> {
  checkpoint();
  const { sx, sy, sw, sh } = cropSourceRect(bitmap.width, bitmap.height, options.crop);
  const { width, height } = computeTargetSize(sw, sh, options);
  const { canvas, encode } = createSurface(width, height);

  try {
    const context = canvas.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;

    if (!context) {
      throw new Error('Canvas 2D context is unavailable');
    }

    context.drawImage(bitmap, sx, sy, sw, sh, 0, 0, width, height);
    checkpoint();

    const requestedType = options.mimeType || 'image/webp';
    const quality =
      typeof options.quality === 'number' && Number.isFinite(options.quality)
        ? clamp(options.quality, 0, 1)
        : DEFAULT_IMAGE_QUALITY;
    const blob = await encode(requestedType, quality);
    checkpoint();

    if (!blob || blob.size === 0) {
      throw new Error(`The browser could not encode the image as ${requestedType}`);
    }

    const mimeType = blob.type || requestedType;

    return { blob, filename: replaceImageExtension(sourceName || 'image', mimeType), mimeType, width, height };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

/** Upper bounds for image work that runs on the main thread. */
export interface PcsImageLimits {
  /** Largest compressed file in bytes. */
  fileBytes: number;
  /** Largest decoded source image in pixels. */
  sourcePixels: number;
  /** Longest side of one output in pixels. */
  outputDimension: number;
  /** Largest single output in pixels. */
  outputPixels: number;
  /** Most outputs per file. */
  variants: number;
  /** Largest sum of all outputs per file in pixels. */
  totalOutputPixels: number;
}

/** Returns why the work exceeds the limits, or `null` when it fits. */
export function imageLimitViolation(
  sourceWidth: number,
  sourceHeight: number,
  jobs: readonly PcsImageWorkerOptions[],
  limits: PcsImageLimits,
): string | null {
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
