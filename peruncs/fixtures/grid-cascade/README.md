# Grid cascade fixtures

These standalone HTML fixtures model every supported shell for `wa-pcs-data-grid` style delivery:

- `standard.html`: Standard Core / Pages shell with `themes/default.css` + `webawesome.css`.
- `storefront.html`: Storefront shell with `themes/default.css` + `utilities.css` only.
- `admin-before.html`: Admin before grid cutover, with Core styles wrapped in `layer(webawesome)`.
- `admin-after.html`: Admin after grid cutover, with Core top-level layers before the application layers
  `layout`, `components`, `utils`, `app`, `theme`.

Each fixture includes table and card grids, `wa-stack`, `wa-gap-*`, `wa-visually-hidden`, an application-layer
override (`.app-override`), Core controls outside the grid (`wa-button`, `wa-input`) and an unrelated plain table.

Run the acceptance check against a built `dist-cdn` directory:

```sh
node peruncs/scripts/check-grid-cascade.mjs
```

The check serves the fixtures and `/dist-cdn/` on `127.0.0.1` with Playwright Chromium. It passes when Standard,
Storefront and Admin after meet every computed-style check and when Admin before fails the application override and
utility-precedence checks because its wrapped `webawesome` layer puts the adopted grid `wa-base` rules above the
application and utility layers. Use `--dist-dir` to check another built `dist-cdn` directory or `--json` for machine
output.
