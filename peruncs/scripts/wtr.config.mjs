// Runs the fork's own tests with Core's Web Test Runner settings. The fork changes no Core file, so it never runs Core's
// tests. `BROWSERS` names the browsers, Chromium by default:
//   BROWSERS=chromium,webkit npx web-test-runner --config ../../peruncs/scripts/wtr.config.mjs
import { playwrightLauncher } from '@web/test-runner-playwright';
import { globSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import path from 'node:path';
import process from 'node:process';
import baseConfig from '../../packages/webawesome/web-test-runner.config.js';

const nameOf = file => path.basename(file, '.test.ts');
// The files are listed here and not taken from Core's settings, so a change there cannot drop tests unnoticed.
const files = globSync('src/**/*.test.ts', { cwd: path.join(import.meta.dirname, '../../packages/webawesome') })
  .filter(file => /\/pcs[-/]/.test(file))
  .sort();
const names = files.map(nameOf);

if (files.length === 0 || new Set(names).size !== names.length) {
  throw new Error(`Found no tests, or a name twice:\n${files.join('\n')}`);
}

console.log(`${files.length} test files`);

const concurrency = Math.max(Math.floor(availableParallelism() / 3), 1);
// With `files` and `groups` together the runner would run every test twice, so a whole run takes the files alone.
const { groups: _all, ...config } = baseConfig;
const selection = process.argv.includes('--group')
  ? { files: [], groups: files.map(file => ({ name: nameOf(file), files: file })) }
  : { files };

/** Serves the test helpers of the fork. They are outside the package, so its build cannot pick them up. */
function serveTestHelpers(context, next) {
  if (context.url.startsWith('/peruncs/test/')) {
    // The server's own address for a file two folders above its root, which is the package.
    context.url = `/__wds-outside-root__/2${context.url}`;
  }

  return next();
}

export default {
  ...config,
  ...selection,
  middleware: [...config.middleware, serveTestHelpers],
  concurrentBrowsers: 1,
  browsers: (process.env.BROWSERS ?? 'chromium')
    .split(',')
    .map(product => playwrightLauncher({ product, concurrency })),
};
