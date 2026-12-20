// Writes and checks evidence.json, which binds the saved release assets to one tag, commit and upstream version.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { parseArgs } from 'node:util';
import { runMain } from './cli.mjs';
import { readPreviousLatest } from './promotion-policy.mjs';
import { CANDIDATE_FILE, fileDigests, PAGES_FILE } from './release-artifacts.mjs';
import { deriveTag, deriveVersion, PACKAGE_NAME } from './release-config.mjs';

const EVIDENCE_FILE = 'evidence.json';
export const RELEASE_MODES = ['bootstrap', 'oidc'];

/** The part of the evidence that follows from the release itself. Creating and checking use the same definition. */
function expectedEvidence({ dir, config, commit, mode, pages = true }) {
  const candidate = fileDigests(path.join(dir, CANDIDATE_FILE));

  return {
    package: PACKAGE_NAME,
    version: deriveVersion(config),
    tag: deriveTag(config),
    upstreamTag: config.upstreamTag,
    upstreamSha: config.upstreamSha,
    commit,
    releaseMode: mode,
    candidateSha256: candidate?.sha256,
    npmIntegrity: candidate?.npmIntegrity,
    ...(pages && { pagesSha256: fileDigests(path.join(dir, PAGES_FILE))?.sha256 }),
  };
}

export function createEvidence({ previousLatest, runId = '', ...release }) {
  if (!RELEASE_MODES.includes(release.mode)) {
    throw new Error(`Invalid release mode ${release.mode}`);
  }

  const evidence = { ...expectedEvidence(release), previousLatest, runId, node: process.version };
  writeFileSync(path.join(release.dir, EVIDENCE_FILE), `${JSON.stringify(evidence, null, 2)}\n`);

  return evidence;
}

/** Compares saved evidence with the release and the assets next to it. `mode` is checked only when given. */
export function verifyEvidence({ dir, ...release }) {
  const evidence = JSON.parse(readFileSync(path.join(dir, EVIDENCE_FILE), 'utf8'));
  const errors = [];

  for (const [name, expected] of Object.entries(expectedEvidence({ dir, ...release }))) {
    if (name === 'releaseMode' && expected === undefined) {
      if (!RELEASE_MODES.includes(evidence.releaseMode)) {
        errors.push(`releaseMode is ${evidence.releaseMode}`);
      }
    } else if (expected === undefined || evidence[name] !== expected) {
      errors.push(`${name} is ${evidence[name]}, expected ${expected}`);
    }
  }

  if (evidence.previousLatest === undefined) {
    errors.push('previousLatest is missing');
  }

  if (errors.length > 0) {
    throw new Error(`The release assets do not match their evidence:\n${errors.join('\n')}`);
  }

  return evidence;
}

await runMain(import.meta.url, argv => {
  const { positionals, values } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      ...Object.fromEntries(['dir', 'config', 'commit', 'mode'].map(name => [name, { type: 'string' }])),
      'skip-pages': { type: 'boolean' },
    },
  });
  const [command] = positionals;

  if (!['create', 'verify'].includes(command) || !values.dir || !values.config || !values.commit) {
    throw new Error(
      'Usage: release-evidence.mjs create|verify --dir DIR --config FILE --commit SHA [--mode MODE] [--skip-pages]',
    );
  }

  const release = { ...values, config: JSON.parse(readFileSync(values.config, 'utf8')) };

  if (command === 'create') {
    createEvidence({
      ...release,
      previousLatest: readPreviousLatest(values.mode),
      runId: process.env.GITHUB_RUN_ID,
    });
  } else {
    verifyEvidence({ ...release, pages: !values['skip-pages'] });
  }
});
