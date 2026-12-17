// Serves the finished build on this computer only, with the live log feed next to it, and opens it in the default browser.
import http from 'node:http'; import { createReadStream, statSync, existsSync } from 'node:fs'; import { resolve, extname, sep, dirname } from 'node:path'; import { exec } from 'node:child_process'; import { fileURLToPath } from 'node:url'; import { handle } from './server/api.mjs';
const root = resolve(dirname(fileURLToPath(import.meta.url)), 'dist'), port = +process.env.PORT || 5202, url = `http://localhost:${port}/`;
const type = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2' };
const show = () => { if (!process.argv.includes('--quiet')) exec(`start "" "${url}"`); };
if (!existsSync(root)) { console.log('\n  There is no finished build yet. Run: npm run build\n'); process.exit(1); }
http.createServer((q, r) => {
  if (q.url.startsWith('/api/')) { if (!handle(q, r)) r.writeHead(404).end(); return; }
  let f; try { const p = decodeURIComponent(new URL(q.url, url).pathname); f = resolve(root, '.' + (p === '/' ? '/index.html' : p)); if (!f.startsWith(root + sep)) throw 0; const s = statSync(f); if (!s.isFile()) throw 0; r.writeHead(200, { 'content-type': type[extname(f)] || 'application/octet-stream', 'content-length': s.size, 'cache-control': 'no-cache' }); createReadStream(f).pipe(r); } catch { r.writeHead(404).end('Not found'); }
}).on('error', e => { if (e.code === 'EADDRINUSE') { show(); setTimeout(() => process.exit(), 800); } else throw e; }).listen(port, '127.0.0.1', () => { console.log('\n  Night Shift is running at ' + url + '\n  Keep this window open while you use it. Close it when you are done.\n'); show(); });
