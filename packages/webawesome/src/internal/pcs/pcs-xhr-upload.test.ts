// Tests assert localized labels and sample names.
// cspell:disable

import { expect } from '@open-wc/testing';
import sinon from 'sinon';
import { PcsUploadError, type PcsPreparedPart, type PcsUploadContext } from '../../utilities/pcs-upload.js';
import { createPcsXhrTransport } from './xhr-upload.js';

class FakeXHR {
  static instances: FakeXHR[] = [];
  static throwOnOpen = false;
  static throwOnSend = false;
  upload: {
    onprogress: ((event: { loaded: number; total: number; lengthComputable: boolean }) => void) | null;
    onload: (() => void) | null;
    onerror: (() => void) | null;
  } = {
    onprogress: null,
    onload: null,
    onerror: null,
  };
  method = '';
  url = '';
  async = false;
  headerCalls: Array<[string, string]> = [];
  headers: Record<string, string> = {};
  responseHeaders: Record<string, string> = {};
  body: unknown;
  status = 0;
  responseText = '';
  aborted = false;
  sendCount = 0;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;
  ontimeout: (() => void) | null = null;

  constructor() {
    FakeXHR.instances.push(this);
  }

  open(method: string, url: string, async = true) {
    if (FakeXHR.throwOnOpen) {
      throw new Error('open failed');
    }
    this.method = method;
    this.url = url;
    this.async = async;
  }

  setRequestHeader(name: string, value: string) {
    this.headerCalls.push([name, value]);
    this.headers[name] = value;
  }

  getResponseHeader(name: string) {
    const wanted = name.toLowerCase();
    for (const [key, value] of Object.entries(this.responseHeaders)) {
      if (key.toLowerCase() === wanted) {
        return value;
      }
    }
    return null;
  }

  send(body: unknown) {
    if (FakeXHR.throwOnSend) {
      throw new Error('send failed');
    }
    this.body = body;
    this.sendCount++;
  }

  abort() {
    this.aborted = true;
    this.onabort?.();
  }

  progress(loaded: number, total: number, lengthComputable = true) {
    this.upload.onprogress?.({ loaded, total, lengthComputable });
  }

  finishUpload() {
    this.upload.onload?.();
  }

  respond(status: number, body?: unknown, contentType = 'application/json', headers: Record<string, string> = {}) {
    this.status = status;
    this.responseHeaders = { ...headers };
    if (contentType) {
      this.responseHeaders['Content-Type'] = contentType;
    }
    this.responseText = typeof body === 'string' ? body : body === undefined ? '' : JSON.stringify(body);
    this.onload?.();
  }

  failNetwork() {
    this.onerror?.();
  }

  failTimeout() {
    this.ontimeout?.();
  }
}

const makeFile = (name = 'photo.png', content = 'hello', type = 'image/png') => new File([content], name, { type });
const makePart = (content = 'hello', type = 'image/png', filename = 'photo.png'): PcsPreparedPart => ({
  name: 'original',
  blob: new Blob([content], { type }),
  filename,
});

function makeContext(signal?: AbortSignal) {
  const progress: Array<{ loaded: number; total?: number }> = [];
  const controller = new AbortController();
  const ctx: PcsUploadContext & { progress(loaded: number, total?: number): void } = {
    id: 'item-1',
    attempt: 1,
    signal: signal ?? controller.signal,
    progress: (loaded, total) => {
      progress.push({ loaded, ...(total !== undefined ? { total } : {}) });
    },
  };
  return { ctx, progress, controller };
}

async function rejectionOf(promise: Promise<unknown>): Promise<Error> {
  try {
    await promise;
  } catch (error) {
    return error as Error;
  }
  throw new Error('Expected promise to reject');
}

