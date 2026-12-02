// Compare the live-mic resampling paths against ffmpeg's 16 kHz output (what the model, the recitation bench and
// all tajwid tuning used). Usage:
//   node tools/resample-bench.mjs tones
//   node tools/resample-bench.mjs asr DIR   # DIR holds EveryAyah mp3s named <Reciter>-SSSAAA.mp3
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { StreamResampler } from '../src/resample.js';

/** The old mic-worklet.js path: one-pole low-pass at 7.4 kHz, then keep every ratio-th sample. */
export function legacyWorklet(x, fs) {
  const ratio = fs / 16000; const lpA = 1 - Math.exp((-2 * Math.PI * 7400) / fs);
  let lp = 0, pos = 0; const out = [];
  if (ratio <= 1.02) return Float32Array.from(x);
  for (let i = 0; i < x.length; i++) { lp += lpA * (x[i] - lp); pos += 1; if (pos + 1e-4 < ratio) continue; pos -= ratio; out.push(lp); }
  return Float32Array.from(out);
}
export function newPath(x, fs, block = 128) {
  const r = new StreamResampler(fs); const parts = []; let n = 0;
  for (let p = 0; p < x.length; p += block) { const y = r.process(x.subarray(p, p + block)); parts.push(y); n += y.length; }
  const out = new Float32Array(n); let o = 0; for (const y of parts) { out.set(y, o); o += y.length; } return out;
}
/** Deterministic white noise high-passed at `cut` Hz (windowed-sinc), scaled to `rms`. */
function hiNoise(n, fs, cut, rms) {
  let seed = 12345; const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296) * 2 - 1;
  const w = Float32Array.from({ length: n }, rnd); const half = 128; const fc = cut / fs; const k = [];
  for (let j = -half; j <= half; j++) { const win = 0.42 + 0.5 * Math.cos(Math.PI * j / half) + 0.08 * Math.cos(2 * Math.PI * j / half); k.push(((j === 0 ? 1 : 0) - (j === 0 ? 2 * fc : Math.sin(2 * Math.PI * fc * j) / (Math.PI * j))) * win); }
  const out = new Float32Array(n); for (let i = 0; i < n; i++) { let a = 0; for (let j = 0; j < k.length; j++) { const t = i + j - half; if (t >= 0 && t < n) a += w[t] * k[j]; } out[i] = a; }
  const r = rmsOf(out); for (let i = 0; i < n; i++) out[i] *= rms / r; return out;
}
const db = (v) => (20 * Math.log10(v + 1e-12)).toFixed(1);
const rmsOf = (y) => Math.sqrt(y.reduce((s, v) => s + v * v, 0) / y.length);

const mode = process.argv[2] || 'tones';
if (mode === 'tones') {
  for (const fs of [48000, 44100]) {
    console.log(`input ${fs} Hz: output level (dB) of a full-scale tone`);
    console.log('  tone Hz   legacy    new');
    for (const f of [1000, 4000, 6000, 7000, 9000, 10000, 12000, 16000, 20000]) {
      const x = Float32Array.from({ length: fs }, (_, i) => Math.sin((2 * Math.PI * f * i) / fs));
      const a = legacyWorklet(x, fs).subarray(2000, -2000), b = newPath(x, fs).subarray(2000, -2000);
      console.log(`  ${String(f).padStart(7)} ${db(rmsOf(a) / Math.SQRT1_2).padStart(8)} ${db(rmsOf(b) / Math.SQRT1_2).padStart(7)}`);
    }
  }
} else if (mode === 'asr') {
  const dir = process.argv[3];
  const { makeSession, runClip } = await import('./recitation-bench/engine.mjs');
  const dec = (f, rate) => { const b = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', f, '-ar', String(rate), '-ac', '1', '-f', 'f32le', '-'], { maxBuffer: 1 << 30 }); return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4).slice(); };
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.mp3')).sort();
  const groups = new Map();
  for (const f of files) { const m = f.match(/^(.*)-(\d{3})(\d{3})\.mp3$/); if (!m) continue; const k = m[1] + ':' + +m[2]; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(dir + '/' + f); }
  const sess = await makeSession({ slipHead: false });
  const tot = {}; const snr = { legacy: [], new: [], legacyHiss: [], newHiss: [] };
  for (const [k, list] of groups) {
    const [rec, s] = k.split(':'); const surah = +s;
    const cat = (arrs) => { const gap = new Float32Array(Math.round(arrs.rate * 0.4)); let n = 0; for (const a of arrs.list) n += a.length + gap.length; const o = new Float32Array(n); let p = 0; for (const a of arrs.list) { o.set(a, p); p += a.length + gap.length; } return o; };
    const ref = cat({ rate: 16000, list: list.map((f) => dec(f, 16000)) });
    const hi = cat({ rate: 48000, list: list.map((f) => dec(f, 48000)) });
    // Room hiss above 8 kHz (fans, electronics, breath), 20 dB under the recitation: inaudible to the model only if
    // the resampler removes it before decimation.
    const hiss = hiNoise(hi.length, 48000, 8500, rmsOf(hi) * 0.1);
    const noisy = hi.map((v, i) => v + hiss[i]);
    const variants = { ffmpeg: ref, legacy: legacyWorklet(hi, 48000), new: newPath(hi, 48000), legacyHiss: legacyWorklet(noisy, 48000), newHiss: newPath(noisy, 48000) };
    const nAyah = list.length;
    const line = [k.padEnd(34)];
    for (const [name, pcm] of Object.entries(variants)) {
      if (name !== 'ffmpeg') { const n = Math.min(pcm.length, ref.length) - 400; let e = 0, sg = 0; for (let i = 200; i < n; i++) { const d = pcm[i] - ref[i]; e += d * d; sg += ref[i] * ref[i]; } snr[name].push(10 * Math.log10(sg / e)); }
      const r = await runClip(sess, pcm, { surah, ayah: 1, ayahEnd: nAyah }, true);
      const words = Object.keys(r.words).length; const issues = r.issues.filter((i) => !i.note && i.kind !== 'app_hold').length;
      tot[name] ??= { words: 0, issues: 0 }; tot[name].words += words; tot[name].issues += issues;
      line.push(`${name}: words ${words} false-flags ${issues}`);
    }
    console.log(line.join(' | '));
  }
  console.log('TOTAL', JSON.stringify(tot));
  for (const n of Object.keys(snr)) console.log(`mean SNR vs ffmpeg (${n}): ${(snr[n].reduce((a, b) => a + b, 0) / snr[n].length).toFixed(1)} dB`);
}
