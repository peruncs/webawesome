// Compares a Core-only page in pristine upstream Core vs the fork package and checks PCS lazy loading.
import { build } from 'esbuild';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { compareStrings, defaultRepoRoot, loadReleaseConfig } from './release-config.mjs';

const PCS_CODE_RE = /(?:^|\/)(?:pcs-[^/]+|internal\/pcs|date-grid|grid-logic|pcs-localize)(?:\/|\.|$)/;
const CORE_PAGE_MODULES = [
  'components/input/input.js',
  'components/select/select.js',
  'components/dialog/dialog.js',
  'components/icon/icon.js',
  'translations/de.js',
  'utilities/icon-library.js',
];

function distDirOf(dir) {
  return existsSync(path.join(dir, 'dist')) ? path.join(dir, 'dist') : dir;
}

function safeRealpath(file) {
  try {
    return realpathSync(file);
  } catch {
    return path.resolve(file);
  }
}

function normalizeInput(file, repoRoot, distDir) {
  const abs = safeRealpath(path.resolve(repoRoot, file));
  const absDist = safeRealpath(distDir);
  if (abs === absDist || abs.startsWith(`${absDist}${path.sep}`)) {
    return `dist/${path.relative(absDist, abs).split(path.sep).join('/')}`;
  }
  const marker = `${path.sep}node_modules${path.sep}`;
  const idx = abs.lastIndexOf(marker);
  if (idx >= 0)
    return `node_modules/${abs
      .slice(idx + marker.length)
      .split(path.sep)
      .join('/')}`;
  return file.split(path.sep).join('/');
}

