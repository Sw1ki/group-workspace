import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
export const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
export function createStaticServer(directory = root) {
  const mime = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.json':'application/json; charset=utf-8'};
  return createServer(async (request, response) => {
    try {
      const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
      const file = path.resolve(directory, '.' + (pathname === '/' ? '/index.html' : pathname));
      const relative = path.relative(directory, file);
      if (relative.startsWith('..') || path.isAbsolute(relative) || relative.split(/[\\/]/).some(segment => segment.startsWith('.'))) { response.writeHead(403).end('Forbidden'); return; }
      const bytes = await readFile(file); response.writeHead(200, {'content-type': mime[path.extname(file)] || 'application/octet-stream','cache-control':'no-store'}); response.end(request.method === 'HEAD' ? undefined : bytes);
    } catch (_) { response.writeHead(404, {'content-type':'text/plain; charset=utf-8'}).end('Not found'); }
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const port = Number(process.env.PORT || 4173);
  const server = createStaticServer();
  server.on('error', error => { console.error(`Could not start preview: ${error.message}`); process.exitCode = 1; });
  server.listen(port, '127.0.0.1', () => console.log(`Lucky Drop: http://127.0.0.1:${server.address().port}`));
}
