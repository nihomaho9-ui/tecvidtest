// node tools/resample-test.mjs — checks src/resample.js and its copy inside public/mic-worklet.js.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { StreamResampler } from '../src/resample.js';

const run = (fsr, x, block) => {
  const r = new StreamResampler(fsr); const parts = [];
  for (let p = 0; p < x.length; p += block) parts.push(...r.process(x.subarray(p, p + block)));
  return Float32Array.from(parts);
};
const tone = (f, fsr, n) => Float32Array.from({ length: n }, (_, i) => Math.sin((2 * Math.PI * f * i) / fsr));
const levelDb = (y) => { const m = y.subarray(1000, y.length - 1000); return 20 * Math.log10(Math.sqrt(m.reduce((s, v) => s + v * v, 0) / m.length) / Math.SQRT1_2 + 1e-12); };

for (const fsr of [48000, 44100, 32000, 22050]) {
  // Passband flat to 6 kHz, stopband (everything that would alias) at least 60 dB down.
  for (const f of [300, 1000, 3000, 6000]) assert.ok(Math.abs(levelDb(run(fsr, tone(f, fsr, fsr), 128))) < 0.2, `${fsr}: ${f} Hz passes`);
  for (const f of [9000, 10000, Math.min(15000, fsr / 2 - 500)]) assert.ok(levelDb(run(fsr, tone(f, fsr, fsr), 128)) < -60, `${fsr}: ${f} Hz is removed`);
  // Output length tracks real time: no drift over 60 s, whatever the block size.
  const n = fsr * 60; const x = new Float32Array(n);
  for (const block of [128, 4096, 1000]) {
    const y = run(fsr, x, block); const want = (n * 16000) / fsr;
    assert.ok(Math.abs(y.length - want) < 400, `${fsr}/${block}: length ${y.length} vs ${want}`);
  }
  // Block size does not change the samples.
  const sig = tone(1234, fsr, fsr * 2);
  const a = run(fsr, sig, 128), b = run(fsr, sig, 4096), c = run(fsr, sig, 777);
  const m = Math.min(a.length, b.length, c.length);
  for (let i = 0; i < m; i++) { assert.ok(Math.abs(a[i] - b[i]) < 1e-5 && Math.abs(a[i] - c[i]) < 1e-5, `${fsr}: block invariance at ${i}`); }
  // No added delay: an impulse at input time t comes out at output time t.
  const imp = new Float32Array(fsr); const k = 3000; imp[Math.round((k * fsr) / 16000)] = 1;
  const y = run(fsr, imp, 128); let best = 0; for (let i = 1; i < y.length; i++) if (Math.abs(y[i]) > Math.abs(y[best])) best = i;
  assert.equal(best, k, `${fsr}: impulse lands on ${best}, want ${k}`);
}
// 16 kHz in: untouched.
{ const x = tone(9000, 16000, 1600); assert.deepEqual(run(16000, x, 128), x); }

// The worklet's inline copy is the same code as src/resample.js.
const worklet = fs.readFileSync(new URL('../public/mic-worklet.js', import.meta.url), 'utf8');
const lib = fs.readFileSync(new URL('../src/resample.js', import.meta.url), 'utf8');
const body = (s) => s.slice(s.indexOf('class StreamResampler')).split('\n// --- end StreamResampler ---')[0].trim();
assert.equal(body(worklet), body(lib).replace(/\s+$/, ''), 'mic-worklet.js StreamResampler differs from src/resample.js');

// Run the real worklet with a stub AudioWorklet scope: 48 kHz in, 16 kHz blocks of 7680 out, aliasing removed.
{
  let Proc = null; const posted = [];
  class AudioWorkletProcessor { constructor() { this.port = { postMessage: (m) => posted.push(m), onmessage: null }; } }
  new Function('AudioWorkletProcessor', 'registerProcessor', 'sampleRate', worklet)(AudioWorkletProcessor, (_n, c) => { Proc = c; }, 48000);
  const p = new Proc(); const x = tone(11000, 48000, 48000 * 2);
  for (let i = 0; i < x.length; i += 128) p.process([[x.subarray(i, i + 128)]]);
  assert.ok(posted.length >= 4, 'worklet posts 16 kHz blocks');
  assert.ok(posted.every((m) => m.pcm.length === 7680));
  assert.ok(posted[2].rms < 0.01, `11 kHz tone must not alias into the 16 kHz stream (rms ${posted[2].rms})`);
}
console.log('resample tests ok');
