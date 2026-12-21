// Starts an upgrade to a Core release: a branch `upgrade/v<version>` from the fork's `main`, with the release tag merged
// and `peruncs/release.json` pointing at it with revision 0. It commits nothing: build, test, add to the changelog, then
// commit, push and open a pull request.
//   node peruncs/scripts/upgrade.mjs 3.17.0
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { checkCollisions } from './check-diff.mjs';
import { runMain } from './cli.mjs';
import {
  compareReleaseVersions,
  CONFIG_RELATIVE_PATH,
  defaultRepoRoot,
  UPSTREAM_URL,
  upstreamVersion,
} from './release-config.mjs';

const TRANSLATIONS = 'packages/webawesome/src/translations';

/** The languages that Core added and removed between two commits, from `git diff --name-status`. */
export function translationChanges(nameStatus) {
  const changes = { added: [], removed: [] };
  for (const line of nameStatus.split('\n').filter(Boolean)) {
    const [status, file] = line.split('\t');
    const language = path.basename(file, '.ts');
    if (status === 'A') changes.added.push(language);
    if (status === 'D') changes.removed.push(language);
  }
  return changes;
}

export function upgrade({ version, repoRoot = defaultRepoRoot(), upstreamUrl = UPSTREAM_URL, log = console.log }) {
  if (!/^\d+\.\d+\.\d+$/.test(version ?? '')) {
    throw new Error('Name a final Core release such as 3.17.0: the fork takes no prerelease and no branch');
  }

  const git = (...args) =>
    execFileSync('git', args, { cwd: repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

  if (git('status', '--porcelain') !== '') throw new Error('Commit or stash your changes first');

  const tag = `v${version}`;
  git('fetch', 'origin', 'main');
  const current = JSON.parse(git('show', `origin/main:${CONFIG_RELATIVE_PATH}`));

  if (compareReleaseVersions(`${version}-pcs.0`, `${upstreamVersion(current)}-pcs.0`) <= 0) {
    throw new Error(`main is already on Core ${current.upstreamTag}`);
  }

  // The tag's commit only: Core's tags stay in Core's repository.
  git('fetch', '--no-tags', upstreamUrl, `refs/tags/${tag}`);
  const sha = git('rev-parse', '--verify', 'FETCH_HEAD^{commit}');
  const branch = `upgrade/${tag}`;
  const start = git('rev-parse', '--abbrev-ref', 'HEAD');
  git('switch', '--no-track', '-c', branch, 'origin/main');
  log(`On ${branch}: merging Core ${tag} (${sha})`);

  const merge = spawnSync('git', ['merge', '--no-ff', '--no-commit', '-m', `Merge Web Awesome Core ${tag}`, sha], {
    cwd: repoRoot,
    encoding: 'utf8',
  });
  // `git merge --abort` only works while a merge is under way; a merge that failed early left none.
  const abandon = () => {
    const merging = spawnSync('git', ['rev-parse', '-q', '--verify', 'MERGE_HEAD'], { cwd: repoRoot }).status === 0;
    return `To give up the upgrade: ${merging ? 'git merge --abort; ' : ''}git switch ${start}; git branch -D ${branch}`;
  };
  // A conflict leaves files to resolve; any other failure leaves no merge to finish, and changes nothing more.
  const conflicts = merge.status === 0 ? '' : git('diff', '--name-only', '--diff-filter=U');

  if (merge.status !== 0 && !conflicts) {
    throw new Error(
      `git merge failed, and nothing else was changed:\n${(merge.stderr || merge.stdout).trim()}\n${abandon()}`,
    );
  }

  const configFile = path.join(repoRoot, CONFIG_RELATIVE_PATH);
  const config = { ...JSON.parse(readFileSync(configFile, 'utf8')), upstreamTag: tag, upstreamSha: sha, revision: 0 };
  writeFileSync(configFile, `${JSON.stringify(config, null, 2)}\n`);
  log(`${CONFIG_RELATIVE_PATH}: ${tag}, ${sha}, revision 0`);

  const languages = translationChanges(git('diff', '--name-status', current.upstreamSha, sha, '--', TRANSLATIONS));
  if (languages.added.length + languages.removed.length > 0) {
    log(
      `Core's translations: added ${languages.added.join(', ') || 'none'}, removed ${languages.removed.join(', ') || 'none'}.`,
    );
    log('Name them in the changelog, for applications that list the languages they load.');
  }

  if (conflicts) {
    throw new Error(
      `The merge stopped on:\n${conflicts}\nCore added files at paths the fork uses: move the fork's files to new ` +
        `names, mark the paths resolved with git add, and go on as after a clean merge.\n${abandon()}`,
    );
  }

  const collisions = checkCollisions(repoRoot, config);
  if (collisions.length > 0) throw new Error(`Core and the fork use the same names:\n${collisions.join('\n')}`);

  log(
    `Next: build and test, rename Unreleased in CHANGELOG-PERUNCS.md to ${version}-pcs.0 with the upgrade in it, then`,
  );
  log(
    'commit (this finishes the merge), push and open a pull request. Merge it with a merge commit, which keeps Core’s',
  );
  log('history.');
  return { branch, sha };
}

await runMain(import.meta.url, ([version]) => {
  upgrade({ version });
});
