import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { canonicalComponentUrl } from './release-config.mjs';
import { verifyBuild } from './verify-build.mjs';

const TAG = 'wa-pcs-demo';
const SLUG = 'pcs-demo';

function write(file, content) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, content);
}

function makeFixture() {
  const root = mkdtempSync(path.join(os.tmpdir(), 'pcs-verify-fixture-'));
  const packageDir = path.join(root, 'packages/webawesome');
  const config = {
    upstreamTag: 'v3.16.0',
    upstreamSha: '0'.repeat(40),
    revision: 1,
    components: [TAG],
    allowedUpstreamChanges: [],
  };
  const cem = {
    schemaVersion: '1.0.0',
    modules: [
      {
        kind: 'javascript-module',
        path: `src/components/${SLUG}/${SLUG}.ts`,
        declarations: [
          {
            kind: 'class',
            name: 'WaPcsDemo',
            tagName: TAG,
            customElement: true,
            description: 'Demo component used by verify-build negative fixture tests.',
            documentation: canonicalComponentUrl(TAG),
            attributes: [],
            events: [],
            slots: [],
            cssParts: [],
          },
        ],
        exports: [],
      },
    ],
  };
  const webTypes = {
    name: '@peruncs/webawesome',
    version: '3.16.0-pcs.1',
    contributions: { html: { elements: [{ name: TAG, 'doc-url': canonicalComponentUrl(TAG), attributes: [] }] } },
  };
  const vscode = { version: '1.1', tags: [{ name: TAG, url: canonicalComponentUrl(TAG), attributes: [] }] };
  const shared = {
    'webawesome.js': 'export {};\n',
    'webawesome.loader.js': 'export {};\n',
    'webawesome.ssr-loader.js': 'export {};\n',
    'webawesome.d.ts': 'export {};\n',
    'styles/webawesome.css': ':root {}\n',
    'styles/themes/default.css': ':root {}\n',
    'custom-elements.json': JSON.stringify(cem, null, 2),
    'custom-elements-jsx.d.ts': 'export {};\n',
    'web-types.json': JSON.stringify(webTypes, null, 2),
    'vscode.html-custom-data.json': JSON.stringify(vscode, null, 2),
    'llms.txt': `# Demo\n\n- ${TAG}\n`,
    'ssr/all.js': 'export {};\n',
    'ssr/all.d.ts': `export * from '../components/${SLUG}/${SLUG}.js';\n`,
    'ssr/render-string.js':
      'export function renderString(html) { return `<div>${html}<template shadowrootmode="open"></template></div>`; }\n',
    'assets/grammars/LICENSE': 'MIT\n',
    'assets/grammars/grammar.js': 'export default {};\n',
    'skills/webawesome/SKILL.md': `---\nname: webawesome\ndescription: demo\n---\n# Demo\n\nSee ${TAG}.\n`,
    'skills/webawesome-design/SKILL.md': `---\nname: webawesome-design\ndescription: demo\n---\n# Design\n`,
    'skills/webawesome/references/choosing-components.md': `# Choosing\n\nUse <${TAG}>.\n`,
    [`components/${SLUG}/${SLUG}.d.ts`]: 'export default class WaPcsDemo {}\n',
  };
  for (const tree of ['dist', 'dist-cdn']) {
    for (const [rel, content] of Object.entries(shared)) write(path.join(packageDir, tree, rel), content);
    write(path.join(packageDir, tree, 'components', SLUG, `${SLUG}.js`), `export const demo = '${tree}';\n`);
    write(
      path.join(packageDir, tree, 'react', SLUG, 'index.js'),
      `export { default as WaPcsDemo } from '../../components/${SLUG}/${SLUG}.js';\n`,
    );
    write(path.join(packageDir, tree, 'react', SLUG, 'index.d.ts'), 'export declare const WaPcsDemo: unknown;\n');
  }
  return { root, packageDir, config };
}

test('verify-build passes on a complete fixture and blocks negative fixtures', async () => {
  const { root, packageDir, config } = makeFixture();
  try {
    const options = { repoRoot: root, packageDir, config };
    const ok = await verifyBuild(options);
    assert.equal(ok.ok, true, ok.errors.join('\n'));

    // Missing late output (build.js can exit 0 without this file).
    const late = path.join(packageDir, 'dist-cdn', 'webawesome.ssr-loader.js');
    const savedLate = 'export {};\n';
    rmSync(late);
    const missing = await verifyBuild(options);
    assert.equal(missing.ok, false);
    assert.ok(missing.errors.some(error => error.includes('dist-cdn/webawesome.ssr-loader.js is missing')));
    writeFileSync(late, savedLate);

    // Empty component entry.
    const entry = path.join(packageDir, 'dist', 'components', SLUG, `${SLUG}.js`);
    const savedEntry = 'export {};\n';
    writeFileSync(entry, '');
    const empty = await verifyBuild(options);
    assert.equal(empty.ok, false);
    assert.ok(empty.errors.some(error => error.includes(`${SLUG}.js is missing or empty`)));
    writeFileSync(entry, savedEntry);

    // Broken SSR import.
    const ssr = path.join(packageDir, 'dist', 'ssr', 'render-string.js');
    const savedSsr =
      'export function renderString(html) { return `<div>${html}<template shadowrootmode="open"></template></div>`; }\n';
    writeFileSync(ssr, "throw new Error('broken SSR import');\n");
    const broken = await verifyBuild(options);
    assert.equal(broken.ok, false);
    assert.ok(broken.errors.some(error => /SSR probe import failed/.test(error)));
    writeFileSync(ssr, savedSsr);

    // Missing manifest tag.
    const webTypesFile = path.join(packageDir, 'dist-cdn', 'web-types.json');
    writeFileSync(
      webTypesFile,
      JSON.stringify({ name: '@peruncs/webawesome', contributions: { html: { elements: [] } } }),
    );
    const missingTag = await verifyBuild(options);
    assert.equal(missingTag.ok, false);
    assert.ok(missingTag.errors.some(error => error.includes(`dist-cdn/web-types.json is missing ${TAG}`)));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
