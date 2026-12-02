// Goodness of pronunciation (GOP) on the Tilawa v2 lite CTC posteriors (CC BY 4.0 weights): a second wrong-word check
// that needs no extra model. For each ayah the listener followed, the take's frames are force-aligned to the ayah's
// phonemes (Viterbi, with "garbage" states before and after so the window may hold other speech). A word's score is the
// mean over its phonemes of log P(expected) - max log P(any other phoneme) on the frames aligned to it (CTC GOP, as in
// the mispronunciation-detection literature). A word scoring below TH between two neighbours scoring above NB is a likely
// wrong word.
// The alignment window must use the main engine's word times, not Tilawa v2's. v2 sometimes stamps a whole ayah at one
// late instant (held-out clean alafasy 1:2: all four words at 12.8 s, which is الرحمن الرحيم, not الحمد لله). Scoring
// that window made clean interior words look as low as −3.6 and forced TH to stay at −1. With main-engine times the
// same take scores 4–6, held-out clean interiors stay ≥ 0.66, and TH can be 0. Bench (docs/IMPROVEMENT-PLAN.md, phase 9):
// wrong words mini 88.6% (unchanged), café 82.9% (unchanged), street 82.9 → 85.7%, held-out 77.1 → 82.9%, held-out café
// 82.9 → 85.7%, with no new flag on clean or restarted takes or elsewhere in error takes. Skip detection also rose to
// 100% on every set that was 96%.
export const GOP_SYMS = "|ءبتثجحخدذرزسشصضطظعغفقكلمنهويںaiuAIU~"; // ids 1..38; 0 is the CTC blank
export const GOP_TH = 0;
export const GOP_NB = 1;
const NEG = -1e9;

export interface GopAyah { s: number; a: number; p: string; iso?: string[][]; waqf?: string[][] }

/** Phoneme ids per word: the isolated (pause) form for the first word, the waqf form for the last. */
export function wordIds(x: GopAyah, syms = GOP_SYMS): number[][] {
  const ws = x.p.split("|");
  if (x.iso?.[0]?.[0]) ws[0] = x.iso[0][0];
  if (x.waqf?.length && x.waqf[x.waqf.length - 1]?.[0]) ws[ws.length - 1] = x.waqf[x.waqf.length - 1][0];
  return ws.map((w) => [...w].map((ch) => syms.indexOf(ch) + 1).filter((i) => i > 0));
}

/** Viterbi alignment of lp[t0..t1) (row-major, V outputs per frame) to the words; per word, its (frame, label) pairs. */
export function align(lp: Float32Array, V: number, t0: number, t1: number, words: number[][], pen = 1.0): [number, number][][] {
  const T = t1 - t0;
  const lab: number[] = [-2, 0]; const wix: number[] = [-1, -1]; const opt: boolean[] = [true, true];
  words.forEach((w, wi) => {
    if (wi) { lab.push(1, 0); wix.push(-1, -1); opt.push(true, true); }
    for (const t of w) { lab.push(t, 0); wix.push(wi, -1); opt.push(false, true); }
  });
  lab.push(-2); wix.push(-1); opt.push(true);
  const S = lab.length;
  const ok2 = new Uint8Array(S);
  for (let s = 2; s < S; s++) ok2[s] = opt[s - 1] && lab[s] !== lab[s - 2] ? 1 : 0;
  const emit = (t: number, s: number): number => {
    const o = (t0 + t) * V;
    if (lab[s] === -2) { let m = -Infinity; for (let k = 1; k < V; k++) if (lp[o + k] > m) m = lp[o + k]; return m - pen; }
    return lp[o + lab[s]];
  };
  let prev = new Float64Array(S).fill(NEG); let cur = new Float64Array(S);
  const B = new Uint8Array(T * S);
  prev[0] = emit(0, 0); prev[1] = emit(0, 1); if (S > 2) prev[2] = emit(0, 2);
  for (let t = 1; t < T; t++) {
    for (let s = 0; s < S; s++) {
      let best = prev[s], j = 0;
      if (s >= 1 && prev[s - 1] > best) { best = prev[s - 1]; j = 1; }
      if (s >= 2 && ok2[s] && prev[s - 2] > best) { best = prev[s - 2]; j = 2; }
      cur[s] = best + emit(t, s); B[t * S + s] = j;
    }
    [prev, cur] = [cur, prev];
  }
  let s = prev[S - 1] >= prev[S - 2] ? S - 1 : S - 2;
  const path = new Int32Array(T); path[T - 1] = s;
  for (let t = T - 1; t > 0; t--) { s -= B[t * S + s]; path[t - 1] = s; }
  const per: [number, number][][] = words.map(() => []);
  for (let t = 0; t < T; t++) { const st = path[t]; if (wix[st] >= 0) per[wix[st]].push([t, lab[st]]); }
  return per;
}

