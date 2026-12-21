import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { renderMarkdown } from './build-pages.mjs';
import { undocumentedApi } from './cem-reference.mjs';
import {
  canonicalComponentUrl,
  defaultRepoRoot,
  FORK_WORKFLOWS,
  forkPackageIdentity,
  PACKAGE_NAME,
  PAGES_BASE_URL,
} from './release-config.mjs';
import { renderReleaseText, rewriteUpstreamText } from './release-text.mjs';
import { rewriteMetadata } from './stage-release.mjs';

const VERSION = '3.16.0-pcs.1';
const UPSTREAM = '3.16.0';
const CONFIG = { upstreamTag: 'v3.16.0', upstreamSha: 'a'.repeat(40), revision: 1 };

test('generated upstream text points to the fork and keeps Core docs links', () => {
  const input = [
    'https://ka-f.webawesome.com/webawesome@3.16.0/styles/webawesome.css',
    'https://cdn.jsdelivr.net/npm/@awesome.me/webawesome@<version>/dist-cdn/webawesome.loader.js',
    'npm install @awesome.me/webawesome',
    'npm install @awesome.me/webawesome-pro',
    'https://webawesome.com/docs/components/input',
  ].join('\n');
  const once = rewriteUpstreamText(input, CONFIG);
  assert.equal(
    once,
    [
      `https://cdn.jsdelivr.net/gh/peruncs/webawesome@cdn-v${VERSION}/dist-cdn/styles/webawesome.css`,
      `https://cdn.jsdelivr.net/gh/peruncs/webawesome@cdn-v${VERSION}/dist-cdn/webawesome.loader.js`,
      `npm install ${PACKAGE_NAME}`,
      'npm install @awesome.me/webawesome-pro',
      'https://webawesome.com/docs/components/input',
    ].join('\n'),
  );
  assert.equal(rewriteUpstreamText(once, CONFIG), once);
});

test('release documents fill placeholders and refuse unknown ones and hand-written versions', () => {
  const next = { ...CONFIG, upstreamTag: 'v3.17.0', revision: 2 };
  assert.equal(
    renderReleaseText('{{version}} {{upstreamTag}} {{revision}}\n## Changelog\n### 3.16.0-pcs.1\n', next),
    '3.17.0-pcs.2 v3.17.0 2\n## Changelog\n### 3.16.0-pcs.1\n',
  );
  assert.throws(() => renderReleaseText('{{verison}}', CONFIG), /Unknown placeholder \{\{verison\}\}/);
  assert.throws(
    () => renderReleaseText('npm install @peruncs/webawesome@3.16.0-pcs.1', CONFIG),
    /Write \{\{version\}\}/,
  );
});

test('a page runs exactly the example that it names, wherever other code stands', () => {
  const examples = new Map([
    ['first', '<wa-pcs-a></wa-pcs-a>\n<script type="module">\n  start();\n</script>\n'],
    ['second', '<wa-pcs-b></wa-pcs-b>\n'],
  ]);
  const render = markdown => renderMarkdown(markdown, { examples, eventsOf: tag => [`${tag}-change`] });
  const snippet = '```html\n<wa-pcs-other></wa-pcs-other>\n```';
  const before = render(`${snippet}\n\n<!-- demo: first -->\n`);
  const after = render(`<!-- demo: first -->\n\n${snippet}\n`);

  for (const html of [before, after]) {
    const demo = /<section class="demo"[\s\S]*<\/section>/.exec(html)[0];
    assert.ok(demo.includes(examples.get('first')), 'the example runs with its own script');
    assert.ok(!demo.includes('wa-pcs-other'));
    assert.ok(html.includes('&lt;wa-pcs-a&gt;'), 'the same source is shown');
  }

  assert.match(render('<!-- demo: second -->\n'), /data-component="wa-pcs-b" data-events="wa-pcs-b-change"/);
  assert.throws(() => render('<!-- demo: missing -->\n'), /no example named missing/);
});

