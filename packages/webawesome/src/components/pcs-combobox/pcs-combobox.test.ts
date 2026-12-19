// Tests assert localized labels and sample names.
// cspell:disable

import { aTimeout, expect } from '@open-wc/testing';
import { html } from 'lit';
import { fixtures } from '../../internal/test/fixture.js';
import { runFormControlBaseTests } from '../../internal/test/form-control-base-tests.js';
import { serialize } from '../../utilities/form.js';
import type WaPcsCombobox from './pcs-combobox.js';

const settle = async (el: HTMLElement) => {
  await (el as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete;
  await aTimeout(10);
};

const inputOf = (el: WaPcsCombobox) => el.shadowRoot!.querySelector<HTMLInputElement>('input')!;
const listboxOf = (el: WaPcsCombobox) => el.shadowRoot!.querySelector<HTMLElement>('[part="listbox"]')!;

const open = async (el: WaPcsCombobox) => {
  el.focus();
  await settle(el);
};

const typeQuery = async (el: WaPcsCombobox, text: string) => {
  const input = inputOf(el);
  input.value = text;
  input.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true }));
  await settle(el);
};

const pressKey = async (el: WaPcsCombobox, key: string) => {
  const input = inputOf(el);
  const normalizedKey = key === 'Space' ? ' ' : key;
  input.dispatchEvent(
    new KeyboardEvent('keydown', { key: normalizedKey, bubbles: true, composed: true, cancelable: true }),
  );
  await settle(el);
};

const clickOption = async (el: WaPcsCombobox, value: string) => {
  const option = el.querySelector<HTMLOptionElement>(`option[value="${value}"]`)!;
  option.click();
  await settle(el);
};

const collectEvents = (el: HTMLElement, names: string[]) => {
  const events: string[] = [];
  const handler = (event: Event) => events.push(event.type);
  names.forEach(name => el.addEventListener(name, handler));
  return {
    events,
    stop: () => names.forEach(name => el.removeEventListener(name, handler)),
  };
};

