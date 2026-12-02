// Per-site features for training small on-device tajwid heads (the app's encoder-probe format, src/tajwid-qprobe.json).
// For every checkable tajwid site of every clip: pooled Zipformer encoder rows (mean|max over [start-2, start+10) and
// over the site's own span), the app's duration ratio, emit score, reference ratio and whether the shipped judge flags it.
//   SRC=qdat|clean|iqra SHARD=i/n node tools/bench/site-feats.mjs NAME [FRONT_JSON]
// Writes /workspace/bench-data/sites/NAME.SRC.SHARD.{f32,jsonl} (2048 floats per site; jsonl row per site).
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { logprobs } from './model.mjs';
import { tj, corpus, TOKENS, encodePhonemes, refOf, judgeAyah, ruleOf } from './tajwid-run.mjs';
import { applyFront48 } from './front.mjs';
const OUT = '/workspace/bench-data/sites'; fs.mkdirSync(OUT, { recursive: true });
const [name = 'base', frontJ = '{}'] = process.argv.slice(2); const front = JSON.parse(frontJ);
const SRC = process.env.SRC || 'qdat'; const [shard, nShard] = (process.env.SHARD || '0/1').split('/').map(Number);
const rd = (f) => { const b = fs.readFileSync(f); return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4).slice(); };
const up48 = (x) => { const u = execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'f32le', '-ar', '16000', '-ac', '1', '-i', '-', '-af', 'aresample=resampler=soxr', '-ar', '48000', '-f', 'f32le', '-'], { input: Buffer.from(x.buffer), maxBuffer: 1 << 30 }); return new Float32Array(u.buffer, u.byteOffset, u.byteLength / 4).slice(); };
const JOPT = { judge: { refFallback: 'med' } };
// clip list: {id, s, a, pcm(), w0 (first word), label(i)?}
let clips = [];
const QL = { 11: ['munfasil', (x) => +x.separate_madd < 4], 13: ['ghunna', (x) => +x.noon_moshaddadah_len === 0], 16: ['ikhfa', (x) => +x.noon_mokhfah_len < 2], 26: ['qalqala', (x) => +x.qalqalah === 0],
  1: ['long', (x) => +x.qalo_alif_len >= 3], 3: ['long', (x) => +x.qalo_waw_len >= 3], 5: ['long', (x) => +x.laa_alif_len >= 3], 20: ['long', (x) => +x.allam_alif_len >= 3] };
if (SRC === 'qdat') {
  for (const x of JSON.parse(fs.readFileSync('/workspace/bench-data/qdat/labels.json', 'utf8'))) clips.push({ id: x.id, s: 5, a: 109, w0: 7, set: parseInt(x.id[0], 16) < 8 ? 'dev' : 'test', lab: x, file: `/workspace/bench-data/qdat/wav/${x.id}.f32` });
} else if (SRC === 'clean') {
  const RB = '/workspace/bench-data/rb';
  for (const f of fs.readdirSync(`${RB}/audio`).filter((f) => f.endsWith('.f32')).sort()) { const [rec, s, a] = f.slice(0, -4).split('-'); clips.push({ id: f.slice(0, -4), rec, s: +s, a: +a, w0: 0, file: `${RB}/audio/${f}`, file48: `${RB}/audio48/${f}` }); }
} else {
  const D = '/workspace/bench-data/iqra/qd';
  for (const x of JSON.parse(fs.readFileSync(D + '/quranic_dev.json', 'utf8'))) clips.push({ id: x.id, s: x.s, a: x.a, w0: 0, file: `${D}/${x.id}.f32` });
}
const shifted = (page, off) => { const sh = (rows) => (rows || []).filter((x) => x[0] >= off).map((x) => [x[0] - off, ...x.slice(1)]); return { tj: sh(page.tj), all: sh(page.all), band: sh(page.band), mt: Object.fromEntries(Object.entries(page.mt || {}).filter(([k]) => +k >= off).map(([k, v]) => [+k - off, v])) }; };
const fF = fs.openSync(`${OUT}/${name}.${SRC}.${shard}.f32`, 'w'); const fJ = fs.openSync(`${OUT}/${name}.${SRC}.${shard}.jsonl`, 'w');
const pool = (enc, T, lo, hi, out, o) => { lo = Math.max(0, lo); hi = Math.min(T, hi); if (!(hi > lo)) { out.fill(NaN, o, o + 1024); return; } for (let d = 0; d < 512; d++) { let s = 0, m = -Infinity; for (let t = lo; t < hi; t++) { const v = enc[t * 512 + d]; s += v; if (v > m) m = v; } out[o + d] = s / (hi - lo); out[o + 512 + d] = m; } };
let n = 0;
for (const [ci, c] of clips.entries()) {
  if (ci % nShard !== shard) continue;
  const fullRef = refOf(c.s, c.a); if (!fullRef) continue;
  const ay = corpus.surahs[c.s - 1].ayahs[c.a - 1];
  const full = tj.ayahTokens(ay, encodePhonemes, TOKENS); if (!full) continue;
  const at = c.w0 ? tj.ayahTokens({ w: ay.w.slice(c.w0) }, encodePhonemes, TOKENS) : full;
  const off = c.w0 ? full.wi.findIndex((w) => w >= c.w0) : 0;
  const ref = c.w0 ? shifted(fullRef, off) : fullRef;
  let pcm = rd(c.file);
  if (Object.keys(front).length) pcm = await applyFront48(c.file48 && fs.existsSync(c.file48) ? rd(c.file48) : up48(pcm), { mic: 'current', ...front }, c.id);
  const r = await logprobs(pcm); if (!r.enc) continue;
  const res = judgeAyah(r, at, ref, JOPT); if (!res) continue;
  const flagged = new Map(res.issues.map((x) => [x.i, x.kind + (x.sub ? ':' + x.sub : '')]));
  const tjr = new Map((ref.tj || []).map((x) => [x[0], x[2]])); const band = new Map((ref.band || []).map((x) => [x[0], x[4]]));
  for (const x of res.m.rows) {
    const k = tj.tokenClass(at.toks[x.i]); if (k === 'other' || x.i === 0 || x.i === at.ids.length - 1) continue;
    let rule = ruleOf(at, x.i, ref); if (rule === 'qalqala-end' ? !x.final : x.final) continue;
    const s0 = res.al.start[x.i]; const sp = res.al.start[x.i - 1], sn = res.al.start[x.i + 1];
    const v = new Float32Array(2048); pool(r.enc, r.T, s0 - 2, s0 + 10, v, 0); pool(r.enc, r.T, sp, sn, v, 1024);
    let label = null;
    if (SRC === 'qdat' && QL[x.i]) label = QL[x.i][1](c.lab) ? 1 : 0;
    else if (SRC === 'clean') label = 0;
    fs.writeSync(fF, Buffer.from(v.buffer));
    fs.writeSync(fJ, JSON.stringify({ src: SRC, id: c.id, rec: c.rec, set: c.set, s: c.s, a: c.a, i: x.i, fi: x.i + off, tok: at.toks[x.i], k, rule, r: x.r, emit: x.emit, poor: res.m.poor, s0, T: r.T, refH: tjr.get(x.i) ?? null, refB: band.get(x.i) ?? null, app: flagged.get(x.i) ?? null, label }) + '\n');
    n++;
  }
}
console.log('sites', n);
