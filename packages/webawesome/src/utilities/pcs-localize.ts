// cspell:ignore Perun peruncs

import type { ReactiveController } from 'lit';
import { isServer } from 'lit';
import { PCS_BUILTIN_TRANSLATIONS, PCS_LABEL_DEFAULTS, type PcsPresetKey } from '../internal/pcs/catalog.js';
import { formatPcsTemplate, mergePcsLabels, sanitizePcsLabels, type PcsLabels } from '../internal/pcs/labels.js';
import { LocalizeController as CoreLocalizeController } from './localize.js';

/** A translation patch registered with `registerPcsTranslation()`. Unknown keys and invalid entries are ignored. */
export type PcsTranslation = PcsLabels;

/** Alias for element `labels` overrides. */
export type PcsLabelsOverride = PcsLabels;

type PcsLocalizeHost = HTMLElement & {
  labels?: unknown;
  lang?: string;
  dir?: string;
  requestUpdate?: () => void;
  addController?: (controller: ReactiveController) => void;
};

interface PcsLocalizeStore {
  version: 1;
  catalog: Map<string, PcsLabels>;
  subscribers: Set<PcsLocalizeHost>;
  defaultLabels: Map<object, PcsLabels>;
}

const STORE_SYMBOL = Symbol.for('peruncs.webawesome.localize.v1');
const LOCALE_PATTERN = /^[a-z]{2,3}(-[a-z0-9]{2,8})*$/;

function createStore(): PcsLocalizeStore {
  return {
    version: 1,
    catalog: new Map(),
    subscribers: new Set(),
    defaultLabels: new Map(),
  };
}

function isCompatibleStore(value: unknown): value is PcsLocalizeStore {
  return (
    value !== null &&
    typeof value === 'object' &&
    (value as PcsLocalizeStore).version === 1 &&
    (value as PcsLocalizeStore).catalog instanceof Map &&
    (value as PcsLocalizeStore).subscribers instanceof Set &&
    (value as PcsLocalizeStore).defaultLabels instanceof Map
  );
}

/**
 * Returns the one shared store for every evaluated copy of this module. An incompatible or foreign value at
 * the symbol is replaced with a clean store, so a bad global can never break localization.
 */
function getStore(): PcsLocalizeStore {
  const scope = globalThis as Record<PropertyKey, unknown>;
  const current = scope[STORE_SYMBOL];

  if (isCompatibleStore(current)) {
    return current;
  }

  const store = createStore();
  scope[STORE_SYMBOL] = store;

  return store;
}

function normalizeLocale(locale: unknown): string | null {
  if (typeof locale !== 'string') {
    return null;
  }

  const normalized = locale.trim().replace(/_/g, '-').toLowerCase();

  return LOCALE_PATTERN.test(normalized) ? normalized : null;
}

function splitLocale(locale: string): { exact: string; base: string } {
  const normalized = normalizeLocale(locale) ?? 'en';
  const base = normalized.split('-')[0];

  return { exact: normalized, base };
}

function refreshInstances(predicate?: (host: PcsLocalizeHost) => boolean): void {
  for (const host of getStore().subscribers) {
    if (predicate && !predicate(host)) {
      continue;
    }

    try {
      host.requestUpdate?.();
    } catch {
      // A disconnected or half-upgraded host must never block other instances.
    }
  }
}

/**
 * Registers a PerunCS translation patch for a locale. Call once at Node server startup for SSR, or any time
 * in the browser. Merges into an existing patch for the same locale and refreshes connected elements.
 */
export function registerPcsTranslation(locale: string, patch: unknown): boolean {
  const normalized = normalizeLocale(locale);

  if (!normalized) {
    console.warn(`registerPcsTranslation: ignoring invalid locale "${String(locale)}"`);

    return false;
  }

  const clean = sanitizePcsLabels(patch);

  if (Object.keys(clean).length === 0) {
    return false;
  }

  const store = getStore();
  const existing = store.catalog.get(normalized);
  store.catalog.set(normalized, mergePcsLabels(existing, clean));
  refreshInstances();

  return true;
}

