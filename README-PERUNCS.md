# PerunCS Web Awesome

This repository is the PerunCS fork of [Web Awesome Core](https://github.com/shoelace-style/webawesome). It adds the
`wa-pcs-*` elements on top of a Core release. Applications load it from jsDelivr, the way Core recommends.

- **Core releases only.** The fork merges Core's final release tags, never Core's `main`, a branch or a prerelease.
- **Additions only.** The fork never changes a Core file, so each upgrade is a plain merge. `check-diff.mjs` refuses
  any other change.
- **Its own tests only.** Core's tests test Core's release; the fork tests its elements and its package.
- **No application inside.** The fork depends on no application and names none.
- **Immutable releases.** A released tag, its files and its GitHub Release never change.

[peruncs/CONTRIBUTING.md](peruncs/CONTRIBUTING.md) has the rules for the fork's code, and
[peruncs/RELEASING.md](peruncs/RELEASING.md) explains the release workflows, how a failed run recovers, and further
checks.

## Versions

A release has the version `<Core version>-pcs.<revision>`, which shows the Core release it is built on:

| Release                       | Version        |
| ----------------------------- | -------------- |
| The first on Core 3.16.0      | `3.16.0-pcs.0` |
| A fix                         | `3.16.0-pcs.1` |
| Another fix                   | `3.16.0-pcs.2` |
| The first on Core 3.16.1      | `3.16.1-pcs.0` |
| The first on Core 3.17.0      | `3.17.0-pcs.0` |
| The first on Core 4.0.0       | `4.0.0-pcs.0`  |

In Semantic Versioning, `-pcs.0` is a prerelease suffix, so `3.16.0-pcs.0` sorts before `3.16.0`. That does not
matter here: applications pin an exact CDN tag and never ask for a version range.

`peruncs/release.json` holds the Core tag, its commit and the revision. A release makes two tags:

| Tag                 | What it is                                                             |
| ------------------- | ---------------------------------------------------------------------- |
| `pcs-v3.17.0-pcs.0` | The released source commit.                                            |
| `cdn-v3.17.0-pcs.0` | A commit that holds only the built `dist-cdn`, which jsDelivr serves.  |

```html
<script type="module" src="https://cdn.jsdelivr.net/gh/peruncs/webawesome@cdn-v3.17.0-pcs.0/dist-cdn/webawesome.loader.js"></script>
```

## Setup

You need Git, Node.js 26.x with its npm (the version that the workflows use), and for releasing the GitHub CLI `gh`,
signed in. Nothing else: no application and no other repository.

```sh
git clone https://github.com/peruncs/webawesome.git && cd webawesome &&
  npm ci --include=dev &&
  npx playwright install chromium webkit
```

Install with `npm ci` only: `npm install` rewrites the lockfile.

## Develop

Build with `build.mjs`, never with Core's `npm run build` alone, and test:

```sh
node peruncs/scripts/build.mjs &&
  node --test peruncs/scripts/*.test.mjs &&
  (cd packages/webawesome && BROWSERS=chromium,webkit npx web-test-runner --config ../../peruncs/scripts/wtr.config.mjs)
```

To try a build in an application, serve it and point the application's Web Awesome root at `http://127.0.0.1:8787`:

```sh
node peruncs/scripts/serve-cdn.mjs --dir packages/webawesome/dist-cdn --port 8787
```

Every change goes through a pull request, which `peruncs-verify.yml` checks. A change that the users of the elements
notice gets a line under `## Unreleased` in [CHANGELOG-PERUNCS.md](CHANGELOG-PERUNCS.md).

## Release

1. In a pull request, set `revision` in `peruncs/release.json` to the next revision: one more than the highest
   `pcs-v` tag on the same Core, or 0 for the first. Rename `## Unreleased` in the changelog to
   `## <version> - <yyyy-mm-dd>` and start a new empty `## Unreleased` above it. Merge it.
2. Release `main`:

   ```sh
   gh workflow run peruncs-release.yml --ref main
   ```

   Or use Actions, PerunCS release, Run workflow. Follow the run on the Actions page. It refuses a wrong revision or
   changelog entry, verifies the commit, tags it, publishes the CDN tag, checks jsDelivr in a browser, publishes the
   GitHub Release with the changelog entry, and deploys the documentation site.
3. Move the applications to the new CDN tag, each with its own tests.

## Upgrade to a new Core release

Core announces releases on [its releases page](https://github.com/shoelace-style/webawesome/releases); watch it on
GitHub. For Core 3.17.0:

```sh
node peruncs/scripts/upgrade.mjs 3.17.0
```

It makes the branch `upgrade/v3.17.0` from `main`, merges Core's `v3.17.0`, and points `peruncs/release.json` at it
with revision 0. It names the languages that Core added or removed, and stops when Core added a file at a path the fork
uses. Then build and test as above, and fix what the new Core breaks in the `wa-pcs-*` elements. In the changelog,
rename `## Unreleased` to `## 3.17.0-pcs.0 - <date>`, start a new empty `## Unreleased` above it, and add the upgrade
and any language changes. Finish the merge and open a pull request:

```sh
git add -A && git commit --no-edit &&
  git push -u origin HEAD && gh pr create --fill
```

Merge it with a merge commit, never a squash or a rebase, which would drop Core's history. Then release.

To give up an upgrade before its commit: `git merge --abort`, then delete the `upgrade/v3.17.0` branch.

Never use GitHub's "Sync fork" button, `gh repo sync` or a pull from Core: they bring in Core's unreleased code.

## Fix an older Core

A fix for a Core release that `main` has moved past goes on that line's maintenance branch. Make the branch once,
from the line's last release:

```sh
git fetch origin --tags && git switch -c maintenance/v3.16 pcs-v3.16.0-pcs.2 && git push -u origin HEAD
```

From then on, work on it as on `main`: pull requests against `maintenance/v3.16`, and a release as above with
`--ref maintenance/v3.16`. The branch releases Core 3.16.x only. Its releases never become the latest release, and
the site stays on the newest one.

## When a release fails

A revision is used once its source tag `pcs-v<version>` exists. Before that, when the run stops at its checks or its
verification, fix the cause in a pull request and release the same revision again. After that, rerun the failed jobs
from the run's page on GitHub: every step accepts what an earlier attempt finished. When the tagged commit itself is
wrong, the fix is the next revision. [peruncs/RELEASING.md](peruncs/RELEASING.md#recovery) has every case.

## A defective release

A release is never changed or deleted, because applications may still load it. The applications go back to their
previous CDN tag, and the fix is the next revision.
