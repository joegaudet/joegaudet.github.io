// A small static server for the repo root, like GitHub Pages. Port: PORT or 4173.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createGzip } from 'node:zlib';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.xml': 'application/xml', '.txt': 'text/plain',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json',
};

createServer((req, res) => {
  let path;
  try {
    path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
  } catch {
    return res.writeHead(400).end('Bad request');
  }
  // GitHub Pages does not publish dot folders or Jekyll's "_" folders, so do not serve them.
  if (path.split('/').some((part) => part.startsWith('.') || part.startsWith('_'))) {
    return res.writeHead(404).end('Not found');
  }
  let file = join(root, path);
  if (!file.startsWith(root)) return res.writeHead(403).end();
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!existsSync(file)) return res.writeHead(404).end('Not found');
  // Gzip and a 10 minute cache, the same as GitHub Pages.
  const type = types[extname(file)] ?? 'application/octet-stream';
  const gzip = /gzip/.test(req.headers['accept-encoding'] ?? '') && /text|xml|json|svg|javascript/.test(type);
  res.writeHead(200, { 'content-type': type, 'cache-control': 'max-age=600', ...(gzip ? { 'content-encoding': 'gzip' } : {}) });
  const stream = createReadStream(file).on('error', () => res.destroy());
  (gzip ? stream.pipe(createGzip()) : stream).pipe(res);
}).listen(Number(process.env.PORT ?? 4173), '127.0.0.1');
