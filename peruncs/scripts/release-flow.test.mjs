import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { commitCdnTree, missingCdnFiles, waitForCdn } from './cdn-release.mjs';
import { hasUnnamedCode, summarize, transferSizes } from './cold-page.mjs';
import { compareSummaries } from './compare-cdn.mjs';
import { compareCore, CORE_MODULES } from './compare-core.mjs';
import { assertSameContents, collectReleaseAssets, fileDigests, inventoryErrors } from './release-artifacts.mjs';
import { compareReleaseVersions, isNewestRelease } from './release-config.mjs';
import {
  expectedRevision,
  isLatestRelease,
  latestReleaseTag,
  publishedReleaseTags,
  resolveReleaseIdentity,
} from './release-identity.mjs';

const VERSION = '3.16.0-pcs.2';
const CONFIG = {
  upstreamTag: 'v3.16.0',
  upstreamSha: 'b'.repeat(40),
  revision: 2,
  components: ['wa-pcs-combobox'],
};

function tempDir(t) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'pcs-release-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  return dir;
}

const file = name => ({ type: 'file', name });
const folder = (name, ...files) => ({ type: 'directory', name, files });

test('the jsDelivr listing must have the loader, styles and every component', async () => {
  const listed = folder(
    'dist-cdn',
    file('webawesome.loader.js'),
    folder('styles', file('webawesome.css'), folder('themes', file('default.css'))),
  );
  assert.deepEqual(missingCdnFiles({ files: [listed] }, CONFIG.components), [
    'dist-cdn/components/pcs-combobox/pcs-combobox.js',
  ]);

  const complete = {
    files: [
      { ...listed, files: [...listed.files, folder('components', folder('pcs-combobox', file('pcs-combobox.js')))] },
    ],
  };
  const answers = [new Error('jsDelivr answered 404'), { files: [listed] }, complete];
  const fetchJson = async () => {
    const answer = answers.shift();
    if (answer instanceof Error) throw answer;
    return answer;
  };
  await waitForCdn({ tag: 'cdn-v1', components: CONFIG.components, pause: 0, fetchJson });
  assert.equal(answers.length, 0);
  await assert.rejects(
    waitForCdn({ tag: 'cdn-v1', components: CONFIG.components, attempts: 2, pause: 0, fetchJson: async () => ({}) }),
    /does not list/,
  );
});

test('only the newest release tag deploys the site', () => {
  const tags = ['pcs-v3.16.0-pcs.1', 'pcs-v3.16.0-pcs.10', 'cdn-v9.9.9-pcs.9', 'v3.17.0', ''];
  assert.equal(isNewestRelease('3.16.0-pcs.10', tags), true);
  assert.equal(isNewestRelease('3.16.0-pcs.2', tags), false);
  assert.equal(isNewestRelease('3.17.0-pcs.1', tags), true);
  assert.ok(compareReleaseVersions('3.16.0-pcs.1', '3.15.9-pcs.9') > 0);
  assert.ok(compareReleaseVersions('3.16.0-pcs.1', '3.16.0-pcs.0') > 0);
  assert.equal(isNewestRelease('3.17.0-pcs.0', ['pcs-v3.16.0-pcs.4']), true);
  assert.throws(() => compareReleaseVersions('4.0.0', VERSION), /not a release version/);
});

test('the CDN tag holds only the CDN files and never changes', t => {
  const dir = tempDir(t);
  const repoRoot = path.join(dir, 'repo');
  const packageDir = path.join(dir, 'package');
  const git = (...args) => execFileSync('git', args, { cwd: repoRoot, encoding: 'utf8', stdio: 'pipe' }).trim();
  mkdirSync(repoRoot);
  git('init', '-q');
  git('config', 'user.name', 't');
  git('config', 'user.email', 't@example.com');
  writeFileSync(path.join(repoRoot, 'source.ts'), 'source');
  git('add', '.');
  git('commit', '-qm', 'source');
  mkdirSync(path.join(packageDir, 'dist-cdn/components'), { recursive: true });
  mkdirSync(path.join(packageDir, 'dist'));
  for (const name of ['LICENSE.md', 'LICENSE-PERUNCS.md', 'NOTICE.md', 'README.md', 'package.json', 'dist/a.js']) {
    writeFileSync(path.join(packageDir, name), name);
  }
  writeFileSync(path.join(packageDir, 'dist-cdn/webawesome.loader.js'), 'loader');
  const release = { packageDir, tag: 'cdn-v3.16.0-pcs.2', source: 'abc', repoRoot };

  const first = commitCdnTree(release);
  assert.equal(first.created, true);
  assert.equal(git('rev-list', '--count', first.tag), '1');
  assert.deepEqual(git('ls-tree', '-r', '--name-only', first.tag).split('\n'), [
    'LICENSE-PERUNCS.md',
    'LICENSE.md',
    'NOTICE.md',
    'README.md',
    'dist-cdn/webawesome.loader.js',
  ]);
  assert.equal(git('status', '--porcelain'), '');

  assert.deepEqual(commitCdnTree(release), { ...first, created: false });
  appendFileSync(path.join(packageDir, 'dist-cdn/webawesome.loader.js'), 'changed');
  assert.throws(() => commitCdnTree(release), /never changes/);
  rmSync(path.join(packageDir, 'NOTICE.md'));
  assert.throws(() => commitCdnTree({ ...release, tag: 'cdn-v3.16.0-pcs.3' }), /lacks NOTICE.md/);
});

