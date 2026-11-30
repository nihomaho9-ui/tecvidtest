// node tools/tajwid-core-test.mjs — pins the shipped tajwid judge (src/tajwid-core.js) on hand-built rows.
import assert from 'node:assert/strict';
import { judge, tokenClass, maddType, measure, RULES, KINDS } from '../src/tajwid-core.js';

// tokenClass on quran-transcript tokens
assert.equal(tokenClass('اا'), 'madd2');
assert.equal(tokenClass('اااا'), 'madd4');
assert.equal(tokenClass('اااااا'), 'madd6');
assert.equal(tokenClass('ننن'), 'ghunna');
assert.equal(tokenClass('ںںں'), 'ikhfa');
assert.equal(tokenClass('دڇ'), 'qalqala');
assert.equal(tokenClass('بَ'), 'other');

// maddType: hamza after the madd in the same word = muttasil, in the next word = munfasil
const at = { toks: ['بَ', 'اااا', 'ءَ', 'لَ', 'اااا', 'ءِ', 'نَ'], wi: [0, 0, 0, 1, 1, 2, 2], ids: [0, 1, 2, 3, 4, 5, 6] };
assert.equal(maddType(at, 1), 'muttasil');
assert.equal(maddType(at, 4), 'munfasil');
assert.equal(maddType(at, 4, { 4: 'l' }), 'lazim');

const row = (i, k, r, o = {}) => ({ i, k, w: o.w ?? i, final: !!o.final, span: 4, emit: o.emit ?? -0.5, r });
const M = (rows, o = {}) => ({ rows, unit: 4, uo: 4, poor: o.poor ?? 0 });
const other = (i) => row(i, 'other', 1);

