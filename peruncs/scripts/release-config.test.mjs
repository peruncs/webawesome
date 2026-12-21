import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PAGES_BASE_URL,
  canonicalComponentUrl,
  deriveTag,
  deriveVersion,
  pagesRoutes,
  validateReleaseConfig,
} from './release-config.mjs';

const baseConfig = {
  upstreamTag: 'v3.16.0',
  upstreamSha: '3702c1d678887e8b7a40fd693714dd251f21fa7b',
  revision: 2,
  components: ['wa-pcs-combobox', 'wa-pcs-date-input'],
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

test('the first release on a Core release is revision 0, and a revision is never negative or fractional', () => {
  assert.equal(deriveVersion({ ...baseConfig, revision: 0 }), '3.16.0-pcs.0');
  assert.equal(
    validateReleaseConfig({ ...baseConfig, revision: 0 }, { checkGit: false, checkComponentsDirs: false }).ok,
    true,
  );
  for (const revision of [-1, 1.5, '1']) {
    assert.equal(
      validateReleaseConfig({ ...baseConfig, revision }, { checkGit: false, checkComponentsDirs: false }).ok,
      false,
    );
    assert.throws(() => deriveVersion({ ...baseConfig, revision }));
  }
});

test('rejects unknown keys and unsorted or invalid components', () => {
  const unknown = validateReleaseConfig({ ...baseConfig, extra: true }, { checkGit: false });
  assert.equal(unknown.ok, false);
  assert.ok(unknown.errors.some(error => /unknown/i.test(error)));
  const badComponent = validateReleaseConfig(
    { ...baseConfig, components: ['wa-pcs-date-input', 'wa-input'] },
    { checkGit: false },
  );
  assert.equal(badComponent.ok, false);
  assert.ok(badComponent.errors.some(error => error.includes('wa-input')));
  const unsorted = validateReleaseConfig(
    { ...baseConfig, components: ['wa-pcs-date-input', 'wa-pcs-combobox'] },
    { checkGit: false },
  );
  assert.equal(unsorted.ok, false);
});

test('rejects empty component list unless explicitly allowed', () => {
  const empty = { ...baseConfig, components: [] };
  assert.equal(validateReleaseConfig(empty, { checkGit: false, repoRoot: '/nonexistent-pcs-root' }).ok, false);
  assert.equal(
    validateReleaseConfig(empty, { checkGit: false, allowEmptyComponents: true, repoRoot: '/nonexistent-pcs-root' }).ok,
    true,
  );
});
