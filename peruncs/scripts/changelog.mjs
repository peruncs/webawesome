// The hand-written changelog, CHANGELOG-PERUNCS.md. Pull requests add to its `## Unreleased` section, and the pull
// request that sets a release's revision renames that section to `## <version> - <date>`. The package README and the
// site show the released entries, and the GitHub Release takes the notes of its own version:
//   node peruncs/scripts/changelog.mjs --notes <version>
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { runMain } from './cli.mjs';
import { defaultRepoRoot } from './release-config.mjs';

export const CHANGELOG = 'CHANGELOG-PERUNCS.md';
const RELEASED = /^## (\d+\.\d+\.\d+-pcs\.\d+) - (\d{4}-\d{2}-\d{2})$/;

/** The `## ` sections of the changelog: the heading line, the version (or `Unreleased`), and the text below it. */
function sections(changelog) {
  return changelog
    .split(/^(?=## )/m)
    .filter(text => text.startsWith('## '))
    .map(text => {
      const [heading, ...rest] = text.trimEnd().split('\n');
      const name = heading === '## Unreleased' ? 'Unreleased' : (RELEASED.exec(heading)?.[1] ?? null);
      return { heading, name, text: text.trimEnd(), body: rest.join('\n').trim() };
    });
}

/** The problems of parsed sections for releasing `version`, and the entry of `version` when there is one. */
function check(parsed, version) {
  const errors = [];
  const seen = new Set();
  for (const { heading, name } of parsed) {
    if (!name) errors.push(`${CHANGELOG}: "${heading}" is neither "## Unreleased" nor "## <version> - <yyyy-mm-dd>"`);
    else if (seen.has(name)) errors.push(`${CHANGELOG}: ${name} has two sections`);
    seen.add(name);
  }
  const entry = parsed.find(section => section.name === version);
  if (!entry) {
    errors.push(`${CHANGELOG} has no entry for ${version}: rename its Unreleased section to "## ${version} - <date>"`);
  } else if (!entry.body) {
    errors.push(`${CHANGELOG}: the entry for ${version} is empty`);
  }
  return { errors, entry };
}

/**
 * What is wrong with the changelog for releasing `version`: a heading other than `## Unreleased` or
 * `## <version> - <yyyy-mm-dd>`, a version or `Unreleased` twice, and no entry or an empty one for `version`.
 */
export function changelogErrors(changelog, version) {
  return check(sections(changelog), version).errors;
}

/** The released entries, one heading level down, for a page that has its own `## Changelog` heading. */
export function changelogEntries(changelog) {
  return sections(changelog)
    .filter(section => section.name !== 'Unreleased')
    .map(section => section.text.replace(/^(#+) /gm, '#$1 '))
    .join('\n\n');
}

/** Puts the released entries of `CHANGELOG-PERUNCS.md` where a fork document says `<!-- changelog -->`. */
export function insertChangelog(text, repoRoot) {
  return text.replace('<!-- changelog -->', () =>
    changelogEntries(readFileSync(path.join(repoRoot, CHANGELOG), 'utf8')),
  );
}

/** The entry of `version` without its heading, for the GitHub Release. Throws when the changelog is not releasable. */
export function releaseNotes(changelog, version) {
  const { errors, entry } = check(sections(changelog), version);
  if (errors.length > 0) throw new Error(errors.join('\n'));
  return entry.body;
}

await runMain(import.meta.url, argv => {
  const { values } = parseArgs({ args: argv, options: { notes: { type: 'string' } } });
  if (!values.notes) throw new Error('Usage: changelog.mjs --notes <version>');
  console.log(releaseNotes(readFileSync(path.join(defaultRepoRoot(), CHANGELOG), 'utf8'), values.notes));
});
