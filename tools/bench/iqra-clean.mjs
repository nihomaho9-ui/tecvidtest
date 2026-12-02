// Word tracking + false flags on non-professional readers: IqraEval/Iqra_train dev clips whose text is one whole
// ayah (667 clips, CC BY-NC 4.0; picked by /workspace/bench-data/iqra/match.py). No mistakes are labelled, so every
// hard flag counts as a false flag (an upper bound: some readers do slip).
//   SHARD=i/n node tools/bench/iqra-clean.mjs NAME [VARIANT_JSON]     then: node tools/bench/iqra-clean.mjs --sum NAME
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
const DIR = process.env.IQRA || '/workspace/bench-data/iqra/qd';
const OUT = DIR + '/../res'; fs.mkdirSync(OUT, { recursive: true });
if (process.argv[2] === '--sum') {
  for (const name of process.argv.slice(3)) {
    const rows = fs.readdirSync(OUT).filter((f) => f.startsWith(name + '.')).flatMap((f) => fs.readFileSync(`${OUT}/${f}`, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)));
    const n = rows.length, words = rows.reduce((a, r) => a + r.words, 0), total = rows.reduce((a, r) => a + r.total, 0);
    const ff = rows.filter((r) => r.hard > 0).length, full = rows.filter((r) => r.words === r.total).length;
    const wall = rows.reduce((a, r) => a + r.wall, 0), dur = rows.reduce((a, r) => a + r.dur, 0);
    console.log(`== ${name}: ${n} clips; words revealed ${(100 * words / total).toFixed(1)}% (${words}/${total}); whole ayah revealed ${(100 * full / n).toFixed(1)}%; clips with a hard flag ${(100 * ff / n).toFixed(1)}% (${ff}); ${(dur / (wall / 1000)).toFixed(1)}x realtime`);
  }
  process.exit(0);
}
const [name = 'base', vj = '{}'] = process.argv.slice(2); const variant = { slipHead: false, app: true, ...JSON.parse(vj) };
const [shard, nShard] = (process.env.SHARD || '0/1').split('/').map(Number);
const { makeSession, runClip } = await import('../recitation-bench/engine.mjs');
const { applyFront48 } = await import('./front.mjs');
const list = JSON.parse(fs.readFileSync(DIR + '/quranic_dev.json', 'utf8'));
const sess = await makeSession(variant); const outF = `${OUT}/${name}.${shard}.jsonl`;
const done = new Set(fs.existsSync(outF) ? fs.readFileSync(outF, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l).id) : []);
for (const [i, x] of list.entries()) {
  if (i % nShard !== shard || done.has(x.id)) continue;
  const b = fs.readFileSync(`${DIR}/${x.id}.f32`); let pcm = new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4).slice();
  if (variant.front) {
    const up = execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'f32le', '-ar', '16000', '-ac', '1', '-i', '-', '-af', 'aresample=resampler=soxr', '-ar', '48000', '-f', 'f32le', '-'], { input: Buffer.from(pcm.buffer), maxBuffer: 1 << 30 });
    pcm = await applyFront48(new Float32Array(up.buffer, up.byteOffset, up.byteLength / 4).slice(), variant.front, x.id);
  }
  const padded = new Float32Array(pcm.length + 16000); padded.set(pcm, 8000);
  const r = await runClip(sess, padded, { surah: x.s, ayah: x.a, ayahEnd: x.a }, true);
  const total = sess.total(x.s, x.a); const words = Object.keys(r.words).filter((k) => k.startsWith(`${x.s}:${x.a}:`)).length;
  const hard = r.issues.filter((i) => !i.note && i.kind !== 'app_hold').length;
  fs.appendFileSync(outF, JSON.stringify({ id: x.id, s: x.s, a: x.a, total, words, hard, issues: r.issues, wall: r.wall, dur: r.dur }) + '\n');
}
