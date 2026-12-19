import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PACKAGE_NAME,
  PAGES_BASE_URL,
  canonicalComponentUrl,
  compareReleaseVersions,
  deriveTag,
  deriveVersion,
  isForwardRelease,
  pagesRoutes,
  parseVersion,
  validateReleaseConfig,
} from './release-config.mjs';

const baseConfig = {
  upstreamTag: 'v3.16.0',
  upstreamSha: '3702c1d678887e8b7a40fd693714dd251f21fa7b',
  revision: 2,
  components: ['wa-pcs-combobox', 'wa-pcs-date-input'],
  allowedUpstreamChanges: [],
};

test('derives release version, tag and unique Pages routes', () => {
  assert.equal(deriveVersion(baseConfig), '3.16.0-pcs.2');
  assert.equal(deriveTag(baseConfig), 'pcs-v3.16.0-pcs.2');
  assert.equal(canonicalComponentUrl('wa-pcs-combobox'), `${PAGES_BASE_URL}/components/pcs-combobox/`);
  const routes = pagesRoutes(baseConfig);
  assert.equal(routes.length, 3);
  assert.equal(new Set(routes.map(route => route.url)).size, routes.length);
  assert.equal(new Set(routes.map(route => route.file)).size, routes.length);
  assert.ok(routes.every(route => route.url.startsWith(PAGES_BASE_URL)));
  assert.equal(routes[1].file, 'components/pcs-combobox/index.html');
});

test('parses and compares prerelease versions', () => {
  assert.deepEqual(parseVersion('3.16.0-pcs.1'), {
    major: 3,
    minor: 16,
    patch: 0,
    revision: 1,
    raw: '3.16.0-pcs.1',
  });
  assert.ok(compareReleaseVersions('3.16.0-pcs.2', '3.16.0-pcs.1') > 0);
  assert.ok(compareReleaseVersions('3.16.0-pcs.1', '3.15.9-pcs.9') > 0);
  assert.equal(isForwardRelease('3.16.0-pcs.1', '3.16.0-pcs.1'), false);
  assert.equal(isForwardRelease('3.16.0-pcs.2', '3.16.0-pcs.1'), true);
});

test('rejects unknown keys and unsorted or invalid components', () => {
  const unknown = validateReleaseConfig({ ...baseConfig, extra: true }, { checkGit: false });
  assert.equal(unknown.ok, false);
  assert.ok(unknown.errors.some(error => /unknown/i.test(error)));
  const badComponent = validateReleaseConfig({ ...baseConfig, components: ['wa-pcs-date-input', 'wa-input'] }, { checkGit: false });
  assert.equal(badComponent.ok, false);
  assert.ok(badComponent.errors.some(error => error.includes('wa-input')));
  const unsorted = validateReleaseConfig({ ...baseConfig, components: ['wa-pcs-date-input', 'wa-pcs-combobox'] }, { checkGit: false });
  assert.equal(unsorted.ok, false);
});

test('rejects empty component list unless explicitly allowed', () => {
  const empty = { ...baseConfig, components: [] };
  assert.equal(validateReleaseConfig(empty, { checkGit: false, repoRoot: '/nonexistent-pcs-root' }).ok, false);
  assert.equal(validateReleaseConfig(empty, { checkGit: false, allowEmptyComponents: true, repoRoot: '/nonexistent-pcs-root' }).ok, true);
});

test('canonical package name is stable', () => {
  assert.equal(PACKAGE_NAME, '@peruncs/webawesome');
});
