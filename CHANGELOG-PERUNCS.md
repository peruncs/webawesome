# PerunCS Web Awesome changelog

The changes of each PerunCS Web Awesome release, in the style of
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/). A pull request adds what it changes for the users of the
elements under `## Unreleased`. The pull request that sets a release's revision renames that section to
`## <version> - <yyyy-mm-dd>`, and the release workflow publishes it as the release notes. Core's own changes are in
Core's changelog.

## Unreleased

### Fixed

- Rerunning a failed site deployment works: each attempt uploads the site under its own artifact name.

## 3.16.0-pcs.2 - 2026-12-21

Based on Web Awesome Core v3.16.0.

### Changed

- The website and documentation moved to https://peruncs.com/webawesome/. The elements' documentation links, the
  package metadata and the agent skills name that address.

## 3.16.0-pcs.1 - 2026-12-21

Based on Web Awesome Core v3.16.0.

### Fixed

- The documentation site's theme switch now applies the Awesome and Shoelace themes to the page, not only their
  stylesheets.
- The installation examples load `styles/webawesome.css` alone. It already imports the default theme, so linking
  `styles/themes/default.css` as well loaded the theme twice.

## 3.16.0-pcs.0 - 2026-12-21

The first release, based on Web Awesome Core v3.16.0. It adds seven elements and changes nothing in Core.

Publication stopped after the CDN tag was created, so this revision has no GitHub Release. 3.16.0-pcs.1 supersedes it
and is the first complete release.

### Added

- `wa-pcs-combobox`: a searchable single or multiple select over native option elements, with custom filtering, free
  text and option creation.
- `wa-pcs-data-grid`: a responsive table that shows as cards when it is narrow, with row selection, sort events and a
  busy lock.
- `wa-pcs-date-input`: a form field for a date, a date with time or a range of dates, with free typing, a popup
  calendar and quick ranges.
- `wa-pcs-date-picker`: an inline calendar for one day or a range of days, with day, month and year views, locale week
  starts and full keyboard support.
- `wa-pcs-file-input`: a form field for files with a native picker, a drop target and one validation for type, size and
  count.
- `wa-pcs-file-upload`: an upload queue with progress, retry and cancel, a built-in HTTP transport, and hooks for image
  preparation and custom transports.
- `wa-pcs-image-cropper`: an image preview with a crop selection that moves and resizes by pointer, touch or keyboard,
  and optional aspect ratios.
