// Tests assert localized labels and sample names.
// cspell:disable

import { expect, oneEvent } from '@open-wc/testing';
import { html } from 'lit';
import { waitForComponent } from '../../../../../peruncs/test/component-loaded.js';
import { fixtures } from '../../internal/test/fixture.js';
import { runFormControlBaseTests } from '../../internal/test/form-control-base-tests.js';
import type WaButton from '../button/button.js';
import type WaPcsFileInput from './pcs-file-input.js';

const makeFile = (name: string, type = 'text/plain', content = 'hello') => new File([content], name, { type });

function selectNative(el: WaPcsFileInput, files: File[]) {
  const input = el.shadowRoot!.querySelector<HTMLInputElement>('input[type="file"]')!;
  const transfer = new DataTransfer();
  for (const file of files) {
    transfer.items.add(file);
  }
  input.files = transfer.files;
  input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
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

waitForComponent('wa-pcs-file-input');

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

      it('emits one input/change pair and exposes FormData synchronously to listeners', async () => {
        const form = await fixture<HTMLFormElement>(html`
          <form>
            <wa-pcs-file-input name="docs" label="Docs"></wa-pcs-file-input>
          </form>
        `);
        const el = form.querySelector<WaPcsFileInput>('wa-pcs-file-input')!;
        await el.updateComplete;
        const order: string[] = [];
        const filesSeenInListeners: string[] = [];
        el.addEventListener('input', event => {
          order.push('input');
          filesSeenInListeners.push(...new FormData(form).getAll('docs').map(entry => (entry as File).name));
          expect((event as InputEvent).composed).to.equal(true);
        });
        el.addEventListener('change', () => {
          order.push('change');
          filesSeenInListeners.push(...new FormData(form).getAll('docs').map(entry => (entry as File).name));
        });
        const file = makeFile('picked.txt', 'text/plain', 'native');

        selectNative(el, [file]);
        await el.updateComplete;

        expect(order).to.deep.equal(['input', 'change']);
        expect(filesSeenInListeners).to.deep.equal(['picked.txt', 'picked.txt']);
        expect(el.files).to.deep.equal([file]);
        expect(el.shadowRoot!.querySelector('[part~="summary"]')!.textContent).to.equal('picked.txt');
        // An empty native input reports the same file again.
        expect(el.shadowRoot!.querySelector<HTMLInputElement>('input[type="file"]')!.value).to.equal('');
      });

      it('shows slotted label and hint content', async () => {
        const el = await fixture<WaPcsFileInput>(
          html`<wa-pcs-file-input with-label with-hint>
            <span slot="label">Slotted label</span>
            <span slot="hint">Slotted hint</span>
          </wa-pcs-file-input>`,
        );
        const visible = (part: string) => getComputedStyle(el.shadowRoot!.querySelector(`[part~="${part}"]`)!).display;

        expect(visible('form-control-label')).to.not.equal('none');
        expect(visible('hint')).to.not.equal('none');
        expect(dropzoneOf(el).getAttribute('aria-labelledby')).to.equal('label');
      });

      it('refuses a drop on a disabled control without leaving the page', async () => {
        const el = await fixture<WaPcsFileInput>(html`<wa-pcs-file-input disabled></wa-pcs-file-input>`);

        for (const type of ['dragover', 'drop']) {
          const event = new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: new DataTransfer() });
          dropzoneOf(el).dispatchEvent(event);
          expect(event.defaultPrevented, type).to.equal(true);
        }

        await el.updateComplete;
        expect(dropzoneOf(el).classList.contains('dragging')).to.equal(false);
      });

      it('exposes one frozen selection snapshot from files and value', async () => {
        const form = await fixture<HTMLFormElement>(html`<form></form>`);
        const el = document.createElement('wa-pcs-file-input') as WaPcsFileInput;
        el.required = true;
        el.accept = '.pdf';
        el.name = 'docs';
        form.append(el);
        await el.updateComplete;
        const selected = makeFile('doc.pdf', 'application/pdf');
        selectNative(el, [selected]);
        await el.updateComplete;

        const snapshot = el.files;
        expect(Object.isFrozen(snapshot)).to.equal(true);
        expect(el.value).to.equal(snapshot);
        expect(el.files).to.equal(snapshot);
        expect(() => (snapshot as File[]).push(makeFile('injected.png', 'image/png'))).to.throw(TypeError);
        expect(el.files).to.deep.equal([selected]);
        expect(el.validity.valid).to.equal(true);
        expect(new FormData(form).getAll('docs').map(entry => (entry as File).name)).to.deep.equal(['doc.pdf']);

        el.clear();
        await el.updateComplete;
        expect(el.files).to.have.lengthOf(0);
        expect(Object.isFrozen(el.files)).to.equal(true);
        expect(el.value).to.equal(el.files);
      });

      it('rebuilds form submission when name changes and truncates when multiple is removed', async () => {
        const form = await fixture<HTMLFormElement>(html`<form></form>`);
        const el = document.createElement('wa-pcs-file-input') as WaPcsFileInput;
        el.name = 'docs';
        el.multiple = true;
        form.append(el);
        await el.updateComplete;
        selectNative(el, [makeFile('a.txt'), makeFile('b.txt')]);
        await el.updateComplete;

        let data = new FormData(form);
        expect(data.getAll('docs').map(entry => (entry as File).name)).to.deep.equal(['a.txt', 'b.txt']);

        el.name = 'renamed';
        await el.updateComplete;
        data = new FormData(form);
        expect(data.getAll('docs')).to.have.lengthOf(0);
        expect(data.getAll('renamed').map(entry => (entry as File).name)).to.deep.equal(['a.txt', 'b.txt']);

        el.multiple = false;
        await el.updateComplete;
        expect(el.files.map(file => file.name)).to.deep.equal(['a.txt']);
        data = new FormData(form);
        expect(data.getAll('renamed').map(entry => (entry as File).name)).to.deep.equal(['a.txt']);

        el.removeAttribute('name');
        await el.updateComplete;
        expect(new FormData(form).has('renamed')).to.equal(false);
      });

      it('hands raw files to a selection handler and stays empty and silent', async () => {
        const el = await fixture<WaPcsFileInput>(html`<wa-pcs-file-input accept="image/*"></wa-pcs-file-input>`);
        const received: string[][] = [];
        el.selectionHandler = files => received.push(files.map(file => file.name));
        let events = 0;
        for (const type of ['input', 'change', 'wa-pcs-file-reject']) {
          el.addEventListener(type, () => events++);
        }

        selectNative(el, [makeFile('a.txt')]);
        dropFiles(el, [makeFile('b.png', 'image/png'), makeFile('c.png', 'image/png')]);
        await el.updateComplete;

        expect(received).to.deep.equal([['a.txt'], ['b.png', 'c.png']]);
        expect(el.files).to.have.lengthOf(0);
        expect(events).to.equal(0);
      });

      it('commits the selection and form data before a reject listener runs', async () => {
        const form = await fixture<HTMLFormElement>(html`
          <form>
            <wa-pcs-file-input name="docs" required multiple accept="image/*"></wa-pcs-file-input>
          </form>
        `);
        const el = form.querySelector<WaPcsFileInput>('wa-pcs-file-input')!;
        await el.updateComplete;
        selectNative(el, [makeFile('old.png', 'image/png')]);
        const names = () => new FormData(form).getAll('docs').map(entry => (entry as File).name);
        let seen: unknown;
        el.addEventListener(
          'wa-pcs-file-reject',
          () => (seen = { files: el.files.map(file => file.name), form: names(), valid: el.validity.valid }),
          { once: true },
        );
        dropFiles(el, [makeFile('no.txt'), makeFile('new.png', 'image/png')]);
        expect(seen).to.deep.equal({ files: ['new.png'], form: ['new.png'], valid: true });

        // A listener that clears the selection wins, and the cleared selection is not announced as a user change.
        let changes = 0;
        el.addEventListener('change', () => changes++);
        el.addEventListener('wa-pcs-file-reject', () => el.clear(), { once: true });
        dropFiles(el, [makeFile('no.txt'), makeFile('gone.png', 'image/png')]);
        expect(el.files).to.have.lengthOf(0);
        expect(names()).to.deep.equal([]);
        expect(changes).to.equal(0);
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
        expect([...document.querySelectorAll('[role="log"]')].map(log => log.textContent).join()).to.include(
          'too large',
        );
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
        const clear = el.shadowRoot!.querySelector<WaButton>('[part~="clear-button"]')!;
        expect(clear).to.exist;

        const order: string[] = [];
        el.addEventListener('wa-clear', event => order.push(`wa-clear:${String((event as CustomEvent).detail)}`));
        el.addEventListener('input', () => order.push('input'));
        el.addEventListener('change', () => order.push('change'));

        clear.click();
        await el.updateComplete;

        expect(el.files).to.have.lengthOf(0);
        expect(order).to.deep.equal(['wa-clear:undefined', 'input', 'change']);
        expect(el.shadowRoot!.querySelector('[part~="clear-button"]')).to.equal(null);
        expect(el.shadowRoot!.activeElement).to.equal(el.shadowRoot!.querySelector('[part~="button"]'));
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

      it('shows the localized required error only after interaction', async () => {
        const el = await fixture<WaPcsFileInput>(
          html`<wa-pcs-file-input required lang="bg" label="Документи"></wa-pcs-file-input>`,
        );
        const error = el.shadowRoot!.querySelector<HTMLElement>('[part~="error"]')!;

        expect(el.validity.valueMissing).to.equal(true);
        expect(el.validationMessage).to.equal('Моля, изберете опция.');
        expect(error.hidden).to.equal(true);

        el.reportValidity();
        await el.updateComplete;
        expect(error.hidden).to.equal(false);
        expect(error.textContent).to.include('Моля, изберете опция.');

        selectNative(el, [makeFile('a.txt')]);
        await el.updateComplete;
        expect(el.validity.valid).to.equal(true);
        expect(error.hidden).to.equal(true);
      });

      it('shows a custom error from setCustomValidity()', async () => {
        const el = await fixture<WaPcsFileInput>(html`<wa-pcs-file-input label="Docs"></wa-pcs-file-input>`);
        el.setCustomValidity('Scan failed.');
        el.reportValidity();
        await el.updateComplete;

        expect(el.shadowRoot!.querySelector('[part~="error"]')!.textContent).to.include('Scan failed.');
      });

      it('restores files from the form state', async () => {
        const el = await fixture<WaPcsFileInput>(html`<wa-pcs-file-input name="docs" multiple></wa-pcs-file-input>`);
        const state = new FormData();
        state.append('docs', makeFile('a.txt'));
        state.append('docs', makeFile('b.txt'));
        el.formStateRestoreCallback(state);
        expect(el.files.map(file => file.name)).to.deep.equal(['a.txt', 'b.txt']);

        el.formStateRestoreCallback(makeFile('c.txt'));
        expect(el.files.map(file => file.name)).to.deep.equal(['c.txt']);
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
        expect(el.shadowRoot!.querySelector<WaButton>('[part~="button"]')!.disabled).to.equal(true);
      });

      it('supports keyboard focus on the browse button and programmatic focus()/blur()', async () => {
        const el = await fixture<WaPcsFileInput>(html`<wa-pcs-file-input label="Docs"></wa-pcs-file-input>`);
        const button = el.shadowRoot!.querySelector<WaButton>('[part~="button"]')!;

        el.focus();
        expect(el.shadowRoot!.activeElement).to.equal(button);

        el.blur();
        expect(el.shadowRoot!.activeElement).to.be.null;
      });

      it('restores a file that belongs to another window', async () => {
        const el = await fixture<WaPcsFileInput>(html`<wa-pcs-file-input name="doc"></wa-pcs-file-input>`);
        const frame = document.createElement('iframe');
        document.body.append(frame);
        const foreign = new (frame.contentWindow as unknown as typeof globalThis).File(['x'], 'frame.txt');
        el.formStateRestoreCallback(foreign);
        frame.remove();
        expect(el.files.map(file => file.name)).to.deep.equal(['frame.txt']);
        el.formStateRestoreCallback('text');
        expect(el.files).to.have.lengthOf(0);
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

      it('opens the picker from custom dropzone content but not from nested interactive controls', async () => {
        const el = await fixture<WaPcsFileInput>(
          html`<wa-pcs-file-input label="Docs">
            <span slot="dropzone" class="custom-drop">
              Custom drop zone <button type="button" class="custom-action">Info</button>
              <wa-button type="button" class="wa-action">Info</wa-button>
              <span data-no-pick><button type="button" class="no-pick-child">Info</button></span>
            </span>
          </wa-pcs-file-input>`,
        );
        await el.updateComplete;
        const native = el.shadowRoot!.querySelector<HTMLInputElement>('input[type="file"]')!;
        let picks = 0;
        native.click = () => picks++;

        el.querySelector<HTMLButtonElement>('.custom-action')!.click();
        expect(picks).to.equal(0);
        el.querySelector<HTMLElement>('.wa-action')!.click();
        expect(picks).to.equal(0);
        el.querySelector<HTMLButtonElement>('.no-pick-child')!.click();
        expect(picks).to.equal(0);
        el.querySelector<HTMLElement>('.custom-drop')!.click();
        expect(picks).to.equal(1);
      });

      it('opens the picker from the default dropzone inside a wrapping uploader', async () => {
        const wrapper = await fixture<HTMLElement>(html`
          <wa-pcs-file-upload>
            <wa-pcs-file-input label="Docs"></wa-pcs-file-input>
          </wa-pcs-file-upload>
        `);
        const el = wrapper.querySelector('wa-pcs-file-input') as WaPcsFileInput;
        await el.updateComplete;
        const native = el.shadowRoot!.querySelector<HTMLInputElement>('input[type="file"]')!;
        let picks = 0;
        native.click = () => picks++;

        el.shadowRoot!.querySelector<HTMLElement>('.drop-text')!.click();
        expect(picks).to.equal(1);
        dropzoneOf(el).click();
        expect(picks).to.equal(2);
      });

      it('names the clear button through its icon', async () => {
        const el = await fixture<WaPcsFileInput>(html`<wa-pcs-file-input label="Docs" with-clear></wa-pcs-file-input>`);
        selectNative(el, [makeFile('a.txt')]);
        await el.updateComplete;
        const clear = el.shadowRoot!.querySelector('[part~="clear-button"]')!;
        expect(clear.querySelector('wa-icon')!.label).to.equal('Clear entry');
      });
    });
  }
});
