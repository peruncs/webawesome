// Chromium-only Playwright config for local runs where the bundled Firefox binary cannot start.
// It reuses the upstream Web Test Runner config and keeps the same groups, plugins and test HTML.
import { playwrightLauncher } from '@web/test-runner-playwright';
import baseConfig from '../../packages/webawesome/web-test-runner.config.js';

const concurrency = Math.max(Math.floor((await import('node:os')).availableParallelism() / 3), 1);

export default {
  ...baseConfig,
  concurrentBrowsers: 1,
  browsers: [playwrightLauncher({ product: 'chromium', concurrency })],
};
