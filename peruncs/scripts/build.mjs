// The one build of the fork, locally and in CI. It runs Core's own build and changes no Core file for good. While the
// build runs:
// - the package manifest carries the fork's name and version, because Core's generators write them into the outputs;
// - Core's event barrel, `src/events/events.ts`, also exports the fork's `wa-pcs-*` events, because Core generates its
//   React wrappers with event imports from it.
// Afterwards the manifest, the barrel and the `src/ssr/all.ts` that the build regenerates are put back exactly as they
// were, also when the build fails or is interrupted.
//   node peruncs/scripts/build.mjs
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { defaultRepoRoot, forkPackageIdentity, loadReleaseConfig, validateReleaseConfig } from './release-config.mjs';

export const PACKAGE_MANIFEST = 'packages/webawesome/package.json';
export const EVENT_BARREL = 'packages/webawesome/src/events/events.ts';
export const EVENT_EXPORT = "export type * from './pcs-events.js';";
const REGENERATED = 'packages/webawesome/src/ssr/all.ts';

/** Core's event barrel with the fork's events exported too. */
export function withForkEvents(barrel) {
  if (barrel.includes(EVENT_EXPORT)) {
    throw new Error(`${EVENT_BARREL} already exports the fork's events: restore it with git restore ${EVENT_BARREL}`);
  }
  return `${barrel.trimEnd()}\n${EVENT_EXPORT}\n`;
}

/** Runs `command` (Core's build by default) in the package with the fork's identity and events, then restores the files. */
export function build({ root = defaultRepoRoot(), version, command = ['npm', 'run', 'build'] } = {}) {
  const saved = new Map(
    [PACKAGE_MANIFEST, EVENT_BARREL, REGENERATED].map(file => [file, readFileSync(path.join(root, file), 'utf8')]),
  );
  // Ctrl+C reaches the build and this process alike: let the build stop, then restore the files.
  const ignore = () => {};
  process.on('SIGINT', ignore).on('SIGTERM', ignore);
  try {
    const manifest = forkPackageIdentity(JSON.parse(saved.get(PACKAGE_MANIFEST)), version);
    writeFileSync(path.join(root, PACKAGE_MANIFEST), `${JSON.stringify(manifest, null, 2)}\n`);
    writeFileSync(path.join(root, EVENT_BARREL), withForkEvents(saved.get(EVENT_BARREL)));
    const { status, signal, error } = spawnSync(command[0], command.slice(1), {
      cwd: path.join(root, 'packages/webawesome'),
      stdio: 'inherit',
    });
    if (error) throw error;
    if (status !== 0) throw new Error(`${command.join(' ')} failed (${signal ?? `status ${status}`})`);
  } finally {
    for (const [file, text] of saved) writeFileSync(path.join(root, file), text);
    process.off('SIGINT', ignore).off('SIGTERM', ignore);
  }
}

if (import.meta.main) {
  try {
    const root = defaultRepoRoot();
    const validation = validateReleaseConfig(loadReleaseConfig(root).config, { repoRoot: root });
    if (!validation.ok) throw new Error(`peruncs/release.json is invalid:\n${validation.errors.join('\n')}`);
    build({ root, version: validation.version });
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
