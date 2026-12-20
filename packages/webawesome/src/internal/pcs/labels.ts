import { isPlainObject } from '../../utilities/clone.js';
import {
  PCS_LABEL_DEFAULTS,
  PCS_OVERRIDABLE_CORE_KEYS,
  type PcsCoreLabelKey,
  type PcsLabelKey,
  type PcsPresetKey,
} from './catalog.js';

type PcsTextLabelKey = Exclude<PcsLabelKey, 'presets'> | PcsCoreLabelKey;

/**
 * A validated, plain-object map of label overrides. Values are text; nested keys are allowed only under `presets`.
 */
export type PcsLabels = Partial<Record<PcsTextLabelKey, string>> & {
  presets?: Partial<Record<PcsPresetKey, string>>;
};

/**
 * Label overrides for form-associated `wa-pcs-*` elements. The inherited `labels` getter returns
 * `ElementInternals.labels` (`NodeList`), so the intersection keeps the override compatible with the base
 * declaration while preserving label-map property access for consumers.
 */
export type PcsFormLabels = PcsLabels & NodeList;

const TEXT_KEYS: ReadonlySet<string> = new Set([...Object.keys(PCS_LABEL_DEFAULTS), ...PCS_OVERRIDABLE_CORE_KEYS]);
const PRESET_KEYS: ReadonlySet<string> = new Set(Object.keys(PCS_LABEL_DEFAULTS.presets));

/** The entries of `source` that have an allowed key and a text. */
const textsOf = (source: Record<string, unknown>, allowed: ReadonlySet<string>): Record<string, string> =>
  Object.fromEntries(
    Object.entries(source).filter(
      (entry): entry is [string, string] =>
        allowed.has(entry[0]) && typeof entry[1] === 'string' && entry[1].trim() !== '',
    ),
  );

function parse(input: unknown): unknown {
  if (typeof input !== 'string') {
    return input;
  }

  try {
    return JSON.parse(input);
  } catch {
    return null;
  }
}

/**
 * Accepts a plain object, JSON text or `null` and returns a clean label map. Unknown keys and invalid entries are
 * dropped without throwing, so a typo never breaks an element.
 */
export function sanitizePcsLabels(input: unknown): PcsLabels {
  const source = parse(input);

  if (!isPlainObject(source)) {
    return {};
  }

  const presets = isPlainObject(source.presets) ? textsOf(source.presets, PRESET_KEYS) : {};

  return { ...textsOf(source, TEXT_KEYS), ...(Object.keys(presets).length > 0 ? { presets } : {}) };
}

/** Merges label layers into a new map. Later layers win, and `presets` merge key by key. */
export function mergePcsLabels(...layers: (PcsLabels | undefined)[]): PcsLabels {
  const presets = Object.assign({}, ...layers.map(layer => layer?.presets)) as PcsLabels['presets'];

  return { ...Object.assign({}, ...layers), ...(Object.keys(presets!).length > 0 ? { presets } : {}) };
}

export const samePcsLabels = (a: PcsLabels, b: PcsLabels): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Lit property converter for the `labels` attribute: JSON text to a validated override, or `{}` when invalid. */
export const pcsLabelsConverter = {
  fromAttribute(value: string | null): PcsLabels {
    return sanitizePcsLabels(value);
  },
  toAttribute(value: unknown): string | null {
    const clean = sanitizePcsLabels(value);

    return Object.keys(clean).length > 0 ? JSON.stringify(clean) : null;
  },
};
