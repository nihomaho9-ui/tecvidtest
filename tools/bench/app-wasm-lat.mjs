// The current app engine (@tilawa/core 0.4 + public/model.onnx on onnxruntime-web WASM, 1 thread): same clips as v2-wasm-lat.
import fs from 'node:fs';
const { makeSession, runClip } = await import('../recitation-bench/engine.mjs');
const N = +(process.argv[2] || 20); let t0 = performance.now(); const sess = await makeSession({ slipHead: false, app: true }); const load = performance.now() - t0;
const files = fs.readdirSync('/workspace/bench-data/rb/audio').filter((f) => f.endsWith('.f32')).sort().filter((_, i) => i % 23 === 0).slice(0, N);
let wall = 0, dur = 0;
for (const f of files) { const b = fs.readFileSync('/workspace/bench-data/rb/audio/' + f); const pcm = new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4).slice(); const [, s, a] = f.slice(0, -4).split('-').map(Number);
  t0 = performance.now(); await runClip(sess, pcm, { surah: s, ayah: a, ayahEnd: a }, true); wall += performance.now() - t0; dur += pcm.length / 16000; }
const hwm = +fs.readFileSync('/proc/self/status', 'utf8').match(/VmHWM:\s+(\d+)/)[1] / 1e6;
console.log(JSON.stringify({ engine: 'app-0.4', clips: files.length, audio_s: +dur.toFixed(1), load_ms: Math.round(load), xRealtime: +(dur / (wall / 1000)).toFixed(1), ms_per_audio_s: +(wall / dur).toFixed(1), peak_GB: +hwm.toFixed(2) }));
