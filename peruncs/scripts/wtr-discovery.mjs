// Discovers singleton WTR group names for fork tests across Core and PerunCS test files.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { compareStrings, defaultRepoRoot, loadReleaseConfig } from './release-config.mjs';

export const FORK_TEST_PATTERNS = [
  /^src\/components\/pcs-[^/]+\/.*\.test\.ts$/,
  /^src\/internal\/pcs\/.*\.test\.ts$/,
  /^src\/utilities\/pcs-[^/]+\.test\.ts$/,
  /^src\/events\/pcs-[^/]+\.test\.ts$/,
];

export function groupNameForTestFile(file) {
  return path.posix.basename(file).replace(/\.test\.ts$/, '');
}

/**
 * @param {string[]} files paths relative to packages/webawesome using `/`
 * @param {{ components: string[] }} options
 * @returns {{ groups: string[], selected: { group: string, file: string }[], errors: string[] }}
 */
export function discoverWtrGroups(files, { components = [] } = {}) {
  const normalized = files.map(file => file.split(path.sep).join('/')).sort(compareStrings);
  const errors = [];
  const allTestFiles = normalized.filter(file => /^src\/.*\.test\.ts$/.test(file));
  if (allTestFiles.length === 0) errors.push('No src/**/*.test.ts files found');

  const basenameCounts = new Map();
  for (const file of allTestFiles) {
    const name = path.posix.basename(file);
    basenameCounts.set(name, (basenameCounts.get(name) ?? 0) + 1);
  }

  const selected = [];
  for (const file of normalized) {
    if (!FORK_TEST_PATTERNS.some(pattern => pattern.test(file))) continue;
    const group = groupNameForTestFile(file);
    const count = basenameCounts.get(path.posix.basename(file)) ?? 0;
    if (count !== 1) {
      errors.push(`${file}: test filename ${path.posix.basename(file)} appears ${count} times in src/**/*.test.ts`);
      continue;
    }
    selected.push({ group, file });
  }

  const byGroup = new Map();
  for (const entry of selected) {
    const list = byGroup.get(entry.group) ?? [];
    list.push(entry.file);
    byGroup.set(entry.group, list);
  }
  for (const [group, list] of byGroup) {
    if (list.length > 1) errors.push(`Duplicate WTR group name ${group}: ${list.join(', ')}`);
  }

  const groups = [...byGroup.keys()].sort(compareStrings);
  if (groups.length === 0 && errors.length === 0) errors.push('No fork test groups found');

  for (const component of [...components].sort(compareStrings)) {
    const dir = component.replace(/^wa-/, '');
    const expected = `src/components/${dir}/${dir}.test.ts`;
    if (!normalized.includes(expected)) {
      errors.push(`Configured component ${component} has no test file ${expected}`);
    } else if (!groups.includes(dir)) {
      errors.push(`Configured component ${component} has no WTR group ${dir}`);
    }
  }

  return { groups, selected, errors };
}

export function walkTestFiles(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  function walk(current) {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && entry.name.endsWith('.test.ts')) {
        out.push(path.relative(dir, full).split(path.sep).join('/'));
      }
    }
  }
  walk(dir);
  return out.sort(compareStrings);
}

export function discoverRepoGroups({ repoRoot = defaultRepoRoot(), packageDir = null } = {}) {
  const pkgDir = packageDir ?? path.join(repoRoot, 'packages/webawesome');
  const config = loadReleaseConfig(repoRoot).config;
  const files = walkTestFiles(pkgDir).filter(file => file.startsWith('src/'));
  return discoverWtrGroups(files, { components: config.components ?? [] });
}

function parseArgs(argv) {
  const args = { repoRoot: defaultRepoRoot(), packageDir: null, config: null, json: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--repo-root') args.repoRoot = path.resolve(argv[++i] ?? '');
    else if (arg === '--package-dir') args.packageDir = path.resolve(argv[++i] ?? '');
    else if (arg === '--config') args.config = path.resolve(argv[++i] ?? '');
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
      console.log('Usage: node peruncs/scripts/wtr-discovery.mjs [--repo-root DIR] [--package-dir DIR] [--json]');
      process.exit(0);
    }
    const pkgDir = args.packageDir ?? path.join(args.repoRoot, 'packages/webawesome');
    const config = args.config ? JSON.parse(readFileSync(args.config, 'utf8')) : loadReleaseConfig(args.repoRoot).config;
    const files = walkTestFiles(pkgDir).filter(file => file.startsWith('src/'));
    const result = discoverWtrGroups(files, { components: config.components ?? [] });
    if (args.json) {
      console.log(JSON.stringify(result, null, 2));
    } else if (result.errors.length > 0) {
      for (const error of result.errors) console.error(`error: ${error}`);
    } else {
      for (const group of result.groups) console.log(group);
    }
    process.exit(result.errors.length === 0 ? 0 : 1);
  } catch (error) {
    console.error(String(error?.stack ?? error));
    process.exit(1);
  }
}
