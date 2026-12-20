// Decides whether a verified release becomes npm `latest`, and changes the dist-tag when the workflow may do that.
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { runMain, writeOutputs } from './cli.mjs';
import { readLatest, runNpm, until } from './registry-state.mjs';
import { PACKAGE_NAME } from './release-config.mjs';

const VERSION = /^(\d+)\.(\d+)\.(\d+)-pcs\.(\d+)$/;

/** Compares two release versions: negative, zero or positive. Throws when either is not a release version. */
export function compareReleaseVersions(a, b) {
  const [left, right] = [a, b].map(version => {
    const match = VERSION.exec(version);

    if (!match) {
      throw new Error(`${JSON.stringify(version)} is not a release version`);
    }

    return match.slice(1).map(Number);
  });
  const index = left.findIndex((part, position) => part !== right[position]);

  return index === -1 ? 0 : left[index] - right[index];
}

/**
 * Answers `current` (already latest), `leave` (latest is newer), `promote` or `manual` (a maintainer must promote).
 * `latest` and `previousLatest` are null when npm has no such package. That is normal only for the first release, which
 * a maintainer makes in bootstrap mode; anywhere else it is a registry problem and throws.
 */
export function decidePromotion({ version, latest, previousLatest, mode }) {
  if (latest === null) {
    if (mode !== 'bootstrap' || previousLatest !== null) {
      throw new Error('npm has no latest version, and this is not the first release; latest stays unchanged');
    }

    return 'manual';
  }

  const order = compareReleaseVersions(version, latest);

  if (order <= 0) {
    return order === 0 ? 'current' : 'leave';
  }

  return mode === 'bootstrap' ? 'manual' : 'promote';
}

/** The `latest` version at the time a candidate is made. Only the bootstrap path may find none. */
export function readPreviousLatest(mode, run = runNpm) {
  const latest = readLatest(run);

  if (latest === null && mode !== 'bootstrap') {
    throw new Error('npm has no latest version; the first release must use bootstrap mode');
  }

  return latest;
}

/** Applies the decision. Answers whether `version` is npm latest afterwards. */
export async function promote({ version, previousLatest, mode, run = runNpm, retry }) {
  const decision = decidePromotion({ version, latest: readLatest(run), previousLatest, mode });
  const command = ['dist-tag', 'add', `${PACKAGE_NAME}@${version}`, 'latest'];

  if (decision === 'manual') {
    throw new Error(
      `Bootstrap mode cannot change latest. Run "npm ${command.join(' ')}" with 2FA, then rerun this job.`,
    );
  }

  if (decision === 'promote') {
    run(command);
    await until(
      () => {
        const latest = readLatest(run);

        if (latest !== version) {
          throw new Error(`npm latest is ${latest}, expected ${version}`);
        }
      },
      { attempts: 6, ...retry },
    );
  }

  return decision !== 'leave';
}

await runMain(import.meta.url, async argv => {
  const { positionals, values } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: { version: { type: 'string' }, evidence: { type: 'string' } },
  });
  const { version } = values;

  if (positionals[0] === 'promote' && version && values.evidence) {
    const { previousLatest, releaseMode } = JSON.parse(readFileSync(values.evidence, 'utf8'));
    writeOutputs({ isLatest: await promote({ version, previousLatest, mode: releaseMode }) });
  } else if (positionals[0] === 'require-latest' && version) {
    const latest = readLatest();

    if (latest !== version) {
      throw new Error(`npm latest is ${latest}, not ${version}; Pages shows only the latest release`);
    }
  } else {
    throw new Error('Usage: promotion-policy.mjs promote --version V --evidence FILE | require-latest --version V');
  }
});
