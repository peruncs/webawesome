// Applies temporary @peruncs/webawesome identity to the package manifest before build generators run.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import {
  defaultRepoRoot,
  loadReleaseConfig,
  PACKAGE_NAME,
  PAGES_BASE_URL,
  REPO_URL,
  validateReleaseConfig,
} from './release-config.mjs';

export function buildIdentityPackage(source, config, version) {
  return {
    ...source,
    name: PACKAGE_NAME,
    version,
    description: 'PerunCS Web Awesome: Web Awesome Core with wa-pcs-* components.',
    homepage: `${PAGES_BASE_URL}/`,
    author: 'PerunCS (fork of Web Awesome by Fonticons, Inc.)',
    license: 'MIT',
    repository: { type: 'git', url: 'git+https://github.com/peruncs/webawesome.git' },
    bugs: { url: `${REPO_URL}/issues` },
    publishConfig: { access: 'public' },
    jsdelivr: './dist-cdn/webawesome.loader.js',
  };
}

export function applyBuildIdentity(options = {}) {
  const { repoRoot = defaultRepoRoot(), packageFile = path.join(repoRoot, 'packages/webawesome/package.json') } =
    options;
  const loaded = loadReleaseConfig(repoRoot);
  const validation = validateReleaseConfig(loaded.config, { repoRoot });
  if (!validation.ok) throw new Error(`Release config invalid:\n${validation.errors.join('\n')}`);
  if ((loaded.config.components ?? []).length === 0) {
    throw new Error('Release requires at least one configured component');
  }
  const source = JSON.parse(readFileSync(packageFile, 'utf8'));
  writeFileSync(
    packageFile,
    `${JSON.stringify(buildIdentityPackage(source, loaded.config, validation.version), null, 2)}\n`,
  );
  return { packageFile, version: validation.version, config: loaded.config };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = applyBuildIdentity({ repoRoot: defaultRepoRoot() });
  console.log(`Applied temporary ${PACKAGE_NAME}@${result.version} identity to ${result.packageFile}`);
}
