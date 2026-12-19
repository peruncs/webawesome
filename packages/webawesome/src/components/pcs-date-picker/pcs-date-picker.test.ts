// Tests assert localized labels and sample names.
// cspell:disable

import { aTimeout, expect } from '@open-wc/testing';
import { html, type TemplateResult } from 'lit';
import { fixtures } from '../../internal/test/fixture.js';
import type WaPcsDatePicker from './pcs-date-picker.js';

const datePickerCtor = () => customElements.get('wa-pcs-date-picker') as typeof WaPcsDatePicker;

function dayCell(el: WaPcsDatePicker, iso: string): HTMLElement {
  return el.shadowRoot!.querySelector(`.day[data-iso="${iso}"]`) as HTMLElement;
}

function tabbableIso(el: WaPcsDatePicker): string {
  return (el.shadowRoot!.querySelector('.day[tabindex="0"]') as HTMLElement | null)?.dataset.iso ?? '';
}

function track(el: EventTarget, types: string[]): Event[] {
  const events: Event[] = [];

  for (const type of types) {
    el.addEventListener(type, event => events.push(event));
  }

  return events;
}

async function settle(el: WaPcsDatePicker): Promise<void> {
  await el.updateComplete;
  await aTimeout(20);
  await el.updateComplete;
}

function pressKey(el: WaPcsDatePicker, key: string, options: KeyboardEventInit = {}): void {
  const target =
    (el.shadowRoot!.activeElement as HTMLElement | null) ?? el.shadowRoot!.querySelector('.cell[tabindex="0"]');

  (target ?? el).dispatchEvent(
    new KeyboardEvent('keydown', { key, bubbles: true, composed: true, cancelable: true, ...options }),
  );
}

