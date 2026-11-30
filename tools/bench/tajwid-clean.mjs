// False flags of the tajwid judge on clean professional recitation (every checkable site is a negative).
// Audio: the recitation-bench clips (EveryAyah/quran.com: alafasy, husary, minshawi, sudais), one ayah per clip.
//   node tools/bench/tajwid-clean.mjs NAME FRONT_JSON [JUDGE_OPT_JSON]
// FRONT: {} = 16 kHz ffmpeg; {"mic":"v34"|"current", "noise":ENV, "snr":dB} = 48 kHz copy through the mic worklet.
import fs from 'node:fs';
import { logprobs } from './model.mjs';
import { tj, corpus, TOKENS, encodePhonemes, refOf, judgeAyah, ruleOf } from './tajwid-run.mjs';
import { applyFront48 } from './front.mjs';
const RB = process.env.RB || '/workspace/bench-data/rb';
const [name = 'base', frontJ = '{}', optJ = '{}'] = process.argv.slice(2); const front = JSON.parse(frontJ); const opt = JSON.parse(optJ);
const QASR = new Set(); // all four bench qaris read munfasil at 4-5 counts
const rd = (f) => { const b = fs.readFileSync(f); return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4).slice(); };
const files = fs.readdirSync(`${RB}/audio`).filter((f) => f.endsWith('.f32')).sort();
const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
const [shard, nShard] = (process.env.SHARD || '0/1').split('/').map(Number);
const S = {}; const add = (rec, rule, hit) => { const k = rec === 'husary' ? 'husary' : 'others'; S[k] ??= {}; S[k][rule] ??= [0, 0]; S[k][rule][1]++; if (hit) S[k][rule][0]++; };
let ms = 0, dur = 0, n = 0, noRef = 0, noAl = 0; const flags = [];
for (const [fi, f] of files.entries()) {
  if (only && !only.test(f)) continue;
  if (fi % nShard !== shard) continue;
  const [rec, s, a] = f.slice(0, -4).split('-'); const S_ = +s, A = +a;
  const ref = refOf(S_, A); if (!ref) { noRef++; continue; }
  let pcm;
  if (!Object.keys(front).length) pcm = rd(`${RB}/audio/${f}`);
  else pcm = await applyFront48(rd(`${RB}/audio48/${f}`), front, f);
  const at = tj.ayahTokens(corpus.surahs[S_ - 1].ayahs[A - 1], encodePhonemes, TOKENS); if (!at) continue;
  const r = await logprobs(pcm); ms += r.ms; dur += pcm.length / 16000; n++;
  const res = judgeAyah(r, at, ref, opt); if (!res) { noAl++; continue; }
  const flagged = new Set(res.issues.map((x) => x.i));
  for (const x of res.m.rows) {
    const k = tj.tokenClass(at.toks[x.i]); if (k === 'other' || x.i === 0) continue;
    const rule = ruleOf(at, x.i, ref);
    if (rule === 'qalqala-end' ? !x.final : x.final) continue;
    if (rule === 'munfasil' && QASR.has(rec)) continue;
    add(rec, rule, flagged.has(x.i));
  }
  for (const z of res.issues) flags.push([f, z.i, z.kind, z.sub, Math.round(z.r * 100) / 100]);
}
fs.mkdirSync(`${RB}/tj`, { recursive: true });
fs.writeFileSync(`${RB}/tj/clean-${name}${nShard > 1 ? `.s${shard}` : ''}.json`, JSON.stringify({ name, front, opt, S, flags, ms, dur, n, noRef, noAl }));
if (nShard > 1) process.exit(0);
const rules = ['muttasil', 'munfasil', 'lazim', 'ghunna', 'ikhfa', 'qalqala-end', 'qalqala-mid', 'long'];
console.log(`== clean ${name} ${frontJ} ${optJ}: ${n} ayahs, ${(dur / 60).toFixed(0)} min, ${(dur / (ms / 1000)).toFixed(1)}x realtime, no ref ${noRef}, no align ${noAl}`);
console.log('false flags'.padEnd(12), rules.map((k) => k.padStart(14)).join(''));
for (const k of Object.keys(S).sort()) console.log(k.padEnd(12), rules.map((t) => { const v = S[k][t]; return (v ? `${(100 * v[0] / v[1]).toFixed(1)}% ${v[0]}/${v[1]}` : '-').padStart(14); }).join(''));
