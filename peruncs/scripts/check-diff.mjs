// Enforces the committed fork diff: only PCS-owned paths, fork workflows and the fork's root README. Any Core file that the
// fork adds to, changes, renames or deletes fails the check.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { CHANGELOG, changelogErrors } from './changelog.mjs';
import {
  compareStrings,
  defaultRepoRoot,
  FORK_WORKFLOWS,
  loadReleaseConfig,
  validateReleaseConfig,
} from './release-config.mjs';

const COMPONENT_PATH_RE = /^packages\/webawesome\/src\/components\/pcs-[a-z0-9]+(-[a-z0-9]+)*\/.+/;
const INTERNAL_PATH_RE = /^packages\/webawesome\/src\/internal\/pcs\/.+/;
const EVENT_PATH_RE = /^packages\/webawesome\/src\/events\/pcs-[a-z0-9-]+(?:\.test)?\.ts$/;
const UTILITY_PATH_RE = /^packages\/webawesome\/src\/utilities\/pcs-[a-z0-9-]+(?:\.test)?\.ts$/;
const PERUNCS_PATH_RE = /^peruncs\/.+/;
/** The fork's own files at the repository root, where GitHub shows them next to Core's. */
const FORK_ROOT_FILES = ['CHANGELOG-PERUNCS.md', 'README-PERUNCS.md'];

/** Returns `{ allowed, reason }` for one repo-relative changed path. */
export function classifyChangedPath(file, config = {}) {
  const normalized = file.replace(/^\.\//, '');

  if (normalized.startsWith('/') || normalized.split('/').includes('..')) {
    return { allowed: false, reason: 'path is not repo-relative' };
  }

  if (COMPONENT_PATH_RE.test(normalized)) {
    return { allowed: true, reason: 'pcs component tree' };
  }

  if (INTERNAL_PATH_RE.test(normalized)) {
    return { allowed: true, reason: 'shared pcs internal module' };
  }

  if (EVENT_PATH_RE.test(normalized)) {
    return { allowed: true, reason: 'pcs event module' };
  }

  if (UTILITY_PATH_RE.test(normalized)) {
    return { allowed: true, reason: 'pcs utility module' };
  }

  if (PERUNCS_PATH_RE.test(normalized)) {
    return { allowed: true, reason: 'fork-maintained peruncs tree' };
  }

  if (FORK_ROOT_FILES.includes(normalized)) {
    return { allowed: true, reason: 'fork root file' };
  }

  if (FORK_WORKFLOWS.includes(normalized)) {
    return { allowed: true, reason: 'fork workflow' };
  }

  return { allowed: false, reason: 'not an allowed fork path' };
}

function parseNameStatus(output) {
  const changes = [];

  for (const line of output.split('\n')) {
    if (!line.trim()) continue;
    const parts = line.split('\t');
    const status = parts[0];

    if (status.startsWith('R') || status.startsWith('C')) {
      changes.push({ status, path: parts[1] });
      changes.push({ status, path: parts[2] });
    } else if (parts[1]) {
      changes.push({ status, path: parts[1] });
    }
  }

  return changes;
}

/** A folder on one developer's machine: the fork works from any checkout. */
const MACHINE_PATH = /(?:\/Users|\/home)\/[\w.-]+\/|\b[A-Z]:\\Users\\/;

/** `<path>:<line>: ...` for each fork file line that names a folder on a developer's machine. */
export function machinePaths(files) {
  const found = [];
  for (const [file, text] of files) {
    text.split('\n').forEach((line, index) => {
      const match = MACHINE_PATH.exec(line);
      if (match) found.push(`${file}:${index + 1}: names a folder on a developer's machine (${match[0]})`);
    });
  }
  return found;
}

/** The fork only adds files: every change against the Core release is an addition (`A`) of a fork path. */
export function checkChangedPaths(changes, config) {
  const errors = [];

  for (const change of changes) {
    if (change.status !== 'A') {
      errors.push(`${change.status} ${change.path}: the fork only adds files, and never changes a Core file`);
      continue;
    }

    const result = classifyChangedPath(change.path, config);

    if (!result.allowed) {
      errors.push(`${change.status} ${change.path}: ${result.reason}`);
    }
  }

  return errors;
}

function listSourceFiles(dir, predicate) {
  if (!existsSync(dir)) return [];
  const out = [];

  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      out.push(...listSourceFiles(full, predicate));
    } else if (predicate(full, entry.name)) {
      out.push(full);
    }
  }

  return out;
}

function readIfExists(file) {
  return existsSync(file) ? readFileSync(file, 'utf8') : '';
}

