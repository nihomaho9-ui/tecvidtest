// @tilawa/core 2 engine on onnxruntime-web WASM (the browser runtime), 1 thread, in Node: realtime factor + peak RSS.
//   node v2-wasm-lat.mjs lite|full N
import fs from 'node:fs';
const T2 = process.env.TILAWA2 || '/workspace/research/tilawa/packages/tilawa-core';
const REPO = new URL('../..', import.meta.url).pathname;
const ort = await import(REPO + 'node_modules/onnxruntime-web/dist/ort.wasm.min.mjs'); ort.env.wasm.numThreads = 1;
const core = await import(T2 + '/dist/index.js');
const [tier = 'lite', N = '20'] = process.argv.slice(2); const dir = `/workspace/models/tilawa-v2/${tier}`;
const manifest = JSON.parse(fs.readFileSync(dir + '/manifest.json'));
let t0 = performance.now();
const backend = await core.ortBackend(ort, new Uint8Array(fs.readFileSync(dir + '/model.onnx')), 'onnxruntime-web/wasm', { executionProviders: ['wasm'] });
const reference = core.loadReferenceIndex(JSON.parse(fs.readFileSync(T2 + '/assets/ref-v3.json')));
const engine = core.createEngine({ reference, model: { manifest, backend, supported: manifest.supported } });
const load = performance.now() - t0;
const files = fs.readdirSync('/workspace/bench-data/rb/audio').filter((f) => f.endsWith('.f32')).sort().filter((_, i) => i % 23 === 0).slice(0, +N);
let wall = 0, dur = 0;
for (const f of files) {
  const b = fs.readFileSync('/workspace/bench-data/rb/audio/' + f); const pcm = new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4).slice();
  const [, s, a] = f.slice(0, -4).split('-').map(Number); const S = engine.startMemorization({ surah: s, fromAyah: a, toAyah: a });
  t0 = performance.now(); for (let i = 0; i < pcm.length; i += 7680) await S.pushAudio(pcm.subarray(i, i + 7680), 16000); await S.end(); wall += performance.now() - t0; dur += pcm.length / 16000;
}
const hwm = +fs.readFileSync('/proc/self/status', 'utf8').match(/VmHWM:\s+(\d+)/)[1] / 1e6;
console.log(JSON.stringify({ tier, clips: files.length, audio_s: +dur.toFixed(1), load_ms: Math.round(load), xRealtime: +(dur / (wall / 1000)).toFixed(1), ms_per_audio_s: +(wall / dur).toFixed(1), peak_GB: +hwm.toFixed(2) }));
