// Publishes a release where jsDelivr serves it from GitHub: a tag whose commit holds only the built `dist-cdn` and the
// license files of the verified package. jsDelivr serves `/gh/` refs only up to 50 MB and only committed files, while
// `main` is larger and ignores its build output, so the release commit has no parent and no sources.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { setTimeout as delay } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { runMain, writeOutputs } from './cli.mjs';
import { componentSlug, defaultRepoRoot, deriveCdnTag, GITHUB_REPO, loadReleaseConfig } from './release-config.mjs';

/** What the release commit holds, taken from the unpacked package. */
export const CDN_FILES = ['dist-cdn', 'LICENSE.md', 'LICENSE-PERUNCS.md', 'NOTICE.md', 'README.md'];

/** Files that must be listed before a release counts as served: the loader, the styles and every component. */
export function requiredCdnFiles(components) {
  return [
    'dist-cdn/webawesome.loader.js',
    'dist-cdn/styles/webawesome.css',
    'dist-cdn/styles/themes/default.css',
    ...components.map(componentSlug).map(slug => `dist-cdn/components/${slug}/${slug}.js`),
  ];
}

/** The required files that a jsDelivr `structure=tree` listing lacks. */
export function missingCdnFiles(tree, components) {
  const present = new Set();
  const walk = (node, dir) => {
    for (const entry of node.files ?? []) {
      const file = `${dir}${entry.name}`;

      if (entry.type === 'directory') {
        walk(entry, `${file}/`);
      } else {
        present.add(file);
      }
    }
  };
  walk(tree, '');

  return requiredCdnFiles(components).filter(file => !present.has(file));
}

function gitIn(repoRoot, env = {}) {
  return (...args) =>
    execFileSync('git', args, {
      cwd: repoRoot,
      encoding: 'utf8',
      env: { ...process.env, ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
}

/**
 * Commits the CDN files of `packageDir` without a parent and tags the commit as `tag`. The tree hash depends only on
 * the files, so a repeated run finds the same tree: an existing tag with that tree is kept, and one with another tree
 * is an error, because a published tag must never change.
 */
export function commitCdnTree({ packageDir, tag, source, repoRoot = defaultRepoRoot() }) {
  const missing = CDN_FILES.filter(file => !existsSync(path.join(packageDir, file)));

  if (missing.length > 0) {
    throw new Error(`${packageDir} lacks ${missing.join(', ')}`);
  }

  const scratch = mkdtempSync(path.join(os.tmpdir(), 'pcs-cdn-'));

  try {
    const tree = path.join(scratch, 'tree');

    for (const file of CDN_FILES) {
      cpSync(path.join(packageDir, file), path.join(tree, file), { recursive: true });
    }

    const git = gitIn(repoRoot, { GIT_INDEX_FILE: path.join(scratch, 'index') });
    git('--work-tree', tree, 'add', '--all', '--force', '.');
    const treeHash = git('write-tree');
    let existing = null;

    try {
      existing = git('rev-parse', '--verify', '--quiet', `refs/tags/${tag}^{tree}`);
    } catch {
      existing = null;
    }

    if (existing) {
      if (existing !== treeHash) {
        throw new Error(`Tag ${tag} already holds other files; a published tag never changes`);
      }

      return { tag, commit: git('rev-parse', `refs/tags/${tag}^{commit}`), created: false };
    }

    const commit = git('commit-tree', treeHash, '-m', `CDN files of ${tag}\n\nBuilt from ${source}.`);
    git('tag', tag, commit);

    return { tag, commit, created: true };
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

/** Waits until jsDelivr lists every required file of the tag, so no early 404 is cached for a release URL. */
export async function waitForCdn({ tag, components, attempts = 30, pause = 10_000, fetchJson = defaultFetchJson }) {
  const url = `https://data.jsdelivr.com/v1/packages/gh/${GITHUB_REPO}@${tag}?structure=tree`;
  let problem = '';

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const missing = missingCdnFiles(await fetchJson(url), components);

      if (missing.length === 0) {
        return;
      }

      problem = `jsDelivr does not list ${missing.join(', ')}`;
    } catch (error) {
      problem = error.message;
    }

    if (attempt < attempts) {
      await delay(pause);
    }
  }

  throw new Error(`${tag} is not on jsDelivr: ${problem}`);
}

async function defaultFetchJson(url) {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`jsDelivr answered ${response.status} for ${url}`);
  }

  return response.json();
}

await runMain(import.meta.url, async argv => {
  const { positionals, values } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: { package: { type: 'string' }, source: { type: 'string' } },
  });
  const { config } = loadReleaseConfig(defaultRepoRoot());
  const tag = deriveCdnTag(config);

  if (positionals[0] === 'commit' && values.package && values.source) {
    writeOutputs(commitCdnTree({ packageDir: values.package, tag, source: values.source }));
  } else if (positionals[0] === 'wait') {
    await waitForCdn({ tag, components: config.components });
  } else {
    console.error('Usage: cdn-release.mjs commit --package DIR --source COMMIT | wait');
    process.exitCode = 1;
  }
});