/** Rejects tag, class, event, manifest and output-path collisions across Core and PerunCS sources. */
export function checkCollisions(repoRoot, config) {
  const errors = [];
  const packageDir = path.join(repoRoot, 'packages/webawesome');
  const componentsDir = path.join(packageDir, 'src/components');

  if (!existsSync(componentsDir)) {
    return [`components directory not found: ${componentsDir}`];
  }

  const componentDirs = readdirSync(componentsDir, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => entry.name)
    .sort(compareStrings);

  const tags = new Map();
  const classes = new Map();
  const outputs = new Map();

  for (const dirName of componentDirs) {
    const dir = path.join(componentsDir, dirName);
    const entries = readdirSync(dir, { withFileTypes: true })
      .filter(entry => entry.isFile() && entry.name.endsWith('.ts'))
      .map(entry => entry.name)
      .filter(name => !name.endsWith('.test.ts') && !name.endsWith('.styles.ts') && !name.endsWith('.style.ts'));

    for (const entryName of entries) {
      const file = path.join(dir, entryName);
      const rel = path.relative(repoRoot, file).split(path.sep).join('/');
      const source = readIfExists(file);

      for (const match of source.matchAll(/@customElement\(\s*['"]([a-z0-9-]+)['"]\s*\)/g)) {
        const tag = match[1];
        const seen = tags.get(tag);
        if (seen) errors.push(`tag collision: <${tag}> is defined in ${seen} and ${rel}`);
        else tags.set(tag, rel);
      }

      for (const match of source.matchAll(/\bexport\s+default\s+class\s+(Wa[A-Za-z0-9_]+)/g)) {
        const name = match[1];
        const seen = classes.get(name);
        if (seen) errors.push(`class collision: ${name} is exported in ${seen} and ${rel}`);
        else classes.set(name, rel);
      }
    }

    const expectedTag = `wa-${dirName}`;
    if (dirName.startsWith('pcs-')) {
      if (!tags.has(expectedTag)) {
        errors.push(`${dirName}: no @customElement('${expectedTag}') declaration found`);
      } else {
        const owner = tags.get(expectedTag);
        if (!owner.startsWith(`packages/webawesome/src/components/${dirName}/`)) {
          errors.push(`${dirName}: tag ${expectedTag} is defined outside its component directory (${owner})`);
        }
      }
    }

    const outputKey = `components/${dirName}/${dirName}.js`;
    const seenOutput = outputs.get(outputKey);
    if (seenOutput) errors.push(`output collision: ${outputKey} is produced by ${seenOutput} and ${dirName}`);
    else outputs.set(outputKey, dirName);
  }

  // Registered PCS component directories must match components in release.json (also checked by release-config).
  for (const tag of config.components ?? []) {
    const slug = tag.replace(/^wa-/, '');
    if (!existsSync(path.join(componentsDir, slug))) {
      errors.push(`component ${tag} has no directory ${slug}`);
    }
    if (tags.has(tag)) {
      const owner = tags.get(tag);
      if (!owner.includes(`/components/${slug}/`)) {
        errors.push(`component ${tag} is defined in ${owner}, not in src/components/${slug}/`);
      }
    }
  }

  // Event name collisions across all event source files. Legacy upstream duplicates that are unchanged are ignored.
  const eventsDir = path.join(packageDir, 'src/events');
  const eventNames = new Map();
  const changedSinceUpstream = new Set();
  try {
    const changed = execFileSync('git', ['diff', '--name-only', `${config.upstreamSha}..HEAD`], {
      cwd: repoRoot,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    for (const line of changed.split('\n')) if (line.trim()) changedSinceUpstream.add(line.trim());
  } catch {
    // If git history is unavailable in a fixture, treat every file as changed.
    changedSinceUpstream.add('*');
  }
  const isChanged = rel => changedSinceUpstream.has('*') || changedSinceUpstream.has(rel);
  for (const file of listSourceFiles(eventsDir, (_full, name) => name.endsWith('.ts') && name !== 'events.ts')) {
    const rel = path.relative(repoRoot, file).split(path.sep).join('/');
    const source = readIfExists(file);
    for (const match of source.matchAll(/super\(\s*['"]([a-z0-9-]+)['"]/g)) {
      const eventName = match[1];
      const seen = eventNames.get(eventName);
      if (seen && (isChanged(rel) || isChanged(seen))) {
        errors.push(`event collision: "${eventName}" is declared in ${seen} and ${rel}`);
      }
      if (!seen) eventNames.set(eventName, rel);
    }
    if (path.basename(file).startsWith('pcs-') && path.basename(file) !== 'pcs-events.ts') {
      if (!/super\(\s*['"]wa-pcs-/.test(source)) {
        errors.push(`${rel}: PerunCS event file must declare a wa-pcs-* event`);
      }
    }
  }

  // Core files must never import PCS modules.
  const srcDir = path.join(packageDir, 'src');
  const generated = new Set(['ssr/all.ts']);
  const sourceFiles = listSourceFiles(srcDir, full => full.endsWith('.ts') && !full.endsWith('.test.ts'));

  for (const file of sourceFiles) {
    const rel = path.relative(srcDir, file).split(path.sep).join('/');
    if (
      generated.has(rel) ||
      rel.startsWith('react/') ||
      rel.startsWith('components/pcs-') ||
      rel.startsWith('internal/pcs/') ||
      rel === 'events/events.ts' ||
      rel.startsWith('events/pcs-') ||
      rel === 'utilities/pcs-localize.ts' ||
      rel.startsWith('utilities/pcs-')
    ) {
      continue;
    }

    const source = readIfExists(file);
    const imports = [...source.matchAll(/(?:from\s+|import\s*\(\s*)['"]([^'"]*pcs-[^'"]*)['"]/g)].map(m => m[1]);
    for (const spec of imports) {
      if (spec.includes('/pcs-') || spec.startsWith('./pcs-') || spec.includes('pcs-')) {
        errors.push(`Core file whole name imports PCS module: ${rel} -> ${spec}`.replace('whole name ', ''));
      }
    }
  }

  return errors;
}

export function runCheckDiff(options = {}) {
  const { repoRoot = defaultRepoRoot(), configPath = null, allowEmptyComponents = false, base = null } = options;
  const errors = [];
  const warnings = [];
  let config = null;
  let version = null;
  let tag = null;

  try {
    config = loadReleaseConfig(repoRoot, configPath).config;
  } catch (error) {
    return { ok: false, errors: [error.message], warnings, changes: [], config: null, version, tag };
  }

  const validation = validateReleaseConfig(config, {
    repoRoot,
    allowEmptyComponents,
    checkGit: true,
    checkComponentsDirs: true,
  });
  errors.push(...validation.errors);
  version = validation.version;
  tag = validation.tag;

  const baseSha = base || config.upstreamSha;
  let changes = [];

  try {
    // Without rename detection a renamed Core file shows as its deletion, which fails.
    const output = execFileSync('git', ['diff', '--no-renames', '--name-status', `${baseSha}..HEAD`], {
      cwd: repoRoot,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    changes = parseNameStatus(output);
  } catch (error) {
    errors.push(`git diff failed for ${baseSha}..HEAD: ${String(error.stderr || error.message).trim()}`);
  }

  errors.push(...checkChangedPaths(changes, config));
  const forkFiles = [...new Set(changes.filter(change => !change.status.startsWith('D')).map(change => change.path))]
    .filter(file => /\.(?:[cm]?[jt]s|md|json|css|html|ya?ml|txt)$/.test(file) && existsSync(path.join(repoRoot, file)))
    .map(file => [file, readFileSync(path.join(repoRoot, file), 'utf8')]);
  errors.push(...machinePaths(forkFiles));
  errors.push(...checkCollisions(repoRoot, config));
  if (version) {
    const changelog = path.join(repoRoot, CHANGELOG);
    errors.push(
      ...(existsSync(changelog)
        ? changelogErrors(readFileSync(changelog, 'utf8'), version)
        : [`${CHANGELOG} is missing`]),
    );
  }

  if (errors.length === 0) {
    const count = changes.length;
    console.log(`Diff check OK: ${count} changed path(s) allowed against ${baseSha}.`);
  }

  return { ok: errors.length === 0, errors, warnings, changes, config, version, tag };
}

function parseArgs(argv) {
  const args = { repoRoot: defaultRepoRoot(), allowEmptyComponents: false, base: null, json: false };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--repo-root') args.repoRoot = path.resolve(argv[++i] ?? '');
    else if (arg === '--allow-empty-components') args.allowEmptyComponents = true;
    else if (arg === '--base') args.base = argv[++i];
    else if (arg === '--json') args.json = true;
    else if (arg === '--help' || arg === '-h') args.help = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }

  return args;
}

function isRunAsMain() {
  return process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
}

if (isRunAsMain()) {
  try {
    const args = parseArgs(process.argv.slice(2));
    if (args.help) {
      console.log(
        'Usage: node peruncs/scripts/check-diff.mjs [--repo-root DIR] [--base SHA] [--allow-empty-components] [--json]',
      );
      process.exit(0);
    }
    const result = runCheckDiff(args);

    if (args.json) {
      console.log(JSON.stringify({ ok: result.ok, errors: result.errors, changes: result.changes }, null, 2));
    } else if (!result.ok) {
      console.error(`Diff check failed with ${result.errors.length} error(s):`);
      for (const error of result.errors) console.error(`  - ${error}`);
    }

    process.exit(result.ok ? 0 : 1);
  } catch (error) {
    console.error(String(error?.message ?? error));
    process.exit(1);
  }
}
