# Muaalem (ORT) on qdat_bench vs human labels, alone and OR-ed with the app (res-<app>.json).  python muaalem_eval.py APP NAME...
import json, sys
L = {x['id']: x for x in json.load(open('/workspace/bench-data/qdat/labels.json'))}
app = {r['id']: r for r in json.load(open(f'/workspace/bench-data/qdat/res-{sys.argv[1]}.json'))['rows']}
QL = {11: ('munfasil', lambda x: +x['separate_madd'] < 4, lambda f: f['separate_madd'] is not None and f['separate_madd'] < 4),
      13: ('ghunna', lambda x: +x['noon_moshaddadah_len'] == 0, lambda f: f['noon_mosh'] is not None and f['noon_mosh'] < 3),
      16: ('ikhfa', lambda x: +x['noon_mokhfah_len'] < 2, lambda f: f['noon_mokh'] is not None and f['noon_mokh'].count('ں') < 2),
      26: ('qalqala', lambda x: +x['qalqalah'] == 0, lambda f: f['qalqala'] is False),
      1: ('long', lambda x: +x['qalo_alif_len'] >= 3, lambda f: f['qalo_alif'] is not None and f['qalo_alif'] >= 3),
      3: ('long', lambda x: +x['qalo_waw_len'] >= 3, lambda f: f['qalo_waw'] is not None and f['qalo_waw'] >= 3)}
for name in sys.argv[2:]:
    R = {json.loads(l)['id']: json.loads(l) for l in open(f'/workspace/bench-data/muaalem/{name}.qdat.jsonl')}
    S = {}
    for id_, r in R.items():
        x = L[id_]; st = 'dev' if int(id_[0], 16) < 8 else 'test'; af = {z[0] for z in app[id_]['issues']} if id_ in app else set()
        for i, (k, hum, tea) in QL.items():
            key = (st, k, 'err' if hum(x) else 'ok'); s = S.setdefault(key, [0, 0, 0, 0]); t = tea(r['f']); a = i in af
            s[0] += a; s[1] += t; s[2] += a or t; s[3] += 1
    sec = sum(r['sec'] for r in R.values()); dur = sum(r['dur'] for r in R.values())
    print(f'== {name}: {len(R)} clips, RTF {sec / dur:.2f} (ORT CPU, 3 threads)   cells: app | muaalem | app OR muaalem')
    for key in sorted(S): a, t, o, n = S[key]; print(f'{key[0]:5} {key[1]:9} {key[2]:4}  app {a:3}/{n:<3} muaalem {t:3}/{n:<3} either {o:3}/{n:<3}')
