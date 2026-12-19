import { expect, waitUntil } from '@open-wc/testing';
import sinon from 'sinon';
import { PcsImagePrepareError, createImagePrepare, type PcsImagePrepareOptions } from './pcs-image-prepare.js';

class FakeWorker {
  static instances: FakeWorker[] = [];
  url: string | URL;
  options?: WorkerOptions;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  messages: Record<string, unknown>[] = [];
  terminated = false;
  responder?: (worker: FakeWorker, message: Record<string, unknown>) => void;

  constructor(url: string | URL, options?: WorkerOptions) {
    this.url = url;
    this.options = options;
    FakeWorker.instances.push(this);
  }

  postMessage(message: Record<string, unknown>) {
    this.messages.push(message);
    this.responder?.(this, message);
  }

  terminate() {
    this.terminated = true;
  }

  reply(data: Record<string, unknown>) {
    this.onmessage?.({ data } as MessageEvent);
  }
}

function replyWithPart(worker: FakeWorker, message: Record<string, unknown>, blob?: Blob, filename = 'out.webp') {
  if (message.cancel) {
    return;
  }
  const mimeType = (message.options as { mimeType?: string } | undefined)?.mimeType || 'image/webp';
  const type = blob?.type || mimeType;
  worker.reply({
    id: message.id,
    ok: true,
    width: 10,
    height: 10,
    part: { name: 'prepared', blob: blob ?? new Blob(['image-bytes'], { type }), filename, mimeType: type },
  });
}

function ctxFor(id = 'item-1', signal = new AbortController().signal) {
  return { id, attempt: 1, signal };
}

async function tinyImageFile(name = 'tiny.png'): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = 24;
  canvas.height = 12;
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#2255aa';
  context.fillRect(0, 0, 24, 12);
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));

  return new File([blob!], name, { type: 'image/png' });
}

