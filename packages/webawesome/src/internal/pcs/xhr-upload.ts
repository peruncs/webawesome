// Private built-in XHR transport for wa-pcs-file-upload. Side-effect free; not part of the public package API.

import {
  isPcsHttpStatus,
  isPcsUploadSuccessStatus,
  pcsAbortError,
  PcsUploadError,
  type PcsUploadResult,
  type PcsUploadTransport,
} from '../../utilities/pcs-upload.js';

/** Snapshotted settings for the built-in XHR transport. */
export interface PcsXhrOptions {
  action: string;
  method?: 'POST' | 'PUT';
  fieldName?: string;
  fields?: Readonly<Record<string, string>>;
  headers?: Readonly<Record<string, string>>;
  /** Inactivity timeout for the upload body phase in milliseconds. Zero or invalid values disable it. */
  idleTimeoutMs?: number;
}

function normalizeIdleTimeout(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
}

function parseXhrBody(xhr: XMLHttpRequest): unknown {
  let text = '';

  try {
    text = typeof xhr.responseText === 'string' ? xhr.responseText : '';
  } catch {
    return undefined;
  }

  if (!text) {
    return undefined;
  }

  let type = '';

  try {
    type = (xhr.getResponseHeader?.('content-type') || '').toLowerCase();
  } catch {
    type = '';
  }

  if (type.includes('json')) {
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }

  return text;
}

function parseRetryAfter(value: string | null | undefined, now = Date.now()): number | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }

  const trimmed = value.trim();

  if (!trimmed) {
    return undefined;
  }

  if (/^\d+$/.test(trimmed)) {
    const seconds = Number(trimmed);

    return Number.isFinite(seconds) && seconds >= 0 ? Math.round(seconds * 1000) : undefined;
  }

  const date = Date.parse(trimmed);

  if (!Number.isFinite(date)) {
    return undefined;
  }

  return Math.max(0, date - now);
}

function normalizeMethod(value: unknown): 'POST' | 'PUT' {
  return typeof value === 'string' && value.toUpperCase() === 'PUT' ? 'PUT' : 'POST';
}

function snapshotRecord(value: Readonly<Record<string, string>> | undefined): Record<string, string> {
  const out: Record<string, string> = {};

  if (value && typeof value === 'object') {
    for (const [name, entry] of Object.entries(value)) {
      out[name] = String(entry);
    }
  }

  return Object.freeze(out);
}

/**
 * Creates a `PcsUploadTransport` that sends exactly one prepared part with XMLHttpRequest. All options,
 * headers and fields are copied once so in-flight requests never read mutable element properties.
 */
