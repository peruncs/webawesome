// Tests assert localized labels and sample names.
// cspell:disable

import { expect, oneEvent, waitUntil } from '@open-wc/testing';
import { html } from 'lit';
import sinon from 'sinon';
import { waitForComponent } from '../../../../../peruncs/test/component-loaded.js';
import { clientFixture, fixtures } from '../../internal/test/fixture.js';
import { PcsUploadError, type PcsUploadResult } from '../../utilities/pcs-upload.js';
import type WaButton from '../button/button.js';
import type WaPcsFileInput from '../pcs-file-input/pcs-file-input.js';
import type WaProgressBar from '../progress-bar/progress-bar.js';
import type WaPcsFileUpload from './pcs-file-upload.js';

const makeFile = (name: string, type = 'text/plain', content = 'hello') => new File([content], name, { type });
const nextFrame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));

/** One action button of the queue, by item ID or of the first item. */
const actionOf = (el: WaPcsFileUpload, action: string, id?: string) =>
  el.shadowRoot!.querySelector<WaButton>(`.item${id ? `[data-id="${id}"]` : ''} [data-action="${action}"]`)!;

/** What a progress bar shows: a percentage or `indeterminate`. */
const progressOf = (el: WaPcsFileUpload, part: 'progress' | 'total') => {
  const bar = el.shadowRoot!.querySelector<WaProgressBar>(`[part~="${part}"]`)!;

  return bar.indeterminate ? 'indeterminate' : bar.value;
};

