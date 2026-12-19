// Single source of truth for PerunCS release derivation, diff allowlists and Pages routes.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

export const CONFIG_KEYS = ['upstreamTag', 'upstreamSha', 'revision', 'components', 'allowedUpstreamChanges'];
export const CONFIG_RELATIVE_PATH = 'peruncs/release.json';
export const ALLOWED_UPSTREAM_PATH = 'packages/webawesome/src/events/events.ts';
export const BRIDGE_LINE = "export type * from './pcs-events.js';";
export const PAGES_BASE_URL = 'https://peruncs.github.io/webawesome';
export const PACKAGE_NAME = '@peruncs/webawesome';
export const REPO_URL = 'https://github.com/peruncs/webawesome';
export const FORK_WORKFLOWS = [
  '.github/workflows/peruncs-verify.yml',
  '.github/workflows/peruncs-release.yml',
  '.github/workflows/peruncs-pages.yml',
];
export const COMPONENT_TAG_RE = /^wa-pcs-[a-z0-9]+(-[a-z0-9]+)*$/;
export const UPSTREAM_TAG_RE = /^v\d+\.\d+\.\d+$/;
export const VERSION_RE = /^(\d+)\.(\d+)\.(\d+)-pcs\.(\d+)$/;

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));

export function defaultRepoRoot() {
  return path.resolve(SCRIPT_DIR, '..', '..');
}

export function loadReleaseConfig(repoRoot = defaultRepoRoot(), configPath = null) {
  const file = configPath ? path.resolve(repoRoot, configPath) : path.join(repoRoot, CONFIG_RELATIVE_PATH);

  if (!existsSync(file)) {
    throw new Error(`Release config not found: ${file}`);
  }

  let text;

  try {
    text = readFileSync(file, 'utf8');
  } catch (error) {
    throw new Error(`Cannot read release config ${file}: ${error.message}`);
  }

  let config;

  try {
    config = JSON.parse(text);
  } catch (error) {
    throw new Error(`Release config is not valid JSON (${file}): ${error.message}`);
  }

  return { config, file };
}

export function compareStrings(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function deriveVersion(config) {
  const match = /^v(\d+\.\d+\.\d+)$/.exec(String(config?.upstreamTag ?? ''));

  if (!match || !Number.isInteger(config?.revision) || config.revision < 1) {
    throw new Error('Cannot derive a version from an invalid release config');
  }

  return `${match[1]}-pcs.${config.revision}`;
}

export function deriveTag(config) {
  return `pcs-v${deriveVersion(config)}`;
}

export function upstreamVersion(config) {
  return String(config.upstreamTag).replace(/^v/, '');
}

export function parseVersion(version) {
  const match = VERSION_RE.exec(String(version ?? '').trim());

  if (!match) {
    return null;
  }

  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    revision: Number(match[4]),
    raw: String(version).trim(),
  };
}

/** Compares two release versions; returns negative, zero or positive, or null when either is invalid. */
export function compareReleaseVersions(a, b) {
  const left = parseVersion(a);
  const right = parseVersion(b);

  if (!left || !right) {
    return null;
  }

  for (const key of ['major', 'minor', 'patch', 'revision']) {
    if (left[key] !== right[key]) {
      return left[key] - right[key];
    }
  }

  return 0;
}

/** True when the candidate is a forward release relative to the current npm latest. */
export function isForwardRelease(candidate, currentLatest) {
  if (!currentLatest) {
    return true;
  }

  const order = compareReleaseVersions(candidate, currentLatest);

  if (order === null) {
    return true;
  }

  return order > 0;
}

