// cspell:ignore peruncs wählen heute

import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { isServer } from 'lit';
import {
  PCS_BUILTIN_TRANSLATIONS,
  PCS_LABEL_DEFAULTS,
  type PcsPresetKey,
  type PcsTermKey,
} from '../internal/pcs/catalog.js';
import { mergePcsLabels, sanitizePcsLabels, type PcsLabels } from '../internal/pcs/labels.js';
import { LocalizeController as CoreLocalizeController } from './localize.js';

/** Label texts by key, as accepted by the `labels` property, `defaultLabels` and `registerPcsTranslation()`. */
export type { PcsLabels };

type PcsLocalizeHost = ReactiveControllerHost & HTMLElement & { labels?: unknown };

interface PcsLocalizeStore {
  /** Label patches by lower-case locale. */
  catalog: Map<string, PcsLabels>;
  /** Default labels by element class. */
  defaultLabels: Map<object, PcsLabels>;
  hosts: Set<PcsLocalizeHost>;
  /** Grows with every change, so controllers know when their resolved labels are old. */
  revision: number;
}

// The module can load twice on a page, for example from a component bundle and from a utility bundle. One store on the
// global object keeps their translations together.
const STORE_KEY = Symbol.for('peruncs.webawesome.localize');
const scope = globalThis as { [STORE_KEY]?: PcsLocalizeStore };
const store = (scope[STORE_KEY] ??= {
  catalog: new Map(
    Object.entries(PCS_BUILTIN_TRANSLATIONS).map(([locale, patch]) => [locale, sanitizePcsLabels(patch)]),
  ),
  defaultLabels: new Map(),
  hosts: new Set(),
  revision: 0,
});

function normalizeLocale(locale: string): string | null {
  const normalized = String(locale).trim().replace(/_/g, '-').toLowerCase();

  return /^[a-z]{2,3}(-[a-z0-9]{2,8})*$/.test(normalized) ? normalized : null;
}

function changed(affects: (host: PcsLocalizeHost) => boolean = () => true) {
  store.revision++;

  for (const host of store.hosts) {
    if (affects(host)) {
      host.requestUpdate();
    }
  }
}

/**
 * Adds label texts for a language to every `wa-pcs-*` element, and updates the elements on the page. Texts for the same
 * language add up. `bg` applies to `bg-BG` too, and a text for `bg-BG` wins over it.
 *
 * On a server, call it once at startup. Returns `false` when the locale is malformed or no text is valid.
 *
 * @example
 * registerPcsTranslation('de', { chooseDate: 'Datum wählen', presets: { today: 'Heute' } });
 */
export function registerPcsTranslation(locale: string, labels: PcsLabels): boolean {
  const normalized = normalizeLocale(locale);
  const clean = sanitizePcsLabels(labels);

  if (!normalized) {
    console.warn(`registerPcsTranslation: ignoring invalid locale "${String(locale)}"`);
    return false;
  }

  if (Object.keys(clean).length === 0) {
    return false;
  }

  store.catalog.set(normalized, mergePcsLabels(store.catalog.get(normalized), clean));
  changed();

  return true;
}

/** Returns the label texts registered for a locale, or `undefined`. */
export function getPcsTranslation(locale: string): PcsLabels | undefined {
  const labels = store.catalog.get(normalizeLocale(locale) ?? '');

  return labels && mergePcsLabels(labels);
}

/** @internal Reads the static `defaultLabels` of an element class. */
export const getPcsDefaultLabels = (elementClass: object): PcsLabels =>
  mergePcsLabels(store.defaultLabels.get(elementClass));

/** @internal Sets the static `defaultLabels` of an element class and updates its elements. */
export function setPcsDefaultLabels(elementClass: object, labels: unknown): void {
  store.defaultLabels.set(elementClass, sanitizePcsLabels(labels));
  changed(host => host.constructor === elementClass);
}

/**
 * Resolves label texts for `wa-pcs-*` elements. It adds the PerunCS texts, the `labels` of the element and the
 * `defaultLabels` of its class to Core's localization, which still decides the language and the text direction.
 */
export class PcsLocalizeController implements ReactiveController {
  private readonly core: CoreLocalizeController;
  private cache?: { lang: string; revision: number; own: unknown; labels: PcsLabels };

  constructor(private readonly host: PcsLocalizeHost) {
    this.core = new CoreLocalizeController(host);
    host.addController(this);
  }

  hostConnected(): void {
    if (!isServer) {
      store.hosts.add(this.host);
    }
  }

  hostDisconnected(): void {
    store.hosts.delete(this.host);
  }

  /** The active language: the closest `lang` attribute, or English. */
  lang(): string {
    return this.core.lang();
  }

  /** The active text direction. */
  dir(): string {
    return this.core.dir();
  }

  /** The label texts that replace Core's and the English ones: the element's own, its class's, then the language's. */
  labels(): PcsLabels {
    const lang = this.lang();
    const { revision } = store;
    const own = this.host.labels;
    const { cache } = this;

    if (cache?.lang === lang && cache.revision === revision && cache.own === own) {
      return cache.labels;
    }

    const locale = normalizeLocale(lang) ?? 'en';
    const labels = mergePcsLabels(
      store.catalog.get(locale.split('-')[0]),
      store.catalog.get(locale),
      store.defaultLabels.get(this.host.constructor),
      sanitizePcsLabels(own),
    );
    this.cache = { lang, revision, own, labels };

    return labels;
  }

  /** Returns a label text. `value` fills the `{value}` placeholder of texts that have one. */
  term(key: PcsTermKey, value?: string | number): string {
    const labels = this.labels();
    let text: string | undefined;

    if (key.startsWith('presets.')) {
      const preset = key.slice('presets.'.length) as PcsPresetKey;
      text = labels.presets?.[preset] ?? PCS_LABEL_DEFAULTS.presets[preset];
    } else {
      const name = key as Exclude<PcsTermKey, `presets.${string}`>;
      text = labels[name] ?? (PCS_LABEL_DEFAULTS as Partial<Record<typeof name, string>>)[name];
    }

    if (text === undefined) {
      // Only keys that Core defines have no text here.
      return (this.core.term as (name: string, value?: string | number) => string)(key, value);
    }

    return value === undefined ? text : text.split('{value}').join(String(value));
  }
}
