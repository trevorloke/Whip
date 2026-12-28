// A tiny static server for the UI tests and for playing locally (ARCH §13.4): rooted at the repository root so
// the game loads at http://127.0.0.1:<port>/allpol/. /allpol/api/* answers 404, which puts the game in desk mode.
// Usage: node tests/ui/serve.mjs [port]   (or import { serve } and call serve(0) for a free port)
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('../../..', import.meta.url)));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.md': 'text/markdown; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.webp': 'image/webp', '.avif': 'image/avif', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };

/** over: a folder whose files answer for allpol/ before the checkout's own (the release build laid over the site). */
export function serve(port = 0, host = '127.0.0.1', { over = null } = {}) {
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://x');
      let path = decodeURIComponent(url.pathname);
      if (path.startsWith('/allpol/api/')) { res.writeHead(404, { 'content-type': 'application/json' }); res.end('{"error":"no server in tests"}'); return; }
      if (path.endsWith('/')) path += 'index.html';
      let file = normalize(join(ROOT, path));
      if (!file.startsWith(ROOT + sep) && file !== ROOT) { res.writeHead(403); res.end(); return; }
      const laid = over && file.startsWith(join(ROOT, 'allpol') + sep) ? join(over, file.slice(join(ROOT, 'allpol').length)) : null;
      if (laid && (await stat(laid).catch(() => null))?.isFile()) file = laid;
      const st = await stat(file).catch(() => null);
      if (!st || !st.isFile()) { res.writeHead(404, { 'content-type': 'text/plain' }); res.end('not found'); return; }
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': TYPES[extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(body);
    } catch (e) { res.writeHead(500); res.end(String(e.message)); }
  });
  return new Promise((ok) => server.listen(port, host, () => ok({ server, port: server.address().port, url: `http://${host}:${server.address().port}/allpol/`, close: () => new Promise((r) => server.close(r)) })));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const s = await serve(+(process.argv[2] || 8790));
  console.log(`AllPol at ${s.url}  (desk mode: /allpol/api/ is not served)`);
}
