import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { hasUnnamedCode } from './cold-page.mjs';
import { compareSummaries } from './compare-cdn.mjs';
import { compareCore, CORE_MODULES } from './compare-core.mjs';
import { compareReleaseVersions, decidePromotion, promote, readPreviousLatest } from './promotion-policy.mjs';
import { assertVersionAvailable, missingCdnFiles, readLatest, readVersionState } from './registry-state.mjs';
import { collectReleaseAssets, fileDigests, inventoryErrors } from './release-artifacts.mjs';
import { createEvidence, verifyEvidence } from './release-evidence.mjs';
import { resolveReleaseIdentity } from './release-identity.mjs';

const VERSION = '3.16.0-pcs.2';
const CONFIG = {
  upstreamTag: 'v3.16.0',
  upstreamSha: 'b'.repeat(40),
  revision: 2,
  components: ['wa-pcs-combobox'],
  allowedUpstreamChanges: [],
};

/** npm that answers each call with the next value. An Error value becomes a failed npm run. */
function fakeNpm(...answers) {
  const calls = [];
  const run = args => {
    calls.push(args.join(' '));
    const answer = answers.shift();

    if (answer instanceof Error) {
      throw answer;
    }

    return answer === undefined ? '' : JSON.stringify(answer);
  };

  return Object.assign(run, { calls });
}

const failure = code => Object.assign(new Error(code), { stdout: JSON.stringify({ error: { code } }) });
const E404 = failure('E404');
const OFFLINE = failure('EAI_AGAIN');

function tempDir(t) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'pcs-release-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  return dir;
}

test('only a structured npm E404 means that something is missing', () => {
  assert.equal(readLatest(fakeNpm('3.16.0-pcs.1')), '3.16.0-pcs.1');
  assert.equal(readLatest(fakeNpm(E404)), null);
  assert.throws(() => readLatest(fakeNpm(OFFLINE)), /EAI_AGAIN/);
  assert.throws(() => readLatest(fakeNpm(undefined)), /no readable answer/);
  assert.throws(
    () => readLatest(fakeNpm(Object.assign(new Error(), { stderr: 'npm error code E404' }))),
    /no readable/,
  );

  assert.doesNotThrow(() => assertVersionAvailable(VERSION, fakeNpm(E404)));
  assert.throws(() => assertVersionAvailable(VERSION, fakeNpm(OFFLINE)), /EAI_AGAIN/);
  assert.throws(
    () => assertVersionAvailable(VERSION, fakeNpm({ version: VERSION, 'dist.integrity': 'sha512-a' })),
    /already exists/,
  );
});

test('a published version must hold the verified bytes', () => {
  const candidate = { version: VERSION, integrity: 'sha512-a' };
  assert.equal(readVersionState(candidate, fakeNpm({ version: VERSION, 'dist.integrity': 'sha512-a' })), 'published');
  assert.equal(readVersionState(candidate, fakeNpm(E404)), 'missing');
  assert.throws(
    () => readVersionState(candidate, fakeNpm({ version: VERSION, 'dist.integrity': 'sha512-b' })),
    /differs/,
  );
});

test('the jsDelivr listing must have the loader, styles and every component', () => {
  const file = name => ({ type: 'file', name });
  const folder = (name, ...files) => ({ type: 'directory', name, files });
  const tree = {
    files: [
      folder(
        'dist-cdn',
        file('webawesome.loader.js'),
        folder('styles', file('webawesome.css'), folder('themes', file('default.css'))),
      ),
    ],
  };
  assert.deepEqual(missingCdnFiles(tree, CONFIG.components), ['dist-cdn/components/pcs-combobox/pcs-combobox.js']);
});

test('only a newer release becomes latest', () => {
  const release = { version: VERSION, previousLatest: '3.16.0-pcs.1', mode: 'oidc' };
  assert.equal(decidePromotion({ ...release, latest: '3.16.0-pcs.1' }), 'promote');
  assert.equal(decidePromotion({ ...release, latest: VERSION }), 'current');
  assert.equal(decidePromotion({ ...release, latest: '3.16.0-pcs.10' }), 'leave');
  assert.equal(decidePromotion({ ...release, version: '3.15.4-pcs.9', latest: '3.16.0-pcs.1' }), 'leave');
  assert.equal(decidePromotion({ ...release, mode: 'bootstrap', latest: '3.16.0-pcs.1' }), 'manual');
  assert.throws(() => decidePromotion({ ...release, latest: '4.0.0' }), /not a release version/);
  assert.ok(compareReleaseVersions('3.16.0-pcs.1', '3.15.9-pcs.9') > 0);
});

test('a missing latest is accepted only for the first release in bootstrap mode', () => {
  const missing = { version: VERSION, latest: null };
  assert.equal(decidePromotion({ ...missing, previousLatest: null, mode: 'bootstrap' }), 'manual');
  assert.throws(() => decidePromotion({ ...missing, previousLatest: null, mode: 'oidc' }), /stays unchanged/);
  assert.throws(
    () => decidePromotion({ ...missing, previousLatest: '3.16.0-pcs.1', mode: 'bootstrap' }),
    /stays unchanged/,
  );
  assert.equal(readPreviousLatest('bootstrap', fakeNpm(E404)), null);
  assert.throws(() => readPreviousLatest('oidc', fakeNpm(E404)), /bootstrap/);
});