function graphIdentity(result, distDir) {
  const nonChunks = result.modules.filter(mod => !/^dist\/chunks\/chunk\.[A-Z0-9]+\.js$/.test(mod));
  const sourceModules = new Set();
  let chunkHasPcs = false;
  for (const mod of result.modules) {
    if (!mod.startsWith('dist/')) continue;
    const file = path.join(distDir, mod.slice('dist/'.length));
    let content;
    try {
      content = readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    if (/wa-pcs-|pcs-/.test(content)) chunkHasPcs = true;
    if (/^dist\/chunks\/chunk\.[A-Z0-9]+\.js$/.test(mod)) {
      for (const match of content.matchAll(/^\/\/ (src\/[^\s]+\.ts)$/gm)) sourceModules.add(match[1]);
    }
  }
  return {
    modules: [...new Set([...nonChunks, ...sourceModules])].sort(compareStrings),
    chunkHasPcs,
    chunkCount: result.modules.length - nonChunks.length,
  };
}

async function bundleEntry({ entryFile, distDir, repoRoot, packagesDir }) {
  const entryRel = path.relative(repoRoot, entryFile).split(path.sep).join('/');
  const contents = `import ${JSON.stringify(entryRel.startsWith('.') ? entryRel : `./${entryRel}`)};\n`;
  const result = await build({
    stdin: { contents, resolveDir: repoRoot, sourcefile: 'pcs-probe-entry.js', loader: 'js' },
    absWorkingDir: repoRoot,
    bundle: true,
    write: false,
    metafile: true,
    format: 'esm',
    platform: 'browser',
    target: 'es2020',
    minify: true,
    treeShaking: true,
    logLevel: 'silent',
    nodePaths: [path.join(repoRoot, 'node_modules'), path.join(packagesDir, 'node_modules')],
  });
  const out = result.outputFiles[0].contents;
  const modules = Object.keys(result.metafile.inputs)
    .filter(key => !key.includes('pcs-probe-entry'))
    .map(key => normalizeInput(key, repoRoot, distDir))
    .sort(compareStrings);
  const graph = graphIdentity({ modules }, distDir);
  return {
    modules,
    graphModules: graph.modules,
    chunkHasPcs: graph.chunkHasPcs,
    chunkCount: graph.chunkCount,
    rawBytes: out.length,
    gzipBytes: gzipSync(out).length,
  };
}

async function bundleVirtual({ imports, distDir, repoRoot, packagesDir, label }) {
  const contents = imports.map(file => `import ${JSON.stringify(file)};`).join('\n') + '\n';
  const result = await build({
    stdin: { contents, resolveDir: repoRoot, sourcefile: `${label}.js`, loader: 'js' },
    absWorkingDir: repoRoot,
    bundle: true,
    write: false,
    metafile: true,
    format: 'esm',
    platform: 'browser',
    target: 'es2020',
    minify: true,
    treeShaking: true,
    logLevel: 'silent',
    nodePaths: [path.join(repoRoot, 'node_modules'), path.join(packagesDir, 'node_modules')],
  });
  const out = result.outputFiles[0].contents;
  const modules = Object.keys(result.metafile.inputs)
    .filter(key => !key.includes(label))
    .map(key => normalizeInput(key, repoRoot, distDir))
    .sort(compareStrings);
  const graph = graphIdentity({ modules }, distDir);
  return {
    modules,
    graphModules: graph.modules,
    chunkHasPcs: graph.chunkHasPcs,
    chunkCount: graph.chunkCount,
    rawBytes: out.length,
    gzipBytes: gzipSync(out).length,
  };
}

function diffSets(left, right) {
  const leftSet = new Set(left);
  const rightSet = new Set(right);
  return {
    onlyLeft: left.filter(item => !rightSet.has(item)),
    onlyRight: right.filter(item => !leftSet.has(item)),
  };
}

export async function compareCore(options = {}) {
  const {
    repoRoot = defaultRepoRoot(),
    coreDir = '/tmp/wa-core-baseline',
    forkDir = path.join(repoRoot, 'packages/webawesome'),
    skipPcs = false,
    json = false,
  } = options;
  void json;
  const errors = [];
  const report = {
    core: null,
    fork: null,
    graphEqual: null,
    pcs: [],
  };
  const coreDist = distDirOf(coreDir);
  const forkDist = distDirOf(forkDir);
  const forkPackages = path.basename(forkDir) === 'webawesome' ? path.dirname(forkDir) : forkDir;

  if (!existsSync(coreDist)) {
    return { ok: false, errors: [`Pristine Core dist not found: ${coreDist}`], report };
  }
  if (!existsSync(forkDist)) {
    return { ok: false, errors: [`Fork dist not found: ${forkDist}`], report };
  }

  const available = CORE_PAGE_MODULES.filter(
    rel => existsSync(path.join(forkDist, rel)) && existsSync(path.join(coreDist, rel)),
  );
  if (!available.some(rel => rel.startsWith('components/') && rel.endsWith('/input.js') === false)) {
    // Keep going: the component imports below are still compared even when a helper is absent.
  }
  const coreFiles = available.filter(rel => existsSync(path.join(coreDist, rel)));
  if (!coreFiles.some(rel => rel.includes('/dialog/')) || !coreFiles.some(rel => rel.includes('/icon/'))) {
    errors.push(`Core baseline is missing required Core page modules under ${coreDist}`);
  }

  const entrySource = `${coreFiles.map(rel => `import ${JSON.stringify(path.join(forkDist, rel))};`).join('\n')}\n`;
  const coreEntrySource = `${coreFiles.map(rel => `import ${JSON.stringify(path.join(coreDist, rel))};`).join('\n')}\n`;

  let coreBundle;
  let forkBundle;
  try {
    coreBundle = await bundleVirtual({
      imports: [path.join(coreDist, 'webawesome.loader.js')],
      distDir: coreDist,
      repoRoot,
      packagesDir: forkPackages,
      label: 'core-loader-probe',
    });
    void coreEntrySource;
    forkBundle = await bundleVirtual({
      imports: coreFiles.map(rel => path.join(forkDist, rel)),
      distDir: forkDist,
      repoRoot,
      packagesDir: forkPackages,
      label: 'core-page-probe',
    });
    const baselineBundle = await bundleVirtual({
      imports: coreFiles.map(rel => path.join(coreDist, rel)),
      distDir: coreDist,
      repoRoot,
      packagesDir: forkPackages,
      label: 'core-page-probe',
    });
    report.core = baselineBundle;
    report.fork = forkBundle;
    void coreBundle;
    void entrySource;

    const pcsInCore = forkBundle.graphModules.filter(mod => PCS_CODE_RE.test(mod));
    if (pcsInCore.length > 0) errors.push(`Core-only page pulls PCS code: ${pcsInCore.join(', ')}`);
    if (forkBundle.chunkHasPcs) errors.push('Core-only page pulls a chunk that contains PCS code');
    const pcsBaseline = baselineBundle.graphModules.filter(mod => PCS_CODE_RE.test(mod));
    if (pcsBaseline.length > 0)
      errors.push(`Nearby baseline unexpectedly has PCS-like paths: ${pcsBaseline.join(', ')}`);

    const diff = diffSets(baselineBundle.graphModules, forkBundle.graphModules);
    report.graphEqual = diff.onlyLeft.length === 0 && diff.onlyRight.length === 0;
    report.coreChunks = baselineBundle.chunkCount;
    report.forkChunks = forkBundle.chunkCount;
    if (!report.graphEqual) {
      if (diff.onlyLeft.length)
        errors.push(`Fork Core-only graph is missing modules: ${diff.onlyLeft.slice(0, 8).join(', ')}`);
      if (diff.onlyRight.length)
        errors.push(`Fork Core-only graph adds modules: ${diff.onlyRight.slice(0, 8).join(', ')}`);
    }
    const rawAllowance = 16;
    const gzipAllowance = 16;
    if (forkBundle.rawBytes > baselineBundle.rawBytes + rawAllowance) {
      errors.push(`Core-only raw transfer grew from ${baselineBundle.rawBytes} to ${forkBundle.rawBytes} bytes`);
    }
    if (forkBundle.gzipBytes > baselineBundle.gzipBytes + gzipAllowance) {
      errors.push(`Core-only gzip transfer grew from ${baselineBundle.gzipBytes} to ${forkBundle.gzipBytes} bytes`);
    }
  } catch (error) {
    errors.push(`Core bundle comparison failed: ${error.message}`);
  }

  if (!skipPcs) {
    const config = loadReleaseConfig(repoRoot).config;
    const slugs = (config.components ?? []).map(tag => tag.replace(/^wa-/, '')).sort(compareStrings);
    let loaderGraph = null;
    try {
      loaderGraph = await bundleVirtual({
        imports: [path.join(forkDist, 'webawesome.loader.js')],
        distDir: forkDist,
        repoRoot,
        packagesDir: forkPackages,
        label: 'fork-loader-probe',
      });
      const lazyPcs = loaderGraph.modules.filter(mod => PCS_CODE_RE.test(mod));
      if (lazyPcs.length > 0) errors.push(`webawesome.loader.js statically pulls PCS code: ${lazyPcs.join(', ')}`);
    } catch (error) {
      errors.push(`Loader lazy-loading bundle failed: ${error.message}`);
    }

    for (const slug of slugs) {
      const entry = path.join(forkDist, 'components', slug, `${slug}.js`);
      if (!existsSync(entry)) {
        errors.push(`Missing PCS component entry ${entry}`);
        continue;
      }
      try {
        const graph = await bundleEntry({ entryFile: entry, distDir: forkDist, repoRoot, packagesDir: forkPackages });
        const pcsModules = graph.modules.filter(mod => /^dist\/components\/pcs-/.test(mod));
        const foreign = pcsModules.filter(mod => !mod.startsWith(`dist/components/${slug}/`));
        const worker = graph.modules.filter(mod => /pcs-image-worker/.test(mod));
        const imageHeavy = graph.modules.filter(mod =>
          /pcs-image-(?:prepare|worker)|pcs-image-cropper|(?:^|\/)[^/]*encoder/i.test(mod),
        );
        if (foreign.length > 0) errors.push(`${slug}: pulls other PCS component modules: ${foreign.join(', ')}`);
        if (slug === 'pcs-file-input' && worker.length > 0)
          errors.push(`${slug}: idle file input must not pull the image worker`);
        if (slug === 'pcs-file-upload' && worker.length > 0)
          errors.push(`${slug}: plain upload must not pull the image worker`);
        if ((slug === 'pcs-file-input' || slug === 'pcs-file-upload') && imageHeavy.length > 0) {
          errors.push(
            `${slug}: must not pull image preparation, cropper, worker or encoder modules: ${imageHeavy.join(', ')}`,
          );
        }
        report.pcs.push({
          slug,
          rawBytes: graph.rawBytes,
          gzipBytes: graph.gzipBytes,
          modules: graph.modules.length,
          foreignPcsModules: foreign,
        });
      } catch (error) {
        errors.push(`${slug}: explicit bundle failed: ${error.message}`);
      }
    }
  }

  return { ok: errors.length === 0, errors, report };
}

function parseArgs(argv) {
  const args = {
    repoRoot: defaultRepoRoot(),
    coreDir: process.env.PCS_CORE_BASELINE || '/tmp/wa-core-baseline',
    forkDir: null,
    skipPcs: false,
    json: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--repo-root') args.repoRoot = path.resolve(argv[++i] ?? '');
    else if (arg === '--core-dir') args.coreDir = path.resolve(argv[++i] ?? '');
    else if (arg === '--fork-dir') args.forkDir = path.resolve(argv[++i] ?? '');
    else if (arg === '--skip-pcs') args.skipPcs = true;
    else if (arg === '--json') args.json = true;
    else if (arg === '--help' || arg === '-h') args.help = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if (!args.forkDir) args.forkDir = path.join(args.repoRoot, 'packages/webawesome');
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
        'Usage: node peruncs/scripts/compare-core.mjs [--core-dir DIR] [--fork-dir DIR] [--skip-pcs] [--json]',
      );
      process.exit(0);
    }
    const result = await compareCore(args);
    if (args.json) console.log(JSON.stringify(result, null, 2));
    else if (result.ok) {
      const { core, fork, graphEqual } = result.report;
      console.log(
        `Core comparison OK: graph equal=${graphEqual}, raw ${core.rawBytes}->${fork.rawBytes} bytes, gzip ${core.gzipBytes}->${fork.gzipBytes} bytes; ${result.report.pcs.length} PCS component bundle(s) checked`,
      );
    } else {
      console.error(`Core comparison failed with ${result.errors.length} error(s):`);
      for (const error of result.errors) console.error(`  - ${error}`);
    }
    process.exit(result.ok ? 0 : 1);
  } catch (error) {
    console.error(String(error?.stack ?? error));
    process.exit(1);
  }
}

void os;
