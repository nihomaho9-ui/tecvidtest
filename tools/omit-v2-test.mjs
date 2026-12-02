// node tools/omit-v2-test.mjs — src/omit-v2.ts end to end on real audio (needs public/tilawa-v2, see fetch-tilawa-v2.mjs
// and /workspace/bench-data/rb clips; skipped when either is missing). Feeds 0.48 s chunks the way main.ts pump() does,
// follows the "locked" ayah like the word_progress handler, and checks the flags.
import fs from 'node:fs'; import assert from 'node:assert/strict';
const REPO = new URL('..', import.meta.url).pathname; const RB = process.env.RB || '/workspace/bench-data/rb';
if (!fs.existsSync(REPO + 'public/tilawa-v2/lite/model.onnx') || !fs.existsSync(RB + '/cases.json')) { console.log('omit-v2 test skipped (no model or bench clips)'); process.exit(0); }
const modPath = REPO + 'src/omit-v2.ts'; // Node >= 23.6 strips the type annotations
globalThis.window = globalThis; globalThis.location = new URL('http://x/?v2=1');
globalThis.localStorage = { m: {}, getItem(k) { return this.m[k] ?? null; }, setItem(k, v) { this.m[k] = v; } };
globalThis.fetch = async (u) => { const b = fs.readFileSync(REPO + 'public/' + u); return new Response(b); };
const ort = await import(REPO + 'node_modules/onnxruntime-web/dist/ort.wasm.min.mjs'); ort.env.wasm.numThreads = 1;
const { createOmitV2, omitV2Enabled } = await import(modPath);
assert.equal(omitV2Enabled(), true);
const { assemble } = await import(REPO + 'tools/recitation-bench/clip.mjs');
const cases = JSON.parse(fs.readFileSync(RB + '/cases.json'));
const flags = []; const v2 = await createOmitV2(ort, (p) => p, (s, a, w, k) => flags.push([s, a, w, k]));
const corpus = JSON.parse(fs.readFileSync(REPO + 'public/corpus.json'));
async function run(c) {
  flags.length = 0; process.chdir(RB); const pcm = assemble(c);
  // the main engine locks on the case's first ayah; then follow each part's ayah as its audio starts
  v2.follow(c.s, c.exp.ayah);
  for (let i = 0; i < pcm.length; i += 7680) { v2.push(pcm.slice(i, i + 7680)); await new Promise((r) => setTimeout(r, 0)); }
  await v2.end(); return [...flags];
}
// errors in a later ayah of a take (the first ayah is never judged: in the app the session can start mid-ayah)
const later = (k) => cases.filter((c) => c.kind === k && c.b > c.exp.ayah).slice(0, 6);
const KIND = { omit: 'possible_omission', sub: 'possible_substitution', rep: 'possible_repetition' };
const hits = {};
for (const k of Object.keys(KIND)) {
  hits[k] = 0;
  for (const c of later(k)) { const f = await run(c); if (f.some(([s, a, w, kind]) => kind === KIND[k] && s === c.s && a === c.b && Math.abs(w - c.tw) <= 1)) hits[k]++; }
}
const clean = cases.filter((c) => c.kind === 'clean' || c.kind === 'restart').slice(0, 8); let fp = 0;
for (const c of clean) fp += (await run(c)).filter(([, , , k]) => k !== 'possible_repetition' || c.kind === 'clean').length;
console.log(`omit-v2: flagged at the word: omissions ${hits.omit}/6, wrong words ${hits.sub}/6, repeats ${hits.rep}/6; ${fp} flags on ${clean.length} clean/restarted takes`);
assert.ok(hits.omit >= 3 && hits.sub >= 3 && hits.rep >= 2, 'catches errors'); assert.equal(fp, 0, 'no flags on clean takes'); // wrong words were 2/6 before the GOP check (phase 6)
assert.ok(Array.isArray(v2.unsure()), 'unsure() lists the uncertain wrong words of the last take');
console.log('omit-v2 tests ok');
