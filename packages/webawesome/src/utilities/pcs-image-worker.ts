// Dedicated module worker entry for image preparation. This is the only module that installs worker handlers: import
// shared code from `internal/pcs`, never from here. Keep it free of external packages, DOM components, element
// registrations and server imports. tsconfig.prod uses the DOM lib, so the worker scope is typed through this narrow
// local interface instead of `DedicatedWorkerGlobalScope`.

import {
  renderImage,
  type PcsImageSurface,
  type PcsImageWorkerOptions,
  type PcsImageWorkerPartResult,
  type PcsImageWorkerRequest,
  type PcsImageWorkerResponse,
} from '../internal/pcs/image-processing.js';

export type {
  PcsImageWorkerJob,
  PcsImageWorkerOptions,
  PcsImageWorkerPart,
  PcsImageWorkerPartResult,
  PcsImageWorkerRequest,
  PcsImageWorkerResponse,
} from '../internal/pcs/image-processing.js';

interface PcsWorkerScope {
  postMessage(message: PcsImageWorkerResponse): void;
  onmessage: ((event: MessageEvent) => void) | null;
}

const scope = globalThis as unknown as PcsWorkerScope;

function createSurface(width: number, height: number): PcsImageSurface {
  if (typeof OffscreenCanvas === 'undefined') {
    throw new Error('OffscreenCanvas is not available');
  }

  const canvas = new OffscreenCanvas(width, height);

  return { canvas, encode: (type, quality) => canvas.convertToBlob({ type, quality }) };
}

async function processRequest(file: Blob, request: PcsImageWorkerRequest): Promise<void> {
  const { id } = request;
  const render = async (
    bitmap: ImageBitmap,
    name: string,
    options: PcsImageWorkerOptions = {},
  ): Promise<PcsImageWorkerPartResult> => {
    const { width, height, ...part } = await renderImage(bitmap, (file as File).name, options, createSurface);

    return { name, part: { name, ...part }, width, height };
  };
  let bitmap: ImageBitmap | undefined;

  try {
    if (typeof createImageBitmap !== 'function') {
      throw new Error('createImageBitmap is not available');
    }

    bitmap = await createImageBitmap(file);

    if (Array.isArray(request.jobs) && request.jobs.length > 0) {
      const parts: PcsImageWorkerPartResult[] = [];

      for (const [index, job] of request.jobs.entries()) {
        parts.push(await render(bitmap, job?.name || `variant-${index + 1}`, job?.options));
      }

      scope.postMessage({ id, ok: true, parts });
    } else {
      const { part, width, height } = await render(bitmap, 'prepared', request.options);
      scope.postMessage({ id, ok: true, part, width, height });
    }
  } catch (error) {
    scope.postMessage({ id, ok: false, error: error instanceof Error ? error.message : String(error) });
  } finally {
    bitmap?.close?.();
  }
}

function handleMessage(event: MessageEvent): void {
  const request = event.data as PcsImageWorkerRequest | null | undefined;

  if (!request || typeof request.id !== 'string') {
    return;
  }

  if (request.file) {
    void processRequest(request.file, request);
  } else {
    scope.postMessage({ id: request.id, ok: false, error: 'Missing file' });
  }
}

const isWorkerScope =
  typeof scope.postMessage === 'function' &&
  typeof document === 'undefined' &&
  typeof (globalThis as { process?: unknown }).process === 'undefined';

if (isWorkerScope) {
  scope.onmessage = handleMessage;
}