test('the release assets are the verified candidate and the site', t => {
  const dir = tempDir(t);
  const pages = path.join(dir, 'pages');
  const assets = path.join(dir, 'assets');
  const candidate = path.join(dir, 'built.tgz');
  mkdirSync(pages);
  writeFileSync(path.join(pages, 'index.html'), 'x');
  writeFileSync(candidate, 'candidate');
  const { sha256 } = fileDigests(candidate);

  assert.throws(
    () => collectReleaseAssets({ candidate, sha256: 'c'.repeat(64), pages, out: assets }),
    /not the verified/,
  );
  collectReleaseAssets({ candidate, sha256, pages, out: assets });
  assert.equal(fileDigests(path.join(assets, 'candidate.tgz')).sha256, sha256);
  assert.ok(fileDigests(path.join(assets, 'pages.tar.gz')));
});

test('a published release is accepted only with the verified files, whatever its archive bytes', t => {
  const dir = tempDir(t);
  const archive = (name, files, mtime) => {
    const folder = path.join(dir, `${name}-files`);
    mkdirSync(path.join(folder, 'package'), { recursive: true });
    for (const [file, text] of Object.entries(files)) {
      writeFileSync(path.join(folder, 'package', file), text);
      utimesSync(path.join(folder, 'package', file), mtime, mtime);
    }
    const out = path.join(dir, `${name}.tgz`);
    execFileSync('tar', ['-C', folder, '-czf', out, 'package']);
    return out;
  };
  const verified = archive('verified', { 'a.js': 'a', 'b.js': 'b' }, 1_000_000);

  assertSameContents(verified, archive('repacked', { 'a.js': 'a', 'b.js': 'b' }, 2_000_000));
  for (const [name, files, problem] of [
    ['other', { 'a.js': 'a', 'b.js': 'changed' }, /package\/b\.js differs/],
    ['short', { 'a.js': 'a' }, /package\/b\.js is missing/],
    ['long', { 'a.js': 'a', 'b.js': 'b', 'c.js': 'c' }, /package\/c\.js is not in the verified files/],
  ]) {
    assert.throws(() => assertSameContents(verified, archive(name, files, 1_000_000)), problem, name);
  }
});

test('the published releases are an empty list only when GitHub says so, and a failed lookup fails', () => {
  assert.deepEqual(
    publishedReleaseTags(() => ''),
    [],
  );
  assert.deepEqual(
    publishedReleaseTags(() => 'pcs-v3.16.0-pcs.2\npcs-v3.16.0-pcs.1\n'),
    ['pcs-v3.16.0-pcs.2', 'pcs-v3.16.0-pcs.1'],
  );
  assert.throws(
    () =>
      publishedReleaseTags(() => {
        throw new Error('HTTP 503');
      }),
    /HTTP 503/,
  );
});

