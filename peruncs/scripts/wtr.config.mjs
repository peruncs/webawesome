// Runs the fork's own tests, or with `TESTS=core` a few of Core's, with Core's Web Test Runner settings. `BROWSERS` names
// the browsers, Chromium by default:
//   BROWSERS=chromium,webkit npx web-test-runner --config ../../peruncs/scripts/wtr.config.mjs
import { playwrightLauncher } from '@web/test-runner-playwright';
import { globSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import path from 'node:path';
import process from 'node:process';
import baseConfig from '../../packages/webawesome/web-test-runner.config.js';

// The Core parts that the fork's components are built on.
const CORE_TESTS = ['dialog', 'form', 'icon', 'input', 'popup', 'select', 'select-lifecycle', 'webawesome-element'];

const nameOf = file => path.basename(file, '.test.ts');
// The files are listed here and not taken from Core's settings, so a change there cannot drop tests unnoticed.
const all = globSync('src/**/*.test.ts', { cwd: path.join(import.meta.dirname, '../../packages/webawesome') }).sort();
const wantsCore = process.env.TESTS === 'core';
const files = all.filter(file =>
  /\/pcs[-/]/.test(file) ? !wantsCore : wantsCore && CORE_TESTS.includes(nameOf(file)),
);
const names = files.map(nameOf);
const missing = wantsCore ? CORE_TESTS.filter(name => !names.includes(name)) : [];

if (files.length === 0 || missing.length > 0 || new Set(names).size !== names.length) {
  throw new Error(`Found no tests, a name twice, or not these tests: ${missing.join(', ')}\n${files.join('\n')}`);
}

console.log(`${files.length} test files${wantsCore ? ' of Core' : ''}`);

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