for (const fixture of fixtures) {
  describe(`wa-pcs-date-picker with "${fixture.type}" rendering`, () => {
    const render = (template: TemplateResult) => fixture<WaPcsDatePicker>(template);

    it('renders the month of the value and selects a single day with one input/change pair', async () => {
      const el = await render(html`<wa-pcs-date-picker value="2026-10-10"></wa-pcs-date-picker>`);
      const events = track(el, ['input', 'change']);

      expect(el.value).to.equal('2026-10-10');
      expect(el.from).to.equal('2026-10-10');
      expect(el.to).to.equal('');
      expect(dayCell(el, '2026-10-10')).to.exist;
      expect(dayCell(el, '2026-10-10').getAttribute('aria-selected')).to.equal('true');
      expect(el.shadowRoot!.querySelector('[part~="calendar"]')).to.exist;
      expect(el.shadowRoot!.querySelector('[part~="navigation"]')).to.exist;
      expect(el.shadowRoot!.querySelectorAll('[part~="month"]').length).to.equal(1);
      expect(el.shadowRoot!.querySelectorAll('[part~="weekdays"]').length).to.equal(1);
      expect(el.shadowRoot!.querySelectorAll('[part~="day"]').length).to.equal(42);

      dayCell(el, '2026-10-15').click();
      await el.updateComplete;

      expect(el.value).to.equal('2026-10-15');
      expect(el.from).to.equal('2026-10-15');
      expect(events.map(event => event.type)).to.deep.equal(['input', 'change']);
      expect(events.every(event => event.bubbles && event.composed)).to.equal(true);
      expect(dayCell(el, '2026-10-15').getAttribute('aria-selected')).to.equal('true');
      expect(dayCell(el, '2026-10-10').getAttribute('aria-selected')).to.equal('false');
    });

    it('does not emit events for programmatic value assignments and ignores invalid values', async () => {
      const el = await render(html`<wa-pcs-date-picker value="2026-10-10"></wa-pcs-date-picker>`);
      const events = track(el, ['input', 'change']);

      el.value = '2026-11-02';
      await el.updateComplete;

      expect(el.value).to.equal('2026-11-02');
      expect(el.from).to.equal('2026-11-02');
      expect(dayCell(el, '2026-11-02').getAttribute('aria-selected')).to.equal('true');
      expect(dayCell(el, '2026-10-10')).to.equal(null);
      expect(events.length).to.equal(0);

      el.value = 'not-a-date';
      await el.updateComplete;

      expect(el.value).to.equal('');
      expect(el.from).to.equal('');
      expect(events.length).to.equal(0);

      el.value = '2026-10-10T14:30';
      await el.updateComplete;

      expect(el.value).to.equal('2026-10-10');
    });

    it('supports range selection with a pending start, hover preview and swap', async () => {
      const el = await render(html`<wa-pcs-date-picker range value="2026-10-08/2026-10-15"></wa-pcs-date-picker>`);

      expect(el.value).to.equal('2026-10-08/2026-10-15');
      expect(el.from).to.equal('2026-10-08');
      expect(el.to).to.equal('2026-10-15');
      expect(dayCell(el, '2026-10-10').classList.contains('in-range')).to.equal(true);
      expect(dayCell(el, '2026-10-08').classList.contains('range-start')).to.equal(true);
      expect(dayCell(el, '2026-10-15').classList.contains('range-end')).to.equal(true);

      const events = track(el, ['input', 'change']);

      // First click starts a new range and emits nothing yet.
      dayCell(el, '2026-10-20').click();
      await el.updateComplete;

      expect(el.value).to.equal('2026-10-08/2026-10-15');
      expect(events.length).to.equal(0);
      expect(dayCell(el, '2026-10-20').getAttribute('aria-selected')).to.equal('true');
      expect(dayCell(el, '2026-10-20').classList.contains('range-start')).to.equal(false);

      // Hovering previews the other end.
      dayCell(el, '2026-10-12').dispatchEvent(new PointerEvent('pointerenter'));
      await el.updateComplete;

      expect(dayCell(el, '2026-10-14').classList.contains('in-range')).to.equal(true);
      expect(dayCell(el, '2026-10-12').classList.contains('range-start')).to.equal(true);
      expect(dayCell(el, '2026-10-20').classList.contains('range-end')).to.equal(true);

      // The second click completes, swaps the earlier day forward and emits one pair.
      dayCell(el, '2026-10-12').click();
      await el.updateComplete;

      expect(el.value).to.equal('2026-10-12/2026-10-20');
      expect(el.from).to.equal('2026-10-12');
      expect(el.to).to.equal('2026-10-20');
      expect(events.map(event => event.type)).to.deep.equal(['input', 'change']);
      expect(dayCell(el, '2026-10-16').classList.contains('in-range')).to.equal(true);
    });

    it('allows a same-day range and resets pending when focus leaves the calendar', async () => {
      const el = await render(html`<wa-pcs-date-picker range min="2026-10-01" max="2026-10-31"></wa-pcs-date-picker>`);
      const events = track(el, ['input', 'change']);

      dayCell(el, '2026-10-10').click();
      await el.updateComplete;
      expect(events.length).to.equal(0);

      dayCell(el, '2026-10-10').click();
      await settle(el);

      expect(el.value).to.equal('2026-10-10/2026-10-10');
      expect(el.from).to.equal('2026-10-10');
      expect(el.to).to.equal('2026-10-10');
      expect(events.map(event => event.type)).to.deep.equal(['input', 'change']);

      // A pending start is dropped when focus moves outside the calendar.
      dayCell(el, '2026-10-20').click();
      await settle(el);
      expect(dayCell(el, '2026-10-20').getAttribute('aria-selected')).to.equal('true');

      const outside = document.createElement('button');
      document.body.append(outside);
      const focused = el.shadowRoot!.querySelector('[tabindex="0"]') as HTMLElement;
      focused.focus();
      await aTimeout(10);
      outside.focus();
      await settle(el);

      expect(dayCell(el, '2026-10-20').getAttribute('aria-selected')).to.equal('false');
      expect(el.value).to.equal('2026-10-10/2026-10-10');
      outside.remove();
    });

    it('rejects invalid range values and handles reversed or partial intervals', async () => {
      const el = await render(html`<wa-pcs-date-picker range value="2026-10-05/2026-10-01"></wa-pcs-date-picker>`);
      expect(el.value).to.equal('');
      expect(el.from).to.equal('');
      expect(el.to).to.equal('');

      el.value = '2026-10-01';
      await el.updateComplete;
      expect(el.value).to.equal('');

      el.value = '2026-10-01T14:30/2026-10-05T16:00';
      await el.updateComplete;
      expect(el.value).to.equal('2026-10-01/2026-10-05');

      el.value = '2026-10-01/2026-10-02/2026-10-03';
      await el.updateComplete;
      expect(el.value).to.equal('');
    });

    it('marks min/max and isDateDisabled days unavailable and skips them with the keyboard', async () => {
      const el = await render(
        html`<wa-pcs-date-picker value="2026-10-10" min="2026-10-05" max="2026-10-20"></wa-pcs-date-picker>`,
      );

      expect(dayCell(el, '2026-10-04').getAttribute('aria-disabled')).to.equal('true');
      expect(dayCell(el, '2026-10-21').getAttribute('aria-disabled')).to.equal('true');
      expect(dayCell(el, '2026-10-10').getAttribute('aria-disabled')).to.equal('false');

      const events = track(el, ['input', 'change']);
      dayCell(el, '2026-10-04').click();
      dayCell(el, '2026-10-21').click();
      await el.updateComplete;
      expect(el.value).to.equal('2026-10-10');
      expect(events.length).to.equal(0);

      el.isDateDisabled = iso => iso.endsWith('-12');
      await el.updateComplete;

      expect(dayCell(el, '2026-10-12').getAttribute('aria-disabled')).to.equal('true');
      dayCell(el, '2026-10-12').click();
      await el.updateComplete;
      expect(el.value).to.equal('2026-10-10');
      expect(events.length).to.equal(0);

      el.focusDay('2026-10-11');
      await settle(el);
      expect(tabbableIso(el)).to.equal('2026-10-11');

      pressKey(el, 'ArrowRight');
      await settle(el);
      expect(tabbableIso(el)).to.equal('2026-10-13', 'skips the unavailable day');

      pressKey(el, 'ArrowLeft');
      await settle(el);
      expect(tabbableIso(el)).to.equal('2026-10-11');
    });

    it('navigates days, months and years and updates keyboard movement', async () => {
      const el = await render(html`<wa-pcs-date-picker value="2026-10-10"></wa-pcs-date-picker>`);
      const title = () => el.shadowRoot!.querySelector('.title') as HTMLButtonElement;
      const next = () => el.shadowRoot!.querySelector('.nav.next') as HTMLButtonElement;
      const prev = () => el.shadowRoot!.querySelector('.nav.prev') as HTMLButtonElement;

      el.focusDay('2026-10-14');
      await settle(el);

      pressKey(el, 'ArrowRight');
      await settle(el);
      expect(tabbableIso(el)).to.equal('2026-10-15');

      pressKey(el, 'PageDown');
      await settle(el);
      expect(tabbableIso(el)).to.equal('2026-11-15');

      pressKey(el, 'PageUp', { shiftKey: true });
      await settle(el);
      expect(tabbableIso(el)).to.equal('2025-11-15');

      pressKey(el, 'Home');
      await settle(el);
      expect(tabbableIso(el)).to.equal('2025-11-09');

      pressKey(el, 'End');
      await settle(el);
      expect(tabbableIso(el)).to.equal('2025-11-15');

      el.focusDay('2026-10-10');
      await settle(el);
      expect(el.shadowRoot!.querySelectorAll('.cell.month').length).to.equal(0);

      title().click();
      await settle(el);
      expect(el.shadowRoot!.querySelectorAll('.cell.month').length).to.equal(12);

      (el.shadowRoot!.querySelector('.cell.month[data-month="2"]') as HTMLElement).click();
      await settle(el);
      expect(dayCell(el, '2026-03-01')).to.exist;

      // Cursor stays on the 14th, so the next month is April.
      next().click();
      await settle(el);
      expect(dayCell(el, '2026-04-10')).to.exist;
      expect((title().querySelector('.title-text') as HTMLElement).textContent).to.contain('April 2026');

      prev().click();
      await settle(el);
      expect(dayCell(el, '2026-03-10')).to.exist;

      title().click();
      await settle(el);
      title().click();
      await settle(el);
      expect(el.shadowRoot!.querySelectorAll('.cell.year').length).to.equal(12);

      (el.shadowRoot!.querySelector('.cell.year[data-year="2028"]') as HTMLElement).click();
      await settle(el);
      expect(el.shadowRoot!.querySelectorAll('.cell.month').length).to.equal(12);

      (el.shadowRoot!.querySelector('.cell.month[data-month="0"]') as HTMLElement).click();
      await settle(el);
      expect(dayCell(el, '2028-01-10')).to.exist;
    });

    it('flips left and right arrows in RTL', async () => {
      const el = await render(html`<wa-pcs-date-picker dir="rtl" value="2026-10-14"></wa-pcs-date-picker>`);

      el.focusDay('2026-10-14');
      await settle(el);
      expect(tabbableIso(el)).to.equal('2026-10-14');

      pressKey(el, 'ArrowRight');
      await settle(el);
      expect(tabbableIso(el)).to.equal('2026-10-13');

      pressKey(el, 'ArrowLeft');
      await settle(el);
      expect(tabbableIso(el)).to.equal('2026-10-14');
    });

    it('does not move or select while disabled', async () => {
      const el = await render(html`<wa-pcs-date-picker disabled value="2026-10-10"></wa-pcs-date-picker>`);
      const events = track(el, ['input', 'change']);

      expect(el.shadowRoot!.querySelector('.day[tabindex="0"]')).to.equal(null);
      dayCell(el, '2026-10-15').click();
      await el.updateComplete;

      expect(el.value).to.equal('2026-10-10');
      expect(events.length).to.equal(0);
    });

    it('emits wa-focus-day with a UTC-midnight date when a day receives focus', async () => {
      const el = await render(html`<wa-pcs-date-picker value="2026-10-10"></wa-pcs-date-picker>`);
      const events = track(el, ['wa-focus-day']);

      el.focusDay('2026-10-14');
      await settle(el);

      expect(events.length).to.equal(1);
      const detail = (events[0] as CustomEvent<{ date: Date }>).detail;
      expect(detail.date).to.be.instanceOf(Date);
      expect(detail.date.toISOString()).to.equal('2026-10-14T00:00:00.000Z');
      expect(detail.date.getUTCFullYear()).to.equal(2026);
      expect(detail.date.getUTCMonth()).to.equal(9);
      expect(detail.date.getUTCDate()).to.equal(14);
      expect(events[0].bubbles).to.equal(true);
      expect(events[0].composed).to.equal(true);

      pressKey(el, 'ArrowRight');
      await settle(el);
      expect(events.length).to.equal(2);
      expect((events[1] as CustomEvent<{ date: Date }>).detail.date.toISOString()).to.equal('2026-10-15T00:00:00.000Z');
    });

    it('focuses the current day with focus() and supports focusDay()', async () => {
      const el = await render(html`<wa-pcs-date-picker value="2026-10-10"></wa-pcs-date-picker>`);

      el.focus();
      await settle(el);
      expect((el.shadowRoot!.activeElement as HTMLElement | null)?.dataset.iso).to.equal('2026-10-10');

      el.focusDay('2026-12-03');
      await settle(el);
      expect(el.value).to.equal('2026-10-10', 'focusing does not change the value');
      expect(tabbableIso(el)).to.equal('2026-12-03');
      expect((el.shadowRoot!.activeElement as HTMLElement | null)?.dataset.iso).to.equal('2026-12-03');
    });

    it('renders two months when months is 2', async () => {
      const el = await render(html`<wa-pcs-date-picker range value="2026-10-08/2026-10-15"></wa-pcs-date-picker>`);

      el.months = 2;
      await el.updateComplete;

      const months = el.shadowRoot!.querySelectorAll('[part~="month"]');
      expect(months.length).to.equal(2);
      expect(months[1].getAttribute('aria-label')).to.equal('November 2026');
      expect(dayCell(el, '2026-11-01')).to.exist;
      expect(el.shadowRoot!.querySelectorAll('.placeholder').length).to.be.greaterThan(0);
      expect(dayCell(el, '2026-10-15').getAttribute('aria-selected')).to.equal('true');
    });

    it('localizes labels, supports labels overrides and per-class defaultLabels', async () => {
      const el = await render(html`<wa-pcs-date-picker lang="bg" value="2026-10-10"></wa-pcs-date-picker>`);
      const prev = () => el.shadowRoot!.querySelector('.nav.prev') as HTMLButtonElement;
      const title = () => el.shadowRoot!.querySelector('.title') as HTMLButtonElement;

      expect(prev().getAttribute('aria-label')).to.equal('Предишен месец');
      expect(title().getAttribute('aria-label')).to.contain('Промени изгледа:');

      el.labels = { previousMonth: 'Назад', viewTitle: 'Изглед: {value}' };
      await el.updateComplete;
      expect(prev().getAttribute('aria-label')).to.equal('Назад');
      expect(title().getAttribute('aria-label')).to.match(/^Изглед: /);
      expect(title().getAttribute('aria-label')).to.not.contain('{value}');

      el.setAttribute('labels', '{bad json');
      await el.updateComplete;
      expect(prev().getAttribute('aria-label')).to.equal('Предишен месец');

      datePickerCtor().defaultLabels = { previousMonth: 'Prev!' };

      try {
        await el.updateComplete;
        expect(prev().getAttribute('aria-label')).to.equal('Prev!');

        el.labels = { previousMonth: 'Назад' };
        await el.updateComplete;
        expect(prev().getAttribute('aria-label')).to.equal('Назад');

        el.removeAttribute('labels');
        await el.updateComplete;
        expect(prev().getAttribute('aria-label')).to.equal('Prev!');
      } finally {
        datePickerCtor().defaultLabels = {};
      }

      await el.updateComplete;
      expect(prev().getAttribute('aria-label')).to.equal('Предишен месец');
    });

    it('starts the week and names days by locale', async () => {
      const el = await render(html`<wa-pcs-date-picker locale="de-DE" value="2026-10-10"></wa-pcs-date-picker>`);
      const weekdays = [...el.shadowRoot!.querySelectorAll('.weekday')];

      expect(weekdays.length).to.equal(7);
      expect(weekdays[0].getAttribute('aria-label')).to.equal('Montag');
      expect(weekdays[6].getAttribute('aria-label')).to.equal('Sonntag');
      expect(el.shadowRoot!.querySelector('.cell.month') as HTMLElement | null).to.equal(null);
    });

    it('passes accessibility checks', async () => {
      const el = await render(html`<wa-pcs-date-picker value="2026-10-10" min="2026-10-05"></wa-pcs-date-picker>`);

      await expect(el).to.be.accessible();
    });
  });
}
