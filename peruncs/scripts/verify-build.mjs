// Verifies both built dist trees: files, metadata, React/SSR wrappers, CEM entries and an SSR render probe.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  canonicalComponentUrl,
  compareStrings,
  defaultRepoRoot,
  loadReleaseConfig,
  PACKAGE_NAME,
  validateReleaseConfig,
} from './release-config.mjs';

function readJson(file, errors) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    errors.push(`Invalid JSON in ${file}: ${error.message}`);
    return null;
  }
}

function isEmptyFile(file) {
  try {
    return statSync(file).size === 0;
  } catch {
    return true;
  }
}

function walkFiles(dir, base = dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, base));
    else if (entry.isFile()) out.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return out.sort(compareStrings);
}

function sha256(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

// dist is the unbundled ESM build and dist-cdn is the bundled CDN build, so metadata, styles,
// assets and declaration files must match byte-for-byte. Generated llms/skills docs differ between the
// trees when the fork identity is applied before generation (dist keeps fork docs, dist-cdn keeps Core
// docs); both trees are checked separately below and stage-release regenerates and rewrites them.
const SHARED_TREES = ['styles', 'assets'];
const SHARED_FILES = [
  'custom-elements.json',
  'web-types.json',
  'vscode.html-custom-data.json',
  'custom-elements-jsx.d.ts',
  'webawesome.d.ts',
  'ssr/all.d.ts',
];

function sharedFilesIn(dir) {
  const files = [];
  for (const sub of SHARED_TREES) {
    for (const rel of walkFiles(path.join(dir, sub))) files.push(`${sub}/${rel}`);
  }
  for (const rel of SHARED_FILES) {
    if (existsSync(path.join(dir, rel))) files.push(rel);
  }
  // Component declaration files are shared; component JS is bundled differently per tree.
  for (const rel of walkFiles(path.join(dir, 'components'))) {
    if (rel.endsWith('.d.ts')) files.push(`components/${rel}`);
  }
  return files.sort(compareStrings);
}

function compareTrees(dirA, dirB, label, errors) {
  const aFiles = sharedFilesIn(dirA);
  const bSet = new Set(sharedFilesIn(dirB));
  const aSet = new Set(aFiles);

  for (const file of aFiles) {
    if (!bSet.has(file)) {
      errors.push(`${label}: ${file} exists in dist but not in dist-cdn`);
      continue;
    }
    const left = path.join(dirA, file);
    const right = path.join(dirB, file);
    if (sha256(left) !== sha256(right)) errors.push(`${label}: dist/${file} and dist-cdn/${file} differ`);
  }
  for (const file of bSet) {
    if (!aSet.has(file)) errors.push(`${label}: ${file} exists in dist-cdn but not in dist`);
  }
}

function findPcsSrcDirs(packageDir) {
  const dir = path.join(packageDir, 'src/components');
  if (!existsSync(dir)) return null;
  return readdirSync(dir, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && entry.name.startsWith('pcs-'))
    .map(entry => entry.name)
    .sort(compareStrings);
}

const REQUIRED_FILES = [
  'webawesome.js',
  'webawesome.loader.js',
  'webawesome.ssr-loader.js',
  'webawesome.d.ts',
  'styles/webawesome.css',
  'styles/themes/default.css',
  'custom-elements.json',
  'custom-elements-jsx.d.ts',
  'web-types.json',
  'vscode.html-custom-data.json',
  'llms.txt',
  'ssr/all.js',
  'ssr/all.d.ts',
  'ssr/render-string.js',
  'assets/grammars/LICENSE',
  'skills/webawesome/SKILL.md',
  'skills/webawesome-design/SKILL.md',
  'skills/webawesome/references/choosing-components.md',
];

/**
 * Verifies a built package directory (repo package dir or an extracted staged package).
 * Returns `{ ok, errors, warnings, tags, version }`.
 */
export async function verifyBuild(options = {}) {
  const {
    repoRoot = defaultRepoRoot(),
    packageDir = path.join(repoRoot, 'packages/webawesome'),
    config: providedConfig = null,
    allowEmptyComponents = false,
    skipImport = false,
    skipTreeCompare = false,
  } = options;
  const errors = [];
  const warnings = [];
  let config = providedConfig;
  let version = null;

  if (!config) {
    try {
      config = loadReleaseConfig(repoRoot).config;
    } catch (error) {
      return { ok: false, errors: [error.message], warnings, tags: [], version: null };
    }
  }

  const validation = validateReleaseConfig(config, {
    repoRoot,
    allowEmptyComponents,
    checkGit: false,
    // A staged package or another tree may not contain the repo's src/components directory.
    checkComponentsDirs: existsSync(path.join(repoRoot, 'packages/webawesome/src/components')),
  });
  errors.push(...validation.errors);
  version = validation.version;

  const tags = [...(config.components ?? [])];
  const srcDirs = findPcsSrcDirs(packageDir);

  if (srcDirs) {
    const srcTags = srcDirs.map(dir => `wa-${dir}`).sort(compareStrings);
    const configured = [...tags].sort(compareStrings);
    for (const tag of configured)
      if (!srcTags.includes(tag)) errors.push(`${tag}: no source directory in ${packageDir}`);
    for (const tag of srcTags)
      if (!configured.includes(tag)) errors.push(`${tag}: source directory is not listed in release.json`);
  } else if (!existsSync(path.join(packageDir, 'src'))) {
    warnings.push(`No source tree in ${packageDir}; checking built outputs only.`);
  }

  const dist = path.join(packageDir, 'dist');
  const cdn = path.join(packageDir, 'dist-cdn');

  for (const [label, dir] of [
    ['dist', dist],
    ['dist-cdn', cdn],
  ]) {
    if (!existsSync(dir)) {
      errors.push(`${label} directory is missing: ${dir}`);
      continue;
    }

    for (const rel of REQUIRED_FILES) {
      const file = path.join(dir, rel);
      if (!existsSync(file)) errors.push(`${label}/${rel} is missing`);
      else if (isEmptyFile(file)) errors.push(`${label}/${rel} is empty`);
    }

    // Every JSON file in the tree must parse.
    for (const rel of walkFiles(dir)) {
      if (!rel.endsWith('.json')) continue;
      readJson(path.join(dir, rel), errors);
    }

    // Styles must exist and match src/styles when the source tree is present (build output copies the directory).
    if (existsSync(path.join(packageDir, 'src/styles'))) {
      const srcFiles = walkFiles(path.join(packageDir, 'src/styles')).filter(f => f.endsWith('.css'));
      for (const rel of srcFiles) {
        const target = path.join(dir, 'styles', rel);
        const source = path.join(packageDir, 'src/styles', rel);
        if (!existsSync(target)) errors.push(`${label}/styles/${rel} is missing`);
        else if (statSync(target).size === 0) errors.push(`${label}/styles/${rel} is empty`);
        else if (sha256(target) !== sha256(source))
          errors.push(`${label}/styles/${rel} does not match src/styles/${rel}`);
      }
    }

    // Grammars: license plus at least one grammar module.
    const grammarDir = path.join(dir, 'assets/grammars');
    if (existsSync(grammarDir)) {
      const grammarFiles = walkFiles(grammarDir);
      if (!grammarFiles.some(file => file.endsWith('.js')))
        errors.push(`${label}/assets/grammars has no grammar modules`);
      for (const file of grammarFiles) {
        if (statSync(path.join(grammarDir, file)).size === 0) errors.push(`${label}/assets/grammars/${file} is empty`);
      }
    }

    for (const tag of tags) {
      const slug = tag.replace(/^wa-/, '');
      const componentFile = path.join(dir, 'components', slug, `${slug}.js`);
      if (!existsSync(componentFile) || isEmptyFile(componentFile))
        errors.push(`${label}/components/${slug}/${slug}.js is missing or empty`);
      for (const rel of [`components/${slug}/${slug}.d.ts`, `react/${slug}/index.js`, `react/${slug}/index.d.ts`]) {
        const file = path.join(dir, rel);
        if (!existsSync(file) || isEmptyFile(file)) errors.push(`${label}/${rel} is missing or empty`);
      }
      const reactFile = path.join(dir, 'react', slug, 'index.js');
      if (existsSync(reactFile)) {
        const text = readFileSync(reactFile, 'utf8');
        if (!/export/.test(text) || text.length < 40)
          errors.push(`${label}/react/${slug}/index.js does not look like a generated wrapper`);
      }
      const ssrTypes = path.join(dir, 'ssr/all.d.ts');
      if (existsSync(ssrTypes) && !readFileSync(ssrTypes, 'utf8').includes(`components/${slug}/${slug}.js`)) {
        errors.push(`${label}/ssr/all.d.ts does not export components/${slug}/${slug}.js`);
      }
    }

    // CEM tags, documentation links and event hygiene.
    const cem = readJson(path.join(dir, 'custom-elements.json'), errors);
    if (cem) {
      const declarations = [];
      for (const mod of cem.modules ?? []) {
        for (const decl of mod.declarations ?? []) {
          if (decl.customElement) declarations.push(decl);
          for (const event of decl.events ?? []) {
            if (
              !event.name ||
              event.name === 'undefined' ||
              event.reactName === 'onUndefined' ||
              event.eventName === 'UndefinedEvent'
            ) {
              errors.push(
                `${label}/custom-elements.json: ${decl.tagName ?? decl.name} has an invalid event entry: ${JSON.stringify(event)}`,
              );
            }
          }
        }
      }
      const byTag = new Map(declarations.map(decl => [decl.tagName, decl]));
      for (const tag of tags) {
        const decl = byTag.get(tag);
        if (!decl) {
          errors.push(`${label}/custom-elements.json: missing declaration for <${tag}>`);
          continue;
        }
        const expectedDoc = canonicalComponentUrl(tag);
        if (decl.documentation !== expectedDoc) {
          errors.push(
            `${label}/custom-elements.json: <${tag}> documentation is ${JSON.stringify(decl.documentation)}, expected ${expectedDoc}`,
          );
        }
        const description = decl.description || decl.summary || '';
        if (description.length < 20) errors.push(`${label}/custom-elements.json: <${tag}> has no description`);
      }
      if (config.components.length === 0 && !allowEmptyComponents) errors.push('No components configured');
    }

    // The React wrappers import every `wa-*` event type from the event barrel, so it exports the fork's `wa-pcs-*` events
    // too, each declared in an `events/pcs-*` module.
    const eventsDir = path.join(dir, 'events');
    if (cem && existsSync(path.join(eventsDir, 'events.d.ts'))) {
      if (!readFileSync(path.join(eventsDir, 'events.d.ts'), 'utf8').includes("from './pcs-events.js'")) {
        errors.push(
          `${label}/events/events.d.ts does not export the fork's events; build with peruncs/scripts/build.mjs`,
        );
      }
      const forkEventTypes = readdirSync(eventsDir)
        .filter(file => /^pcs-.+\.d\.ts$/.test(file))
        .map(file => readFileSync(path.join(eventsDir, file), 'utf8'))
        .join('\n');
      for (const mod of cem.modules ?? []) {
        for (const decl of mod.declarations ?? []) {
          if (!decl.tagName?.startsWith('wa-pcs-')) continue;
          for (const event of decl.events ?? []) {
            if (event.name?.startsWith('wa-pcs-') && !new RegExp(`\\b${event.eventName}\\b`).test(forkEventTypes)) {
              errors.push(
                `${label}/events declares no ${event.eventName}, which <${decl.tagName}> fires as ${event.name}`,
              );
            }
          }
        }
      }
    }

    // Editor metadata must list every PCS tag.
    const webTypes = readJson(path.join(dir, 'web-types.json'), errors);
    const webElements = webTypes?.contributions?.html?.elements ?? [];
    const webNames = new Set(webElements.map(el => el.name));
    for (const tag of tags) if (!webNames.has(tag)) errors.push(`${label}/web-types.json is missing ${tag}`);

    const vscode = readJson(path.join(dir, 'vscode.html-custom-data.json'), errors);
    const vscodeNames = new Set((vscode?.tags ?? []).map(tag => tag.name));
    for (const tag of tags)
      if (!vscodeNames.has(tag)) errors.push(`${label}/vscode.html-custom-data.json is missing ${tag}`);

    const llmsPath = path.join(dir, 'llms.txt');
    if (existsSync(llmsPath)) {
      const llms = readFileSync(llmsPath, 'utf8');
      for (const tag of tags) if (!llms.includes(tag)) errors.push(`${label}/llms.txt does not mention ${tag}`);
    }
    const pageHeading = path.join(dir, 'llms.txt');
    if (existsSync(pageHeading) && readFileSync(pageHeading, 'utf8').includes('{{')) {
      errors.push(`${label}/llms.txt has unresolved template placeholders`);
    }
  }

  if (!skipTreeCompare && existsSync(dist) && existsSync(cdn)) {
    compareTrees(dist, cdn, 'trees', errors);
  }

  // SSR render probe using the built dist outputs.
  if (!skipImport && existsSync(path.join(dist, 'ssr/render-string.js')) && existsSync(path.join(dist, 'ssr/all.js'))) {
    try {
      const stamp = `?probe=${Date.now()}-${Math.random()}`;
      await import(`${pathToFileURL(path.join(dist, 'ssr/all.js')).href}${stamp}`);
      const { renderString } = await import(`${pathToFileURL(path.join(dist, 'ssr/render-string.js')).href}${stamp}`);

      const coreHtml = renderString('<wa-input label="Probe"></wa-input>');
      if (typeof coreHtml !== 'string' || !coreHtml.includes('wa-input') || !coreHtml.includes('shadowrootmode')) {
        errors.push('SSR probe failed for <wa-input> (no shadowrootmode output)');
      }

      if (tags.length > 0) {
        const slug = tags[0].replace(/^wa-/, '');
        const pcsHtml = renderString(`<${tags[0]} label="Probe"></${tags[0]}>`);
        if (typeof pcsHtml !== 'string' || !pcsHtml.includes(tags[0]) || !pcsHtml.includes('shadowrootmode')) {
          errors.push(`SSR probe failed for <${tags[0]}> (no shadowrootmode output)`);
        }
        if (!pcsHtml.includes(`<${tags[0]}`)) errors.push(`SSR probe output for ${slug} lost the custom element tag`);
      }
    } catch (error) {
      errors.push(`SSR probe import failed: ${error.stack || error.message}`);
    }
  }

  if (errors.length === 0) {
    const suffix = tags.length ? ` (${tags.length} PCS component(s))` : '';
    console.log(`Build verification OK: ${packageDir}${suffix}`);
  }

  return { ok: errors.length === 0, errors, warnings, tags, version };
}

function parseArgs(argv) {
  const args = {
    repoRoot: defaultRepoRoot(),
    packageDir: null,
    allowEmptyComponents: false,
    skipImport: false,
    json: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--repo-root') args.repoRoot = path.resolve(argv[++i] ?? '');
    else if (arg === '--package-dir') args.packageDir = path.resolve(argv[++i] ?? '');
    else if (arg === '--allow-empty-components') args.allowEmptyComponents = true;
    else if (arg === '--skip-import') args.skipImport = true;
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
        'Usage: node peruncs/scripts/verify-build.mjs [--repo-root DIR] [--package-dir DIR] [--allow-empty-components] [--skip-import] [--json]',
      );
      process.exit(0);
    }
    const result = await verifyBuild({
      repoRoot: args.repoRoot,
      packageDir: args.packageDir ?? path.join(args.repoRoot, 'packages/webawesome'),
      allowEmptyComponents: args.allowEmptyComponents,
      skipImport: args.skipImport,
    });
    if (args.json) {
      console.log(JSON.stringify({ ok: result.ok, errors: result.errors, warnings: result.warnings }, null, 2));
    } else if (!result.ok) {
      console.error(`Build verification failed with ${result.errors.length} error(s):`);
      for (const error of result.errors) console.error(`  - ${error}`);
      for (const warning of result.warnings) console.error(`  warning: ${warning}`);
    }
    process.exit(result.ok ? 0 : 1);
  } catch (error) {
    console.error(String(error?.stack ?? error));
    process.exit(1);
  }
}