export function componentSlug(tagOrSlug) {
  const raw = String(tagOrSlug ?? '');
  const slug = raw.startsWith('wa-') ? raw.slice(3) : raw;

  if (!/^pcs-[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
    throw new Error(`Invalid PerunCS component name: ${raw}`);
  }

  return slug;
}

export function canonicalComponentUrl(tagOrSlug) {
  return `${PAGES_BASE_URL}/components/${componentSlug(tagOrSlug)}/`;
}

/** Route map for the additions-only Pages site, rooted at https://peruncs.github.io/webawesome/. */
export function pagesRoutes(config) {
  const routes = [
    {
      kind: 'root',
      slug: '',
      route: '/',
      file: 'index.html',
      url: `${PAGES_BASE_URL}/`,
      docFile: 'index.md',
    },
  ];

  for (const tag of config.components ?? []) {
    const slug = componentSlug(tag);
    routes.push({
      kind: 'component',
      slug,
      tag,
      route: `/components/${slug}/`,
      file: `components/${slug}/index.html`,
      url: `${PAGES_BASE_URL}/components/${slug}/`,
      docFile: `components/${slug}.md`,
    });
  }

  return routes;
}

function listPcsComponentDirs(repoRoot) {
  const dir = path.join(repoRoot, 'packages/webawesome/src/components');

  if (!existsSync(dir)) {
    return [];
  }

  return readdirSync(dir, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && entry.name.startsWith('pcs-'))
    .map(entry => entry.name)
    .sort(compareStrings);
}

function git(repoRoot, args) {
  return execFileSync('git', args, { cwd: repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function gitAllowed(repoRoot) {
  try {
    return git(repoRoot, ['rev-parse', '--is-inside-work-tree']) === 'true';
  } catch {
    return false;
  }
}

/**
 * Validates peruncs/release.json. Returns `{ ok, errors, warnings, config, version, tag }`; never throws
 * for config problems, so callers can print every error at once.
 */
export function validateReleaseConfig(config, options = {}) {
  const {
    repoRoot = defaultRepoRoot(),
    allowEmptyComponents = false,
    checkGit = true,
    checkComponentsDirs = true,
    checkAllowedUpstream = true,
  } = options;
  const errors = [];
  const warnings = [];

  if (!isPlainObject(config)) {
    return { ok: false, errors: ['release.json must be a JSON object'], warnings, config, version: null, tag: null };
  }

  const keys = Object.keys(config);
  const missing = CONFIG_KEYS.filter(key => !Object.prototype.hasOwnProperty.call(config, key));
  const extra = keys.filter(key => !CONFIG_KEYS.includes(key));

  if (missing.length) {
    errors.push(`release.json is missing key(s): ${missing.join(', ')}`);
  }

  if (extra.length) {
    errors.push(`release.json has unknown key(s): ${extra.join(', ')}`);
  }

  if (typeof config.upstreamTag !== 'string' || !UPSTREAM_TAG_RE.test(config.upstreamTag)) {
    errors.push(`upstreamTag must match vX.Y.Z (got ${JSON.stringify(config.upstreamTag)})`);
  }

  if (typeof config.upstreamSha !== 'string' || !/^[0-9a-f]{40}$/.test(config.upstreamSha)) {
    errors.push('upstreamSha must be a 40-character lowercase hex commit SHA');
  }

  if (!Number.isInteger(config.revision) || config.revision < 1) {
    errors.push('revision must be a positive integer');
  }

  if (!Array.isArray(config.components)) {
    errors.push('components must be an array');
  } else {
    const components = config.components;

    for (const tag of components) {
      if (typeof tag !== 'string' || !COMPONENT_TAG_RE.test(tag)) {
        errors.push(`components entry ${JSON.stringify(tag)} must match wa-pcs-<name>`);
      }
    }

    const sortedUnique = [...new Set(components)].sort(compareStrings);

    if (components.some((tag, index) => index > 0 && compareStrings(components[index - 1], tag) >= 0)) {
      errors.push('components must be sorted alphabetically and unique');
    }

    if (sortedUnique.length !== components.length) {
      errors.push('components contains duplicate entries');
    }

    if (components.length === 0 && !allowEmptyComponents) {
      errors.push('components must not be empty for a release (only PR/Phase 1 rehearsals may use [])');
    }
  }

  if (!Array.isArray(config.allowedUpstreamChanges)) {
    errors.push('allowedUpstreamChanges must be an array');
  } else {
    const entries = config.allowedUpstreamChanges;
    const seen = new Set();

    for (const entry of entries) {
      if (typeof entry !== 'string' || !entry) {
        errors.push('allowedUpstreamChanges entries must be non-empty repo-relative paths');
        continue;
      }

      if (seen.has(entry)) {
        errors.push(`allowedUpstreamChanges has duplicate entry: ${entry}`);
      }

      seen.add(entry);

      if (/[*?[\]{}]/.test(entry)) {
        errors.push(`allowedUpstreamChanges entry must be an exact path, not a glob: ${entry}`);
      }

      if (entry.startsWith('/') || entry.includes('\\') || entry.split('/').includes('..')) {
        errors.push(`allowedUpstreamChanges entry must be a clean repo-relative path: ${entry}`);
      }

      if (entry !== ALLOWED_UPSTREAM_PATH) {
        errors.push(`allowedUpstreamChanges only permits ${ALLOWED_UPSTREAM_PATH} (got ${entry})`);
      }
    }

    if (checkAllowedUpstream && repoRoot) {
      const bridgeFile = path.join(repoRoot, ALLOWED_UPSTREAM_PATH);

      if (existsSync(bridgeFile)) {
        const bridgeText = readFileSync(bridgeFile, 'utf8');
        const bridgeCount = bridgeText.split('\n').filter(line => line.trim() === BRIDGE_LINE).length;
        const registered = entries.includes(ALLOWED_UPSTREAM_PATH);

        if (bridgeCount > 1) {
          errors.push(`${ALLOWED_UPSTREAM_PATH} must contain the type-only bridge exactly once (found ${bridgeCount})`);
        }

        if (bridgeCount === 1 && !registered) {
          errors.push(`${ALLOWED_UPSTREAM_PATH} has the type-only bridge but is not listed in allowedUpstreamChanges`);
        }

        if (registered && bridgeCount !== 1) {
          errors.push(`allowedUpstreamChanges lists ${ALLOWED_UPSTREAM_PATH} but the exact bridge line is missing (stale entry)`);
        }
      } else if (entries.includes(ALLOWED_UPSTREAM_PATH)) {
        errors.push(`allowedUpstreamChanges lists ${ALLOWED_UPSTREAM_PATH} but the file does not exist`);
      }
    }
  }

  if (checkComponentsDirs && repoRoot && Array.isArray(config.components)) {
    const dirs = listPcsComponentDirs(repoRoot);
    const expected = dirs.map(dir => `wa-${dir}`);
    const configured = [...config.components].sort(compareStrings);
    const missingDirs = configured.filter(tag => !expected.includes(tag));
    const unlisted = expected.filter(tag => !configured.includes(tag));

    if (missingDirs.length) {
      errors.push(`components listed without a matching src/components directory: ${missingDirs.join(', ')}`);
    }

    if (unlisted.length) {
      errors.push(`src/components directories missing from components: ${unlisted.join(', ')}`);
    }
  }

  if (checkGit && repoRoot && gitAllowed(repoRoot)) {
    if (typeof config.upstreamTag === 'string' && UPSTREAM_TAG_RE.test(config.upstreamTag)) {
      try {
        const resolved = git(repoRoot, ['rev-parse', `${config.upstreamTag}^{commit}`]);

        if (resolved !== config.upstreamSha) {
          errors.push(`upstreamTag ${config.upstreamTag} resolves to ${resolved}, not upstreamSha ${config.upstreamSha}`);
        }
      } catch {
        errors.push(`upstreamTag ${config.upstreamTag} does not resolve in this repository`);
      }
    }

    if (typeof config.upstreamSha === 'string' && /^[0-9a-f]{40}$/.test(config.upstreamSha)) {
      try {
        git(repoRoot, ['cat-file', '-e', `${config.upstreamSha}^{commit}`]);
        git(repoRoot, ['merge-base', '--is-ancestor', config.upstreamSha, 'HEAD']);
      } catch {
        errors.push(`upstreamSha ${config.upstreamSha} is not an ancestor of HEAD`);
      }
    }
  }

  let version = null;
  let tag = null;

  try {
    version = deriveVersion(config);
    tag = deriveTag(config);
  } catch {
    // Described by the errors above.
  }

  return { ok: errors.length === 0, errors, warnings, config, version, tag };
}

function parseArgs(argv) {
  const args = { allowEmptyComponents: false, checkGit: true, repoRoot: defaultRepoRoot(), json: false };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];

    if (arg === '--allow-empty-components') args.allowEmptyComponents = true;
    else if (arg === '--skip-git') args.checkGit = false;
    else if (arg === '--json') args.json = true;
    else if (arg === '--repo-root') args.repoRoot = path.resolve(argv[++i] ?? '');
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
        'Usage: node peruncs/scripts/release-config.mjs [--repo-root DIR] [--allow-empty-components] [--skip-git] [--json]',
      );
      process.exit(0);
    }

    const { config } = loadReleaseConfig(args.repoRoot);
    const result = validateReleaseConfig(config, {
      repoRoot: args.repoRoot,
      allowEmptyComponents: args.allowEmptyComponents,
      checkGit: args.checkGit,
    });

    if (args.json) {
      console.log(
        JSON.stringify(
          {
            ok: result.ok,
            errors: result.errors,
            version: result.version,
            tag: result.tag,
            routes: result.config && Array.isArray(result.config.components) ? pagesRoutes(result.config) : [],
          },
          null,
          2,
        ),
      );
    } else if (result.ok) {
      console.log(`Release config OK: ${PACKAGE_NAME}@${result.version} (${result.tag})`);
      for (const route of pagesRoutes(result.config)) {
        console.log(`  ${route.url} -> ${route.file}`);
      }
    } else {
      console.error('Release config errors:');
      for (const error of result.errors) console.error(`  - ${error}`);
    }

    process.exit(result.ok ? 0 : 1);
  } catch (error) {
    console.error(String(error?.message ?? error));
    process.exit(1);
  }
}
