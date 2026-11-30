// Zipformer log-probs (25 Hz x 251) + encoder rows (512-d) for a 16 kHz clip, fed exactly like the app (0.48 s chunks).
import fs from 'node:fs';
const REPO = process.env.TARTIL_REPO || new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
const ort = await import(REPO + '/node_modules/onnxruntime-web/dist/ort.wasm.min.mjs');
const core = await import(REPO + '/node_modules/@tilawa/core/dist/index.js');
ort.env.wasm.numThreads = 1;
let runner = null;
export { core };
export async function logprobs(pcm) {
  if (!runner) runner = await core.ZipformerRunner.create(ort, fs.readFileSync(REPO + '/public/model.onnx'), core.DEFAULT_ZIPFORMER_IO);
  runner.reset();
  const fb = new core.KaldiFbank(); const L = [], E = []; let n = 0;
  const push = async (fr) => { if (!fr.length) return; const r = await runner.accept(fr); if (r.frames) { L.push(r.logProbs.slice(0, r.frames * 251)); n += r.frames; } if (r.encoder && r.encoderFrames) E.push(r.encoder.slice(0, r.encoderFrames * 512)); };
  const t0 = performance.now();
  for (let i = 0; i < pcm.length; i += 7680) await push(fb.acceptWaveform(pcm.subarray(i, i + 7680)));
  await push(fb.acceptWaveform(new Float32Array(24000))); await push(fb.inputFinished());
  const ms = performance.now() - t0;
  const cat = (A) => { const t = A.reduce((s, a) => s + a.length, 0); const o = new Float32Array(t); let k = 0; for (const a of A) { o.set(a, k); k += a.length; } return o; };
  const enc = cat(E);
  return { lp: cat(L), T: n, enc: enc.length === n * 512 ? enc : null, ms };
}
