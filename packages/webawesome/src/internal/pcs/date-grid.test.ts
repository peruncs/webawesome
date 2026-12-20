// Tests assert localized labels and sample names.
// cspell:disable

import { expect } from '@open-wc/testing';
import * as grid from './date-grid.js';

describe('pcs date-grid logic', () => {
  it('parseIso accepts only real calendar days', () => {
    expect(grid.parseIso('2028-02-29')).to.deep.equal({ y: 2028, m: 1, d: 29 });

    for (const bad of [
      '2027-02-29',
      '2026-13-01',
      '2026-00-10',
      '2026-04-31',
      '26-01-01',
      '2026-1-1',
      '',
      null,
      undefined,
    ]) {
      expect(grid.parseIso(bad)).to.equal(null, String(bad));
    }

    expect(grid.parseIso('1900-02-29')).to.equal(null, '1900 is not a leap year');
    expect(grid.parseIso('2000-02-29')).to.not.equal(null, '2000 is a leap year');
  });

  it('parseDateTime handles date-only, minutes, seconds and rejects bad times', () => {
    expect(grid.parseDateTime('2026-10-10')).to.deep.equal({ date: '2026-10-10', time: null });
    expect(grid.parseDateTime('2026-10-10T14:30')).to.deep.equal({ date: '2026-10-10', time: '14:30' });
    expect(grid.parseDateTime('2026-10-10 14:30:15')).to.deep.equal({ date: '2026-10-10', time: '14:30' });
    expect(grid.parseDateTime('2026-10-10T14:30:59')).to.deep.equal({ date: '2026-10-10', time: '14:30' });
    expect(grid.parseDateTime('2026-10-10T24:00')).to.equal(null);
    expect(grid.parseDateTime('2026-10-10T12:60')).to.equal(null);
    expect(grid.parseDateTime('2026-10-10T12:30:60')).to.equal(null);
    expect(grid.parseDateTime('2026-10-10T12:30:99')).to.equal(null);
    expect(grid.parseDateTime('2026-02-30')).to.equal(null);
  });

  it('normalizeDateBound and normalizeDateTimeBound share one strict parser', () => {
    expect(grid.normalizeDateBound('2026-10-15')).to.equal('2026-10-15');
    expect(grid.normalizeDateBound(' 2026-10-15 ')).to.equal('2026-10-15');
    expect(grid.normalizeDateBound('2026-10-15T12:30')).to.equal('2026-10-15');
    for (const bad of ['2026-10-15garbage', '2026-10-15T25:00', '2026-02-30', '', null, undefined, 20261015]) {
      expect(grid.normalizeDateBound(bad)).to.equal('', String(bad));
    }

    expect(grid.normalizeDateTimeBound('2026-10-15T12:30')).to.equal('2026-10-15T12:30');
    expect(grid.normalizeDateTimeBound('2026-10-15 12:30:59')).to.equal('2026-10-15T12:30');
    for (const bad of [
      '2026-10-15garbage',
      '2026-10-15T12:30:60',
      '2026-10-15T12:30garbage',
      '2026-10-15T12:60',
      null,
    ]) {
      expect(grid.normalizeDateTimeBound(bad)).to.equal('', String(bad));
    }
  });

  it('addDays and addMonths cross month, year and leap boundaries', () => {
    expect(grid.addDays('2026-12-31', 1)).to.equal('2027-01-01');
    expect(grid.addDays('2028-03-01', -1)).to.equal('2028-02-29');
    expect(grid.addDays('2026-03-29', 1)).to.equal('2026-03-30', 'no DST drift');
    expect(grid.addMonths('2026-01-31', 1)).to.equal('2026-02-28');
    expect(grid.addMonths('2028-01-31', 1)).to.equal('2028-02-29');
    expect(grid.addMonths('2026-01-15', -1)).to.equal('2025-12-15');
    expect(grid.addMonths('2026-10-10', 24)).to.equal('2028-10-10');
    expect(grid.addMonths('2026-10-10', -120)).to.equal('2016-10-10');
  });

  it('weekdayNames uses distinct narrow labels for long short-form locales only', () => {
    // Engines ship different Arabic short names: Chromium's are all long, some of WebKit's have three letters.
    const saturday = Date.UTC(2001, 0, 6);
    const arabic = (weekday: 'short' | 'narrow' | 'long') =>
      Array.from({ length: 7 }, (_, day) =>
        new Intl.DateTimeFormat('ar', { weekday, timeZone: 'UTC' }).format(saturday + day * 86_400_000),
      );
    const allLong = arabic('short').every(name => name.length > 4);
    const names = grid.weekdayNames('ar', 6);
    expect(names.map(name => name.short)).to.deep.equal(arabic(allLong ? 'narrow' : 'short'));
    expect(names.map(name => name.long)).to.deep.equal(arabic('long'));
    expect(grid.weekdayNames('en-US', 1).map(name => name.short)).to.deep.equal([
      'Mon',
      'Tue',
      'Wed',
      'Thu',
      'Fri',
      'Sat',
      'Sun',
    ]);
    for (const locale of ['lv', 'sw', 'km']) {
      const names = grid.weekdayNames(locale, 1);

      expect(new Set(names.map(name => name.short)).size).to.equal(7);
    }
  });

  it('monthGrid is six aligned weeks starting on the requested weekday', () => {
    const monday = grid.monthGrid('2026-10-15', 1); // 2026-10-01 is a Thursday
    expect(monday.length).to.equal(42);
    expect(monday[0].iso).to.equal('2026-09-28');
    expect(monday[3].iso).to.equal('2026-10-01');
    expect(monday.filter(c => c.inMonth).length).to.equal(31);
    expect(monday.every((c, i) => i === 0 || c.iso === grid.addDays(monday[i - 1].iso, 1))).to.equal(true);

    const sunday = grid.monthGrid('2026-10-15', 0);
    expect(sunday[0].iso).to.equal('2026-09-27');
    expect(grid.weekday(sunday[0].iso)).to.equal(0);
  });

  it('monthGrid starts on the 1st when the month begins on firstDay', () => {
    const g = grid.monthGrid('2026-06-10', 1); // 2026-06-01 is a Monday
    expect(g[0].iso).to.equal('2026-06-01');
    expect(g[0].inMonth).to.equal(true);
  });

  it('clamp keeps dates inside optional bounds', () => {
    expect(grid.clamp('2026-01-01', '2026-02-01', '2026-03-01')).to.equal('2026-02-01');
    expect(grid.clamp('2026-05-01', '2026-02-01', '2026-03-01')).to.equal('2026-03-01');
    expect(grid.clamp('2026-02-10', '2026-02-01', '2026-03-01')).to.equal('2026-02-10');
    expect(grid.clamp('2026-02-10', '', '')).to.equal('2026-02-10');
  });

  it('nextRange starts, completes, restarts and swaps', () => {
    const range = grid.nextRange({ from: '', to: '' }, '2026-10-10');
    expect(range).to.deep.equal({ from: '2026-10-10', to: '' });
    expect(grid.nextRange(range, '2026-10-15')).to.deep.equal({ from: '2026-10-10', to: '2026-10-15' });
    expect(grid.nextRange(range, '2026-10-05')).to.deep.equal({ from: '2026-10-05', to: '2026-10-10' });
    expect(grid.nextRange(range, '2026-10-10')).to.deep.equal(
      { from: '2026-10-10', to: '2026-10-10' },
      'single-day range',
    );
    expect(grid.nextRange({ from: '2026-10-10', to: '2026-10-15' }, '2026-11-01')).to.deep.equal({
      from: '2026-11-01',
      to: '',
    });
  });

  it('parseInterval requires ordered valid ends', () => {
    expect(grid.parseInterval('2026-10-01/2026-10-05')).to.deep.equal(['2026-10-01', '2026-10-05']);
    expect(grid.parseInterval('2026-10-05/2026-10-01')).to.equal(null);
    expect(grid.parseInterval('2026-10-01')).to.equal(null);
    expect(grid.parseInterval('2026-10-01/2026-10-02/2026-10-03')).to.equal(null);
    expect(grid.parseInterval('2026-10-01T14:30/2026-10-05T16:00')).to.deep.equal(['2026-10-01', '2026-10-05']);
    expect(grid.isBetween('2026-10-03', '2026-10-01', '2026-10-05')).to.equal(true);
    expect(grid.isBetween('2026-10-01', '2026-10-01', '2026-10-05')).to.equal(false);
    expect(grid.isBetween('2026-10-03', '2026-10-01', '')).to.equal(false);
  });

  it('week info and names follow the locale', () => {
    expect(grid.firstDayOf('en-US')).to.equal(0);
    expect(grid.firstDayOf('bg')).to.equal(1);
    expect(grid.firstDayOf('de-DE')).to.equal(1);
    expect(grid.weekdayNames('en-US', 1)[0].long).to.equal('Monday');
    expect(grid.weekdayNames('en-US', 0)[0].long).to.equal('Sunday');
    expect(grid.monthName('en-US', 9)).to.equal('October');
    expect(grid.monthName('bg', 0)).to.equal('януари');
    expect(grid.longDate('2026-10-10', 'en-US')).to.equal('Saturday, October 10, 2026');

    // Non-Gregorian default locales (Buddhist in th-TH, Persian in fa-IR) still format Gregorian months and years.
    expect(grid.longDate('2026-10-10', 'th-TH')).to.match(/2026/);
    expect(grid.longDate('2026-10-10', 'th-TH')).to.not.match(/2569/);
    expect(grid.longDate('2026-10-10', 'fa-IR')).to.equal(
      new Intl.DateTimeFormat('fa-IR', { dateStyle: 'full', timeZone: 'UTC', calendar: 'gregory' }).format(
        Date.UTC(2026, 9, 10),
      ),
    );
    expect(grid.monthName('fa-IR', 0)).to.not.equal(
      new Intl.DateTimeFormat('fa-IR', { month: 'long', timeZone: 'UTC', calendar: 'persian' }).format(
        Date.UTC(2001, 0, 1),
      ),
    );
  });

  it('format and typed parse round-trip per locale', () => {
    // th-TH defaults to the Buddhist calendar and fa-IR to the Persian one: both must still round-trip the Gregorian ISO date.
    for (const locale of ['en-US', 'en-GB', 'de-DE', 'bg', 'ja', 'ar-EG', 'th-TH', 'fa-IR']) {
      for (const iso of ['2026-10-10', '2028-02-29', '2026-01-03']) {
        const text = grid.formatDate(iso, locale);
        expect(text).to.match(/^[\d\s./\-,‎‏؜]+\S*/, `${locale} numerals are Latin: ${text}`);
        expect(grid.parseTypedDate(text, locale)).to.equal(iso, `${locale}: ${text}`);
      }
    }

    expect(grid.dateOrder('en-US')).to.deep.equal(['month', 'day', 'year']);
    expect(grid.dateOrder('de-DE')).to.deep.equal(['day', 'month', 'year']);
    expect(grid.dateOrder('ja')).to.deep.equal(['year', 'month', 'day']);
  });

  it('parseTypedDate accepts ISO, short years and rejects impossible dates', () => {
    expect(grid.parseTypedDate('2026-10-10', 'en-US')).to.equal('2026-10-10');
    expect(grid.parseTypedDate('10/3/2026', 'en-US')).to.equal('2026-10-03');
    expect(grid.parseTypedDate('3.10.26', 'de-DE')).to.equal('2026-10-03');
    expect(grid.parseTypedDate('10.10.2026 г.', 'bg')).to.equal('2026-10-10');

    for (const bad of ['31/02/2026', '13/13/2026', 'tomorrow', '', '10/10', '1/2/3/4']) {
      expect(grid.parseTypedDate(bad, 'en-US')).to.equal(null, bad);
    }

    expect(grid.parseTypedDate('31.02.2026', 'de-DE')).to.equal(null);
  });

  it('parseTyped reads single, date-time and range text', () => {
    expect(grid.parseTyped('10/10/2026', 'en-US')).to.deep.equal({ from: '2026-10-10', to: '', time: null });
    expect(grid.parseTyped('10/10/2026 9:05', 'en-US', { withTime: true })).to.deep.equal({
      from: '2026-10-10',
      to: '',
      time: '09:05',
    });
    expect(grid.parseTyped('2026-10-10T14:30', 'en-US', { withTime: true })).to.deep.equal({
      from: '2026-10-10',
      to: '',
      time: '14:30',
    });
    expect(grid.parseTyped('10/10/2026 25:00', 'en-US', { withTime: true })).to.equal(null);
    expect(grid.parseTyped('10/10/2026', 'en-US', { withTime: true })).to.deep.equal({
      from: '2026-10-10',
      to: '',
      time: null,
    });

    const range = { range: true };
    expect(grid.parseTyped('10/01/2026 – 10/05/2026', 'en-US', range)).to.deep.equal({
      from: '2026-10-01',
      to: '2026-10-05',
      time: null,
    });
    expect(grid.parseTyped('2026-10-01 - 2026-10-05', 'en-US', range)).to.deep.equal({
      from: '2026-10-01',
      to: '2026-10-05',
      time: null,
    });
    expect(grid.parseTyped('2026-10-01/2026-10-05', 'en-US', range)).to.deep.equal({
      from: '2026-10-01',
      to: '2026-10-05',
      time: null,
    });
    expect(grid.parseTyped('2026-10-05 – 2026-10-01', 'en-US', range)).to.equal(null);
    expect(grid.parseTyped('2026-10-05', 'en-US', range)).to.equal(null);
  });

  it('datePattern mirrors the locale order for the placeholder', () => {
    expect(grid.datePattern('en-US')).to.equal('mm/dd/yyyy');
    expect(grid.datePattern('de-DE')).to.equal('dd.mm.yyyy');
    expect(grid.datePattern('ja')).to.equal('yyyy/mm/dd');
    expect(grid.datePattern('bg')).to.match(/^dd\.mm\.yyyy/);
    expect(grid.datePattern('de-DE', { day: 'TT', month: 'MM', year: 'JJJJ' })).to.equal('TT.MM.JJJJ');
  });

  it('snapMinutes rounds to the step and never reaches 60', () => {
    expect(grid.snapMinutes(33, 5)).to.equal(35);
    expect(grid.snapMinutes(59, 5)).to.equal(55);
    expect(grid.snapMinutes(59, 30)).to.equal(30);
    expect(grid.snapMinutes(44, 30)).to.equal(30);
    expect(grid.snapMinutes(59, 1)).to.equal(59);
    expect(grid.snapMinutes(0, 15)).to.equal(0);

    for (const step of [1, 2, 5, 10, 15, 20, 30]) {
      for (let mi = 0; mi < 60; mi++) {
        expect(grid.snapMinutes(mi, step)).to.be.at.most(59, `${mi}/${step}`);
      }
    }
  });

  it('rangePresets are inclusive ranges relative to today', () => {
    const byId = Object.fromEntries(grid.rangePresets('2026-10-10').map(p => [p.id, p]));
    expect(byId.today).to.deep.equal({ id: 'today', from: '2026-10-10', to: '2026-10-10' });
    expect([byId.yesterday.from, byId.yesterday.to]).to.deep.equal(['2026-10-09', '2026-10-09']);
    expect([byId.last7.from, byId.last7.to]).to.deep.equal(['2026-10-04', '2026-10-10']);
    expect([byId.last30.from, byId.last30.to]).to.deep.equal(['2026-09-11', '2026-10-10']);
    expect([byId.thisMonth.from, byId.thisMonth.to]).to.deep.equal(['2026-10-01', '2026-10-31']);
    expect([byId.lastMonth.from, byId.lastMonth.to]).to.deep.equal(['2026-09-01', '2026-09-30']);
    expect([byId.next7.from, byId.next7.to]).to.deep.equal(['2026-10-10', '2026-10-16']);
    expect([byId.next30.from, byId.next30.to]).to.deep.equal(['2026-10-10', '2026-11-08']);
    expect(grid.rangePresets('2026-01-15').find(p => p.id === 'lastMonth')?.to).to.equal('2025-12-31');
    expect(grid.rangePresets('2028-03-10').find(p => p.id === 'lastMonth')?.to).to.equal('2028-02-29');
  });

  it('12-hour clock detection, formatting and parsing', () => {
    expect(grid.usesHour12('en-US')).to.equal(true);
    expect(grid.usesHour12('de-DE')).to.equal(false);
    expect(grid.usesHour12('bg')).to.equal(false);
    expect(grid.dayPeriods('en-US')).to.deep.equal({ am: 'AM', pm: 'PM' });
    expect(grid.formatClock('14:30', true, 'en-US')).to.equal('2:30 PM');
    expect(grid.formatClock('00:05', true, 'en-US')).to.equal('12:05 AM');
    expect(grid.formatClock('12:00', true, 'en-US')).to.equal('12:00 PM');
    expect(grid.formatClock('14:30', false, 'de-DE')).to.equal('14:30');
    expect(grid.hourOnClockFace(0)).to.equal(12);
    expect(grid.hourOnClockFace(13)).to.equal(1);

    for (const [text, expected] of [
      ['2:30 PM', '14:30'],
      ['2:30 pm', '14:30'],
      ['2:30p', '14:30'],
      ['12:15 AM', '00:15'],
      ['12:15 PM', '12:15'],
      ['14:30', '14:30'],
      ['9:05', '09:05'],
      ['2:30\u202fPM', '14:30'],
    ]) {
      expect(grid.parseClock(text, 'en-US')).to.equal(expected, text);
    }

    for (const bad of ['13:00 PM', '0:30 AM', '25:00', '12:60', '2:30 xm', 'noon', '']) {
      expect(grid.parseClock(bad, 'en-US')).to.equal(null, bad);
    }

    for (const locale of ['en-US', 'en-GB', 'bg', 'ar-EG', 'ja']) {
      const { am, pm } = grid.dayPeriods(locale);
      expect(grid.parseClock(`3:10 ${pm}`, locale)).to.equal('15:10', `${locale} ${pm}`);
      expect(grid.parseClock(`3:10 ${am}`, locale)).to.equal('03:10', `${locale} ${am}`);
    }
  });

  it('parseTyped reads 12-hour date-times', () => {
    expect(grid.parseTyped('10/10/2026 2:30 PM', 'en-US', { withTime: true })).to.deep.equal({
      from: '2026-10-10',
      to: '',
      time: '14:30',
    });
    expect(grid.parseTyped('10/10/2026 2:30\u202fPM', 'en-US', { withTime: true })).to.deep.equal({
      from: '2026-10-10',
      to: '',
      time: '14:30',
    });
    expect(grid.parseTyped('10.10.2026 г. 14:30', 'bg', { withTime: true })).to.deep.equal({
      from: '2026-10-10',
      to: '',
      time: '14:30',
    });
    expect(grid.parseTyped('10/10/2026 13:00 PM', 'en-US', { withTime: true })).to.equal(null);
  });

  it('stepTimeByMinutes carries into the hour and wraps at midnight', () => {
    const up = (time: string, step = 5) => grid.stepTimeByMinutes(time, 1, step);
    const down = (time: string, step = 5) => grid.stepTimeByMinutes(time, -1, step);
    expect(up('23:55')).to.equal('00:00');
    expect(up('14:55')).to.equal('15:00');
    expect(down('00:00')).to.equal('23:55');
    expect(down('15:00')).to.equal('14:55');
    expect(up('14:33')).to.equal('14:35', 'snaps onto the step grid');
    expect(down('14:33')).to.equal('14:30');
    expect(up('14:30')).to.equal('14:35');
    expect(down('14:30')).to.equal('14:25');
    expect(up('11:59', 1)).to.equal('12:00');
    expect(up('09:45', 30)).to.equal('10:00');
    expect(down('10:00', 30)).to.equal('09:30');

    for (const step of [1, 2, 5, 10, 15, 20, 30]) {
      for (let t = 0; t < 1440; t += 7) {
        const time = grid.formatTime(Math.floor(t / 60), t % 60);

        for (const direction of [1, -1]) {
          expect(grid.parseTime(grid.stepTimeByMinutes(time, direction, step))).to.not.equal(
            null,
            `${time} ${direction} ${step}`,
          );
        }
      }
    }
  });

  it('nextCursor moves by day, week, month and year per view', () => {
    const days = (key: string, options = {}) => grid.nextCursor('days', key, '2026-10-14', options); // a Wednesday
    expect(days('ArrowRight')).to.equal('2026-10-15');
    expect(days('ArrowLeft')).to.equal('2026-10-13');
    expect(days('ArrowDown')).to.equal('2026-10-21');
    expect(days('ArrowUp')).to.equal('2026-10-07');
    expect(days('PageDown')).to.equal('2026-11-14');
    expect(days('PageUp', { shift: true })).to.equal('2025-10-14');
    expect(days('ArrowRight', { rtl: true })).to.equal('2026-10-13', 'right-to-left flips the arrows');
    expect(days('ArrowDown', { rtl: true })).to.equal('2026-10-21', 'vertical movement is not mirrored');
    expect(grid.nextCursor('days', 'PageDown', '2026-01-31')).to.equal(
      '2026-02-28',
      'clamps the day into a shorter month',
    );
    expect(days('Tab')).to.equal(null);
    expect(days('a')).to.equal(null);

    expect(grid.nextCursor('months', 'ArrowDown', '2026-10-14')).to.equal('2027-02-14', 'four months to a row');
    expect(grid.nextCursor('months', 'Home', '2026-10-14')).to.equal('2026-01-14');
    expect(grid.nextCursor('months', 'End', '2026-10-14')).to.equal('2026-12-14');
    expect(grid.nextCursor('months', 'ArrowRight', '2026-10-14', { rtl: true })).to.equal('2026-09-14');
    expect(grid.nextCursor('years', 'ArrowRight', '2026-10-14')).to.equal('2027-10-14');
    expect(grid.nextCursor('years', 'ArrowDown', '2026-10-14')).to.equal('2030-10-14', 'four years to a row');
    expect(grid.nextCursor('years', 'PageUp', '2026-10-14')).to.equal('2016-10-14');
    expect(grid.nextCursor('years', 'Home', '2026-10-14')).to.equal(null);
    expect(grid.nextCursor('months', 'ArrowUp', 'not-a-date')).to.equal(null);
  });

  it('weekOf starts on the requested weekday', () => {
    const ends = (firstDay: number) => [0, 6].map(index => grid.weekOf('2026-10-14', firstDay)[index]);
    expect(ends(1)).to.deep.equal(['2026-10-12', '2026-10-18']);
    expect(ends(0)).to.deep.equal(['2026-10-11', '2026-10-17']);
  });

  it('has no day before the year 1000 or after 9999', () => {
    const [first, last] = ['1000-01-01', '9999-12-31'];
    expect([grid.addDays(first, -1), grid.addMonths(first, -1), grid.addMonths(first, -120)]).to.deep.equal([
      '',
      '',
      '',
    ]);
    expect([grid.addDays(last, 1), grid.addMonths(last, 1), grid.addMonths(last, 120)]).to.deep.equal(['', '', '']);
    expect([grid.addDays(first, 1), grid.addMonths(last, -1)]).to.deep.equal(['1000-01-02', '9999-11-30']);
    expect(grid.nextCursor('days', 'ArrowLeft', first)).to.equal('');
    expect(grid.nextCursor('years', 'PageDown', last)).to.equal('');
    expect(grid.isUnavailable('', { min: '', max: '' })).to.equal(true);

    // 1000-01-01 is a Wednesday and 9999-12-31 a Friday.
    const start = grid.monthGrid(first, 1);
    expect(start.slice(0, 3).map(cell => cell.iso)).to.deep.equal(['', '', first]);
    const end = grid.monthGrid(last, 1);
    expect(end.filter(cell => cell.iso).pop()!.iso).to.equal(last);
    expect([start.length, end.length]).to.deep.equal([42, 42]);
    expect(grid.weekOf(last, 1)).to.deep.equal(['9999-12-27', '9999-12-28', '9999-12-29', '9999-12-30', last, '', '']);
  });

  it('isUnavailable combines open bounds with the custom check', () => {
    const limits = { min: '2026-10-05', max: '', isDateDisabled: (iso: string) => iso.endsWith('-12') };
    expect(grid.isUnavailable('2026-10-04', limits)).to.equal(true);
    expect(grid.isUnavailable('2026-10-05', limits)).to.equal(false);
    expect(grid.isUnavailable('2030-01-12', limits)).to.equal(true);
    expect(grid.isUnavailable('2030-01-13', limits)).to.equal(false);
  });

  it('resolveLocale skips missing and malformed locales', () => {
    expect(grid.resolveLocale('', 'de-de')).to.equal('de-DE');
    expect(grid.resolveLocale('not a locale', 'bg')).to.equal('bg');
    expect(grid.resolveLocale('', '')).to.equal('en');
  });

  it('dayMarks describes selection, range band and today for a cell', () => {
    const range = { range: true, from: '2026-10-08', to: '2026-10-15', today: '2026-10-10' };
    expect(grid.dayMarks('2026-10-08', range)).to.deep.equal({
      selected: true,
      inRange: false,
      rangeStart: true,
      rangeEnd: false,
      today: false,
    });
    expect(grid.dayMarks('2026-10-10', range)).to.deep.equal({
      selected: false,
      inRange: true,
      rangeStart: false,
      rangeEnd: false,
      today: true,
    });
    expect(grid.dayMarks('2026-10-15', range).rangeEnd).to.equal(true);
    expect(grid.dayMarks('2026-10-16', range).inRange).to.equal(false);

    // choosing: only the first click is known, the hovered day is the other end, even when it is earlier
    const choosing = { range: true, from: '2026-10-20', to: '2026-10-12' };
    expect(grid.dayMarks('2026-10-14', choosing).inRange).to.equal(true);
    expect(grid.dayMarks('2026-10-12', choosing).rangeStart).to.equal(true);
    expect(grid.dayMarks('2026-10-20', choosing).rangeEnd).to.equal(true);

    // a single start without a hovered end is selected but not yet a band
    const pending = { range: true, from: '2026-10-20', to: '' };
    expect([
      grid.dayMarks('2026-10-20', pending).selected,
      grid.dayMarks('2026-10-20', pending).rangeStart,
    ]).to.deep.equal([true, false]);

    // single mode
    expect(grid.dayMarks('2026-10-10', { from: '2026-10-10' })).to.include({ selected: true, rangeStart: false });
  });

  it('UTC focus helpers use UTC calendar fields', () => {
    const date = grid.isoToUtcDate('2026-10-10');
    expect(date.toISOString()).to.equal('2026-10-10T00:00:00.000Z');
  });
});
