// RNNoise (xiph, BSD-3) via @shiguredo/rnnoise-wasm (Apache-2.0), 48 kHz, 480-sample frames. Bench-only (not shipped).
const MOD = process.env.RNNOISE_MOD || '/workspace/tools-node/node_modules/@shiguredo/rnnoise-wasm/dist/rnnoise.js';
let rn = null;
export async function denoise48k(x) {
  if (!rn) { globalThis.window ??= globalThis; const { Rnnoise } = await import(MOD); rn = await Rnnoise.load(); }
  const st = rn.createDenoiseState(); const N = rn.frameSize; const out = new Float32Array(x.length); const fr = new Float32Array(N);
  for (let i = 0; i + N <= x.length; i += N) { for (let j = 0; j < N; j++) fr[j] = x[i + j] * 32768; st.processFrame(fr); for (let j = 0; j < N; j++) out[i + j] = fr[j] / 32768; }
  st.destroy(); return out;
}
