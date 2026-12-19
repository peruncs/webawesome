// Tests assert localized labels and sample names.
// cspell:disable

import { expect, oneEvent, waitUntil } from '@open-wc/testing';
import { html } from 'lit';
import sinon from 'sinon';
import { clientFixture, fixtures } from '../../internal/test/fixture.js';
import type { PcsUploadResult } from '../../utilities/pcs-upload.js';
import type WaPcsFileInput from '../pcs-file-input/pcs-file-input.js';
import type WaPcsFileUpload from './pcs-file-upload.js';

const makeFile = (name: string, type = 'text/plain', content = 'hello') => new File([content], name, { type });

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return { promise, resolve, reject };
}

class FakeXHR {
  static instances: FakeXHR[] = [];
  upload: { onprogress: ((event: { loaded: number; total: number; lengthComputable: boolean }) => void) | null } = {
    onprogress: null,
  };
  method = '';
  url = '';
  async = false;
  headers: Record<string, string> = {};
  body: unknown;
  responseHeaders: Record<string, string> = {};
  status = 0;
  responseText = '';
  aborted = false;
  sent = false;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;
  ontimeout: (() => void) | null = null;

  constructor() {
    FakeXHR.instances.push(this);
  }

  open(method: string, url: string, async = true) {
    this.method = method;
    this.url = url;
    this.async = async;
  }

  setRequestHeader(name: string, value: string) {
    this.headers[name] = value;
  }

  getResponseHeader(name: string) {
    return this.responseHeaders[name.toLowerCase()] ?? null;
  }

  send(body: unknown) {
    this.body = body;
    this.sent = true;
  }

  abort() {
    this.aborted = true;
    this.onabort?.();
  }

  progress(loaded: number, total: number) {
    this.upload.onprogress?.({ loaded, total, lengthComputable: true });
  }

  respond(status: number, body?: unknown, contentType = 'application/json') {
    this.status = status;
    this.responseHeaders['content-type'] = contentType;
    this.responseText = typeof body === 'string' ? body : body === undefined ? '' : JSON.stringify(body);
    this.onload?.();
  }

  fail() {
    this.onerror?.();
  }
}