describe('createImagePrepare()', () => {
  let originalWorker: typeof Worker;

  beforeEach(() => {
    FakeWorker.instances = [];
    originalWorker = window.Worker;
  });

  afterEach(() => {
    window.Worker = originalWorker;
    sinon.restore();
  });

  it('returns the unchanged file without creating a worker when no transform is requested', async () => {
    let factoryCalled = false;
    const prepare = createImagePrepare({
      createWorker: () => {
        factoryCalled = true;
        return new FakeWorker('unused') as unknown as Worker;
      },
    });
    const file = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    const parts = await prepare(file, ctxFor());

    expect(factoryCalled).to.equal(false);
    expect(parts).to.have.lengthOf(1);
    expect(parts[0]).to.deep.equal({ name: 'original', blob: file, filename: 'notes.txt' });
  });

  it('prefers the createWorker factory over workerUrl and terminates the worker', async () => {
    window.Worker = class {
      constructor() {
        throw new Error('window.Worker must not be used when a factory is given');
      }
    } as unknown as typeof Worker;
    let worker!: FakeWorker;
    const prepare = createImagePrepare({
      workerUrl: 'https://cdn.example.com/worker.js',
      maxWidth: 100,
      quality: 0.6,
      createWorker: () => {
        worker = new FakeWorker('factory-url');
        worker.responder = (instance, message) => replyWithPart(instance, message);
        return worker as unknown as Worker;
      },
    });
    const file = new File(['raw-image'], 'photo.png', { type: 'image/png' });
    const parts = await prepare(file, ctxFor());

    expect(worker.url).to.equal('factory-url');
    expect(worker.messages).to.have.lengthOf(1);
    expect(worker.messages[0].file).to.equal(file);
    expect(worker.messages[0].options).to.include({ maxWidth: 100, quality: 0.6 });
    expect(worker.terminated).to.equal(true);
    expect(parts[0].name).to.equal('original');
    expect(parts[0].filename).to.equal('out.webp');
    expect(parts[0].blob.type).to.equal('image/webp');
  });

  it('uses an explicit workerUrl with the browser Worker constructor', async () => {
    const created: FakeWorker[] = [];
    window.Worker = class extends FakeWorker {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        created.push(this);
        this.responder = (instance, message) => replyWithPart(instance, message);
      }
    } as unknown as typeof Worker;
    const prepare = createImagePrepare({ workerUrl: '/workers/prepare.js', maxWidth: 50 });
    await prepare(new File(['raw'], 'photo.png', { type: 'image/png' }), ctxFor());

    expect(created).to.have.lengthOf(1);
    expect(String(created[0].url)).to.equal(new URL('/workers/prepare.js', document.baseURI).href);
    expect(created[0].terminated).to.equal(true);
  });

  it('bootstraps cross-origin workers through a module Blob and revokes the URL', async () => {
    let bootstrapBlob: Blob | undefined;
    const createSpy = sinon.stub(URL, 'createObjectURL').callsFake((blob: Blob) => {
      bootstrapBlob = blob;

      return 'blob:https://test.invalid/bootstrap';
    });
    const revokeSpy = sinon.spy(URL, 'revokeObjectURL');
    const created: FakeWorker[] = [];
    window.Worker = class extends FakeWorker {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        created.push(this);
        this.responder = (instance, message) => replyWithPart(instance, message);
      }
    } as unknown as typeof Worker;
    const prepare = createImagePrepare({ workerUrl: 'https://cdn.example.com/pcs-image-worker.js', maxWidth: 20 });

    await prepare(new File(['raw'], 'photo.png', { type: 'image/png' }), ctxFor());

    expect(created).to.have.lengthOf(1);
    expect(createSpy.calledOnce).to.equal(true);
    expect(String(created[0].url)).to.equal('blob:https://test.invalid/bootstrap');
    expect(bootstrapBlob).to.exist;
    const bootstrap = await bootstrapBlob!.text();
    expect(bootstrap).to.include('import "https://cdn.example.com/pcs-image-worker.js";');
    expect(revokeSpy.calledOnce).to.equal(true);
    expect(revokeSpy.firstCall.args[0]).to.equal('blob:https://test.invalid/bootstrap');
    expect(created[0].terminated).to.equal(true);
  });

  it('sends one request per variant with its own options and keeps input order', async () => {
    let worker!: FakeWorker;
    const prepare = createImagePrepare({
      crop: { x: 0.1, y: 0.2, width: 0.5, height: 0.5 },
      quality: 0.8,
      variants: [
        { name: 'thumb', maxWidth: 120, mimeType: 'image/webp', quality: 0.7 },
        { name: 'hero', maxWidth: 900, mimeType: 'image/jpeg', quality: 0.9 },
      ],
      createWorker: () => {
        worker = new FakeWorker('factory');
        worker.responder = (instance, message) => {
          const options = message.options as { mimeType?: string; maxWidth?: number };
          replyWithPart(
            instance,
            message,
            new Blob([`${options.mimeType}-bytes`], { type: options.mimeType }),
            `photo-${options.maxWidth}.${options.mimeType === 'image/jpeg' ? 'jpg' : 'webp'}`,
          );
        };
        return worker as unknown as Worker;
      },
    });
    const parts = await prepare(new File(['raw'], 'photo.png', { type: 'image/png' }), ctxFor());

    expect(worker.messages).to.have.lengthOf(2);
    expect(worker.messages[0].options).to.include({ maxWidth: 120, mimeType: 'image/webp', quality: 0.7 });
    expect((worker.messages[0].options as { crop: unknown }).crop).to.deep.equal({
      x: 0.1,
      y: 0.2,
      width: 0.5,
      height: 0.5,
    });
    expect(worker.messages[1].options).to.include({ maxWidth: 900, mimeType: 'image/jpeg', quality: 0.9 });
    expect(parts.map(part => part.name)).to.deep.equal(['thumb', 'hero']);
    expect(parts.map(part => part.filename)).to.deep.equal(['photo-120.webp', 'photo-900.jpg']);
    expect(parts[1].blob.type).to.equal('image/jpeg');
  });

  it('resolves crops by queue id and falls back to getCrop', async () => {
    let worker!: FakeWorker;
    const cropper = { x: 0.25, y: 0.25, width: 0.5, height: 0.5 };
    const prepare = createImagePrepare({
      crops: { 'queue-2': cropper },
      getCrop: ctx => (ctx.id === 'queue-3' ? { x: 0, y: 0, width: 1, height: 0.5 } : undefined),
      maxWidth: 100,
      createWorker: () => {
        worker = new FakeWorker('factory');
        worker.responder = (instance, message) => replyWithPart(instance, message);
        return worker as unknown as Worker;
      },
    });
    const file = new File(['raw'], 'photo.png', { type: 'image/png' });

    await prepare(file, ctxFor('queue-2'));
    expect((worker.messages[0].options as { crop?: unknown }).crop).to.deep.equal(cropper);

    await prepare(file, ctxFor('queue-3'));
    expect((worker.messages[0].options as { crop?: unknown }).crop).to.deep.equal({
      x: 0,
      y: 0,
      width: 1,
      height: 0.5,
    });

    await prepare(file, ctxFor('queue-4'));
    expect((worker.messages[0].options as { crop?: unknown }).crop).to.equal(undefined);
  });

  it('aborts a pending job, posts a cancel message and terminates the worker', async () => {
    const controller = new AbortController();
    let worker!: FakeWorker;
    const prepare = createImagePrepare({
      maxWidth: 100,
      createWorker: () => {
        worker = new FakeWorker('factory');
        return worker as unknown as Worker;
      },
    });
    const promise = prepare(new File(['raw'], 'photo.png', { type: 'image/png' }), ctxFor('item-1', controller.signal));

    await waitUntil(() => worker?.messages.length === 1);
    controller.abort();

    let error: unknown;
    try {
      await promise;
    } catch (caught) {
      error = caught;
    }

    expect(error).to.be.instanceOf(DOMException);
    expect((error as Error).name).to.equal('AbortError');
    expect(worker.messages.some(message => message.cancel === true)).to.equal(true);
    expect(worker.terminated).to.equal(true);

    // Late replies after abort are ignored.
    replyWithPart(worker, worker.messages[0]);
  });

  it('ignores replies with a mismatched id', async () => {
    const controller = new AbortController();
    let worker!: FakeWorker;
    const prepare = createImagePrepare({
      maxWidth: 100,
      createWorker: () => {
        worker = new FakeWorker('factory');
        return worker as unknown as Worker;
      },
    });
    const promise = prepare(new File(['raw'], 'photo.png', { type: 'image/png' }), ctxFor('item-1', controller.signal));

    await waitUntil(() => worker?.messages.length === 1);
    worker.reply({
      id: 'other-id',
      ok: true,
      width: 1,
      height: 1,
      part: {
        name: 'prepared',
        blob: new Blob(['x'], { type: 'image/webp' }),
        filename: 'x.webp',
        mimeType: 'image/webp',
      },
    });
    worker.reply({
      id: worker.messages[0].id,
      ok: true,
      width: 1,
      height: 1,
      part: {
        name: 'prepared',
        blob: new Blob(['y'], { type: 'image/webp' }),
        filename: 'y.webp',
        mimeType: 'image/webp',
      },
    });
    const parts = await promise;

    expect(parts[0].filename).to.equal('y.webp');
  });

  it('falls back to bounded main-thread processing when the worker fails', async () => {
    const file = await tinyImageFile();
    const prepare = createImagePrepare({
      maxWidth: 12,
      createWorker: () => {
        const worker = new FakeWorker('factory');
        worker.responder = () => {
          queueMicrotask(() => worker.onerror?.(new ErrorEvent('error', { message: 'worker crashed' })));
        };
        return worker as unknown as Worker;
      },
    });
    const parts = await prepare(file, ctxFor());

    expect(parts).to.have.lengthOf(1);
    expect(parts[0].blob.size).to.be.greaterThan(0);
    expect(parts[0].filename).to.match(/^tiny\.(webp|png)$/);
  });

  it('falls back to the main thread when no worker URL can be resolved', async () => {
    const file = await tinyImageFile();
    window.Worker = class {
      constructor() {
        throw new Error('worker must not be created without a URL');
      }
    } as unknown as typeof Worker;
    const prepare = createImagePrepare({ maxWidth: 12 });
    const parts = await prepare(file, ctxFor());

    expect(parts[0].blob.size).to.be.greaterThan(0);
  });

  it('returns a recoverable error instead of uploading unprocessed oversized files', async () => {
    const file = await tinyImageFile();
    const prepare = createImagePrepare({
      maxWidth: 12,
      mainThreadLimitBytes: 1,
      createWorker: () => {
        throw new Error('CSP blocks workers');
      },
    });
    let error: unknown;

    try {
      await prepare(file, ctxFor());
    } catch (caught) {
      error = caught;
    }

    expect(error).to.be.instanceOf(PcsImagePrepareError);
    expect((error as Error).message).to.include('too large');
  });

  it('returns a recoverable error when a worker error reply fails on the main thread too', async () => {
    const prepare = createImagePrepare({
      maxWidth: 12,
      createWorker: () => {
        const worker = new FakeWorker('factory');
        worker.responder = (instance, message) => {
          instance.reply({ id: message.id, ok: false, error: 'unsupported image' });
        };
        return worker as unknown as Worker;
      },
    });
    const notAnImage = new File(['not an image'], 'broken.png', { type: 'image/png' });
    let error: unknown;

    try {
      await prepare(notAnImage, ctxFor());
    } catch (caught) {
      error = caught;
    }

    expect(error).to.be.instanceOf(PcsImagePrepareError);
  });

  it('rejects when preparation cannot run, and rejects empty AVIF setup', async () => {
    const prepare = createImagePrepare({
      maxWidth: 100,
      mimeType: 'image/avif',
      avif: { fallbackToWebP: false },
    });
    let error: unknown;

    try {
      await prepare(new File(['raw'], 'photo.png', { type: 'image/png' }), ctxFor());
    } catch (caught) {
      error = caught;
    }

    expect(error).to.be.instanceOf(PcsImagePrepareError);
    expect((error as Error).message).to.include('AVIF');
  });

  it('falls back from AVIF to WebP unless fallback is disabled', async () => {
    let worker!: FakeWorker;
    const prepare = createImagePrepare({
      maxWidth: 100,
      mimeType: 'image/avif',
      createWorker: () => {
        worker = new FakeWorker('factory');
        worker.responder = (instance, message) => replyWithPart(instance, message, undefined, 'photo.webp');
        return worker as unknown as Worker;
      },
    });
    const parts = await prepare(new File(['raw'], 'photo.png', { type: 'image/png' }), ctxFor());

    expect((worker.messages[0].options as { mimeType?: string }).mimeType).to.equal('image/webp');
    expect(parts[0].blob.type).to.equal('image/webp');
    expect(parts[0].filename).to.equal('photo.webp');
  });

  it('uses a host AVIF encoder adapter after the worker output', async () => {
    let worker!: FakeWorker;
    const encoder = sinon.stub().resolves(new Blob(['avif-bytes'], { type: 'image/avif' }));
    const prepare = createImagePrepare({
      maxWidth: 100,
      mimeType: 'image/avif',
      avif: { encoder },
      createWorker: () => {
        worker = new FakeWorker('factory');
        worker.responder = (instance, message) => replyWithPart(instance, message, undefined, 'photo.webp');
        return worker as unknown as Worker;
      },
    });
    const parts = await prepare(new File(['raw'], 'photo.png', { type: 'image/png' }), ctxFor());

    expect((worker.messages[0].options as { mimeType?: string }).mimeType).to.equal('image/webp');
    expect(encoder.calledOnce).to.equal(true);
    expect(encoder.firstCall.args[1]).to.include({ quality: 0.85 });
    expect(parts[0].blob.type).to.equal('image/avif');
    expect(parts[0].filename).to.equal('photo.avif');
  });

  it('rejects an adapter response that is not a blob', async () => {
    const prepare = createImagePrepare({
      maxWidth: 100,
      mimeType: 'image/avif',
      avif: { encoder: async () => 'not-a-blob' as unknown as Blob },
      createWorker: () => {
        const worker = new FakeWorker('factory');
        worker.responder = (instance, message) => replyWithPart(instance, message);
        return worker as unknown as Worker;
      },
    });
    let error: unknown;

    try {
      await prepare(new File(['raw'], 'photo.png', { type: 'image/png' }), ctxFor());
    } catch (caught) {
      error = caught;
    }

    expect(error).to.be.instanceOf(PcsImagePrepareError);
  });

  it('checks the upload context abort signal before doing work', async () => {
    const controller = new AbortController();
    controller.abort();
    const prepare = createImagePrepare({ maxWidth: 100 } as PcsImagePrepareOptions);
    let error: unknown;

    try {
      await prepare(new File(['raw'], 'photo.png', { type: 'image/png' }), ctxFor('item-1', controller.signal));
    } catch (caught) {
      error = caught;
    }

    expect((error as Error).name).to.equal('AbortError');
  });
});
