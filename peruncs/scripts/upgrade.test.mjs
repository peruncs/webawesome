import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { translationChanges, upgrade } from './upgrade.mjs';

test('Core translations that were added and removed are named', () => {
  assert.deepEqual(
    translationChanges(
      'A\tpackages/webawesome/src/translations/eo.ts\nM\tx/de.ts\nD\tpackages/webawesome/src/translations/la.ts',
    ),
    { added: ['eo'], removed: ['la'] },
  );
});

test('an upgrade merges a Core release tag on a new branch and points release.json at it, without committing', t => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'pcs-upgrade-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const gitIn =
    dir =>
    (...args) =>
      execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: 'pipe' }).trim();
  const write = (dir, file, text) => {
    mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    writeFileSync(path.join(dir, file), text);
  };
  const identity = ['-c', 'user.name=t', '-c', 'user.email=t@example.com'];

  // Core with two releases; the second adds a language and a file at a path the fork uses.
  const core = path.join(root, 'core');
  const coreGit = gitIn(core);
  mkdirSync(core);
  coreGit('init', '-q', '-b', 'main');
  write(core, 'packages/webawesome/src/translations/en.ts', 'en');
  write(core, 'packages/webawesome/src/components/input/input.ts', '// input');
  coreGit('add', '.');
  coreGit(...identity, 'commit', '-qm', 'Core 1.0.0');
  coreGit('tag', 'v1.0.0');
  const v1 = coreGit('rev-parse', 'HEAD');
  write(core, 'packages/webawesome/src/translations/eo.ts', 'eo');
  coreGit('add', '.');
  coreGit(...identity, 'commit', '-qm', 'Core 1.1.0');
  coreGit('tag', 'v1.1.0');
  const v11 = coreGit('rev-parse', 'HEAD');
  write(core, 'peruncs/notes.md', 'Core uses the fork path');
  coreGit('add', '.');
  coreGit(...identity, 'commit', '-qm', 'Core 1.2.0');
  coreGit('tag', 'v1.2.0');

  // The fork: Core 1.0.0 and its own files, on a bare origin.
  const fork = path.join(root, 'fork');
  execFileSync('git', ['clone', '-q', '--no-tags', '--branch', 'v1.0.0', core, fork], { stdio: 'pipe' });
  const forkGit = gitIn(fork);
  // A clone may copy Core's tags; the fork holds none.
  for (const tag of forkGit('tag', '--list').split('\n').filter(Boolean)) forkGit('tag', '-d', tag);
  forkGit('switch', '-q', '-c', 'main');
  write(fork, 'peruncs/release.json', JSON.stringify({ upstreamTag: 'v1.0.0', upstreamSha: v1, revision: 3 }));
  write(fork, 'peruncs/notes.md', 'the fork’s own file');
  forkGit('add', '.');
  forkGit(...identity, 'commit', '-qm', 'fork');
  execFileSync('git', ['clone', '-q', '--bare', fork, path.join(root, 'origin.git')], { stdio: 'pipe' });
  forkGit('remote', 'set-url', 'origin', path.join(root, 'origin.git'));
  forkGit('config', 'user.name', 't');
  forkGit('config', 'user.email', 't@example.com');
  const run = version => upgrade({ version, repoRoot: fork, upstreamUrl: core, log: () => {} });

  assert.throws(() => run('1.1.0-rc.1'), /final Core release/);
  assert.throws(() => run('1.0.0'), /already on Core v1\.0\.0/);
  write(fork, 'stray.txt', 'x');
  assert.throws(() => run('1.1.0'), /Commit or stash/);
  rmSync(path.join(fork, 'stray.txt'));

  assert.deepEqual(run('1.1.0'), { branch: 'upgrade/v1.1.0', sha: v11 });
  assert.equal(forkGit('branch', '--show-current'), 'upgrade/v1.1.0');
  assert.deepEqual(JSON.parse(readFileSync(path.join(fork, 'peruncs/release.json'), 'utf8')), {
    upstreamTag: 'v1.1.0',
    upstreamSha: v11,
    revision: 0,
  });
  assert.equal(forkGit('rev-parse', 'MERGE_HEAD'), v11, 'the merge waits for the developer’s commit');
  assert.equal(forkGit('tag', '--list'), '', 'Core’s tags stay in Core’s repository');

  // A Core file at a path the fork uses stops the merge with the files to move.
  forkGit('reset', '-q', '--hard');
  forkGit('switch', '-q', 'main');
  assert.throws(() => run('1.2.0'), /merge stopped on:\nperuncs\/notes\.md\n.*\n.*git merge --abort/);
  assert.equal(JSON.parse(readFileSync(path.join(fork, 'peruncs/release.json'), 'utf8')).upstreamTag, 'v1.2.0');

  // Any other failure of the merge changes nothing more, and shows git's own error.
  forkGit('reset', '-q', '--hard');
  forkGit('switch', '-q', 'main');
  forkGit('branch', '-D', 'upgrade/v1.1.0');
  // Core's test commits are unsigned, so a merge that requires signatures fails without a conflict.
  forkGit('config', 'merge.verifySignatures', 'true');
  assert.throws(
    () => run('1.1.0'),
    /git merge failed, and nothing else was changed:\n.*\nTo give up the upgrade: git switch main; git branch -D upgrade\/v1\.1\.0$/s,
  );
  assert.equal(JSON.parse(readFileSync(path.join(fork, 'peruncs/release.json'), 'utf8')).upstreamTag, 'v1.0.0');
});
