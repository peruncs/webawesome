export declare class AdoptedStyles {
    private readonly cssText;
    private readonly roots;
    constructor(cssText: string);
    /** Adds the sheet to the root that owns `element` and returns a function that releases it. */
    acquire(element: Element): () => void;
}