test('public API without a description or a type is reported, except that of the Core base classes', () => {
  const type = { text: 'string' };
  assert.deepEqual(
    undocumentedApi({
      members: [
        { kind: 'field', name: 'good', type, description: 'Good.' },
        { kind: 'field', name: 'untyped', description: 'No type.' },
        { kind: 'method', name: 'silent' },
        { kind: 'method', name: 'secret', privacy: 'private' },
        { kind: 'field', name: 'core', inheritedFrom: { name: 'WebAwesomeElement' } },
      ],
      events: [{ name: 'wa-pcs-x', description: ' ' }],
      slots: [{ name: '' }],
    }),
    ['untyped', 'silent', 'wa-pcs-x', '(default slot)'],
  );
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
    rewriteMetadata(dir, { config, version: VERSION });
    const firstBytes = {
      cem: readFileSync(path.join(dir, 'custom-elements.json'), 'utf8'),
      webTypes: readFileSync(path.join(dir, 'web-types.json'), 'utf8'),
      vscode: readFileSync(path.join(dir, 'vscode.html-custom-data.json'), 'utf8'),
    };
    rewriteMetadata(dir, { config, version: VERSION });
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

test('check-diff allows fork trees and utility tests but rejects upstream paths', async () => {
  const { classifyChangedPath, checkChangedPaths } = await import('./check-diff.mjs');
  const config = { components: ['wa-pcs-combobox'] };
  assert.equal(classifyChangedPath('packages/webawesome/src/utilities/pcs-upload.test.ts', config).allowed, true);
  assert.equal(
    classifyChangedPath('packages/webawesome/src/components/pcs-combobox/pcs-combobox.ts', config).allowed,
    true,
  );
  assert.equal(classifyChangedPath('packages/webawesome/src/components/input/input.ts', config).allowed, false);
  // No Core file is an exception, not even the event barrel that the fork's build extends while it runs.
  assert.equal(classifyChangedPath('packages/webawesome/src/events/events.ts', config).allowed, false);
  assert.equal(classifyChangedPath('README-PERUNCS.md', config).allowed, true);
  assert.equal(classifyChangedPath('README.md', config).allowed, false);
  assert.deepEqual(
    checkChangedPaths([{ status: 'M', path: 'packages/webawesome/src/components/input/input.ts' }], config).length,
    1,
  );
  // Only additions pass, also inside fork paths: a Core release may one day ship a file there.
  const forkPath = 'packages/webawesome/src/components/pcs-combobox/pcs-combobox.ts';
  assert.deepEqual(checkChangedPaths([{ status: 'A', path: forkPath }], config), []);
  for (const status of ['M', 'D', 'T', 'R100']) {
    assert.match(checkChangedPaths([{ status, path: forkPath }], config)[0], /only adds files/);
  }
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
  const pkg = forkPackageIdentity(source, '3.16.0-pcs.1');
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

test('pagesLinkErrors accepts subpath navigation and rejects escapes or missing targets', async () => {
  const { pagesLinkErrors } = await import('./stage-release.mjs');
  const dir = mkdtempSync(path.join(os.tmpdir(), 'pcs-pages-links-'));
  try {
    mkdirSync(path.join(dir, 'components/pcs-demo'), { recursive: true });
    writeFileSync(
      path.join(dir, 'index.html'),
      '<a href="./">Home</a><a href="components/pcs-demo/">Demo</a><script>const x = "href=\\"missing\\"";</script>',
    );
    writeFileSync(
      path.join(dir, 'components/pcs-demo/index.html'),
      '<a href="../../">Home</a><a href="../pcs-demo/#top">Self</a>',
    );
    const config = {
      components: ['wa-pcs-demo'],
    };
    assert.deepEqual(pagesLinkErrors(dir, config), []);
    writeFileSync(path.join(dir, 'components/pcs-demo/index.html'), '<a href="../../../outside/">Bad</a>');
    assert.equal(pagesLinkErrors(dir, config).length, 1);
    writeFileSync(path.join(dir, 'components/pcs-demo/index.html'), '<a href="/wrong/base/">Bad</a>');
    assert.equal(pagesLinkErrors(dir, config).length, 1);
    writeFileSync(path.join(dir, 'components/pcs-demo/index.html'), '<a href="../missing/">Bad</a>');
    assert.equal(pagesLinkErrors(dir, config).length, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('fork workflows reference only existing fork-owned scripts', () => {
  const root = defaultRepoRoot();
  for (const workflow of FORK_WORKFLOWS) {
    const text = readFileSync(path.join(root, workflow), 'utf8');
    const references = [...text.matchAll(/peruncs\/scripts\/[A-Za-z0-9_.-]+\.mjs/g)].map(match => match[0]);
    assert.ok(references.length > 0, `${workflow} references no fork scripts`);
    for (const reference of new Set(references)) {
      assert.ok(existsSync(path.join(root, reference)), `${workflow} references missing ${reference}`);
    }
  }
});

test('the build names the fork’s events in Core’s event barrel once, and refuses a barrel that already does', async () => {
  const { withForkEvents, EVENT_EXPORT } = await import('./build.mjs');
  const barrel = "export type * from './wa-show.js';\n";
  assert.equal(withForkEvents(barrel), `${barrel}${EVENT_EXPORT}\n`);
  assert.throws(() => withForkEvents(withForkEvents(barrel)), /already exports the fork's events/);
});

test('a failed build restores the manifest, the event barrel and the regenerated SSR entry', async () => {
  const { build, EVENT_BARREL, EVENT_EXPORT, PACKAGE_MANIFEST } = await import('./build.mjs');
  const root = mkdtempSync(path.join(os.tmpdir(), 'pcs-build-'));
  const files = {
    [PACKAGE_MANIFEST]: '{"name":"@awesome.me/webawesome","version":"3.16.0"}\n',
    [EVENT_BARREL]: "export type * from './wa-show.js';\n",
    'packages/webawesome/src/ssr/all.ts': '// Core\n',
  };
  try {
    for (const [file, text] of Object.entries(files)) {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      writeFileSync(path.join(root, file), text);
    }
    // The stand-in build checks what it sees, changes the SSR entry as Core's build does, and fails.
    const script = `
      const fs = require('node:fs');
      const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
      const barrel = fs.readFileSync('src/events/events.ts', 'utf8');
      fs.writeFileSync('src/ssr/all.ts', 'regenerated');
      process.exit(pkg.name === '@peruncs/webawesome' && pkg.version === '3.16.0-pcs.0' && barrel.includes(${JSON.stringify(EVENT_EXPORT)}) ? 3 : 4);
    `;
    assert.throws(
      () => build({ root, version: '3.16.0-pcs.0', command: [process.execPath, '-e', script] }),
      /failed \(status 3\)/,
    );
    for (const [file, text] of Object.entries(files)) assert.equal(readFileSync(path.join(root, file), 'utf8'), text);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('check-diff finds fork lines that name a folder on a developer’s machine', async () => {
  const { machinePaths } = await import('./check-diff.mjs');
  const home = ['', 'Users', 'someone', 'webawesome'].join('/');
  assert.deepEqual(
    machinePaths([
      ['README-PERUNCS.md', `Clone it.\nRun ${home}/peruncs/scripts/build.mjs.`],
      ['peruncs/x.mjs', "const root = path.resolve(import.meta.dirname, '../..'); // /usr/local/bin"],
    ]),
    [`README-PERUNCS.md:2: names a folder on a developer's machine (${home.slice(0, -'webawesome'.length)})`],
  );
});

test('an output folder with files that the script did not write is refused, and a flag without a folder too', async () => {
  const { freshOutputDir } = await import('./cli.mjs');
  const { spawnSync } = await import('node:child_process');
  const dir = mkdtempSync(path.join(os.tmpdir(), 'pcs-out-'));
  try {
    writeFileSync(path.join(dir, 'keep.txt'), 'not output');
    assert.throws(() => freshOutputDir(dir, () => false), /did not write/);
    assert.throws(() => freshOutputDir(' ', () => true), /output folder is missing/);
    assert.equal(readFileSync(path.join(dir, 'keep.txt'), 'utf8'), 'not output');
    // A flag without its folder stops the script before it touches anything.
    for (const args of [['--out'], ['--out', '--check']]) {
      const run = spawnSync(process.execPath, [path.join(import.meta.dirname, 'stage-release.mjs'), ...args], {
        cwd: dir,
        encoding: 'utf8',
      });
      assert.notEqual(run.status, 0);
      assert.match(run.stderr, /--out needs a folder/);
    }
    assert.deepEqual(readdirSync(dir), ['keep.txt']);
    // Earlier output is replaced, and a new folder is made.
    freshOutputDir(dir, () => true);
    assert.deepEqual(readdirSync(dir), []);
    freshOutputDir(path.join(dir, 'new'), () => false);
    assert.ok(existsSync(path.join(dir, 'new')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
