// Tests assert localized labels and sample names.
// cspell:disable

import { aTimeout, expect } from '@open-wc/testing';
import { resetMouse, sendKeys } from '@web/test-runner-commands';
import { html, type TemplateResult } from 'lit';
import { waitForComponent } from '../../../../../peruncs/test/component-loaded.js';
import { clientFixture, fixtures } from '../../internal/test/fixture.js';
import { clickOnElement } from '../../internal/test/pointer-utilities.js';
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

waitForComponent('wa-pcs-date-picker');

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

      (el.shadowRoot!.querySelector('.cell.month[data-iso^="2026-03"]') as HTMLElement).click();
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

      (el.shadowRoot!.querySelector('.cell.year[data-iso^="2028"]') as HTMLElement).click();
      await settle(el);
      expect(el.shadowRoot!.querySelectorAll('.cell.month').length).to.equal(12);

      (el.shadowRoot!.querySelector('.cell.month[data-iso^="2028-01"]') as HTMLElement).click();
      await settle(el);
      expect(dayCell(el, '2028-01-10')).to.exist;
    });

    it('returns from the months and years to the day that has the cursor', async () => {
      for (const months of [1, 2]) {
        const el = await render(html`<wa-pcs-date-picker locale="en-GB" value="2026-10-14"></wa-pcs-date-picker>`);
        el.months = months;
        await settle(el);
        const click = async (selector: string) => {
          el.shadowRoot!.querySelector<HTMLElement>(selector)!.click();
          await settle(el);
        };
        const state = () => [
          el.shadowRoot!.querySelector('.title-text')!.textContent!.includes('2027'),
          tabbableIso(el),
          (el.shadowRoot!.activeElement as HTMLElement | null)?.dataset.iso,
        ];

        await click('.title');
        await click('.nav.next');
        await click('.title');
        await click('.title');
        expect(state(), `${months} months`).to.deep.equal([true, '2027-10-14', '2027-10-14']);

        pressKey(el, 'ArrowRight');
        await settle(el);
        expect(tabbableIso(el)).to.equal('2027-10-15');
      }
    });

    it('never ends a range with a first day that became unavailable', async () => {
      const blocked = new Set<string>();
      const isDateDisabled = (iso: string) => blocked.has(iso);

      for (const [name, change, days] of [
        ['min', el => (el.min = '2026-10-12'), [14, 16]],
        ['max', el => (el.max = '2026-10-08'), [4, 6]],
        ['a new function', el => (el.isDateDisabled = iso => iso === '2026-10-10'), [14, 16]],
        ['the same function', () => blocked.add('2026-10-10'), [14, 16]],
      ] as [string, (el: WaPcsDatePicker) => unknown, number[]][]) {
        const el = await render(html`<wa-pcs-date-picker range value="2026-10-01/2026-10-02"></wa-pcs-date-picker>`);
        const events = track(el, ['input', 'change']);
        const isSelected = (iso: string) => dayCell(el, iso).getAttribute('aria-selected') === 'true';
        const [first, second] = days.map(day => `2026-10-${String(day).padStart(2, '0')}`);
        const click = async (iso: string) => {
          dayCell(el, iso).click();
          await settle(el);
        };
        blocked.clear();
        el.isDateDisabled = isDateDisabled;
        await settle(el);
        await click('2026-10-10');
        expect(isSelected('2026-10-10'), name).to.equal(true);

        change(el);
        await settle(el);

        if (name !== 'the same function') {
          expect(isSelected('2026-10-10'), `${name}, dropped`).to.equal(false);
        }

        await click(first);
        expect([el.value, events.length, isSelected(first)], `${name}, starts again`).to.deep.equal([
          '2026-10-01/2026-10-02',
          0,
          true,
        ]);
        await click(second);
        expect(el.value, name).to.equal(`${first}/${second}`);
        expect(events.map(event => event.type)).to.deep.equal(['input', 'change']);
      }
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

    it('moves Home and End to the first and last day of the week that can be chosen, in both directions', async () => {
      for (const dir of ['ltr', 'rtl']) {
        const el = await render(
          html`<wa-pcs-date-picker dir=${dir} locale="en-GB" value="2026-10-14"></wa-pcs-date-picker>`,
        );
        const press = async (key: string) => {
          el.focusDay('2026-10-14');
          await settle(el);
          pressKey(el, key);
          await settle(el);

          return tabbableIso(el);
        };

        // The week is Monday 12 to Sunday 18 October.
        el.isDateDisabled = iso => ['2026-10-12', '2026-10-18'].includes(iso);
        expect([await press('Home'), await press('End')], dir).to.deep.equal(['2026-10-13', '2026-10-17']);
        el.min = '2026-10-13';
        el.max = '2026-10-16';
        expect([await press('Home'), await press('End')], `${dir}, limits`).to.deep.equal(['2026-10-13', '2026-10-16']);
        el.isDateDisabled = () => true;
        expect([await press('Home'), await press('End')], `${dir}, no day`).to.deep.equal(['2026-10-14', '2026-10-14']);
      }
    });

    it('ends at the years 1000 and 9999 in every view', async () => {
      for (const [value, edge, other, keys] of [
        ['1000-01-01', 'prev', 'next', ['ArrowLeft', 'ArrowUp', 'PageUp']],
        ['9999-12-31', 'next', 'prev', ['ArrowRight', 'ArrowDown', 'PageDown']],
      ] as const) {
        for (const months of [1, 2]) {
          const el = await render(html`<wa-pcs-date-picker locale="en-GB" value=${value}></wa-pcs-date-picker>`);
          el.months = months;
          await settle(el);
          const all = (selector: string) => [...el.shadowRoot!.querySelectorAll<HTMLElement>(selector)];
          const nav = (button: string) => el.shadowRoot!.querySelector<HTMLButtonElement>(`.nav.${button}`)!;
          const expectEdge = (view: string, cells: string) => {
            const note = `${value}, ${months} months, ${view}`;
            expect(
              all(cells).every(cell => /^[1-9]\d{3}-\d\d-\d\d$/.test(cell.dataset.iso!)),
              note,
            ).to.equal(true);
            expect([nav(edge).disabled, nav(other).disabled], note).to.deep.equal([true, false]);
          };

          expect(all('.month[role="grid"]')).to.have.lengthOf(months);
          expect(all('.week-row').every(row => row.children.length === 7)).to.equal(true);
          expectEdge('days', '.cell.day');
          el.focusDay(value);
          await settle(el);

          for (const key of [...keys, 'Home', 'End']) {
            pressKey(el, key);
            await settle(el);
            expect(tabbableIso(el), key).to.match(/^(1000-01|9999-12)-/);
            el.focusDay(value);
            await settle(el);
          }

          for (const [view, cells, count] of [
            ['months', '.cell.month', 12],
            ['years', '.cell.year', 11],
          ] as const) {
            el.shadowRoot!.querySelector<HTMLElement>('.title')!.click();
            await settle(el);
            expect(all(cells)).to.have.lengthOf(count);
            expectEdge(view, cells);
            keys.forEach(key => pressKey(el, key));
            await settle(el);
            expect(el.shadowRoot!.querySelector('.cell[tabindex="0"]'), view).to.exist;
          }

          nav(other).click();
          await settle(el);
          expect(nav(edge).disabled, 'one page away').to.equal(false);
          nav(edge).click();
          await settle(el);
          expectEdge('years again', '.cell.year');
        }
      }
    });

    it('points the previous and next arrows with the text direction', async () => {
      const iconOf = (el: WaPcsDatePicker, button: string) =>
        el.shadowRoot!.querySelector(`.nav.${button} wa-icon`)!.getAttribute('name');
      const ltr = await render(html`<wa-pcs-date-picker></wa-pcs-date-picker>`);
      const rtl = await render(html`<wa-pcs-date-picker dir="rtl"></wa-pcs-date-picker>`);

      expect([iconOf(ltr, 'prev'), iconOf(ltr, 'next')]).to.deep.equal(['chevron-left', 'chevron-right']);
      expect([iconOf(rtl, 'prev'), iconOf(rtl, 'next')]).to.deep.equal(['chevron-right', 'chevron-left']);
    });

    it('moves by whole rows and skips unavailable cells in the month view', async () => {
      const el = await render(html`<wa-pcs-date-picker value="2026-10-10" min="2026-05-01"></wa-pcs-date-picker>`);
      const current = () => (el.shadowRoot!.activeElement as HTMLElement).dataset.iso!.slice(0, 7);
      (el.shadowRoot!.querySelector('.title') as HTMLElement).click();
      await settle(el);
      expect(current()).to.equal('2026-10');

      pressKey(el, 'ArrowUp');
      await settle(el);
      expect(current()).to.equal('2026-06', 'four months to a row');

      const before = el.shadowRoot!.querySelector('.cell.month[data-iso^="2026-02"]') as HTMLElement;
      expect(before.getAttribute('aria-disabled')).to.equal('true');
      before.click();
      await settle(el);
      expect(el.shadowRoot!.querySelectorAll('.cell.month').length).to.equal(12, 'the view does not change');
    });

    it('stops at days that cannot be chosen instead of searching on', async () => {
      const el = await render(html`<wa-pcs-date-picker value="2026-10-10"></wa-pcs-date-picker>`);
      el.isDateDisabled = iso => iso !== '2026-10-10';
      await el.updateComplete;
      el.focusDay('2026-10-10');
      await settle(el);

      pressKey(el, 'ArrowRight');
      await settle(el);
      expect(tabbableIso(el)).to.equal('2026-10-10');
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

// `click()` skips the focus that a pointer gives to a day before the click.
describe('wa-pcs-date-picker with a real pointer and keyboard', () => {
  afterEach(() => resetMouse());

  const render = (template: TemplateResult) => clientFixture<WaPcsDatePicker>(template);
  const press = async (el: WaPcsDatePicker, target: string) => {
    const isDay = /^\d/.test(target);
    await clickOnElement(isDay ? dayCell(el, target) : el.shadowRoot!.querySelector(target)!);
    await settle(el);
  };
  const titleOf = (el: WaPcsDatePicker) => el.shadowRoot!.querySelector('.title-text')!.textContent;
  const focusedIso = (el: WaPcsDatePicker) => (el.shadowRoot!.activeElement as HTMLElement | null)?.dataset.iso;

  it('selects the day under the pointer, also one of the month before or after', async () => {
    for (const [day, month, next] of [
      ['2026-09-27', 'September 2026', '2026-09-28'],
      ['2026-10-20', 'October 2026', '2026-10-21'],
      ['2026-11-07', 'November 2026', '2026-11-08'],
    ]) {
      const el = await render(html`<wa-pcs-date-picker locale="en-US" value="2026-10-14"></wa-pcs-date-picker>`);
      const events = track(el, ['input', 'change']);
      await press(el, day);
      expect([el.value, titleOf(el), focusedIso(el), tabbableIso(el)]).to.deep.equal([day, month, day, day]);
      expect(events.map(event => event.type)).to.deep.equal(['input', 'change']);

      await sendKeys({ press: 'ArrowRight' });
      await sendKeys({ press: 'Enter' });
      await settle(el);
      expect([el.value, focusedIso(el)], 'keyboard').to.deep.equal([next, next]);
      // The next one has to be inside the window.
      el.remove();
    }
  });

  it('selects a range whose days are in the month before and after', async () => {
    const el = await render(html`<wa-pcs-date-picker locale="en-US" range></wa-pcs-date-picker>`);
    const events = track(el, ['input', 'change']);
    el.focusDay('2026-10-14');
    await settle(el);
    await press(el, '2026-09-29');
    expect([el.value, events.length, titleOf(el), focusedIso(el)]).to.deep.equal([
      '',
      0,
      'September 2026',
      '2026-09-29',
    ]);
    await press(el, '2026-10-02');
    expect([el.value, titleOf(el), focusedIso(el)]).to.deep.equal([
      '2026-09-29/2026-10-02',
      'October 2026',
      '2026-10-02',
    ]);
    expect(events.length).to.equal(2);
  });

  it('stays on its month after a click on an unavailable day, and turns the page from there', async () => {
    for (const [day, button, month, limits] of [
      ['2026-09-30', '.nav.next', 'November 2026', { isDateDisabled: (iso: string) => iso === '2026-09-30' }],
      ['2026-11-07', '.nav.prev', 'September 2026', { isDateDisabled: (iso: string) => iso === '2026-11-07' }],
      ['2026-09-30', '.nav.next', 'November 2026', { min: '2026-10-01' }],
      ['2026-11-07', '.nav.prev', 'September 2026', { max: '2026-10-31' }],
    ] as const) {
      const el = await render(html`<wa-pcs-date-picker locale="en-US" value="2026-10-14"></wa-pcs-date-picker>`);
      const events = track(el, ['input', 'change']);
      Object.assign(el, limits);
      await settle(el);
      await press(el, day);
      expect([el.value, events.length, titleOf(el)], day).to.deep.equal(['2026-10-14', 0, 'October 2026']);
      await press(el, button);
      expect(titleOf(el), button).to.equal(month);
      const tabbable = dayCell(el, tabbableIso(el));
      expect(tabbable.classList.contains('outside'), `${day}, then ${button}`).to.equal(false);
      el.remove();
    }
  });

  it('moves with the keys from the unavailable day that was clicked, and never the other way at a limit', async () => {
    const min = { min: '2026-10-01' };
    const max = { max: '2026-10-31' };
    const noFirst = { ...min, isDateDisabled: (iso: string) => iso === '2026-10-01' };
    const single = { isDateDisabled: (iso: string) => iso === '2026-09-30' };

    // The days that the keys go to, or '' for a key that stays.
    for (const [dir, limits, day, moves] of [
      ['ltr', min, '2026-09-30', { ArrowRight: '2026-10-01', ArrowLeft: '', ArrowDown: '2026-10-07', ArrowUp: '' }],
      ['ltr', min, '2026-09-30', { PageDown: '2026-10-30', PageUp: '', Home: '2026-10-01', End: '2026-10-03' }],
      ['ltr', min, '2026-09-27', { ArrowRight: '2026-10-01' }],
      ['ltr', max, '2026-11-01', { ArrowLeft: '2026-10-31', ArrowRight: '', ArrowUp: '2026-10-25', ArrowDown: '' }],
      ['ltr', max, '2026-11-01', { PageUp: '2026-10-01', PageDown: '', Home: '', End: '' }],
      ['ltr', noFirst, '2026-09-30', { ArrowRight: '2026-10-02', ArrowLeft: '' }],
      ['ltr', single, '2026-09-30', { ArrowRight: '2026-10-01', ArrowLeft: '2026-09-29' }],
      ['rtl', min, '2026-09-30', { ArrowLeft: '2026-10-01', ArrowRight: '' }],
      ['rtl', max, '2026-11-01', { ArrowRight: '2026-10-31', ArrowLeft: '' }],
    ] as [string, object, string, Record<string, string>][]) {
      for (const [key, expected] of Object.entries(moves)) {
        const note = `${dir} ${JSON.stringify(limits)} ${day} ${key}`;
        const el = await render(
          html`<wa-pcs-date-picker dir=${dir} locale="en-US" value="2026-10-14"></wa-pcs-date-picker>`,
        );
        const keys = track(el, ['keydown']);
        const events = track(el, ['input', 'change']);
        Object.assign(el, limits);
        await settle(el);
        await press(el, day);
        expect(focusedIso(el), note).to.equal(day);
        await sendKeys({ press: key });
        await settle(el);
        expect([focusedIso(el), keys[0].defaultPrevented], note).to.deep.equal([expected || day, true]);
        await sendKeys({ press: 'Enter' });
        await settle(el);
        expect([el.value, events.length], `${note}, Enter`).to.deep.equal(expected ? [expected, 2] : ['2026-10-14', 0]);
        el.remove();
      }
    }
  }).timeout(20_000);

  it('keeps to whole years with Shift when the day of the next year cannot be chosen', async () => {
    for (const [key, blocked, expected] of [
      ['PageDown', '2027-10-14', '2028-10-14'],
      ['PageUp', '2025-10-14', '2024-10-14'],
    ]) {
      const el = await render(html`<wa-pcs-date-picker locale="en-US" value="2026-10-14"></wa-pcs-date-picker>`);
      el.isDateDisabled = iso => iso === blocked;
      await settle(el);
      el.focus();
      await sendKeys({ press: `Shift+${key}` });
      await settle(el);
      expect(focusedIso(el), key).to.equal(expected);
      el.remove();
    }
  });

  it('moves from the unavailable month or year that has the focus', async () => {
    for (const [titles, cell, key, expected] of [
      [1, '2026-08', 'ArrowRight', '2026-10'],
      [1, '2026-08', 'ArrowLeft', '2026-08'],
      [1, '2026-08', 'Home', '2026-10'],
      [2, '2024', 'ArrowRight', '2026'],
      [2, '2024', 'ArrowLeft', '2024'],
    ] as const) {
      const el = await render(
        html`<wa-pcs-date-picker locale="en-US" value="2026-10-14" min="2026-10-05"></wa-pcs-date-picker>`,
      );

      for (let count = 0; count < titles; count++) {
        await press(el, '.title');
      }

      // WebKit on macOS gives a button no focus on a click.
      el.shadowRoot!.querySelector<HTMLElement>(`.cell[data-iso^="${cell}"]`)!.focus();
      await sendKeys({ press: key });
      await settle(el);
      expect(focusedIso(el)?.slice(0, cell.length), `${cell} ${key}`).to.equal(expected);
      el.remove();
    }
  });

  it('keeps two months in place when a day before a new minimum is clicked', async () => {
    const el = await render(html`<wa-pcs-date-picker locale="en-US" value="2026-10-14"></wa-pcs-date-picker>`);
    const events = track(el, ['input', 'change']);
    el.months = 2;
    await settle(el);
    el.focusDay('2026-11-06');
    await settle(el);
    el.min = '2026-11-05';
    await settle(el);
    const title = titleOf(el);
    await press(el, '2026-10-12');
    expect([el.value, events.length, titleOf(el)]).to.deep.equal(['2026-10-14', 0, title]);
  });
});
