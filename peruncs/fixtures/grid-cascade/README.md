# Grid cascade fixture

`wa-pcs-data-grid` puts its table styles in Core's `wa-base` layer: after Core's table styles and before its
utilities. `grid.html` is one page with table and card grids, `wa-stack`, `wa-gap-*`, `wa-visually-hidden`, an override
in the page's own layers (`app.css`), Core controls outside the grid (`wa-button`, `wa-input`) and an unrelated plain
table. `check-grid-cascade.mjs` loads it once for each way a page can load Core's styles:

- `core`: Core's theme and `webawesome.css`.
- `theme-and-utilities`: Core's theme and `utilities.css` only, so a plain table keeps the browser's own styles.
- `app-layers`: Core imported as it is, with its layers named before the page's own (`app-layers.css`).
- `wrapped-layer`: Core imported into a layer of the page's own (`wrapped-layer.css`). The grid's rules then come
  after the page's layers and Core's utilities, so this case must fail the override and utility checks. It shows that
  the checks can fail.

Run the check against a built `dist-cdn` directory:

```sh
node peruncs/scripts/check-grid-cascade.mjs
```

It serves the fixture and `/dist-cdn/` on `127.0.0.1` and uses Playwright Chromium. Use `--dist-dir` for another
`dist-cdn` directory, `--case` for one case and `--json` for machine output.
