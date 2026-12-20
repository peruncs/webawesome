import { expect } from '@open-wc/testing';
import type { PcsUploadItem, PcsUploadPrepare, PcsUploadTransport } from '../../utilities/pcs-upload.js';
import { aggregateProgress, itemProgress, UploadQueue, type UploadQueueEvent } from './upload-queue.js';

const file = (name: string, size = 4) => new File([new Uint8Array(size)], name);
const settle = () => new Promise(resolve => setTimeout(resolve, 0));

function setup(options: { concurrency?: number; prepare?: PcsUploadPrepare; transport?: PcsUploadTransport } = {}) {
  const events: string[] = [];
  const calls: { name: string; attempt: number; signal: AbortSignal; resolve: (status: number) => void }[] = [];
  const state = { ready: true, onEvent: (_event: UploadQueueEvent) => {} };
  const transport: PcsUploadTransport = (source, _parts, ctx) =>
    new Promise(resolve => {
      calls.push({
        name: source.name,
        attempt: ctx.attempt,
        signal: ctx.signal,
        resolve: status => resolve({ status }),
      });
    });
  const queue: UploadQueue = new UploadQueue({
    ready: () => state.ready,
    concurrency: () => options.concurrency ?? 2,
    hooks: () => ({ prepare: options.prepare, transport: options.transport ?? transport }),
    changed: () => {},
    listed: () => {},
    emit: event => {
      events.push(`${event.type}:${event.item.file.name}:${event.item.attempt}`);
      state.onEvent(event);
    },
  });
  const statuses = () => queue.items.map(item => item.status);

  return { queue, events, calls, state, statuses };
}

describe('UploadQueue', () => {
  it('replaces frozen snapshots on every change and keeps them between changes', () => {
    const { queue } = setup();
    const [id] = queue.add([file('a')]);
    const before = queue.items;

    expect(queue.items).to.equal(before);
    expect(Object.isFrozen(before) && Object.isFrozen(before[0])).to.equal(true);
    queue.cancel(id);
    expect(before[0].status).to.equal('queued');
    expect(queue.items[0].status).to.equal('canceled');
  });

  it('calls the transport once per attempt number', async () => {
    const { queue, calls, events } = setup();
    const [id] = queue.add([file('a')]);
    queue.start(id);
    queue.start(id);
    queue.pump();
    await settle();
    queue.interrupt();
    queue.start(id);
    queue.pump();
    await settle();
    expect(calls.map(call => call.attempt)).to.deep.equal([1]);

    queue.retry(id);
    await settle();
    calls[0].resolve(200);
    await settle();
    expect(calls.map(call => call.attempt)).to.deep.equal([1, 2]);
    expect(queue.items[0].status).to.equal('transferring');
    calls[1].resolve(200);
    await settle();
    expect(events).to.deep.equal(['start:a:1', 'cancel:a:1', 'retry:a:2', 'start:a:2', 'complete:a:2']);
  });

  it('holds requested work until the host is ready', async () => {
    const { queue, calls, state, statuses } = setup();
    state.ready = false;
    queue.add([file('a')]);
    queue.start();
    await settle();
    expect(statuses()).to.deep.equal(['queued']);

    state.ready = true;
    queue.pump();
    await settle();
    expect(calls).to.have.lengthOf(1);
  });

  it('interrupts active items and leaves waiting items queued but not requested', async () => {
    const { queue, calls, statuses } = setup({ concurrency: 1 });
    queue.add([file('a'), file('b')]);
    queue.start();
    await settle();
    queue.interrupt();
    queue.pump();
    await settle();
    expect(calls[0].signal.aborted).to.equal(true);
    expect(statuses()).to.deep.equal(['canceled', 'queued']);
    expect(calls).to.have.lengthOf(1);
  });

  it('never runs more items than allowed when listeners re-enter the queue', async () => {
    const { queue, state, calls } = setup({ concurrency: 1 });
    queue.add([file('a'), file('b'), file('c')]);
    state.onEvent = event => {
      if (event.type === 'start' && event.item.file.name === 'a') {
        queue.cancel(event.item.id);
      }
    };
    queue.start();
    await settle();
    expect(calls.map(call => call.name)).to.deep.equal(['b']);
  });

  it('keeps a retry that an abort listener requests during a cancel', async () => {
    const { queue, calls, events } = setup();
    const [id] = queue.add([file('a')]);
    queue.start();
    await settle();
    calls[0].signal.addEventListener('abort', () => queue.retry(id));
    queue.cancel();
    await settle();
    expect(calls.map(call => call.attempt)).to.deep.equal([1, 2]);
    expect(calls[1].signal.aborted).to.equal(false);
    expect(events).to.include('cancel:a:1');
  });

  it('shows the progress of the whole queue, which does not fall when the next file starts', async () => {
    const seen: number[] = [];
    const { queue, calls } = setup({ concurrency: 1 });
    const note = () => seen.push(aggregateProgress(queue.items)!);
    queue.add([file('a', 10), file('b', 30), file('c', 60)]);
    expect(aggregateProgress(queue.items), 'before any work').to.equal(null);
    queue.start();

    for (let index = 0; index < 3; index += 1) {
      note();
      await settle();
      note();
      calls[index].resolve(200);
      await settle();
    }

    note();
    expect(seen).to.deep.equal([0, 0, 10, 10, 40, 40, 100]);
  });

  it('counts each state of an item in the aggregate progress', () => {
    const item = (status: PcsUploadItem['status'], loaded: number, total?: number, size = 10): PcsUploadItem => ({
      id: 'x',
      file: file('x', size),
      attempt: 1,
      status,
      loaded,
      total,
    });
    const percent = (...items: PcsUploadItem[]) => aggregateProgress(items);

    expect(percent(item('queued', 0), item('failed', 3, 10))).to.equal(null);
    expect(percent(item('completed', 10, 10), item('transferring', 30, 90)), 'sizes differ').to.equal(40);
    expect(percent(item('completed', 10, 10), item('queued', 0, undefined, 30)), 'waiting').to.equal(25);
    expect(percent(item('completed', 2, 2), item('queued', 0, undefined, 6)), 'prepared smaller').to.equal(25);
    expect(percent(item('completed', 10, 10), item('canceled', 0), item('failed', 5, 10))).to.equal(100);
    expect(percent(item('completed', 999, 999), item('queued', 0, undefined, 1)), 'not complete').to.equal(99);
    expect(percent(item('transferring', 5)), 'unknown total').to.equal(50);
    expect(percent(item('transferring', 10, 10)), 'sent, but not accepted yet').to.equal(99);
    expect(percent(item('transferring', 25)), 'more bytes than the file has').to.equal(99);
    expect(itemProgress(item('transferring', 10, 10)).percent).to.equal(99);
    expect(percent(item('completed', 0, 0, 0)), 'empty file').to.equal(100);
    expect(itemProgress(item('transferring', 5)).indeterminate).to.equal(true);
    expect(itemProgress(item('transferring', 0, 0)).percent).to.equal(0);
  });
});
