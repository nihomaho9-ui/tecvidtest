// node tools/tajwid-heads-test.mjs — pins phase-10 ghunna/ikhfa heads and JS features vs numpy goldens.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { judge, RULES, siteSignalFeats, headScore, HEAD_HOP, HEAD_SR, HEAD_NFR } from '../src/tajwid-core.js';
import HEADS from '../src/tajwid-heads.json' with { type: 'json' };

assert.equal(HEAD_HOP, 640);
assert.equal(HEAD_SR, 16000);
assert.equal(HEAD_NFR, 10);
assert.ok(fs.statSync(new URL('../src/tajwid-heads.json', import.meta.url)).size < 5000, 'heads must stay tiny');
assert.deepEqual(Object.keys(HEADS.heads).sort(), ['ghunna', 'ikhfa'], 'qalqala head was not shipped');
for (const name of ['ghunna', 'ikhfa']) {
  const h = HEADS.heads[name];
  assert.equal(h.feats.length, h.w.length);
  assert.ok(h.rmax > 0);
}

const row = (i, k, r, o = {}) => ({ i, k, w: o.w ?? i, final: !!o.final, span: 4, emit: o.emit ?? -0.5, r });
const M = (rows, o = {}) => ({ rows, unit: 4, uo: 4, poor: o.poor ?? 0 });
const other = (i) => row(i, 'other', 1);
const ghunnaHead = HEADS.heads.ghunna;
const ikhfaHead = HEADS.heads.ikhfa;

// Existing duration/LLR rules are unchanged when no head features are passed.
{
  const rows = [other(0), row(1, 'ghunna', 1.2), other(2)];
  const ref = [[1, 'ghunna', 2.0]];
  assert.equal(judge(M(rows), ref, { llr: () => -2 }).length, 1);
  assert.equal(judge(M(rows), ref, { llr: () => RULES.ghunna.tl - 1 }).length, 0);
  assert.equal(judge(M([other(0), row(1, 'ghunna', RULES.ghunna.tr + 0.1), other(2)]), ref, { llr: () => 0 }).length, 0);
}

// Head can catch a short ghunna the LLR gate would have skipped; rmax blocks a long one.
{
  const ref = [[1, 'ghunna', 2.0]];
  const short = [other(0), row(1, 'ghunna', 1.2), other(2)];
  const long = [other(0), row(1, 'ghunna', 1.8), other(2)];
  const sig = (x) => ({ r: x.r, rr: x.r / 2, emit: x.emit, loud_mean: -3, loud_std: 0.2, loud_max: -2, nasal: 0.4, mid: 0.2, nfr: 10 });
  const heads = { ghunna: ghunnaHead };
  const missed = judge(M(short), ref, { llr: () => RULES.ghunna.tl - 1, heads, sig });
  assert.equal(missed.length, 1, 'head should flag a short ghunna the LLR gate skipped');
  assert.equal(missed[0].src, 'head');
  assert.ok(missed[0].llr > 0);
  assert.equal(judge(M(short), ref, { llr: () => -2, heads, sig }).length, 1, 'no double flag when the rule already fired');
  assert.equal(judge(M(long), ref, { llr: () => RULES.ghunna.tl - 1, heads, sig }).length, 0, 'r >= rmax is not a new flag');
  assert.equal(headScore({ r: 1.55, rr: 1, emit: 0, loud_mean: -4, loud_std: 0, loud_max: -3, nasal: 0.5, mid: 0.2, nfr: 10 }, ghunnaHead), -Infinity);
  assert.equal(headScore({ r: 1.3, rr: 1, emit: 0, loud_mean: -4, loud_std: 0, loud_max: -3, nasal: 0.5, mid: 0.2, nfr: 10 }, ikhfaHead), -Infinity);
}

// Features on a 300 Hz + 800 Hz sine match numpy (hanning rfft, ddof=0 loudness).
{
  const n = 20 * HEAD_HOP;
  const pcm = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const t = i / HEAD_SR;
    pcm[i] = 0.2 * Math.sin(2 * Math.PI * 300 * t) + 0.1 * Math.sin(2 * Math.PI * 800 * t);
  }
  const feat = siteSignalFeats(pcm, 5, 1.25, 1.94, -0.01);
  assert.ok(feat);
  assert.equal(feat.nfr, 10);
  assert.ok(Math.abs(feat.r - 1.25) < 1e-12);
  assert.ok(Math.abs(feat.rr - 1.25 / 1.94) < 1e-12);
  assert.ok(Math.abs(feat.emit + 0.01) < 1e-12);
  assert.ok(Math.abs(feat.loud_mean - -1.8444334092433992) < 1e-9);
  assert.ok(feat.loud_std < 1e-12);
  assert.ok(Math.abs(feat.loud_max - -1.844433409243399) < 1e-9);
  assert.ok(Math.abs(feat.nasal - 0.7999999993265475) < 1e-9);
  assert.ok(Math.abs(feat.mid - 0.20000000067340046) < 1e-9);
  const gs = headScore(feat, ghunnaHead);
  const is_ = headScore(feat, ikhfaHead);
  assert.ok(Math.abs(gs - 1.872342335573839) < 1e-6, `ghunna score ${gs}`);
  assert.ok(Math.abs(is_ - -0.8706851920187673) < 1e-6, `ikhfa score ${is_}`);
}

// Optional: one real qdat site, if the local bench wav is present (not required in CI).
{
  const wav = '/workspace/bench-data/qdat/wav/3f674993.f32';
  if (fs.existsSync(wav)) {
    const buf = fs.readFileSync(wav);
    const pcm = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
    const feat = siteSignalFeats(pcm, 96, 0.8571428571428571, 1.94, -0.31883251667022705);
    assert.ok(feat);
    assert.ok(Math.abs(feat.loud_mean - -3.080785866006891) < 1e-6);
    assert.ok(Math.abs(feat.loud_std - 0.6017745733765489) < 1e-6);
    assert.ok(Math.abs(feat.loud_max - -2.5914925313022312) < 1e-6);
    assert.ok(Math.abs(feat.nasal - 0.40327162639729974) < 1e-6);
    assert.ok(Math.abs(feat.mid - 0.05107394643958739) < 1e-6);
    assert.ok(Math.abs(headScore(feat, ikhfaHead) - 0.051618681190219035) < 1e-5);
  }
}

console.log('tajwid-heads tests ok');
