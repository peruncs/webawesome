import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { type PcsTermKey } from '../internal/pcs/catalog.js';
import { type PcsLabels } from '../internal/pcs/labels.js';
/** Label texts by key, as accepted by the `labels` property, `defaultLabels` and `registerPcsTranslation()`. */
export type { PcsLabels };
type PcsLocalizeHost = ReactiveControllerHost & HTMLElement & {
    labels?: unknown;
};
/**
 * Adds label texts for a language to every `wa-pcs-*` element, and updates the elements on the page. Texts for the same
 * language add up. `bg` applies to `bg-BG` too, and a text for `bg-BG` wins over it.
 *
 * On a server, call it once at startup. Returns `false` when the locale is malformed or no text is valid.
 *
 * @example
 * registerPcsTranslation('de', { chooseDate: 'Datum wählen', presets: { today: 'Heute' } });
 */
export declare function registerPcsTranslation(locale: string, labels: PcsLabels): boolean;
/** Returns the label texts registered for a locale, or `undefined`. */
export declare function getPcsTranslation(locale: string): PcsLabels | undefined;
/** @internal Reads the static `defaultLabels` of an element class. */
export declare const getPcsDefaultLabels: (elementClass: object) => PcsLabels;
/** @internal Sets the static `defaultLabels` of an element class and updates its elements. */
export declare function setPcsDefaultLabels(elementClass: object, labels: unknown): void;
/**
 * Resolves label texts for `wa-pcs-*` elements. It adds the PerunCS texts, the `labels` of the element and the
 * `defaultLabels` of its class to Core's localization, which still decides the language and the text direction.
 */
export declare class PcsLocalizeController implements ReactiveController {
    private readonly host;
    private readonly core;
    private cache?;
    constructor(host: PcsLocalizeHost);
    hostConnected(): void;
    hostDisconnected(): void;
    /** The active language: the closest `lang` attribute, or English. */
    lang(): string;
    /** The active text direction. */
    dir(): string;
    /** The label texts that replace Core's and the English ones: the element's own, its class's, then the language's. */
    labels(): PcsLabels;
    /** Returns a label text. `value` fills the `{value}` placeholder of texts that have one. */
    term(key: PcsTermKey, value?: string | number): string;
}
