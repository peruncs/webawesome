// Tests assert localized labels and sample names.
// cspell:disable

import { aTimeout, expect, waitUntil } from '@open-wc/testing';
import { emulateMedia, resetMouse, sendKeys, setViewport } from '@web/test-runner-commands';
import { html, type TemplateResult } from 'lit';
import { waitForComponent } from '../../../../../peruncs/test/component-loaded.js';
import { clientFixture, fixtures } from '../../internal/test/fixture.js';
import { clickOnElement } from '../../internal/test/pointer-utilities.js';
import type WaDialog from '../dialog/dialog.js';
import type WaPcsDatePicker from '../pcs-date-picker/pcs-date-picker.js';
import type WaPcsDateInput from './pcs-date-input.js';

const dateInputCtor = () => customElements.get('wa-pcs-date-input') as typeof WaPcsDateInput;

const pad = (n: number) => String(n).padStart(2, '0');

function todayIso(): string {
  const now = new Date();

  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function track(el: EventTarget, types: string[]): Event[] {
  const events: Event[] = [];

  for (const type of types) {
    el.addEventListener(type, event => events.push(event));
  }

  return events;
}

async function settle(el: WaPcsDateInput | WaPcsDatePicker): Promise<void> {
  await el.updateComplete;
  await aTimeout(30);
  await el.updateComplete;
}

function inputOf(el: WaPcsDateInput): HTMLInputElement {
  return el.shadowRoot!.querySelector('input.input') as HTMLInputElement;
}

function pickerOf(el: WaPcsDateInput): WaPcsDatePicker {
  return el.shadowRoot!.querySelector('wa-pcs-date-picker') as WaPcsDatePicker;
}

function part(el: WaPcsDateInput, name: string): HTMLElement | null {
  return el.shadowRoot!.querySelector(`[part~="${name}"]`) as HTMLElement | null;
}

function presetsOf(el: WaPcsDateInput): HTMLButtonElement[] {
  return [...el.shadowRoot!.querySelectorAll('.preset')] as HTMLButtonElement[];
}

async function typeText(el: WaPcsDateInput, text: string): Promise<void> {
  const input = inputOf(el);
  input.value = text;
  input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  await el.updateComplete;
}

async function commitText(el: WaPcsDateInput, text: string): Promise<void> {
  await typeText(el, text);
  inputOf(el).dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true, cancelable: true }),
  );
  await el.updateComplete;
}

async function openPopup(el: WaPcsDateInput): Promise<void> {
  await el.show();
  await settle(el);
}

function clickButton(el: WaPcsDateInput, selector: string): void {
  (el.shadowRoot!.querySelector(selector) as HTMLButtonElement).click();
}

waitForComponent('wa-pcs-date-input');

