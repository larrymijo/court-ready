// Serves dist the way GitHub Pages does: under the build's own path, with the app for every address
// that isn't a file.
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = 8155;
const dist = fileURLToPath(new URL('../dist', import.meta.url));
const base = /src="([^"]*)\/_expo\//.exec(readFileSync(join(dist, 'index.html'), 'utf8'))?.[1] ?? '';
const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.ico': 'image/x-icon', '.webp': 'image/webp', '.ttf': 'font/ttf',
};

const isFile = (path) => existsSync(path) && statSync(path).isFile();

createServer((request, response) => {
  const { pathname } = new URL(request.url, 'http://localhost');
  if (!pathname.startsWith(base)) return response.writeHead(404).end();
  const path = normalize(join(dist, decodeURIComponent(pathname.slice(base.length)) || '/'));
  if (!path.startsWith(dist)) return response.writeHead(404).end();
  if (!isFile(path) && extname(path)) return response.writeHead(404).end();
  const file = isFile(path) ? path : join(dist, 'index.html');
  response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' });
  createReadStream(file).pipe(response);
}).listen(PORT);
