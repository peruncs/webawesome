import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { buildIdentityPackage } from './apply-build-identity.mjs';
import { PACKAGE_NAME, PAGES_BASE_URL, canonicalComponentUrl, defaultRepoRoot } from './release-config.mjs';
import { rewriteMetadata, rewriteText } from './stage-release.mjs';

const VERSION = '3.16.0-pcs.1';
const UPSTREAM = '3.16.0';

test('rewriteText is deterministic, idempotent and preserves Core docs links', () => {
  const input = [
    'https://ka-f.webawesome.com/webawesome@3.16.0/styles/webawesome.css',
    'https://cdn.jsdelivr.net/npm/@awesome.me/webawesome@3.16.0/dist-cdn/webawesome.loader.js',
    'npm install --save-exact @awesome.me/webawesome@3.16.0',
    'https://cdn.jsdelivr.net/npm/@peruncs/webawesome@<version>/dist-cdn/styles/webawesome.css',
    'Core docs: https://webawesome.com/docs/components/input',
  ].join('\n');
  const once = rewriteText(input, VERSION, UPSTREAM);
  const twice = rewriteText(once, VERSION, UPSTREAM);
  assert.equal(once, twice);
  assert.equal(
    once,
    [
      `https://cdn.jsdelivr.net/npm/${PACKAGE_NAME}@${VERSION}/dist-cdn/styles/webawesome.css`,
      `https://cdn.jsdelivr.net/npm/${PACKAGE_NAME}@${VERSION}/dist-cdn/webawesome.loader.js`,
      `npm install --save-exact ${PACKAGE_NAME}@${VERSION}`,
      `https://cdn.jsdelivr.net/npm/${PACKAGE_NAME}@${VERSION}/dist-cdn/styles/webawesome.css`,
      'Core docs: https://webawesome.com/docs/components/input',
    ].join('\n'),
  );
  assert.ok(!once.includes('dist-cdn/dist-cdn'));
  assert.ok(once.includes('https://webawesome.com/docs/components/input'));
});

