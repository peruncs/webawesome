// Checks the Node.js and npm versions required by the release workflows.
import { execFileSync } from 'node:child_process';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

export function validateToolchain(nodeVersion, npmVersion) {
  const errors = [];
  const nodeMajor = Number(String(nodeVersion).replace(/^v/, '').split('.')[0]);

  if (nodeMajor !== 26) {
    errors.push(`Release jobs require Node.js 26.x (found ${nodeVersion})`);
  }

  const [major, minor, patch] = String(npmVersion)
    .trim()
    .split('.')
    .map(value => Number.parseInt(value, 10));
  const npmOk =
    Number.isInteger(major) &&
    ((major === 11 && (minor > 21 || (minor === 21 && patch >= 0))) ||
      (major === 12 && (minor > 2 || (minor === 2 && patch >= 0))) ||
      major > 12);

  if (!npmOk) {
    errors.push(`Release jobs require npm >= 11.21.0 or >= 12.2.0 (found ${npmVersion})`);
  }

  return { ok: errors.length === 0, errors };
}

export function checkToolchain() {
  const npmVersion = execFileSync('npm', ['--version'], { encoding: 'utf8' }).trim();
  return validateToolchain(process.version, npmVersion);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const result = checkToolchain();
  if (!result.ok) {
    for (const error of result.errors) console.error(error);
    process.exit(1);
  }
  console.log('Release toolchain OK');
}
