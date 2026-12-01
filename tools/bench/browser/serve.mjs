// static server with COOP/COEP (cross-origin isolation, needed for SharedArrayBuffer = multi-threaded WASM). ISO=0 turns it off.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const HERE = path.dirname(new URL(import.meta.url).pathname); const ROOT = process.env.ROOT || path.resolve(HERE, '../../..'); const PORT = +process.env.PORT || 8765; const ISO = process.env.ISO !== '0';
const MAP = { '/bench.html': path.join(HERE, 'bench.html'), '/bench.mjs': path.join(HERE, 'bench.mjs') };
const TYPES = { '.mjs': 'text/javascript', '.js': 'text/javascript', '.wasm': 'application/wasm', '.html': 'text/html', '.onnx': 'application/octet-stream', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain' };
http.createServer((q, r) => { const u = decodeURIComponent(new URL(q.url, 'http://x').pathname); let f = MAP[u] || path.join(ROOT, u); if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!f.startsWith(ROOT) && !MAP[u] || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  const h = { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }; if (ISO) { h['Cross-Origin-Opener-Policy'] = 'same-origin'; h['Cross-Origin-Embedder-Policy'] = 'require-corp'; }
  r.writeHead(200, h); fs.createReadStream(f).pipe(r); }).listen(PORT, () => console.log('serving', PORT, 'isolated', ISO));
