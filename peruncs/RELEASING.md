# Releasing `@peruncs/webawesome`

[README-PERUNCS.md](../README-PERUNCS.md) has the commands of a release and an upgrade. This page explains the
workflows behind them, how a failed run recovers, and further checks.

The release identity is in `peruncs/release.json`: `upstreamTag`, `upstreamSha` and `revision`. The version is
`<upstreamVersion>-pcs.<revision>`. `upstreamTag` is always a final Core release. Core's tags stay in Core's
repository: the verify workflow clones `upstreamTag` from Core and checks that it is `upstreamSha`, and the fork only
needs that commit in its history.

| Tag | Commit | Made by |
| --- | --- | --- |
| `pcs-v<version>` | The released source commit on `main` or `maintenance/vX.Y` | The release workflow |
| `cdn-v<version>` | A commit without a parent that holds only the built `dist-cdn` and the license files | The release workflow |

`dist-cdn` has Core's layout, so the autoloader finds Core and `wa-pcs-*` elements the same way and loads each one only
when it appears. jsDelivr serves a GitHub ref only up to 50 MB and only committed files. `main` is larger and ignores
its build output, so the files get their own commit. A bundler installs the archive of the GitHub release instead.

## The workflows

The workflows hold permissions and artifacts. The decisions are in `peruncs/scripts`.

`peruncs-verify.yml` runs on pull requests, on pushes to `main` and `maintenance/vX.Y`, and inside a release. It checks
that the fork only adds files to the pinned Core release (`check-diff.mjs`), builds once with `build.mjs`, tests the
fork's elements in Chromium, Firefox and WebKit, packs the candidate and tests it in a clean project, and checks that
pages with Core elements only load the same code as a pristine Core build (`compare-cdn.mjs`, `compare-core.mjs`).

`peruncs-release.yml` runs when started by hand on a branch. Its jobs:

1. **Identity** (`release-identity.mjs`) reads the version from the checked-out commit. It refuses a branch other
   than `main` or `maintenance/vX.Y`, a maintenance branch whose Core line is not `upstreamTag`'s, a version whose tag
   is on another commit, a revision that is not the next one, and a changelog that cannot give the release notes. The
   next revision is 0 for the first release on a Core release, else one more than the highest `pcs-v` tag on that
   Core. A tag whose release failed counts, since tags never move.
2. **Verify** runs `peruncs-verify.yml` on the commit, which builds and packs the candidate once.
3. **Publish** tags the commit `pcs-v<version>`, commits the candidate's `dist-cdn` as `cdn-v<version>`
   (`cdn-release.mjs`), waits until jsDelivr lists the loader, the styles and every component so no early 404 is
   cached, loads the real CDN URLs in a browser (`smoke-cdn.mjs`), and publishes the GitHub Release with the package
   archive, the site and the changelog entry as its notes (`changelog.mjs --notes`). Right before that it asks which
   releases are published (`release-identity.mjs --newest`): only a release from `main` that is newer than every
   published one becomes the latest release.
4. **Pages** deploys the site when that answer was the newest.

`peruncs-pages.yml` deploys the site of a published release again when run by hand with its version. It deploys only
the release that GitHub marks as the latest, so the release workflow alone decides which release owns the site.

The upgrade script, `upgrade.mjs`, fetches only the commit of Core's release tag, merges it without committing, and
sets `release.json`. Merging keeps Core's history, which `check-diff.mjs` compares against; a rebase or a squash would
lose it.

## Recovery

A revision is used once its source tag exists: the next release on that Core must then have the next revision.

| Where the run stopped | What to do |
| --- | --- |
| The identity check or verification | Fix the cause in a pull request, and release the same revision again |
| After the source tag, for a passing reason such as the network | Rerun the failed jobs |
| After the source tag, because the tagged commit is wrong | Fix it, raise `revision`, and release again |
| Pages only | Run `peruncs-pages.yml` with the version |

A rerun of the failed jobs accepts what an earlier attempt finished:

- A source tag on the run's commit is kept; one on another commit stops the run.
- A CDN tag with the same files is kept; one with other files stops the run, since a published tag never changes.
- A draft release that an interrupted attempt left behind is deleted and published again from the run's files.
- A published release never changes. A file that it lacks is added from the run's verified files, and a file whose
  contents differ stops the run.
- Whether the release becomes the latest one is decided again, so an older release that finishes after a newer one
  stays behind it.

## Repository settings

Set once, when the fork is created:

- Actions may write contents, so the release job can push tags and create the release.
- The workflows inherited from Core are disabled: `claude.yml` reacts to comments with write permissions, and
  `release.yml` publishes Core releases. `gh workflow disable claude.yml && gh workflow disable release.yml`.

## Local checks

`node peruncs/scripts/build.mjs` is the one build, here and in the workflows. While Core's build runs, it gives the
package manifest the fork's name and version, which Core's generators write into the outputs, and exports the fork's
event types from Core's event barrel, which Core's React wrappers import. Afterwards it puts back the manifest, the
barrel and the `src/ssr/all.ts` that the build regenerates, also when the build fails.

`--group pcs-combobox` runs one test file of the component tests. Run the other checks from the repository root:

```sh
node peruncs/scripts/check-diff.mjs
node peruncs/scripts/verify-build.mjs
node peruncs/scripts/stage-release.mjs --out /tmp/pcs-stage
node peruncs/scripts/build-pages.mjs --staged /tmp/pcs-stage --out /tmp/pcs-site
node peruncs/scripts/stage-release.mjs --check --out /tmp/pcs-stage --pages-dir /tmp/pcs-site
node peruncs/scripts/check-pages.mjs --pages-dir /tmp/pcs-site --dist-dir /tmp/pcs-stage/dist-cdn
node peruncs/scripts/smoke-cdn.mjs --local-dir /tmp/pcs-stage/dist-cdn
node peruncs/scripts/check-touch.mjs --dist-dir /tmp/pcs-stage/dist-cdn
```

`check-diff.mjs` reads commits, so it sees committed work only. The output folders of `stage-release.mjs` and
`build-pages.mjs` are emptied before each run; both refuse a folder that holds files they did not write.

`check-touch.mjs` opens the elements in phone and desktop windows of Chromium and WebKit, in both themes. It checks
touch targets, taps, pages that never scroll sideways, size parity with `wa-input`, row states and text contrast.

## Checking a published release by hand

The release workflow already does this. To check again, for example while looking into a report, run the workflow's
two steps from the release's tag: `cdn-release.mjs wait` waits until jsDelivr lists every file, and `smoke-cdn.mjs`
loads the elements from the real jsDelivr URLs in a browser.

```sh
git switch --detach pcs-v<version> && npm ci --include=dev &&
  node peruncs/scripts/cdn-release.mjs wait && node peruncs/scripts/smoke-cdn.mjs
git switch -
```