test('promotion follows the registry as it is now and never acts on a failed read', async () => {
  const release = { version: VERSION, previousLatest: '3.16.0-pcs.1', mode: 'oidc', retry: { attempts: 2, pause: 0 } };
  const tagged = `dist-tag add @peruncs/webawesome@${VERSION} latest`;

  const normal = fakeNpm('3.16.0-pcs.1', undefined, '3.16.0-pcs.1', VERSION);
  assert.equal(await promote({ ...release, run: normal }), true);
  assert.ok(normal.calls.includes(tagged));

  const overtaken = fakeNpm('3.16.0-pcs.3');
  assert.equal(await promote({ ...release, run: overtaken }), false);
  assert.equal(overtaken.calls.length, 1);

  for (const answer of [OFFLINE, E404]) {
    const run = fakeNpm(answer);
    await assert.rejects(promote({ ...release, run }));
    assert.equal(run.calls.length, 1);
  }
});

test('evidence binds the assets to the release', t => {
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
  const release = { dir: assets, config: CONFIG, commit: 'a'.repeat(40), mode: 'oidc' };
  createEvidence({ ...release, previousLatest: null });

  assert.equal(verifyEvidence(release).version, VERSION);
  assert.throws(() => verifyEvidence({ ...release, commit: 'd'.repeat(40) }), /commit is/);
  assert.throws(() => verifyEvidence({ ...release, config: { ...CONFIG, revision: 3 } }), /version is/);
  assert.throws(() => verifyEvidence({ ...release, mode: 'bootstrap' }), /releaseMode is/);
  appendFileSync(path.join(assets, 'pages.tar.gz'), 'changed');
  assert.throws(() => verifyEvidence(release), /pagesSha256 is/);
  assert.doesNotThrow(() => verifyEvidence({ ...release, pages: false }));
  rmSync(path.join(assets, 'candidate.tgz'));
  assert.throws(() => verifyEvidence({ ...release, pages: false }), /candidateSha256 is/);
});

test('a release is recoverable from its tag after the branch moved on', t => {
  const repoRoot = tempDir(t);
  const git = (...args) => execFileSync('git', args, { cwd: repoRoot, encoding: 'utf8', stdio: 'pipe' }).trim();
  const commit = revision => {
    writeFileSync(path.join(repoRoot, 'peruncs/release.json'), JSON.stringify({ ...CONFIG, revision }));
    git('add', '.');
    git('-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-qm', `revision ${revision}`);

    return git('rev-parse', 'HEAD');
  };
  mkdirSync(path.join(repoRoot, 'peruncs'));
  git('init', '-q');
  const released = commit(2);
  git('tag', `pcs-v${VERSION}`);
  git('update-ref', 'refs/remotes/origin/main', released);
  const push = { event: 'push', refType: 'tag', refName: `pcs-v${VERSION}`, repoRoot, fetch: false };
  assert.equal(resolveReleaseIdentity(push).commit, released);

  git('update-ref', 'refs/remotes/origin/main', commit(3));
  const resume = { ...push, event: 'workflow_dispatch', refType: 'branch', refName: 'main', version: VERSION };
  const identity = resolveReleaseIdentity(resume);
  assert.deepEqual([identity.version, identity.commit, identity.config.revision], [VERSION, released, 2]);

  assert.throws(() => resolveReleaseIdentity(push), /not on the checked-out commit/);
  assert.throws(() => resolveReleaseIdentity({ ...resume, refName: 'feature' }), /must run from main/);
  assert.throws(() => resolveReleaseIdentity({ ...resume, version: '3.16.0-pcs.9' }), /does not name a commit/);
  git('tag', 'pcs-v3.16.0-pcs.7');
  assert.throws(() => resolveReleaseIdentity({ ...resume, version: '3.16.0-pcs.7' }), /describes pcs-v3.16.0-pcs.3/);
  git('update-ref', '-d', 'refs/remotes/origin/main');
  assert.throws(() => resolveReleaseIdentity(resume), /not reachable/);

  for (const [branch, isRelease] of [
    ['maintenance/experiment', false],
    ['maintenance/v3.16-fix', false],
    ['maintenance/v3', false],
    ['maintenance/v3.16', true],
  ]) {
    const ref = `refs/remotes/origin/${branch}`;
    git('update-ref', ref, released);

    if (isRelease) {
      assert.equal(resolveReleaseIdentity({ ...resume, refName: branch }).commit, released);
    } else {
      assert.throws(() => resolveReleaseIdentity(resume), /not reachable/, branch);
      assert.throws(() => resolveReleaseIdentity({ ...resume, refName: branch }), /must run from main/, branch);
      git('update-ref', '-d', ref);
    }
  }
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
  };
  assert.deepEqual(compareSummaries('page', core, core), []);
  const errors = compareSummaries('page', core, {
    ...core,
    styleBytes: 501,
    sources: ['src/components/icon/icon.ts', 'src/internal/pcs/labels.ts', 'src/internal/slot.ts'],
  });
  assert.equal(errors.length, 4);
  assert.match(errors.join('\n'), /PerunCS code: src\/internal\/pcs\/labels\.ts/);
  assert.equal(compareSummaries('page', { ...core, sources: [] }, { ...core, sources: [] }).length, 1);
});