/** Per-word GOP: min and mean over phoneme scores, plus the number of aligned frames. */
export function wordGopStats(lp: Float32Array, V: number, t0: number, frames: [number, number][]): { gmin: number; gmean: number; n: number } | null {
  if (!frames.length) return null;
  const sums = new Map<number, [number, number]>();
  for (const [t, l] of frames) {
    const o = (t0 + t) * V; let m = -Infinity;
    for (let k = 1; k < V; k++) if (k !== l && lp[o + k] > m) m = lp[o + k];
    const e = sums.get(l) ?? [0, 0]; e[0] += lp[o + l] - m; e[1]++; sums.set(l, e);
  }
  let tot = 0, gmin = Infinity;
  for (const [a, n] of sums.values()) {
    const mu = a / n;
    tot += mu;
    if (mu < gmin) gmin = mu;
  }
  return { gmin, gmean: tot / sums.size, n: frames.length };
}

/** Mean over the word's phonemes (frames grouped by label) of log P(label) - max log P(other non-blank). */
export function wordGop(lp: Float32Array, V: number, t0: number, frames: [number, number][]): number | null {
  const s = wordGopStats(lp, V, t0, frames);
  return s ? s.gmean : null;
}

export interface GopFlag { ayah: number; word0: number; gop: number }

/**
 * lp: the session's log_probs, V per 40 ms frame. heard: per ayah, the times (s, from session start) the listener first
 * placed each of its words. Only ayahs after `from` (where the session started, maybe mid-ayah) are judged.
 */
export function gopFlags(lp: Float32Array, V: number, heard: Map<number, number[]>, ayah: (a: number) => GopAyah | undefined,
  from: number, th = GOP_TH, nb = GOP_NB): GopFlag[] {
  const T = Math.floor(lp.length / V); const out: GopFlag[] = [];
  for (const a of [...heard.keys()].sort((x, y) => x - y)) {
    if (a <= from) continue;
    const ts = heard.get(a)!; const x = ayah(a);
    if (!x || !ts.length) continue;
    const t0 = Math.max(0, Math.trunc((Math.min(...ts) - 2.5) / 0.04)); const t1 = Math.min(T, Math.trunc((Math.max(...ts) + 1.0) / 0.04));
    if (t1 - t0 < 10) continue;
    const per = align(lp, V, t0, t1, wordIds(x));
    const g = per.map((fr) => wordGop(lp, V, t0, fr));
    for (let w = 1; w + 1 < g.length; w++) {
      const v = g[w], l = g[w - 1], r = g[w + 1];
      if (v != null && l != null && r != null && v < th && l > nb && r > nb) out.push({ ayah: a, word0: w, gop: v });
    }
  }
  return out;
}


/** Tiny on-device word-verification head (phase 12). Features match tools/bench/py eval_wrong: gmin, gmean, n, lg, rg. */
export interface WordHead {
  kind: string;
  feats: string[];
  thr: number;
  W1: number[][];
  b1: number[];
  W2: number[];
  b2: number;
}

/** Logistic(ReLU(W1 x + b1) · W2 + b2); x is in feat order. */
export function wordHeadProb(x: number[], head: WordHead): number {
  const h = head.W1.map((row, i) => {
    let s = head.b1[i];
    for (let j = 0; j < row.length; j++) s += row[j] * x[j];
    return s > 0 ? s : 0;
  });
  let z = head.b2;
  for (let i = 0; i < h.length; i++) z += head.W2[i] * h[i];
  if (z >= 0) { const e = Math.exp(-z); return 1 / (1 + e); }
  const e = Math.exp(z);
  return e / (1 + e);
}

/**
 * Same windows and alignment as gopFlags, then a tiny MLP on (gmin, gmean, n, left gmean, right gmean).
 * Interior words only. Score > thr is a likely wrong word. Dedup against gopFlags is left to the caller.
 */
export function wordHeadFlags(lp: Float32Array, V: number, heard: Map<number, number[]>, ayah: (a: number) => GopAyah | undefined,
  from: number, head: WordHead): GopFlag[] {
  const T = Math.floor(lp.length / V); const out: GopFlag[] = [];
  const fi = head.feats;
  for (const a of [...heard.keys()].sort((x, y) => x - y)) {
    if (a <= from) continue;
    const ts = heard.get(a)!; const x = ayah(a);
    if (!x || !ts.length) continue;
    const t0 = Math.max(0, Math.trunc((Math.min(...ts) - 2.5) / 0.04)); const t1 = Math.min(T, Math.trunc((Math.max(...ts) + 1.0) / 0.04));
    if (t1 - t0 < 10) continue;
    const per = align(lp, V, t0, t1, wordIds(x));
    const g = per.map((fr) => wordGopStats(lp, V, t0, fr));
    for (let w = 1; w + 1 < g.length; w++) {
      const v = g[w], l = g[w - 1], r = g[w + 1];
      const bag: Record<string, number> = {
        gmin: v ? v.gmin : -20,
        gmean: v ? v.gmean : -20,
        n: v ? v.n : 0,
        lg: l ? l.gmean : 0,
        rg: r ? r.gmean : 0,
      };
      const vec = fi.map((k) => bag[k] ?? 0);
      const p = wordHeadProb(vec, head);
      if (p > head.thr) out.push({ ayah: a, word0: w, gop: v ? v.gmean : p });
    }
  }
  return out;
}
