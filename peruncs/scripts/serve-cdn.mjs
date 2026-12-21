// Serves a built `dist-cdn` with CORS, so an application can load it as its CDN root before a release.
import process from 'node:process';
import { parseArgs } from 'node:util';
import { runMain } from './cli.mjs';
import { serveFolder } from './static-server.mjs';

await runMain(import.meta.url, async argv => {
  const { values } = parseArgs({ args: argv, options: { dir: { type: 'string' }, port: { type: 'string' } } });

  if (!values.dir) {
    throw new Error('Usage: serve-cdn.mjs --dir DIST_CDN [--port PORT]');
  }

  const server = await serveFolder(values.dir, { port: Number(values.port ?? 8787), cache: false });
  console.log(`CDN root: ${server.url}`);
  process.once('SIGINT', () => server.close().then(() => process.exit(0)));
  process.once('SIGTERM', () => server.close().then(() => process.exit(0)));
});
