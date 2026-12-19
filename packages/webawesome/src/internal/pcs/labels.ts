import { PCS_LABEL_KEYS, PCS_OVERRIDABLE_CORE_KEYS, PCS_PRESET_KEYS, type PcsPresetKey } from './catalog.js';

/**
 * A validated, plain-object map of label overrides. Values are text; nested keys are allowed only under `presets`.
 */
export type PcsLabels = Record<string, string | Partial<Record<PcsPresetKey, string>>>;

const ALLOWED_KEYS: ReadonlySet<string> = new Set([...PCS_LABEL_KEYS, ...PCS_OVERRIDABLE_CORE_KEYS]);
const PRESET_KEYS: ReadonlySet<string> = new Set(PCS_PRESET_KEYS);

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }

  const proto = Object.getPrototypeOf(value);

  return proto === Object.prototype || proto === null;
}

/**
 * Accepts a plain object, JSON text or `null` and returns a clean label map. Unknown keys and invalid
 * entries are dropped without throwing, so a typo never breaks an element.
 */
export function sanitizePcsLabels(input: unknown): PcsLabels {
  let source = input;

  if (typeof source === 'string') {
    const text = source.trim();

    if (!text) {
      return {};
    }

    try {
      source = JSON.parse(text);
    } catch {
      return {};
    }
  }

  if (!isPlainObject(source)) {
    return {};
  }

  const labels: PcsLabels = {};

  for (const [key, value] of Object.entries(source)) {
    if (!ALLOWED_KEYS.has(key)) {
      continue;
    }

    if (key === 'presets') {
      if (!isPlainObject(value)) {
        continue;
      }

      const presets: Partial<Record<PcsPresetKey, string>> = {};

      for (const [presetKey, presetValue] of Object.entries(value)) {
        if (PRESET_KEYS.has(presetKey) && typeof presetValue === 'string' && presetValue.trim()) {
          presets[presetKey as PcsPresetKey] = presetValue;
        }
      }

      if (Object.keys(presets).length > 0) {
        labels.presets = presets;
      }

      continue;
    }

    if (typeof value === 'string' && value.trim()) {
      labels[key] = value;
    }
  }

  return labels;
}

/** Merges label layers, later layers win, and merges `presets` key by key. */
export function mergePcsLabels(...layers: unknown[]): PcsLabels {
  const merged: PcsLabels = {};

  for (const layer of layers) {
    const clean = sanitizePcsLabels(layer);

    for (const [key, value] of Object.entries(clean)) {
      if (key === 'presets' && value && typeof value === 'object') {
        const current = merged.presets && typeof merged.presets === 'object' ? merged.presets : {};
        merged.presets = { ...current, ...value };
      } else if (typeof value === 'string') {
        merged[key] = value;
      }
    }
  }

  return merged;
}

export function samePcsLabels(a: PcsLabels, b: PcsLabels): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Fills `{value}` placeholders in a label template. */
export function formatPcsTemplate(template: string, value: unknown): string {
  return template.split('{value}').join(String(value));
}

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
