// The app's per-ayah tajwid check (src/tajwid.ts check()) for offline benches.
import fs from 'node:fs';
import * as tj from '../../src/tajwid-core.js';
import { core } from './model.mjs';
const REPO = process.env.TARTIL_REPO || new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
export const QPROBE = JSON.parse(fs.readFileSync(REPO + '/src/tajwid-qprobe.json', 'utf8'));
export const QMID = JSON.parse(fs.readFileSync(REPO + '/src/tajwid-qmid.json', 'utf8'));
export const corpus = JSON.parse(fs.readFileSync(REPO + '/public/corpus.json', 'utf8'));
export const { TOKENS, encodePhonemes } = core;
tj.setEquivalence(TOKENS);
export { tj };
const pageIdx = JSON.parse(fs.readFileSync(REPO + '/public/pg/index.json', 'utf8'));
const pages = new Map();
/** Husary/band reference for s:a from public/tj/<page>.json (what the app fetches), or null. */
export function refOf(s, a) {
  for (const p of pageList(s, a)) {
    if (!pages.has(p)) { const f = `${REPO}/public/tj/${p}.json`; pages.set(p, fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null); }
    const hit = pages.get(p)?.ayahs.find((x) => x.s === s && x.a === a); if (hit) return hit;
  }
  return null;
}
const pageOf = new Map(); pageIdx.pages.forEach((list, i) => { for (const [s, a] of list) pageOf.set(`${s}:${a}`, i + 1); });
function pageList(s, a) { const p = pageOf.get(`${s}:${a}`); return p ? [p] : []; }
export function judgeAyah({ lp, T, enc }, at, ref, opt = {}) {
  const al = tj.alignAyah(lp, T, at.ids); if (!al) return null;
  const llr = (i) => { const alt = tj.errorVariant(at.toks[i], tj.tokenClass(at.toks[i])); const id = alt === undefined ? -1 : TOKENS.indexOf(alt); return id >= 0 ? tj.siteLLR(lp, T, at.ids, al, i, id) : NaN; };
  const qprobe = enc ? (i) => tj.qprobeScore(enc, T, al.start[i], QPROBE) : undefined;
  const qmid = enc ? (i) => tj.qprobeScore(enc, T, al.start[i], QMID) : undefined;
  const m = tj.measure(al, at);
  const issues = tj.judge(m, ref, { llr, at, qprobe, qmid, munfasil: opt.munfasil ?? 4, bandMode: tj.BAND_MODES, ...(opt.judge || {}) });
  return { m, al, issues };
}
/** Rule name of token i as reported in the benches. */
export function ruleOf(at, i, ref) {
  const k = tj.tokenClass(at.toks[i]);
  if (k === 'madd2') return 'long';
  if (k === 'madd6') return 'lazim';
  if (k.startsWith('madd')) { const t = tj.maddType(at, i, ref?.mt); return t === 'munfasil' ? 'munfasil' : t === 'lazim' ? 'lazim' : 'muttasil'; }
  if (k === 'qalqala') return at.wi[i] === at.wi[at.wi.length - 1] ? 'qalqala-end' : 'qalqala-mid';
  return k;
}
