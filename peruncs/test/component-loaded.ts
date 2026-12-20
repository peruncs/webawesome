import { expect } from '@open-wc/testing';

/**
 * Starts the tests of a file after the page has loaded the component, because the first one could run earlier. An error in
 * the component's module shows here, and not as a timeout of each test.
 */
export function waitForComponent(tag: string) {
  before(async function () {
    this.timeout(15_000);
    const name = tag.replace('wa-', '');

    // The order of the test page: hydration has to be set up before the first component.
    for (const module of ['utilities/ssr-hydration', `components/${name}/${name}`]) {
      await import(`/dist-cdn/${module}.js`);
    }

    expect(customElements.get(tag), `dist-cdn registers <${tag}>`).to.exist;
  });
}
