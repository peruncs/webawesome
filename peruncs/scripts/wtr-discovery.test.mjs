import assert from 'node:assert/strict';
import test from 'node:test';
import { discoverWtrGroups, groupNameForTestFile } from './wtr-discovery.mjs';

test('discovers nested fork test names without stripping directories before matching', () => {
  const files = [
    'src/components/pcs-date-picker/pcs-date-picker.test.ts',
    'src/components/pcs-date-picker/date-grid.test.ts',
    'src/internal/pcs/data-grid-logic.test.ts',
    'src/utilities/pcs-upload.test.ts',
    'src/events/pcs-upload-progress.test.ts',
    'src/components/input/input.test.ts',
  ];
  const result = discoverWtrGroups(files, { components: ['wa-pcs-date-picker'] });
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.groups, [
    'data-grid-logic',
    'date-grid',
    'pcs-date-picker',
    'pcs-upload',
    'pcs-upload-progress',
  ]);
  assert.equal(groupNameForTestFile('src/components/pcs-date-picker/date-grid.test.ts'), 'date-grid');
});

test('rejects duplicate basenames across Core and fork tests', () => {
  const files = [
    'src/components/pcs-date-picker/pcs-date-picker.test.ts',
    'src/components/pcs-date-picker/date-grid.test.ts',
    'src/components/input/date-grid.test.ts',
  ];
  const result = discoverWtrGroups(files, { components: ['wa-pcs-date-picker'] });
  assert.equal(result.groups.length, 1);
  assert.ok(result.errors.some(error => error.includes('date-grid.test.ts appears 2 times')));
});

test('requires each configured component to own a test', () => {
  const files = ['src/components/pcs-combobox/pcs-combobox.test.ts'];
  const result = discoverWtrGroups(files, { components: ['wa-pcs-combobox', 'wa-pcs-file-input'] });
  assert.ok(result.errors.some(error => error.includes('wa-pcs-file-input has no test file')));
});
