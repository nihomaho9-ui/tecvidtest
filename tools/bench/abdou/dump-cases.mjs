// node dump-cases.mjs OUTDIR FRONT_JSON  -- the rb mini cases through the same front end as the bench workers, 16 kHz f32
import fs from 'node:fs'; import { assemble } from '/workspace/repos/tecvidtest/tools/recitation-bench/clip.mjs'; import { frontEnd } from '/workspace/repos/tecvidtest/tools/bench/front.mjs';
const [out, fj] = process.argv.slice(2); const front = fj ? JSON.parse(fj) : undefined; fs.mkdirSync(out, { recursive: true }); process.chdir('/workspace/bench-data/rb');
const cases = JSON.parse(fs.readFileSync('cases.json'));
const ids = new Set(); for (const f of fs.readdirSync('res/cur')) for (const l of fs.readFileSync('res/cur/' + f, 'utf8').split('\n')) if (l) ids.add(JSON.parse(l).id);
const list = [];
for (const c of cases) { if (!ids.has(c.id)) continue; const o = `${out}/${c.id}.f32`; list.push({ id: c.id }); if (fs.existsSync(o)) continue; let y; try { y = await frontEnd(c, front, assemble); } catch { list.pop(); continue; } fs.writeFileSync(o, Buffer.from(y.buffer, y.byteOffset, y.byteLength)); }
fs.writeFileSync(out + '/list.json', JSON.stringify(list)); console.log('done', list.length);