describe('createPcsXhrTransport()', () => {
  let originalXhr: typeof XMLHttpRequest;

  beforeEach(() => {
    FakeXHR.instances = [];
    FakeXHR.throwOnOpen = false;
    FakeXHR.throwOnSend = false;
    originalXhr = window.XMLHttpRequest;
    window.XMLHttpRequest = FakeXHR as unknown as typeof XMLHttpRequest;
  });

  afterEach(() => {
    window.XMLHttpRequest = originalXhr;
    sinon.restore();
  });

  it('fails configuration and pre-aborted requests before creating an XHR', async () => {
    const file = makeFile();
    const part = makePart();
    const { ctx } = makeContext();

    const invalidCases: Array<{ transport: ReturnType<typeof createPcsXhrTransport>; parts: (typeof part)[] }> = [
      { transport: createPcsXhrTransport({ action: '' }), parts: [part] },
      { transport: createPcsXhrTransport({ action: '   ' }), parts: [part] },
      { transport: createPcsXhrTransport({ action: '/upload' }), parts: [] },
      { transport: createPcsXhrTransport({ action: '/upload' }), parts: [part, part] },
      { transport: createPcsXhrTransport({ action: '/upload' }), parts: [{ ...part, blob: null as never }] },
    ];
    for (const { transport, parts } of invalidCases) {
      const error = await rejectionOf(transport(file, parts, ctx));
      expect(error).to.be.instanceOf(PcsUploadError);
      expect((error as PcsUploadError).code).to.equal('configuration');
    }
    expect(FakeXHR.instances).to.have.lengthOf(0);

    const aborted = new AbortController();
    aborted.abort();
    const abortedCtx = makeContext(aborted.signal);
    const abortError = await rejectionOf(createPcsXhrTransport({ action: '/upload' })(file, [part], abortedCtx.ctx));
    expect(abortError.name).to.equal('AbortError');
    expect(FakeXHR.instances).to.have.lengthOf(0);
  });

  it('runs simultaneous POST and PUT requests with independent snapshots and exact bytes', async () => {
    const fields = { folder: 'products', tag: 'summer' };
    const headers = { 'X-Test': 'yes' };
    const post = createPcsXhrTransport({ action: ' /upload ', method: 'POST', fieldName: 'upload', fields, headers });
    const put = createPcsXhrTransport({ action: '/put', method: 'PUT' });
    fields.folder = 'changed';
    headers['X-Test'] = 'changed';

    const postDone = post(
      makeFile('photo.png', 'PNGDATA', 'image/png'),
      [makePart('PNGDATA', 'image/png', 'photo.png')],
      makeContext().ctx,
    );
    const binary = new Uint8Array([0, 1, 2, 255, 128]).buffer;
    const putDone = put(
      makeFile('blob.bin', '', 'application/octet-stream'),
      [{ name: 'original', blob: new Blob([binary], { type: 'application/octet-stream' }), filename: 'blob.bin' }],
      makeContext().ctx,
    );

    expect(FakeXHR.instances).to.have.lengthOf(2);
    const postXhr = FakeXHR.instances[0];
    const putXhr = FakeXHR.instances[1];

    expect(postXhr.method).to.equal('POST');
    expect(postXhr.url).to.equal('/upload');
    expect(postXhr.headers['X-Test']).to.equal('yes');
    expect(postXhr.body).to.be.instanceOf(FormData);
    const entries = [...(postXhr.body as FormData).entries()];
    expect(entries.map(([name]) => name)).to.deep.equal(['folder', 'tag', 'upload']);
    expect(entries[0][1]).to.equal('products');
    expect(entries[1][1]).to.equal('summer');
    const sent = entries[2][1] as File;
    expect(sent.name).to.equal('photo.png');
    expect(sent.type).to.equal('image/png');
    expect(await sent.text()).to.equal('PNGDATA');

    expect(putXhr.method).to.equal('PUT');
    expect(putXhr.url).to.equal('/put');
    expect(putXhr.headerCalls).to.deep.equal([['Content-Type', 'application/octet-stream']]);
    expect(putXhr.body).to.be.instanceOf(Blob);
    const sentBytes = new Uint8Array(await (putXhr.body as Blob).arrayBuffer());
    expect([...sentBytes]).to.deep.equal([0, 1, 2, 255, 128]);

    postXhr.progress(3, 7);
    putXhr.finishUpload();
    postXhr.respond(201, { id: 5 });
    putXhr.respond(200, { ok: true });

    expect(await postDone).to.deep.equal({ status: 201, body: { id: 5 } });
    expect(await putDone).to.deep.equal({ status: 200, body: { ok: true } });
  });

  it('honors explicit content-type header casing and skips the default on PUT', async () => {
    const file = makeFile('blob.bin', '1234', 'application/octet-stream');
    const transport = createPcsXhrTransport({
      action: '/put',
      method: 'PUT',
      headers: { 'content-type': 'application/custom' },
    });
    const done = transport(
      file,
      [{ name: 'original', blob: new Blob(['1234'], { type: '' }), filename: 'blob.bin' }],
      makeContext().ctx,
    );
    const xhr = FakeXHR.instances[0];

    expect(xhr.headerCalls).to.deep.equal([['content-type', 'application/custom']]);
    expect(xhr.headers['Content-Type']).to.equal(undefined);
    xhr.respond(204, undefined, '');
    expect(await done).to.deep.equal({ status: 204 });
  });

  it('defaults PUT content type to application/octet-stream and parses JSON, text and empty bodies', async () => {
    const put = createPcsXhrTransport({ action: '/put', method: 'PUT' });
    const putDone = put(
      makeFile('blob.bin', '', ''),
      [{ name: 'original', blob: new Blob(['1234'], { type: '' }), filename: 'blob.bin' }],
      makeContext().ctx,
    );
    const putXhr = FakeXHR.instances[0];
    expect(putXhr.headers['Content-Type']).to.equal('application/octet-stream');
    putXhr.respond(200, 'plain text', 'text/plain');
    expect(await putDone).to.deep.equal({ status: 200, body: 'plain text' });

    const post = createPcsXhrTransport({ action: '/upload' });
    const jsonDone = post(makeFile(), [makePart()], makeContext().ctx);
    FakeXHR.instances[1].respond(204, undefined, '');
    expect(await jsonDone).to.deep.equal({ status: 204 });

    const textDone = post(makeFile(), [makePart()], makeContext().ctx);
    FakeXHR.instances[2].respond(200, '{broken json', 'application/json');
    expect(await textDone).to.deep.equal({ status: 200, body: '{broken json' });
  });

  it('rejects HTTP failures once with status and Retry-After without exposing the body', async () => {
    const transport = createPcsXhrTransport({ action: '/upload' });
    const file = makeFile();
    const part = makePart();

    for (const status of [403, 500]) {
      const done = transport(file, [part], makeContext().ctx);
      const xhr = FakeXHR.instances[FakeXHR.instances.length - 1]!;
      xhr.respond(status, { error: 'secret signed url https://private.example' });
      const error = (await rejectionOf(done)) as PcsUploadError;
      expect(error).to.be.instanceOf(PcsUploadError);
      expect(error.code).to.equal('http');
      expect(error.status).to.equal(status);
      expect(error.retryAfterMs).to.equal(undefined);
      expect(error.message).not.to.include('secret');
      expect(xhr.sendCount).to.equal(1);
      expect(xhr.onload).to.equal(null);
      expect(xhr.onerror).to.equal(null);
      expect(xhr.upload.onprogress).to.equal(null);
    }

    const retryDone = transport(file, [part], makeContext().ctx);
    FakeXHR.instances[FakeXHR.instances.length - 1]!.respond(429, { hidden: true }, 'application/json', {
      'Retry-After': '2',
    });
    const retryError = (await rejectionOf(retryDone)) as PcsUploadError;
    expect(retryError.code).to.equal('http');
    expect(retryError.status).to.equal(429);
    expect(retryError.retryAfterMs).to.equal(2000);

    const badRetryDone = transport(file, [part], makeContext().ctx);
    FakeXHR.instances[FakeXHR.instances.length - 1]!.respond(429, {}, 'application/json', {
      'Retry-After': 'not-a-delay',
    });
    expect(((await rejectionOf(badRetryDone)) as PcsUploadError).retryAfterMs).to.equal(undefined);

    const dateDone = transport(file, [part], makeContext().ctx);
    FakeXHR.instances[FakeXHR.instances.length - 1]!.respond(429, {}, 'application/json', {
      'Retry-After': new Date(Date.now() + 5000).toUTCString(),
    });
    const dateError = (await rejectionOf(dateDone)) as PcsUploadError;
    expect(dateError.retryAfterMs).to.be.within(3000, 6000);
  });

  it('maps network and XHR timeout events to typed failures and cleans listeners', async () => {
    const transport = createPcsXhrTransport({ action: '/upload' });
    const file = makeFile();
    const part = makePart();

    const networkDone = transport(file, [part], makeContext().ctx);
    const networkXhr = FakeXHR.instances[FakeXHR.instances.length - 1]!;
    networkXhr.failNetwork();
    const networkError = (await rejectionOf(networkDone)) as PcsUploadError;
    expect(networkError.code).to.equal('network');
    expect(networkXhr.onload).to.equal(null);
    expect(networkXhr.onerror).to.equal(null);

    const timeoutDone = transport(file, [part], makeContext().ctx);
    const timeoutXhr = FakeXHR.instances[FakeXHR.instances.length - 1]!;
    timeoutXhr.failTimeout();
    const timeoutError = (await rejectionOf(timeoutDone)) as PcsUploadError;
    expect(timeoutError.code).to.equal('timeout');
    expect(timeoutXhr.ontimeout).to.equal(null);
  });

  it('aborts in flight, removes signal listeners and ignores late responses', async () => {
    const transport = createPcsXhrTransport({ action: '/upload' });
    const file = makeFile();
    const part = makePart();
    const controller = new AbortController();
    const removeSpy = sinon.spy(controller.signal, 'removeEventListener');
    const { ctx } = makeContext(controller.signal);
    const done = transport(file, [part], ctx);
    const xhr = FakeXHR.instances[FakeXHR.instances.length - 1]!;

    controller.abort();
    const error = await rejectionOf(done);
    expect(error.name).to.equal('AbortError');
    expect(xhr.aborted).to.equal(true);
    expect(removeSpy.called).to.equal(true);
    expect(xhr.onload).to.equal(null);
    expect(xhr.onabort).to.equal(null);

    xhr.respond(200, { ok: true });
    await Promise.resolve();
    expect(xhr.onload).to.equal(null);
  });

  it('times out a send with no progress', async () => {
    const clock = sinon.useFakeTimers();
    const transport = createPcsXhrTransport({ action: '/upload', idleTimeoutMs: 1000 });
    const done = transport(makeFile(), [makePart()], makeContext().ctx);
    const errorPromise = rejectionOf(done);
    const xhr = FakeXHR.instances[FakeXHR.instances.length - 1]!;

    await clock.tickAsync(999);
    expect(xhr.aborted).to.equal(false);
    await clock.tickAsync(1);
    const error = (await errorPromise) as PcsUploadError;
    expect(error).to.be.instanceOf(PcsUploadError);
    expect(error.code).to.equal('timeout');
    expect(xhr.aborted).to.equal(true);
  });

  it('does not extend idle time for repeated identical progress, but extends for advancing bytes', async () => {
    const clock = sinon.useFakeTimers();
    const transport = createPcsXhrTransport({ action: '/upload', idleTimeoutMs: 1000 });
    const file = makeFile();
    const part = makePart();

    const repeatedDone = transport(file, [part], makeContext().ctx);
    const repeatedError = rejectionOf(repeatedDone);
    const repeatedXhr = FakeXHR.instances[FakeXHR.instances.length - 1]!;
    repeatedXhr.progress(2, 10);
    await clock.tickAsync(600);
    repeatedXhr.progress(2, 10);
    await clock.tickAsync(400);
    expect(((await repeatedError) as PcsUploadError).code).to.equal('timeout');

    const advancingDone = transport(file, [part], makeContext().ctx);
    const advancingXhr = FakeXHR.instances[FakeXHR.instances.length - 1]!;
    advancingXhr.progress(1, 10);
    await clock.tickAsync(600);
    advancingXhr.progress(2, 10);
    await clock.tickAsync(600);
    let settled = false;
    void advancingDone.then(() => (settled = true));
    expect(settled).to.equal(false);
    advancingXhr.finishUpload();
    await clock.tickAsync(5000);
    advancingXhr.respond(200, { ok: true });
    expect(await advancingDone).to.deep.equal({ status: 200, body: { ok: true } });
  });

  it('stops the idle timer after the upload body completes even when the server responds slowly', async () => {
    const clock = sinon.useFakeTimers();
    const transport = createPcsXhrTransport({ action: '/upload', idleTimeoutMs: 500 });
    const done = transport(makeFile(), [makePart()], makeContext().ctx);
    const xhr = FakeXHR.instances[FakeXHR.instances.length - 1]!;
    xhr.progress(5, 10);
    xhr.finishUpload();
    await clock.tickAsync(5000);
    xhr.respond(200, { ok: true });
    expect(await done).to.deep.equal({ status: 200, body: { ok: true } });
  });

  it('cleans timers so a late callback from a canceled attempt cannot settle a successful retry', async () => {
    const clock = sinon.useFakeTimers();
    try {
      const transport = createPcsXhrTransport({ action: '/upload', idleTimeoutMs: 1000 });
      const file = makeFile();
      const part = makePart();
      const firstController = new AbortController();
      const firstDone = transport(file, [part], makeContext(firstController.signal).ctx);
      const firstXhr = FakeXHR.instances[FakeXHR.instances.length - 1]!;
      firstController.abort();
      expect((await rejectionOf(firstDone)).name).to.equal('AbortError');
      expect(firstXhr.aborted).to.equal(true);

      const secondDone = transport(file, [part], makeContext().ctx);
      const secondXhr = FakeXHR.instances[FakeXHR.instances.length - 1]!;
      secondXhr.finishUpload();
      secondXhr.respond(200, { ok: true });
      expect(await secondDone).to.deep.equal({ status: 200, body: { ok: true } });
      await clock.tickAsync(5000);
      expect(FakeXHR.instances).to.have.lengthOf(2);
      expect(secondXhr.sendCount).to.equal(1);
      expect(firstXhr.onload).to.equal(null);
      expect(secondXhr.onload).to.equal(null);
    } finally {
      clock.restore();
    }
  });

  it('keeps a user abort distinct from a timeout near expiry', async () => {
    const clock = sinon.useFakeTimers();
    const transport = createPcsXhrTransport({ action: '/upload', idleTimeoutMs: 1000 });
    const controller = new AbortController();
    const done = transport(makeFile(), [makePart()], makeContext(controller.signal).ctx);
    const xhr = FakeXHR.instances[FakeXHR.instances.length - 1]!;
    xhr.progress(1, 10);
    await clock.tickAsync(900);
    controller.abort();
    const error = await rejectionOf(done);
    expect(error.name).to.equal('AbortError');
    await clock.tickAsync(200);
    expect(xhr.aborted).to.equal(true);
  });

  it('ignores non-positive and non-finite idle timeouts', async () => {
    for (const idleTimeoutMs of [0, -5, Number.NaN, Number.POSITIVE_INFINITY]) {
      const clock = sinon.useFakeTimers();
      const transport = createPcsXhrTransport({ action: '/upload', idleTimeoutMs });
      const done = transport(makeFile(), [makePart()], makeContext().ctx);
      await clock.tickAsync(60_000);
      FakeXHR.instances[FakeXHR.instances.length - 1]!.respond(200);
      expect(await done).to.deep.equal({ status: 200 });
      clock.restore();
    }
  });

  it('settles synchronous XHR exceptions once and cleans up', async () => {
    const transport = createPcsXhrTransport({ action: '/upload' });
    FakeXHR.throwOnOpen = true;
    const openError = (await rejectionOf(transport(makeFile(), [makePart()], makeContext().ctx))) as PcsUploadError;
    expect(openError).to.be.instanceOf(PcsUploadError);
    expect(openError.code).to.equal('configuration');
    expect(FakeXHR.instances[0].sendCount).to.equal(0);

    FakeXHR.throwOnOpen = false;
    FakeXHR.throwOnSend = true;
    const sendError = (await rejectionOf(transport(makeFile(), [makePart()], makeContext().ctx))) as PcsUploadError;
    expect(sendError).to.be.instanceOf(PcsUploadError);
    expect(sendError.code).to.equal('network');
    expect(FakeXHR.instances[1].onload).to.equal(null);
  });
});
