// Decides which release a workflow run is about.
// - The release workflow, started by hand on `main` or `maintenance/vX.Y`, releases that branch's checked-out commit:
//   the version comes from its `release.json`, and the run makes the source tag `pcs-v<version>` itself.
// - The Pages workflow names a released version, and gets the release of that tag; it is the newest only when GitHub
//   marks it as the latest release, the one decision of which release owns the site.
// - With `--newest <version>`, whether that version becomes the latest release, asked again right before the
//   GitHub Release is made: a rerun of an older release must not become the latest after a newer one was published.
import { execFileSync } from 'node:child_process';
import process from 'node:process';
import { parseArgs } from 'node:util';
import { CHANGELOG, changelogErrors } from './changelog.mjs';
import { runMain, writeOutputs } from './cli.mjs';
import {
  CONFIG_RELATIVE_PATH,
  defaultRepoRoot,
  deriveCdnTag,
  deriveTag,
  isNewestRelease,
  upstreamVersion,
  validateReleaseConfig,
} from './release-config.mjs';

/** `main` and the branches for an older Core, such as `maintenance/v3.16`. */
const RELEASE_BRANCHES = /^(?:main|maintenance\/v\d+\.\d+)$/;

function gitIn(repoRoot) {
  return (...args) =>
    execFileSync('git', args, { cwd: repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

/**
 * The revision that the next release on the Core release of `config` must have: 0 for the first, else one more than the
 * highest source tag. A tag whose release failed counts too, since a tag never moves.
 */
export function expectedRevision(config, tags) {
  const prefix = `pcs-v${upstreamVersion(config)}-pcs.`;
  const revisions = tags
    .filter(tag => tag.startsWith(prefix) && /^\d+$/.test(tag.slice(prefix.length)))
    .map(tag => Number(tag.slice(prefix.length)));

  return revisions.length === 0 ? 0 : Math.max(...revisions) + 1;
}

/**
 * The release of the checked-out commit of a release branch, or with `version` the released version that Pages deploys.
 * A run on a commit that already has its source tag finishes that release. Throws when the run must not act.
 */
export function resolveReleaseIdentity({
  refType,
  refName,
  version = '',
  publishedTags = [],
  latestTag = null,
  repoRoot = defaultRepoRoot(),
  fetch = true,
}) {
  const git = gitIn(repoRoot);

  if (refType !== 'branch' || !RELEASE_BRANCHES.test(refName)) {
    throw new Error(`Run it on main or maintenance/vX.Y, not on ${refType} ${refName}`);
  }

  if (fetch) {
    git('fetch', '--no-tags', '--force', 'origin', '+refs/tags/pcs-v*:refs/tags/pcs-v*');
  }

  const tagCommit = tag => {
    try {
      return git('rev-parse', '--verify', '--quiet', '--end-of-options', `refs/tags/${tag}^{commit}`);
    } catch {
      return null;
    }
  };
  const commit = version ? tagCommit(`pcs-v${version}`) : git('rev-parse', 'HEAD');

  if (!commit) {
    throw new Error(`pcs-v${version} is not a release tag`);
  }

  const config = JSON.parse(git('show', `${commit}:${CONFIG_RELATIVE_PATH}`));
  // The directories in the work tree belong to the branch, so only the config itself is checked.
  const validation = validateReleaseConfig(config, { checkGit: false, checkComponentsDirs: false });

  if (!validation.ok) {
    throw new Error(`${CONFIG_RELATIVE_PATH} of ${commit} is invalid:\n${validation.errors.join('\n')}`);
  }

  const tag = deriveTag(config);
  const line = /^maintenance\/v(\d+\.\d+)$/.exec(refName)?.[1];

  if (line && !upstreamVersion(config).startsWith(`${line}.`)) {
    throw new Error(`${refName} releases Core ${line}.x, not ${config.upstreamTag}`);
  }

  if (version && tag !== `pcs-v${version}`) {
    throw new Error(`The release config in pcs-v${version} describes ${tag}`);
  }

  const tagged = tagCommit(tag);

  if (tagged && tagged !== commit) {
    throw new Error(`${tag} is already released from ${tagged}: raise revision in ${CONFIG_RELATIVE_PATH}`);
  }

  if (!version) {
    // Checked before anything is tagged, so a release never stops at its notes after its tags exist.
    const errors = changelogErrors(git('show', `${commit}:${CHANGELOG}`), validation.version);

    if (errors.length > 0) throw new Error(errors.join('\n'));
  }

  if (!tagged) {
    const expected = expectedRevision(config, git('tag', '--list', 'pcs-v*').split('\n'));

    if (config.revision !== expected) {
      throw new Error(`The next release on ${config.upstreamTag} is revision ${expected}, not ${config.revision}`);
    }
  }

  // Pages show the newest release only; a fix on a maintenance branch leaves them as they are. Only published releases
  // count: a newer source tag whose release failed must not keep the site of the last good one from being deployed.
  const newest = version ? tag === latestTag : isLatestRelease({ refName, version: validation.version, publishedTags });

  return { version: validation.version, tag, cdnTag: deriveCdnTag(config), commit, newest };
}

/**
 * Whether a release becomes the latest one, which the site shows: a release from `main` that is newer than every
 * published release. A maintenance release never does, also when a newer release on `main` failed.
 */
export function isLatestRelease({ refName, version, publishedTags }) {
  return refName === 'main' && isNewestRelease(version, publishedTags);
}

/** The tag of the release that GitHub marks as the latest. A failed lookup throws. */
export function latestReleaseTag(run = (command, args) => execFileSync(command, args, { encoding: 'utf8' })) {
  return run('gh', ['release', 'view', '--json', 'tagName', '--jq', '.tagName']).trim();
}

/**
 * The tags of the published GitHub Releases of this repository. A failed lookup throws: an empty answer must mean that
 * nothing is published, or an older release could replace the site of a newer one.
 */
export function publishedReleaseTags(run = (command, args) => execFileSync(command, args, { encoding: 'utf8' })) {
  const listed = run('gh', [
    'release',
    'list',
    '--exclude-drafts',
    '--limit',
    '1000',
    '--json',
    'tagName',
    '--jq',
    '.[].tagName',
  ]);

  return listed
    .split('\n')
    .map(tag => tag.trim())
    .filter(Boolean);
}

await runMain(import.meta.url, argv => {
  const { values } = parseArgs({ args: argv, options: { version: { type: 'string' }, newest: { type: 'string' } } });

  if (values.newest) {
    writeOutputs({
      newest: isLatestRelease({
        refName: process.env.GITHUB_REF_NAME,
        version: values.newest,
        publishedTags: publishedReleaseTags(),
      }),
    });
    return;
  }

  writeOutputs(
    resolveReleaseIdentity({
      refType: process.env.GITHUB_REF_TYPE,
      refName: process.env.GITHUB_REF_NAME,
      version: values.version,
      publishedTags: values.version ? [] : publishedReleaseTags(),
      latestTag: values.version ? latestReleaseTag() : null,
    }),
  );
});
