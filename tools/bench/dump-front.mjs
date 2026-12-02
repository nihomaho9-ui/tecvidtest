// Write clips through the phone path (48 kHz copy -> worklet, optional DEMAND noise) as 16 kHz f32, for other models.
//   node dump-front.mjs qdat|clean OUTDIR FRONT_JSON
import fs from 'node:fs'; import { execFileSync } from 'node:child_process'; import { applyFront48 } from './front.mjs';
const [ds, out, fj] = process.argv.slice(2); const front = JSON.parse(fj); fs.mkdirSync(out, { recursive: true });
const rd = (f) => { const b = fs.readFileSync(f); return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4).slice(); };
const up48 = (x) => { const u = execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'f32le', '-ar', '16000', '-ac', '1', '-i', '-', '-af', 'aresample=resampler=soxr', '-ar', '48000', '-f', 'f32le', '-'], { input: Buffer.from(x.buffer), maxBuffer: 1 << 30 }); return new Float32Array(u.buffer, u.byteOffset, u.byteLength / 4).slice(); };
const list = ds === 'qdat' ? JSON.parse(fs.readFileSync('/workspace/bench-data/qdat/labels.json')).map((x) => [x.id, null, `/workspace/bench-data/qdat/wav/${x.id}.f32`])
  : fs.readdirSync('/workspace/bench-data/rb/audio').filter((f) => f.endsWith('.f32')).map((f) => [f.slice(0, -4), `/workspace/bench-data/rb/audio48/${f}`, `/workspace/bench-data/rb/audio/${f}`]);
for (const [id, f48, f16] of list) { const o = `${out}/${id}.f32`; if (fs.existsSync(o)) continue; const x = f48 && fs.existsSync(f48) ? rd(f48) : up48(rd(f16)); const y = await applyFront48(x, { mic: 'current', ...front }, id); fs.writeFileSync(o, Buffer.from(y.buffer, y.byteOffset, y.byteLength)); }
console.log('done', ds, list.length);