// muttasil: too short against Husary is flagged, normal length is not
{
  const rows = [other(0), row(1, 'madd4', 1.5), other(2), other(3)];
  const out = judge(M(rows), [[1, 'madd4', 3.0]], { at });
  assert.equal(out.length, 1); assert.equal(out[0].type, 'muttasil'); assert.equal(out[0].kind, 'madd');
  assert.equal(judge(M([other(0), row(1, 'madd4', 2.9), other(2), other(3)]), [[1, 'madd4', 3.0]], { at }).length, 0);
  // short in absolute terms but Husary himself is short here: within q x rH -> not flagged
  assert.equal(judge(M([other(0), row(1, 'madd4', 1.9), other(2), other(3)]), [[1, 'madd4', 2.2]], { at }).length, 0);
}
// munfasil under qasr (munfasil: 2) is never flagged
{
  const rows = [other(0), other(1), other(2), other(3), row(4, 'madd4', 1.0), other(5), other(6)];
  assert.equal(judge(M(rows), [[4, 'madd4', 3.0]], { at }).length, 1);
  assert.equal(judge(M(rows), [[4, 'madd4', 3.0]], { at, munfasil: 2 }).length, 0);
}
// gates: poorly aligned ayah, unclear neighbour, first token, final word
{
  const rows = [other(0), row(1, 'madd4', 1.0), other(2), other(3)];
  assert.equal(judge(M(rows, { poor: 0.2 }), [[1, 'madd4', 3]], { at }).length, 0, 'poor alignment -> nothing');
  const blurred = [other(0), row(1, 'madd4', 1.0), row(2, 'other', 1, { emit: -3.5 }), other(3)];
  assert.equal(judge(M(blurred), [[1, 'madd4', 3]], { at }).length, 0, 'neighbour not clearly heard');
  assert.equal(judge(M([row(0, 'madd4', 1.0), other(1)]), [[0, 'madd4', 3]], { at }).length, 0, 'token 0 skipped');
  const fin = [other(0), row(1, 'madd4', 1.0, { final: true }), other(2)];
  assert.equal(judge(M(fin), [[1, 'madd4', 3]], { at }).length, 0, 'final word: waqf may shorten');
}
// ghunna: needs short ratio AND the plain-noon variant not much less likely (LLR > tl)
{
  const rows = [other(0), row(1, 'ghunna', 1.2), other(2)];
  const ref = [[1, 'ghunna', 2.0]];
  assert.equal(judge(M(rows), ref, { llr: () => -2 }).length, 1);
  assert.equal(judge(M(rows), ref, { llr: () => RULES.ghunna.tl - 1 }).length, 0, 'plain noon clearly worse -> was a ghunna');
  assert.equal(judge(M([other(0), row(1, 'ghunna', RULES.ghunna.tr + 0.1), other(2)]), ref, { llr: () => 0 }).length, 0);
  // without an LLR the fixed KINDS threshold is used
  assert.equal(judge(M([other(0), row(1, 'ghunna', KINDS.ghunna - 0.1), other(2)]), ref).length, 1);
}
// ikhfa additionally needs to be clearly shorter than Husary (REL)
{
  const ref = [[1, 'ikhfa', 1.3]];
  assert.equal(judge(M([other(0), row(1, 'ikhfa', 1.1), other(2)]), ref, { llr: () => 0 }).length, 0);
  assert.equal(judge(M([other(0), row(1, 'ikhfa', 0.8), other(2)]), ref, { llr: () => 0 }).length, 1);
}
// qalqala: only the probes decide; mid-ayah only on ب ج د ق
{
  const atq = { toks: ['بَ', 'دڇ', 'لَ', 'طڇ', 'نَ', 'قڇ'], wi: [0, 0, 1, 1, 2, 2], ids: [0, 1, 2, 3, 4, 5] };
  const rows = [other(0), row(1, 'qalqala', 1), other(2), row(3, 'qalqala', 1), other(4), row(5, 'qalqala', 1, { final: true }), other(6)];
  assert.equal(judge(M(rows), null, {}).length, 0, 'no probe -> no qalqala flag');
  const out = judge(M(rows), null, { at: atq, qmid: () => 1, qprobe: () => 1 });
  assert.deepEqual(out.map((x) => [x.i, x.sub]), [[1, 'qalqala-mid'], [5, 'qalqala']], 'ط mid-ayah is not trusted');
  assert.equal(judge(M(rows), null, { at: atq, qmid: () => -1, qprobe: () => -1 }).length, 0);
}
// natural madd held too long: mid-word only, needs Husary's all-site ratio
{
  const atl = { toks: ['بَ', 'اا', 'لَ', 'نَ'], wi: [0, 0, 0, 1], ids: [0, 1, 2, 3] };
  const rows = [other(0), row(1, 'madd2', 2.5), other(2), other(3)];
  const ref = { tj: [], all: [[1, 'madd2', 1.0, 1, 0, 0]] };
  assert.equal(judge(M(rows), ref, { at: atl, llr: () => 0 }).length, 1);
  assert.equal(judge(M(rows), ref, { at: atl, llr: () => -20 }).length, 0);
  const atEnd = { ...atl, wi: [0, 0, 1, 1] };
  assert.equal(judge(M(rows), ref, { at: atEnd, llr: () => 0 }).length, 0, 'madd at a word end may be stretched by a pause');
}
// measure(): ratios relative to the median span; poor share from emissions
{
  const al = { start: Int32Array.from([0, 4, 8, 16, 20, 24]), emit: Float32Array.from([-1, -1, -1, -5, -1, -1]), from: 0, to: 28, score: 0 };
  const atm = { toks: ['بَ', 'لَ', 'اااا', 'نَ', 'مَ', 'رَ'], wi: [0, 0, 0, 1, 1, 2], ids: [0, 1, 2, 3, 4, 5] };
  const m = measure(al, atm);
  assert.equal(m.rows.length, 6); assert.equal(m.rows[2].k, 'madd4');
  assert.ok(Math.abs(m.poor - 1 / 6) < 1e-9);
  assert.ok(m.rows[2].r > m.rows[1].r, 'the madd spans more frames than its neighbours');
}
// refFallback: a site with no Husary tj row is skipped unless the multi-qari band (n >= 10) can stand in
{
  const rows = [other(0), row(1, 'madd4', 1.5), other(2), other(3)];
  const band = (n) => ({ tj: [], band: [[1, 'madd4', 2.5, 2.8, 3.0, 3.3, 3.6, n]] });
  assert.equal(judge(M(rows), band(20), { at }).length, 0, 'no fallback by default');
  assert.equal(judge(M(rows), band(20), { at, refFallback: 'med' }).length, 1, 'band median stands in');
  assert.equal(judge(M(rows), band(5), { at, refFallback: 'med' }).length, 0, 'too few qaris in the band');
  assert.equal(judge(M([other(0), row(1, 'madd4', 2.9), other(2), other(3)]), band(20), { at, refFallback: 'med' }).length, 0, 'normal length not flagged');
}
console.log('tajwid-core tests ok');
