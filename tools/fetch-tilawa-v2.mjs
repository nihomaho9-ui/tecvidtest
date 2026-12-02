// Download the Tilawa v2 lite listener (CC BY 4.0) and ref-v3.json (MIT) into public/tilawa-v2/, sha256-checked.
// Not committed (24.7 MB + 8.5 MB). Source: https://tilawa.dev/v2/ (hashes from @tilawa/core 2.0.0 models-v2.json).
import fs from 'node:fs'; import crypto from 'node:crypto';
const BASE = 'https://tilawa.dev/v2/'; const OUT = new URL('../public/tilawa-v2/', import.meta.url).pathname;
const FILES = [
  ['models/tilawa-v2-lite-c16-l128-int8/1/model.onnx', 'lite/model.onnx', '46a9eb19dd20174dd7236364202f98d6f35027c6aba9e1c550d4ad69f34557af'],
  ['models/tilawa-v2-lite-c16-l128-int8/1/manifest.json', 'lite/manifest.json', '59d3cf7b005014bdac542a1400dff68a2130b8722b3c6ab2c1fe2f569d220046'],
  ['reference/ref-v3.json', 'ref-v3.json', 'e99a307aec4fd5d5d5bf8f3ad0d9dcb7f6f92c92f3e98c56a0ece874482d1c37'],
];
for (const [src, dst, sha] of FILES) {
  const p = OUT + dst; fs.mkdirSync(p.slice(0, p.lastIndexOf('/')), { recursive: true });
  const have = fs.existsSync(p) && crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex') === sha;
  if (have) { console.log('ok', dst); continue; }
  const r = await fetch(BASE + src); if (!r.ok) throw new Error(`${src}: HTTP ${r.status}`);
  const b = Buffer.from(await r.arrayBuffer()); const h = crypto.createHash('sha256').update(b).digest('hex');
  if (h !== sha) throw new Error(`${src}: sha256 ${h} != ${sha}`);
  fs.writeFileSync(p, b); console.log('fetched', dst, b.length);
}
