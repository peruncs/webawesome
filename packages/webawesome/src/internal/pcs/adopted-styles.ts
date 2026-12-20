// Adopts one constructed stylesheet per Document or ShadowRoot for light-DOM components, counted by its users.

type StyleRoot = Document | ShadowRoot;

export class AdoptedStyles {
  private readonly roots = new Map<StyleRoot, { sheet: CSSStyleSheet; count: number }>();

  constructor(private readonly cssText: string) {}

  /** Adds the sheet to the root that owns `element` and returns a function that releases it. */
  acquire(element: Element): () => void {
    const root = element.getRootNode() as StyleRoot;

    if (!('adoptedStyleSheets' in root)) {
      return () => {};
    }

    let entry = this.roots.get(root);

    if (!entry) {
      // A sheet can only be adopted in the document whose window constructed it.
      const Sheet = element.ownerDocument.defaultView?.CSSStyleSheet ?? CSSStyleSheet;
      entry = { sheet: new Sheet(), count: 0 };
      entry.sheet.replaceSync(this.cssText);
      this.roots.set(root, entry);
    }

    const { sheet } = entry;
    entry.count += 1;

    if (!root.adoptedStyleSheets.includes(sheet)) {
      root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
    }

    let released = false;

    return () => {
      if (released) {
        return;
      }

      released = true;
      entry.count -= 1;

      if (entry.count === 0) {
        this.roots.delete(root);
        root.adoptedStyleSheets = root.adoptedStyleSheets.filter(candidate => candidate !== sheet);
      }
    };
  }
}
