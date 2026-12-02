// node tools/word-head-test.mjs — pins the phase-12 word-verification MLP and JS goldens vs Python.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import HEAD from '../src/word-head.json' with { type: 'json' };
const { wordHeadProb, wordGop, wordGopStats } = await import(new URL('../src/gop.ts', import.meta.url).pathname);

assert.equal(HEAD.kind, 'mlp');
assert.equal(HEAD.activation, 'relu');
assert.equal(HEAD.out, 'logistic');
assert.deepEqual(HEAD.feats, ['gmin', 'gmean', 'n', 'lg', 'rg']);
assert.equal(HEAD.W1.length, 8);
assert.equal(HEAD.W1[0].length, 5);
assert.equal(HEAD.b1.length, 8);
assert.equal(HEAD.W2.length, 8);
assert.ok(fs.statSync(new URL('../src/word-head.json', import.meta.url)).size < 5000, 'word head must stay tiny');

const gold = [
  { name: 'POS', x: [-9.92361068725586, -3.2910053730010986, 7.0, 7.41513204574585, -1.6055339574813843], p: 0.95342455306670959 },
  { name: 'CLEAN', x: [2.903007984161377, 4.5340070724487305, 4.0, 2.495811700820923, 3.9835479259490967], p: 0.10792931888322399 },
  { name: 'MAXCLEAN', x: [-7.246393203735352, 0.6589221954345703, 5.0, 6.604732513427734, 6.644415855407715], p: 0.93257596599041248 },
];
for (const g of gold) {
  const p = wordHeadProb(g.x, HEAD);
  assert.ok(Math.abs(p - g.p) < 1e-9, `${g.name} got ${p} want ${g.p}`);
}
assert.ok(wordHeadProb(gold[0].x, HEAD) > HEAD.thr, 'error vector should flag');
assert.ok(wordHeadProb(gold[1].x, HEAD) < HEAD.thr, 'typical clean should not flag');
assert.ok(wordHeadProb(gold[2].x, HEAD) < HEAD.thr, 'max real clean+restart interior stays under the 0-FA threshold');
assert.ok(HEAD.thr > gold[2].p && HEAD.thr - gold[2].p < 2e-4, 'threshold is max clean + a small epsilon');

// wordGopStats is the mean/min of per-phoneme scores; gmean matches wordGop.
{
  const V = 38;
  const lp = new Float32Array(5 * V);
  for (let t = 0; t < 5; t++) {
    for (let k = 0; k < V; k++) lp[t * V + k] = -4;
    lp[t * V + 3] = -0.2; // expected
    lp[t * V + 5] = -1.0; // runner-up
  }
  const frames = [[0, 3], [1, 3], [2, 3], [3, 3], [4, 3]];
  const s = wordGopStats(lp, V, 0, frames);
  const g = wordGop(lp, V, 0, frames);
  assert.ok(s && s.n === 5);
  assert.equal(s.gmean, g);
  // one phoneme: gmin === gmean === (-0.2 - -1.0) = 0.8
  assert.ok(Math.abs(s.gmean - 0.8) < 1e-6);
  assert.ok(Math.abs(s.gmin - 0.8) < 1e-6);
}

console.log('word-head: mlp 8x5, goldens match, 0-FA threshold holds on max clean vector, gop stats ok');
