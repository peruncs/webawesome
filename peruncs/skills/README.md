# PerunCS skill sources

This directory owns the fork's Agent Skill sources. `peruncs/scripts/stage-release.mjs` consumes them when it stages a
release and validates the result with `--check`.

## Files

- `choosing-components.md` — fork-owned component selection guide. It is seeded from Core's
  `packages/webawesome/scripts/agent-skill/choosing-components.md` with every Pro row and Pro-only section removed,
  plus the seven `wa-pcs-*` additions. Every cited `<wa-*>` tag and attribute is validated against the built Core and
  PerunCS manifests.
- `templates/webawesome/SKILL.md` — main skill template for the staged `skills/webawesome/SKILL.md`.
- `templates/webawesome-design/SKILL.md` — design skill template for the staged `skills/webawesome-design/SKILL.md`.
- `README.md` — this file. Its two reference sections list the exact top-level entries expected in each staged
  `references/` directory; `stage-release.mjs --check` fails when the trees drift.

Placeholders such as `{{version}}`, `{{upstreamTag}}` and `{{cdnRoot}}` in the two templates are filled from
`peruncs/release.json` during staging. An unknown placeholder or a release version written by hand stops the staging.
Core component references, utilities, tokens and design references come from the upstream build output; only
`choosing-components.md` and the two `SKILL.md` files are fork-owned.

## Expected staged references trees

The lists below are the blocking contract for `stage-release.mjs --check`. Update this file whenever upstream adds or
removes a top-level reference entry.

## webawesome references

- choosing-components.md
- components
- customizing.md
- form-controls.md
- frameworks
- installation.md
- localization.md
- support.md
- themes.md
- tokens
- usage.md
- utilities

## webawesome-design references

- composition.md
- getting-started.md
- layouts-inpage.md
- layouts-page.md
- patterns.md
- principles.md
- theming.md
- your-design-system.md

## Maintenance and retirement

- Keep additions described in `choosing-components.md` and the component reference list in step with
  `peruncs/release.json` `components`. `stage-release.mjs --check` rejects tags that are missing from the manifests or
  attributes that do not exist.
- When a Core release adds an equivalent component, retire the PerunCS element: remove its directory and helpers, remove
  its rows from `choosing-components.md`, regenerate manifests, SSR and React outputs, and verify no stale imports or
  references remain.
- Never copy Pro content, an application's private assets or internal endpoints into this directory. Staged skills, `llms.txt`
  and Pages output must contain no Pro or Cloudsmith authentication instructions.
- Keep each `SKILL.md` under 500 lines and 24 KiB, each reference under 100 KiB, and every line under 2,000 characters.
  Use relative links only to files that exist in the staged `references/` tree; link to files, never directories; do not
  use backslash-escaped markdown.
