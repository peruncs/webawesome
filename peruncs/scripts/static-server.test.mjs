import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { serve } from './static-server.mjs';

test('the static server serves files and pages, and answers bad requests without stopping', async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'pcs-serve-'));
  mkdirSync(path.join(dir, 'site'));
  writeFileSync(path.join(dir, 'site/a.js'), 'export {};');
  writeFileSync(path.join(dir, 'secret.txt'), 'outside');
  symlinkSync(path.join(dir, 'secret.txt'), path.join(dir, 'site/link.txt'));
  const server = await serve({
    folders: { '/s/': path.join(dir, 'site') },
    page: p => (p === '/' ? '<p>hi' : undefined),
  });
  // fetch() normalizes `..`, so the raw paths go as they are written.
  const status = async pathname => (await fetch(`${server.url}${pathname}`)).status;
  try {
    const file = await fetch(`${server.url}/s/a.js`);
    assert.equal(file.status, 200);
    assert.equal(file.headers.get('content-type'), 'text/javascript; charset=utf-8');
    assert.equal(file.headers.get('access-control-allow-origin'), '*');
    assert.equal(await (await fetch(`${server.url}/`)).text(), '<p>hi');
    assert.equal(await status('/s/missing.js'), 404);
    assert.equal(await status('/s/%2e%2e/secret.txt'), 404);
    assert.equal(await status('/s/link.txt'), 404);
    assert.equal(await status('/s/%E0%A4%A'), 400);
    assert.equal(await status('/favicon.ico'), 204);
    assert.equal(await status('/s/a.js'), 200);
  } finally {
    await server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