test('rewriteMetadata rewrites package identity and PCS docs links without touching Core links', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'pcs-metadata-'));
  try {
    const pcsUrl = canonicalComponentUrl('wa-pcs-combobox');
    const cem = {
      schemaVersion: '1.0.0',
      package: { name: '@awesome.me/webawesome', version: UPSTREAM },
      modules: [
        {
          kind: 'javascript-module',
          path: 'src/components/input/input.ts',
          declarations: [
            {
              kind: 'class',
              name: 'WaInput',
              tagName: 'wa-input',
              customElement: true,
              documentation: 'https://webawesome.com/docs/components/input',
            },
          ],
        },
        {
          kind: 'javascript-module',
          path: 'src/components/pcs-combobox/pcs-combobox.ts',
          declarations: [
            {
              kind: 'class',
              name: 'WaPcsCombobox',
              tagName: 'wa-pcs-combobox',
              customElement: true,
              documentation: 'https://webawesome.com/docs/components/pcs-combobox',
            },
          ],
        },
      ],
    };
    writeFileSync(path.join(dir, 'custom-elements.json'), JSON.stringify(cem));
    writeFileSync(
      path.join(dir, 'web-types.json'),
      JSON.stringify({
        name: '@awesome.me/webawesome',
        version: UPSTREAM,
        contributions: {
          html: {
            elements: [
              { name: 'wa-input', 'doc-url': 'https://webawesome.com/docs/components/input' },
              { name: 'wa-pcs-combobox', 'doc-url': '' },
            ],
          },
        },
      }),
    );
    writeFileSync(
      path.join(dir, 'vscode.html-custom-data.json'),
      JSON.stringify({
        version: '1.1',
        tags: [
          { name: 'wa-input', url: 'https://webawesome.com/docs/components/input' },
          { name: 'wa-pcs-combobox', url: 'https://webawesome.com/docs/components/pcs-combobox' },
        ],
      }),
    );
    const config = { components: ['wa-pcs-combobox'] };
    rewriteMetadata(dir, { config, version: VERSION, upstream: UPSTREAM });
    const firstBytes = {
      cem: readFileSync(path.join(dir, 'custom-elements.json'), 'utf8'),
      webTypes: readFileSync(path.join(dir, 'web-types.json'), 'utf8'),
      vscode: readFileSync(path.join(dir, 'vscode.html-custom-data.json'), 'utf8'),
    };
    rewriteMetadata(dir, { config, version: VERSION, upstream: UPSTREAM });
    assert.equal(readFileSync(path.join(dir, 'custom-elements.json'), 'utf8'), firstBytes.cem);
    assert.equal(readFileSync(path.join(dir, 'web-types.json'), 'utf8'), firstBytes.webTypes);
    assert.equal(readFileSync(path.join(dir, 'vscode.html-custom-data.json'), 'utf8'), firstBytes.vscode);

    const rewrittenCem = JSON.parse(firstBytes.cem);
    assert.equal(rewrittenCem.package.name, PACKAGE_NAME);
    assert.equal(rewrittenCem.package.version, VERSION);
    assert.equal(rewrittenCem.package.homepage, `${PAGES_BASE_URL}/`);
    assert.equal(rewrittenCem.modules[0].declarations[0].documentation, 'https://webawesome.com/docs/components/input');
    assert.equal(rewrittenCem.modules[1].declarations[0].documentation, pcsUrl);
    const rewrittenWebTypes = JSON.parse(firstBytes.webTypes);
    assert.equal(rewrittenWebTypes.name, PACKAGE_NAME);
    assert.equal(rewrittenWebTypes.version, VERSION);
    assert.equal(
      rewrittenWebTypes.contributions.html.elements[0]['doc-url'],
      'https://webawesome.com/docs/components/input',
    );
    assert.equal(rewrittenWebTypes.contributions.html.elements[1]['doc-url'], pcsUrl);
    const rewrittenVscode = JSON.parse(firstBytes.vscode);
    assert.equal(rewrittenVscode.tags[0].url, 'https://webawesome.com/docs/components/input');
    assert.equal(rewrittenVscode.tags[1].url, pcsUrl);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('repo release config exists and has a stable root', () => {
  const root = defaultRepoRoot();
  const text = readFileSync(path.join(root, 'peruncs/release.json'), 'utf8');
  assert.ok(JSON.parse(text).components.length > 0);
});

test('check-diff allows fork trees and utility tests but rejects upstream paths', async () => {
  const { classifyChangedPath, checkChangedPaths } = await import('./check-diff.mjs');
  const config = {
    components: ['wa-pcs-combobox'],
    allowedUpstreamChanges: ['packages/webawesome/src/events/events.ts'],
  };
  assert.equal(classifyChangedPath('packages/webawesome/src/utilities/pcs-upload.test.ts', config).allowed, true);
  assert.equal(
    classifyChangedPath('packages/webawesome/src/components/pcs-combobox/pcs-combobox.ts', config).allowed,
    true,
  );
  assert.equal(classifyChangedPath('packages/webawesome/src/components/input/input.ts', config).allowed, false);
  assert.deepEqual(
    checkChangedPaths([{ status: 'M', path: 'packages/webawesome/src/components/input/input.ts' }], config).length,
    1,
  );
});

test('markdown hygiene rejects upstream PCS docs links and backslash-escaped Markdown', async () => {
  const { markdownHygieneErrors } = await import('./stage-release.mjs');
  assert.deepEqual(markdownHygieneErrors('Core: https://webawesome.com/docs/components/input', 'doc'), []);
  assert.equal(markdownHygieneErrors('PCS: https://webawesome.com/docs/components/pcs-combobox', 'doc').length, 1);
  assert.equal(markdownHygieneErrors('Escaped \\[link\\](target.md)', 'doc').length, 1);
  assert.deepEqual(markdownHygieneErrors('Code: `\\[x\\]`', 'doc'), []);
});

test('temporary build identity keeps exports, runtime dependencies and build scripts', () => {
  const source = {
    name: '@awesome.me/webawesome',
    version: '3.16.0',
    exports: { './dist/*': './dist/*' },
    dependencies: { '@floating-ui/dom': '^1.6.0' },
    scripts: { build: 'node scripts/build.js' },
  };
  const pkg = buildIdentityPackage(source, { components: ['wa-pcs-combobox'] }, '3.16.0-pcs.1');
  assert.equal(pkg.name, PACKAGE_NAME);
  assert.equal(pkg.version, '3.16.0-pcs.1');
  assert.equal(pkg.homepage, `${PAGES_BASE_URL}/`);
  assert.equal(pkg.repository.url, 'git+https://github.com/peruncs/webawesome.git');
  assert.equal(pkg.bugs.url, 'https://github.com/peruncs/webawesome/issues');
  assert.equal(pkg.license, 'MIT');
  assert.deepEqual(pkg.publishConfig, { access: 'public' });
  assert.equal(pkg.jsdelivr, './dist-cdn/webawesome.loader.js');
  assert.deepEqual(pkg.exports, source.exports);
  assert.deepEqual(pkg.dependencies, source.dependencies);
  assert.deepEqual(pkg.scripts, source.scripts);
  assert.equal(source.name, '@awesome.me/webawesome');
});
