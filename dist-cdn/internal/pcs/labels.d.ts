import { type PcsCoreLabelKey, type PcsLabelKey, type PcsPresetKey } from './catalog.js';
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
/**
 * Accepts a plain object, JSON text or `null` and returns a clean label map. Unknown keys and invalid entries are
 * dropped without throwing, so a typo never breaks an element.
 */
export declare function sanitizePcsLabels(input: unknown): PcsLabels;
/** Merges label layers into a new map. Later layers win, and `presets` merge key by key. */
export declare function mergePcsLabels(...layers: (PcsLabels | undefined)[]): PcsLabels;
export declare const samePcsLabels: (a: PcsLabels, b: PcsLabels) => boolean;
/** Lit property converter for the `labels` attribute: JSON text to a validated override, or `{}` when invalid. */
export declare const pcsLabelsConverter: {
    fromAttribute(value: string | null): PcsLabels;
    toAttribute(value: unknown): string | null;
};
export {};
