// node tools/gop-test.mjs — src/gop.ts against real Tilawa v2 lite posteriors saved by the bench (worker-v2.mjs with
// LPDIR) and the offline reference scorer (bench gop.py). Skipped when the bench data or public/tilawa-v2/ref-v3.json is missing.
import fs from 'node:fs'; import assert from 'node:assert/strict';
const REPO = new URL('..', import.meta.url).pathname; const RB = process.env.RB || '/workspace/bench-data/rb';
const SET = process.env.GOPSET || 'p6cur'; const REF = process.env.GOPREF || '/workspace/bench-data/gop/cur.jsonl';
if (!fs.existsSync(`${RB}/lp/${SET}`) || !fs.existsSync(REF) || !fs.existsSync(REPO + 'public/tilawa-v2/ref-v3.json')) { console.log('gop test skipped (no bench posteriors or reference)'); process.exit(0); }
const { align, wordGop, wordIds, gopFlags, GOP_SYMS } = await import(REPO + 'src/gop.ts');
assert.equal(GOP_SYMS.length, 37);
const ref = JSON.parse(fs.readFileSync(REPO + 'public/tilawa-v2/ref-v3.json')); const A = new Map(ref.ayahs.map((x) => [`${x.s}:${x.a}`, x]));
const cases = new Map(JSON.parse(fs.readFileSync(RB + '/cases.json')).map((c) => [c.id, c]));
const res = new Map(); for (const f of fs.readdirSync(`${RB}/res/${SET}`)) for (const l of fs.readFileSync(`${RB}/res/${SET}/${f}`, 'utf8').split('\n')) if (l) { const r = JSON.parse(l); res.set(r.id, r); }
const want = fs.readFileSync(REF, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
let n = 0, tie = 0, maxd = 0, flagged = 0, subHit = 0, cleanFlags = 0;
for (const g of want) {
  const r = res.get(g.id); const c = cases.get(g.id); const s = c.exp.surah;
  const buf = fs.readFileSync(`${RB}/lp/${SET}/${g.id}.f32`); const lp = new Float32Array(buf.buffer, buf.byteOffset, buf.length / 4);
  const heard = new Map();
  for (const [k, t] of Object.entries(r.words)) { const [ks, ka] = k.split(':').map(Number); if (ks === s) { if (!heard.has(ka)) heard.set(ka, []); heard.get(ka).push(t); } }
  // word scores equal the reference scorer's
  const T = lp.length / 38;
  for (const a of new Set(g.words.map((w) => w.a))) {
    const ts = heard.get(a); const t0 = Math.max(0, Math.trunc((Math.min(...ts) - 2.5) / 0.04)); const t1 = Math.min(T, Math.trunc((Math.max(...ts) + 1.0) / 0.04));
    const per = align(lp, 38, t0, t1, wordIds(A.get(`${s}:${a}`)));
    for (const w of g.words.filter((x) => x.a === a)) {
      const v = wordGop(lp, 38, t0, per[w.w]); n++;
      if ((w.gmean == null) !== (v == null)) tie++; // a float tie in the Viterbi can move one frame across a word edge
      else if (v != null) maxd = Math.max(maxd, Math.abs(v - w.gmean));
    }
  }
  const f = gopFlags(lp, 38, heard, (a) => A.get(`${s}:${a}`), c.exp.ayah);
  flagged += f.length;
  if (c.kind === 'sub' && f.some((x) => x.ayah === c.b && Math.abs(x.word0 - c.tw) <= 1)) subHit++;
  if (c.kind === 'clean' || c.kind === 'restart') cleanFlags += f.length;
}
console.log(`gop: ${n} words scored, max |js - reference| ${maxd.toFixed(4)}, ${tie} differ in having frames at all; ${flagged} flags, wrong words caught ${subHit}, flags on clean/restarted takes ${cleanFlags}`);
assert.ok(n > 1000 && maxd < 0.01 && tie <= n / 500, 'matches the reference scorer');
assert.equal(cleanFlags, 0, 'no flags on clean or restarted takes');
assert.ok(subHit >= 15, 'catches wrong words');
console.log('gop tests ok');
