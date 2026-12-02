// Tajwid judge on qdat_bench (obadx/qdat_bench, Apache-2.0): 159 real learners reciting 5:109 (words 7-14), with
// human labels per rule. Runs the app's own path (src/tajwid.ts check()): model -> alignAyah -> judge() with the
// Husary page reference (public/tj/126.json), siteLLR, the qalqala probes and BAND_MODES.
//   node tools/bench/tajwid-qdat.mjs NAME FRONT_JSON      e.g. '{"mic":"current","noise":"PCAFETER","snr":10}'
// Writes /workspace/bench-data/qdat/res-NAME.json and prints per-rule recall (errors caught) / false-flag rate.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { logprobs, core } from './model.mjs';
import * as tj from '../../src/tajwid-core.js';
import { applyFront48 } from './front.mjs';
const REPO = process.env.TARTIL_REPO || new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
const DATA = process.env.QDAT || '/workspace/bench-data/qdat';
const [name = 'base', frontJ = '{}', optJ = '{}'] = process.argv.slice(2); const front = JSON.parse(frontJ); const jopt = JSON.parse(optJ);
const QPROBE = JSON.parse(fs.readFileSync(REPO + '/src/tajwid-qprobe.json', 'utf8'));
const QMID = JSON.parse(fs.readFileSync(REPO + '/src/tajwid-qmid.json', 'utf8'));
const corpus = JSON.parse(fs.readFileSync(REPO + '/public/corpus.json', 'utf8'));
const { TOKENS, encodePhonemes } = core;
tj.setEquivalence(TOKENS);
const W0 = 7; // the clips start at قَالُوا (word 7)
const ayah = { w: corpus.surahs[4].ayahs[108].w.slice(W0) };
const full = tj.ayahTokens(corpus.surahs[4].ayahs[108], encodePhonemes, TOKENS);
const at0 = tj.ayahTokens(ayah, encodePhonemes, TOKENS);
const OFF = full.wi.findIndex((w) => w >= W0);
for (let i = 0; i < at0.toks.length; i++) if (at0.toks[i] !== full.toks[i + OFF]) throw new Error('token remap mismatch at ' + i);
const page = JSON.parse(fs.readFileSync(REPO + '/public/tj/126.json', 'utf8')).ayahs.find((x) => x.s === 5 && x.a === 109);
const sh = (rows) => rows.filter((x) => x[0] >= OFF).map((x) => [x[0] - OFF, ...x.slice(1)]);
const ref = { tj: sh(page.tj), all: sh(page.all), band: sh(page.band), mt: Object.fromEntries(Object.entries(page.mt).filter(([k]) => +k >= OFF).map(([k, v]) => [+k - OFF, v])) };
// Labelled sites (suffix token index) and what counts as a mistake (same mapping as lab/tajwid/validate.mjs).
const QL = { 11: ['munfasil', (x) => +x.separate_madd < 4], 13: ['ghunna', (x) => +x.noon_moshaddadah_len === 0], 16: ['ikhfa', (x) => +x.noon_mokhfah_len < 2], 26: ['qalqala', (x) => +x.qalqalah === 0],
  1: ['long', (x) => +x.qalo_alif_len >= 3], 3: ['long', (x) => +x.qalo_waw_len >= 3], 5: ['long', (x) => +x.laa_alif_len >= 3], 20: ['long', (x) => +x.allam_alif_len >= 3] };
for (const [i, [k]] of Object.entries(QL)) { const c = tj.tokenClass(at0.toks[+i]); if (!(k === 'long' ? c === 'madd2' : k === 'munfasil' ? c === 'madd4' : c === k)) throw new Error(`site ${i} is ${c}, want ${k}`); }

async function toPcm(id) {
  const b = fs.readFileSync(`${DATA}/wav/${id}.f32`); let x = new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4).slice();
  if (!Object.keys(front).length) return x;
  // phone path: the 16 kHz recording played into a 48 kHz mic (ffmpeg soxr up-sampling), optional room noise, then the worklet
  const up = execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'f32le', '-ar', '16000', '-ac', '1', '-i', '-', '-af', 'aresample=resampler=soxr', '-ar', '48000', '-f', 'f32le', '-'], { input: Buffer.from(x.buffer), maxBuffer: 1 << 30 });
  x = new Float32Array(up.buffer, up.byteOffset, up.byteLength / 4).slice();
  return applyFront48(x, { mic: 'current', ...front }, id);
}
const labels = JSON.parse(fs.readFileSync(`${DATA}/labels.json`, 'utf8'));
const S = {}; const add = (set, kind, isErr, hit) => { const k = `${set} ${isErr ? 'err' : 'ok'}`; S[k] ??= {}; S[k][kind] ??= [0, 0]; S[k][kind][1]++; if (hit) S[k][kind][0]++; };
const rows = []; let ms = 0, dur = 0, noAlign = 0;
for (const x of labels) {
  const pcm = await toPcm(x.id); const r = await logprobs(pcm); ms += r.ms; dur += pcm.length / 16000;
  const { lp, T, enc } = r; const at = at0; const al = tj.alignAyah(lp, T, at.ids);
  let issues = [];
  if (al) {
    const llr = (i) => { const alt = tj.errorVariant(at.toks[i], tj.tokenClass(at.toks[i])); const id = alt === undefined ? -1 : TOKENS.indexOf(alt); return id >= 0 ? tj.siteLLR(lp, T, at.ids, al, i, id) : NaN; };
    const qprobe = enc ? (i) => tj.qprobeScore(enc, T, al.start[i], QPROBE) : undefined;
    const qmid = enc ? (i) => tj.qprobeScore(enc, T, al.start[i], QMID) : undefined;
    issues = tj.judge(tj.measure(al, at), ref, { llr, at, qprobe, qmid, munfasil: 4, bandMode: tj.BAND_MODES, ...jopt });
  } else noAlign++;
  const set = parseInt(x.id[0], 16) < 8 ? 'dev' : 'test';
  for (const [i, [kind, isErr]] of Object.entries(QL)) add(set, kind, isErr(x), issues.some((z) => z.i === +i));
  const other = issues.filter((z) => !QL[z.i]).length; add(set, 'unlabelled', false, other > 0);
  rows.push({ id: x.id, set, issues: issues.map((z) => [z.i, z.kind, z.sub, Math.round(z.r * 100) / 100]) });
}
fs.writeFileSync(`${DATA}/res-${name}.json`, JSON.stringify({ name, front, S, rows, ms, dur, noAlign }));
const kinds = ['munfasil', 'ghunna', 'ikhfa', 'qalqala', 'long', 'unlabelled'];
console.log(`== ${name} ${frontJ}  ${(dur / (ms / 1000)).toFixed(1)}x realtime, no alignment ${noAlign}`);
console.log(''.padEnd(10), kinds.map((k) => k.padStart(13)).join(''));
for (const k of Object.keys(S).sort()) console.log(k.padEnd(10), kinds.map((t) => { const v = S[k][t]; return (v ? `${(100 * v[0] / v[1]).toFixed(0)}% ${v[0]}/${v[1]}` : '-').padStart(13); }).join(''));
