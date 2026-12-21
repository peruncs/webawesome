// Packs the release candidate once and keeps its digest, so every later step can prove that it handles the same bytes.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { parseArgs } from 'node:util';
import { runMain, writeOutputs } from './cli.mjs';

export const CANDIDATE_FILE = 'candidate.tgz';
export const PAGES_FILE = 'pages.tar.gz';

/** The SHA-256 of a file, or null when there is no such file. */
export function fileDigests(file) {
  if (!existsSync(file)) {
    return null;
  }

  return { sha256: createHash('sha256').update(readFileSync(file)).digest('hex') };
}

/** Fails unless the file is exactly the one that was packed and tested. */
export function assertCandidate(file, sha256) {
  const digests = fileDigests(file);

  if (!digests || !sha256 || digests.sha256 !== sha256) {
    throw new Error(`${file} is not the verified candidate (expected SHA-256 ${sha256}, got ${digests?.sha256})`);
  }

  return digests;
}

/**
 * Compares the list of packed files with the staged folder, which `stage-release.mjs --check` examines. npm leaves files
 * out without an error, for example because of a `files` entry or an ignore rule. Core ships the types of its own test
 * helpers in `internal/test`, so only the test folders of the fork are refused.
 */
export function inventoryErrors(packed, staged) {
  return [
    ...staged.filter(file => !packed.includes(file)).map(file => `npm left out ${file}`),
    ...packed
      .filter(file =>
        /\.test\.|(?:^|\/)(?:node_modules|fixtures)\/|(?:^|\/)pcs(?:-[^/]+)?\/(?:.+\/)?tests?\//.test(file),
      )
      .map(file => `${file} is for tests`),
  ];
}

const filesIn = dir =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile())
    .map(entry => path.relative(dir, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'));

export function packCandidate({ stage, out }) {
  mkdirSync(out, { recursive: true });
  const [{ filename, files, size, unpackedSize }] = JSON.parse(
    execFileSync('npm', ['pack', stage, '--pack-destination', out, '--json'], { encoding: 'utf8' }),
  );
  const packed = files.map(file => file.path);
  const errors = inventoryErrors(packed, filesIn(stage));

  if (errors.length > 0) {
    throw new Error(`The package has the wrong files:\n${errors.join('\n')}`);
  }

  console.log(`${packed.length} files, ${size} bytes packed, ${unpackedSize} bytes unpacked`);
  const file = path.join(out, CANDIDATE_FILE);
  renameSync(path.join(out, filename), file);

  return fileDigests(file);
}

/** Collects the verified candidate and the Pages archive in the folder that becomes the draft release. */
export function collectReleaseAssets({ candidate, sha256, pages, out }) {
  assertCandidate(candidate, sha256);
  mkdirSync(out, { recursive: true });
  copyFileSync(candidate, path.join(out, CANDIDATE_FILE));
  execFileSync('tar', ['-C', pages, '-czf', path.join(out, PAGES_FILE), '.']);
}

/** The files of a `.tgz` archive, each with its SHA-256. */
function archiveContents(file) {
  const dir = mkdtempSync(path.join(tmpdir(), 'pcs-archive-'));

  try {
    execFileSync('tar', ['-C', dir, '-xzf', file]);
    return new Map(
      filesIn(dir)
        .sort()
        .map(name => [
          name,
          createHash('sha256')
            .update(readFileSync(path.join(dir, name)))
            .digest('hex'),
        ]),
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * How the files in the archive `actual` differ from those in `expected`. Archives of the same files differ in their
 * bytes when they are packed again, for example in file times, so only the files and their contents count.
 */
export function contentDifferences(expected, actual) {
  const wanted = archiveContents(expected);
  const found = archiveContents(actual);

  return [
    ...[...wanted.keys()].filter(name => !found.has(name)).map(name => `${name} is missing`),
    ...[...found.keys()].filter(name => !wanted.has(name)).map(name => `${name} is not in the verified files`),
    ...[...wanted]
      .filter(([name, digest]) => found.has(name) && found.get(name) !== digest)
      .map(([name]) => `${name} differs`),
  ];
}

/** Fails unless the archive `actual` holds exactly the files of `expected`. */
export function assertSameContents(expected, actual) {
  const differences = contentDifferences(expected, actual);

  if (differences.length > 0) {
    const shown = differences.slice(0, 20).join('\n  ');
    throw new Error(`${actual} does not hold the verified files of ${expected}:\n  ${shown}`);
  }
}

await runMain(import.meta.url, argv => {
  const { positionals, values } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: Object.fromEntries(
      ['stage', 'out', 'candidate', 'sha256', 'pages', 'expected', 'actual'].map(name => [name, { type: 'string' }]),
    ),
  });

  if (positionals[0] === 'pack' && values.stage && values.out) {
    writeOutputs(packCandidate(values));
  } else if (positionals[0] === 'check' && values.candidate) {
    assertCandidate(values.candidate, values.sha256);
  } else if (positionals[0] === 'collect' && values.candidate && values.pages && values.out) {
    collectReleaseAssets(values);
  } else if (positionals[0] === 'same' && values.expected && values.actual) {
    assertSameContents(values.expected, values.actual);
  } else {
    console.error(
      'Usage: release-artifacts.mjs pack --stage DIR --out DIR | check --candidate FILE --sha256 HEX | ' +
        'collect --candidate FILE --sha256 HEX --pages DIR --out DIR | same --expected FILE --actual FILE',
    );
    process.exitCode = 1;
  }
});
