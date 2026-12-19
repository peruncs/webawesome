// Tests assert localized labels and sample names.
// cspell:disable

import { aTimeout, expect } from '@open-wc/testing';
import { html, type TemplateResult } from 'lit';
import { fixtures } from '../../internal/test/fixture.js';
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
  return el.shadowRoot!.querySelector('input.display-input') as HTMLInputElement;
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

for (const fixture of fixtures) {
  describe(`wa-pcs-date-input with "${fixture.type}" rendering`, () => {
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
        'display-input',
        'input',
        'clear-button',
        'toggle-button',
        'popup',
        'presets',
        'calendar',
        'time',
        'hint',
      ]) {
        expect(part(el, name), name).to.exist;
      }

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
      expect(part(withDatetime, 'time')!.hidden).to.equal(true);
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
      const hour = el.shadowRoot!.querySelector('input.hour') as HTMLInputElement;
      const minute = el.shadowRoot!.querySelector('input.minute') as HTMLInputElement;
      expect(hour.value).to.equal('2');
      expect(minute.value).to.equal('33');

      const periodButtons = [...el.shadowRoot!.querySelectorAll('.period-button')] as HTMLButtonElement[];
      expect(periodButtons.length).to.equal(2);
      expect(periodButtons[1].getAttribute('aria-pressed')).to.equal('true');
      expect(part(el, 'period')).to.equal(null);

      const events = track(el, ['input', 'change']);

      minute.value = '37';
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
      expect((el.shadowRoot!.querySelector('input.hour') as HTMLInputElement).value).to.equal('23');
      const period = el.shadowRoot!.querySelector('.period') as HTMLElement;
      expect(period.hidden).to.equal(true);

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
      expect((twelve.shadowRoot!.querySelector('input.hour') as HTMLInputElement).value).to.equal('2');
      expect((twelve.shadowRoot!.querySelector('.period') as HTMLElement).hidden).to.equal(false);

      const steps = await render(
        html`<wa-pcs-date-input minutes-step="0" hour-cycle="weird" locale="en-US"></wa-pcs-date-input>`,
      );
      expect(steps.minutesStep).to.equal(1);
      expect(steps.hourCycle).to.equal('locale');

      steps.setAttribute('minutes-step', '99');
      steps.setAttribute('hour-cycle', '24');
      await steps.updateComplete;
      expect(steps.minutesStep).to.equal(30);
      expect(steps.hourCycle).to.equal('24');

      steps.removeAttribute('minutes-step');
      steps.removeAttribute('hour-cycle');
      await steps.updateComplete;
      expect(steps.minutesStep).to.equal(1);
      expect(steps.hourCycle).to.equal('locale');

      steps.minutesStep = 0;
      expect(steps.minutesStep).to.equal(1);
      steps.minutesStep = 45;
      expect(steps.minutesStep).to.equal(30);
      steps.hourCycle = 'nonsense';
      expect(steps.hourCycle).to.equal('locale');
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

      el.labels = { presets: { today: 'Heute' } };
      await el.updateComplete;
      expect(presetsOf(el)[0].textContent!.trim()).to.equal('Heute');
      el.labels = {};
      await el.updateComplete;
      expect(presetsOf(el)[0].textContent!.trim()).to.equal('Today');

      await openPopup(el);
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
      expect(part(el, 'presets')!.hidden).to.equal(false);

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
      await settle(el);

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
      await single.updateComplete;
      expect(presetsOf(single).length).to.equal(0);
      expect(part(single, 'presets')!.hidden).to.equal(true);
    });

    it('opens and closes the popup with events, focus return and Escape restore', async () => {
      const el = await render(html`<wa-pcs-date-input value="2026-10-10" locale="en-US"></wa-pcs-date-input>`);
      const events = track(el, ['input', 'change', 'wa-show', 'wa-hide', 'wa-focus-day']);

      clickButton(el, '[part~="toggle-button"]');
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

      clickButton(el, '[part~="toggle-button"]');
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
      expect(picker.months).to.equal(window.matchMedia('(min-width: 44em)').matches ? 2 : 1);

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
      expect(done.hidden).to.equal(false);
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
      (el.shadowRoot!.querySelector('.clear-action') as HTMLButtonElement).click();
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
      expect((readOnly.shadowRoot!.querySelector('[part~="toggle-button"]') as HTMLButtonElement).disabled).to.equal(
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
      expect((disabled.shadowRoot!.querySelector('[part~="toggle-button"]') as HTMLButtonElement).disabled).to.equal(
        true,
      );
      inputOf(disabled).click();
      await settle(disabled);
      expect(disabled.open).to.equal(false);
      await disabled.show();
      expect(disabled.open).to.equal(false);
    });

    it('localizes for Bulgarian, applies labels overrides and per-class defaultLabels', async () => {
      const bg = await render(html`<wa-pcs-date-input lang="bg" locale="bg" value="2026-10-10"></wa-pcs-date-input>`);

      expect(inputOf(bg).value).to.match(/^10\.10\.2026/);
      expect(
        (bg.shadowRoot!.querySelector('[part~="toggle-button"]') as HTMLButtonElement).getAttribute('aria-label'),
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
        (el.shadowRoot!.querySelector('[part~="toggle-button"]') as HTMLButtonElement).getAttribute('aria-label'),
      ).to.equal('Pick a date');
      expect(
        (el.shadowRoot!.querySelector('[part~="clear-button"]') as HTMLButtonElement).getAttribute('aria-label'),
      ).to.equal('Erase');

      el.setAttribute('labels', '{bad json');
      await el.updateComplete;
      expect(
        (el.shadowRoot!.querySelector('[part~="toggle-button"]') as HTMLButtonElement).getAttribute('aria-label'),
      ).to.equal('Choose date');

      dateInputCtor().defaultLabels = { chooseDate: 'Pick!' };

      try {
        await el.updateComplete;
        expect(
          (el.shadowRoot!.querySelector('[part~="toggle-button"]') as HTMLButtonElement).getAttribute('aria-label'),
        ).to.equal('Pick!');

        el.labels = { chooseDate: 'Pick a date' };
        await el.updateComplete;
        expect(
          (el.shadowRoot!.querySelector('[part~="toggle-button"]') as HTMLButtonElement).getAttribute('aria-label'),
        ).to.equal('Pick a date');

        el.removeAttribute('labels');
        await el.updateComplete;
        expect(
          (el.shadowRoot!.querySelector('[part~="toggle-button"]') as HTMLButtonElement).getAttribute('aria-label'),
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