/** Text in the live regions of the page, which every Web Awesome element shares. */
const announced = () => [...document.querySelectorAll('[role="log"]')].map(log => log.textContent).join('\n');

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

  finishUpload() {
    this.upload.onload?.();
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

waitForComponent('wa-pcs-file-upload');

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
        expect(picker.hasAttribute('name')).to.equal(false);
        expect(picker.hasAttribute('required')).to.equal(false);
        expect(picker.hasAttribute('with-clear')).to.equal(false);
        expect(el.shadowRoot!.querySelector('[part~="queue"]')).to.exist;
        expect(el.shadowRoot!.querySelector('[part~="picker"]')).to.exist;
        expect(el.items).to.have.lengthOf(0);
      });

      it('forwards slotted label and hint content, size and the disabled state', async () => {
        const el = await fixtureFn<WaPcsFileUpload>(
          html`<wa-pcs-file-upload size="s" disabled with-label with-hint>
            <span slot="label">Slotted label</span>
            <span slot="hint">Slotted hint</span>
          </wa-pcs-file-upload>`,
        );
        const picker = el.shadowRoot!.querySelector<WaPcsFileInput>('wa-pcs-file-input')!;
        await picker.updateComplete;

        for (const name of ['label', 'hint']) {
          const slot = picker.shadowRoot!.querySelector<HTMLSlotElement>(`slot[name="${name}"]`)!;
          expect(slot.assignedElements({ flatten: true }).map(node => node.textContent)).to.deep.equal([
            `Slotted ${name}`,
          ]);
        }

        expect(picker.size).to.equal('s');
        expect(picker.disabled).to.equal(true);

        el.transport = async () => ({ status: 200 });
        el.add([makeFile('a.txt')]);
        await el.updateComplete;
        actionOf(el, 'remove').click();
        expect(el.items).to.have.lengthOf(1);
      });

      it('leaves no room for a label that nobody set', async () => {
        const el = await fixtureFn<WaPcsFileUpload>(html`<wa-pcs-file-upload></wa-pcs-file-upload>`);
        const picker = el.shadowRoot!.querySelector<WaPcsFileInput>('wa-pcs-file-input')!;
        await picker.updateComplete;

        expect(
          picker.shadowRoot!.querySelector('[part~="form-control-label"]')!.classList.contains('has-label'),
        ).to.equal(false);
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

      it('retries, cancels and removes hydrated items through rendered controls', async () => {
        const el = await fixtureFn<WaPcsFileUpload>(
          html`<wa-pcs-file-upload label="Files" action="/upload" multiple></wa-pcs-file-upload>`,
        );
        el.transport = (file, _parts, ctx) => {
          if (file.name === 'a.txt' && ctx.attempt === 1) {
            return Promise.reject(new PcsUploadError('network'));
          }
          if (file.name === 'b.txt') {
            return new Promise<PcsUploadResult>((_resolve, reject) => {
              ctx.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
            });
          }
          return Promise.resolve({ status: 201, body: { ok: true } });
        };
        const [aId, bId] = el.add([makeFile('a.txt'), makeFile('b.txt')]) as [string, string];
        el.start();
        await waitUntil(() => el.items[0].status === 'failed' && el.items[1].status === 'transferring');
        await el.updateComplete;

        actionOf(el, 'retry', aId).click();
        await waitUntil(() => el.items[0].status === 'completed');
        await el.updateComplete;

        actionOf(el, 'cancel', bId).click();
        await waitUntil(() => el.items[1].status === 'canceled');
        await el.updateComplete;

        actionOf(el, 'remove', bId).click();
        await waitUntil(() => el.items.length === 1);
        await el.updateComplete;
        expect(el.items.map(item => item.id)).to.deep.equal([aId]);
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

      expect(failed.detail.error).to.be.instanceOf(PcsUploadError);
      expect((failed.detail.error as PcsUploadError).code).to.equal('preparation');
      expect(failed.detail.error.message).to.include('no parts');
      expect(el.items[0].status).to.equal('failed');
      expect(el.shadowRoot!.querySelector('[part~="error"]')!.textContent).to.include('could not be prepared');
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

      el.removeItem(id);
      expect(signal!.aborted).to.equal(true);
      expect(el.items).to.have.lengthOf(0);

      transfer.resolve({ status: 200 });
      await new Promise(resolve => setTimeout(resolve, 10));
      expect(completes).to.equal(0);
      expect(errors).to.equal(0);
      expect(el.items).to.have.lengthOf(0);
    });

    it('cancels active work on removal, ignores stale results and needs an explicit retry after reconnecting', async () => {
      for (const auto of [false, true]) {
        const el = await clientFixture<WaPcsFileUpload>(
          html`<wa-pcs-file-upload action="/upload" ?auto=${auto} concurrency="1" multiple></wa-pcs-file-upload>`,
        );
        const transfers: Array<ReturnType<typeof deferred<PcsUploadResult>>> = [];
        const calls: string[] = [];
        const events: string[] = [];
        el.transport = (file, _parts, ctx) => {
          calls.push(`${file.name}:${ctx.attempt}`);
          const next = deferred<PcsUploadResult>();
          transfers.push(next);
          return next.promise;
        };
        for (const type of ['complete', 'error', 'cancel']) {
          el.addEventListener(`wa-pcs-upload-${type}`, () => events.push(type));
        }
        const parent = el.parentElement!;
        const [first] = el.add([makeFile('a.txt'), makeFile('b.txt')]);
        el.start(first);
        await waitUntil(() => transfers.length === 1);

        el.remove();
        await Promise.resolve();
        expect(el.items.map(item => item.status)).to.deep.equal(['canceled', 'queued']);
        transfers[0].resolve({ status: 200 });
        await nextFrame();
        expect(events).to.deep.equal(['cancel']);

        parent.append(el);
        await nextFrame();
        expect(el.items[0].status).to.equal('canceled');
        expect(calls).to.deep.equal(auto ? ['a.txt:1', 'b.txt:1'] : ['a.txt:1']);

        el.retry(first);
        transfers[1]?.resolve({ status: 200 });
        await waitUntil(() => calls.includes('a.txt:2'));
        transfers[transfers.length - 1].resolve({ status: 204 });
        await waitUntil(() => el.items[0].status === 'completed');
        expect(el.items[0].attempt).to.equal(2);
      }
    });

    it('uploads once when an auto uploader moves during preparation, transfer or after completion', async () => {
      for (const stage of ['preparing', 'transferring', 'completed'] as const) {
        const el = await clientFixture<WaPcsFileUpload>(html`<wa-pcs-file-upload auto></wa-pcs-file-upload>`);
        const target = document.createElement('div');
        el.parentElement!.append(target);
        const prepared = deferred<readonly { name: string; blob: Blob; filename: string }[]>();
        const transfer = deferred<PcsUploadResult>();
        const signals: AbortSignal[] = [];
        const file = makeFile('a.txt');
        const starts = sinon.spy();
        el.addEventListener('wa-pcs-upload-start', starts);
        el.prepare = () => prepared.promise;
        el.transport = (_file, _parts, ctx) => {
          signals.push(ctx.signal);
          return transfer.promise;
        };
        el.add([file]);
        const steps = {
          preparing: () => {},
          transferring: () => prepared.resolve([{ name: 'original', blob: file, filename: 'a.txt' }]),
          completed: () => transfer.resolve({ status: 200 }),
        };

        for (const step of ['preparing', 'transferring', 'completed'] as const) {
          steps[step]();
          await waitUntil(() => el.items[0].status === step);

          if (step === stage) {
            target.append(el);
            await nextFrame();
            expect(el.items[0].status, stage).to.equal(stage);
          }
        }

        expect(signals, stage).to.have.lengthOf(1);
        expect(signals[0].aborted).to.equal(false);
        expect(starts.callCount).to.equal(1);
        expect(el.items[0].attempt).to.equal(1);
      }
    });

    it('never exceeds max-files when a reject listener changes the queue', async () => {
      const create = () =>
        clientFixture<WaPcsFileUpload>(
          html`<wa-pcs-file-upload multiple accept="image/*" max-files="2"></wa-pcs-file-upload>`,
        );
      const batch = () => [makeFile('bad.txt'), makeFile('a.png', 'image/png'), makeFile('b.png', 'image/png')];

      const adding = await create();
      let nested: string[] | undefined;
      // The nested files are rejected too, so the listener must not answer its own rejection.
      const addMore = () => {
        nested = adding.add([makeFile('c.png', 'image/png'), makeFile('d.png', 'image/png')]);
      };
      adding.addEventListener('wa-pcs-file-reject', addMore, { once: true });
      expect(adding.add(batch())).to.have.lengthOf(2);
      expect(nested).to.deep.equal([]);
      expect(adding.items.map(item => item.file.name)).to.deep.equal(['a.png', 'b.png']);

      const clearing = await create();
      clearing.addEventListener('wa-pcs-file-reject', () => clearing.clearQueue(), { once: true });
      clearing.add(batch());
      expect(clearing.items).to.have.lengthOf(0);

      const removing = await create();
      removing.auto = true;
      const transport = sinon.spy(async () => ({ status: 200 }));
      removing.transport = transport;
      removing.addEventListener('wa-pcs-file-reject', () => removing.removeItem(removing.items[0].id), { once: true });
      removing.add(batch());
      await waitUntil(() => removing.items[0].status === 'completed');
      expect(removing.items.map(item => item.file.name)).to.deep.equal(['b.png']);
      expect(transport.callCount).to.equal(1);
    });

    it('shows activity while an item prepares and its progress once the size is known', async () => {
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
      expect(progressOf(el, 'progress')).to.equal('indeterminate');
      expect(progressOf(el, 'total')).to.equal(0);
      expect(el.items[0].status).to.equal('preparing');

      prepared.resolve([{ name: 'original', blob: new Blob(['123456']), filename: 'a.txt' }]);
      await waitUntil(() => ctxProgress !== undefined);
      await el.updateComplete;
      expect(progressOf(el, 'total')).to.equal(0);
      expect(el.items[0].total).to.equal(6);
      expect(progressOf(el, 'progress')).to.equal(0);

      ctxProgress!(3, 6);
      await nextFrame();
      await el.updateComplete;
      expect(progressOf(el, 'total')).to.equal(50);
      expect(progressOf(el, 'progress')).to.equal(50);

      transfer.resolve({ status: 200 });
      await waitUntil(() => el.items[0].status === 'completed');
      await el.updateComplete;
      expect(progressOf(el, 'total')).to.equal(100);
      expect(progressOf(el, 'progress')).to.equal(100);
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
      expect(failed.detail.error).to.be.instanceOf(PcsUploadError);
      expect((failed.detail.error as PcsUploadError).code).to.equal('http');
      expect((failed.detail.error as PcsUploadError).status).to.equal(500);
      expect(failed.detail.error.message).not.to.include('server exploded');
      await el.updateComplete;
      expect(el.shadowRoot!.querySelector('[part~="error"]')!.textContent).not.to.include('server exploded');
      expect(el.shadowRoot!.querySelector('[part~="error"]')!.textContent).to.include('status 500');

      failurePromise = oneEvent(el, 'wa-pcs-upload-error');
      el.add([makeFile('b.txt')]);
      el.start();
      await waitUntil(() => FakeXHR.instances.length === 2);
      FakeXHR.instances[1].fail();
      failed = await failurePromise;
      expect((failed.detail.error as PcsUploadError).code).to.equal('network');

      const noAction = await clientFixture<WaPcsFileUpload>(html`<wa-pcs-file-upload></wa-pcs-file-upload>`);
      const missingPromise = oneEvent(noAction, 'wa-pcs-upload-error');
      noAction.add([makeFile('c.txt')]);
      noAction.start();
      const missing = await missingPromise;
      expect(missing.detail.error).to.be.instanceOf(PcsUploadError);
      expect((missing.detail.error as PcsUploadError).code).to.equal('configuration');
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

    it('forwards custom dropzone content only while assigned and restores the picker fallback when cleared', async () => {
      const el = await clientFixture<WaPcsFileUpload>(
        html`<wa-pcs-file-upload label="Files" action="/upload">
          <span slot="dropzone" class="custom-drop">Custom zone</span>
        </wa-pcs-file-upload>`,
      );
      await el.updateComplete;
      const picker = el.shadowRoot!.querySelector<WaPcsFileInput>('wa-pcs-file-input')!;
      await picker.updateComplete;
      const innerSlot = picker.shadowRoot!.querySelector<HTMLSlotElement>('slot[name="dropzone"]')!;
      const custom = el.querySelector<HTMLElement>('.custom-drop')!;
      expect(innerSlot.assignedElements({ flatten: true })).to.include(custom);

      const native = picker.shadowRoot!.querySelector<HTMLInputElement>('input[type="file"]')!;
      let picks = 0;
      native.click = () => picks++;
      custom.click();
      expect(picks).to.equal(1);

      custom.remove();
      await new Promise(resolve => setTimeout(resolve, 20));
      await el.updateComplete;
      await picker.updateComplete;
      await waitUntil(() => innerSlot.assignedElements().length === 0);
      expect(innerSlot.assignedElements({ flatten: true })).to.not.include(custom);
      expect(picker.shadowRoot!.querySelector('.drop-text')!.textContent).to.include('Drop file here');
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

describe('upload contract, scheduling and interaction', () => {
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

  const tick = () => new Promise(resolve => setTimeout(resolve, 0));

  function countEvents(el: Element, names: string[]) {
    const counts: Record<string, number> = Object.fromEntries(names.map(name => [name, 0]));
    const details: Record<string, Event[]> = Object.fromEntries(names.map(name => [name, []]));
    for (const name of names) {
      el.addEventListener(name, event => {
        counts[name] += 1;
        details[name].push(event);
      });
    }
    return { counts, details };
  }

  it('accepts only integer 2xx custom transport results and classifies failures once', async () => {
    for (const status of [200, 204, 299]) {
      const el = await clientFixture<WaPcsFileUpload>(html`<wa-pcs-file-upload></wa-pcs-file-upload>`);
      const events = countEvents(el, ['wa-pcs-upload-complete', 'wa-pcs-upload-error']);
      el.transport = async () => (status === 204 ? { status } : { status, body: { ok: true } });
      el.add([makeFile('ok.txt')]);
      el.start();
      await waitUntil(() => el.items[0].status === 'completed');
      await tick();
      expect(events.counts['wa-pcs-upload-complete']).to.equal(1);
      expect(events.counts['wa-pcs-upload-error']).to.equal(0);
      expect(el.items[0].result).to.deep.equal(status === 204 ? { status } : { status, body: { ok: true } });
    }

    for (const status of [199, 300, 403, 500]) {
      const el = await clientFixture<WaPcsFileUpload>(html`<wa-pcs-file-upload></wa-pcs-file-upload>`);
      const events = countEvents(el, ['wa-pcs-upload-complete', 'wa-pcs-upload-error']);
      el.transport = async () => ({ status });
      el.add([makeFile('no.txt')]);
      el.start();
      await waitUntil(() => el.items[0].status === 'failed');
      await tick();
      expect(events.counts['wa-pcs-upload-complete']).to.equal(0);
      expect(events.counts['wa-pcs-upload-error']).to.equal(1);
      const error = events.details['wa-pcs-upload-error'][0] as CustomEvent;
      expect(error.detail.error).to.be.instanceOf(PcsUploadError);
      expect((error.detail.error as PcsUploadError).code).to.equal('http');
      expect((error.detail.error as PcsUploadError).status).to.equal(status);
    }

    for (const status of [0, Number.NaN, 200.5]) {
      const el = await clientFixture<WaPcsFileUpload>(html`<wa-pcs-file-upload></wa-pcs-file-upload>`);
      const events = countEvents(el, ['wa-pcs-upload-complete', 'wa-pcs-upload-error']);
      el.transport = async () => ({ status });
      el.add([makeFile('no.txt')]);
      el.start();
      await waitUntil(() => el.items[0].status === 'failed');
      await tick();
      expect(events.counts['wa-pcs-upload-complete']).to.equal(0);
      expect(events.counts['wa-pcs-upload-error']).to.equal(1);
      expect((events.details['wa-pcs-upload-error'][0] as CustomEvent).detail.error.code).to.equal('invalid-result');
    }

    {
      const el = await clientFixture<WaPcsFileUpload>(html`<wa-pcs-file-upload></wa-pcs-file-upload>`);
      const events = countEvents(el, ['wa-pcs-upload-complete', 'wa-pcs-upload-error']);
      el.transport = async () => undefined as unknown as PcsUploadResult;
      el.add([makeFile('no.txt')]);
      el.start();
      await waitUntil(() => el.items[0].status === 'failed');
      await tick();
      expect(events.counts['wa-pcs-upload-error']).to.equal(1);
      expect((events.details['wa-pcs-upload-error'][0] as CustomEvent).detail.error.code).to.equal('invalid-result');
    }
  });

  it('ignores a late 200 after an abort and emits only one cancel', async () => {
    const el = await clientFixture<WaPcsFileUpload>(html`<wa-pcs-file-upload></wa-pcs-file-upload>`);
    const pending = deferred<PcsUploadResult>();
    let signal!: AbortSignal;
    el.transport = (_file, _parts, ctx) => {
      signal = ctx.signal;
      return pending.promise;
    };
    const events = countEvents(el, ['wa-pcs-upload-complete', 'wa-pcs-upload-error', 'wa-pcs-upload-cancel']);
    const [id] = el.add([makeFile('a.txt'), makeFile('b.txt')]);
    el.start(id);
    await waitUntil(() => signal !== undefined);
    el.cancel(id);
    pending.resolve({ status: 200 });
    await tick();
    expect(signal.aborted).to.equal(true);
    expect(events.counts['wa-pcs-upload-complete']).to.equal(0);
    expect(events.counts['wa-pcs-upload-error']).to.equal(0);
    expect(events.counts['wa-pcs-upload-cancel']).to.equal(1);
    expect(el.items[0].status).to.equal('canceled');
  });

  it('preserves custom hook errors and maps preparation, configuration and HTTP errors to localized notes', async () => {
    const custom = await clientFixture<WaPcsFileUpload>(html`<wa-pcs-file-upload></wa-pcs-file-upload>`);
    const thrown = new Error('custom hook exploded');
    custom.prepare = async () => {
      throw thrown;
    };
    const errorPromise = oneEvent(custom, 'wa-pcs-upload-error');
    custom.add([makeFile('a.txt')]);
    custom.start();
    const failed = await errorPromise;
    expect(failed.detail.error).to.equal(thrown);
    await custom.updateComplete;
    expect(custom.shadowRoot!.querySelector('[part~="error"]')!.textContent).to.include('custom hook exploded');

    const malformed = await clientFixture<WaPcsFileUpload>(html`<wa-pcs-file-upload></wa-pcs-file-upload>`);
    malformed.prepare = async () => [null as never];
    const malformedPromise = oneEvent(malformed, 'wa-pcs-upload-error');
    malformed.add([makeFile('b.txt')]);
    malformed.start();
    const malformedError = await malformedPromise;
    expect(malformedError.detail.error.code).to.equal('preparation');
    await malformed.updateComplete;
    expect(malformed.shadowRoot!.querySelector('[part~="error"]')!.textContent).to.include('could not be prepared');

    const noAction = await clientFixture<WaPcsFileUpload>(html`<wa-pcs-file-upload></wa-pcs-file-upload>`);
    const noActionPromise = oneEvent(noAction, 'wa-pcs-upload-error');
    noAction.add([makeFile('c.txt')]);
    noAction.start();
    const noActionError = await noActionPromise;
    expect(noActionError.detail.error.code).to.equal('configuration');
    await noAction.updateComplete;
    expect(noAction.shadowRoot!.querySelector('[part~="error"]')!.textContent).to.include('not configured correctly');

    const httpEl = await clientFixture<WaPcsFileUpload>(
      html`<wa-pcs-file-upload action="/upload" lang="bg-BG"></wa-pcs-file-upload>`,
    );
    const httpPromise = oneEvent(httpEl, 'wa-pcs-upload-error');
    httpEl.add([makeFile('d.txt')]);
    httpEl.start();
    await waitUntil(() => FakeXHR.instances.length === 1);
    FakeXHR.instances[0].respond(403, { error: 'secret raw text' });
    const httpError = await httpPromise;
    expect(httpError.detail.error.code).to.equal('http');
    expect(httpError.detail.error.status).to.equal(403);
    await httpEl.updateComplete;
    const note = httpEl.shadowRoot!.querySelector('[part~="error"]')!.textContent!;
    expect(note).to.include('Сървърът отказа качването (статус 403).');
    expect(note).not.to.include('secret raw text');
  });

  it('renames queue removal to removeItem/clearQueue and keeps native remove() for detaching', async () => {
    const el = await clientFixture<WaPcsFileUpload>(
      html`<wa-pcs-file-upload multiple action="/upload"></wa-pcs-file-upload>`,
    );
    expect(Object.prototype.hasOwnProperty.call(el, 'remove')).to.equal(false);
    expect(Object.prototype.hasOwnProperty.call(Object.getPrototypeOf(el), 'remove')).to.equal(false);
    const transport = sinon.spy(async () => ({ status: 200 }));
    el.transport = transport;
    const [first, second] = el.add([makeFile('a.txt'), makeFile('b.txt')]);
    expect(el.isConnected).to.equal(true);

    el.removeItem('unknown-id');
    expect(el.items).to.have.lengthOf(2);

    el.removeItem(first);
    expect(el.items.map(item => item.id)).to.deep.equal([second]);
    expect(el.isConnected).to.equal(true);
    expect(el.items[0].status).to.equal('queued');

    el.start();
    await waitUntil(() => el.items[0].status === 'completed');
    el.clearQueue();
    expect(el.items).to.have.lengthOf(0);
    expect(el.isConnected).to.equal(true);
    expect(transport.calledOnce).to.equal(true);

    const activeEl = await clientFixture<WaPcsFileUpload>(
      html`<wa-pcs-file-upload action="/upload"></wa-pcs-file-upload>`,
    );
    const pending = deferred<PcsUploadResult>();
    let signal!: AbortSignal;
    const events = countEvents(activeEl, ['wa-pcs-upload-complete', 'wa-pcs-upload-error']);
    activeEl.transport = (_file, _parts, ctx) => {
      signal = ctx.signal;
      return pending.promise;
    };
    activeEl.add([makeFile('detach.txt')]);
    activeEl.start();
    await waitUntil(() => signal !== undefined);
    activeEl.remove();
    expect(activeEl.isConnected).to.equal(false);
    await Promise.resolve();
    expect(signal.aborted).to.equal(true);
    pending.resolve({ status: 200 });
    await tick();
    expect(events.counts['wa-pcs-upload-complete']).to.equal(0);
    expect(events.counts['wa-pcs-upload-error']).to.equal(0);
    expect(FakeXHR.instances).to.have.lengthOf(0);
  });

  it('runs one request slot at a time across preparation and transfer and keeps row order', async () => {
    const el = await clientFixture<WaPcsFileUpload>(
      html`<wa-pcs-file-upload multiple concurrency="2"></wa-pcs-file-upload>`,
    );
    const prepareGate = deferred<readonly { name: string; blob: Blob; filename: string }[]>();
    const transportGates = new Map<string, ReturnType<typeof deferred<PcsUploadResult>>>();
    const prepared: string[] = [];
    const transferred: string[] = [];
    el.prepare = async file => {
      prepared.push(file.name);
      if (file.name === 'a.txt') return prepareGate.promise;
      return [{ name: 'original', blob: file, filename: file.name }];
    };
    el.transport = (file, _parts, ctx) => {
      transferred.push(file.name);
      const gate = deferred<PcsUploadResult>();
      transportGates.set(file.name, gate);
      ctx.signal.addEventListener('abort', () => gate.reject(new DOMException('aborted', 'AbortError')));
      return gate.promise;
    };
    const ids = el.add([makeFile('a.txt'), makeFile('b.txt'), makeFile('c.txt'), makeFile('d.txt'), makeFile('e.txt')]);
    el.start();
    await waitUntil(() => transferred.includes('b.txt'));
    expect(prepared).to.deep.equal(['a.txt', 'b.txt']);
    expect(transferred).to.deep.equal(['b.txt']);

    transportGates.get('b.txt')!.resolve({ status: 200 });
    await waitUntil(() => prepared.includes('c.txt'));
    await tick();
    expect(prepared).to.deep.equal(['a.txt', 'b.txt', 'c.txt']);
    expect(transferred).to.deep.equal(['b.txt', 'c.txt']);
    expect(el.items.map(item => item.id)).to.deep.equal(ids);
    expect(el.items.map(item => item.file.name)).to.deep.equal(['a.txt', 'b.txt', 'c.txt', 'd.txt', 'e.txt']);

    prepareGate.resolve([{ name: 'original', blob: makeFile('a.txt'), filename: 'a.txt' }]);
    await waitUntil(() => transferred.includes('a.txt'));
    expect(transferred).to.deep.equal(['b.txt', 'c.txt', 'a.txt']);
  });

  it('frees a slot as soon as a rejected preparation settles even while another item prepares', async () => {
    const el = await clientFixture<WaPcsFileUpload>(
      html`<wa-pcs-file-upload multiple concurrency="2"></wa-pcs-file-upload>`,
    );
    const gateA = deferred<readonly { name: string; blob: Blob; filename: string }[]>();
    const transferA = deferred<PcsUploadResult>();
    const prepared: string[] = [];
    const transferred: string[] = [];
    el.prepare = file => {
      prepared.push(file.name);
      if (file.name === 'a.txt') return gateA.promise;
      if (file.name === 'b.txt') return Promise.reject(new Error('reject b'));
      return Promise.resolve([{ name: 'original', blob: file, filename: file.name }]);
    };
    el.transport = file => {
      transferred.push(file.name);
      if (file.name === 'a.txt') return transferA.promise;
      return Promise.resolve({ status: 200 });
    };
    el.add([makeFile('a.txt'), makeFile('b.txt'), makeFile('c.txt')]);
    el.start();
    await waitUntil(() => transferred.includes('c.txt'));
    expect(prepared).to.deep.equal(['a.txt', 'b.txt', 'c.txt']);
    expect(transferred).to.deep.equal(['c.txt']);
    expect(el.items[1].status).to.equal('failed');
    expect(el.items[0].status).to.equal('preparing');
    gateA.resolve([{ name: 'original', blob: makeFile('a.txt'), filename: 'a.txt' }]);
    await waitUntil(() => transferred.includes('a.txt'));
    transferA.resolve({ status: 200 });
    await waitUntil(() => el.items[0].status === 'completed');
  });

  it('rechecks state after the start event so a synchronous listener can cancel or remove before preparation', async () => {
    const el = await clientFixture<WaPcsFileUpload>(html`<wa-pcs-file-upload></wa-pcs-file-upload>`);
    const prepare = sinon.spy(async (file: File) => [{ name: 'original', blob: file, filename: file.name }]);
    el.prepare = prepare;
    const [id] = el.add([makeFile('a.txt')]);
    el.addEventListener('wa-pcs-upload-start', () => el.cancel(id), { once: true });
    el.start();
    await tick();
    expect(prepare.called).to.equal(false);
    expect(el.items[0].status).to.equal('canceled');

    const removedEl = await clientFixture<WaPcsFileUpload>(html`<wa-pcs-file-upload></wa-pcs-file-upload>`);
    const removedPrepare = sinon.spy(async (file: File) => [{ name: 'original', blob: file, filename: file.name }]);
    removedEl.prepare = removedPrepare;
    const [removedId] = removedEl.add([makeFile('b.txt')]);
    removedEl.addEventListener('wa-pcs-upload-start', () => removedEl.removeItem(removedId), { once: true });
    removedEl.start();
    await tick();
    expect(removedPrepare.called).to.equal(false);
    expect(removedEl.items).to.have.lengthOf(0);
  });

  it('cancels every target before signaling active work and stops all queued work', async () => {
    const el = await clientFixture<WaPcsFileUpload>(
      html`<wa-pcs-file-upload multiple concurrency="2"></wa-pcs-file-upload>`,
    );
    const observedStatuses: string[][] = [];
    const abortedChildren: number[] = [];
    let started = 0;
    const events = countEvents(el, ['wa-pcs-upload-start', 'wa-pcs-upload-cancel', 'wa-pcs-upload-error']);
    el.transport = (_file, _parts, ctx) => {
      started++;
      return new Promise((_resolve, reject) => {
        const children = [1, 2, 3].map(index => {
          let aborted = false;
          const onAbort = () => {
            if (!aborted) {
              aborted = true;
              abortedChildren.push(index);
              observedStatuses.push(el.items.map(item => item.status));
            }
            reject(new DOMException('aborted', 'AbortError'));
          };
          ctx.signal.addEventListener('abort', onAbort, { once: true });
          return { onAbort };
        });
        void children;
      });
    };
    el.add([makeFile('a.txt'), makeFile('b.txt'), makeFile('c.txt')]);
    el.start();
    await waitUntil(() => started === 2);
    el.cancel();
    expect(el.items.map(item => item.status)).to.deep.equal(['canceled', 'canceled', 'canceled']);
    expect(observedStatuses[0]).to.deep.equal(['canceled', 'canceled', 'canceled']);
    await tick();
    expect(events.counts['wa-pcs-upload-start']).to.equal(2);
    expect(events.counts['wa-pcs-upload-cancel']).to.equal(3);
    expect(events.counts['wa-pcs-upload-error']).to.equal(0);
    expect(abortedChildren.sort()).to.deep.equal([1, 1, 2, 2, 3, 3]);
  });

  it('ignores stale preparation and transport results after cancel, retry and removal', async () => {
    const el = await clientFixture<WaPcsFileUpload>(html`<wa-pcs-file-upload></wa-pcs-file-upload>`);
    const preparations = [
      deferred<readonly { name: string; blob: Blob; filename: string }[]>(),
      deferred<readonly { name: string; blob: Blob; filename: string }[]>(),
    ];
    let prepareCalls = 0;
    let transportCalls = 0;
    const transfer = deferred<PcsUploadResult>();
    el.prepare = () => preparations[prepareCalls++].promise;
    el.transport = (_file, _parts, ctx) => {
      transportCalls++;
      expect(ctx.attempt).to.equal(2);
      return transfer.promise;
    };
    const [id] = el.add([makeFile('a.txt')]);
    el.start();
    await waitUntil(() => prepareCalls === 1);
    el.cancel(id);
    el.retry(id);
    await waitUntil(() => prepareCalls === 2);
    preparations[0].resolve([{ name: 'original', blob: makeFile('a.txt'), filename: 'a.txt' }]);
    await tick();
    expect(transportCalls).to.equal(0);
    preparations[1].resolve([{ name: 'original', blob: makeFile('a.txt'), filename: 'a.txt' }]);
    await waitUntil(() => transportCalls === 1);
    expect(el.items[0].status).to.equal('transferring');
    transfer.resolve({ status: 200 });
    await waitUntil(() => el.items[0].status === 'completed');
    expect(el.items[0].attempt).to.equal(2);

    const lateEl = await clientFixture<WaPcsFileUpload>(html`<wa-pcs-file-upload></wa-pcs-file-upload>`);
    const transfers = [deferred<PcsUploadResult>(), deferred<PcsUploadResult>()];
    const complete = countEvents(lateEl, ['wa-pcs-upload-complete']);
    lateEl.transport = (_file, _parts, ctx) => transfers[ctx.attempt - 1].promise;
    const [lateId] = lateEl.add([makeFile('b.txt')]);
    lateEl.start();
    await waitUntil(() => lateEl.items[0].status === 'transferring');
    lateEl.cancel(lateId);
    lateEl.retry(lateId);
    await waitUntil(() => lateEl.items[0].attempt === 2 && lateEl.items[0].status === 'transferring');
    transfers[0].resolve({ status: 200 });
    await tick();
    expect(lateEl.items[0].status).to.equal('transferring');
    expect(complete.counts['wa-pcs-upload-complete']).to.equal(0);
    transfers[1].resolve({ status: 200 });
    await waitUntil(() => lateEl.items[0].status === 'completed');
    expect(complete.counts['wa-pcs-upload-complete']).to.equal(1);
    expect(lateEl.items[0].attempt).to.equal(2);
    expect(complete.details['wa-pcs-upload-complete'][0]).to.have.nested.property('detail.attempt', 2);
  });

  it('uses one validation decision and one reject event for mixed selections via picker, drop and add', async () => {
    const paths = ['picker', 'drop', 'add'] as const;

    for (const path of paths) {
      const el = await clientFixture<WaPcsFileUpload>(
        html`<wa-pcs-file-upload multiple accept="image/*" max-files="2"></wa-pcs-file-upload>`,
      );
      el.add([makeFile('initial.png', 'image/png')]);
      await el.updateComplete;
      const picker = el.shadowRoot!.querySelector<WaPcsFileInput>('wa-pcs-file-input')!;
      let rejects = 0;
      let lastRejected: Array<{ file: File; reason: string }> = [];
      el.addEventListener('wa-pcs-file-reject', (event: Event) => {
        rejects++;
        lastRejected = (event as CustomEvent).detail.rejected;
      });
      const files = [
        makeFile('bad.txt', 'text/plain'),
        makeFile('good1.png', 'image/png'),
        makeFile('good2.png', 'image/png'),
      ];

      if (path === 'picker') {
        const input = picker.shadowRoot!.querySelector<HTMLInputElement>('input[type="file"]')!;
        const transfer = new DataTransfer();
        files.forEach(file => transfer.items.add(file));
        input.files = transfer.files;
        input.dispatchEvent(new Event('change', { bubbles: true }));
      } else if (path === 'drop') {
        const dropzone = picker.shadowRoot!.querySelector<HTMLElement>('[part~="dropzone"]')!;
        const transfer = new DataTransfer();
        files.forEach(file => transfer.items.add(file));
        dropzone.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }));
      } else {
        el.add(files);
      }

      await waitUntil(() => el.items.length === 2);
      await tick();
      expect(rejects, path).to.equal(1);
      expect(el.items.map(item => item.file.name)).to.deep.equal(['initial.png', 'good1.png']);
      expect(lastRejected.map(entry => [entry.file.name, entry.reason])).to.deep.equal([
        ['bad.txt', 'type'],
        ['good2.png', 'count'],
      ]);
      expect(picker.files).to.have.lengthOf(0);
      await el.updateComplete;
      const notice = el.shadowRoot!.querySelector('[part~="selection-error"]')!;
      expect(notice).to.exist;
      expect(notice.textContent).to.include('bad.txt');
      expect(notice.textContent).to.include('good2.png');
      expect(notice.textContent).to.include('not allowed');
      expect(notice.textContent).to.include('Too many');
    }
  });

  it('leaves existing items unchanged for all-invalid selections and keeps summary until the next selection or clearQueue', async () => {
    const el = await clientFixture<WaPcsFileUpload>(
      html`<wa-pcs-file-upload multiple accept="image/*" max-files="2" max-file-size="10"></wa-pcs-file-upload>`,
    );
    const initial = makeFile('keep.png', 'image/png');
    el.add([initial]);
    await el.updateComplete;
    const picker = el.shadowRoot!.querySelector<WaPcsFileInput>('wa-pcs-file-input')!;
    let rejects = 0;
    el.addEventListener('wa-pcs-file-reject', () => rejects++);
    const dropzone = picker.shadowRoot!.querySelector<HTMLElement>('[part~="dropzone"]')!;
    const badTransfer = new DataTransfer();
    badTransfer.items.add(makeFile('a.txt', 'text/plain'));
    badTransfer.items.add(makeFile('huge.png', 'image/png', '123456789012345'));
    dropzone.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: badTransfer }));
    await waitUntil(() => rejects === 1);
    await el.updateComplete;
    expect(el.items).to.have.lengthOf(1);
    expect(el.items[0].file).to.equal(initial);
    expect(el.items[0].status).to.equal('queued');
    const notice = el.shadowRoot!.querySelector('[part~="selection-error"]')!;
    expect(notice.textContent).to.include('a.txt');
    expect(announced()).to.include(notice.textContent!.trim());

    const goodTransfer = new DataTransfer();
    goodTransfer.items.add(makeFile('next.png', 'image/png'));
    dropzone.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: goodTransfer }));
    await waitUntil(() => el.items.length === 2);
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector('[part~="selection-error"]')).to.equal(null);

    let fullReject = 0;
    el.addEventListener('wa-pcs-file-reject', () => fullReject++);
    el.add([makeFile('over.png', 'image/png')]);
    await el.updateComplete;
    expect(fullReject).to.equal(1);
    expect(el.shadowRoot!.querySelector('[part~="selection-error"]')!.textContent).to.include('over.png');
    el.clearQueue();
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector('[part~="selection-error"]')).to.equal(null);
    expect(el.items).to.have.lengthOf(0);
  });

  it('keys rows by ID and clears stale failure descriptions on retry and removal', async () => {
    const el = await clientFixture<WaPcsFileUpload>(html`<wa-pcs-file-upload multiple></wa-pcs-file-upload>`);
    let rejectFirst = true;
    const attempts: number[] = [];
    el.transport = async (_file, _parts, ctx) => {
      attempts.push(ctx.attempt);
      if (rejectFirst && ctx.attempt === 1) {
        rejectFirst = false;
        throw new PcsUploadError('network');
      }
      return { status: 200 };
    };
    const [first, second] = el.add([makeFile('a.txt'), makeFile('b.txt')]);
    await el.updateComplete;
    const rowB = el.shadowRoot!.querySelector(`[data-id="${second}"]`)!;
    const errorPromise = oneEvent(el, 'wa-pcs-upload-error');
    el.start(first);
    await errorPromise;
    await el.updateComplete;
    const failedRow = el.shadowRoot!.querySelector(`[data-id="${first}"]`)!;
    expect(failedRow.getAttribute('role')).to.equal('group');
    expect(failedRow.getAttribute('aria-label')).to.equal('a.txt');
    const noteId = failedRow.getAttribute('aria-describedby')!;
    expect(noteId).to.include(first);
    expect(el.shadowRoot!.querySelector(`#${noteId}`)).to.exist;

    el.retry(first);
    await waitUntil(() => el.items[0].status === 'completed');
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector(`[data-id="${first}"]`)!.hasAttribute('aria-describedby')).to.equal(false);
    expect(el.shadowRoot!.querySelector(`[data-id="${second}"]`)).to.equal(rowB);
    expect(attempts).to.deep.equal([1, 2]);

    el.removeItem(first);
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector(`[data-id="${first}"]`)).to.equal(null);
    expect(el.shadowRoot!.querySelector(`[data-id="${second}"]`)).to.equal(rowB);
  });

  it('moves focus to the next enabled action, next/previous row, or picker after an action disappears', async () => {
    const el = await clientFixture<WaPcsFileUpload>(
      html`<wa-pcs-file-upload multiple action="/upload"></wa-pcs-file-upload>`,
    );
    let resolveTransfer!: (result: PcsUploadResult) => void;
    const transfers: Array<ReturnType<typeof deferred<PcsUploadResult>>> = [];
    el.transport = () => {
      const gate = deferred<PcsUploadResult>();
      transfers.push(gate);
      resolveTransfer = gate.resolve;
      return gate.promise;
    };
    const [first, second] = el.add([makeFile('a.txt'), makeFile('b.txt')]);
    await el.updateComplete;
    const startButton = actionOf(el, 'start', first);
    startButton.focus();
    startButton.click();
    await el.updateComplete;
    await tick();
    const cancelButton = actionOf(el, 'cancel', first);
    expect(el.shadowRoot!.activeElement).to.equal(cancelButton);
    cancelButton.focus();
    cancelButton.click();
    await el.updateComplete;
    await tick();
    const retryButton = actionOf(el, 'retry', first);
    expect(el.shadowRoot!.activeElement).to.equal(retryButton);

    // Removing a focused row moves focus into the next row.
    const removeRow = (id: string) => actionOf(el, 'remove', id);
    removeRow(second).focus();
    removeRow(second).click();
    await el.updateComplete;
    await tick();
    expect(el.shadowRoot!.activeElement).to.equal(retryButton);

    // Removing the last row moves focus to the picker's browse button through its shadow root.
    removeRow(first).focus();
    removeRow(first).click();
    await el.updateComplete;
    await tick();
    const picker = el.shadowRoot!.querySelector<WaPcsFileInput>('wa-pcs-file-input')!;
    const pickerBrowse = picker.shadowRoot!.querySelector('.browse')!;
    expect(picker.shadowRoot!.activeElement).to.equal(pickerBrowse);

    // Removing the last row also falls back to the picker.
    const single = await clientFixture<WaPcsFileUpload>(html`<wa-pcs-file-upload></wa-pcs-file-upload>`);
    const [onlyId] = single.add([makeFile('only.txt')]);
    await single.updateComplete;
    const removeOnly = actionOf(single, 'remove', onlyId);
    removeOnly.focus();
    removeOnly.click();
    await single.updateComplete;
    await tick();
    const onlyPicker = single.shadowRoot!.querySelector<WaPcsFileInput>('wa-pcs-file-input')!;
    expect(onlyPicker.shadowRoot!.activeElement).to.equal(onlyPicker.shadowRoot!.querySelector('.browse'));
    expect(el.items.length).to.equal(0);
    resolveTransfer({ status: 200 });
  });

  it('does not move focus when focus is elsewhere while an action disappears', async () => {
    const el = await clientFixture<WaPcsFileUpload>(html`<wa-pcs-file-upload multiple></wa-pcs-file-upload>`);
    const outside = document.createElement('button');
    outside.textContent = 'outside';
    document.body.append(outside);
    try {
      const [first] = el.add([makeFile('a.txt'), makeFile('b.txt')]);
      await el.updateComplete;
      const startButton = actionOf(el, 'start', first);
      startButton.focus();
      outside.focus();
      el.removeItem(first);
      await el.updateComplete;
      await tick();
      expect(document.activeElement).to.equal(outside);
      expect(el.shadowRoot!.activeElement).to.equal(null);
    } finally {
      outside.remove();
    }
  });

  it('separates action labels from status announcements in English and Bulgarian', async () => {
    const el = await clientFixture<WaPcsFileUpload>(
      html`<wa-pcs-file-upload action="/upload" lang="bg-BG"></wa-pcs-file-upload>`,
    );
    const transfer = deferred<PcsUploadResult>();
    el.transport = () => transfer.promise;
    el.add([makeFile('a.txt')]);
    await el.updateComplete;
    const start = actionOf(el, 'start');
    // The file name is part of the accessible name, so actions of different rows differ.
    expect(start.textContent!.replace(/\s+/g, ' ').trim()).to.equal('Започни качване a.txt');
    el.start();
    await el.updateComplete;
    const cancel = actionOf(el, 'cancel');
    expect(cancel.textContent).to.include('Откажи качването');
    expect(announced()).to.include('a.txt: Качването започна.');
    transfer.resolve({ status: 200 });
    await waitUntil(() => el.items[0].status === 'completed');
  });

  it('tracks indeterminate, estimate, clamped and zero-byte progress values', async () => {
    const el = await clientFixture<WaPcsFileUpload>(html`<wa-pcs-file-upload></wa-pcs-file-upload>`);
    const prepareGate = deferred<readonly { name: string; blob: Blob; filename: string }[]>();
    const transferGate = deferred<PcsUploadResult>();
    let ctxProgress!: (loaded: number, total?: number) => void;
    el.prepare = () => prepareGate.promise;
    el.transport = (_file, _parts, ctx) => {
      ctxProgress = ctx.progress;
      return transferGate.promise;
    };
    el.add([makeFile('a.txt', 'text/plain', '0123456789')]);
    el.start();
    await el.updateComplete;
    expect(progressOf(el, 'progress')).to.equal('indeterminate');
    expect(progressOf(el, 'total')).to.equal(0);

    prepareGate.resolve([{ name: 'original', blob: new Blob(['0123456789']), filename: 'a.txt' }]);
    await waitUntil(() => ctxProgress !== undefined);
    await el.updateComplete;
    expect(el.items[0].total).to.equal(10);
    expect(progressOf(el, 'progress')).to.equal(0);
    expect(progressOf(el, 'total')).to.equal(0);
    ctxProgress(4);
    await nextFrame();
    await el.updateComplete;
    expect(el.items[0].total).to.equal(undefined);
    expect(progressOf(el, 'progress')).to.equal('indeterminate');
    expect(progressOf(el, 'total')).to.equal(40);
    expect(el.shadowRoot!.querySelector('[part~="error"]')).to.equal(null);

    ctxProgress(-5, -2);
    await nextFrame();
    await el.updateComplete;
    expect(el.items[0].loaded).to.equal(0);
    expect(el.items[0].total).to.equal(undefined);

    ctxProgress(50, 10);
    await nextFrame();
    await el.updateComplete;
    expect(el.items[0].loaded).to.equal(10);
    expect(el.items[0].total).to.equal(10);
    expect(progressOf(el, 'progress')).to.equal(99);
    expect(progressOf(el, 'total')).to.equal(99);
    transferGate.resolve({ status: 200 });
    await waitUntil(() => el.items[0].status === 'completed');
    await el.updateComplete;
    expect(progressOf(el, 'progress')).to.equal(100);
    expect(announced()).to.include('a.txt: Upload complete.');

    const zero = await clientFixture<WaPcsFileUpload>(html`<wa-pcs-file-upload></wa-pcs-file-upload>`);
    const zeroGate = deferred<PcsUploadResult>();
    zero.transport = () => zeroGate.promise;
    zero.add([makeFile('empty.txt', 'text/plain', '')]);
    zero.start();
    await waitUntil(() => zero.items[0].status === 'transferring');
    await zero.updateComplete;
    expect(progressOf(zero, 'progress')).to.equal(0);
    zeroGate.resolve({ status: 200 });
    await waitUntil(() => zero.items[0].status === 'completed');
    await zero.updateComplete;
    expect(progressOf(zero, 'progress')).to.equal(100);
    expect(progressOf(zero, 'total')).to.equal(100);
  });

  it('reports every structural change of the queue once, before new work starts', async () => {
    const el = await clientFixture<WaPcsFileUpload>(
      html`<wa-pcs-file-upload accept=".txt" multiple auto></wa-pcs-file-upload>`,
    );
    const log: string[] = [];
    const names = (items: readonly { file: File }[]) => items.map(item => item.file.name).join('+');
    el.transport = () => new Promise(() => {});
    el.addEventListener('wa-pcs-upload-queue-change', event => {
      const { added, removed } = event.detail;
      log.push(`queue added=${names(added)} removed=${names(removed)} now=${names(el.items)}`);
    });
    el.addEventListener('wa-pcs-file-reject', () => log.push('reject'));
    el.addEventListener('wa-pcs-upload-start', event => log.push(`start ${event.detail.file.name}`));

    const [first] = el.add([makeFile('a.txt'), makeFile('b.txt'), makeFile('c.txt'), makeFile('d.exe')]);
    el.add([makeFile('e.exe')]);
    await el.updateComplete;
    actionOf(el, 'remove', first).click();
    el.removeItem('unknown');
    el.clearQueue();
    el.clearQueue();
    expect(log).to.deep.equal([
      'queue added=a.txt+b.txt+c.txt removed= now=a.txt+b.txt+c.txt',
      'reject',
      'start a.txt',
      'start b.txt',
      'reject',
      'queue added= removed=a.txt now=b.txt+c.txt',
      'start c.txt',
      'queue added= removed=b.txt+c.txt now=',
    ]);
  });

  it('is not affected by a listener that changes the lists of an event', async () => {
    const el = await clientFixture<WaPcsFileUpload>(
      html`<wa-pcs-file-upload accept=".txt" multiple></wa-pcs-file-upload>`,
    );
    const frozen: boolean[] = [];
    const tamper = (list: unknown) => {
      for (const change of ['reverse', 'pop'] as const) {
        try {
          (list as unknown[])[change]();
        } catch {
          // A frozen list refuses the change.
        }
      }
    };
    el.addEventListener('wa-pcs-upload-queue-change', ({ detail }) => {
      tamper(detail.added);
      tamper(detail.removed);
      frozen.push(...[detail, detail.added, detail.removed].map(Object.isFrozen));
    });
    el.addEventListener('wa-pcs-file-reject', ({ detail }) => tamper(detail.rejected));
    const ids = el.add([makeFile('a.txt'), makeFile('b.txt'), makeFile('c.exe')]);
    await el.updateComplete;

    expect(el.items.map(item => item.file.name)).to.deep.equal(['a.txt', 'b.txt']);
    expect(ids).to.deep.equal(el.items.map(item => item.id));
    expect(el.shadowRoot!.querySelector('[part~="selection-error"]')!.textContent).to.include('c.exe');
    expect(frozen).to.deep.equal([true, true, true]);
  });

  it('renders frequent progress once per frame and keeps items and events current', async () => {
    const el = await clientFixture<WaPcsFileUpload>(html`<wa-pcs-file-upload></wa-pcs-file-upload>`);
    const gate = deferred<PcsUploadResult>();
    let progress!: (loaded: number, total?: number) => void;
    let events = 0;
    el.transport = (_file, _parts, ctx) => {
      ({ progress } = ctx);
      return gate.promise;
    };
    el.addEventListener('wa-pcs-upload-progress', () => (events += 1));
    el.add([makeFile('a.bin', 'application/octet-stream', 'a'.repeat(500))]);
    el.start();
    await waitUntil(() => progress !== undefined);
    await el.updateComplete;
    await nextFrame();
    const update = sinon.spy(el, 'requestUpdate');

    for (let loaded = 1; loaded <= 400; loaded += 1) {
      progress(loaded, 500);
    }

    expect([el.items[0].loaded, events, update.callCount]).to.deep.equal([400, 400, 0]);
    await nextFrame();
    await el.updateComplete;
    expect(update.callCount).to.equal(1);
    expect(progressOf(el, 'progress')).to.equal(80);

    gate.resolve({ status: 200 });
    await waitUntil(() => el.items[0].status === 'completed');
    await el.updateComplete;
    expect(progressOf(el, 'progress'), 'the end does not wait for a frame').to.equal(100);
  });

  it('uploads files and parts that belong to another window', async () => {
    const frame = document.createElement('iframe');
    document.body.append(frame);
    const other = frame.contentWindow as unknown as typeof globalThis;
    const foreign = new other.File(['hello'], 'frame.txt', { type: 'text/plain' });
    expect(foreign instanceof Blob).to.equal(false);

    try {
      const el = await clientFixture<WaPcsFileUpload>(html`<wa-pcs-file-upload multiple></wa-pcs-file-upload>`);
      const sent: number[] = [];
      el.transport = async (_file, parts) => {
        sent.push(parts[0].blob.size);
        return { status: 200 };
      };
      el.add([foreign, makeFile('own.txt')]);
      el.start();
      await waitUntil(() => el.items.every(item => item.status === 'completed'));

      el.prepare = async () => [{ name: 'small', blob: new other.Blob(['abc']), filename: 'small.txt' }];
      el.add([makeFile('prepared.txt')]);
      el.start();
      await waitUntil(() => el.items.every(item => item.status === 'completed'));
      expect(sent).to.deep.equal([5, 5, 3]);
    } finally {
      frame.remove();
    }
  });

  it('weights aggregate progress by bytes across active and completed items', async () => {
    const el = await clientFixture<WaPcsFileUpload>(
      html`<wa-pcs-file-upload multiple concurrency="2"></wa-pcs-file-upload>`,
    );
    const firstGate = deferred<PcsUploadResult>();
    const secondGate = deferred<PcsUploadResult>();
    let secondProgress!: (loaded: number, total?: number) => void;
    el.transport = (file, _parts, ctx) => {
      if (file.name === 'small.bin') return firstGate.promise;
      secondProgress = ctx.progress;
      return secondGate.promise;
    };
    el.add([
      makeFile('small.bin', 'application/octet-stream', 'a'.repeat(1024)),
      makeFile('large.bin', 'application/octet-stream', 'b'.repeat(9216)),
    ]);
    el.start();
    await waitUntil(() => secondProgress !== undefined);
    await el.updateComplete;
    expect(progressOf(el, 'total')).to.equal(0);
    firstGate.resolve({ status: 200 });
    await waitUntil(() => el.items[0].status === 'completed');
    await el.updateComplete;
    expect(progressOf(el, 'total')).to.equal(10);
    secondProgress(4608, 9216);
    await nextFrame();
    await el.updateComplete;
    expect(progressOf(el, 'total')).to.equal(55);
    secondGate.resolve({ status: 200 });
    await waitUntil(() => el.items[1].status === 'completed');
    await el.updateComplete;
    expect(progressOf(el, 'total')).to.equal(100);
  });

  it('applies idle-timeout only to the built-in XHR transport', async () => {
    const clock = sinon.useFakeTimers();
    try {
      const el = await clientFixture<WaPcsFileUpload>(
        html`<wa-pcs-file-upload action="/upload" idle-timeout="500"></wa-pcs-file-upload>`,
      );
      const errorPromise = oneEvent(el, 'wa-pcs-upload-error');
      el.add([makeFile('a.txt')]);
      el.start();
      await Promise.resolve();
      await clock.tickAsync(500);
      const failed = await errorPromise;
      expect(failed.detail.error.code).to.equal('timeout');
      await el.updateComplete;
      expect(el.shadowRoot!.querySelector('[part~="error"]')!.textContent).to.include('timed out');

      const custom = await clientFixture<WaPcsFileUpload>(
        html`<wa-pcs-file-upload idle-timeout="500"></wa-pcs-file-upload>`,
      );
      const gate = deferred<PcsUploadResult>();
      custom.transport = () => gate.promise;
      const completePromise = oneEvent(custom, 'wa-pcs-upload-complete');
      custom.add([makeFile('b.txt')]);
      custom.start();
      await Promise.resolve();
      await clock.tickAsync(5000);
      gate.resolve({ status: 200 });
      const completed = await completePromise;
      expect(completed.detail.result).to.deep.equal({ status: 200 });
      expect(el.idleTimeout).to.equal(500);
    } finally {
      clock.restore();
    }
  });

  it('clears the total and result when a transport rejects with AbortError', async () => {
    const el = await clientFixture<WaPcsFileUpload>(html`<wa-pcs-file-upload></wa-pcs-file-upload>`);
    el.transport = async (_file, _parts, ctx) => {
      ctx.progress(4, 10);
      throw new DOMException('aborted', 'AbortError');
    };
    const cancelPromise = oneEvent(el, 'wa-pcs-upload-cancel');
    el.add([makeFile('a.txt', 'text/plain', '0123456789')]);
    el.start();
    await cancelPromise;
    await el.updateComplete;
    expect(el.items[0]).to.include({ status: 'canceled', loaded: 0 });
    expect(el.items[0].total).to.equal(undefined);
    expect(el.items[0].result).to.equal(undefined);
  });

  it('resets progress on retry after a partial transfer and exposes stale-free descriptions', async () => {
    const el = await clientFixture<WaPcsFileUpload>(html`<wa-pcs-file-upload></wa-pcs-file-upload>`);
    const gates = [deferred<PcsUploadResult>(), deferred<PcsUploadResult>()];
    const attempts: number[] = [];
    el.transport = (_file, _parts, ctx) => {
      attempts.push(ctx.attempt);
      if (ctx.attempt === 1) {
        ctx.progress(5, 10);
        return Promise.reject(new PcsUploadError('network'));
      }
      return gates[1].promise;
    };
    const errorPromise = oneEvent(el, 'wa-pcs-upload-error');
    el.add([makeFile('a.txt', 'text/plain', '0123456789')]);
    el.start();
    await errorPromise;
    expect(el.items[0].loaded).to.equal(5);
    el.retry();
    await waitUntil(() => attempts.length === 2);
    expect(el.items[0]).to.include({ status: 'transferring', attempt: 2, loaded: 0 });
    expect(el.items[0].total).to.equal(10);
    gates[1].resolve({ status: 200 });
    await waitUntil(() => el.items[0].status === 'completed');
    expect(el.items[0]).to.include({ loaded: 10, total: 10 });
  });
});
