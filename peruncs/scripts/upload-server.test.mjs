// Node loopback tests for the local upload server fixture.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { startUploadServer } from '../fixtures/upload-server.mjs';

const sha256 = buffer => createHash('sha256').update(buffer).digest('hex');

async function withServer(fn) {
  const server = await startUploadServer();
  try {
    return await fn(server);
  } finally {
    await server.close();
  }
}

test('POST /upload stores multipart fields before the file and reports exact bytes', async () => {
  await withServer(async ({ url, requests }) => {
    const fileBytes = Buffer.from([0, 1, 2, 250, 255, ...Buffer.from('payload')]);
    const form = new FormData();
    form.append('folder', 'docs');
    form.append('tag', 'v1');
    form.append('attachment', new Blob([fileBytes], { type: 'application/octet-stream' }), 'sample.bin');
    const response = await fetch(`${url}/upload`, { method: 'POST', body: form });
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.ok, true);
    assert.equal(payload.fields.folder, 'docs');
    assert.equal(payload.fields.tag, 'v1');
    assert.deepEqual(
      payload.files.map(file => file.name),
      ['attachment'],
    );
    assert.equal(payload.files[0].filename, 'sample.bin');
    assert.equal(payload.files[0].size, fileBytes.length);
    assert.equal(payload.files[0].sha256, sha256(fileBytes));
    assert.equal(payload.files[0].contentType, 'application/octet-stream');
    assert.deepEqual(requests, ['POST /upload']);
  });
});

test('PUT /put preserves raw bytes, digest and content type', async () => {
  await withServer(async ({ url, requests }) => {
    const body = Buffer.from('raw-upload-bytes\n');
    const response = await fetch(`${url}/put`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/x-custom-type' },
      body,
    });
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.bytes, body.length);
    assert.equal(payload.sha256, sha256(body));
    assert.equal(payload.contentType, 'application/x-custom-type');
    assert.deepEqual(requests, ['PUT /put']);
  });
});

test('status endpoints report 403, 429 with Retry-After and 500', async () => {
  await withServer(async ({ url }) => {
    for (const status of [403, 500]) {
      const response = await fetch(`${url}/status/${status}`);
      assert.equal(response.status, status);
      const payload = await response.json();
      assert.equal(payload.ok, false);
      assert.equal(payload.status, status);
    }

    const limited = await fetch(`${url}/status/429`);
    assert.equal(limited.status, 429);
    assert.equal(limited.headers.get('retry-after'), '1');
    const limitedPayload = await limited.json();
    assert.equal(limitedPayload.error, 'Simulated 429');

    const forced = await fetch(`${url}/upload?status=503`, { method: 'POST', body: 'ignored' });
    assert.equal(forced.status, 503);
    assert.equal((await forced.json()).status, 503);
  });
});

test('socket loss and delayed responses are observable to clients', async () => {
  await withServer(async ({ url, requests }) => {
    await assert.rejects(
      fetch(`${url}/drop`, { method: 'POST', body: 'drop me' }),
      error => error instanceof TypeError || /fetch failed|socket|ECONNRESET/i.test(String(error)),
    );

    const started = Date.now();
    const response = await fetch(`${url}/upload?delay=120`, {
      method: 'POST',
      body: new FormData(),
    });
    const elapsed = Date.now() - started;
    assert.equal(response.status, 200);
    assert.ok(elapsed >= 100, `expected delayed response, got ${elapsed}ms`);
    assert.ok(requests.includes('POST /upload?delay=120'));
  });
});

test('OPTIONS returns CORS headers and a later request can retry successfully', async () => {
  await withServer(async ({ url, requests }) => {
    const options = await fetch(`${url}/upload`, { method: 'OPTIONS' });
    assert.equal(options.status, 204);
    assert.equal(options.headers.get('access-control-allow-origin'), '*');
    assert.equal(options.headers.get('access-control-allow-methods'), 'GET, POST, PUT, OPTIONS');

    const failed = await fetch(`${url}/upload?status=429`, { method: 'POST', body: new FormData() });
    assert.equal(failed.status, 429);
    const retryForm = new FormData();
    retryForm.append('file', new Blob(['retry-body'], { type: 'text/plain' }), 'retry.txt');
    const retried = await fetch(`${url}/upload`, { method: 'POST', body: retryForm });
    assert.equal(retried.status, 200);
    const payload = await retried.json();
    assert.equal(payload.files[0].filename, 'retry.txt');
    assert.equal(payload.files[0].size, 'retry-body'.length);
    assert.deepEqual(requests, ['OPTIONS /upload', 'POST /upload?status=429', 'POST /upload']);
  });
});
