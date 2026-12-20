// Versions in text. Fork-owned files use placeholders. Files that the upstream build generates are rewritten instead,
// because their source belongs to upstream.
import { deriveVersion, PACKAGE_NAME, upstreamVersion } from './release-config.mjs';

/** Replaces every `{{name}}`. An unknown name is an error, so no placeholder can reach a published file. */
export function fillPlaceholders(text, values) {
  return text.replace(/\{\{([^{}]*)\}\}/g, (placeholder, name) => {
    if (!Object.hasOwn(values, name)) {
      throw new Error(`Unknown placeholder ${placeholder}`);
    }

    return String(values[name]);
  });
}

export function releaseValues(config) {
  const version = deriveVersion(config);

  return {
    version,
    revision: config.revision,
    upstreamVersion: upstreamVersion(config),
    upstreamTag: config.upstreamTag,
    upstreamSha: config.upstreamSha,
    cdnRoot: `https://cdn.jsdelivr.net/npm/${PACKAGE_NAME}@${version}/dist-cdn`,
  };
}

/**
 * Fills the placeholders of a fork-owned document. A release version written by hand would go stale, so it is allowed
 * only below `## Changelog`, which is history.
 */
export function renderReleaseText(text, config) {
  const [current] = text.split(/^## Changelog\s*$/m);
  const literal = /@peruncs\/webawesome@\d[^\s/`"']*|\b\d+\.\d+\.\d+-pcs\.\d+\b/.exec(current);

  if (literal) {
    throw new Error(`Write {{version}} instead of ${literal[0]}`);
  }

  return fillPlaceholders(text, releaseValues(config));
}

/** Points package names and CDN addresses in generated upstream text to the fork. Applying it twice changes nothing. */
export function rewriteUpstreamText(text, config) {
  const { version, cdnRoot } = releaseValues(config);

  return text
    .replace(/https:\/\/ka-f\.webawesome\.com\/webawesome@[^/\s"'`)]+\/(?:dist-cdn\/)?/g, `${cdnRoot}/`)
    .replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/@awesome\.me\/webawesome@[^/\s"'`)]+\/(?:dist-cdn\/)?/g, `${cdnRoot}/`)
    .replace(/@awesome\.me\/webawesome(?!-pro)/g, PACKAGE_NAME)
    .replace(
      /@peruncs\/webawesome@(?:<version>|\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]*[0-9A-Za-z])?)/g,
      `${PACKAGE_NAME}@${version}`,
    );
}
