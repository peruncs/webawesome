import assert from 'node:assert/strict';
import test from 'node:test';
import { changelogEntries, changelogErrors, releaseNotes } from './changelog.mjs';

const CHANGELOG = `# Changelog

Intro.

## Unreleased

### Fixed

- Not out yet.

## 3.16.0-pcs.1 - 2026-12-28

Based on Web Awesome Core v3.16.0.

### Fixed

- A fix.

## 3.16.0-pcs.0 - 2026-12-21

### Added

- Everything.
`;

test('pages show the released entries one level down, without Unreleased', () => {
  const entries = changelogEntries(CHANGELOG);
  assert.match(entries, /^### 3\.16\.0-pcs\.1 - 2026-12-28\n\nBased on/);
  assert.match(entries, /#### Fixed\n\n- A fix\.\n\n### 3\.16\.0-pcs\.0/);
  assert.ok(!entries.includes('Unreleased') && !entries.includes('Intro.'));
});

test('the release notes are the entry of the version, and a changelog that cannot release it is refused', () => {
  assert.equal(releaseNotes(CHANGELOG, '3.16.0-pcs.1'), 'Based on Web Awesome Core v3.16.0.\n\n### Fixed\n\n- A fix.');
  assert.deepEqual(changelogErrors(CHANGELOG, '3.16.0-pcs.0'), []);
  assert.match(
    changelogErrors(CHANGELOG, '3.16.0-pcs.2').join(),
    /no entry for 3\.16\.0-pcs\.2: rename its Unreleased/,
  );
  assert.throws(() => releaseNotes(CHANGELOG, '3.16.0-pcs.2'), /no entry/);
  const refused = (text, pattern) => {
    assert.match(changelogErrors(text, '3.17.0-pcs.0').join('\n'), pattern);
    assert.throws(() => releaseNotes(text, '3.17.0-pcs.0'), pattern);
  };
  refused(`${CHANGELOG}\n## 3.17.0-pcs.0 - 2027-01-02\n`, /entry for 3\.17\.0-pcs\.0 is empty/);
  refused(
    `${CHANGELOG}\n## 3.17.0-pcs.0 - 2027-01-02\n\n- A.\n\n## 3.17.0-pcs.0 - 2027-01-03\n\n- B.\n`,
    /has two sections/,
  );
  refused(`${CHANGELOG}\n## 3.17.0-pcs.0\n\n- A.\n`, /"## 3\.17\.0-pcs\.0" is neither/);
  refused(`${CHANGELOG}\n## 3.17.0-pcs.0 - 2 January\n\n- A.\n`, /is neither/);
  refused(`## Unreleased\n\n${CHANGELOG}\n## 3.17.0-pcs.0 - 2027-01-02\n\n- A.\n`, /Unreleased has two sections/);
});
