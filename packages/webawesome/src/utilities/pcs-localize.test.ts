// Tests assert localized labels and sample names.
// cspell:disable

import { expect } from '@open-wc/testing';
import {
  getPcsDefaultLabels,
  getPcsTranslation,
  PcsLocalizeController,
  registerPcsTranslation,
  setPcsDefaultLabels,
} from './pcs-localize.js';

class LocalizeHost {
  lang = '';
  dir = '';
  labels?: unknown;
  updates = 0;

  addController() {}

  requestUpdate() {
    this.updates += 1;
  }
}

class DefaultLabelsHost extends LocalizeHost {}

const STORE_SYMBOL = Symbol.for('peruncs.webawesome.localize');

function controllerFor(host: LocalizeHost): PcsLocalizeController {
  return new PcsLocalizeController(host as never);
}

function removeLocale(locale: string) {
  const store = (globalThis as Record<PropertyKey, unknown>)[STORE_SYMBOL] as {
    catalog: Map<string, unknown>;
  };

  store.catalog.delete(locale);
}

describe('PcsLocalizeController', () => {
  it('resolves built-in Bulgarian and English per host without leaking overrides', () => {
    const bgHost = new DefaultLabelsHost();
    bgHost.lang = 'bg-BG';
    bgHost.labels = { done: 'Първи' };
    const enHost = new DefaultLabelsHost();
    enHost.lang = 'en';

    const bg = controllerFor(bgHost);
    const en = controllerFor(enHost);

    expect(bg.term('done')).to.equal('Първи');
    expect(en.term('done')).to.equal('Done');
    expect(bg.term('chooseDate')).to.equal('Изберете дата');
    expect(en.term('chooseDate')).to.equal('Choose date');
    expect(bg.term('presets.today')).to.equal('Днес');
    expect(en.term('presets.today')).to.equal('Today');
    expect(enHost.updates).to.equal(0);
  });

  it('accepts early and late translation registration and refreshes connected hosts', () => {
    registerPcsTranslation('tlh', { chooseDate: 'Early picker' });
    const earlyHost = new LocalizeHost();
    earlyHost.lang = 'tlh';
    const early = controllerFor(earlyHost);
    early.hostConnected();
    expect(early.term('chooseDate')).to.equal('Early picker');

    const lateHost = new LocalizeHost();
    lateHost.lang = 'tla';
    const late = controllerFor(lateHost);
    late.hostConnected();
    expect(late.term('chooseDate')).to.equal('Choose date');
    const before = lateHost.updates;

    expect(registerPcsTranslation('tla', { chooseDate: 'Late picker' })).to.equal(true);
    expect(lateHost.updates).to.be.greaterThan(before);
    expect(late.term('chooseDate')).to.equal('Late picker');
    expect(getPcsTranslation('tlh')).to.deep.equal({ chooseDate: 'Early picker' });

    early.hostDisconnected();
    late.hostDisconnected();
    removeLocale('tlh');
    removeLocale('tla');
  });

  it('rejects invalid locales and empty patches', () => {
    expect(registerPcsTranslation('not a locale!', { chooseDate: 'x' })).to.equal(false);
    expect(registerPcsTranslation('tlh', { unknown: 'x' } as never)).to.equal(false);
  });

  it('applies live lang, dir, defaultLabels and per-element overrides by priority', () => {
    const host = new DefaultLabelsHost();
    host.lang = 'en';
    const localize = controllerFor(host);
    localize.hostConnected();

    expect(localize.term('chooseDate')).to.equal('Choose date');
    expect(localize.dir()).to.equal('ltr');

    setPcsDefaultLabels(DefaultLabelsHost, { chooseDate: 'Class default' });
    expect(getPcsDefaultLabels(DefaultLabelsHost)).to.deep.equal({ chooseDate: 'Class default' });
    expect(localize.term('chooseDate')).to.equal('Class default');

    host.lang = 'bg-BG';
    host.dir = 'rtl';
    expect(localize.lang()).to.equal('bg-bg');
    expect(localize.dir()).to.equal('rtl');
    expect(localize.term('chooseDate')).to.equal('Class default');

    host.labels = { chooseDate: 'Element override' };
    expect(localize.term('chooseDate')).to.equal('Element override');
    host.labels = undefined;
    expect(localize.term('chooseDate')).to.equal('Class default');

    setPcsDefaultLabels(DefaultLabelsHost, {});
    expect(localize.term('chooseDate')).to.equal('Изберете дата');

    localize.hostDisconnected();
  });

  it('unsubscribes disconnected hosts and refreshes on reconnect', () => {
    const host = new DefaultLabelsHost();
    host.lang = 'tla';
    const localize = controllerFor(host);
    localize.hostConnected();
    const before = host.updates;

    localize.hostDisconnected();
    registerPcsTranslation('tla', { chooseDate: 'While away' });
    expect(host.updates).to.equal(before);

    localize.hostConnected();
    const connectedAt = host.updates;
    setPcsDefaultLabels(DefaultLabelsHost, { done: 'Back' });
    expect(host.updates).to.be.greaterThan(connectedAt);
    expect(localize.term('done')).to.equal('Back');

    localize.hostDisconnected();
    setPcsDefaultLabels(DefaultLabelsHost, {});
    removeLocale('tla');
  });

  it('shares the global store with a separately evaluated module copy', async () => {
    const url = new URL('/dist-cdn/utilities/pcs-localize.js?copy=2', location.href).href;
    const copy = (await import(/* @vite-ignore */ url)) as typeof import('./pcs-localize.js');
    expect(copy).to.not.equal(await import('./pcs-localize.js'));

    const host = new LocalizeHost();
    host.lang = 'tlx';
    const localize = controllerFor(host);
    localize.hostConnected();
    expect(localize.term('chooseDate')).to.equal('Choose date');

    expect(copy.registerPcsTranslation('tlx', { chooseDate: 'Shared store' })).to.equal(true);
    expect(getPcsTranslation('tlx')).to.deep.equal({ chooseDate: 'Shared store' });
    expect(copy.getPcsTranslation('bg')).to.include({ chooseDate: 'Изберете дата' });
    expect(localize.term('chooseDate')).to.equal('Shared store');

    localize.hostDisconnected();
    removeLocale('tlx');
  });

  it('initializes built-in translations only once per shared registry', async () => {
    const previousBg = getPcsTranslation('bg');
    expect(registerPcsTranslation('bg', { chooseDate: 'Потребителска дата' })).to.equal(true);

    const url = new URL('/dist-cdn/utilities/pcs-localize.js?copy=builtins', location.href).href;
    const copy = (await import(/* @vite-ignore */ url)) as typeof import('./pcs-localize.js');
    expect(copy.getPcsTranslation('bg')).to.include({ chooseDate: 'Потребителска дата' });
    expect(getPcsTranslation('bg')).to.include({ chooseDate: 'Потребителска дата' });

    if (previousBg) {
      registerPcsTranslation('bg', previousBg);
    } else {
      removeLocale('bg');
    }
  });

  it('caches resolved labels until host language, overrides or registry revision change', () => {
    const host = new LocalizeHost();
    host.lang = 'en';
    host.labels = { done: 'First', presets: { today: 'Today' } };
    const localize = controllerFor(host);
    const first = localize.labels();
    expect(localize.labels()).to.equal(first);
    expect(localize.term('presets.today')).to.equal('Today');

    host.labels = { done: 'Second' };
    const second = localize.labels();
    expect(second).to.not.equal(first);
    expect(localize.term('done')).to.equal('Second');

    host.lang = 'bg-BG';
    const third = localize.labels();
    expect(third).to.not.equal(second);
    expect(localize.term('chooseDate')).to.equal('Изберете дата');

    registerPcsTranslation('tlw', { chooseDate: 'Registry' });
    host.lang = 'tlw';
    expect(localize.term('chooseDate')).to.equal('Registry');
    registerPcsTranslation('tlw', { chooseDate: 'Registry updated' });
    expect(localize.term('chooseDate')).to.equal('Registry updated');
    removeLocale('tlw');
  });
});
