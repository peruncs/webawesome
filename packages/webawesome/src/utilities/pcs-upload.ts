export {
  fileMatchesAccept,
  validatePcsFiles,
  type PcsFileLimits,
  type PcsFileRejectReason,
  type PcsFileRejection,
  type PcsFileSelection,
} from '../internal/pcs/file-selection.js';

/** Lifecycle state of one queued upload item. */
export type PcsUploadStatus = 'queued' | 'preparing' | 'transferring' | 'completed' | 'failed' | 'canceled';

/** Context passed to `prepare` and `transport` for one attempt. */
export type PcsUploadContext = { id: string; attempt: number; signal: AbortSignal };

/**
 * One prepared variant of an uploaded file. `name` identifies the part, `blob` holds the bytes and `filename` is the
 * suggested upload name. The uploader passes parts to the transport once; neither the uploader nor the built-in XHR
 * transport mutates the original `File` or the part blobs.
 */
export type PcsPreparedPart = { name: string; blob: Blob; filename: string };

/** Successful transport result. */
export type PcsUploadResult = { status: number; body?: unknown };

/** Public, immutable snapshot of one upload item. */
export type PcsUploadItem = {
  readonly id: string;
  readonly file: File;
  readonly attempt: number;
  readonly status: PcsUploadStatus;
  readonly loaded: number;
  readonly total?: number;
  readonly result?: PcsUploadResult;
  readonly error?: Error;
};

/**
 * Optional preparation step, e.g. cropping or resizing an image before transfer. Return one or more parts; do not
 * mutate `file`, and stop work without emitting a result when `ctx.signal` aborts.
 */
export type PcsUploadPrepare = (file: File, ctx: PcsUploadContext) => Promise<readonly PcsPreparedPart[]>;

/**
 * Custom transfer implementation; receives every prepared part once and returns one upload result. Forward
 * `ctx.signal` to every child request, report progress through `ctx.progress`, and reject with an `AbortError` when
 * the signal aborts. The uploader keeps ownership of the returned result and dispatches the terminal event.
 */
export type PcsUploadTransport = (
  file: File,
  parts: readonly PcsPreparedPart[],
  ctx: PcsUploadContext & { progress(loaded: number, total?: number): void },
) => Promise<PcsUploadResult>;

/** Creates an `AbortError`, the error that a canceled `prepare` or `transport` hook rejects with. */
export const pcsAbortError = (): Error => new DOMException('The operation was aborted.', 'AbortError');

/** True for abort errors created by `AbortController.abort()` or `pcsAbortError()`. */
export function isPcsAbortError(error: unknown): boolean {
  return Boolean(error && typeof error === 'object' && (error as { name?: unknown }).name === 'AbortError');
}

/** Throws an `AbortError` when the signal is already aborted. */
export function throwIfPcsAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) {
    throw pcsAbortError();
  }
}

/** Machine-readable failure categories for upload configuration, preparation and transfer. */
export type PcsUploadErrorCode = 'configuration' | 'preparation' | 'invalid-result' | 'http' | 'network' | 'timeout';

/** Optional information attached to a {@link PcsUploadError}. */
export interface PcsUploadErrorOptions {
  /** Human-readable fallback message. Components render localized text from `code` instead. */
  message?: string;
  /** HTTP status for `http` failures. */
  status?: number;
  /** Server-provided retry delay in milliseconds when a valid `Retry-After` header is present. */
  retryAfterMs?: number;
  /** Original error cause, when available. */
  cause?: unknown;
}

const DEFAULT_MESSAGES: Readonly<Record<PcsUploadErrorCode, string>> = {
  configuration: 'The upload request is not configured correctly.',
  preparation: 'The file could not be prepared for upload.',
  'invalid-result': 'The upload transport returned an invalid result.',
  http: 'The server refused the upload.',
  network: 'The network connection failed.',
  timeout: 'The upload timed out.',
};

/**
 * Typed upload failure. Consumers can narrow errors with `instanceof PcsUploadError` and switch on `code`
 * without parsing translated text. `status` is present on HTTP failures and `retryAfterMs` is present when a
 * valid `Retry-After` header accompanied the response.
 */
export class PcsUploadError extends Error {
  readonly code: PcsUploadErrorCode;
  readonly status?: number;
  readonly retryAfterMs?: number;
  readonly cause?: unknown;

  /**
   * Recognizes errors by name and code, because a page can load this module twice, for example as a component bundle and
   * as a utility bundle.
   */
  static [Symbol.hasInstance](instance: unknown): boolean {
    return instance instanceof Error && instance.name === 'PcsUploadError';
  }

  constructor(code: PcsUploadErrorCode, messageOrOptions: string | PcsUploadErrorOptions = {}) {
    const { message, status, retryAfterMs, cause } =
      typeof messageOrOptions === 'string'
        ? ({ message: messageOrOptions } as PcsUploadErrorOptions)
        : messageOrOptions;
    super(message ?? (status === undefined ? DEFAULT_MESSAGES[code] : `Upload failed with status ${status}.`));
    this.name = 'PcsUploadError';
    this.code = code;
    this.status = status;
    this.retryAfterMs = retryAfterMs;
    this.cause = cause;
  }
}

/** True only for an integer HTTP status from 200 through 299. */
export function isPcsUploadSuccessStatus(status: unknown): status is number {
  return typeof status === 'number' && Number.isInteger(status) && status >= 200 && status <= 299;
}

/** True for an integer HTTP status in the 100-599 range. */
export function isPcsHttpStatus(status: unknown): status is number {
  return typeof status === 'number' && Number.isInteger(status) && status >= 100 && status <= 599;
}
