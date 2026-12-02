// Band-limited streaming resampler to 16 kHz (windowed-sinc, polyphase table).
// The same class is inlined in public/mic-worklet.js (worklets cannot share this module reliably);
// tools/resample-test.mjs checks the two copies give identical output.
//
// Why: the model and every bench/tuning clip were 16 kHz audio made by ffmpeg (a proper low-pass + resample).
// Live mic audio arrives at 44.1/48 kHz. A one-pole low-pass (or none) before decimation lets 8–24 kHz energy
// (sibilants س ص ش ز ث, fan/hiss noise) fold back into 0–8 kHz, so the app heard different audio from the bench.

export class StreamResampler {
  /**
   * @param {number} fromRate input sample rate (Hz)
   * @param {number} [toRate=16000] output sample rate (Hz)
   */
  constructor(fromRate, toRate = 16000) {
    this.ratio = fromRate / toRate;
    this.passthrough = Math.abs(this.ratio - 1) < 1e-9;
    if (this.passthrough) return;
    // Cut-off just under the output Nyquist; the Blackman transition width is ~5.5 * fs / taps.
    const nyq = Math.min(fromRate, toRate) / 2;
    const fc = (nyq * 0.92) / fromRate; // normalised to the input rate
    const trans = (nyq * 0.16) / fromRate;
    let half = Math.ceil(5.5 / trans / 2);
    if (half < 8) half = 8;
    this.half = half;
    this.taps = 2 * half;
    this.phases = 128;
    const P = this.phases;
    const T = this.taps;
    this.table = new Float32Array((P + 1) * T);
    for (let p = 0; p <= P; p += 1) {
      const frac = p / P;
      let sum = 0;
      for (let j = 0; j < T; j += 1) {
        // tap j sits at input offset (j - half + 1) from floor(x); distance to x is that minus frac
        const t = j - half + 1 - frac;
        const w = 0.42 + 0.5 * Math.cos((Math.PI * t) / half) + 0.08 * Math.cos((2 * Math.PI * t) / half);
        const s = t === 0 ? 2 * fc : Math.sin(2 * Math.PI * fc * t) / (Math.PI * t);
        const v = Math.abs(t) >= half ? 0 : s * w;
        this.table[p * T + j] = v;
        sum += v;
      }
      if (sum !== 0) for (let j = 0; j < T; j += 1) this.table[p * T + j] /= sum; // unity DC gain
    }
    // History of the last `taps` input samples, plus the next output position relative to it.
    this.hist = new Float32Array(T + 4096);
    this.hlen = half - 1; // half-1 leading zeros: the first output is centred on input sample 0 (no added delay)
    this.next = half - 1; // position of the next output in hist coordinates
  }

  /**
   * @param {Float32Array} input
   * @returns {Float32Array}
   */
  process(input) {
    if (this.passthrough) return input.slice();
    const T = this.taps;
    const need = this.hlen + input.length;
    if (need > this.hist.length) {
      const grown = new Float32Array(need + 4096);
      grown.set(this.hist.subarray(0, this.hlen));
      this.hist = grown;
    }
    this.hist.set(input, this.hlen);
    this.hlen = need;
    const h = this.hist;
    const tab = this.table;
    const P = this.phases;
    const half = this.half;
    const maxOut = Math.max(0, Math.ceil((this.hlen - this.next - half) / this.ratio) + 1);
    const out = new Float32Array(maxOut);
    let n = 0;
    let x = this.next;
    while (true) {
      const i = Math.floor(x);
      const start = i - half + 1;
      if (start + T > this.hlen) break;
      const pf = (x - i) * P;
      const p0 = Math.floor(pf);
      const a = pf - p0;
      const r0 = p0 * T;
      const r1 = r0 + T;
      let acc0 = 0;
      if (a < 1e-6) {
        // integer ratios (48 kHz -> 16 kHz) always land on phase 0: one dot product
        for (let j = 0; j < T; j += 1) acc0 += h[start + j] * tab[r0 + j];
        out[n] = acc0;
      } else {
        let acc1 = 0;
        for (let j = 0; j < T; j += 1) {
          const v = h[start + j];
          acc0 += v * tab[r0 + j];
          acc1 += v * tab[r1 + j];
        }
        out[n] = acc0 + (acc1 - acc0) * a;
      }
      n += 1;
      x += this.ratio;
    }
    // Drop consumed history, keep the last taps-1 samples the next outputs still need.
    const drop = Math.max(0, Math.floor(x) - half + 1);
    if (drop > 0) {
      h.copyWithin(0, drop, this.hlen);
      this.hlen -= drop;
      x -= drop;
    }
    this.next = x;
    return n === out.length ? out : out.slice(0, n);
  }
}