describe('<wa-pcs-file-upload>', () => {
  for (const fixtureFn of fixtures) {
    describe(`with "${fixtureFn.type}" rendering`, () => {
      it('passes accessibility tests', async () => {
        const el = await fixtureFn<WaPcsFileUpload>(
          html`<wa-pcs-file-upload label="Files" hint="Upload up to five" action="/upload"></wa-pcs-file-upload>`,
        );
        el.transport = async () => ({ status: 200 });
        await expect(el).to.be.accessible();
      });

      it('renders the inner picker with forwarded attributes and an empty state', async () => {
        const el = await fixtureFn<WaPcsFileUpload>(
          html`<wa-pcs-file-upload
            label="Files"
            hint="Help"
            accept="image/*"
            max-files="4"
            max-file-size="2048"
            multiple
            action="/upload"
          ></wa-pcs-file-upload>`,
        );
        const picker = el.shadowRoot!.querySelector<WaPcsFileInput>('wa-pcs-file-input')!;

        expect(picker).to.exist;
        expect(picker.label).to.equal('Files');
        expect(picker.hint).to.equal('Help');
        expect(picker.accept).to.equal('image/*');
        expect(picker.multiple).to.equal(true);
        expect(picker.maxFiles).to.equal(4);
        expect(picker.maxFileSize).to.equal(2048);
        expect(picker.hasAttribute('name')).to.equal(false);
        expect(picker.hasAttribute('required')).to.equal(false);
        expect(picker.hasAttribute('with-clear')).to.equal(false);
        expect(el.shadowRoot!.querySelector('[part~="queue"]')).to.exist;
        expect(el.shadowRoot!.querySelector('[part~="picker"]')).to.exist;
        expect(el.items).to.have.lengthOf(0);
      });

      it('does not start uploads on render or add', async () => {
        const el = await fixtureFn<WaPcsFileUpload>(html`<wa-pcs-file-upload action="/upload"></wa-pcs-file-upload>`);
        const transport = sinon.spy(async () => ({ status: 200 }));
        el.transport = transport;

        el.add([makeFile('a.txt')]);
        await el.updateComplete;
        await new Promise(resolve => setTimeout(resolve, 20));

        expect(transport.called).to.equal(false);
        expect(el.items[0].status).to.equal('queued');
      });
    });
  }

  describe('queue and transfer rules', () => {
    let originalXhr: typeof XMLHttpRequest;

    beforeEach(() => {
      FakeXHR.instances = [];
      originalXhr = window.XMLHttpRequest;
      window.XMLHttpRequest = FakeXHR as unknown as typeof XMLHttpRequest;
    });

    afterEach(() => {
      window.XMLHttpRequest = originalXhr;
      sinon.restore();
    });

    it('returns stable IDs in input order, validates limits and emits one reject event', async () => {
      const el = await clientFixture<WaPcsFileUpload>(
        html`<wa-pcs-file-upload
          multiple
          accept="image/*"
          max-files="2"
          max-file-size="10"
          action="/upload"
        ></wa-pcs-file-upload>`,
      );
      const rejectPromise = oneEvent(el, 'wa-pcs-file-reject');
      const ids = el.add([
        makeFile('big.png', 'image/png', '123456789012'),
        makeFile('ok.png', 'image/png', '123'),
        makeFile('no.txt', 'text/plain', '1'),
      ]);
      const rejected = await rejectPromise;

      expect(ids).to.have.lengthOf(1);
      expect(rejected.detail.rejected.map((entry: { reason: string }) => entry.reason)).to.deep.equal(['size', 'type']);
      expect(el.items.map(item => item.id)).to.deep.equal(ids);
      expect(el.items[0].file.name).to.equal('ok.png');
      expect(el.items[0].status).to.equal('queued');

      const secondIds = el.add([makeFile('second.png', 'image/png', '1')]);
      expect(secondIds).to.have.lengthOf(1);
      expect(el.items).to.have.lengthOf(2);

      const overflowPromise = oneEvent(el, 'wa-pcs-file-reject');
      const none = el.add([makeFile('third.png', 'image/png', '1')]);
      const overflow = await overflowPromise;
      expect(none).to.deep.equal([]);
      expect(overflow.detail.rejected[0].reason).to.equal('count');
      expect(el.items).to.have.lengthOf(2);
    });

    it('emits start, progress and complete in order with the unchanged file by default', async () => {
      const el = await clientFixture<WaPcsFileUpload>(html`<wa-pcs-file-upload action="/upload"></wa-pcs-file-upload>`);
      const events: string[] = [];
      const file = makeFile('photo.png', 'image/png', 'image-bytes');
      let seenParts: unknown;
      let seenContext: unknown;
      el.transport = async (receivedFile, parts, ctx) => {
        seenParts = parts;
        seenContext = { id: ctx.id, attempt: ctx.attempt, hasSignal: ctx.signal instanceof AbortSignal };
        ctx.progress(2, 10);
        ctx.progress(10, 10);
        expect(receivedFile).to.equal(file);
        return { status: 201, body: { ok: true } };
      };
      el.addEventListener('wa-pcs-upload-start', (event: Event) =>
        events.push(`start:${(event as CustomEvent).detail.attempt}`),
      );
      el.addEventListener('wa-pcs-upload-progress', (event: Event) => {
        const detail = (event as CustomEvent).detail;
        events.push(`progress:${detail.attempt}:${detail.loaded}/${detail.total}`);
      });
      el.addEventListener('wa-pcs-upload-complete', (event: Event) =>
        events.push(`complete:${(event as CustomEvent).detail.attempt}`),
      );

      const completePromise = oneEvent(el, 'wa-pcs-upload-complete');
      const [id] = el.add([file]);
      expect(el.items[0].status).to.equal('queued');
      el.start();

      const completed = await completePromise;

      expect(events).to.deep.equal(['start:1', 'progress:1:2/10', 'progress:1:10/10', 'complete:1']);
      expect(seenParts).to.deep.equal([{ name: 'original', blob: file, filename: 'photo.png' }]);
      expect(seenContext).to.deep.equal({ id, attempt: 1, hasSignal: true });
      expect(completed.detail).to.include({ id, attempt: 1 });
      expect(completed.detail.file).to.equal(file);
      expect(completed.detail.result).to.deep.equal({ status: 201, body: { ok: true } });
      expect(el.items[0]).to.include({ status: 'completed', loaded: 10, total: 10 });
      expect(el.items[0].result).to.deep.equal({ status: 201, body: { ok: true } });
    });

    it('starts only the requested item when start(id) is used', async () => {
      const el = await clientFixture<WaPcsFileUpload>(
        html`<wa-pcs-file-upload action="/upload" multiple></wa-pcs-file-upload>`,
      );
      const transport = sinon.spy(async () => ({ status: 200 }));
      el.transport = transport;
      const [first, second] = el.add([makeFile('a.txt'), makeFile('b.txt')]);

      el.start(first);
      await waitUntil(() => el.items[0].status === 'completed');

      expect(transport.calledOnce).to.equal(true);
      expect(el.items[1].status).to.equal('queued');
      expect(el.items[1].id).to.equal(second);
    });

    it('respects concurrency and preserves order while starting queued items', async () => {
      const el = await clientFixture<WaPcsFileUpload>(
        html`<wa-pcs-file-upload action="/upload" concurrency="2" multiple></wa-pcs-file-upload>`,
      );
      const pending = new Map<string, ReturnType<typeof deferred<PcsUploadResult>>>();
      const started: string[] = [];
      el.transport = (file, _parts, ctx) => {
        started.push(`${file.name}:${ctx.attempt}`);
        const entry = deferred<PcsUploadResult>();
        pending.set(file.name, entry);
        return entry.promise;
      };
      el.add([makeFile('a.txt'), makeFile('b.txt'), makeFile('c.txt')]);

      el.start();
      await waitUntil(() => started.length === 2);
      expect(started).to.deep.equal(['a.txt:1', 'b.txt:1']);

      pending.get('b.txt')!.resolve({ status: 200 });
      await waitUntil(() => started.length === 3);
      expect(started).to.deep.equal(['a.txt:1', 'b.txt:1', 'c.txt:1']);

      pending.get('a.txt')!.resolve({ status: 200 });
      pending.get('c.txt')!.resolve({ status: 200 });
      await waitUntil(() => el.items.every(item => item.status === 'completed'));
      expect(el.items.map(item => item.file.name)).to.deep.equal(['a.txt', 'b.txt', 'c.txt']);
    });

    it('falls back to concurrency 2 for invalid values', async () => {
      const el = await clientFixture<WaPcsFileUpload>(
        html`<wa-pcs-file-upload action="/upload" multiple></wa-pcs-file-upload>`,
      );
      const started: string[] = [];
      el.transport = file => {
        started.push(file.name);
        return new Promise(() => {});
      };
      el.concurrency = 0;
      el.add([makeFile('a.txt'), makeFile('b.txt'), makeFile('c.txt')]);
      el.start();
      await waitUntil(() => started.length === 2);
      await new Promise(resolve => setTimeout(resolve, 10));
      expect(started).to.deep.equal(['a.txt', 'b.txt']);
    });

    it('fails an item when preparation returns no parts', async () => {
      const el = await clientFixture<WaPcsFileUpload>(html`<wa-pcs-file-upload action="/upload"></wa-pcs-file-upload>`);
      el.prepare = async () => [];
      const errorPromise = oneEvent(el, 'wa-pcs-upload-error');

      el.add([makeFile('a.txt')]);
      el.start();
      const failed = await errorPromise;
      await el.updateComplete;

      expect(failed.detail.error.message).to.include('no parts');
      expect(el.items[0].status).to.equal('failed');
      expect(el.shadowRoot!.querySelector('[part~="error"]')!.textContent).to.include('no parts');
      expect(el.shadowRoot!.querySelector('[part~="item"]')!.getAttribute('aria-describedby')).to.equal(
        el.shadowRoot!.querySelector('[part~="error"]')!.id,
      );
      expect(el.shadowRoot!.querySelector('[part~="error"]')!.id).to.include(failed.detail.id);
    });

    it('retries failed and canceled items with a new attempt and clears the failure note', async () => {
      const el = await clientFixture<WaPcsFileUpload>(html`<wa-pcs-file-upload action="/upload"></wa-pcs-file-upload>`);
      const attempts: number[] = [];
      const signals: AbortSignal[] = [];
      el.transport = async (_file, _parts, ctx) => {
        attempts.push(ctx.attempt);
        signals.push(ctx.signal);
        if (ctx.attempt === 1) {
          throw new Error('boom');
        }
        return { status: 200 };
      };
      const errorPromise = oneEvent(el, 'wa-pcs-upload-error');
      const [id] = el.add([makeFile('a.txt')]);
      el.start();
      await errorPromise;
      await el.updateComplete;
      expect(el.items[0].error?.message).to.equal('boom');

      const retryPromise = oneEvent(el, 'wa-pcs-upload-retry');
      const completePromise = oneEvent(el, 'wa-pcs-upload-complete');
      el.retry();
      const retried = await retryPromise;
      const completed = await completePromise;

      expect(retried.detail).to.include({ id, attempt: 2 });
      expect(completed.detail).to.include({ id, attempt: 2 });
      expect(attempts).to.deep.equal([1, 2]);
      expect(signals[1]).not.to.equal(signals[0]);
      expect(el.items[0]).to.include({ status: 'completed', attempt: 2 });
      expect(el.items[0].error).to.equal(undefined);
      await el.updateComplete;
      expect(el.shadowRoot!.querySelector('[part~="error"]')).to.equal(null);
      expect(el.shadowRoot!.querySelector('[part~="item"]')!.hasAttribute('aria-describedby')).to.equal(false);
    });

    it('retry only targets failed or canceled items', async () => {
      const el = await clientFixture<WaPcsFileUpload>(
        html`<wa-pcs-file-upload action="/upload" multiple></wa-pcs-file-upload>`,
      );
      const transport = sinon.spy(async () => ({ status: 200 }));
      el.transport = transport;
      el.add([makeFile('a.txt')]);
      const retrySpy = sinon.spy();
      el.addEventListener('wa-pcs-upload-retry', retrySpy);

      el.retry();
      el.start();
      await waitUntil(() => el.items[0].status === 'completed');
      el.retry();

      expect(retrySpy.called).to.equal(false);
      expect(transport.calledOnce).to.equal(true);
    });

    it('cancels an active item, aborts its signal and emits wa-pcs-upload-cancel', async () => {
      const el = await clientFixture<WaPcsFileUpload>(html`<wa-pcs-file-upload action="/upload"></wa-pcs-file-upload>`);
      const transfer = deferred<PcsUploadResult>();
      let signal: AbortSignal | undefined;
      const errors: Event[] = [];
      el.transport = (_file, _parts, ctx) => {
        signal = ctx.signal;
        return transfer.promise;
      };
      el.addEventListener('wa-pcs-upload-error', event => errors.push(event));
      const cancelPromise = oneEvent(el, 'wa-pcs-upload-cancel');
      const [id] = el.add([makeFile('a.txt')]);
      el.start();
      await waitUntil(() => signal !== undefined);

      el.cancel();
      const canceled = await cancelPromise;

      expect(canceled.detail).to.include({ id, attempt: 1 });
      expect(signal!.aborted).to.equal(true);
      expect(el.items[0].status).to.equal('canceled');
      expect(el.items[0].loaded).to.equal(0);

      transfer.reject(new DOMException('aborted', 'AbortError'));
      await new Promise(resolve => setTimeout(resolve, 10));
      expect(errors).to.have.lengthOf(0);
      expect(el.items[0].status).to.equal('canceled');
    });

    it('can cancel all eligible items and then retry them', async () => {
      const el = await clientFixture<WaPcsFileUpload>(
        html`<wa-pcs-file-upload action="/upload" concurrency="1" multiple></wa-pcs-file-upload>`,
      );
      const signals: AbortSignal[] = [];
      let calls = 0;
      el.transport = (_file, _parts, ctx) => {
        calls++;
        signals.push(ctx.signal);
        if (calls === 1) {
          return new Promise((_resolve, reject) => {
            ctx.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
          });
        }
        return Promise.resolve({ status: 200 });
      };
      el.add([makeFile('a.txt'), makeFile('b.txt')]);
      el.start();
      await waitUntil(() => signals.length === 1);

      el.cancel();
      await waitUntil(() => el.items.every(item => item.status === 'canceled'));
      expect(signals[0].aborted).to.equal(true);

      el.retry();
      await waitUntil(() => el.items.every(item => item.status === 'completed'));
      expect(calls).to.equal(3);
    });

    it('removes an item, aborts its work and ignores late results', async () => {
      const el = await clientFixture<WaPcsFileUpload>(html`<wa-pcs-file-upload action="/upload"></wa-pcs-file-upload>`);
      const transfer = deferred<PcsUploadResult>();
      let signal: AbortSignal | undefined;
      let completes = 0;
      let errors = 0;
      el.transport = (_file, _parts, ctx) => {
        ctx.signal.addEventListener('abort', () => {});
        signal = ctx.signal;
        return transfer.promise;
      };
      el.addEventListener('wa-pcs-upload-complete', () => completes++);
      el.addEventListener('wa-pcs-upload-error', () => errors++);
      const [id] = el.add([makeFile('a.txt')]);
      el.start();
      await waitUntil(() => signal !== undefined);

      el.remove(id);
      expect(signal!.aborted).to.equal(true);
      expect(el.items).to.have.lengthOf(0);

      transfer.resolve({ status: 200 });
      await new Promise(resolve => setTimeout(resolve, 10));
      expect(completes).to.equal(0);
      expect(errors).to.equal(0);
      expect(el.items).to.have.lengthOf(0);
    });

    it('aborts active work on disconnect, ignores stale callbacks and can start again after reconnect', async () => {
      const el = await clientFixture<WaPcsFileUpload>(html`<wa-pcs-file-upload action="/upload"></wa-pcs-file-upload>`);
      const transfers: Array<ReturnType<typeof deferred<PcsUploadResult>>> = [];
      const signals: AbortSignal[] = [];
      const events: string[] = [];
      el.transport = (_file, _parts, ctx) => {
        signals.push(ctx.signal);
        const next = deferred<PcsUploadResult>();
        transfers.push(next);
        return next.promise;
      };
      el.addEventListener('wa-pcs-upload-error', () => events.push('error'));
      el.addEventListener('wa-pcs-upload-cancel', () => events.push('cancel'));
      const parent = el.parentElement!;
      const [id] = el.add([makeFile('a.txt')]);
      el.start();
      await waitUntil(() => signals.length === 1);
      expect(el.items[0].status).to.equal('transferring');

      parent.removeChild(el);
      expect(signals[0].aborted).to.equal(true);
      expect(el.items[0].status).to.equal('queued');
      expect(el.items[0].loaded).to.equal(0);

      transfers[0].resolve({ status: 200 });
      await new Promise(resolve => setTimeout(resolve, 10));
      expect(events).to.have.lengthOf(0);
      expect(el.items[0].status).to.equal('queued');

      parent.append(el);
      await el.updateComplete;
      el.start();
      await waitUntil(() => signals.length === 2);
      transfers[1].resolve({ status: 204 });
      await waitUntil(() => el.items[0].status === 'completed');
      expect(el.items[0].id).to.equal(id);
      expect(events).to.have.lengthOf(0);
    });

    it('emits indeterminate aggregate progress while preparing and determinate progress once totals are known', async () => {
      const el = await clientFixture<WaPcsFileUpload>(html`<wa-pcs-file-upload action="/upload"></wa-pcs-file-upload>`);
      const prepared = deferred<readonly { name: string; blob: Blob; filename: string }[]>();
      const transfer = deferred<PcsUploadResult>();
      let ctxProgress: ((loaded: number, total?: number) => void) | undefined;
      el.prepare = () => prepared.promise;
      el.transport = (_file, _parts, ctx) => {
        ctxProgress = ctx.progress;
        return transfer.promise;
      };
      el.add([makeFile('a.txt', 'text/plain', '123456')]);
      el.start();
      await el.updateComplete;

      const aggregate = () => el.shadowRoot!.querySelector<HTMLElement>('.aggregate-track')!;
      expect(aggregate().hasAttribute('aria-valuenow')).to.equal(false);
      expect(el.items[0].status).to.equal('preparing');

      prepared.resolve([{ name: 'original', blob: new Blob(['123456']), filename: 'a.txt' }]);
      await waitUntil(() => ctxProgress !== undefined);
      await el.updateComplete;
      expect(aggregate().getAttribute('aria-valuenow')).to.equal('0');
      expect(el.items[0].total).to.equal(6);
      expect(el.shadowRoot!.querySelector('[part~="progress"]')!.getAttribute('aria-valuenow')).to.equal('0');

      ctxProgress!(3);
      await el.updateComplete;
      expect(aggregate().getAttribute('aria-valuenow')).to.equal('50');
      expect(el.shadowRoot!.querySelector('[part~="progress"]')!.getAttribute('aria-valuenow')).to.equal('50');

      transfer.resolve({ status: 200 });
      await waitUntil(() => el.items[0].status === 'completed');
      await el.updateComplete;
      expect(aggregate().getAttribute('aria-valuenow')).to.equal('100');
      expect(el.shadowRoot!.querySelector('[part~="progress"]')!.getAttribute('aria-valuenow')).to.equal('100');
    });

    it('requires a custom transport for multiple prepared parts', async () => {
      const el = await clientFixture<WaPcsFileUpload>(html`<wa-pcs-file-upload action="/upload"></wa-pcs-file-upload>`);
      el.prepare = async () => [
        { name: 'a', blob: new Blob(['a']), filename: 'a.webp' },
        { name: 'b', blob: new Blob(['b']), filename: 'b.webp' },
      ];
      const errorPromise = oneEvent(el, 'wa-pcs-upload-error');
      el.add([makeFile('a.txt')]);
      el.start();
      const failed = await errorPromise;

      expect(failed.detail.error.message).to.match(/custom transport/);
      expect(el.items[0].status).to.equal('failed');
    });

    it('supports a custom multi-part transport and forwards progress', async () => {
      const el = await clientFixture<WaPcsFileUpload>(html`<wa-pcs-file-upload action="/upload"></wa-pcs-file-upload>`);
      const parts = [
        { name: 'thumb', blob: new Blob(['aaa']), filename: 'a-thumb.webp' },
        { name: 'hero', blob: new Blob(['bbbbb']), filename: 'a-hero.webp' },
      ];
      el.prepare = async () => parts;
      const progress: Event[] = [];
      el.addEventListener('wa-pcs-upload-progress', event => progress.push(event));
      el.transport = async (_file, received, ctx) => {
        expect(received).to.deep.equal(parts);
        ctx.progress(3, 8);
        ctx.progress(8, 8);
        return { status: 200, body: 'ok' };
      };
      const completePromise = oneEvent(el, 'wa-pcs-upload-complete');
      el.add([makeFile('a.txt')]);
      el.start();
      const completed = await completePromise;

      expect(progress.map(event => (event as CustomEvent).detail.loaded)).to.deep.equal([3, 8]);
      expect(completed.detail.result).to.deep.equal({ status: 200, body: 'ok' });
      expect(el.items[0].total).to.equal(8);
    });

    it('posts multipart form data with field-name, fields and headers through XHR', async () => {
      const el = await clientFixture<WaPcsFileUpload>(
        html`<wa-pcs-file-upload method="POST" action="/upload" field-name="upload"></wa-pcs-file-upload>`,
      );
      el.fields = { folder: 'products', tag: 'summer' };
      el.headers = { 'X-Test': 'yes' };
      const completePromise = oneEvent(el, 'wa-pcs-upload-complete');
      const file = makeFile('photo.png', 'image/png', 'PNGDATA');

      el.add([file]);
      el.start();
      await waitUntil(() => FakeXHR.instances.length === 1);
      const xhr = FakeXHR.instances[0];

      expect(xhr.method).to.equal('POST');
      expect(xhr.url).to.equal('/upload');
      expect(xhr.headers['X-Test']).to.equal('yes');
      expect(xhr.body).to.be.instanceOf(FormData);
      const form = xhr.body as FormData;
      expect(form.get('folder')).to.equal('products');
      expect(form.get('tag')).to.equal('summer');
      const sent = form.get('upload') as File;
      expect(sent).to.be.instanceOf(File);
      expect(sent.name).to.equal('photo.png');
      expect(sent.size).to.equal(file.size);
      expect(sent.type).to.equal('image/png');

      xhr.progress(3, 7);
      await waitUntil(() => el.items[0].loaded === 3);
      expect(el.items[0].total).to.equal(7);

      xhr.respond(201, { id: 5 });
      const completed = await completePromise;

      expect(completed.detail.result).to.deep.equal({ status: 201, body: { id: 5 } });
      expect(el.items[0]).to.include({ status: 'completed', loaded: 7, total: 7 });
    });

    it('puts raw bytes through XHR with a default content type and respects explicit headers', async () => {
      const el = await clientFixture<WaPcsFileUpload>(
        html`<wa-pcs-file-upload method="PUT" action="/put"></wa-pcs-file-upload>`,
      );
      const completePromise = oneEvent(el, 'wa-pcs-upload-complete');
      const file = makeFile('photo.png', 'image/png', 'RAWBYTES');

      el.add([file]);
      el.start();
      await waitUntil(() => FakeXHR.instances.length === 1);
      const xhr = FakeXHR.instances[0];

      expect(xhr.method).to.equal('PUT');
      expect(xhr.url).to.equal('/put');
      expect(xhr.headers['Content-Type']).to.equal('image/png');
      expect(xhr.body).to.be.instanceOf(Blob);
      expect((xhr.body as Blob).type).to.equal('image/png');
      expect((xhr.body as Blob).size).to.equal(file.size);
      xhr.respond(200, { ok: true });
      await completePromise;

      // Explicit content-type (case-insensitive) is preserved.
      const el2 = await clientFixture<WaPcsFileUpload>(
        html`<wa-pcs-file-upload method="PUT" action="/put"></wa-pcs-file-upload>`,
      );
      el2.headers = { 'content-type': 'application/custom' };
      const done2 = oneEvent(el2, 'wa-pcs-upload-complete');
      el2.add([makeFile('blob.bin', '', '1234')]);
      el2.start();
      await waitUntil(() => FakeXHR.instances.length === 2);
      const xhr2 = FakeXHR.instances[1];
      expect(xhr2.headers['content-type']).to.equal('application/custom');
      expect(xhr2.headers['Content-Type']).to.equal(undefined);
      xhr2.respond(200);
      await done2;
    });

    it('maps non-2xx responses, network errors and missing actions to failed items', async () => {
      const el = await clientFixture<WaPcsFileUpload>(html`<wa-pcs-file-upload action="/upload"></wa-pcs-file-upload>`);
      const errors: Event[] = [];
      el.addEventListener('wa-pcs-upload-error', event => errors.push(event));

      let failurePromise = oneEvent(el, 'wa-pcs-upload-error');
      el.add([makeFile('a.txt')]);
      el.start();
      await waitUntil(() => FakeXHR.instances.length === 1);
      FakeXHR.instances[0].respond(500, { error: 'server exploded' });
      let failed = await failurePromise;
      expect(failed.detail.error.message).to.equal('server exploded');
      expect((failed.detail.error as Error & { status?: number }).status).to.equal(500);

      failurePromise = oneEvent(el, 'wa-pcs-upload-error');
      el.add([makeFile('b.txt')]);
      el.start();
      await waitUntil(() => FakeXHR.instances.length === 2);
      FakeXHR.instances[1].fail();
      failed = await failurePromise;
      expect(failed.detail.error.message).to.equal('Network error');

      const noAction = await clientFixture<WaPcsFileUpload>(html`<wa-pcs-file-upload></wa-pcs-file-upload>`);
      const missingPromise = oneEvent(noAction, 'wa-pcs-upload-error');
      noAction.add([makeFile('c.txt')]);
      noAction.start();
      const missing = await missingPromise;
      expect(missing.detail.error.message).to.include('Missing upload action');
    });

    it('aborts the XHR when the item is canceled', async () => {
      const el = await clientFixture<WaPcsFileUpload>(html`<wa-pcs-file-upload action="/upload"></wa-pcs-file-upload>`);
      const cancelPromise = oneEvent(el, 'wa-pcs-upload-cancel');
      el.add([makeFile('a.txt')]);
      el.start();
      await waitUntil(() => FakeXHR.instances.length === 1);
      const xhr = FakeXHR.instances[0];

      el.cancel();
      await cancelPromise;
      await new Promise(resolve => setTimeout(resolve, 0));

      expect(xhr.aborted).to.equal(true);
      expect(el.items[0].status).to.equal('canceled');
    });

    it('forwards picker changes into the queue, clears the picker silently and does not leak input/change', async () => {
      const el = await clientFixture<WaPcsFileUpload>(
        html`<wa-pcs-file-upload multiple action="/upload"></wa-pcs-file-upload>`,
      );
      const transport = sinon.spy(async () => ({ status: 200 }));
      el.transport = transport;
      let leaked = 0;
      el.addEventListener('input', () => leaked++);
      el.addEventListener('change', () => leaked++);
      const picker = el.shadowRoot!.querySelector<WaPcsFileInput>('wa-pcs-file-input')!;
      const dropzone = picker.shadowRoot!.querySelector<HTMLElement>('[part~="dropzone"]')!;
      const transfer = new DataTransfer();
      transfer.items.add(makeFile('a.txt'));
      transfer.items.add(makeFile('b.txt'));

      dropzone.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }));
      await waitUntil(() => el.items.length === 2);

      expect(el.items.map(item => item.file.name)).to.deep.equal(['a.txt', 'b.txt']);
      expect(picker.files).to.have.lengthOf(0);
      expect(transport.called).to.equal(false);
      expect(leaked).to.equal(0);
    });

    it('forwards wa-pcs-file-reject from the picker exactly once', async () => {
      const el = await clientFixture<WaPcsFileUpload>(
        html`<wa-pcs-file-upload accept="image/*" action="/upload"></wa-pcs-file-upload>`,
      );
      const picker = el.shadowRoot!.querySelector<WaPcsFileInput>('wa-pcs-file-input')!;
      const dropzone = picker.shadowRoot!.querySelector<HTMLElement>('[part~="dropzone"]')!;
      let rejections = 0;
      let lastRejected: Array<{ file: File; reason: string }> = [];
      el.addEventListener('wa-pcs-file-reject', (event: Event) => {
        rejections++;
        lastRejected = (event as CustomEvent).detail.rejected;
      });
      const transfer = new DataTransfer();
      transfer.items.add(makeFile('note.txt', 'text/plain'));

      dropzone.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }));
      await waitUntil(() => rejections > 0);
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(rejections).to.equal(1);
      expect(lastRejected).to.have.lengthOf(1);
      expect(lastRejected[0].reason).to.equal('type');
      expect(el.items).to.have.lengthOf(0);
    });

    it('starts accepted files automatically with auto', async () => {
      const el = await clientFixture<WaPcsFileUpload>(
        html`<wa-pcs-file-upload action="/upload" auto></wa-pcs-file-upload>`,
      );
      el.transport = async () => ({ status: 200 });
      const completePromise = oneEvent(el, 'wa-pcs-upload-complete');

      const [id] = el.add([makeFile('a.txt')]);
      const completed = await completePromise;

      expect(completed.detail.id).to.equal(id);
      await waitUntil(() => el.items[0].status === 'completed');
    });

    it('supports two concurrent upload queues independently', async () => {
      const first = await clientFixture<WaPcsFileUpload>(
        html`<wa-pcs-file-upload action="/upload"></wa-pcs-file-upload>`,
      );
      const second = await clientFixture<WaPcsFileUpload>(
        html`<wa-pcs-file-upload action="/upload"></wa-pcs-file-upload>`,
      );
      const started: string[] = [];
      const makeTransport = (label: string) => async (file: File) => {
        started.push(`${label}:${file.name}`);
        await new Promise(resolve => setTimeout(resolve, 5));
        return { status: 200 };
      };
      first.transport = makeTransport('first');
      second.transport = makeTransport('second');

      first.add([makeFile('one.txt')]);
      second.add([makeFile('two.txt')]);
      first.start();
      second.start();

      await waitUntil(() => first.items[0].status === 'completed' && second.items[0].status === 'completed');
      expect(started.sort()).to.deep.equal(['first:one.txt', 'second:two.txt']);
    });
  });
});