export function createPcsXhrTransport(options: PcsXhrOptions): PcsUploadTransport {
  const action = typeof options.action === 'string' ? options.action.trim() : '';
  const method = normalizeMethod(options.method);
  const fieldName = typeof options.fieldName === 'string' && options.fieldName ? options.fieldName : 'file';
  const fields = snapshotRecord(options.fields);
  const headers = snapshotRecord(options.headers);
  const idleTimeoutMs = normalizeIdleTimeout(options.idleTimeoutMs);

  return (file, parts, ctx): Promise<PcsUploadResult> => {
    if (ctx.signal?.aborted) {
      return Promise.reject(pcsAbortError());
    }

    if (!action) {
      return Promise.reject(new PcsUploadError('configuration', 'Missing upload action'));
    }

    if (!Array.isArray(parts) || parts.length !== 1 || !parts[0] || !(parts[0].blob instanceof Blob)) {
      return Promise.reject(
        new PcsUploadError('configuration', 'The built-in upload transport requires exactly one prepared part'),
      );
    }

    if (typeof XMLHttpRequest === 'undefined') {
      return Promise.reject(new PcsUploadError('configuration', 'XMLHttpRequest is not available'));
    }

    const part = parts[0];

    return new Promise<PcsUploadResult>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const signal = ctx.signal;
      let upload: XMLHttpRequestUpload | undefined;

      try {
        upload = xhr.upload;
      } catch {
        upload = undefined;
      }

      let settled = false;
      let timeoutCause = false;
      let idleTimer: ReturnType<typeof setTimeout> | undefined;
      let lastLoaded = -1;

      const stopIdleTimer = () => {
        if (idleTimer !== undefined) {
          clearTimeout(idleTimer);
          idleTimer = undefined;
        }
      };

      const cleanup = () => {
        stopIdleTimer();
        try {
          signal?.removeEventListener('abort', onAbortSignal);
        } catch {
          // The signal may be from a foreign implementation.
        }
        xhr.onload = null;
        xhr.onerror = null;
        xhr.onabort = null;
        xhr.ontimeout = null;

        if (upload) {
          upload.onprogress = null;
          upload.onload = null;
          upload.onerror = null;
        }
      };

      const finish = (fn: () => void) => {
        if (settled) {
          return;
        }

        settled = true;
        cleanup();
        fn();
      };

      const abortXhr = () => {
        try {
          xhr.abort();
        } catch {
          // Aborting a stub or an already-finished request must not throw.
        }
      };

      const timeoutFailure = () => {
        if (settled) {
          return;
        }

        // Record the cause before aborting: a synchronous abort callback must stay a timeout.
        timeoutCause = true;
        const error = new PcsUploadError('timeout');
        finish(() => reject(error));
        abortXhr();
      };

      const armIdleTimer = () => {
        if (idleTimeoutMs <= 0 || settled) {
          return;
        }

        stopIdleTimer();
        idleTimer = setTimeout(() => {
          idleTimer = undefined;
          timeoutFailure();
        }, idleTimeoutMs);
      };

      const onAbortSignal = () => {
        if (settled) {
          return;
        }

        finish(() => reject(pcsAbortError()));
        abortXhr();
      };

      if (upload) {
        upload.onprogress = event => {
          if (settled) {
            return;
          }

          const loaded =
            typeof event.loaded === 'number' && Number.isFinite(event.loaded) && event.loaded >= 0 ? event.loaded : 0;
          const total =
            event.lengthComputable &&
            typeof event.total === 'number' &&
            Number.isFinite(event.total) &&
            event.total >= 0
              ? event.total
              : undefined;

          ctx.progress(loaded, total);

          if (idleTimeoutMs > 0) {
            if (loaded > lastLoaded) {
              lastLoaded = loaded;
              armIdleTimer();
            }

            if (total !== undefined && loaded >= total) {
              stopIdleTimer();
            }
          }
        };
        upload.onload = () => {
          if (!settled) {
            stopIdleTimer();
          }
        };
      }

      xhr.onload = () => {
        const body = parseXhrBody(xhr);
        const status = xhr.status;

        if (isPcsUploadSuccessStatus(status)) {
          finish(() => resolve({ status, ...(body !== undefined ? { body } : {}) }));

          return;
        }

        if (isPcsHttpStatus(status)) {
          let retryAfterMs: number | undefined;

          try {
            retryAfterMs = parseRetryAfter(xhr.getResponseHeader?.('retry-after'));
          } catch {
            retryAfterMs = undefined;
          }

          const error = new PcsUploadError('http', {
            status,
            ...(retryAfterMs !== undefined ? { retryAfterMs } : {}),
          });
          finish(() => reject(error));

          return;
        }

        finish(() => reject(new PcsUploadError('network', 'The server returned an invalid HTTP status.')));
      };
      xhr.onerror = () => finish(() => reject(new PcsUploadError('network')));
      xhr.ontimeout = () => {
        if (!settled) {
          timeoutCause = true;
        }
        finish(() => reject(new PcsUploadError('timeout')));
      };
      xhr.onabort = () => {
        finish(() => reject(timeoutCause ? new PcsUploadError('timeout') : pcsAbortError()));
      };

      try {
        xhr.open(method, action, true);
      } catch (error) {
        finish(() =>
          reject(
            new PcsUploadError('configuration', {
              message: error instanceof Error ? error.message : String(error),
              cause: error,
            }),
          ),
        );

        return;
      }

      let hasContentType = false;

      try {
        for (const [name, value] of Object.entries(headers)) {
          if (name.toLowerCase() === 'content-type') {
            hasContentType = true;
          }
          xhr.setRequestHeader(name, value);
        }

        if (method === 'PUT' && !hasContentType) {
          xhr.setRequestHeader('Content-Type', part.blob.type || 'application/octet-stream');
        }
      } catch (error) {
        finish(() =>
          reject(
            new PcsUploadError('configuration', {
              message: error instanceof Error ? error.message : String(error),
              cause: error,
            }),
          ),
        );

        return;
      }

      signal?.addEventListener('abort', onAbortSignal, { once: true });

      if (signal?.aborted) {
        onAbortSignal();

        return;
      }

      try {
        if (method === 'POST') {
          const data = new FormData();

          for (const [name, value] of Object.entries(fields)) {
            data.append(name, value);
          }

          data.append(fieldName, part.blob, part.filename || file.name);
          armIdleTimer();
          xhr.send(data);
        } else {
          armIdleTimer();
          xhr.send(part.blob);
        }
      } catch (error) {
        finish(() =>
          reject(
            new PcsUploadError('network', {
              message: error instanceof Error ? error.message : String(error),
              cause: error,
            }),
          ),
        );
      }
    });
  };
}
