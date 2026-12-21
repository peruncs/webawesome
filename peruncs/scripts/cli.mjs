// Small helpers shared by the command-line entry points of the fork scripts.
import { appendFileSync, existsSync, mkdirSync, readdirSync, realpathSync, rmSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

/** Hands values to later workflow steps, and prints them so that local runs show the same thing. */
export function writeOutputs(values) {
  const text = Object.entries(values)
    .map(([name, value]) => `${name}=${value}\n`)
    .join('');

  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, text);
  }

  process.stdout.write(text);
}

/**
 * Empties the output folder `dir` of a script, or makes it. A folder with files that `isOwnOutput` does not recognise as
 * that script's earlier output is refused, so a mistyped or missing flag cannot delete a checkout, a home folder or
 * sources.
 */
export function freshOutputDir(dir, isOwnOutput) {
  if (typeof dir !== 'string' || dir.trim() === '') throw new Error('The output folder is missing');
  const resolved = path.resolve(dir);
  if (existsSync(resolved) && readdirSync(resolved).length > 0 && !isOwnOutput(resolved)) {
    throw new Error(`${resolved} holds files that this script did not write: name a new or empty folder`);
  }
  rmSync(resolved, { recursive: true, force: true });
  mkdirSync(resolved, { recursive: true });
  return resolved;
}

/** Runs `main` when the module is started directly. A thrown error becomes one readable line and exit code 1. */
export async function runMain(moduleUrl, main) {
  if (!process.argv[1] || realpathSync(process.argv[1]) !== realpathSync(fileURLToPath(moduleUrl))) {
    return;
  }

  try {
    await main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
