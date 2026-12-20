// Tests assert localized labels and sample names.
// cspell:disable

import { expect, oneEvent } from '@open-wc/testing';
import { html } from 'lit';
import { fixtures } from '../../internal/test/fixture.js';
import { runFormControlBaseTests } from '../../internal/test/form-control-base-tests.js';
import type WaPcsFileInput from './pcs-file-input.js';

const makeFile = (name: string, type = 'text/plain', content = 'hello') => new File([content], name, { type });

function selectNative(el: WaPcsFileInput, files: File[]) {
  const input = el.shadowRoot!.querySelector<HTMLInputElement>('input[type="file"]')!;
  const transfer = new DataTransfer();
  for (const file of files) {
    transfer.items.add(file);
  }
  input.files = transfer.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

function dropFiles(el: WaPcsFileInput, files: File[]) {
  const dropzone = el.shadowRoot!.querySelector<HTMLElement>('[part~="dropzone"]')!;
  const transfer = new DataTransfer();
  for (const file of files) {
    transfer.items.add(file);
  }
  for (const type of ['dragenter', 'dragover', 'drop']) {
    dropzone.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: transfer }));
  }
}

function dropzoneOf(el: WaPcsFileInput) {
  return el.shadowRoot!.querySelector<HTMLElement>('[part~="dropzone"]')!;
}

