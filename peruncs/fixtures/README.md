# PerunCS fork fixtures

## Hydration fixtures (`hydration/`)

Each `<slug>.html` + `<slug>.mjs` pair is run by `node peruncs/scripts/check-hydration.mjs`:

1. The HTML file (a fragment or a full document) is server-rendered with the fork's
   `dist/ssr/render-string.js` and `dist/ssr/all.js`. The output must contain custom-element shadow markup.
2. The page and the staged `dist-cdn/` tree are served from `127.0.0.1` with only
   `webawesome.ssr-loader.js` loaded.
3. Playwright (Chromium) opens the page, fails on hydration errors, page errors, console errors, failed requests or
   HTTP errors, and waits for the custom elements and their updates.
4. The paired module's `verify(page, { stage })` runs twice: `stage: 'initial'` on first load, then `stage: 'reload'`
   after a page reload. Each stage checks initial state and one user interaction with exactly one effect.

Fixtures must be self-contained and must not use external network resources.

## Local mock upload server

`peruncs/fixtures/upload-server.mjs` is a Node built-ins-only HTTP server for manual checks and fixtures of
`wa-pcs-file-upload`:

```sh
node peruncs/fixtures/upload-server.mjs          # prints a 127.0.0.1 URL (random port)
node peruncs/fixtures/upload-server.mjs --port 8787
```

Endpoints (all accept `?delay=<ms>`):

- `POST /upload` — multipart upload; responds with `{ ok, bytes, sha256, fields, files }`.
- `PUT /put` — raw byte upload; responds with `{ ok, bytes, sha256, contentType }`.
- `ANY /status/<code>` — responds with that HTTP status and a JSON error body.
- `ANY /drop` — destroys the socket before responding (network failure).
- `OPTIONS *` — CORS preflight response for manual browser demos.

As a module: `import { startUploadServer } from './upload-server.mjs'; const server = await startUploadServer();` returns
`{ url, close }`.

The Pages demo for `wa-pcs-file-upload` uses a simulated `transport` instead of this server, so no process is needed to
view the documentation site.
