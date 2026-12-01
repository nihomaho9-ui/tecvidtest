// Recitation bench worker for @tilawa/core 2.x (v2 CC BY 4.0 listeners): same cases/front-end as worker.mjs, output in
// runClip's format so score.mjs compares it with the app. Session = startMemorization over the case's expected passage.
//   TILAWA2=/path/to/tilawa/packages/tilawa-core node worker-v2.mjs CASES OUT '{"tier":"lite"|"full","front":...}'
import fs from 'node:fs'; import { assemble } from './clip.mjs'; import { frontEnd } from '../bench/front.mjs';
const T2 = process.env.TILAWA2 || '/workspace/research/tilawa/packages/tilawa-core';
const { createTilawa } = await import(T2 + '/dist/node.js');
// LPDIR=dir: also save the listener's per-frame log_probs (40 ms frames x 38 symbols, f32) for offline GOP scoring.
const LPDIR = process.env.LPDIR; let LP = [];
if (LPDIR) { fs.mkdirSync(LPDIR, { recursive: true }); const ortn = await import(T2 + '/node_modules/onnxruntime-node/dist/index.js'); const P = (ortn.default ?? ortn).InferenceSession.prototype; const run0 = P.run;
  P.run = async function (...a) { const o = await run0.apply(this, a); const t = o.log_probs; if (t) LP.push(Float32Array.from(t.data)); return o; }; }
const [casesF, outF, variantJ] = process.argv.slice(2); const cases = JSON.parse(fs.readFileSync(casesF)); const variant = JSON.parse(variantJ || '{}');
const tier = variant.tier || 'lite';
const tilawa = await createTilawa({ modelDir: `/workspace/models/tilawa-v2/${tier}`, threads: 1 });
const corpus = JSON.parse(fs.readFileSync(new URL('../../public/corpus.json', import.meta.url))); const NW = (su, a) => corpus.surahs[su - 1].ayahs[a - 1].w.length;
const KIND = { wrong_word: 'wrong', omitted_word: 'omitted', added_word: 'added', skipped_passage: 'skipped' };
for (const c of cases) {
  try {
    const pcm = await frontEnd(c, variant.front, assemble);
    LP = [];
    const sess = tilawa.startMemorization({ surah: c.exp.surah, fromAyah: c.exp.ayah, toAyah: c.exp.ayahEnd });
    const words = {}; const ev = []; const trace = []; let wall = 0, maxFeed = 0;
    const inP = (w) => w.surah === c.exp.surah && w.ayah >= c.exp.ayah && w.ayah <= c.exp.ayahEnd;
    const take = (es) => { for (const e of es) { ev.push(e); if (e.type === 'position' && e.observed?.[0]) trace.push([e.timeMs / 1000, e.state[0], e.observed[0].word.ayah, e.observed[0].word.word, e.observed[0].span.start.ayah, e.observed[0].span.start.word]); const o = e.type === 'position' && (e.state === 'locked' || e.state === 'ambiguous') ? e.observed?.[0] : null; if (!o || !inP(o.span.start) || !inP(o.span.end)) continue;
      let { ayah: a, word: k } = o.span.start; const end = o.span.end;
      while (a < end.ayah || (a === end.ayah && k <= end.word)) { const key = `${c.exp.surah}:${a}:${k - 1}`; if (words[key] == null) words[key] = e.timeMs / 1000; k++; if (k > NW(c.exp.surah, a)) { a++; k = 1; } } } };
    for (let i = 0; i < pcm.length; i += 7680) { const t0 = performance.now(); take(await sess.pushAudio(pcm.subarray(i, i + 7680), 16000)); const dt = performance.now() - t0; wall += dt; maxFeed = Math.max(maxFeed, dt); }
    const t0 = performance.now(); take(await sess.end()); wall += performance.now() - t0;
    const conf = new Map(); for (const e of ev) if (e.type === 'checker') conf.set(e.id, e);
    const issues = [...conf.values()].filter((e) => e.state === 'confirmed').map((e) => ({ s: e.location.surah, a: e.location.ayah, w: e.location.word - 1, kind: KIND[e.errorClass] || e.errorClass, t: e.timeMs / 1000 }));
    sess.dispose?.();
    if (LPDIR) { const n = LP.reduce((x, y) => x + y.length, 0); const all = new Float32Array(n); let o = 0; for (const x of LP) { all.set(x, o); o += x.length; } fs.writeFileSync(`${LPDIR}/${c.id}.f32`, Buffer.from(all.buffer)); }
    const cands = [...conf.values()].filter((e) => e.state !== 'confirmed').map((e) => ({ s: e.location.surah, a: e.location.ayah, w: e.location.word - 1, kind: KIND[e.errorClass] || e.errorClass, state: e.state, conf: Math.round(e.confidence * 1000) / 1000 }));
    for (const [k, e] of conf) { const x = issues.find((i) => i.s === e.location.surah && i.a === e.location.ayah && i.w === e.location.word - 1); if (x && e.state === 'confirmed') x.conf = Math.round(e.confidence * 1000) / 1000; void k; }
    fs.appendFileSync(outF, JSON.stringify({ id: c.id, issues, cands, words, trace, engineWords: Object.keys(words).length, wall, maxFeed, dur: pcm.length / 16000 }) + '\n');
  } catch (e) { fs.appendFileSync(outF, JSON.stringify({ id: c.id, err: String(e) }) + '\n'); }
}
