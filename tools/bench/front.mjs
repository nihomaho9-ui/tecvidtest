// Audio front-end for the benches: what the phone actually feeds the model.
//   front = { mic: 'ffmpeg16' | 'v34' | 'current', noise?: 'PCAFETER'|'STRAFFIC'|'DKITCHEN'|'OOFFICE', snr?: dB,
//             level?: dB (mic gain before the worklet, default 0), ns?: 'rnnoise', vad?: {...} }
// 'ffmpeg16' = the old bench input (16 kHz from ffmpeg, no mic DSP). 'v34' = the mic-worklet.js shipped before
// grokbot/improvements. 'current' = public/mic-worklet.js. Both worklets run unmodified under a stub AudioWorklet scope.
// Noise: DEMAND (Thiemann, Ito, Vincent 2013, CC BY 4.0, zenodo.org/records/1227121), channel 1, 48 kHz.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
const REPO = process.env.TARTIL_REPO || new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
const NOISE_DIR = process.env.BENCH_NOISE || '/workspace/bench-data/demand';

const src = {
  v34: fs.readFileSync(new URL('./fixtures/mic-worklet-v34.js', import.meta.url), 'utf8'),
  current: fs.readFileSync(REPO + '/public/mic-worklet.js', 'utf8'),
};
/** Run a mic-worklet.js source on 48 kHz input in 128-sample render quanta; returns the 16 kHz stream it posts. */
export function runWorklet(which, x, rate = 48000) {
  let Proc = null; const posted = [];
  class AudioWorkletProcessor { constructor() { this.port = { postMessage: (m) => posted.push(m.pcm ?? m), onmessage: null }; } }
  new Function('AudioWorkletProcessor', 'registerProcessor', 'sampleRate', src[which])(AudioWorkletProcessor, (_n, c) => { Proc = c; }, rate);
  const p = new Proc();
  for (let i = 0; i < x.length; i += 128) p.process([[x.subarray(i, i + 128)]]);
  if (p.n > 0) posted.push(p.buf.subarray(0, p.n));
  const n = posted.reduce((a, b) => a + b.length, 0); const out = new Float32Array(n); let o = 0;
  for (const b of posted) { out.set(b, o); o += b.length; }
  return out;
}

const noiseCache = new Map();
export function loadNoise(env) {
  if (noiseCache.has(env)) return noiseCache.get(env);
  const wav = `${NOISE_DIR}/${env}/ch01.wav`;
  if (!fs.existsSync(wav)) execFileSync('unzip', ['-o', '-q', `${NOISE_DIR}/${env}_48k.zip`, `${env}/ch01.wav`, '-d', NOISE_DIR]);
  const b = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', wav, '-ar', '48000', '-ac', '1', '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
  const x = new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4).slice();
  noiseCache.set(env, x); return x;
}
const hash = (s) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
/** RMS of the louder (speech) frames: 20 ms frames within 40 dB of the loudest. */
export function activeRms(x, rate) {
  const f = Math.round(rate * 0.02); const e = [];
  for (let i = 0; i + f <= x.length; i += f) { let s = 0; for (let j = i; j < i + f; j++) s += x[j] * x[j]; e.push(s / f); }
  const mx = Math.max(...e); const act = e.filter((v) => v > mx * 1e-4);
  return Math.sqrt(act.reduce((a, b) => a + b, 0) / Math.max(1, act.length));
}
export function mixNoise(x, rate, env, snr, key) {
  const nz = loadNoise(env); const off = hash(key) % Math.max(1, nz.length - x.length);
  const seg = nz.subarray(off, off + x.length); const ns = Math.sqrt(seg.reduce((a, v) => a + v * v, 0) / seg.length) || 1e-9;
  const g = activeRms(x, rate) / ns / 10 ** (snr / 20); const y = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) y[i] = x[i] + g * seg[i % seg.length];
  return y;
}

/** 48 kHz "air" signal -> the 16 kHz PCM the recogniser gets: [gain] [noise] [rnnoise] mic path [vad]. */
export async function applyFront48(x, front, key) {
  if (front.level) { const g = 10 ** (front.level / 20); x = x.map((v) => v * g); }
  if (front.noise) x = mixNoise(x, 48000, front.noise, front.snr ?? 10, key);
  if (front.ns === 'rnnoise') x = await (await import('./rnnoise.mjs')).denoise48k(x);
  const y = !front.mic || front.mic === 'ffmpeg16' ? ffmpeg16(x) : runWorklet(front.mic, x, 48000);
  return front.vad ? (await (await import('./vad.mjs')).vadGate(y, front.vad)).pcm : y;
}
/** Build the 16 kHz PCM the recogniser sees for a case. `assemble(c, rate)` comes from recitation-bench/clip.mjs. */
export async function frontEnd(c, front, assemble) {
  if (!front || (front.mic ?? 'ffmpeg16') === 'ffmpeg16' && !front.noise && !front.ns && !front.vad && !front.level) return assemble(c);
  return applyFront48(assemble(c, 48000), front, c.id);
}
export function ffmpeg16(x) {
  const b = execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'f32le', '-ar', '48000', '-ac', '1', '-i', '-', '-ar', '16000', '-f', 'f32le', '-'], { input: Buffer.from(x.buffer, x.byteOffset, x.byteLength), maxBuffer: 1 << 30 });
  return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4).slice();
}