test('a release comes from the head of a release branch, in revision order, with its changelog entry', t => {
  const repoRoot = tempDir(t);
  const git = (...args) => execFileSync('git', args, { cwd: repoRoot, encoding: 'utf8', stdio: 'pipe' }).trim();
  const commit = (revision, { upstreamTag = 'v3.16.0', notes = '- A change.' } = {}) => {
    const version = `${upstreamTag.slice(1)}-pcs.${revision}`;
    writeFileSync(path.join(repoRoot, 'peruncs/release.json'), JSON.stringify({ ...CONFIG, upstreamTag, revision }));
    writeFileSync(
      path.join(repoRoot, 'CHANGELOG-PERUNCS.md'),
      `# Changelog\n\n## ${version} - 2026-12-21\n\n${notes}\n`,
    );
    git('add', '.');
    git(
      '-c',
      'user.name=t',
      '-c',
      'user.email=t@example.com',
      'commit',
      '--allow-empty',
      '-qm',
      `revision ${revision}`,
    );

    return git('rev-parse', 'HEAD');
  };
  mkdirSync(path.join(repoRoot, 'peruncs'));
  git('init', '-q');
  const run = { refType: 'branch', refName: 'main', repoRoot, fetch: false };

  // The first release on a Core release is revision 0, and the next one is one more than the highest tag.
  const first = commit(0);
  assert.deepEqual((({ tag, cdnTag, commit }) => ({ tag, cdnTag, commit }))(resolveReleaseIdentity(run)), {
    tag: 'pcs-v3.16.0-pcs.0',
    cdnTag: 'cdn-v3.16.0-pcs.0',
    commit: first,
  });
  git('tag', 'pcs-v3.16.0-pcs.0');
  assert.equal(resolveReleaseIdentity(run).commit, first, 'a run on the tagged commit finishes that release');
  commit(0);
  assert.throws(() => resolveReleaseIdentity(run), /already released from .*raise revision/);
  commit(2);
  assert.throws(() => resolveReleaseIdentity(run), /next release on v3.16.0 is revision 1, not 2/);
  // A changelog that cannot give the release notes stops the release before anything is tagged.
  commit(1, { notes: '' });
  assert.throws(() => resolveReleaseIdentity(run), /entry for 3\.16\.0-pcs\.1 is empty/);
  const fix = commit(1);
  assert.equal(resolveReleaseIdentity(run).commit, fix);
  // A tag whose release failed still counts, since a tag never moves.
  git('tag', 'pcs-v3.16.0-pcs.1');
  commit(1);
  assert.throws(() => resolveReleaseIdentity(run), /already released/);
  commit(2);
  assert.equal(resolveReleaseIdentity(run).version, '3.16.0-pcs.2');
  assert.equal(expectedRevision({ upstreamTag: 'v3.17.0' }, ['pcs-v3.16.0-pcs.4']), 0);

  // Only published releases are newer: a tag whose release failed keeps no site from being deployed.
  assert.equal(resolveReleaseIdentity({ ...run, publishedTags: ['pcs-v3.16.0-pcs.1'] }).newest, true);
  assert.equal(resolveReleaseIdentity({ ...run, publishedTags: ['pcs-v3.17.0-pcs.0'] }).newest, false);

  // Pages deploy a released version by its tag, whatever the branch holds now.
  assert.equal(resolveReleaseIdentity({ ...run, version: '3.16.0-pcs.0' }).commit, first);
  // Pages own the site only for the release that GitHub marks as the latest, also when run from main.
  assert.equal(
    resolveReleaseIdentity({ ...run, version: '3.16.0-pcs.0', latestTag: 'pcs-v3.16.0-pcs.0' }).newest,
    true,
  );
  assert.equal(
    resolveReleaseIdentity({ ...run, version: '3.16.0-pcs.0', latestTag: 'pcs-v3.16.0-pcs.1' }).newest,
    false,
  );
  assert.equal(
    latestReleaseTag(() => 'pcs-v3.16.0-pcs.1\n'),
    'pcs-v3.16.0-pcs.1',
  );
  assert.throws(() => resolveReleaseIdentity({ ...run, version: '3.16.0-pcs.9' }), /not a release tag/);

  // A maintenance branch releases its own Core line only.
  for (const [refName, upstreamTag, allowed] of [
    ['maintenance/v3.16', 'v3.16.0', true],
    ['maintenance/v3.16', 'v3.16.2', true],
    ['maintenance/v3.16', 'v3.17.0', false],
    ['maintenance/v3.1', 'v3.16.0', false],
  ]) {
    commit(upstreamTag === 'v3.16.0' ? 2 : 0, { upstreamTag });
    const attempt = () => resolveReleaseIdentity({ ...run, refName });
    if (allowed)
      assert.equal(attempt().tag, upstreamTag === 'v3.16.0' ? 'pcs-v3.16.0-pcs.2' : `pcs-${upstreamTag}-pcs.0`);
    else assert.throws(attempt, new RegExp(`${refName} releases Core`), `${refName} ${upstreamTag}`);
  }
  for (const refName of ['maintenance/v3.16-fix', 'maintenance/v3', 'feature']) {
    assert.throws(() => resolveReleaseIdentity({ ...run, refName }), /Run it on main or maintenance/, refName);
  }
  assert.throws(
    () => resolveReleaseIdentity({ ...run, refType: 'tag', refName: 'pcs-v3.16.0-pcs.0' }),
    /Run it on main/,
  );
});

test('only a release from main becomes the latest, and then only when nothing newer is published', () => {
  const v = '3.16.0-pcs.3';
  assert.equal(isLatestRelease({ refName: 'main', version: v, publishedTags: ['pcs-v3.16.0-pcs.2'] }), true);
  assert.equal(isLatestRelease({ refName: 'main', version: v, publishedTags: ['pcs-v3.17.0-pcs.0'] }), false);
  // Main moved to Core 3.17.0 and its release failed, so nothing newer is published: still not the latest.
  assert.equal(
    isLatestRelease({ refName: 'maintenance/v3.16', version: v, publishedTags: ['pcs-v3.16.0-pcs.2'] }),
    false,
  );
});

