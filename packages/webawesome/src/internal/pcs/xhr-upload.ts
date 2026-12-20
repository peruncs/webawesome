// Private built-in XHR transport for wa-pcs-file-upload. Side-effect free; not part of the public package API.

import {
  isPcsUploadSuccessStatus,
  pcsAbortError,
  PcsUploadError,
  throwIfPcsAborted,
  type PcsUploadErrorCode,
  type PcsUploadTransport,
} from '../../utilities/pcs-upload.js';

/** The settings for the built-in XHR transport. */
export interface PcsXhrOptions {
  action: string;
  method?: 'POST' | 'PUT';
  fieldName?: string;
  fields?: Readonly<Record<string, string>>;
  headers?: Readonly<Record<string, string>>;
  /** Inactivity timeout for the upload body phase in milliseconds. Zero or invalid values disable it. */
  idleTimeoutMs?: number;
}

/** The response body: parsed JSON when the server says so, otherwise text, or `undefined` when it is empty. */
function responseBody(xhr: XMLHttpRequest): unknown {
  const text = xhr.responseText;

  if (xhr.getResponseHeader('content-type')?.toLowerCase().includes('json')) {
    try {
      return JSON.parse(text);
    } catch {
      // The server announced JSON and sent something else. The text is more useful than an error.
    }
  }

  return text || undefined;
}

/** A `Retry-After` header, which holds seconds or a date, in milliseconds from now. */
function retryAfter(xhr: XMLHttpRequest): number | undefined {
  const value = xhr.getResponseHeader('retry-after')?.trim() ?? '';

  if (/^\d+$/.test(value)) {
    return Number(value) * 1000;
  }

  const date = Date.parse(value);

  return Number.isNaN(date) ? undefined : Math.max(0, date - Date.now());
}

/** Reports an exception that the browser threw as a typed failure. */
const failure = (code: PcsUploadErrorCode, cause: unknown) =>
  new PcsUploadError(code, { message: cause instanceof Error ? cause.message : String(cause), cause });

/**
 * Creates a `PcsUploadTransport` that sends exactly one prepared part with XMLHttpRequest. Headers and fields are copied
 * once, so a request in flight never reads mutable element properties.
 */
export function createPcsXhrTransport(options: PcsXhrOptions): PcsUploadTransport {
  const { method = 'POST', fieldName, idleTimeoutMs = 0 } = options;
  const action = options.action.trim();
  const fields = Object.entries(options.fields ?? {});
  const headers = Object.entries(options.headers ?? {});

  return async (file, parts, { signal, progress }) => {
    throwIfPcsAborted(signal);

    if (!action) {
      throw new PcsUploadError('configuration', 'Missing upload action');
    }

    if (parts.length !== 1) {
      throw new PcsUploadError(
        'configuration',
        'The built-in upload transport requires exactly one prepared part; use a custom transport for multiple parts',
      );
    }

    const [{ blob, filename }] = parts;
    const xhr = new XMLHttpRequest();
    let body: Blob | FormData = blob;

    try {
      xhr.open(method, action);
      headers.forEach(([name, value]) => xhr.setRequestHeader(name, value));

      if (method === 'PUT' && !headers.some(([name]) => name.toLowerCase() === 'content-type')) {
        xhr.setRequestHeader('Content-Type', blob.type || 'application/octet-stream');
      }
    } catch (error) {
      throw failure('configuration', error);
    }

    if (method === 'POST') {
      body = new FormData();

      for (const [name, value] of fields) {
        body.append(name, value);
      }

      body.append(fieldName || 'file', blob, filename || file.name);
    }

    return new Promise((resolve, reject) => {
      let idleTimer: ReturnType<typeof setTimeout> | undefined;
      let lastLoaded = -1;

      const stopIdleTimer = () => clearTimeout(idleTimer);
      const cleanUp = () => {
        stopIdleTimer();
        signal.removeEventListener('abort', abort);
        xhr.onload = xhr.onerror = xhr.onabort = xhr.ontimeout = null;
        xhr.upload.onload = xhr.upload.onprogress = null;
      };
      const fail = (error: Error) => {
        cleanUp();
        reject(error);
      };
      const abort = () => {
        // Settle first, so the abort event of the request cannot change the reason.
        fail(pcsAbortError());
        xhr.abort();
      };
      const restartIdleTimer = () => {
        stopIdleTimer();

        if (idleTimeoutMs > 0 && Number.isFinite(idleTimeoutMs)) {
          idleTimer = setTimeout(() => {
            fail(new PcsUploadError('timeout'));
            xhr.abort();
          }, idleTimeoutMs);
        }
      };

      xhr.upload.onprogress = ({ loaded, total, lengthComputable }) => {
        if (loaded > lastLoaded) {
          lastLoaded = loaded;
          restartIdleTimer();
        }

        progress(loaded, lengthComputable ? total : undefined);
      };
      // The server may take its time once it has every byte.
      xhr.upload.onload = stopIdleTimer;
      xhr.onerror = () => fail(new PcsUploadError('network'));
      xhr.ontimeout = () => fail(new PcsUploadError('timeout'));
      xhr.onabort = () => fail(pcsAbortError());
      xhr.onload = () => {
        const { status } = xhr;

        if (isPcsUploadSuccessStatus(status)) {
          const response = responseBody(xhr);
          cleanUp();
          resolve({ status, ...(response !== undefined ? { body: response } : {}) });
        } else {
          fail(new PcsUploadError('http', { status, retryAfterMs: retryAfter(xhr) }));
        }
      };

      signal.addEventListener('abort', abort);
      restartIdleTimer();

      try {
        xhr.send(body);
      } catch (error) {
        fail(failure('network', error));
      }
    });
  };
}