describe('<wa-pcs-combobox>', () => {
  runFormControlBaseTests('wa-pcs-combobox');

  for (const fixture of fixtures) {
    describe(`with "${fixture.type}" rendering`, () => {
      it('passes accessibility checks', async () => {
        const el = await fixture<WaPcsCombobox>(html`
          <wa-pcs-combobox label="Country" hint="Pick one">
            <option value="BG">Bulgaria</option>
            <option value="US">United States</option>
          </wa-pcs-combobox>
        `);
        await expect(el).to.be.accessible();
      });

      it('uses the value attribute as the single default and reset value', async () => {
        const form = await fixture<HTMLFormElement>(html`
          <form>
            <wa-pcs-combobox name="country" value="BG">
              <option value="BG">Bulgaria</option>
              <option value="US">United States</option>
            </wa-pcs-combobox>
          </form>
        `);
        const el = form.querySelector<WaPcsCombobox>('wa-pcs-combobox')!;
        await settle(el);

        expect(el.value).to.equal('BG');
        expect(inputOf(el).value).to.equal('Bulgaria');
        expect(serialize(form).country).to.equal('BG');

        el.value = 'US';
        await settle(el);
        expect(serialize(form).country).to.equal('US');

        form.reset();
        await settle(el);
        expect(el.value).to.equal('BG');
        expect(serialize(form).country).to.equal('BG');
      });

      it('uses <option selected> when the value attribute is omitted', async () => {
        const el = await fixture<WaPcsCombobox>(html`
          <wa-pcs-combobox label="Country">
            <option value="BG">Bulgaria</option>
            <option value="US" selected>United States</option>
          </wa-pcs-combobox>
        `);
        await settle(el);

        expect(el.value).to.equal('US');
        expect(inputOf(el).value).to.equal('United States');
      });

      it('emits one input then change per user selection and no wa-clear', async () => {
        const el = await fixture<WaPcsCombobox>(html`
          <wa-pcs-combobox label="Country">
            <option value="BG">Bulgaria</option>
            <option value="US">United States</option>
          </wa-pcs-combobox>
        `);
        await settle(el);
        await open(el);

        const tracker = collectEvents(el, ['input', 'change', 'wa-clear']);
        await clickOption(el, 'US');
        tracker.stop();

        expect(tracker.events).to.deep.equal(['input', 'change']);
        expect(el.value).to.equal('US');
        expect(inputOf(el).value).to.equal('United States');
        expect(el.open).to.equal(false);
      });

      it('does not emit events for programmatic value changes', async () => {
        const el = await fixture<WaPcsCombobox>(html`
          <wa-pcs-combobox label="Country">
            <option value="BG">Bulgaria</option>
            <option value="US">United States</option>
          </wa-pcs-combobox>
        `);
        await settle(el);

        const tracker = collectEvents(el, ['input', 'change', 'wa-clear']);
        el.value = 'US';
        await settle(el);
        el.value = null;
        await settle(el);
        tracker.stop();

        expect(tracker.events).to.deep.equal([]);
      });

      it('submits repeated values in multiple mode and preserves commas and spaces', async () => {
        const form = await fixture<HTMLFormElement>(html`
          <form>
            <wa-pcs-combobox name="tags" multiple label="Tags">
              <option value="a,b">A, B</option>
              <option value="with space">With space</option>
              <option value="c">C</option>
            </wa-pcs-combobox>
          </form>
        `);
        const el = form.querySelector<WaPcsCombobox>('wa-pcs-combobox')!;
        await settle(el);

        el.value = ['a,b', 'with space'];
        await settle(el);

        const data = new FormData(form);
        expect(data.getAll('tags')).to.deep.equal(['a,b', 'with space']);
      });

      it('uses <option selected> as multiple defaults and ignores the value attribute', async () => {
        const el = await fixture<WaPcsCombobox>(html`
          <wa-pcs-combobox multiple value="c" label="Tags">
            <option value="a" selected>A</option>
            <option value="b" selected>B</option>
            <option value="c">C</option>
          </wa-pcs-combobox>
        `);
        await settle(el);

        expect(el.value).to.deep.equal(['a', 'b']);

        el.value = [];
        await settle(el);
        expect(el.value).to.deep.equal([]);
        expect(el.querySelectorAll('[aria-selected="true"]').length).to.equal(0);
      });

      it('supports keyboard navigation, Enter selection, Escape and focus return', async () => {
        const el = await fixture<WaPcsCombobox>(html`
          <wa-pcs-combobox label="Country">
            <option value="BG">Bulgaria</option>
            <option value="US">United States</option>
            <option value="FR">France</option>
          </wa-pcs-combobox>
        `);
        await settle(el);
        await open(el);

        expect(el.open).to.equal(true);
        expect(el.querySelector('[data-pcs-current]')?.getAttribute('value')).to.equal('BG');
        await pressKey(el, 'ArrowDown');
        expect(listboxOf(el).querySelector('slot')).to.not.equal(null);
        expect(el.querySelector('[data-pcs-current]')?.getAttribute('value')).to.equal('US');

        await pressKey(el, 'Enter');
        expect(el.value).to.equal('US');
        expect(el.open).to.equal(false);

        await open(el);
        await pressKey(el, 'Escape');
        expect(el.open).to.equal(false);
        expect(el.shadowRoot!.activeElement?.localName ?? document.activeElement?.localName).to.not.equal(undefined);
        expect(el.shadowRoot!.querySelector('input')).to.equal(el.shadowRoot!.activeElement);
      });

      it('toggles tags with Space and removes the last tag with Backspace', async () => {
        const el = await fixture<WaPcsCombobox>(html`
          <wa-pcs-combobox multiple label="Tags">
            <option value="a">Alpha</option>
            <option value="b">Beta</option>
          </wa-pcs-combobox>
        `);
        await settle(el);
        await open(el);

        await pressKey(el, 'Space');
        expect(el.value).to.deep.equal(['a']);

        await typeQuery(el, '');
        await pressKey(el, 'ArrowDown');
        await pressKey(el, 'Space');
        expect(el.value).to.deep.equal(['a', 'b']);

        await typeQuery(el, '');
        const tracker = collectEvents(el, ['input', 'change', 'wa-clear']);
        inputOf(el).value = '';
        await pressKey(el, 'Backspace');
        tracker.stop();

        expect(el.value).to.deep.equal(['a']);
        expect(tracker.events).to.deep.equal(['input', 'change']);
      });

      it('removes a tag from its button without emitting wa-clear', async () => {
        const el = await fixture<WaPcsCombobox>(html`
          <wa-pcs-combobox multiple label="Tags">
            <option value="a" selected>Alpha</option>
            <option value="b" selected>Beta</option>
          </wa-pcs-combobox>
        `);
        await settle(el);
        expect(el.value).to.deep.equal(['a', 'b']);

        const tracker = collectEvents(el, ['input', 'change', 'wa-clear']);
        el.shadowRoot!.querySelector<HTMLButtonElement>('.tag-remove')!.click();
        await settle(el);
        tracker.stop();

        expect(el.value).to.deep.equal(['b']);
        expect(tracker.events).to.deep.equal(['input', 'change']);
      });

      it('limits visible tags with max-options-visible and falls back to 3', async () => {
        const el = await fixture<WaPcsCombobox>(html`
          <wa-pcs-combobox multiple label="Tags">
            <option value="a" selected>A</option>
            <option value="b" selected>B</option>
            <option value="c" selected>C</option>
            <option value="d" selected>D</option>
          </wa-pcs-combobox>
        `);
        await settle(el);

        expect(el.shadowRoot!.querySelectorAll('.tag:not(.tag-overflow)').length).to.equal(3);
        expect(el.shadowRoot!.querySelector('.tag-overflow')?.textContent).to.equal('+1');

        el.setAttribute('max-options-visible', '0');
        await settle(el);
        expect(el.shadowRoot!.querySelectorAll('.tag:not(.tag-overflow)').length).to.equal(4);
        expect(el.shadowRoot!.querySelector('.tag-overflow')).to.equal(null);

        el.setAttribute('max-options-visible', 'not-a-number');
        await settle(el);
        expect(el.shadowRoot!.querySelectorAll('.tag:not(.tag-overflow)').length).to.equal(3);
        expect(el.shadowRoot!.querySelector('.tag-overflow')?.textContent).to.equal('+1');
      });

      it('filters options with data-pcs-filtered without clobbering author hidden', async () => {
        const el = await fixture<WaPcsCombobox>(html`
          <wa-pcs-combobox label="Country">
            <option value="BG">Bulgaria</option>
            <option value="US">United States</option>
            <option value="FR" hidden>France</option>
          </wa-pcs-combobox>
        `);
        await settle(el);
        await open(el);
        await typeQuery(el, 'uni');

        const bg = el.querySelector<HTMLOptionElement>('option[value="BG"]')!;
        const us = el.querySelector<HTMLOptionElement>('option[value="US"]')!;
        const fr = el.querySelector<HTMLOptionElement>('option[value="FR"]')!;

        expect(bg.hasAttribute('data-pcs-filtered')).to.equal(true);
        expect(us.hasAttribute('data-pcs-filtered')).to.equal(false);
        expect(fr.hasAttribute('hidden')).to.equal(true);
        expect(fr.hasAttribute('data-pcs-filtered')).to.equal(true);
        expect(el.shadowRoot!.querySelector('[part="no-results"]')).to.equal(null);

        await typeQuery(el, 'zzz');
        expect(el.shadowRoot!.querySelector('[part="no-results"]')?.textContent).to.include('No matching results');
      });

      it('supports a custom filter function', async () => {
        const el = await fixture<WaPcsCombobox>(html`
          <wa-pcs-combobox label="Country">
            <option value="BG">Bulgaria</option>
            <option value="BE">Belgium</option>
            <option value="US">United States</option>
          </wa-pcs-combobox>
        `);
        await settle(el);
        el.filter = option => option.value.startsWith('B');
        await settle(el);
        await open(el);
        await typeQuery(el, 'be');

        expect(el.querySelector('option[value="BG"]')!.hasAttribute('data-pcs-filtered')).to.equal(false);
        expect(el.querySelector('option[value="BE"]')!.hasAttribute('data-pcs-filtered')).to.equal(false);
        expect(el.querySelector('option[value="US"]')!.hasAttribute('data-pcs-filtered')).to.equal(true);
      });

      it('opens and closes with wa-show and wa-hide events', async () => {
        const el = await fixture<WaPcsCombobox>(html`
          <wa-pcs-combobox label="Country">
            <option value="BG">Bulgaria</option>
          </wa-pcs-combobox>
        `);
        await settle(el);

        const tracker = collectEvents(el, ['wa-show', 'wa-hide']);
        await el.show();
        await settle(el);
        expect(el.open).to.equal(true);
        await el.hide();
        await settle(el);
        tracker.stop();

        expect(el.open).to.equal(false);
        expect(tracker.events).to.deep.equal(['wa-show', 'wa-hide']);
      });

      it('creates an option with allow-create unless wa-create is canceled', async () => {
        const el = await fixture<WaPcsCombobox>(html`
          <wa-pcs-combobox label="Country" allow-create>
            <option value="BG">Bulgaria</option>
          </wa-pcs-combobox>
        `);
        await settle(el);
        await open(el);
        await typeQuery(el, 'Newland');
        expect(el.shadowRoot!.querySelector('[part="create-option"]')?.textContent).to.include('Newland');

        const canceled = (event: Event) => event.preventDefault();
        el.addEventListener('wa-create', canceled, { once: true });
        await pressKey(el, 'Enter');
        expect(el.querySelector('option[value="Newland"]')).to.equal(null);
        expect(el.value).to.equal(null);

        let detail: unknown = null;
        el.addEventListener(
          'wa-create',
          (event: Event) => {
            detail = (event as CustomEvent).detail;
          },
          { once: true },
        );

        const tracker = collectEvents(el, ['input', 'change']);
        await pressKey(el, 'Enter');
        await settle(el);
        tracker.stop();

        expect(detail).to.deep.equal({ inputValue: 'Newland' });
        expect(el.querySelector('option[value="Newland"]')?.textContent).to.equal('Newland');
        expect(el.value).to.equal('Newland');
        expect(tracker.events).to.deep.equal(['input', 'change']);
      });

      it('commits custom values with allow-custom-value without wa-create', async () => {
        const el = await fixture<WaPcsCombobox>(html`
          <wa-pcs-combobox label="Country" allow-custom-value>
            <option value="BG">Bulgaria</option>
          </wa-pcs-combobox>
        `);
        await settle(el);
        await open(el);
        await typeQuery(el, 'Atlantis');

        let created = false;
        el.addEventListener('wa-create', () => (created = true));
        const tracker = collectEvents(el, ['input', 'change']);
        await pressKey(el, 'Enter');
        await settle(el);
        tracker.stop();

        expect(created).to.equal(false);
        expect(el.value).to.equal('Atlantis');
        expect(el.querySelector('option[value="Atlantis"]')).to.equal(null);
        expect(tracker.events).to.deep.equal(['input', 'change']);
      });

      it('clears with the clear button and emits wa-clear without detail', async () => {
        const el = await fixture<WaPcsCombobox>(html`
          <wa-pcs-combobox label="Country" value="BG" with-clear>
            <option value="BG">Bulgaria</option>
            <option value="US">United States</option>
          </wa-pcs-combobox>
        `);
        await settle(el);

        const clearButton = el.shadowRoot!.querySelector<HTMLButtonElement>('[part="clear-button"]')!;
        expect(clearButton).to.not.equal(null);

        let clearDetail: unknown = 'unset';
        el.addEventListener('wa-clear', (event: Event) => {
          clearDetail = (event as CustomEvent).detail;
        });

        const tracker = collectEvents(el, ['wa-clear', 'input', 'change']);
        clearButton.click();
        await settle(el);
        tracker.stop();

        expect(el.value).to.equal(null);
        expect(clearDetail).to.equal(undefined);
        expect(tracker.events).to.deep.equal(['wa-clear', 'input', 'change']);
      });

      it('validates required with localized messages in Bulgarian', async () => {
        const form = await fixture<HTMLFormElement>(html`
          <form>
            <wa-pcs-combobox name="country" required lang="bg" label="Държава">
              <option value="BG">България</option>
            </wa-pcs-combobox>
          </form>
        `);
        const el = form.querySelector<WaPcsCombobox>('wa-pcs-combobox')!;
        await settle(el);

        expect(el.checkValidity()).to.equal(false);
        expect(el.validity.valueMissing).to.equal(true);
        expect(el.validationMessage).to.equal('Моля, изберете опция.');

        el.value = 'BG';
        await settle(el);
        expect(el.checkValidity()).to.equal(true);

        await open(el);
        await typeQuery(el, 'zzz');
        expect(el.shadowRoot!.querySelector('[part="no-results"]')?.textContent).to.equal('Няма намерени резултати');
      });

      it('applies label overrides and ignores invalid labels', async () => {
        const el = await fixture<WaPcsCombobox>(html`
          <wa-pcs-combobox label="Country" required labels='{"required":"Pick one","unknown":"x"}'>
            <option value="BG">Bulgaria</option>
          </wa-pcs-combobox>
        `);
        await settle(el);
        expect(el.validationMessage).to.equal('Pick one');

        el.setAttribute('labels', '{not json');
        await settle(el);
        expect(el.validationMessage).to.equal('Please select an option.');

        el.labels = { required: 'Choose something' } as never;
        await settle(el);
        expect(el.validationMessage).to.equal('Choose something');

        el.removeAttribute('labels');
        el.labels = null as never;
        await settle(el);
        expect(el.validationMessage).to.equal('Please select an option.');
      });

      it('tracks replaced options and keeps programmatic values', async () => {
        const el = await fixture<WaPcsCombobox>(html`
          <wa-pcs-combobox label="Country" value="US">
            <option value="BG">Bulgaria</option>
          </wa-pcs-combobox>
        `);
        await settle(el);
        expect(el.value).to.equal('US');

        el.innerHTML = '<option value="US">United States</option><option value="FR">France</option>';
        await settle(el);
        await aTimeout(10);

        expect(el.querySelector('option[value="US"]')!.getAttribute('aria-selected')).to.equal('true');
        expect(el.value).to.equal('US');
        expect(inputOf(el).value).to.equal('United States');
      });

      it('supports options added after upgrade and pre-upgrade property assignment', async () => {
        const el = document.createElement('wa-pcs-combobox') as WaPcsCombobox;
        (el as unknown as { value: string }).value = 'FR';
        el.innerHTML = '<option value="BG">Bulgaria</option>';
        document.body.appendChild(el);
        await settle(el);

        const fr = document.createElement('option');
        fr.value = 'FR';
        fr.textContent = 'France';
        el.appendChild(fr);
        await settle(el);
        await aTimeout(10);

        expect(el.value).to.equal('FR');
        expect(fr.getAttribute('aria-selected')).to.equal('true');
        el.remove();
      });

      it('respects disabled and ignores interaction', async () => {
        const el = await fixture<WaPcsCombobox>(html`
          <wa-pcs-combobox label="Country" disabled value="BG">
            <option value="BG">Bulgaria</option>
            <option value="US">United States</option>
          </wa-pcs-combobox>
        `);
        await settle(el);
        el.focus();
        await settle(el);

        expect(el.open).to.equal(false);
        expect(inputOf(el).disabled).to.equal(true);
      });
    });
  }
});
