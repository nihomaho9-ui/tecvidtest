// Streaming-chunk throughput of the app model and the v2 lite listener in onnxruntime-web, by thread count / EP.
import * as ort from '/node_modules/onnxruntime-web/dist/ort.all.min.mjs';
ort.env.wasm.wasmPaths = '/node_modules/onnxruntime-web/dist/';
const q = new URLSearchParams(location.search); const threads = +(q.get('t') || 1); const ep = q.get('ep') || 'wasm'; const N = +(q.get('n') || 40);
ort.env.wasm.numThreads = threads;
async function run(path) {
  const buf = new Uint8Array(await (await fetch(path)).arrayBuffer());
  const s = await ort.InferenceSession.create(buf, { executionProviders: [ep], graphOptimizationLevel: 'all' });
  const meta = s.inputMetadata ?? s.inputNames.map((n) => ({ name: n }));
  const feeds = {};
  for (const m of (Array.isArray(meta) ? meta : Object.values(meta))) {
    const dims = (m.shape || [1]).map((d) => (typeof d === 'number' && d > 0 ? d : 1)); const n = dims.reduce((a, b) => a * b, 1);
    feeds[m.name] = m.type === 'int64' ? new ort.Tensor('int64', new BigInt64Array(n), dims) : new ort.Tensor('float32', m.name === 'x' ? Float32Array.from({ length: n }, () => Math.random() * 4 - 8) : new Float32Array(n), dims);
  }
  const times = [];
  for (let i = 0; i < N + 3; i++) { const t0 = performance.now(); const out = await s.run(feeds); const dt = performance.now() - t0; if (i >= 3) times.push(dt);
    for (const k of Object.keys(feeds)) { const o = out['new_' + k]; if (o) feeds[k] = o; } }
  times.sort((a, b) => a - b); return { med: times[times.length >> 1], mean: times.reduce((a, b) => a + b, 0) / times.length };
}
const res = { threads, ep, isolated: crossOriginIsolated, hw: navigator.hardwareConcurrency };
const which = (q.get('m') || 'app,v2').split(','); try { if (which.includes('app')) res.app = await run('/public/model.onnx'); if (which.includes('v2')) res.v2 = await run('/public/tilawa-v2/lite/model.onnx'); } catch (e) { res.err = String(e); }
document.title = 'done'; window.RESULT = res;
