// Bundles the same Core modules from pristine Core and from the fork and compares the module graphs. compare-cdn.mjs
// measures what a browser loads; this shows which module is behind a difference.
import { build } from 'esbuild';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { parseArgs } from 'node:util';
import { gzipSync } from 'node:zlib';
import { runMain } from './cli.mjs';
import { componentSlug, defaultRepoRoot, loadReleaseConfig } from './release-config.mjs';

export const CORE_MODULES = [
  'webawesome.loader.js',
  'components/input/input.js',
  'components/select/select.js',
  'components/dialog/dialog.js',
  'components/icon/icon.js',
  'components/icon/library.js',
  'translations/de.js',
];
const PCS_CODE = /(?:^|\/)pcs[-/]/;
const IMAGE_CODE = /pcs-image-(?:prepare|worker|cropper)|image-(?:geometry|processing)/;
const CHUNK = /^chunks\//;
// Shared code may land in other chunks, which adds a few bytes of import statements.
const ALLOWED_GROWTH = 64;

/** Every expected Core module that a build does not have. */
export function missingModules(dist, modules = CORE_MODULES) {
  return modules.filter(file => !existsSync(path.join(dist, file)));
}

/** Bundles `modules` of one build. Chunks are replaced by the sources in them, because their names are hashes. */
async function bundle(dist, modules, repoRoot) {
  const result = await build({
    stdin: {
      contents: modules.map(file => `import ${JSON.stringify(`./${file}`)};`).join('\n'),
      resolveDir: dist,
      sourcefile: 'entry.js',
    },
    absWorkingDir: dist,
    nodePaths: [path.join(repoRoot, 'node_modules'), path.join(repoRoot, 'packages/webawesome/node_modules')],
    bundle: true,
    write: false,
    metafile: true,
    format: 'esm',
    target: 'es2022',
    minify: true,
    logLevel: 'silent',
  });
  const sources = Object.keys(result.metafile.inputs)
    .filter(file => file !== 'entry.js')
    .flatMap(file => {
      if (!CHUNK.test(file)) {
        return [file.replace(/^.*node_modules\//, 'node_modules/')];
      }

      const text = readFileSync(path.join(dist, file), 'utf8');

      return Array.from(text.matchAll(/^\/\/ (src\/\S+\.ts)$/gm), match => match[1]);
    });
  const [{ contents }] = result.outputFiles;

  return { sources: [...new Set(sources)].sort(), bytes: contents.length, gzipBytes: gzipSync(contents).length };
}

export async function compareCore({ coreDist, forkDist, repoRoot = defaultRepoRoot() }) {
  const errors = [
    ...missingModules(coreDist).map(file => `Pristine Core has no ${file}`),
    ...missingModules(forkDist).map(file => `The fork has no ${file}`),
  ];

  if (errors.length > 0) {
    return { errors, report: {} };
  }

  const core = await bundle(coreDist, CORE_MODULES, repoRoot);
  const fork = await bundle(forkDist, CORE_MODULES, repoRoot);
  const added = fork.sources.filter(source => !core.sources.includes(source));
  const missing = core.sources.filter(source => !fork.sources.includes(source));

  if (added.length > 0) errors.push(`The fork adds to Core pages: ${added.join(', ')}`);
  if (missing.length > 0) errors.push(`The fork drops from Core pages: ${missing.join(', ')}`);

  for (const size of ['bytes', 'gzipBytes']) {
    if (fork[size] > core[size] + ALLOWED_GROWTH) errors.push(`Core ${size} grew from ${core[size]} to ${fork[size]}`);
  }

  const components = {};

  for (const tag of loadReleaseConfig(repoRoot).config.components) {
    const slug = componentSlug(tag);
    const { sources, gzipBytes } = await bundle(forkDist, [`components/${slug}/${slug}.js`], repoRoot);
    const pcs = sources.filter(source => PCS_CODE.test(source));
    // What the component adds to a page that already has Core controls says more than its size alone.
    const onCorePage = await bundle(forkDist, [...CORE_MODULES, `components/${slug}/${slug}.js`], repoRoot);
    components[slug] = { gzipBytes, addedGzipBytes: onCorePage.gzipBytes - fork.gzipBytes, pcs };

    // Image code is large. Pages that only pick or upload files must not load it.
    if (slug !== 'pcs-image-cropper' && pcs.some(source => IMAGE_CODE.test(source))) {
      errors.push(`${slug} loads image code: ${pcs.filter(source => IMAGE_CODE.test(source)).join(', ')}`);
    }
  }

  return { errors, report: { core, fork, components } };
}

await runMain(import.meta.url, async argv => {
  const { values } = parseArgs({
    args: argv,
    options: { 'core-dir': { type: 'string' }, 'fork-dir': { type: 'string' } },
  });

  if (!values['core-dir'] || !values['fork-dir']) {
    throw new Error('Usage: compare-core.mjs --core-dir PRISTINE_DIST --fork-dir FORK_DIST');
  }

  const { errors, report } = await compareCore({
    coreDist: path.resolve(values['core-dir']),
    forkDist: path.resolve(values['fork-dir']),
  });

  if (report.core) {
    console.log(`Core modules: ${report.core.gzipBytes} -> ${report.fork.gzipBytes} bytes (gzip)`);
  }

  for (const [slug, { gzipBytes, addedGzipBytes }] of Object.entries(report.components ?? {})) {
    console.log(`${slug}: ${gzipBytes} bytes alone, ${addedGzipBytes} bytes more on a Core page (gzip)`);
  }

  errors.forEach(error => console.error(error));
  process.exitCode = errors.length > 0 ? 1 : 0;
});
