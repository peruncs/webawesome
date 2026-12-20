/** Lifecycle state of one queued upload item. */
export type PcsUploadStatus = 'queued' | 'preparing' | 'transferring' | 'completed' | 'failed' | 'canceled';

/** Context passed to `prepare` and `transport` for one attempt. */
export type PcsUploadContext = { id: string; attempt: number; signal: AbortSignal };

/** One prepared variant of an uploaded file. */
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

/** Optional preparation step, e.g. cropping or resizing an image before transfer. */
export type PcsUploadPrepare = (file: File, ctx: PcsUploadContext) => Promise<readonly PcsPreparedPart[]>;

/** Custom transfer implementation; receives the prepared parts and reports progress. */
export type PcsUploadTransport = (
  file: File,
  parts: readonly PcsPreparedPart[],
  ctx: PcsUploadContext & { progress(loaded: number, total?: number): void },
) => Promise<PcsUploadResult>;

/** Why a selected file was rejected. */
export type PcsFileRejectReason = 'type' | 'size' | 'count';

/** One rejected file and the reason. */
export interface PcsFileRejection {
  file: File;
  reason: PcsFileRejectReason;
}

/** Selection limits shared by `wa-pcs-file-input`, `wa-pcs-file-upload` and `add()`. */
export interface PcsFileLimits {
  /** The `accept` attribute value: comma-separated extensions, MIME types or `type/*` wildcards. */
  accept?: string;
  /** Maximum accepted files per selection; omitted or non-positive means unbounded. */
  maxFiles?: number;
  /** Maximum size of one file in bytes; omitted or non-positive means unbounded. */
  maxFileSize?: number;
  /** Single selection accepts at most one file when true is not set. */
  multiple?: boolean;
  /** Overrides the computed capacity (e.g. remaining room in a queue). */
  capacity?: number;
}

/** Returns true when the file matches the accept list. An empty list accepts every file. */
export function fileMatchesAccept(file: File, accept: string | null | undefined): boolean {
  const tokens = (accept ?? '')
    .split(',')
    .map(token => token.trim().toLowerCase())
    .filter(Boolean);

  if (tokens.length === 0) {
    return true;
  }

  const name = (file.name ?? '').toLowerCase();
  const type = (file.type ?? '').toLowerCase();

  for (const token of tokens) {
    if (token.startsWith('.')) {
      if (name.endsWith(token)) {
        return true;
      }
      continue;
    }

    if (token.endsWith('/*')) {
      if (type.startsWith(token.slice(0, -1))) {
        return true;
      }
      continue;
    }

    if (token.includes('/')) {
      if (type === token) {
        return true;
      }
      continue;
    }

    if (name.endsWith(`.${token}`)) {
      return true;
    }
  }

  return false;
}

/**
 * Applies the same validation to picker and drop input. Valid files are accepted in input order up to
 * capacity; rejected files carry a `type`, `size` or `count` reason.
 */
export function validatePcsFiles(
  files: File[] | FileList | readonly File[],
  limits: PcsFileLimits = {},
): { accepted: File[]; rejected: PcsFileRejection[] } {
  const list = Array.from(files as ArrayLike<File>);
  const maxFileSize =
    typeof limits.maxFileSize === 'number' && Number.isFinite(limits.maxFileSize) && limits.maxFileSize > 0
      ? limits.maxFileSize
      : 0;
  const maxFiles =
    typeof limits.maxFiles === 'number' && Number.isFinite(limits.maxFiles) && limits.maxFiles > 0
      ? Math.floor(limits.maxFiles)
      : 0;
  const batchCapacity = limits.multiple ? maxFiles || Number.POSITIVE_INFINITY : 1;
  const capacity =
    typeof limits.capacity === 'number' && Number.isFinite(limits.capacity)
      ? Math.min(batchCapacity, Math.max(0, Math.floor(limits.capacity)))
      : batchCapacity;

  const accepted: File[] = [];
  const rejected: PcsFileRejection[] = [];

  for (const file of list) {
    if (!fileMatchesAccept(file, limits.accept)) {
      rejected.push({ file, reason: 'type' });
      continue;
    }

    if (maxFileSize > 0 && file.size > maxFileSize) {
      rejected.push({ file, reason: 'size' });
      continue;
    }

    if (accepted.length >= capacity) {
      rejected.push({ file, reason: 'count' });
      continue;
    }

    accepted.push(file);
  }

  return { accepted, rejected };
}

/** Creates an `AbortError` in browsers and Node. */
export function pcsAbortError(): Error {
  if (typeof DOMException !== 'undefined') {
    return new DOMException('The operation was aborted.', 'AbortError');
  }

  const error = new Error('The operation was aborted.');
  error.name = 'AbortError';

  return error;
}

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

function defaultUploadErrorMessage(code: PcsUploadErrorCode, status?: number): string {
  switch (code) {
    case 'configuration':
      return 'The upload request is not configured correctly.';
    case 'preparation':
      return 'The file could not be prepared for upload.';
    case 'invalid-result':
      return 'The upload transport returned an invalid result.';
    case 'http':
      return status !== undefined ? `Upload failed with status ${status}.` : 'The server refused the upload.';
    case 'network':
      return 'The network connection failed.';
    case 'timeout':
      return 'The upload timed out.';
  }
}

/**
 * Typed upload failure. Consumers can narrow errors with `instanceof PcsUploadError` and switch on `code`
 * without parsing translated text. `status` is present on HTTP failures and `retryAfterMs` is present when a
 * valid `Retry-After` header accompanied the response.
 */
export class PcsUploadError extends Error {
  readonly code: PcsUploadErrorCode;
  readonly status?: number;
  readonly retryAfterMs?: number;
  declare readonly cause?: unknown;

  /**
   * Accept errors across separate copies of this module (for example CDN utility and component bundles).
   * Library errors are identified by their name and machine-readable code, not by prototype identity.
   */
  static [Symbol.hasInstance](instance: unknown): boolean {
    if (typeof instance !== 'object' || instance === null) {
      return false;
    }

    const candidate = instance as { name?: unknown; code?: unknown; message?: unknown };

    return (
      candidate.name === 'PcsUploadError' &&
      typeof candidate.code === 'string' &&
      typeof candidate.message === 'string' &&
      (Object.getPrototypeOf(instance) === PcsUploadError.prototype ||
        Object.prototype.toString.call(instance) === '[object Error]')
    );
  }

  constructor(code: PcsUploadErrorCode, messageOrOptions?: string | PcsUploadErrorOptions) {
    const options: PcsUploadErrorOptions =
      typeof messageOrOptions === 'string' ? { message: messageOrOptions } : (messageOrOptions ?? {});
    super(options.message ?? defaultUploadErrorMessage(code, options.status));
    this.name = 'PcsUploadError';
    this.code = code;

    if (options.cause !== undefined) {
      Object.defineProperty(this, 'cause', {
        value: options.cause,
        writable: true,
        configurable: true,
        enumerable: false,
      });
    }

    if (typeof options.status === 'number' && Number.isFinite(options.status)) {
      this.status = options.status;
    }

    if (
      typeof options.retryAfterMs === 'number' &&
      Number.isFinite(options.retryAfterMs) &&
      options.retryAfterMs >= 0
    ) {
      this.retryAfterMs = options.retryAfterMs;
    }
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
