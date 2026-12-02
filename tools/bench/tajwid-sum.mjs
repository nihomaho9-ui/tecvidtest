// Merge and print tajwid bench results: node tools/bench/tajwid-sum.mjs NAME...   (clean shards + qdat)
import fs from 'node:fs';
const RB = process.env.RB || '/workspace/bench-data/rb', QD = process.env.QDAT || '/workspace/bench-data/qdat';
const rules = ['muttasil', 'munfasil', 'lazim', 'ghunna', 'ikhfa', 'qalqala-end', 'qalqala-mid', 'long'];
const cell = (v) => (v ? `${(100 * v[0] / v[1]).toFixed(1)}% ${v[0]}/${v[1]}` : '-').padStart(15);
for (const name of process.argv.slice(2)) {
  const parts = fs.readdirSync(`${RB}/tj`).filter((f) => f === `clean-${name}.json` || f.startsWith(`clean-${name}.s`)).map((f) => JSON.parse(fs.readFileSync(`${RB}/tj/${f}`)));
  const S = {}; let ms = 0, dur = 0, n = 0;
  for (const p of parts) { ms += p.ms; dur += p.dur; n += p.n; for (const [k, o] of Object.entries(p.S)) for (const [r, v] of Object.entries(o)) { S[k] ??= {}; S[k][r] ??= [0, 0]; S[k][r][0] += v[0]; S[k][r][1] += v[1]; } }
  console.log(`== ${name}: clean ${n} ayahs ${(dur / 60).toFixed(0)} min, ${(dur / (ms / 1000)).toFixed(1)}x realtime/core`);
  console.log('clean FA'.padEnd(14), rules.map((k) => k.padStart(15)).join(''));
  for (const k of Object.keys(S).sort()) console.log(k.padEnd(14), rules.map((t) => cell(S[k][t])).join(''));
  const qf = `${QD}/res-${name}.json`;
  if (fs.existsSync(qf)) { const q = JSON.parse(fs.readFileSync(qf)); const map = { munfasil: 'munfasil', ghunna: 'ghunna', ikhfa: 'ikhfa', qalqala: 'qalqala-end', long: 'long' };
    for (const k of Object.keys(q.S).sort()) console.log(('qdat ' + k).padEnd(14), rules.map((t) => { const src = Object.entries(map).find(([, v]) => v === t)?.[0]; return cell(src ? q.S[k][src] : null); }).join(''), k.endsWith('ok') ? cell(q.S[k].unlabelled) + ' (other sites)' : ''); }
}