for (const fixture of fixtures) {
  describe(`wa-pcs-date-input with "${fixture.type}" rendering`, function () {
    this.timeout(15000);
    const render = (template: TemplateResult) => fixture<WaPcsDateInput>(template);

    it('renders the documented parts, the value text and passes accessibility checks', async () => {
      const el = await render(
        html`<wa-pcs-date-input
          name="day"
          label="Day"
          hint="Pick a day"
          with-clear
          value="2026-10-10"
          locale="en-US"
        ></wa-pcs-date-input>`,
      );

      expect(el.value).to.equal('2026-10-10');
      expect(el.from).to.equal('2026-10-10');
      expect(el.to).to.equal('');
      expect(inputOf(el).value).to.equal('10/10/2026');

      for (const name of [
        'form-control',
        'form-control-label',
        'form-control-input',
        'control',
        'input-wrapper',
        'start',
        'end',
        'input',
        'clear-button',
        'expand-button',
        'expand-icon',
        'popup',
        'hint',
      ]) {
        expect(part(el, name), name).to.exist;
      }

      await expect(el).to.be.accessible();
      expect(part(el, 'calendar')).to.equal(null, 'a closed popup has no content');

      await openPopup(el);
      expect(part(el, 'calendar')).to.exist;
      await expect(el).to.be.accessible();
    });

    it('submits single, date-time and range values in a named form and omits empty values', async () => {
      const form = await fixture<HTMLFormElement>(html`
        <form>
          <wa-pcs-date-input name="day" value="2026-10-10" locale="en-US"></wa-pcs-date-input>
          <wa-pcs-date-input name="stamp" mode="datetime" value="2026-10-10T14:30" locale="en-US"></wa-pcs-date-input>
          <wa-pcs-date-input name="stay" range value="2026-10-10/2026-10-14" locale="en-US"></wa-pcs-date-input>
          <wa-pcs-date-input name="empty" locale="en-US"></wa-pcs-date-input>
        </form>
      `);
      const data = new FormData(form);

      expect(data.get('day')).to.equal('2026-10-10');
      expect(data.get('stamp')).to.equal('2026-10-10T14:30');
      expect(data.get('stay')).to.equal('2026-10-10/2026-10-14');
      expect(data.has('empty')).to.equal(false);
      expect(form.querySelector('wa-pcs-date-input[name="day"]')).to.exist;
    });

    it('resets to the value attribute without emitting events', async () => {
      const form = await fixture<HTMLFormElement>(html`
        <form>
          <wa-pcs-date-input name="day" value="2026-10-10" locale="en-US"></wa-pcs-date-input>
          <wa-pcs-date-input name="plain" locale="en-US"></wa-pcs-date-input>
        </form>
      `);
      const el = form.querySelector('wa-pcs-date-input[name="day"]') as WaPcsDateInput;
      const plain = form.querySelector('wa-pcs-date-input[name="plain"]') as WaPcsDateInput;

      el.value = '2026-11-20';
      plain.value = '2026-12-01';
      await settle(el);
      await settle(plain);
      expect(el.value).to.equal('2026-11-20');

      const events = track(el, ['input', 'change', 'wa-clear']);
      const plainEvents = track(plain, ['input', 'change', 'wa-clear']);

      form.reset();
      await settle(el);
      await settle(plain);

      expect(el.value).to.equal('2026-10-10');
      expect(inputOf(el).value).to.equal('10/10/2026');
      expect(plain.value).to.equal('');
      expect(events.length).to.equal(0);
      expect(plainEvents.length).to.equal(0);
      expect(new FormData(form).get('day')).to.equal('2026-10-10');
    });

    it('normalizes range mode over datetime and re-parses when range changes', async () => {
      const el = await render(
        html`<wa-pcs-date-input value="2026-10-01/2026-10-05" range locale="en-US"></wa-pcs-date-input>`,
      );
      expect(el.value).to.equal('2026-10-01/2026-10-05');

      const withDatetime = await render(
        html`<wa-pcs-date-input
          mode="datetime"
          range
          value="2026-10-01T14:30/2026-10-05T16:00"
          locale="en-US"
        ></wa-pcs-date-input>`,
      );
      expect(withDatetime.value).to.equal('2026-10-01/2026-10-05');
      await openPopup(withDatetime);
      expect(part(withDatetime, 'time')).to.equal(null);
      await withDatetime.hide();
      expect(inputOf(withDatetime).value).to.equal('10/01/2026 – 10/05/2026');

      el.mode = 'datetime';
      el.range = false;
      await el.updateComplete;
      expect(el.value).to.equal('');

      const dynamic = await render(
        html`<wa-pcs-date-input name="x" value="2026-10-10" locale="en-US"></wa-pcs-date-input>`,
      );
      dynamic.mode = 'datetime';
      await dynamic.updateComplete;
      expect(dynamic.value).to.equal('2026-10-10T00:00');
      expect(inputOf(dynamic).value).to.equal('10/10/2026 12:00 AM');

      dynamic.mode = 'date';
      await dynamic.updateComplete;
      expect(dynamic.value).to.equal('2026-10-10');

      dynamic.range = true;
      await dynamic.updateComplete;
      expect(dynamic.value).to.equal('');
    });

    it('parses localized dates, ISO dates and pasted values', async () => {
      const us = await render(html`<wa-pcs-date-input locale="en-US"></wa-pcs-date-input>`);
      const events = track(us, ['input', 'change']);

      await commitText(us, '10/15/2026');
      expect(us.value).to.equal('2026-10-15');
      expect(inputOf(us).value).to.equal('10/15/2026');
      expect(events.map(event => event.type)).to.deep.equal(['input', 'change']);
      expect(events.every(event => event.bubbles && event.composed)).to.equal(true);

      await commitText(us, '2026-10-18');
      expect(us.value).to.equal('2026-10-18');
      expect(inputOf(us).value).to.equal('10/18/2026');

      const de = await render(html`<wa-pcs-date-input value="2026-10-10" locale="de-DE"></wa-pcs-date-input>`);
      expect(inputOf(de).value).to.equal('10.10.2026');
      await commitText(de, '15.10.2026');
      expect(de.value).to.equal('2026-10-15');
      expect(inputOf(de).value).to.equal('15.10.2026');

      const bg = await render(html`<wa-pcs-date-input value="2026-10-10" locale="bg" lang="bg"></wa-pcs-date-input>`);
      expect(inputOf(bg).value).to.match(/^10\.10\.2026/);
      await commitText(bg, '12.10.2026 г.');
      expect(bg.value).to.equal('2026-10-12');
    });

    it('parses date-time and range text in all wire formats', async () => {
      const dt = await render(html`<wa-pcs-date-input mode="datetime" locale="en-US"></wa-pcs-date-input>`);
      await commitText(dt, '10/12/2026 2:30 PM');
      expect(dt.value).to.equal('2026-10-12T14:30');
      expect(inputOf(dt).value).to.equal('10/12/2026 2:30 PM');

      await commitText(dt, '2026-10-12T09:05');
      expect(dt.value).to.equal('2026-10-12T09:05');
      expect(inputOf(dt).value).to.equal('10/12/2026 9:05 AM');

      await commitText(dt, '10/13/2026');
      expect(dt.value).to.equal('2026-10-13T09:05', 'date-only input keeps the current time');

      const range = await render(html`<wa-pcs-date-input range locale="en-US"></wa-pcs-date-input>`);
      await commitText(range, '10/01/2026 – 10/05/2026');
      expect(range.value).to.equal('2026-10-01/2026-10-05');
      expect(inputOf(range).value).to.equal('10/01/2026 – 10/05/2026');

      await commitText(range, '2026-10-03/2026-10-07');
      expect(range.value).to.equal('2026-10-03/2026-10-07');
      expect(inputOf(range).value).to.equal('10/03/2026 – 10/07/2026');

      await commitText(range, '10/01/2026 - 10/02/2026');
      expect(range.value).to.equal('2026-10-01/2026-10-02');
    });

    it('handles leap days, reversed ranges and incomplete edits without emitting values', async () => {
      const el = await render(html`<wa-pcs-date-input name="d" locale="en-US"></wa-pcs-date-input>`);

      await commitText(el, '02/29/2028');
      expect(el.value).to.equal('2028-02-29');

      el.value = '2027-02-29';
      await el.updateComplete;
      expect(el.value).to.equal('');

      const events = track(el, ['input', 'change']);

      await commitText(el, '09/09/2026');
      expect(el.value).to.equal('2026-09-09');
      events.length = 0;

      await commitText(el, '31/02/2026');
      expect(el.value).to.equal('2026-09-09', 'invalid text does not change the committed value');
      expect(el.checkValidity()).to.equal(false);
      expect(el.validity.badInput).to.equal(true);
      expect(el.validationMessage).to.equal('Enter a valid date.');
      expect(inputOf(el).value).to.equal('31/02/2026');
      expect(events.length).to.equal(0);

      inputOf(el).dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true, cancelable: true }),
      );
      await el.updateComplete;
      expect(inputOf(el).value).to.equal('09/09/2026');
      expect(el.checkValidity()).to.equal(true);

      const range = await render(html`<wa-pcs-date-input name="stay" range locale="en-US"></wa-pcs-date-input>`);
      const form = await fixture<HTMLFormElement>(html`<form></form>`);
      form.append(range);
      await settle(range);

      const rangeEvents = track(range, ['input', 'change']);

      await commitText(range, '10/01/2026');
      expect(range.value).to.equal('');
      expect(range.checkValidity()).to.equal(false);
      expect(range.validity.badInput).to.equal(true);
      expect(new FormData(form).has('stay')).to.equal(false);
      expect(rangeEvents.length).to.equal(0);

      await commitText(range, '10/05/2026 – 10/01/2026');
      expect(range.value).to.equal('');
      expect(range.checkValidity()).to.equal(false);
      expect(rangeEvents.length).to.equal(0);

      await commitText(range, '10/10/2026 – 10/10/2026');
      expect(range.value).to.equal('2026-10-10/2026-10-10', 'equal days are allowed');
      expect(rangeEvents.map(event => event.type)).to.deep.equal(['input', 'change']);
      expect(new FormData(form).get('stay')).to.equal('2026-10-10/2026-10-10');
    });

    it('validates required, min, max and unavailable days', async () => {
      const el = await render(
        html`<wa-pcs-date-input min="2026-10-05" max="2026-10-20" required locale="en-US"></wa-pcs-date-input>`,
      );

      expect(el.checkValidity()).to.equal(false);
      expect(el.validity.valueMissing).to.equal(true);
      expect(el.validationMessage).to.equal('Please choose a date.');

      el.value = '2026-10-04';
      await el.updateComplete;
      expect(el.validity.rangeUnderflow).to.equal(true);
      expect(el.validationMessage).to.equal('Date is too early.');

      el.value = '2026-10-25';
      await el.updateComplete;
      expect(el.validity.rangeOverflow).to.equal(true);
      expect(el.validationMessage).to.equal('Date is too late.');

      el.value = '2026-10-10';
      await el.updateComplete;
      expect(el.validity.valid).to.equal(true);

      el.isDateDisabled = iso => iso === '2026-10-12';
      el.value = '2026-10-12';
      await el.updateComplete;
      expect(el.validity.valid).to.equal(false);
      expect(el.validationMessage).to.equal('This date is not available.');

      el.value = '2026-10-10';
      await el.updateComplete;
      const events = track(el, ['input', 'change']);
      await commitText(el, '10/12/2026');
      expect(el.value).to.equal('2026-10-10');
      expect(el.validity.badInput).to.equal(true);
      expect(el.validationMessage).to.equal('This date is not available.');
      expect(events.length).to.equal(0);
    });

    it('tolerates removed and malformed min/max bounds', async () => {
      const el = await render(
        html`<wa-pcs-date-input
          min="2026-10-05"
          max="2026-10-20"
          value="2026-10-10"
          locale="en-US"
        ></wa-pcs-date-input>`,
      );

      el.removeAttribute('min');
      el.removeAttribute('max');
      await settle(el);
      expect(el.checkValidity()).to.equal(true);

      el.setAttribute('min', 'not-a-date');
      el.setAttribute('max', '2026-13-99');
      await settle(el);
      expect(el.checkValidity()).to.equal(true);

      el.setAttribute('min', '2026-10-15garbage');
      el.setAttribute('max', '2026-10-20T12:30:60');
      await settle(el);
      expect(el.checkValidity()).to.equal(true);
      expect(el.validity.rangeUnderflow).to.equal(false);
      expect(el.validity.rangeOverflow).to.equal(false);
      expect(el.validationMessage).to.equal('');

      el.value = '2026-10-10';
      await settle(el);
      expect(el.validity.valid).to.equal(true);
      expect(el.validationMessage).to.equal('');
    });

    it('rounds minutes to the step and steps hours, minutes and periods', async () => {
      const el = await render(
        html`<wa-pcs-date-input
          mode="datetime"
          minutes-step="5"
          value="2026-10-10T14:33"
          locale="en-US"
        ></wa-pcs-date-input>`,
      );

      expect(inputOf(el).value).to.equal('10/10/2026 2:33 PM');
      await openPopup(el);
      const hour = el.shadowRoot!.querySelector('input.hour') as HTMLInputElement;
      const minute = el.shadowRoot!.querySelector('input.minute') as HTMLInputElement;
      expect(hour.value).to.equal('2');
      expect(minute.value).to.equal('33');

      const periodButtons = [...el.shadowRoot!.querySelectorAll('.period button')] as HTMLButtonElement[];
      expect(periodButtons.length).to.equal(2);
      expect(periodButtons[1].getAttribute('aria-pressed')).to.equal('true');

      const events = track(el, ['input', 'change']);

      // Text typed into the time controls is not an event of the field.
      minute.value = '37';
      minute.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true }));
      expect(events.length).to.equal(0);
      minute.dispatchEvent(new Event('change', { bubbles: true }));
      await el.updateComplete;
      expect(el.value).to.equal('2026-10-10T14:35');
      expect(minute.value).to.equal('35');

      minute.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, composed: true, cancelable: true }),
      );
      await el.updateComplete;
      expect(el.value).to.equal('2026-10-10T14:30');

      hour.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, composed: true, cancelable: true }),
      );
      await el.updateComplete;
      expect(el.value).to.equal('2026-10-10T15:30');
      expect(hour.value).to.equal('3');

      periodButtons[0].click();
      await el.updateComplete;
      expect(el.value).to.equal('2026-10-10T03:30');
      expect(periodButtons[0].getAttribute('aria-pressed')).to.equal('true');

      periodButtons[1].click();
      await el.updateComplete;
      expect(el.value).to.equal('2026-10-10T15:30');

      (el.shadowRoot!.querySelector('[aria-label="Increase hour"]') as HTMLButtonElement).click();
      await el.updateComplete;
      expect(el.value).to.equal('2026-10-10T16:30');

      (el.shadowRoot!.querySelector('[aria-label="Increase minute"]') as HTMLButtonElement).click();
      await el.updateComplete;
      expect(el.value).to.equal('2026-10-10T16:35');

      expect(events.length).to.equal(14, 'seven changes, each one input and one change event');
    });

    it('supports 24-hour display, midnight wrapping and attribute clamping', async () => {
      const el = await render(
        html`<wa-pcs-date-input
          mode="datetime"
          hour-cycle="24"
          minutes-step="1"
          value="2026-10-10T23:59"
          locale="en-US"
        ></wa-pcs-date-input>`,
      );

      expect(inputOf(el).value).to.equal('10/10/2026 23:59');
      await openPopup(el);
      expect((el.shadowRoot!.querySelector('input.hour') as HTMLInputElement).value).to.equal('23');
      expect(el.shadowRoot!.querySelector('.period')).to.equal(null);

      const minute = el.shadowRoot!.querySelector('input.minute') as HTMLInputElement;
      minute.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, composed: true, cancelable: true }),
      );
      await el.updateComplete;
      expect(el.value).to.equal('2026-10-10T00:00');

      const twelve = await render(
        html`<wa-pcs-date-input
          mode="datetime"
          hour-cycle="12"
          value="2026-10-10T14:30"
          locale="de-DE"
        ></wa-pcs-date-input>`,
      );
      expect(inputOf(twelve).value).to.match(/^10\.10\.2026 2:30 /);
      await openPopup(twelve);
      expect((twelve.shadowRoot!.querySelector('input.hour') as HTMLInputElement).value).to.equal('2');
      expect(twelve.shadowRoot!.querySelector('.period')).to.exist;

      // Steps outside 1 to 30 use the nearest bound, and an unknown clock follows the locale.
      const steps = await render(
        html`<wa-pcs-date-input
          mode="datetime"
          minutes-step="99"
          hour-cycle="weird"
          value="2026-10-10T14:33"
          locale="en-US"
        ></wa-pcs-date-input>`,
      );
      expect(inputOf(steps).value).to.equal('10/10/2026 2:33 PM');
      await openPopup(steps);
      const up = () => clickButton(steps, '[aria-label="Increase minute"]');
      up();
      await steps.updateComplete;
      expect(steps.value).to.equal('2026-10-10T15:00');

      steps.setAttribute('minutes-step', '0');
      await steps.updateComplete;
      up();
      await steps.updateComplete;
      expect(steps.value).to.equal('2026-10-10T15:01');
    });

    it('restores the committed time after an entry that is not a number', async () => {
      const el = await render(
        html`<wa-pcs-date-input mode="datetime" value="2026-10-10T14:30" locale="de-DE"></wa-pcs-date-input>`,
      );
      await openPopup(el);
      const hour = el.shadowRoot!.querySelector('input.hour') as HTMLInputElement;

      for (const text of ['x', '']) {
        hour.value = text;
        hour.dispatchEvent(new Event('change', { bubbles: true }));
        await el.updateComplete;
        expect(hour.value).to.equal('14');
        expect(el.value).to.equal('2026-10-10T14:30');
      }
    });

    it('updates the form value and validity before the change event', async () => {
      const form = await fixture<HTMLFormElement>(html`
        <form><wa-pcs-date-input name="day" required locale="en-US"></wa-pcs-date-input></form>
      `);
      const el = form.querySelector('wa-pcs-date-input') as WaPcsDateInput;
      const seen: unknown[] = [];
      el.addEventListener('change', () => seen.push(new FormData(form).get('day'), el.validity.valid));

      await commitText(el, '10/15/2026');
      expect(seen).to.deep.equal(['2026-10-15', true]);
    });

    it('commits typed text when focus leaves the field, and keeps it while focus moves to the calendar', async () => {
      const el = await render(html`<wa-pcs-date-input locale="en-US"></wa-pcs-date-input>`);
      const outside = document.createElement('button');
      document.body.append(outside);

      el.focus();
      await typeText(el, '10/15/2026');
      await openPopup(el);
      pickerOf(el).focus();
      await settle(el);
      expect(el.value).to.equal('', 'focus is still in the field');

      outside.focus();
      await settle(el);
      expect(el.value).to.equal('2026-10-15');
      expect(el.open).to.equal(false);
      outside.remove();
    });

    it('shows slotted labels, hints and icons, and names the input without a label', async () => {
      const el = await render(html`
        <wa-pcs-date-input with-label with-hint with-clear value="2026-10-10">
          <span slot="label">Arrival</span>
          <span slot="hint">Check-in day</span>
          <span slot="expand-icon">E</span>
          <span slot="clear-icon">C</span>
        </wa-pcs-date-input>
      `);

      expect(part(el, 'form-control-label')!.classList.contains('has-label')).to.equal(true);
      expect(part(el, 'hint')!.classList.contains('has-slotted')).to.equal(true);
      expect(inputOf(el).hasAttribute('aria-label')).to.equal(false);
      await expect(el).to.be.accessible();

      const bare = await render(html`<wa-pcs-date-input></wa-pcs-date-input>`);
      expect(inputOf(bare).getAttribute('aria-label')).to.equal('Choose date');
    });

    it('shows built-in presets in range mode and commits a range with one event pair', async () => {
      const el = await render(
        html`<wa-pcs-date-input
          range
          presets
          with-clear
          value="2026-10-08/2026-10-15"
          locale="en-US"
        ></wa-pcs-date-input>`,
      );
      const events = track(el, ['input', 'change', 'wa-show', 'wa-hide']);

      await openPopup(el);
      el.labels = { presets: { today: 'Heute' } };
      await el.updateComplete;
      expect(presetsOf(el)[0].textContent!.trim()).to.equal('Heute');
      el.labels = {};
      await el.updateComplete;
      expect(presetsOf(el)[0].textContent!.trim()).to.equal('Today');

      const buttons = presetsOf(el);
      expect(buttons.length).to.equal(8);
      expect(buttons.map(button => button.textContent!.trim())).to.deep.equal([
        'Today',
        'Yesterday',
        'Last 7 days',
        'Last 30 days',
        'This month',
        'Last month',
        'Next 7 days',
        'Next 30 days',
      ]);

      const today = todayIso();
      buttons[0].click();
      await settle(el);

      expect(el.value).to.equal(`${today}/${today}`);
      expect(el.from).to.equal(today);
      expect(el.to).to.equal(today);
      expect(el.open).to.equal(false);
      expect(events.map(event => event.type)).to.deep.equal(['wa-show', 'input', 'change', 'wa-hide']);
      expect(el.shadowRoot!.activeElement).to.equal(inputOf(el));
    });

    it('lets customPresets override built-ins in range mode only', async () => {
      const el = await render(html`<wa-pcs-date-input range presets locale="en-US"></wa-pcs-date-input>`);

      el.customPresets = [
        { label: 'Week', from: '2026-10-01', to: '2026-10-07' },
        { label: 'Broken', from: '2026-10-09', to: '2026-10-01' },
      ];
      await openPopup(el);

      const buttons = presetsOf(el);
      expect(buttons.length).to.equal(1);
      expect(buttons[0].textContent!.trim()).to.equal('Week');

      const events = track(el, ['input', 'change']);
      buttons[0].click();
      await settle(el);
      expect(el.value).to.equal('2026-10-01/2026-10-07');
      expect(events.map(event => event.type)).to.deep.equal(['input', 'change']);

      const single = await render(html`<wa-pcs-date-input presets locale="en-US"></wa-pcs-date-input>`);
      single.customPresets = [{ label: 'Week', from: '2026-10-01', to: '2026-10-07' }];
      await openPopup(single);
      expect(part(single, 'presets')).to.equal(null);
    });

    it('opens and closes the popup with events, focus return and Escape restore', async () => {
      const el = await render(html`<wa-pcs-date-input value="2026-10-10" locale="en-US"></wa-pcs-date-input>`);
      const events = track(el, ['input', 'change', 'wa-show', 'wa-hide', 'wa-focus-day']);

      clickButton(el, '[part~="expand-button"]');
      await settle(el);
      await aTimeout(30);

      expect(el.open).to.equal(true);
      expect(el.hasAttribute('open')).to.equal(true);
      expect(events.filter(event => event.type === 'wa-show').length).to.equal(1);
      expect(el.shadowRoot!.activeElement).to.equal(pickerOf(el));
      expect(events.filter(event => event.type === 'wa-focus-day').length).to.equal(1);
      expect(inputOf(el).getAttribute('aria-expanded')).to.equal('true');

      const picker = pickerOf(el);
      const activeCell = picker.shadowRoot!.activeElement as HTMLElement;
      activeCell.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, composed: true, cancelable: true }),
      );
      await settle(picker);
      await settle(el);
      expect(events.filter(event => event.type === 'wa-focus-day').length).to.equal(2);

      clickButton(el, '[part~="expand-button"]');
      await settle(el);
      expect(el.open).to.equal(false);
      expect(events.filter(event => event.type === 'wa-hide').length).to.equal(1);
      expect(el.shadowRoot!.activeElement).to.equal(inputOf(el));

      // Click on the text input opens the popup; outside press closes it.
      inputOf(el).click();
      await settle(el);
      expect(el.open).to.equal(true);
      expect(events.filter(event => event.type === 'wa-show').length).to.equal(2);

      document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }));
      await settle(el);
      expect(el.open).to.equal(false);
      expect(events.filter(event => event.type === 'wa-hide').length).to.equal(2);

      // Escape restores the last commit and closes.
      inputOf(el).click();
      await settle(el);
      await typeText(el, 'nonsense');
      inputOf(el).dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true, cancelable: true }),
      );
      await settle(el);
      expect(el.open).to.equal(false);
      expect(inputOf(el).value).to.equal('10/10/2026');
      expect(el.checkValidity()).to.equal(true);
      expect(events.filter(event => event.type === 'input').length).to.equal(0);
    });

    it('cooperates with a parent dialog through the shared dismissible stack', async () => {
      const dialog = await fixture<WaDialog>(html`
        <wa-dialog label="Date dialog" open>
          <wa-pcs-date-input label="Date" value="2026-10-10" locale="en-US"></wa-pcs-date-input>
        </wa-dialog>
      `);
      await dialog.updateComplete;
      await waitUntil(() => dialog.open && Boolean(dialog.dialog?.open), 'dialog did not open');
      await aTimeout(250);
      const el = dialog.querySelector('wa-pcs-date-input') as WaPcsDateInput;
      await settle(el);
      clickButton(el, '[part~="expand-button"]');
      await waitUntil(() => el.open, 'date input popup did not open');
      await settle(el);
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

    it('commits calendar selections once and contains inner picker events', async () => {
      const el = await render(html`<wa-pcs-date-input value="2026-10-10" locale="en-US"></wa-pcs-date-input>`);
      const events = track(el, ['input', 'change', 'wa-show', 'wa-hide']);

      await openPopup(el);
      const picker = pickerOf(el);
      expect(picker.value).to.equal('2026-10-10');

      const cell = picker.shadowRoot!.querySelector('.day[data-iso="2026-10-15"]') as HTMLButtonElement;
      cell.click();
      await settle(el);

      expect(el.value).to.equal('2026-10-15');
      expect(inputOf(el).value).to.equal('10/15/2026');
      expect(el.open).to.equal(false);
      expect(events.map(event => event.type)).to.deep.equal(['wa-show', 'input', 'change', 'wa-hide']);
      expect(el.shadowRoot!.activeElement).to.equal(inputOf(el));
    });

    it('commits range selections from the calendar and closes on completion', async () => {
      const el = await render(
        html`<wa-pcs-date-input range min="2026-10-01" max="2026-10-31" locale="en-US"></wa-pcs-date-input>`,
      );
      const events = track(el, ['input', 'change']);
      await openPopup(el);

      const picker = pickerOf(el);
      expect(picker.range).to.equal(true);
      expect(picker.months).to.equal(window.matchMedia('(min-width: 60em)').matches ? 2 : 1);

      (picker.shadowRoot!.querySelector('.day[data-iso="2026-10-05"]') as HTMLButtonElement).click();
      await settle(el);
      expect(el.value).to.equal('');
      expect(el.open).to.equal(true);
      expect(events.length).to.equal(0);

      (picker.shadowRoot!.querySelector('.day[data-iso="2026-10-01"]') as HTMLButtonElement).click();
      await settle(el);
      expect(el.value).to.equal('2026-10-01/2026-10-05');
      expect(el.open).to.equal(false);
      expect(events.map(event => event.type)).to.deep.equal(['input', 'change']);
    });

    it('commits no day that became unavailable while the popup was open', async () => {
      const blocked = new Set<string>();
      const isDateDisabled = (iso: string) => blocked.has(iso);

      for (const [name, change, days] of [
        ['min', el => (el.min = '2026-10-12'), [14, 16]],
        ['max', el => (el.max = '2026-10-08'), [4, 6]],
        ['a new function', el => (el.isDateDisabled = iso => iso === '2026-10-10'), [14, 16]],
        ['the same function', () => blocked.add('2026-10-10'), [14, 16]],
      ] as [string, (el: WaPcsDateInput) => unknown, number[]][]) {
        const value = '2026-10-01/2026-10-02';
        const form = document.createElement('form');
        const el = await render(html`<wa-pcs-date-input range name="stay" value=${value}></wa-pcs-date-input>`);
        el.replaceWith(form);
        form.append(el);
        const events = track(el, ['input', 'change']);
        const state = () => [el.value, new FormData(form).get('stay'), events.length, el.open];
        const click = async (day: number) => {
          const iso = `2026-10-${pad(day)}`;
          pickerOf(el).shadowRoot!.querySelector<HTMLElement>(`.day[data-iso="${iso}"]`)!.click();
          await settle(el);

          return iso;
        };
        blocked.clear();
        el.isDateDisabled = isDateDisabled;
        await openPopup(el);
        await click(10);
        change(el);
        await settle(el);

        const first = await click(days[0]);
        expect(state(), name).to.deep.equal([value, value, 0, true]);
        const second = await click(days[1]);
        expect(state(), `${name}, new range`).to.deep.equal([`${first}/${second}`, `${first}/${second}`, 2, false]);
        expect(el.validity.valid).to.equal(true);
        form.remove();
      }

      // A quick range that was free when the popup was rendered.
      const el = await render(html`<wa-pcs-date-input range presets></wa-pcs-date-input>`);
      const events = track(el, ['input', 'change']);
      blocked.clear();
      el.isDateDisabled = isDateDisabled;
      await openPopup(el);
      blocked.add(todayIso());
      presetsOf(el)[0].click();
      await settle(el);
      expect([el.value, events.length, el.open, presetsOf(el)[0].disabled]).to.deep.equal(['', 0, true, true]);
    });

    it('commits no time for a day that became unavailable while the popup was open', async () => {
      const value = '2026-10-10T14:30';
      const form = document.createElement('form');
      const el = await render(
        html`<wa-pcs-date-input mode="datetime" hour-cycle="12" locale="en-US" name="start" value=${value}>
        </wa-pcs-date-input>`,
      );
      el.replaceWith(form);
      form.append(el);
      let isFull = false;
      el.isDateDisabled = iso => isFull && iso === '2026-10-10';
      await openPopup(el);
      const events = track(el, ['input', 'change']);
      const hour = () => el.shadowRoot!.querySelector<HTMLInputElement>('input.hour')!;
      const key = (name: string) => hour().dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }));
      const paths: [string, () => unknown, string][] = [
        ['button', () => clickButton(el, '.hour ~ .step'), '2026-10-10T15:30'],
        ['arrow key', () => key('ArrowUp'), '2026-10-10T16:30'],
        ['period', () => clickButton(el, '.period .toggle'), '2026-10-10T04:30'],
        [
          'typed',
          () => {
            hour().value = '7';
            hour().dispatchEvent(new Event('change', { bubbles: true }));
          },
          '2026-10-10T07:30',
        ],
      ];
      const state = () => [el.value, new FormData(form).get('start'), events.length, el.open, el.validity.valid];

      isFull = true;

      for (const [name, change] of paths) {
        change();
        await settle(el);
        expect(state(), `${name}, unavailable`).to.deep.equal([value, value, 0, true, false]);
        expect(el.validity.customError).to.equal(true);
        expect(hour().value, name).to.equal('2');
      }

      isFull = false;

      for (const [index, [name, change, expected]] of paths.entries()) {
        change();
        await settle(el);
        expect(state(), `${name}, available`).to.deep.equal([expected, expected, (index + 1) * 2, true, true]);
      }

      // A bound inside the day is a problem of the time, which the user can still correct.
      el.min = '2026-10-10T08:00';
      await settle(el);
      clickButton(el, '.hour ~ .step');
      await settle(el);
      expect([el.value, el.validity.valid]).to.deep.equal(['2026-10-10T08:30', true]);
      el.min = '2026-10-10T10:00';
      await settle(el);
      clickButton(el, '.hour ~ .step');
      await settle(el);
      expect([el.value, el.validity.rangeUnderflow]).to.deep.equal(['2026-10-10T09:30', true]);
      form.remove();
    });

    it('fits the calendar and long quick ranges into the popup and the window', async () => {
      const { innerWidth: width, innerHeight: height } = window;

      try {
        for (const size of [1280, 961, 390]) {
          await setViewport({ width: size, height: 800 });
          const el = await render(html`<wa-pcs-date-input range presets lang="bg"></wa-pcs-date-input>`);
          await openPopup(el);
          await waitUntil(() => pickerOf(el).months === (size > 960 ? 2 : 1));

          const panel = el.shadowRoot!.querySelector('.panel')!;
          const { left, right } = panel.getBoundingClientRect();
          expect(panel.scrollWidth, `content at ${size}px`).to.equal(panel.clientWidth);
          expect(left, `left edge at ${size}px`).to.be.at.least(0);
          expect(right, `right edge at ${size}px`).to.be.at.most(size);
          el.remove();
        }
      } finally {
        await setViewport({ width, height });
      }
    });

    it('follows the window between one and two months while the popup is open', async () => {
      const { innerWidth: width, innerHeight: height } = window;

      try {
        await setViewport({ width: 1280, height: 800 });
        const el = await render(
          html`<wa-pcs-date-input range presets lang="bg" value="2026-10-10/2026-11-14"></wa-pcs-date-input>`,
        );
        await openPopup(el);
        const picker = pickerOf(el);
        const panel = el.shadowRoot!.querySelector('.panel')!;
        picker.focusDay('2026-11-14');
        await settle(el);

        for (const [size, months] of [
          [360, 1],
          [960, 2],
          [959, 1],
          [1280, 2],
        ]) {
          await setViewport({ width: size, height: 800 });
          await waitUntil(() => picker.months === months, `${months} months at ${size}px`);
          await settle(el);
          expect(panel.classList.contains('stacked'), `stacked at ${size}px`).to.equal(months === 1);
          expect(panel.scrollWidth, `content at ${size}px`).to.equal(panel.clientWidth);
          expect(picker.shadowRoot!.querySelector('.day[data-iso="2026-11-14"]'), 'the current day').to.exist;
        }
      } finally {
        await setViewport({ width, height });
      }
    });

    it('is invalid in the task that leaves it with text that is no date', async () => {
      const form = document.createElement('form');
      const other = document.createElement('button');
      const submitted: unknown[] = [];
      form.addEventListener('submit', event => {
        event.preventDefault();
        submitted.push(new FormData(form).get('day'));
      });
      const el = await render(
        html`<wa-pcs-date-input name="day" required value="2026-01-01" locale="en-US"></wa-pcs-date-input>`,
      );
      el.parentElement!.append(form);
      form.append(el, other);
      await settle(el);
      const leaveWith = (text: string) => {
        el.focus();
        inputOf(el).value = text;
        inputOf(el).dispatchEvent(new Event('input', { bubbles: true, composed: true }));
        other.focus();
      };

      leaveWith('not a date');
      form.requestSubmit();
      expect(submitted).to.deep.equal([]);
      expect(el.validity.badInput).to.equal(true);

      // Going back to the committed text, and a new date, are valid in the same task again.
      leaveWith('1/1/2026');
      form.requestSubmit();
      leaveWith('not a date');
      el.value = '2026-02-02';
      expect(el.validity.valid).to.equal(true);
      leaveWith('3/3/2026');
      form.requestSubmit();
      expect(submitted).to.deep.equal(['2026-01-01', '2026-03-03']);

      el.isDateDisabled = day => day === '2026-04-04';
      leaveWith('4/4/2026');
      form.requestSubmit();
      expect(submitted).to.have.lengthOf(2);
      form.remove();
    });

    it('shows the focus ring in forced colors only while it has the focus', async function () {
      const el = await render(html`<wa-pcs-date-input label="Day"></wa-pcs-date-input>`);
      const ring = () => getComputedStyle(el.shadowRoot!.querySelector('.control')!).outlineStyle;

      try {
        await emulateMedia({ forcedColors: 'active' });

        if (!matchMedia('(forced-colors: active)').matches) {
          this.skip();
        }

        expect(ring()).to.equal('none');
        el.focus();
        expect(ring()).to.equal('solid');
      } finally {
        await emulateMedia({ forcedColors: 'none' });
      }
    });

    it('leaves keys to the input method while text is being composed', async () => {
      const el = await render(
        html`<wa-pcs-date-input mode="datetime" value="2026-10-10T14:30" locale="en-US"></wa-pcs-date-input>`,
      );
      const events = track(el, ['input', 'change']);
      const press = (target: HTMLElement, key: string, init: object) => {
        const event = new KeyboardEvent('keydown', { key, bubbles: true, composed: true, cancelable: true, ...init });
        target.dispatchEvent(event);

        return event.defaultPrevented;
      };
      await typeText(el, '11/11/2026 9:00 AM');

      // Safari marks the confirming key with the legacy code only.
      for (const init of [{ isComposing: true }, { keyCode: 229 }]) {
        for (const key of ['Enter', 'ArrowDown', 'Escape']) {
          expect(press(inputOf(el), key, init), key).to.equal(false);
        }
      }

      expect(el.value).to.equal('2026-10-10T14:30');
      expect(el.open).to.equal(false);
      await openPopup(el);

      for (const key of ['ArrowUp', 'Enter']) {
        expect(press(el.shadowRoot!.querySelector('.hour')!, key, { isComposing: true }), key).to.equal(false);
      }

      expect(events).to.deep.equal([]);
    });

    it('keeps the popup open after a date-time date pick and closes with Done', async () => {
      const el = await render(
        html`<wa-pcs-date-input mode="datetime" value="2026-10-10T14:30" locale="en-US"></wa-pcs-date-input>`,
      );
      const events = track(el, ['input', 'change', 'wa-show', 'wa-hide']);

      await openPopup(el);
      const picker = pickerOf(el);
      (picker.shadowRoot!.querySelector('.day[data-iso="2026-10-15"]') as HTMLButtonElement).click();
      await settle(el);
      expect(el.value).to.equal('2026-10-15T14:30');
      expect(el.open).to.equal(true);
      expect(events.map(event => event.type)).to.deep.equal(['wa-show', 'input', 'change']);

      const done = el.shadowRoot!.querySelector('.done') as HTMLButtonElement;
      done.click();
      await settle(el);
      expect(el.open).to.equal(false);
      expect(events.map(event => event.type)).to.deep.equal(['wa-show', 'input', 'change', 'wa-hide']);
      expect(el.shadowRoot!.activeElement).to.equal(inputOf(el));
    });

    it('clears with wa-clear from the clear buttons and without wa-clear from empty text', async () => {
      const form = await fixture<HTMLFormElement>(html`
        <form>
          <wa-pcs-date-input name="day" with-clear value="2026-10-10" locale="en-US"></wa-pcs-date-input>
        </form>
      `);
      const el = form.querySelector('wa-pcs-date-input') as WaPcsDateInput;

      const events = track(el, ['wa-clear', 'input', 'change', 'wa-hide']);
      clickButton(el, '[part~="clear-button"]');
      await settle(el);

      expect(el.value).to.equal('');
      expect(inputOf(el).value).to.equal('');
      expect(events.map(event => event.type)).to.deep.equal(['wa-clear', 'input', 'change']);
      expect((events[0] as CustomEvent).detail).to.equal(undefined);
      expect(new FormData(form).has('day')).to.equal(false);
      expect(el.shadowRoot!.activeElement).to.equal(inputOf(el));

      // Typing a value and deleting the text emits input/change only.
      await commitText(el, '10/12/2026');
      events.length = 0;
      await typeText(el, '');
      inputOf(el).dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true, cancelable: true }),
      );
      await settle(el);
      expect(el.value).to.equal('');
      expect(events.map(event => event.type)).to.deep.equal(['input', 'change']);

      // The footer clear button also clears and closes the popup.
      el.value = '2026-10-10';
      await settle(el);
      events.length = 0;
      await openPopup(el);
      events.length = 0;
      (el.shadowRoot!.querySelector('.clear') as HTMLButtonElement).click();
      await settle(el);
      expect(el.value).to.equal('');
      expect(el.open).to.equal(false);
      expect(events.map(event => event.type)).to.deep.equal(['wa-clear', 'input', 'change', 'wa-hide']);
    });

    it('blocks opening, editing and validation when readonly or disabled', async () => {
      const readOnly = await render(
        html`<wa-pcs-date-input readonly required with-clear value="2026-10-10" locale="en-US"></wa-pcs-date-input>`,
      );

      expect(inputOf(readOnly).readOnly).to.equal(true);
      expect((readOnly.shadowRoot!.querySelector('[part~="expand-button"]') as HTMLButtonElement).disabled).to.equal(
        true,
      );
      expect(part(readOnly, 'clear-button')).to.equal(null);
      expect(readOnly.checkValidity()).to.equal(true);
      expect(readOnly.validity.valid).to.equal(true);

      inputOf(readOnly).click();
      await settle(readOnly);
      expect(readOnly.open).to.equal(false);

      await readOnly.show();
      expect(readOnly.open).to.equal(false);

      const disabled = await render(
        html`<wa-pcs-date-input disabled value="2026-10-10" locale="en-US"></wa-pcs-date-input>`,
      );
      expect(inputOf(disabled).disabled).to.equal(true);
      expect((disabled.shadowRoot!.querySelector('[part~="expand-button"]') as HTMLButtonElement).disabled).to.equal(
        true,
      );
      inputOf(disabled).click();
      await settle(disabled);
      expect(disabled.open).to.equal(false);
      await disabled.show();
      expect(disabled.open).to.equal(false);
    });

    it('supports open property and attribute transitions, cancellation, Escape and reconnect', async () => {
      const wrapper = await render(
        html`<div><wa-pcs-date-input locale="en-US" value="2026-10-10"></wa-pcs-date-input></div>`,
      );
      const el = wrapper.querySelector('wa-pcs-date-input') as WaPcsDateInput;
      await settle(el);
      const events = track(el, ['wa-show', 'wa-hide']);

      el.setAttribute('open', '');
      await settle(el);
      expect(el.open).to.equal(true);
      expect(el.hasAttribute('open')).to.equal(true);

      el.removeAttribute('open');
      await settle(el);
      expect(el.open).to.equal(false);
      expect(el.hasAttribute('open')).to.equal(false);

      el.open = true;
      await settle(el);
      expect(el.hasAttribute('open')).to.equal(true);
      inputOf(el).dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true, cancelable: true }),
      );
      await settle(el);
      expect(el.open).to.equal(false);
      expect(el.hasAttribute('open')).to.equal(false);
      expect(events.map(event => event.type)).to.deep.equal(['wa-show', 'wa-hide', 'wa-show', 'wa-hide']);

      let cancelShow = true;
      const onShow = (event: Event) => {
        if (cancelShow) {
          event.preventDefault();
        }
      };
      let cancelHide = true;
      const onHide = (event: Event) => {
        if (cancelHide) {
          event.preventDefault();
        }
      };
      el.addEventListener('wa-show', onShow);
      el.addEventListener('wa-hide', onHide);

      el.open = true;
      await settle(el);
      expect(el.open).to.equal(false);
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
      el.removeEventListener('wa-show', onShow);
      el.removeEventListener('wa-hide', onHide);

      await openPopup(el);
      el.remove();
      await settle(el);
      expect(el.open).to.equal(false);
      wrapper.append(el);
      await settle(el);
      await openPopup(el);
      expect(el.open).to.equal(true);
      expect(el.hasAttribute('open')).to.equal(true);
      await el.hide();
      await settle(el);
      expect(el.open).to.equal(false);
      wrapper.remove();
    });

    it('localizes for Bulgarian, applies labels overrides and per-class defaultLabels', async () => {
      const bg = await render(html`<wa-pcs-date-input lang="bg" locale="bg" value="2026-10-10"></wa-pcs-date-input>`);

      expect(inputOf(bg).value).to.match(/^10\.10\.2026/);
      expect(
        (bg.shadowRoot!.querySelector('[part~="expand-button"]') as HTMLButtonElement).getAttribute('aria-label'),
      ).to.equal('Изберете дата');
      expect(part(bg, 'popup')!.getAttribute('aria-label')).to.equal('Изберете дата');

      const emptyBg = await render(html`<wa-pcs-date-input lang="bg" locale="bg"></wa-pcs-date-input>`);
      expect(inputOf(emptyBg).placeholder.startsWith('дд.мм.гггг')).to.equal(true);

      const datetimeBg = await render(
        html`<wa-pcs-date-input lang="bg" locale="bg" mode="datetime" value="2026-10-10T14:30"></wa-pcs-date-input>`,
      );

      await openPopup(datetimeBg);
      expect((datetimeBg.shadowRoot!.querySelector('.done') as HTMLButtonElement).textContent!.trim()).to.equal(
        'Готово',
      );

      const el = await render(
        html`<wa-pcs-date-input with-clear value="2026-10-10" locale="en-US"></wa-pcs-date-input>`,
      );

      el.labels = { chooseDate: 'Pick a date', clearEntry: 'Erase' };
      await el.updateComplete;
      expect(
        (el.shadowRoot!.querySelector('[part~="expand-button"]') as HTMLButtonElement).getAttribute('aria-label'),
      ).to.equal('Pick a date');
      expect(
        (el.shadowRoot!.querySelector('[part~="clear-button"]') as HTMLButtonElement).getAttribute('aria-label'),
      ).to.equal('Erase');

      el.setAttribute('labels', '{bad json');
      await el.updateComplete;
      expect(
        (el.shadowRoot!.querySelector('[part~="expand-button"]') as HTMLButtonElement).getAttribute('aria-label'),
      ).to.equal('Choose date');

      dateInputCtor().defaultLabels = { chooseDate: 'Pick!' };

      try {
        await el.updateComplete;
        expect(
          (el.shadowRoot!.querySelector('[part~="expand-button"]') as HTMLButtonElement).getAttribute('aria-label'),
        ).to.equal('Pick!');

        el.labels = { chooseDate: 'Pick a date' };
        await el.updateComplete;
        expect(
          (el.shadowRoot!.querySelector('[part~="expand-button"]') as HTMLButtonElement).getAttribute('aria-label'),
        ).to.equal('Pick a date');

        el.removeAttribute('labels');
        await el.updateComplete;
        expect(
          (el.shadowRoot!.querySelector('[part~="expand-button"]') as HTMLButtonElement).getAttribute('aria-label'),
        ).to.equal('Pick!');
      } finally {
        dateInputCtor().defaultLabels = {};
      }
    });

    it('updates labels and calendar language while the popup is open', async () => {
      const el = await render(html`<wa-pcs-date-input value="2026-10-10" locale="en-US"></wa-pcs-date-input>`);

      await openPopup(el);
      expect(part(el, 'popup')!.getAttribute('aria-label')).to.equal('Choose date');

      el.lang = 'bg';
      await settle(el);

      expect(part(el, 'popup')!.getAttribute('aria-label')).to.equal('Изберете дата');
      const picker = pickerOf(el);
      expect((picker.shadowRoot!.querySelector('.nav.prev') as HTMLElement).getAttribute('aria-label')).to.equal(
        'Предишен месец',
      );
    });

    it('keeps timezone-independent wall times and bounds for date-time values', async () => {
      const el = await render(
        html`<wa-pcs-date-input
          mode="datetime"
          min="2026-10-10T08:00"
          max="2026-10-10T18:00"
          locale="en-US"
        ></wa-pcs-date-input>`,
      );

      el.value = '2026-10-10T07:59';
      await el.updateComplete;
      expect(el.validity.rangeUnderflow).to.equal(true);
      expect(el.validationMessage).to.equal('Date is too early.');

      el.value = '2026-10-10T18:01';
      await el.updateComplete;
      expect(el.validity.rangeOverflow).to.equal(true);
      expect(el.validationMessage).to.equal('Date is too late.');

      el.value = '2026-10-10T14:30';
      await el.updateComplete;
      expect(el.validity.valid).to.equal(true);
      expect(el.value).to.equal('2026-10-10T14:30');
      expect(inputOf(el).value).to.equal('10/10/2026 2:30 PM');

      el.value = '2026-10-10T00:15';
      await el.updateComplete;
      expect(inputOf(el).value).to.equal('10/10/2026 12:15 AM');

      el.value = '2026-10-10T23:45';
      await el.updateComplete;
      expect(inputOf(el).value).to.equal('10/10/2026 11:45 PM');
    });
  });
}

