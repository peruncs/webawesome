// The local HTTP server of the checks and of serve-cdn.mjs: folders under URL prefixes, and pages made in memory.
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

const MIME = {
  '.css': 'text/css; charset=utf-8',
  '.gif': 'image/gif',
  '.html': 'text/html; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

/**
 * The file below `folder` that `relative` names, or null when there is none or it would leave the folder, also through
 * a symbolic link.
 */
function fileIn(folder, relative) {
  try {
    const root = realpathSync(folder);
    const file = realpathSync(path.resolve(root, relative));
    return file.startsWith(`${root}${path.sep}`) && statSync(file).isFile() ? file : null;
  } catch {
    return null;
  }
}

/**
 * Serves on 127.0.0.1 and resolves to `{ url, close }`. `folders` maps URL prefixes such as `/dist-cdn/` to folders;
 * `page(pathname)` returns the HTML of a path, or undefined. `gzip` compresses each file, so transfer sizes compare with a
 * CDN's. Every response allows any origin, since module scripts from another origin need CORS. `cache` lets the browser
 * keep files as jsDelivr does, so a stylesheet that several others import loads once; without it nothing is cached, so
 * a rebuild always shows.
 */
export async function serve({ folders = {}, page = () => undefined, gzip = false, port = 0, cache = false }) {
  const headers = {
    'access-control-allow-origin': '*',
    'cache-control': cache ? 'public, max-age=31536000, immutable' : 'no-store',
  };
  const server = createServer((request, response) => {
    try {
      respond(request, response);
    } catch (error) {
      // A malformed address, or a file that went away while it was read, fails this request and not the server.
      if (!response.headersSent) response.writeHead(error instanceof URIError ? 400 : 500, headers);
      response.end();
    }
  });
  const respond = (request, response) => {
    const pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://local').pathname);
    const html = page(pathname);
    if (html !== undefined) {
      response.writeHead(200, { ...headers, 'content-type': MIME['.html'] }).end(html);
      return;
    }
    const prefix = Object.keys(folders).find(candidate => pathname.startsWith(candidate));
    const file = prefix && fileIn(folders[prefix], pathname.slice(prefix.length));
    if (!file) {
      // A browser asks for an icon by itself; a missing one is no error of the page.
      response.writeHead(pathname === '/favicon.ico' ? 204 : 404, headers).end();
      return;
    }
    const type = MIME[path.extname(file)] ?? 'application/octet-stream';
    const body = readFileSync(file);
    response
      .writeHead(200, { ...headers, 'content-type': type, ...(gzip ? { 'content-encoding': 'gzip' } : {}) })
      .end(gzip ? gzipSync(body) : body);
  };
  await new Promise((resolve, reject) => server.once('error', reject).listen(port, '127.0.0.1', resolve));

  return {
    url: `http://127.0.0.1:${server.address().port}`,
    close: () => {
      server.closeAllConnections();
      return new Promise(resolve => server.close(resolve));
    },
  };
}

/** Serves one folder at the root, compressed and cached like a CDN; `cache: false` for a build that changes. */
export const serveFolder = (folder, { port = 0, cache = true } = {}) =>
  serve({ folders: { '/': folder }, gzip: true, port, cache });
