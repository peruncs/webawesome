// Each `wa-pcs-*` element, imported alone, registers itself and only the elements that it declares as dependencies,
// directly or through them. Core's own registration test (`webawesome-element.test.ts`) declares its tests in a
// `before()` hook, so the runner never sees them, and it covers only Core's elements.
import { expect } from '@open-wc/testing';
import { readFile } from '@web/test-runner-commands';

interface Declared {
  tagName: string;
  path: string;
  dependencies: string[];
}

interface Manifest {
  modules: { path: string; declarations?: { customElement?: boolean; tagName?: string; dependencies?: string[] }[] }[];
}

// The tests are declared when the file loads, so the list is written here; a test checks it against the manifest.
const FORK_ELEMENTS = [
  'wa-pcs-combobox',
  'wa-pcs-data-grid',
  'wa-pcs-date-input',
  'wa-pcs-date-picker',
  'wa-pcs-file-input',
  'wa-pcs-file-upload',
  'wa-pcs-image-cropper',
];

const byTag = new Map<string, Declared>();

before(async () => {
  const manifest = JSON.parse(
    (await readFile({ path: '../../../dist/custom-elements.json' })) as unknown as string,
  ) as Manifest;
  for (const module of manifest.modules) {
    for (const declaration of module.declarations ?? []) {
      if (declaration.customElement && declaration.tagName) {
        const { tagName, dependencies = [] } = declaration;
        byTag.set(tagName, { tagName, path: module.path, dependencies });
      }
    }
  }
});

/** The tag and the tags that it depends on, directly or through them. */
function permitted(tag: string, found = new Set<string>()): Set<string> {
  if (!found.has(tag)) {
    found.add(tag);
    byTag.get(tag)?.dependencies.forEach(dependency => permitted(dependency, found));
  }
  return found;
}

/** Imports `path` in a new frame, which has its own registry and module map, and answers the tags it then defines. */
async function registeredBy(path: string): Promise<string[]> {
  const frame = document.createElement('iframe');
  document.body.append(frame);
  try {
    const view = frame.contentWindow as Window & typeof globalThis & { wtLoaded?: (error?: string) => void };
    const loaded = new Promise<void>((resolve, reject) => {
      view.wtLoaded = error => (error ? reject(new Error(error)) : resolve());
    });
    const script = view.document.createElement('script');
    script.type = 'module';
    const url = new URL(`../../../dist-cdn/${path}`, import.meta.url).href;
    script.textContent = `import(${JSON.stringify(url)}).then(() => wtLoaded(), error => wtLoaded(String(error)));`;
    view.document.head.append(script);
    await loaded;
    return [...byTag.keys()].filter(tag => view.customElements.get(tag)).sort();
  } finally {
    frame.remove();
  }
}

describe('wa-pcs-* registration', () => {
  it('lists every wa-pcs-* element of the manifest', () => {
    expect([...byTag.keys()].filter(tag => tag.startsWith('wa-pcs-')).sort()).to.deep.equal(FORK_ELEMENTS);
  });

  for (const tagName of FORK_ELEMENTS) {
    it(`${tagName} registers itself and only its declared dependencies`, async () => {
      expect(await registeredBy(byTag.get(tagName)!.path)).to.deep.equal([...permitted(tagName)].sort());
    });
  }
});