// `click()` skips the focus that a pointer gives to an element before the click.
describe('wa-pcs-date-input with a real pointer and keyboard', () => {
  afterEach(() => resetMouse());

  const press = async (el: WaPcsDateInput, target: Element) => {
    await clickOnElement(target);
    await settle(el);
  };
  const dayOf = (el: WaPcsDateInput, iso: string) => pickerOf(el).shadowRoot!.querySelector(`.day[data-iso="${iso}"]`)!;

  it('submits the day of another month that was clicked, and gives focus back to the field', async () => {
    const form = await clientFixture<HTMLFormElement>(
      html`<form><wa-pcs-date-input name="day" locale="en-US" value="2026-10-14"></wa-pcs-date-input></form>`,
    );
    const el = form.querySelector<WaPcsDateInput>('wa-pcs-date-input')!;
    const events = track(el, ['input', 'change']);
    await press(el, inputOf(el));
    expect(el.open).to.equal(true);
    await press(el, dayOf(el, '2026-09-30'));
    expect([el.value, new FormData(form).get('day'), events.length]).to.deep.equal(['2026-09-30', '2026-09-30', 2]);
    expect([el.open, el.shadowRoot!.activeElement === inputOf(el)]).to.deep.equal([false, true]);
  });

  it('keeps focus on the chosen day while a time may follow', async () => {
    const el = await clientFixture<WaPcsDateInput>(
      html`<wa-pcs-date-input mode="datetime" locale="en-US" value="2026-10-14T09:00"></wa-pcs-date-input>`,
    );
    await press(el, inputOf(el));
    await press(el, dayOf(el, '2026-11-03'));
    expect([el.value, el.open]).to.deep.equal(['2026-11-03T09:00', true]);
    expect(pickerOf(el).shadowRoot!.activeElement).to.equal(dayOf(el, '2026-11-03'));
  });

  it('closes on Escape with focus in the field, and on a click outside with focus there', async () => {
    const el = await clientFixture<WaPcsDateInput>(
      html`<wa-pcs-date-input locale="en-US" value="2026-10-14"></wa-pcs-date-input>`,
    );
    const outside = document.createElement('input');
    outside.style.cssText = 'position: fixed; right: 0; bottom: 0; width: 3rem;';
    document.body.append(outside);

    await press(el, inputOf(el));
    await sendKeys({ press: 'ArrowDown' });
    await settle(el);
    expect(el.shadowRoot!.activeElement).to.equal(pickerOf(el));
    await sendKeys({ press: 'Escape' });
    await settle(el);
    expect([el.open, el.shadowRoot!.activeElement === inputOf(el)]).to.deep.equal([false, true]);

    await press(el, inputOf(el));
    expect(el.open).to.equal(true);
    await press(el, outside);
    expect([el.open, document.activeElement === outside, el.value]).to.deep.equal([false, true, '2026-10-14']);
    outside.remove();
  });
});