/** Returns the registered PerunCS translation patch for a locale, if any. */
export function getPcsTranslation(locale: string): PcsLabels | undefined {
  const normalized = normalizeLocale(locale);
  const patch = normalized ? getStore().catalog.get(normalized) : undefined;

  return patch ? mergePcsLabels(patch) : undefined;
}

/** Reads the per-class `defaultLabels` value from the shared store. */
export function getPcsDefaultLabels(ctor: object): PcsLabels {
  const labels = getStore().defaultLabels.get(ctor);

  return labels ? mergePcsLabels(labels) : {};
}

/** Sets the per-class `defaultLabels` value, validates it, and re-renders connected instances of that class. */
export function setPcsDefaultLabels(ctor: object, value: unknown): void {
  const store = getStore();
  const clean = sanitizePcsLabels(value);

  if (Object.keys(clean).length === 0) {
    store.defaultLabels.delete(ctor);
  } else {
    store.defaultLabels.set(ctor, clean);
  }

  refreshInstances(host => host.constructor === ctor);
}

function formatTerm(term: string | ((...args: unknown[]) => string), args: unknown[]): string {
  if (typeof term === 'function') {
    return String(term(...args));
  }

  return args.length > 0 ? formatPcsTemplate(term, args[0]) : term;
}

/**
 * Localization controller for `wa-pcs-*` elements. Wraps Core's `LocalizeController`, adds the PerunCS
 * catalog, element `labels` overrides and per-class `defaultLabels`, and shares one store across copies.
 */
export class PcsLocalizeController implements ReactiveController {
  readonly host: PcsLocalizeHost;
  private readonly core: CoreLocalizeController;

  constructor(host: PcsLocalizeHost) {
    this.host = host;
    this.core = new CoreLocalizeController(host as never);
    host.addController?.(this);
  }

  hostConnected(): void {
    if (!isServer) {
      getStore().subscribers.add(this.host);
    }
  }

  hostDisconnected(): void {
    getStore().subscribers.delete(this.host);
  }

  /** The active language, resolved by Core's controller (host `lang`, document `lang`, then `en`). */
  lang(): string {
    return this.core.lang();
  }

  /** The active text direction, resolved by Core's controller. */
  dir(): string {
    return this.core.dir();
  }

  /** Resolves all label layers from lowest to highest priority into one clean map. */
  labels(): PcsLabels {
    const store = getStore();
    const { exact, base } = splitLocale(this.lang());

    return mergePcsLabels(
      store.catalog.get(base),
      exact === base ? undefined : store.catalog.get(exact),
      store.defaultLabels.get(this.host.constructor as object),
      this.host.labels,
    );
  }

  /** Resolves one key or `presets.<key>` with the documented priority, and formats `{value}` templates. */
  term(key: string, ...args: unknown[]): string {
    const labels = this.labels();

    if (key.startsWith('presets.')) {
      const presetKey = key.slice('presets.'.length) as PcsPresetKey;
      const presets = labels.presets;
      const value =
        presets && typeof presets === 'object' && typeof presets[presetKey] === 'string'
          ? presets[presetKey]
          : (PCS_LABEL_DEFAULTS.presets as Readonly<Record<string, string>>)[presetKey];

      if (typeof value === 'string') {
        return formatTerm(value, args);
      }
    } else {
      const value = labels[key];

      if (typeof value === 'string') {
        return formatTerm(value, args);
      }
    }

    if (this.core.exists(key as never, { includeFallback: true } as never)) {
      return (this.core.term as (termKey: string, ...termArgs: unknown[]) => string)(key, ...args);
    }

    const fallback = PCS_LABEL_DEFAULTS[key];

    if (typeof fallback === 'string') {
      return formatTerm(fallback, args);
    }

    console.error(`No translation found for: ${key}`);

    return key;
  }
}

for (const [locale, patch] of Object.entries(PCS_BUILTIN_TRANSLATIONS)) {
  registerPcsTranslation(locale, patch);
}