test('a rerun of an older release does not become the latest after a newer one was published', () => {
  // The publish job asks again right before it makes the GitHub Release.
  assert.equal(isNewestRelease('3.16.0-pcs.0', []), true, 'what the first attempt saw');
  assert.equal(
    isNewestRelease(
      '3.16.0-pcs.0',
      publishedReleaseTags(() => 'pcs-v3.17.0-pcs.0\n'),
    ),
    false,
  );
});

test('the Core comparison names every expected module that a build lacks', async t => {
  const dir = tempDir(t);

  for (const [build, files] of [
    ['core', CORE_MODULES],
    ['fork', CORE_MODULES.slice(2)],
  ]) {
    for (const file of files) {
      mkdirSync(path.dirname(path.join(dir, build, file)), { recursive: true });
      writeFileSync(path.join(dir, build, file), '');
    }
  }

  const { errors } = await compareCore({ coreDist: path.join(dir, 'core'), forkDist: path.join(dir, 'fork') });
  assert.deepEqual(
    errors,
    CORE_MODULES.slice(0, 2).map(file => `The fork has no ${file}`),
  );
});

test('the packed files are the staged files, without tests', () => {
  const staged = ['package.json', 'dist/webawesome.js'];
  assert.deepEqual(inventoryErrors([...staged].reverse(), staged), []);
  assert.deepEqual(inventoryErrors(['package.json', 'dist/a.test.js'], staged), [
    'npm left out dist/webawesome.js',
    'dist/a.test.js is for tests',
  ]);
  const types = ['internal/test/fixture.d.ts', 'internal/pcs/test/loaded.d.ts', 'components/pcs-a/test/data.js'];
  assert.deepEqual(inventoryErrors(types, types), [
    'internal/pcs/test/loaded.d.ts is for tests',
    'components/pcs-a/test/data.js is for tests',
  ]);
});

test('code without a source comment is noticed', () => {
  const imports = '/*! License */\nimport {\n  a\n} from "./a.js";\nimport "./b.js";\nexport {\n  a\n};\n';
  assert.equal(hasUnnamedCode(''), false);
  assert.equal(hasUnnamedCode(imports), false);
  assert.equal(hasUnnamedCode(`${imports}\n// src/internal/a.ts\nvar a = 1;`), false);
  assert.equal(hasUnnamedCode(`${imports}\nvar a = 1;`), true);
  const helpers =
    'var __defProp = Object.defineProperty;\nvar __export = (target, all) => {\n  for (var name in all)\n    0;\n};\n';
  assert.equal(hasUnnamedCode(`${helpers}\n${imports}`), false);
  assert.equal(hasUnnamedCode(`${helpers}var a = 1;\n${imports}`), true);
});

test('the browser comparison reports PerunCS code, changed modules and growth', () => {
  const core = {
    requests: 100,
    scriptBytes: 1000,
    styleBytes: 500,
    transferBytes: 800,
    sources: ['src/components/icon/icon.ts', 'src/internal/watch.ts'],
    urls: ['webawesome.loader.js', 'styles/webawesome.css'],
  };
  assert.deepEqual(compareSummaries('page', core, core), []);
  const errors = compareSummaries('page', core, {
    ...core,
    styleBytes: 501,
    sources: ['src/components/icon/icon.ts', 'src/internal/pcs/labels.ts', 'src/internal/slot.ts'],
    urls: [...core.urls, 'styles/themes/default.css', 'styles/themes/default.css', 'chunks/a.js'],
  });
  assert.match(errors.join('\n'), /PerunCS code: src\/internal\/pcs\/labels\.ts/);
  assert.match(errors.join('\n'), /styleBytes grew from 500 to 501/);
  // A failure names what was requested, so its cause shows: other files, or one file loaded twice.
  assert.match(errors.join('\n'), /page: only the fork requests: styles\/themes\/default\.css, chunks\/a\.js/);
  assert.match(errors.join('\n'), /page: the fork requests twice: styles\/themes\/default\.css/);
  assert.equal(errors.length, 6);
  assert.equal(compareSummaries('page', { ...core, sources: [] }, { ...core, sources: [] }).length, 1);
});

test('a URL that loads twice keeps the transfer size of each load', () => {
  const loads = [
    { url: 'a.css', bytes: 300 },
    { url: 'b.js', bytes: 50 },
    { url: 'a.css', bytes: 120 },
  ];
  assert.deepEqual(transferSizes(['a.css', 'b.js', 'a.css'], loads), [300, 50, 120]);
  assert.deepEqual(transferSizes(['a.css', 'a.css', 'a.css'], loads), [300, 120, undefined]);
  assert.equal(
    summarize([{ url: 'a.css', type: 'css', decodedBytes: 9, transferBytes: 300, sources: [] }]).urls[0],
    'a.css',
  );
});
