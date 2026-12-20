// Reads npm and jsDelivr. Only npm's own structured E404 means "not there"; every other failure is an error, so a
// registry problem can never look like a free version or a first release.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { runMain, writeOutputs } from './cli.mjs';
import { componentSlug, PACKAGE_NAME } from './release-config.mjs';

export function runNpm(args) {
  return execFileSync('npm', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

/** Runs `npm view --json`. Returns the parsed answer, or null when npm says that the package or version is missing. */
function npmView(args, run) {
  let output;

  try {
    output = run(['view', ...args, '--json']);
  } catch (error) {
    // With --json, npm also describes a failure as JSON on stdout.
    output = error.stdout ?? '';
  }

  let data;

  try {
    data = JSON.parse(String(output));
  } catch {
    throw new Error(`npm gave no readable answer for ${args.join(' ')}`);
  }

  if (data?.error) {
    if (data.error.code === 'E404') {
      return null;
    }

    throw new Error(`npm could not read ${args[0]}: ${data.error.code ?? ''} ${data.error.summary ?? ''}`);
  }

  return data;
}

/** The version behind the `latest` dist-tag, or null when the package does not exist yet. */
export function readLatest(run = runNpm) {
  const latest = npmView([PACKAGE_NAME, 'dist-tags.latest'], run);

  if (latest !== null && typeof latest !== 'string') {
    throw new Error(`npm returned no latest dist-tag for ${PACKAGE_NAME}`);
  }

  return latest;
}

/** Says whether a version is `missing` or `published`. Throws when npm holds other bytes than `integrity`. */
export function readVersionState({ version, integrity }, run = runNpm) {
  const info = npmView([`${PACKAGE_NAME}@${version}`, 'version', 'dist.integrity'], run);

  if (info === null) {
    return 'missing';
  }

  if (info.version !== version || typeof info['dist.integrity'] !== 'string') {
    throw new Error(`npm gave an incomplete answer for ${PACKAGE_NAME}@${version}`);
  }

  if (integrity !== undefined && info['dist.integrity'] !== integrity) {
    throw new Error(`${PACKAGE_NAME}@${version} on npm differs from the verified candidate`);
  }

  return 'published';
}

/** Fails unless npm says that the version is free. */
export function assertVersionAvailable(version, run = runNpm) {
  if (readVersionState({ version }, run) !== 'missing') {
    throw new Error(`${PACKAGE_NAME}@${version} already exists on npm`);
  }
}

/** The files that a page needs but that a jsDelivr package listing does not have. */
export function missingCdnFiles(tree, components) {
  const present = new Set();
  const walk = (node, dir) => {
    for (const entry of node.files ?? []) {
      const file = `${dir}${entry.name}`;

      if (entry.type === 'directory') {
        walk(entry, `${file}/`);
      } else {
        present.add(file);
      }
    }
  };
  walk(tree, '');

  return [
    'dist-cdn/webawesome.loader.js',
    'dist-cdn/styles/webawesome.css',
    'dist-cdn/styles/themes/default.css',
    ...components.map(componentSlug).map(slug => `dist-cdn/components/${slug}/${slug}.js`),
  ].filter(file => !present.has(file));
}

async function assertOnCdn({ version, components }) {
  const response = await fetch(`https://data.jsdelivr.com/v1/packages/npm/${PACKAGE_NAME}@${version}?structure=tree`);

  if (!response.ok) {
    throw new Error(`jsDelivr answered ${response.status} for ${PACKAGE_NAME}@${version}`);
  }

  const missing = missingCdnFiles(await response.json(), components);

  if (missing.length > 0) {
    throw new Error(`jsDelivr does not list ${missing.join(', ')}`);
  }
}

/** Repeats `check` until it stops throwing. The last error is the result when time runs out. */
export async function until(check, { attempts = 30, pause = 10_000 } = {}) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await check();
    } catch (error) {
      if (attempt === attempts) {
        throw error;
      }

      await delay(pause);
    }
  }
}

const readJson = file => JSON.parse(readFileSync(file, 'utf8'));

await runMain(import.meta.url, async argv => {
  const { positionals, values } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: { version: { type: 'string' }, evidence: { type: 'string' }, config: { type: 'string' } },
  });
  const [command] = positionals;
  const { version } = values;

  if (command === 'available' && version) {
    assertVersionAvailable(version);
    console.log(`${PACKAGE_NAME}@${version} is free`);
  } else if (command === 'candidate' && version && values.evidence) {
    writeOutputs({ state: readVersionState({ version, integrity: readJson(values.evidence).npmIntegrity }) });
  } else if (command === 'wait' && version && values.evidence && values.config) {
    const integrity = readJson(values.evidence).npmIntegrity;
    const { components } = readJson(values.config);
    await until(() => {
      if (readVersionState({ version, integrity }) === 'missing') {
        throw new Error(`${PACKAGE_NAME}@${version} is not on npm`);
      }
    });
    await until(() => assertOnCdn({ version, components }));
    console.log(`${PACKAGE_NAME}@${version} is on npm and jsDelivr`);
  } else {
    throw new Error(
      'Usage: registry-state.mjs available --version V | candidate --version V --evidence FILE | ' +
        'wait --version V --evidence FILE --config FILE',
    );
  }
});
