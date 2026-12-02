// Re-run the app's finished-ayah checks (src/main.ts checkFinishedAyah, mirrored in engine.mjs) offline from the
// verdict snapshots a bench run stored, with other thresholds. No model run needed.
//   node app-resim.mjs RUN [dev|held|all] '{"fineDist":0.25,...}'
import fs from 'node:fs';
export const DEFAULT = { lostDist: 0.5, fineDist: 0.25, skipHeard: 0.35, subDist: 0.6, subMargin: 0.5, unsureFine: true };
export function appChecks(v, su, a, P = DEFAULT) {
  // v: [[word,state,heard,dist,margin,...]] of ayah a (sorted by word)
  v = [...v].sort((x, y) => x[0] - y[0]).map((x) => ({ word: x[0], state: x[1], heardRatio: x[2], distance: x[3], margin: x[4] }));
  const found = []; if (v.length < 3) return found;
  const lost = (x) => x.state === 'skipped' || (x.state === 'wrong' && x.distance >= P.lostDist);
  let k = v.length; while (k > 0 && lost(v[k - 1])) k--;
  if (k < v.length && k > 0 && v[k - 1].state !== 'skipped') found.push({ s: su, a, w: v[k].word, kind: 'possible_omission', src: 'app_tail' });
  const fine = (x) => !!x && (x.state === 'ok' || (P.unsureFine && x.state === 'unsure')) && x.distance <= P.fineDist;
  for (let i = 1; i < k - 1; i++) { const x = v[i]; if (!fine(v[i - 1]) || !fine(v[i + 1])) continue;
    if (x.state === 'skipped' && x.heardRatio <= P.skipHeard) found.push({ s: su, a, w: x.word, kind: 'possible_omission', src: 'app_inner' });
    else if (x.state === 'wrong' && x.distance >= P.subDist && x.margin >= P.subMargin) found.push({ s: su, a, w: x.word, kind: 'possible_substitution', src: 'app_inner' }); }
  return found;
}
export function resim(r, P) {
  const keep = r.issues.filter((i) => i.src !== 'app_tail' && i.src !== 'app_inner');
  const seen = new Set();
  for (const sn of r.snaps || []) { if (sn.why !== 'start') continue; const [su, a1] = sn.at.split(':').map(Number); const a = a1 - 1; const key = su + ':' + a; if (seen.has(key) || a < 1) continue; seen.add(key);
    for (const f of appChecks(sn.v, su, a, P)) if (!keep.some((i) => !i.note && i.s === f.s && i.a === f.a && Math.abs((i.w ?? -99) - f.w) <= 1)) keep.push(f); }
  return { ...r, issues: keep };
}
const H = (c) => [...c.r + c.s + ':' + c.b].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) % 1000, 0);
export function score(name, subset, P) {
  const cases = new Map(JSON.parse(fs.readFileSync('cases.json')).map((c) => [c.id, c]));
  const rows = {};
  for (const f of fs.readdirSync('res/' + name)) for (const l of fs.readFileSync('res/' + name + '/' + f, 'utf8').split('\n')) { if (!l) continue; let r = JSON.parse(l); if (r.err) continue; const c = cases.get(r.id);
    if (subset === 'dev' && H(c) % 3 !== 0) continue; if (subset === 'held' && H(c) % 3 === 0) continue;
    if (P) r = resim(r, P);
    const iss = r.issues.filter((i) => !i.note); const inT = (i) => i.s === c.s && i.a === c.b; const x = (rows[c.kind] ??= { n: 0, fp: 0, det: 0 }); x.n++;
    if (c.kind === 'clean' || c.kind === 'restart') x.fp += iss.length > 0 ? 1 : 0;
    else if (c.kind === 'skip') x.det += iss.length > 0 ? 1 : 0;
    else if (c.kind === 'order') x.det += iss.length > 0 ? 1 : 0;
    else if (c.kind === 'rep') x.det += r.issues.some(inT) ? 1 : 0;
    else x.det += iss.some(inT) ? 1 : 0; }
  return rows;
}
if (process.argv[1].endsWith('app-resim.mjs')) {
  const [name, subset = 'all', pj] = process.argv.slice(2); const P = pj ? { ...DEFAULT, ...JSON.parse(pj) } : null;
  const rows = score(name, subset, P);
  for (const [k, x] of Object.entries(rows)) console.log(k.padEnd(8), `n=${x.n}`, k === 'clean' || k === 'restart' ? `clipsWithFalseFlag=${x.fp} (${(100 * x.fp / x.n).toFixed(1)}%)` : `detected=${(100 * x.det / x.n).toFixed(1)}%`);
}
