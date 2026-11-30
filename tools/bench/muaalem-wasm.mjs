// onnxruntime-web (WASM, the browser runtime) in Node: muaalem int8 latency per clip + memory. node wasm.mjs MODEL THREADS
import fs from 'node:fs';
const ort = await import('/workspace/repos/tecvidtest/node_modules/onnxruntime-web/dist/ort.wasm.min.mjs');
const [model, th = '1'] = process.argv.slice(2); ort.env.wasm.numThreads = +th;
const D = '/workspace/bench-data/muaalem/feats'; const meta = JSON.parse(fs.readFileSync(D + '/meta.json'));
let t0 = performance.now();
const s = await ort.InferenceSession.create(fs.readFileSync(model), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
const load = performance.now() - t0; const out = { model, threads: +th, load_ms: Math.round(load), clips: [] };
for (const m of meta) {
  const b = fs.readFileSync(`${D}/${m.id}.f32`); const x = new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4).slice();
  const feeds = { input_features: new ort.Tensor('float32', x, [1, m.T, 160]) };
  const runs = [];
  for (let k = 0; k < 2; k++) { t0 = performance.now(); await s.run(feeds); runs.push(performance.now() - t0); }
  out.clips.push({ id: m.id, dur: m.dur, ms: runs.map(Math.round), rtf: +(Math.min(...runs) / 1000 / m.dur).toFixed(3) });
}
out.peak_GB = +(+fs.readFileSync('/proc/self/status','utf8').match(/VmHWM:\s+(\d+)/)[1] / 1e6).toFixed(2);
console.log(JSON.stringify(out));
