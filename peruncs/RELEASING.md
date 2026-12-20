# Releasing `@peruncs/webawesome`

The release identity is in `peruncs/release.json`: `upstreamTag`, `upstreamSha` and `revision`. The version is
`<upstreamVersion>-pcs.<revision>` and the tag is `pcs-v<version>`. Change `revision` before each release. Fork
documents take these values through placeholders such as `{{version}}`. Only `## Changelog` sections name versions.

The workflows hold permissions, environments and artifacts. The decisions are in `peruncs/scripts`:

| Script | Decides |
| --- | --- |
| `release-identity.mjs` | Which release a tag stands for |
| `release-artifacts.mjs` | How the candidate is packed, checked and collected |
| `release-evidence.mjs` | Whether saved assets are the verified ones |
| `registry-state.mjs` | What npm and jsDelivr hold |
| `promotion-policy.mjs` | Whether `latest` moves |

## Release flow

1. **Verify.** A pushed `pcs-v*` tag runs `peruncs-verify.yml`, the same checks as for `main`. It packs `candidate.tgz` once. All package checks use
   that archive: a clean consumer, hydration, the grid cascade, the local CDN smoke test, the documentation site and the
   comparison with Core.
   The comparison loads one page in a browser from a pristine Core build and from the fork.
2. **Prepare.** The job checks that the version is free on npm. It creates a draft GitHub Release with `candidate.tgz`,
   `pages.tar.gz` and `evidence.json`. The evidence holds the commit, the mode, the digests, the npm integrity and the
   value of `latest` at that time.
3. **Publish.** In `oidc` mode the workflow publishes the saved archive with the dist-tag `candidate`. In `bootstrap`
   mode the workflow stops after the draft. A maintainer checks the integrity, publishes with 2FA and resumes the
   workflow:

   ```sh
   npm publish ./candidate.tgz --access public --tag candidate
   ```

4. **Check the CDN.** The workflow waits until npm has the exact integrity and jsDelivr lists the needed files. Then it
   runs the browser smoke test.
5. **Promote.** The job reads `latest` again and compares versions:
   - `latest` is this version: nothing changes.
   - `latest` is newer: it stays, and Pages are not deployed.
   - `latest` is older: in `oidc` mode the job moves it. In `bootstrap` mode the maintainer moves it with 2FA before
     approving the `release` environment.

   ```sh
   npm dist-tag add "@peruncs/webawesome@${VERSION}" latest
   ```

6. **Release and Pages.** The draft becomes public. Pages are deployed only when `latest` is this version.

A registry error always stops the job. A missing package counts as a first release only in `bootstrap` mode.

## Resume

Run `peruncs-release.yml` by hand with the exact version. The workflow takes the identity from the tag and from the
`release.json` in the tagged commit, so it works after `revision` changed on `main`. The tagged commit must be on
`main` or on a branch such as `maintenance/v3.16`. The saved assets must match their evidence.

- **Version on npm with the saved integrity:** publication is skipped and the flow continues.
- **Version on npm with another integrity:** the run stops.
- **Version not on npm:** `oidc` mode publishes the saved archive. `bootstrap` mode waits for the maintainer.
- **Draft with missing assets:** delete it with `gh release delete "$TAG" --yes` and rerun the tag. Never edit the
  assets of a draft.
- **Published candidate fails a check:** do not promote it and do not reuse its version. Fix the defect and increment
  `revision`.
- **Pages failed:** run `peruncs-pages.yml` with the version. It checks the tag, the evidence, npm and `latest`.

## npm trusted publisher

Configure the trusted publisher of `@peruncs/webawesome` before the first `oidc` release:

- Repository `peruncs/webawesome`, workflow `peruncs-release.yml`, environment `release`
- Permission to publish and to run `npm dist-tag`

Without the dist-tag permission the promotion fails after a successful publication. Move `latest` by hand with 2FA and
rerun the job.

## Repository settings

- The `release` environment exists and has required reviewers.
- `PCS_NPM_MODE` is `bootstrap` for the first release and `oidc` afterwards.
- The inherited workflows `claude.yml` and `release.yml` are disabled. The first reacts to comments with write
  permissions. The second publishes releases for upstream `v2.*` and `v3.*` tags.

## Local checks

Run the component tests from `packages/webawesome` after a build. `BROWSERS` is `chromium` by default, and
`--group pcs-combobox` runs one file:

```sh
BROWSERS=chromium,webkit npx web-test-runner --config ../../peruncs/scripts/wtr.config.mjs
```

Run the other checks from the repository root:

```sh
node --test peruncs/scripts/*.test.mjs
node peruncs/scripts/verify-build.mjs
node peruncs/scripts/stage-release.mjs --out /tmp/pcs-stage
node peruncs/scripts/build-pages.mjs --staged /tmp/pcs-stage --out peruncs/pages-site
node peruncs/scripts/release-artifacts.mjs pack --stage /tmp/pcs-stage --out /tmp/pcs-candidate
node peruncs/scripts/check-pages.mjs
```

## By hand before a release

Open the documentation site in a desktop browser, zoom to 200% and then to 400%, and use each example. `check-pages.mjs`
tests only narrow windows. Real zoom also changes pixel ratios, rounding and text rendering.

## Upstream upgrade

Run the whole test suite of Core once for a new `upstreamTag`, with its own settings, from `packages/webawesome`:

```sh
npm run test
```

Compare failures with the same run in a clean checkout of that tag. Core `v3.16.0` fails two `wa-format-date` tests with
server rendering. Later runs of `peruncs-verify.yml` test only the Core parts that the fork builds on.
