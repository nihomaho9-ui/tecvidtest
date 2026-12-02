// node tools/recite-gate-test.mjs — reveal / red-mark / auto-locate decisions (src/recite-gate.ts).
import assert from 'node:assert/strict';
import { canReveal, isWrongMark, revealedIndices, wrongIndices, locateLevel, pickLocate, isNearbyAyah, legacyRevealIndices,
  REVEAL_MAX_DISTANCE, REVEAL_MIN_HEARD, REVEAL_MIN_MARGIN, AUTO_LOCATE_DISTANCE, PROMPT_LOCATE_DISTANCE } from '../src/recite-gate.ts';

const v = (o) => ({ surah: 1, ayah: 2, word: 0, state: 'ok', distance: 0.05, heardRatio: 0.9, margin: 0.8, ...o });
assert.ok(canReveal(v({})));
assert.ok(!canReveal(v({ state: 'unsure' })), 'unsure never reveals');
assert.ok(!canReveal(v({ distance: REVEAL_MAX_DISTANCE + 0.01 })));
assert.ok(canReveal(v({ distance: REVEAL_MAX_DISTANCE })), 'boundary is inclusive');
assert.ok(!canReveal(v({ heardRatio: REVEAL_MIN_HEARD - 0.01 })));
assert.ok(!canReveal(v({ margin: REVEAL_MIN_MARGIN - 0.01 })));

assert.ok(isWrongMark(v({ state: 'wrong' })));
assert.ok(isWrongMark(v({ state: 'skipped', heardRatio: 0.1 })));
assert.ok(!isWrongMark(v({ state: 'skipped', heardRatio: 0.5 })), 'skipped but audible: not a miss');
assert.ok(!isWrongMark(v({ state: 'unsure' })));

const vs = [v({ word: 3 }), v({ word: 1 }), v({ word: 2, state: 'wrong' }), v({ word: 0, ayah: 3 }), v({ word: 4, state: 'unsure' })];
assert.deepEqual(revealedIndices(vs, 1, 2), [1, 3]);
assert.deepEqual(wrongIndices(vs, 1, 2), [2]);
assert.deepEqual(revealedIndices(vs, 1, 3), [0]);
assert.deepEqual(legacyRevealIndices([5, 2], 1), [0, 1, 2, 5]);

assert.equal(locateLevel(0.1, true), 'auto');
assert.equal(locateLevel(AUTO_LOCATE_DISTANCE + 0.01, true), 'prompt');
assert.equal(locateLevel(PROMPT_LOCATE_DISTANCE + 0.01, true), 'none');
assert.equal(locateLevel(0.1, false, 0.15), 'none', 'not decisive and a close rival');
assert.equal(locateLevel(0.1, false, 0.3), 'prompt', 'clear margin over the rival: ask, never jump');
assert.equal(locateLevel(NaN, true), 'none');

assert.equal(pickLocate(null), null);
assert.equal(pickLocate({ hits: [], decisive: true }), null);
assert.deepEqual(pickLocate({ hits: [{ surah: 2, ayah: 255, word: 0, distance: 0.05 }], decisive: true })?.level, 'auto');
assert.equal(pickLocate({ hits: [{ surah: 0, ayah: 1, word: 0, distance: 0.01 }], decisive: true }), null);

assert.ok(isNearbyAyah(2, 5, 2, 6));
assert.ok(!isNearbyAyah(2, 5, 2, 7));
assert.ok(isNearbyAyah(1, 7, 2, 1, 7), 'last ayah -> next surah start');
assert.ok(!isNearbyAyah(1, 6, 2, 1, 7));
assert.ok(isNearbyAyah(2, 1, 1, 7, 7));
assert.ok(!isNearbyAyah(0, 1, 1, 1));
console.log('recite-gate tests ok');
