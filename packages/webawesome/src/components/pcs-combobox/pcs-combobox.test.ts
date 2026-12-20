// Tests assert localized labels and sample names.
// cspell:disable

import { aTimeout, expect, oneEvent, waitUntil } from '@open-wc/testing';
import { resetMouse, sendKeys } from '@web/test-runner-commands';
import { html } from 'lit';
import { waitForComponent } from '../../../../../peruncs/test/component-loaded.js';
import { clientFixture, fixtures } from '../../internal/test/fixture.js';
import { runFormControlBaseTests } from '../../internal/test/form-control-base-tests.js';
import { clickOnElement } from '../../internal/test/pointer-utilities.js';
import { serialize } from '../../utilities/form.js';
import type WaDialog from '../dialog/dialog.js';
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

waitForComponent('wa-pcs-combobox');

describe('<wa-pcs-combobox>', function () {
  this.timeout(15000);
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

      it('references the active option with ariaActiveDescendantElement across the shadow boundary', async () => {
        const el = await fixture<WaPcsCombobox>(html`
          <wa-pcs-combobox label="Country">
            <option value="BG">Bulgaria</option>
            <option value="US">United States</option>
          </wa-pcs-combobox>
        `);
        await settle(el);
        const input = inputOf(el);
        const reference = input as HTMLInputElement & { ariaActiveDescendantElement?: Element | null };
        await open(el);
        await pressKey(el, 'ArrowDown');
        const active = el.querySelector<HTMLOptionElement>('option[value="US"]')!;
        expect(active.hasAttribute('data-pcs-current')).to.equal(true);

        if ('ariaActiveDescendantElement' in HTMLInputElement.prototype) {
          expect(reference.ariaActiveDescendantElement).to.equal(active);
        } else {
          expect(input.hasAttribute('aria-activedescendant')).to.equal(false);
        }

        await pressKey(el, 'Escape');
        expect(el.open).to.equal(false);

        if ('ariaActiveDescendantElement' in HTMLInputElement.prototype) {
          expect(reference.ariaActiveDescendantElement).to.equal(null);
        }
      });

      it('cooperates with a parent dialog through the shared dismissible stack', async () => {
        const dialog = await fixture<WaDialog>(html`
          <wa-dialog label="Nested dialog">
            <wa-pcs-combobox label="Country">
              <option value="BG">Bulgaria</option>
            </wa-pcs-combobox>
          </wa-dialog>
        `);
        await dialog.updateComplete;
        // The popup must not open during the animation: WebKit then reports a ResizeObserver loop, as for wa-select.
        const shown = oneEvent(dialog, 'wa-after-show');
        dialog.open = true;
        await shown;
        const el = dialog.querySelector('wa-pcs-combobox') as WaPcsCombobox;
        await settle(el);
        await open(el);
        expect(el.open).to.equal(true);

        inputOf(el).dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true, cancelable: true }),
        );
        await settle(el);
        expect(el.open).to.equal(false);
        expect(dialog.open).to.equal(true);

        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
        await waitUntil(() => !dialog.open, 'dialog did not close on second Escape', { timeout: 3000 });
      });

      it('toggles tags with Enter and removes the last tag with Backspace', async () => {
        const el = await fixture<WaPcsCombobox>(html`
          <wa-pcs-combobox multiple label="Tags">
            <option value="a">Alpha</option>
            <option value="b">Beta</option>
          </wa-pcs-combobox>
        `);
        await settle(el);
        await open(el);

        await pressKey(el, 'Enter');
        expect(el.value).to.deep.equal(['a']);

        await typeQuery(el, '');
        await pressKey(el, 'ArrowDown');
        await pressKey(el, 'Enter');
        expect(el.value).to.deep.equal(['a', 'b']);

        await typeQuery(el, '');
        const tracker = collectEvents(el, ['input', 'change', 'wa-clear']);
        inputOf(el).value = '';
        await pressKey(el, 'Backspace');
        tracker.stop();

        expect(el.value).to.deep.equal(['a']);
        expect(tracker.events).to.deep.equal(['input', 'change']);
      });

      it('keeps Space as text so multiword labels can be searched, pasted and created', async () => {
        const el = await fixture<WaPcsCombobox>(html`
          <wa-pcs-combobox multiple allow-create label="Cities">
            <option value="or">New Orleans</option>
            <option value="ny">New York</option>
          </wa-pcs-combobox>
        `);
        await settle(el);
        await open(el);

        await typeQuery(el, 'New');
        const space = new KeyboardEvent('keydown', { key: ' ', bubbles: true, composed: true, cancelable: true });
        inputOf(el).dispatchEvent(space);
        await settle(el);
        expect(space.defaultPrevented).to.equal(false);
        expect(el.value).to.deep.equal([]);

        await typeQuery(el, 'New Y');
        await pressKey(el, 'Enter');
        expect(el.value).to.deep.equal(['ny']);

        // Pasted text arrives as one input event.
        await typeQuery(el, '  New Orleans ');
        await pressKey(el, 'Enter');
        expect(el.value).to.deep.equal(['ny', 'or']);

        await typeQuery(el, 'San Francisco');
        await pressKey(el, 'Enter');
        expect(el.value).to.deep.equal(['ny', 'or', 'San Francisco']);
      });

      it('treats an option with an empty value as the placeholder of a required field, however it is chosen', async () => {
        const form = await fixture<HTMLFormElement>(html`
          <form>
            <wa-pcs-combobox name="country" required with-clear label="Country">
              <option value="" selected>Choose a country</option>
              <option value="BG">Bulgaria</option>
            </wa-pcs-combobox>
          </form>
        `);
        const el = form.querySelector<WaPcsCombobox>('wa-pcs-combobox')!;
        const clearButton = () => el.shadowRoot!.querySelector<HTMLElement>('[part="clear-button"]');
        const expectPlaceholder = async (how: string) => {
          expect([el.value, el.validity.valueMissing, new FormData(form).getAll('country')], how).to.deep.equal([
            '',
            true,
            [''],
          ]);
          await settle(el);
          expect(inputOf(el).value, how).to.equal('Choose a country');
          expect(clearButton(), how).to.equal(null);
        };
        const choose = async () => {
          el.value = 'BG';
          expect(el.validity.valid).to.equal(true);
          await settle(el);
        };

        await settle(el);
        await expectPlaceholder('initially');
        await choose();
        el.value = '';
        await expectPlaceholder('by a script');
        await choose();
        await open(el);
        await clickOption(el, '');
        await expectPlaceholder('by the user');
        await choose();
        clearButton()!.click();
        await expectPlaceholder('by the clear button');
        await choose();
        form.reset();
        await expectPlaceholder('by a reset');
        await choose();
        el.formStateRestoreCallback('', 'restore');
        await expectPlaceholder('by a restored form');
        el.setAttribute('value', '');
        form.reset();
        await settle(el);
        await expectPlaceholder('by the attribute');

        // Without such an option an empty string is no value, and nothing is submitted.
        el.querySelector('option')!.remove();
        el.value = '';
        expect([el.value, el.validity.valueMissing, new FormData(form).getAll('country')]).to.deep.equal([
          null,
          true,
          [],
        ]);
      });

      it('counts a value once, for the first of several options that have it', async () => {
        const form = await fixture<HTMLFormElement>(html`
          <form>
            <wa-pcs-combobox multiple name="country" label="Country">
              <option value="X" selected>First</option>
              <option value="X" selected>Second</option>
              <option value="Y">Third</option>
            </wa-pcs-combobox>
          </form>
        `);
        const el = form.querySelector<WaPcsCombobox>('wa-pcs-combobox')!;
        const options = [...el.querySelectorAll('option')];
        const state = () => [el.value, new FormData(form).getAll('country'), options.map(option => option.selected)];
        const first = [['X'], ['X'], [true, false, false]];
        await settle(el);
        expect(state(), 'declared').to.deep.equal(first);
        el.value = el.value;
        expect(state(), 'assigned').to.deep.equal(first);
        form.reset();
        await settle(el);
        expect(state(), 'reset').to.deep.equal(first);

        el.value = [];
        await open(el);
        expect(getComputedStyle(options[1]).display, 'the second one is not shown').to.equal('none');
        options[1].click();
        await settle(el);
        expect(state(), 'second one clicked').to.deep.equal([[], [], [false, false, false]]);
        await pressKey(el, 'ArrowDown');
        await pressKey(el, 'Enter');
        expect(el.value, 'the row after the first one').to.deep.equal(['Y']);

        el.value = ['X'];
        el.multiple = false;
        await settle(el);
        expect(state(), 'single').to.deep.equal(['X', ['X'], [true, false, false]]);
        expect(inputOf(el).value).to.equal('First');
      });

      it('never chooses a disabled option through another one with the same value or through typed text', async () => {
        const form = await fixture<HTMLFormElement>(html`
          <form>
            <wa-pcs-combobox name="country" label="Country" allow-create allow-custom-value>
              <option value="X" disabled>Unavailable</option>
              <option value="X" selected>Available</option>
            </wa-pcs-combobox>
          </form>
        `);
        const el = form.querySelector<WaPcsCombobox>('wa-pcs-combobox')!;
        const state = () => [el.value, new FormData(form).has('country'), el.querySelectorAll('option').length];
        await settle(el);
        expect(state(), 'declared').to.deep.equal([null, false, 2]);
        await open(el);

        for (const text of ['', 'avail', 'X']) {
          await typeQuery(el, text);
          expect(el.querySelector('[data-pcs-current]'), text).to.equal(null);

          if (text !== 'avail') {
            await pressKey(el, 'Enter');
            expect(state(), `typed "${text}"`).to.deep.equal([null, false, 2]);
          }
        }

        await typeQuery(el, 'New');
        await pressKey(el, 'Enter');
        expect(state(), 'created').to.deep.equal(['New', true, 3]);
      });

      it('filters again only when the text or the options changed', async () => {
        const el = await fixture<WaPcsCombobox>(html`<wa-pcs-combobox label="Number"></wa-pcs-combobox>`);
        el.append(...Array.from({ length: 1000 }, (_, index) => new Option(`Number ${index}`, String(index))));
        let calls = 0;
        el.filter = option => {
          calls += 1;
          return option.value !== '0';
        };
        await settle(el);
        await open(el);
        await typeQuery(el, 'number');
        expect(calls).to.equal(1000);

        await pressKey(el, 'ArrowDown');
        await pressKey(el, 'End');
        expect(calls, 'after moving').to.equal(1000);
        expect([...el.querySelectorAll('[data-pcs-current]')].map(option => option.textContent)).to.deep.equal([
          'Number 999',
        ]);
        expect(el.querySelectorAll('[data-pcs-filtered]')).to.have.lengthOf(1);

        el.append(new Option('Number 1000', '1000'));
        await settle(el);
        expect(calls, 'after a new option').to.equal(2001);
      });

      it('leaves keys to the input method while text is being composed', async () => {
        const el = await fixture<WaPcsCombobox>(html`
          <wa-pcs-combobox multiple allow-create label="Cities">
            <option value="tokyo">東京</option>
            <option value="kyoto">京都</option>
          </wa-pcs-combobox>
        `);
        await settle(el);
        await open(el);
        const input = inputOf(el);
        const press = (key: string, init: KeyboardEventInit = {}) => {
          const event = new KeyboardEvent('keydown', { key, bubbles: true, composed: true, cancelable: true, ...init });
          input.dispatchEvent(event);
          return event.defaultPrevented;
        };
        const compose = async (type: string, data: string) => {
          input.dispatchEvent(new CompositionEvent(type, { data, bubbles: true, composed: true }));
          input.value = data;
          input.dispatchEvent(new InputEvent('input', { data, isComposing: true, bubbles: true, composed: true }));
          await settle(el);
        };

        await compose('compositionstart', '');
        await compose('compositionupdate', '京');
        expect(input.value).to.equal('京');

        for (const key of ['Enter', 'ArrowDown', 'Escape', 'Backspace', 'Tab']) {
          expect(press(key, { isComposing: true }), key).to.equal(false);
        }
        // Safari reports the confirming key after the composition ended, with the legacy code only.
        expect(press('Enter', { keyCode: 229 } as KeyboardEventInit)).to.equal(false);
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', isComposing: true, bubbles: true }));
        await settle(el);
        expect(el.open).to.equal(true);
        expect(el.value).to.deep.equal([]);

        await compose('compositionupdate', '京都');
        input.dispatchEvent(new CompositionEvent('compositionend', { data: '京都', bubbles: true, composed: true }));
        expect(press('Enter')).to.equal(true);
        await settle(el);
        expect(el.value).to.deep.equal(['kyoto']);
      });

      it('keeps the text that reopens a closed listbox', async () => {
        const el = await fixture<WaPcsCombobox>(html`
          <wa-pcs-combobox multiple label="Cities">
            <option value="ny">New York</option>
            <option value="bo">Boston</option>
          </wa-pcs-combobox>
        `);
        await settle(el);
        await open(el);
        await pressKey(el, 'Escape');
        expect(el.open).to.equal(false);

        await typeQuery(el, 'b');
        expect(el.open).to.equal(true);
        expect(inputOf(el).value).to.equal('b');
        expect(el.querySelector('option[value="ny"]')!.hasAttribute('data-pcs-filtered')).to.equal(true);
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

        const tracker = collectEvents(el, ['input', 'change', 'wa-clear', 'wa-remove']);
        el.shadowRoot!.querySelector('wa-tag')!
          .shadowRoot!.querySelector<HTMLElement>('[part~="remove-button"]')!
          .click();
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

        const tags = () => [...el.shadowRoot!.querySelectorAll('wa-tag')].map(tag => tag.textContent!.trim());
        expect(tags()).to.deep.equal(['A', 'B', 'C', '+1']);

        el.setAttribute('max-options-visible', '0');
        await settle(el);
        expect(tags()).to.deep.equal(['A', 'B', 'C', 'D']);

        el.setAttribute('max-options-visible', 'not-a-number');
        await settle(el);
        expect(tags()).to.deep.equal(['A', 'B', 'C', '+1']);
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

      it('supports open property and attribute transitions, cancellation and Escape', async () => {
        const el = await fixture<WaPcsCombobox>(html`
          <wa-pcs-combobox label="Country">
            <option value="BG">Bulgaria</option>
          </wa-pcs-combobox>
        `);
        await settle(el);
        const tracker = collectEvents(el, ['wa-show', 'wa-hide']);

        el.setAttribute('open', '');
        await settle(el);
        expect(el.open).to.equal(true);
        expect(el.hasAttribute('open')).to.equal(true);
        expect(el.shadowRoot!.querySelector('wa-popup')!.hasAttribute('active')).to.equal(true);

        el.removeAttribute('open');
        await settle(el);
        expect(el.open).to.equal(false);
        expect(el.hasAttribute('open')).to.equal(false);

        el.open = true;
        await settle(el);
        expect(el.hasAttribute('open')).to.equal(true);
        await pressKey(el, 'Escape');
        expect(el.open).to.equal(false);
        expect(el.hasAttribute('open')).to.equal(false);
        expect(tracker.events).to.deep.equal(['wa-show', 'wa-hide', 'wa-show', 'wa-hide']);

        let cancelShow = true;
        const cancelShowHandler = (event: Event) => {
          if (cancelShow) {
            event.preventDefault();
          }
        };
        let cancelHide = true;
        const cancelHideHandler = (event: Event) => {
          if (cancelHide) {
            event.preventDefault();
          }
        };
        el.addEventListener('wa-show', cancelShowHandler);
        el.addEventListener('wa-hide', cancelHideHandler);

        el.open = true;
        await settle(el);
        expect(el.open).to.equal(false);
        expect(el.hasAttribute('open')).to.equal(false);

        cancelShow = false;
        el.open = true;
        await settle(el);
        expect(el.open).to.equal(true);
        cancelHide = true;
        el.open = false;
        await settle(el);
        expect(el.open).to.equal(true);
        expect(el.hasAttribute('open')).to.equal(true);

        cancelHide = false;
        el.open = false;
        await settle(el);
        expect(el.open).to.equal(false);
        el.removeEventListener('wa-show', cancelShowHandler);
        el.removeEventListener('wa-hide', cancelHideHandler);
        tracker.stop();
      });

      it('keeps caret placement in an open input and resets an open listbox on reconnect', async () => {
        const wrapper = await fixture<HTMLElement>(html`
          <div>
            <wa-pcs-combobox label="Country" value="BG">
              <option value="BG">Bulgaria</option>
              <option value="US">United States</option>
            </wa-pcs-combobox>
          </div>
        `);
        const el = wrapper.querySelector<WaPcsCombobox>('wa-pcs-combobox')!;
        await settle(el);
        await open(el);
        const input = inputOf(el);
        const mouseDown = new MouseEvent('mousedown', { bubbles: true, composed: true, cancelable: true });
        input.dispatchEvent(mouseDown);
        expect(mouseDown.defaultPrevented).to.equal(false);
        expect(el.open).to.equal(true);

        el.remove();
        await settle(el);
        expect(el.open).to.equal(false);
        expect(el.hasAttribute('open')).to.equal(false);
        wrapper.append(el);
        await settle(el);
        await open(el);
        expect(el.open).to.equal(true);
        await pressKey(el, 'Escape');
        expect(el.open).to.equal(false);
      });

      it('restores form state, handles a disabled fieldset and keeps pre-connect multiple arrays', async () => {
        const form = await fixture<HTMLFormElement>(html`
          <form>
            <fieldset>
              <wa-pcs-combobox name="tags" label="Tags" multiple>
                <option value="a">A</option>
                <option value="b">B</option>
              </wa-pcs-combobox>
            </fieldset>
          </form>
        `);
        const fieldset = form.querySelector('fieldset')!;
        const el = form.querySelector<WaPcsCombobox>('wa-pcs-combobox')!;
        await settle(el);

        const data = new FormData();
        data.append('tags', 'a');
        data.append('tags', 'b');
        el.formStateRestoreCallback(data, 'restore');
        await settle(el);
        expect(el.value).to.deep.equal(['a', 'b']);
        expect(new FormData(form).getAll('tags')).to.deep.equal(['a', 'b']);

        fieldset.disabled = true;
        await settle(el);
        expect(el.matches(':disabled')).to.equal(true);
        expect(new FormData(form).getAll('tags')).to.deep.equal([]);
        el.focus();
        await settle(el);
        expect(el.open).to.equal(false);

        fieldset.disabled = false;
        await settle(el);
        expect(el.value).to.deep.equal(['a', 'b']);
        expect(new FormData(form).getAll('tags')).to.deep.equal(['a', 'b']);

        const preConnect = document.createElement('wa-pcs-combobox') as WaPcsCombobox;
        preConnect.multiple = true;
        (preConnect as unknown as { value: string[] }).value = ['x', 'y'];
        preConnect.innerHTML = '<option value="x">X</option><option value="y">Y</option>';
        document.body.append(preConnect);
        await settle(preConnect);
        expect(preConnect.value).to.deep.equal(['x', 'y']);
        preConnect.remove();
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

      it('reaches the create row with the keyboard while options still match', async () => {
        const el = await fixture<WaPcsCombobox>(html`
          <wa-pcs-combobox label="Country" allow-create>
            <option value="BG">Bulgaria</option>
            <option value="BE">Belgium</option>
          </wa-pcs-combobox>
        `);
        await settle(el);
        await open(el);
        await typeQuery(el, 'b');
        expect(el.querySelector('[data-pcs-current]')?.getAttribute('value')).to.equal('BG');

        await pressKey(el, 'ArrowUp');
        expect(el.querySelector('[data-pcs-current]')).to.equal(null);
        expect(inputOf(el).getAttribute('aria-activedescendant')).to.equal('create-option');
        await pressKey(el, 'ArrowDown');
        expect(el.querySelector('[data-pcs-current]')?.getAttribute('value')).to.equal('BG');
        expect(inputOf(el).getAttribute('aria-activedescendant')).to.not.equal('create-option');

        await pressKey(el, 'End');
        await pressKey(el, 'Enter');
        expect(el.value).to.equal('b');
        expect(el.querySelector('option[value="b"]')).to.exist;
      });

      it('updates the form value before the change event and stays silent when nothing changes', async () => {
        const form = await fixture<HTMLFormElement>(html`
          <form>
            <wa-pcs-combobox name="country" label="Country">
              <option value="BG">Bulgaria</option>
            </wa-pcs-combobox>
          </form>
        `);
        const el = form.querySelector<WaPcsCombobox>('wa-pcs-combobox')!;
        await settle(el);
        const seen: unknown[] = [];
        el.addEventListener('change', () => seen.push(new FormData(form).get('country')));

        for (let i = 0; i < 2; i++) {
          await open(el);
          await el.show();
          await clickOption(el, 'BG');
          expect(el.open).to.equal(false);
        }

        expect(seen).to.deep.equal(['BG'], 'choosing the same option again is not a change');
      });

      it('ignores disabled options for pointer and keyboard', async () => {
        const el = await fixture<WaPcsCombobox>(html`
          <wa-pcs-combobox label="Country">
            <option value="BG" disabled>Bulgaria</option>
            <option value="US">United States</option>
          </wa-pcs-combobox>
        `);
        await settle(el);
        await open(el);

        expect(el.querySelector('[data-pcs-current]')?.getAttribute('value')).to.equal('US');
        await clickOption(el, 'BG');
        expect(el.value).to.equal(null);
        expect(el.open).to.equal(true);
      });

      it('drops typed text that was not committed when focus leaves', async () => {
        const el = await fixture<WaPcsCombobox>(html`
          <wa-pcs-combobox label="Country" value="BG">
            <option value="BG">Bulgaria</option>
            <option value="US">United States</option>
          </wa-pcs-combobox>
        `);
        await settle(el);
        const outside = document.createElement('button');
        document.body.append(outside);
        await open(el);
        await typeQuery(el, 'uni');

        outside.focus();
        await settle(el);
        expect(el.open).to.equal(false);
        expect(inputOf(el).value).to.equal('Bulgaria');
        expect(el.querySelector('[data-pcs-filtered], [data-pcs-current]')).to.equal(null);
        outside.remove();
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

describe('<wa-pcs-combobox> with a real pointer and keyboard', () => {
  afterEach(() => resetMouse());

  it('keeps focus in the input while options are clicked, typed and dismissed', async () => {
    const el = await clientFixture<WaPcsCombobox>(html`
      <wa-pcs-combobox label="Country" multiple>
        <option value="BG">Bulgaria</option>
        <option value="DE" disabled>Germany</option>
        <option value="US">United States</option>
      </wa-pcs-combobox>
    `);
    const tracker = collectEvents(el, ['input', 'change']);
    const press = async (target: Element) => {
      await clickOnElement(target);
      await settle(el);
    };
    const state = () => [el.value, el.open, el.shadowRoot!.activeElement === inputOf(el)];
    const [, disabled, last] = el.querySelectorAll('option');

    await press(inputOf(el));
    expect(state(), 'opened').to.deep.equal([[], true, true]);
    await press(disabled);
    expect(state(), 'disabled option').to.deep.equal([[], true, true]);
    await press(last);
    expect(state(), 'option').to.deep.equal([['US'], true, true]);
    await sendKeys({ type: 'bul' });
    await sendKeys({ press: 'Enter' });
    await settle(el);
    expect(state(), 'typed').to.deep.equal([['US', 'BG'], true, true]);
    tracker.stop();
    expect(tracker.events).to.deep.equal(['input', 'change', 'input', 'change']);

    await sendKeys({ press: 'Escape' });
    await settle(el);
    expect(state(), 'Escape').to.deep.equal([['US', 'BG'], false, true]);
  });
});
