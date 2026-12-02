// node addgop-js.mjs BASE SET OUT [TIMES] -> BASE + src/gop.ts flags (dedup within 1 word of an existing issue).
// SET is the v2 run that owns lp/SET/*.f32. TIMES (default: SET) supplies word times for the alignment window; pass the
// main-engine result set (cur, cur_h, curcafe10, …) so windows follow its locks, not v2's (phase 9).
import fs from 'node:fs';
const REPO = new URL('../../../', import.meta.url).pathname; const RB = process.env.RB || '/workspace/bench-data/rb';
const [B, SET, OUT, TIMES] = process.argv.slice(2);
const { gopFlags } = await import(REPO + 'src/gop.ts');
const ref = JSON.parse(fs.readFileSync(REPO + 'public/tilawa-v2/ref-v3.json')); const A = new Map(ref.ayahs.map((x) => [`${x.s}:${x.a}`, x]));
const cases = new Map(JSON.parse(fs.readFileSync(RB + '/cases.json')).map((c) => [c.id, c]));
const load = (n) => { const m = new Map(); for (const f of fs.readdirSync(`${RB}/res/${n}`)) for (const l of fs.readFileSync(`${RB}/res/${n}/${f}`, 'utf8').split('\n')) if (l) { const r = JSON.parse(l); m.set(r.id, r); } return m; };
const base = load(B), v2 = load(SET), times = load(TIMES || SET); const o = []; let n = 0;
for (const [id, r] of base) {
  const c = cases.get(id), b = v2.get(id), tw = times.get(id), s = c.exp.surah; const add = [];
  const p = `${RB}/lp/${SET}/${id}.f32`;
  if (b && !b.err && tw && !tw.err && fs.existsSync(p)) {
    const buf = fs.readFileSync(p); const lp = new Float32Array(buf.buffer, buf.byteOffset, buf.length / 4); const heard = new Map();
    for (const [k, t] of Object.entries(tw.words)) { const [ks, ka] = k.split(':').map(Number); if (ks === s) { if (!heard.has(ka)) heard.set(ka, []); heard.get(ka).push(t); } }
    for (const f of gopFlags(lp, 38, heard, (a) => A.get(`${s}:${a}`), c.exp.ayah)) {
      if ([...r.issues, ...add].some((j) => j.s === s && j.a === f.ayah && Math.abs((j.w ?? -9) - f.word0) <= 1)) continue;
      add.push({ s, a: f.ayah, w: f.word0, kind: 'possible_substitution', src: 'gop', g: f.gop }); n++;
    }
  }
  o.push(JSON.stringify({ ...r, issues: [...r.issues, ...add] }));
}
fs.mkdirSync(`${RB}/res/${OUT}`, { recursive: true }); fs.writeFileSync(`${RB}/res/${OUT}/w0.jsonl`, o.join('\n') + '\n'); console.log(OUT, 'added', n);
