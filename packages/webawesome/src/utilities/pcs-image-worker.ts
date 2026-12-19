// Dedicated module worker entry for image preparation. Keep this module free of external packages, DOM
// components, element registrations and server imports. tsconfig.prod uses the DOM lib, so the worker
// scope is typed through this narrow local interface instead of `DedicatedWorkerGlobalScope`.

/** Options for cropping and sizing one image. */
export interface PcsImageWorkerOptions {
  crop?: { x: number; y: number; width: number; height: number };
  maxWidth?: number;
  maxHeight?: number;
  width?: number;
  height?: number;
  mimeType?: string;
  quality?: number;
}

/** Message sent to the worker. */
export interface PcsImageWorkerRequest {
  id: string;
  file?: Blob;
  options?: PcsImageWorkerOptions;
  cancel?: boolean;
}

/** A prepared image part returned by the worker. */
export interface PcsImageWorkerPart {
  name: string;
  blob: Blob;
  filename: string;
  mimeType: string;
}

/** Message posted back by the worker. */
export interface PcsImageWorkerResponse {
  id: string;
  ok: boolean;
  part?: PcsImageWorkerPart;
  width?: number;
  height?: number;
  error?: string;
}

interface PcsWorkerScope {
  postMessage(message: unknown, transfer?: Transferable[]): void;
  onmessage: ((event: MessageEvent) => void) | null;
}

const EXTENSIONS: Record<string, string> = {
  'image/webp': '.webp',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/avif': '.avif',
  'image/gif': '.gif',
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Replaces the extension of a filename with the one that matches the MIME type. */
export function replaceImageExtension(filename: string, mimeType: string): string {
  const base = (filename || 'image').replace(/\.[a-zA-Z0-9]{1,8}$/, '') || 'image';
  const extension = EXTENSIONS[(mimeType || '').toLowerCase()] ?? '.webp';

  return `${base}${extension}`;
}

/** Computes the output size from crop dimensions and the requested width/height or max bounds. */
export function computeTargetSize(
  sourceWidth: number,
  sourceHeight: number,
  options: Pick<PcsImageWorkerOptions, 'width' | 'height' | 'maxWidth' | 'maxHeight'> = {},
): { width: number; height: number } {
  const sw = Math.max(1, Math.round(sourceWidth));
  const sh = Math.max(1, Math.round(sourceHeight));
  const requestedWidth =
    typeof options.width === 'number' && Number.isFinite(options.width) && options.width > 0
      ? Math.round(options.width)
      : 0;
  const requestedHeight =
    typeof options.height === 'number' && Number.isFinite(options.height) && options.height > 0
      ? Math.round(options.height)
      : 0;

  if (requestedWidth && requestedHeight) {
    return { width: Math.max(1, requestedWidth), height: Math.max(1, requestedHeight) };
  }

  if (requestedWidth) {
    return { width: Math.max(1, requestedWidth), height: Math.max(1, Math.round((sh * requestedWidth) / sw)) };
  }

  if (requestedHeight) {
    return { width: Math.max(1, Math.round((sw * requestedHeight) / sh)), height: Math.max(1, requestedHeight) };
  }

  const maxWidth =
    typeof options.maxWidth === 'number' && Number.isFinite(options.maxWidth) && options.maxWidth > 0
      ? options.maxWidth
      : Number.POSITIVE_INFINITY;
  const maxHeight =
    typeof options.maxHeight === 'number' && Number.isFinite(options.maxHeight) && options.maxHeight > 0
      ? options.maxHeight
      : Number.POSITIVE_INFINITY;
  const scale = Math.min(maxWidth / sw, maxHeight / sh, 1);

  return {
    width: Math.max(1, Math.round(sw * scale)),
    height: Math.max(1, Math.round(sh * scale)),
  };
}

const cancelled = new Set<string>();

async function processRequest(id: string, file: Blob, options: PcsImageWorkerOptions): Promise<void> {
  if (cancelled.has(id)) {
    return;
  }

  let bitmap: ImageBitmap | undefined;

  try {
    if (typeof createImageBitmap !== 'function') {
      throw new Error('createImageBitmap is not available');
    }

    bitmap = await createImageBitmap(file);

    if (cancelled.has(id)) {
      return;
    }

    const crop = options.crop;
    const cropX = crop ? clamp(crop.x, 0, 1) : 0;
    const cropY = crop ? clamp(crop.y, 0, 1) : 0;
    const cropWidth = crop ? clamp(crop.width, 0, 1 - cropX) : 1;
    const cropHeight = crop ? clamp(crop.height, 0, 1 - cropY) : 1;
    const sx = clamp(Math.round(cropX * bitmap.width), 0, Math.max(0, bitmap.width - 1));
    const sy = clamp(Math.round(cropY * bitmap.height), 0, Math.max(0, bitmap.height - 1));
    const sw = Math.max(1, Math.min(bitmap.width - sx, Math.round(cropWidth * bitmap.width)));
    const sh = Math.max(1, Math.min(bitmap.height - sy, Math.round(cropHeight * bitmap.height)));
    const size = computeTargetSize(sw, sh, options);
    const mimeType = options.mimeType || 'image/webp';
    const quality =
      typeof options.quality === 'number' && Number.isFinite(options.quality) ? clamp(options.quality, 0, 1) : 0.85;

    if (typeof OffscreenCanvas === 'undefined') {
      throw new Error('OffscreenCanvas is not available');
    }

    const canvas = new OffscreenCanvas(size.width, size.height);
    const context = canvas.getContext('2d');

    if (!context) {
      throw new Error('Canvas 2D context is unavailable');
    }

    context.drawImage(bitmap, sx, sy, sw, sh, 0, 0, size.width, size.height);

    if (cancelled.has(id)) {
      return;
    }

    const blob = await canvas.convertToBlob({ type: mimeType, quality });

    if (cancelled.has(id)) {
      return;
    }

    const outputType = blob.type || mimeType;
    const part: PcsImageWorkerPart = {
      name: 'prepared',
      blob,
      filename: replaceImageExtension((file as File).name || 'image', outputType),
      mimeType: outputType,
    };
    const response: PcsImageWorkerResponse = { id, ok: true, part, width: size.width, height: size.height };
    scope.postMessage(response);
  } catch (error) {
    if (!cancelled.has(id)) {
      const response: PcsImageWorkerResponse = {
        id,
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      };
      scope.postMessage(response);
    }
  } finally {
    bitmap?.close?.();
    cancelled.delete(id);
  }
}

const scope = globalThis as unknown as PcsWorkerScope;

function handleMessage(event: MessageEvent): void {
  const request = event.data as PcsImageWorkerRequest | null | undefined;

  if (!request || typeof request.id !== 'string') {
    return;
  }

  if (request.cancel) {
    cancelled.add(request.id);
    return;
  }

  if (!request.file) {
    const response: PcsImageWorkerResponse = { id: request.id, ok: false, error: 'Missing file' };
    scope.postMessage(response);
    return;
  }

  void processRequest(request.id, request.file, request.options ?? {});
}

const isWorkerScope =
  typeof scope.postMessage === 'function' &&
  typeof document === 'undefined' &&
  typeof (globalThis as { process?: unknown }).process === 'undefined';

if (isWorkerScope) {
  scope.onmessage = handleMessage;
}
