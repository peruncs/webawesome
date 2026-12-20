// Decides which release a workflow run is about. The tag is the identity: the version, the commit and the upstream pin
// come from the tag and the `release.json` inside it, never from the branch that the workflow runs on.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { parseArgs } from 'node:util';
import { runMain, writeOutputs } from './cli.mjs';
import { CONFIG_RELATIVE_PATH, defaultRepoRoot, deriveTag, validateReleaseConfig } from './release-config.mjs';

/** `main` and the branches for an older Core, such as `maintenance/v3.16`. */
const RELEASE_BRANCHES = /^(?:main|maintenance\/v\d+\.\d+)$/;

function gitIn(repoRoot) {
  return (...args) =>
    execFileSync('git', args, { cwd: repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

/**
 * Resolves a pushed release tag, or the tag of `version` for a manually started recovery. Throws when the run must not
 * act on that release.
 */
export function resolveReleaseIdentity({
  event,
  refType,
  refName,
  version = '',
  repoRoot = defaultRepoRoot(),
  fetch = true,
}) {
  const git = gitIn(repoRoot);

  if (event === 'workflow_dispatch' && (refType !== 'branch' || !RELEASE_BRANCHES.test(refName))) {
    throw new Error(`Recovery must run from main or maintenance/vX.Y, not from ${refType} ${refName}`);
  }

  const tag = version ? `pcs-v${version}` : refName;

  if (fetch) {
    git(
      'fetch',
      '--no-tags',
      '--force',
      'origin',
      '+refs/heads/main:refs/remotes/origin/main',
      '+refs/heads/maintenance/*:refs/remotes/origin/maintenance/*',
      '+refs/tags/*:refs/tags/*',
    );
  }

  let commit;
  let config;

  try {
    commit = git('rev-parse', '--verify', '--end-of-options', `refs/tags/${tag}^{commit}`);
    config = JSON.parse(git('show', `${commit}:${CONFIG_RELATIVE_PATH}`));
  } catch (error) {
    throw new Error(`Tag ${tag} does not name a commit with a readable ${CONFIG_RELATIVE_PATH}: ${error.message}`);
  }

  // The directories and the bridge file in the work tree belong to the branch, so only the config itself is checked.
  const validation = validateReleaseConfig(config, {
    checkGit: false,
    checkComponentsDirs: false,
    checkAllowedUpstream: false,
  });

  if (!validation.ok) {
    throw new Error(`Tag ${tag} has an invalid release config:\n${validation.errors.join('\n')}`);
  }

  if (deriveTag(config) !== tag) {
    throw new Error(`The release config in ${tag} describes ${deriveTag(config)}`);
  }

  if (!version && git('rev-parse', 'HEAD') !== commit) {
    throw new Error(`Tag ${tag} is not on the checked-out commit`);
  }

  const branches = git(
    'for-each-ref',
    '--contains',
    commit,
    '--format=%(refname:lstrip=3)',
    'refs/remotes/origin/main',
    'refs/remotes/origin/maintenance/',
  ).split('\n');

  if (!branches.some(branch => RELEASE_BRANCHES.test(branch))) {
    throw new Error(`Tag ${tag} is not reachable from main or maintenance/vX.Y`);
  }

  return { version: validation.version, tag, commit, config };
}

await runMain(import.meta.url, argv => {
  const { values } = parseArgs({
    args: argv,
    options: { version: { type: 'string' }, 'config-out': { type: 'string' } },
  });
  const { config, ...identity } = resolveReleaseIdentity({
    event: process.env.GITHUB_EVENT_NAME,
    refType: process.env.GITHUB_REF_TYPE,
    refName: process.env.GITHUB_REF_NAME,
    version: values.version,
  });

  if (values['config-out']) {
    mkdirSync(path.dirname(values['config-out']), { recursive: true });
    writeFileSync(values['config-out'], `${JSON.stringify(config, null, 2)}\n`);
  }

  writeOutputs(identity);
});
