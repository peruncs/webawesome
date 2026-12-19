// Local mock HTTP server for wa-pcs-file-upload fixtures and manual checks. Node built-ins only.
//
// Endpoints (all support `?delay=<ms>`):
//   POST /upload   multipart/form-data: returns { ok, bytes, sha256, fields, files: [{ name, filename, contentType, size, sha256 }] }
//   PUT  /put      raw body: returns { ok, bytes, sha256, contentType }
//   ANY  /status/<code>  responds with that HTTP status and a JSON error body
//   ANY  /drop     destroys the socket before responding (network failure)
//   OPTIONS *      204 with permissive CORS headers for manual browser demos
//
// CLI: node peruncs/fixtures/upload-server.mjs [--port 0]
// Module: import { startUploadServer } from './upload-server.mjs'; const server = await startUploadServer();

import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

const MAX_BODY = 64 * 1024 * 1024;
const sha256 = buffer => createHash('sha256').update(buffer).digest('hex');

function readBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    request.on('data', chunk => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new Error('Request body too large'));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on('end', () => resolve(Buffer.concat(chunks)));
    request.on('error', reject);
  });
}

function parseMultipart(body, contentType) {
  const match = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType || '');
  if (!match) return null;
  const boundary = `--${(match[1] || match[2]).trim()}`;
  const text = body.toString('latin1');
  const segments = text.split(boundary).slice(1);
  const fields = {};
  const files = [];

  for (const raw of segments) {
    if (raw.startsWith('--')) continue;
    const clean = raw.replace(/^\r\n/, '').replace(/\r\n$/, '');
    const split = clean.indexOf('\r\n\r\n');
    if (split === -1) continue;
    const headers = clean.slice(0, split);
    const data = Buffer.from(clean.slice(split + 4), 'latin1');
    const disposition = /content-disposition:\s*form-data;([^\r\n]+)/i.exec(headers)?.[1] ?? '';
    const name = /name="([^"]*)"/i.exec(disposition)?.[1] ?? '';
    const filename = /filename="([^"]*)"/i.exec(disposition)?.[1];
    const partType = /content-type:\s*([^\r\n]+)/i.exec(headers)?.[1]?.trim() ?? '';
    if (filename !== undefined) {
      files.push({ name, filename, contentType: partType, size: data.length, sha256: sha256(data) });
    } else if (name) {
      fields[name] = data.toString('utf8');
    }
  }

  return { fields, files };
}

function sendJson(response, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  response.end(body);
}

/**
 * Starts the mock upload server on 127.0.0.1.
 * @param {{ port?: number }} [options]
 * @returns {Promise<{ url: string, port: number, requests: string[], close: () => Promise<void> }>}
 */
export function startUploadServer(options = {}) {
  const requests = [];
  const server = createServer(async (request, response) => {
    const method = (request.method || 'GET').toUpperCase();
    const url = new URL(request.url || '/', 'http://127.0.0.1');
    requests.push(`${method} ${url.pathname}${url.search}`);
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
    };

    if (method === 'OPTIONS') {
      response.writeHead(204, cors);
      response.end();
      return;
    }

    if (url.pathname === '/drop') {
      request.socket.destroy();
      return;
    }

    const delay = Number(url.searchParams.get('delay') || 0);
    if (Number.isFinite(delay) && delay > 0) {
      await new Promise(resolve => setTimeout(resolve, Math.min(delay, 60_000)));
    }

    const statusOverride = /^\/status\/(\d{3})$/.exec(url.pathname);
    if (statusOverride) {
      const status = Number(statusOverride[1]);
      const headers = { ...cors };
      if (status === 429) headers['Retry-After'] = '1';
      sendJson(response, status, { ok: false, error: `Simulated ${status}`, status }, headers);
      return;
    }

    const forcedStatus = Number(url.searchParams.get('status') || 0);
    if (Number.isFinite(forcedStatus) && forcedStatus >= 400 && forcedStatus <= 599) {
      sendJson(response, forcedStatus, { ok: false, error: `Simulated ${forcedStatus}`, status: forcedStatus }, cors);
      return;
    }

    try {
      if (url.pathname === '/upload' && method === 'POST') {
        const body = await readBody(request);
        const contentType = request.headers['content-type'] || '';
        const parsed = parseMultipart(body, contentType);
        sendJson(
          response,
          200,
          {
            ok: true,
            bytes: body.length,
            sha256: sha256(body),
            fields: parsed?.fields ?? {},
            files: parsed?.files ?? [],
          },
          cors,
        );
        return;
      }

      if (url.pathname === '/put' && method === 'PUT') {
        const body = await readBody(request);
        sendJson(
          response,
          200,
          {
            ok: true,
            bytes: body.length,
            sha256: sha256(body),
            contentType: request.headers['content-type'] || '',
          },
          cors,
        );
        return;
      }

      sendJson(response, 404, { ok: false, error: 'Not found' }, cors);
    } catch (error) {
      sendJson(response, 500, { ok: false, error: error instanceof Error ? error.message : String(error) }, cors);
    }
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(options.port ?? 0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      resolve({
        url: `http://127.0.0.1:${port}`,
        port,
        requests,
        close: () =>
          new Promise(done => {
            server.closeAllConnections?.();
            server.close(() => done());
          }),
      });
    });
  });
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  const portIndex = process.argv.indexOf('--port');
  const port = portIndex !== -1 ? Number(process.argv[portIndex + 1]) : 0;
  const { url, close } = await startUploadServer({ port: Number.isFinite(port) ? port : 0 });
  console.log(`Upload server listening on ${url}`);
  const stop = async () => {
    await close();
    process.exit(0);
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
}