describe('<wa-pcs-file-input>', () => {
  runFormControlBaseTests('wa-pcs-file-input');

  for (const fixture of fixtures) {
    describe(`with "${fixture.type}" rendering`, () => {
      it('passes accessibility tests', async () => {
        const el = await fixture<WaPcsFileInput>(
          html`<wa-pcs-file-input label="Documents" hint="PDF or images"></wa-pcs-file-input>`,
        );

        await expect(el).to.be.accessible();
      });

      it('passes accessibility tests with a selection and an error note', async () => {
        const el = await fixture<WaPcsFileInput>(
          html`<wa-pcs-file-input label="Documents" accept="image/*" with-clear></wa-pcs-file-input>`,
        );
        selectNative(el, [makeFile('notes.txt')]);
        await el.updateComplete;

        await expect(el).to.be.accessible();
      });

      it('renders the label, hint, drop target and hidden native input without a name', async () => {
        const el = await fixture<WaPcsFileInput>(
          html`<wa-pcs-file-input label="Documents" hint="Helpful text"></wa-pcs-file-input>`,
        );
        const label = el.shadowRoot!.querySelector('[part~="form-control-label"]')!;
        const hint = el.shadowRoot!.querySelector('[part~="hint"]')!;
        const dropzone = dropzoneOf(el);
        const native = el.shadowRoot!.querySelector<HTMLInputElement>('input[type="file"]')!;

        expect(label.textContent).to.include('Documents');
        expect(hint.textContent).to.include('Helpful text');
        expect(dropzone).to.exist;
        expect(el.shadowRoot!.querySelector('[part~="button"]')).to.exist;
        expect(el.shadowRoot!.querySelector('[part~="summary"]')).to.exist;
        expect(el.shadowRoot!.querySelector('[part~="error"]')).to.exist;
        expect(native.hasAttribute('name')).to.equal(false);
        expect(el.files).to.have.lengthOf(0);
      });

      it('uses the multiple and accept attributes on the native input', async () => {
        const el = await fixture<WaPcsFileInput>(
          html`<wa-pcs-file-input multiple accept="image/*,.pdf"></wa-pcs-file-input>`,
        );
        const native = el.shadowRoot!.querySelector<HTMLInputElement>('input[type="file"]')!;

        expect(native.multiple).to.equal(true);
        expect(native.accept).to.equal('image/*,.pdf');
      });

      it('accepts files from the native picker and emits input then change', async () => {
        const el = await fixture<WaPcsFileInput>(html`<wa-pcs-file-input label="Docs"></wa-pcs-file-input>`);
        await el.updateComplete;
        const events: string[] = [];
        const inputEvent = oneEvent(el, 'input');
        const changeEvent = oneEvent(el, 'change');
        el.addEventListener('input', () => events.push('input'));
        el.addEventListener('change', () => events.push('change'));

        const first = makeFile('first.txt');
        selectNative(el, [first]);
        await inputEvent;
        await changeEvent;

        expect(events).to.deep.equal(['input', 'change']);
        expect(el.files).to.have.lengthOf(1);
        expect(el.files[0]).to.equal(first);
        expect(el.shadowRoot!.querySelector('[part~="summary"]')!.textContent).to.include('first.txt');
        expect(el.shadowRoot!.querySelector<HTMLInputElement>('input[type="file"]')!.value).to.equal('');
      });

      it('uses the internal capacity and getCapacity properties without attributes and evaluates live capacity', async () => {
        const el = await fixture<WaPcsFileInput>(html`<wa-pcs-file-input multiple max-files="0"></wa-pcs-file-input>`);
        await el.updateComplete;
        expect(el.hasAttribute('capacity')).to.equal(false);
        expect(el.hasAttribute('get-capacity')).to.equal(false);

        let remaining = 1;
        let calls = 0;
        el.getCapacity = () => {
          calls++;
          return remaining;
        };
        const good = makeFile('one.txt');
        const extra = makeFile('extra.txt');
        const rejectedPromise = oneEvent(el, 'wa-pcs-file-reject');
        dropFiles(el, [good, extra]);
        const rejected = await rejectedPromise;
        expect(el.files).to.deep.equal([good]);
        expect(rejected.detail.rejected).to.have.lengthOf(1);
        expect(rejected.detail.rejected[0].file).to.equal(extra);
        expect(rejected.detail.rejected[0].reason).to.equal('count');
        expect(calls).to.equal(1);

        remaining = 0;
        const fullRejectedPromise = oneEvent(el, 'wa-pcs-file-reject');
        selectNative(el, [makeFile('full.txt')]);
        const fullRejected = await fullRejectedPromise;
        expect(fullRejected.detail.rejected[0].reason).to.equal('count');
        expect(el.files).to.deep.equal([good]);
        expect(calls).to.equal(2);

        const explicitZero = await fixture<WaPcsFileInput>(
          html`<wa-pcs-file-input multiple capacity="2" get-capacity="ignored"></wa-pcs-file-input>`,
        );
        explicitZero.capacity = 0;
        await explicitZero.updateComplete;
        const zeroRejectedPromise = oneEvent(explicitZero, 'wa-pcs-file-reject');
        selectNative(explicitZero, [makeFile('zero.txt')]);
        const zeroRejected = await zeroRejectedPromise;
        expect(zeroRejected.detail.rejected[0].reason).to.equal('count');
        expect(explicitZero.files).to.have.lengthOf(0);
        expect(explicitZero.capacity).to.equal(0);
        expect(explicitZero.getCapacity).to.equal(undefined);
      });

      it('replaces the selection on each accepted pick', async () => {
        const el = await fixture<WaPcsFileInput>(html`<wa-pcs-file-input></wa-pcs-file-input>`);
        const first = makeFile('first.txt');
        const second = makeFile('second.txt');

        selectNative(el, [first]);
        await el.updateComplete;
        selectNative(el, [second]);
        await el.updateComplete;

        expect(el.files).to.deep.equal([second]);
        expect(el.shadowRoot!.querySelector('[part~="summary"]')!.textContent).to.include('second.txt');
      });

      it('accepts dropped files with the same validation and emits input then change', async () => {
        const el = await fixture<WaPcsFileInput>(html`<wa-pcs-file-input label="Docs"></wa-pcs-file-input>`);
        const events: string[] = [];
        el.addEventListener('input', () => events.push('input'));
        el.addEventListener('change', () => events.push('change'));
        const dropped = [makeFile('a.txt'), makeFile('b.txt')];

        dropFiles(el, dropped);
        await el.updateComplete;

        expect(el.files).to.have.lengthOf(1);
        expect(el.files[0].name).to.equal('a.txt');
        expect(events).to.deep.equal(['input', 'change']);
      });

      it('accepts multiple dropped files up to max-files and emits one reject event for the overflow', async () => {
        const el = await fixture<WaPcsFileInput>(html`<wa-pcs-file-input multiple max-files="2"></wa-pcs-file-input>`);
        const events: string[] = [];
        el.addEventListener('change', () => events.push('change'));
        const rejectedPromise = oneEvent(el, 'wa-pcs-file-reject');
        const files = [makeFile('a.txt'), makeFile('b.txt'), makeFile('c.txt')];

        dropFiles(el, files);
        const rejected = await rejectedPromise;
        await el.updateComplete;

        expect(el.files.map(file => file.name)).to.deep.equal(['a.txt', 'b.txt']);
        expect(events).to.have.lengthOf(1);
        expect(rejected.detail.rejected).to.have.lengthOf(1);
        expect(rejected.detail.rejected[0].file.name).to.equal('c.txt');
        expect(rejected.detail.rejected[0].reason).to.equal('count');
      });

      it('rejects files by type and size for both picker and drop, preserving the previous selection', async () => {
        const el = await fixture<WaPcsFileInput>(
          html`<wa-pcs-file-input multiple accept="image/*" max-file-size="8"></wa-pcs-file-input>`,
        );
        const good = makeFile('good.png', 'image/png', '1234');
        selectNative(el, [good]);
        await el.updateComplete;
        let commits = 0;
        el.addEventListener('change', () => commits++);

        const rejectedPromise = oneEvent(el, 'wa-pcs-file-reject');
        dropFiles(el, [makeFile('note.txt', 'text/plain', 'abc'), makeFile('big.png', 'image/png', '123456789')]);
        const rejected = await rejectedPromise;

        expect(el.files).to.deep.equal([good]);
        expect(commits).to.equal(0);
        expect(rejected.detail.rejected.map((entry: { reason: string }) => entry.reason)).to.deep.equal([
          'type',
          'size',
        ]);
        await el.updateComplete;
        const error = el.shadowRoot!.querySelector<HTMLElement>('[part~="error"]')!;
        expect(error.hidden).to.equal(false);
        expect(error.textContent).to.include('not allowed');
        expect(error.textContent).to.include('too large');
        expect(el.shadowRoot!.querySelector('[role="status"]')!.textContent).to.include('too large');
      });

      it('accepts valid files in a partially valid batch and still reports the rejected ones', async () => {
        const el = await fixture<WaPcsFileInput>(
          html`<wa-pcs-file-input multiple accept="image/*"></wa-pcs-file-input>`,
        );
        const rejectedPromise = oneEvent(el, 'wa-pcs-file-reject');
        const png = makeFile('ok.png', 'image/png');
        const text = makeFile('no.txt', 'text/plain');

        dropFiles(el, [text, png]);
        const rejected = await rejectedPromise;

        expect(el.files).to.deep.equal([png]);
        expect(rejected.detail.rejected.map((entry: { file: File }) => entry.file.name)).to.deep.equal(['no.txt']);
        await el.updateComplete;
        expect(el.shadowRoot!.querySelector<HTMLElement>('[part~="error"]')!.hidden).to.equal(false);
      });

      it('replaces the selection when a later valid file is selected and clears the rejection note', async () => {
        const el = await fixture<WaPcsFileInput>(html`<wa-pcs-file-input accept="image/*"></wa-pcs-file-input>`);
        dropFiles(el, [makeFile('bad.txt', 'text/plain')]);
        await el.updateComplete;
        expect(el.shadowRoot!.querySelector<HTMLElement>('[part~="error"]')!.hidden).to.equal(false);

        const good = makeFile('good.png', 'image/png');
        dropFiles(el, [good]);
        await el.updateComplete;

        expect(el.files).to.deep.equal([good]);
        expect(el.shadowRoot!.querySelector<HTMLElement>('[part~="error"]')!.hidden).to.equal(true);
      });

      it('allows duplicate names and same-file reselection (fires change each time)', async () => {
        const el = await fixture<WaPcsFileInput>(
          html`<wa-pcs-file-input multiple accept="image/*"></wa-pcs-file-input>`,
        );
        const duplicateA = makeFile('same.png', 'image/png');
        const duplicateB = makeFile('same.png', 'image/png');
        let changes = 0;
        el.addEventListener('change', () => changes++);

        dropFiles(el, [duplicateA, duplicateB]);
        await el.updateComplete;
        expect(el.files).to.have.lengthOf(2);
        expect(changes).to.equal(1);

        selectNative(el, [duplicateA]);
        await el.updateComplete;
        selectNative(el, [duplicateA]);
        await el.updateComplete;
        expect(changes).to.equal(3);
      });

      it('shows the clear button only with with-clear, and clearing emits wa-clear, input, change', async () => {
        const el = await fixture<WaPcsFileInput>(html`<wa-pcs-file-input label="Docs" with-clear></wa-pcs-file-input>`);
        expect(el.shadowRoot!.querySelector('[part~="clear-button"]')).to.equal(null);

        selectNative(el, [makeFile('a.txt')]);
        await el.updateComplete;
        const clear = el.shadowRoot!.querySelector<HTMLButtonElement>('[part~="clear-button"]')!;
        expect(clear).to.exist;

        const order: string[] = [];
        el.addEventListener('wa-clear', event => order.push(`wa-clear:${String((event as CustomEvent).detail)}`));
        el.addEventListener('input', () => order.push('input'));
        el.addEventListener('change', () => order.push('change'));

        clear.click();
        await oneEvent(el, 'change');
        await el.updateComplete;

        expect(el.files).to.have.lengthOf(0);
        expect(order).to.deep.equal(['wa-clear:undefined', 'input', 'change']);
        expect(el.shadowRoot!.querySelector('[part~="clear-button"]')).to.equal(null);
      });

      it('clear() is silent and form reset clears silently', async () => {
        const form = await fixture<HTMLFormElement>(html`<form></form>`);
        const el = document.createElement('wa-pcs-file-input') as WaPcsFileInput;
        el.setAttribute('name', 'docs');
        form.append(el);
        await el.updateComplete;
        selectNative(el, [makeFile('a.txt')]);
        await el.updateComplete;
        let events = 0;
        for (const type of ['input', 'change', 'wa-clear']) {
          el.addEventListener(type, () => events++);
        }

        el.clear();
        await el.updateComplete;

        expect(el.files).to.have.lengthOf(0);
        expect(events).to.equal(0);

        selectNative(el, [makeFile('b.txt')]);
        await el.updateComplete;
        events = 0;
        form.reset();
        await el.updateComplete;
        await new Promise(resolve => setTimeout(resolve, 0));

        expect(el.files).to.have.lengthOf(0);
        expect(events).to.equal(0);
      });

      it('submits repeated named File entries in multiple mode and one File in single mode', async () => {
        const form = await fixture<HTMLFormElement>(html`<form></form>`);
        const multiple = document.createElement('wa-pcs-file-input') as WaPcsFileInput;
        multiple.setAttribute('name', 'docs');
        multiple.setAttribute('multiple', '');
        form.append(multiple);
        await multiple.updateComplete;
        const a = makeFile('a.txt', 'text/plain', 'alpha');
        const b = makeFile('b.txt', 'text/plain', 'beta');
        selectNative(multiple, [a, b]);
        await multiple.updateComplete;

        let data = new FormData(form);
        expect(data.getAll('docs')).to.have.lengthOf(2);
        expect((data.getAll('docs')[0] as File).name).to.equal('a.txt');
        expect((data.getAll('docs')[1] as File).name).to.equal('b.txt');

        multiple.remove();
        const single = document.createElement('wa-pcs-file-input') as WaPcsFileInput;
        single.setAttribute('name', 'cover');
        form.append(single);
        await single.updateComplete;
        const cover = makeFile('cover.png', 'image/png');
        selectNative(single, [cover]);
        await single.updateComplete;

        data = new FormData(form);
        expect(data.get('cover')).to.be.instanceOf(File);
        expect((data.get('cover') as File).name).to.equal('cover.png');
        expect(data.getAll('docs')).to.have.lengthOf(0);
      });

      it('is invalid when required and empty, with a localized message', async () => {
        const el = await fixture<WaPcsFileInput>(
          html`<wa-pcs-file-input required lang="bg" label="Документи"></wa-pcs-file-input>`,
        );

        expect(el.validity.valueMissing).to.equal(true);
        expect(el.validationMessage).to.equal('Моля, изберете опция.');

        selectNative(el, [makeFile('a.txt')]);
        await el.updateComplete;

        expect(el.validity.valid).to.equal(true);
      });

      it('ignores picker and drop input while disabled', async () => {
        const el = await fixture<WaPcsFileInput>(html`<wa-pcs-file-input disabled with-clear></wa-pcs-file-input>`);
        let events = 0;
        el.addEventListener('change', () => events++);

        selectNative(el, [makeFile('a.txt')]);
        dropFiles(el, [makeFile('b.txt')]);
        await el.updateComplete;

        expect(el.files).to.have.lengthOf(0);
        expect(events).to.equal(0);
        expect(el.shadowRoot!.querySelector<HTMLButtonElement>('[part~="button"]')!.disabled).to.equal(true);
      });

      it('supports keyboard focus on the browse button and programmatic focus()/blur()', async () => {
        const el = await fixture<WaPcsFileInput>(html`<wa-pcs-file-input label="Docs"></wa-pcs-file-input>`);
        const button = el.shadowRoot!.querySelector<HTMLButtonElement>('[part~="button"]')!;

        el.focus();
        expect(el.shadowRoot!.activeElement).to.equal(button);

        el.blur();
        expect(el.shadowRoot!.activeElement).to.be.null;
      });

      it('applies labels overrides from the attribute and ignores invalid JSON', async () => {
        const el = await fixture<WaPcsFileInput>(
          html`<wa-pcs-file-input
            labels=${JSON.stringify({ chooseFiles: 'Add files', dropFileHere: 'Drop here', bogus: 1 })}
          ></wa-pcs-file-input>`,
        );
        expect(el.shadowRoot!.querySelector('[part~="button"]')!.textContent!.trim()).to.equal('Add files');
        expect(el.shadowRoot!.querySelector('.drop-text')!.textContent!.trim()).to.equal('Drop here');

        el.setAttribute('labels', '{not json');
        await el.updateComplete;
        expect(el.shadowRoot!.querySelector('[part~="button"]')!.textContent!.trim()).to.equal('Choose files');
        expect(el.labels).to.deep.equal({});

        el.labels = { unknown: 'x', chooseFiles: 'Pick' } as never;
        await el.updateComplete;
        expect(el.labels).to.deep.equal({ chooseFiles: 'Pick' });
      });

      it('renders the default dropzone slot content when a custom dropzone is slotted', async () => {
        const el = await fixture<WaPcsFileInput>(
          html`<wa-pcs-file-input label="Docs">
            <span slot="dropzone" class="custom-drop">Custom drop zone</span>
          </wa-pcs-file-input>`,
        );
        const custom = el.querySelector('.custom-drop')!;

        expect(custom.assignedSlot).to.not.equal(null);
      });
    });
  }
});
