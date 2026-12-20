// Packs the release candidate once and keeps its digests, so every later step can prove that it handles the same bytes.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { parseArgs } from 'node:util';
import { runMain, writeOutputs } from './cli.mjs';

export const CANDIDATE_FILE = 'candidate.tgz';
export const PAGES_FILE = 'pages.tar.gz';

/** The SHA-256 of a file and the integrity value that npm publishes for it, or null when there is no such file. */
export function fileDigests(file) {
  if (!existsSync(file)) {
    return null;
  }

  const bytes = readFileSync(file);

  return {
    sha256: createHash('sha256').update(bytes).digest('hex'),
    npmIntegrity: `sha512-${createHash('sha512').update(bytes).digest('base64')}`,
  };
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

await runMain(import.meta.url, argv => {
  const { positionals, values } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: Object.fromEntries(
      ['stage', 'out', 'candidate', 'sha256', 'pages'].map(name => [name, { type: 'string' }]),
    ),
  });

  if (positionals[0] === 'pack' && values.stage && values.out) {
    writeOutputs(packCandidate(values));
  } else if (positionals[0] === 'check' && values.candidate) {
    assertCandidate(values.candidate, values.sha256);
  } else if (positionals[0] === 'collect' && values.candidate && values.pages && values.out) {
    collectReleaseAssets(values);
  } else {
    console.error(
      'Usage: release-artifacts.mjs pack --stage DIR --out DIR | check --candidate FILE --sha256 HEX | ' +
        'collect --candidate FILE --sha256 HEX --pages DIR --out DIR',
    );
    process.exitCode = 1;
  }
});
