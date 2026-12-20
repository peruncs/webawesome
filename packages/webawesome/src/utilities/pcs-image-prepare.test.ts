import { expect, waitUntil } from '@open-wc/testing';
import sinon from 'sinon';
import { PcsImagePrepareError, createImagePrepare, type PcsImagePrepareOptions } from './pcs-image-prepare.js';

class FakeWorker {
  static instances: FakeWorker[] = [];
  url: string | URL;
  options?: WorkerOptions;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onmessageerror: ((event: MessageEvent) => void) | null = null;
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

  it('batches all variants into one worker request and keeps input order', async () => {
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
          const jobs = message.jobs as Array<{
            name: string;
            options: { maxWidth?: number; mimeType?: string; quality?: number };
          }>;
          instance.reply({
            id: message.id,
            ok: true,
            parts: jobs.map(job => {
              const type = job.options.mimeType || 'image/webp';
              return {
                name: job.name,
                width: 10,
                height: 10,
                part: {
                  name: job.name,
                  blob: new Blob([`${job.name}-bytes`], { type }),
                  filename: `photo-${job.options.maxWidth}.${type === 'image/jpeg' ? 'jpg' : 'webp'}`,
                  mimeType: type,
                },
              };
            }),
          });
        };
        return worker as unknown as Worker;
      },
    });
    const parts = await prepare(new File(['raw'], 'photo.png', { type: 'image/png' }), ctxFor());

    expect(worker.messages).to.have.lengthOf(1);
    const jobs = worker.messages[0].jobs as Array<{ name: string; options: Record<string, unknown> }>;
    expect(jobs.map(job => job.name)).to.deep.equal(['thumb', 'hero']);
    expect(jobs[0].options).to.include({ maxWidth: 120, mimeType: 'image/webp', quality: 0.7 });
    expect(jobs[0].options.crop).to.deep.equal({ x: 0.1, y: 0.2, width: 0.5, height: 0.5 });
    expect(jobs[1].options).to.include({ maxWidth: 900, mimeType: 'image/jpeg', quality: 0.9 });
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

  it('aborts a pending job and terminates the worker without a message that could fail', async () => {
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
    worker.postMessage = () => {
      throw new Error('This worker is closed');
    };
    controller.abort();

    let error: unknown;
    try {
      await promise;
    } catch (caught) {
      error = caught;
    }

    expect(error).to.be.instanceOf(DOMException);
    expect((error as Error).name).to.equal('AbortError');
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
      mainThreadLimits: { fileBytes: 1 },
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

  it('uses a host AVIF encoder adapter with a lossless PNG intermediate', async () => {
    let worker!: FakeWorker;
    const encoder = sinon.stub().resolves(new Blob(['avif-bytes'], { type: 'image/avif' }));
    const prepare = createImagePrepare({
      maxWidth: 100,
      mimeType: 'image/avif',
      avif: { encoder },
      createWorker: () => {
        worker = new FakeWorker('factory');
        worker.responder = (instance, message) => replyWithPart(instance, message, undefined, 'photo.png');
        return worker as unknown as Worker;
      },
    });
    const parts = await prepare(new File(['raw'], 'photo.png', { type: 'image/png' }), ctxFor());

    expect((worker.messages[0].options as { mimeType?: string }).mimeType).to.equal('image/png');
    expect(encoder.calledOnce).to.equal(true);
    expect((encoder.firstCall.args[0] as Blob).type).to.equal('image/png');
    expect(encoder.firstCall.args[1]).to.include({ quality: 0.85 });
    expect(parts[0].blob.type).to.equal('image/avif');
    expect(parts[0].filename).to.equal('photo.avif');
  });

  it('rejects an AVIF encoder result with the wrong type or no bytes', async () => {
    for (const encoded of [new Blob(['bytes'], { type: 'image/webp' }), new Blob([], { type: 'image/avif' })]) {
      const prepare = createImagePrepare({
        maxWidth: 100,
        mimeType: 'image/avif',
        avif: { encoder: async () => encoded },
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
    }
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

  it('crops and resizes on the main thread and closes the decoded bitmap', async () => {
    const file = await tinyImageFile();
    window.Worker = class {
      constructor() {
        throw new Error('workers are unavailable in this test');
      }
    } as unknown as typeof Worker;
    const original = window.createImageBitmap.bind(window);
    let closed = 0;
    sinon.stub(window, 'createImageBitmap').callsFake(async (...args: Parameters<typeof createImageBitmap>) => {
      const bitmap = await original(...args);
      const close = bitmap.close.bind(bitmap);
      bitmap.close = () => {
        closed += 1;
        close();
      };
      return bitmap;
    });
    const prepare = createImagePrepare({
      crop: { x: 0.5, y: 0.5, width: 0.5, height: 0.5 },
      width: 6,
      mimeType: 'image/png',
    });
    const parts = await prepare(file, ctxFor());

    expect(parts[0].filename).to.equal('tiny.png');
    expect(parts[0].blob.type).to.equal('image/png');
    const output = await original(parts[0].blob);
    try {
      expect(output.width).to.equal(6);
      expect(output.height).to.equal(3);
    } finally {
      output.close();
    }
    expect(closed).to.equal(1);
  });

  it('decodes once on the main thread for multiple variants', async () => {
    const file = await tinyImageFile();
    window.Worker = class {
      constructor() {
        throw new Error('workers are unavailable in this test');
      }
    } as unknown as typeof Worker;
    const original = window.createImageBitmap.bind(window);
    let decoded = 0;
    sinon.stub(window, 'createImageBitmap').callsFake(async (...args: Parameters<typeof createImageBitmap>) => {
      decoded += 1;
      return original(...args);
    });
    const prepare = createImagePrepare({
      mimeType: 'image/png',
      variants: [
        { name: 'small', width: 6, mimeType: 'image/png' },
        { name: 'tiny', width: 3, mimeType: 'image/png' },
      ],
    });
    const parts = await prepare(file, ctxFor());

    expect(decoded).to.equal(1);
    expect(parts.map(part => part.name)).to.deep.equal(['small', 'tiny']);
    expect(parts[0].blob.type).to.equal('image/png');
  });

  it('runs the real module worker and returns resized variant dimensions', async function () {
    this.timeout(8000);
    const file = await tinyImageFile();
    const prepare = createImagePrepare({
      workerUrl: new URL('./pcs-image-worker.ts', import.meta.url).href,
      mimeType: 'image/png',
      variants: [
        { name: 'small', width: 6, mimeType: 'image/png' },
        { name: 'large', maxWidth: 12, mimeType: 'image/png' },
      ],
    });
    const parts = await prepare(file, ctxFor());

    expect(parts.map(part => part.name)).to.deep.equal(['small', 'large']);
    expect(parts[0].filename).to.equal('tiny.png');
    expect(parts[0].blob.type).to.equal('image/png');
    const small = await createImageBitmap(parts[0].blob);
    const large = await createImageBitmap(parts[1].blob);
    try {
      expect(small.width).to.equal(6);
      expect(small.height).to.equal(3);
      expect(large.width).to.equal(12);
      expect(large.height).to.equal(6);
    } finally {
      small.close();
      large.close();
    }
  });

  it('terminates a worker that never answers and falls back to the main thread', async () => {
    const file = await tinyImageFile();
    let worker!: FakeWorker;
    const prepare = createImagePrepare({
      maxWidth: 12,
      workerTimeout: 20,
      createWorker: () => {
        worker = new FakeWorker('factory');
        worker.responder = (instance, message) => instance.reply({ id: `not-${String(message.id)}`, ok: true });
        return worker as unknown as Worker;
      },
    });
    const parts = await prepare(file, ctxFor());

    expect(worker.terminated).to.equal(true);
    expect(parts[0].blob.size).to.be.greaterThan(0);
  });

  it('falls back when a worker reply cannot be deserialized or the factory returns no worker', async () => {
    const file = await tinyImageFile();
    const unreadable = () => {
      const worker = new FakeWorker('factory');
      worker.responder = instance => instance.onmessageerror?.(new MessageEvent('messageerror'));
      return worker as unknown as Worker;
    };

    for (const createWorker of [unreadable, () => undefined as unknown as Worker]) {
      const parts = await createImagePrepare({ maxWidth: 12, createWorker })(file, ctxFor());
      expect(parts[0].blob.size).to.be.greaterThan(0);
    }
  });

  it('refuses incomplete worker replies at once and falls back to the main thread', async () => {
    const file = await tinyImageFile();
    const image = new Blob(['x'], { type: 'image/webp' });
    const entry = (name: string, part: object = {}) => ({
      name,
      part: { name, blob: image, filename: 'x.webp', ...part },
    });
    const replies = [
      undefined,
      'parts',
      { length: 2 },
      [entry('small')],
      [entry('small'), null],
      [entry('large'), entry('small')],
      [entry('small'), entry('large', { name: '' })],
      [entry('small'), entry('large', { filename: undefined })],
      [entry('small'), entry('large', { blob: 'x' })],
    ];

    for (const [index, parts] of replies.entries()) {
      const prepare = createImagePrepare({
        variants: [
          { name: 'small', width: 6 },
          { name: 'large', width: 12 },
        ],
        workerTimeout: 0,
        createWorker: () => {
          const worker = new FakeWorker('factory');
          worker.responder = (instance, { id }) => instance.reply({ id, ok: true, parts });
          return worker as unknown as Worker;
        },
      });
      const prepared = await prepare(file, ctxFor());
      expect(
        prepared.map(part => part.name),
        `reply ${index}`,
      ).to.deep.equal(['small', 'large']);
      expect(prepared[0].filename, `reply ${index}`).to.match(/^tiny\./);
    }
  });

  it('rejects a small file with a very large decoded size before decoding it', async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 4000;
    canvas.height = 4000;
    canvas.getContext('2d')!.fillRect(0, 0, 4000, 4000);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
    const file = new File([blob!], 'bomb.png', { type: 'image/png' });
    expect(file.size).to.be.lessThan(1024 * 1024);
    const decode = sinon.spy(window, 'createImageBitmap');
    let error: unknown;

    try {
      await createImagePrepare({ maxWidth: 12, mainThreadLimits: { sourcePixels: 1_000_000 } })(file, ctxFor());
    } catch (caught) {
      error = caught;
    }

    expect(error).to.be.instanceOf(PcsImagePrepareError);
    expect((error as Error).message).to.include('source image is 4000x4000');
    expect(decode.called).to.equal(false);
  });

  it('leaves the message handler of a consumer worker in place when it is imported there', async () => {
    const source = new URL('./pcs-image-prepare.ts', import.meta.url).href;
    const code = `
      const own = event => postMessage('own:' + event.data);
      self.onmessage = own;
      import(${JSON.stringify(source)}).then(
        module => postMessage(typeof module.createImagePrepare + ':' + (self.onmessage === own)),
        error => postMessage('failed: ' + error.message),
      );
    `;
    const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
    const worker = new Worker(url, { type: 'module' });
    const next = () =>
      new Promise(resolve => {
        worker.onmessage = event => resolve(event.data);
      });

    try {
      expect(await next()).to.equal('function:true');
      const reply = next();
      worker.postMessage('ping');
      expect(await reply).to.equal('own:ping');
    } finally {
      worker.terminate();
      URL.revokeObjectURL(url);
    }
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
