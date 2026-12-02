// Silero VAD v5 (snakers4/silero-vad, MIT) on the 16 kHz stream the recogniser gets. Bench-only.
// Frames judged non-speech (prob < thr, outside hangover/pre-roll) are replaced by zeros; timing is unchanged.
import fs from 'node:fs';
const REPO = process.env.TARTIL_REPO || new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
const MODEL = process.env.SILERO || '/workspace/bench-data/models/silero_vad.onnx';
let ort = null, sess = null;
export async function vadProbs(pcm) {
  if (!sess) { ort = await import(REPO + '/node_modules/onnxruntime-web/dist/ort.wasm.min.mjs'); ort.env.wasm.numThreads = 1; sess = await ort.InferenceSession.create(fs.readFileSync(MODEL)); }
  let state = new ort.Tensor('float32', new Float32Array(2 * 128), [2, 1, 128]); const sr = new ort.Tensor('int64', BigInt64Array.from([16000n]), []);
  const N = 512, C = 64; const ctx = new Float32Array(C); const probs = []; const t0 = performance.now();
  for (let i = 0; i + N <= pcm.length; i += N) {
    const inp = new Float32Array(C + N); inp.set(ctx, 0); inp.set(pcm.subarray(i, i + N), C);
    const r = await sess.run({ input: new ort.Tensor('float32', inp, [1, C + N]), state, sr });
    probs.push(r.output.data[0]); state = r.stateN; ctx.set(pcm.subarray(i + N - C, i + N));
  }
  return { probs, ms: performance.now() - t0 };
}
export async function vadGate(pcm, { thr = 0.5, hang = 0.6, pre = 0.2 } = {}) {
  const { probs, ms } = await vadProbs(pcm); const N = 512; const hf = Math.ceil((hang * 16000) / N), pf = Math.ceil((pre * 16000) / N);
  const keep = new Uint8Array(probs.length);
  for (let i = 0; i < probs.length; i++) if (probs[i] >= thr) for (let j = Math.max(0, i - pf); j <= Math.min(probs.length - 1, i + hf); j++) keep[j] = 1;
  const out = pcm.slice(); for (let i = 0; i < probs.length; i++) if (!keep[i]) out.fill(0, i * N, (i + 1) * N);
  return { pcm: out, ms, kept: keep.reduce((a, b) => a + b, 0) / Math.max(1, keep.length) };
}
