# Per-rule comparison on the app's own tajwid sites: app judge flag vs a phonetic-script model (HisnLabs / muaalem) flag
# from teacher.site_labels. python cmp_sites.py APPNAME(base|cafe) MODELJSONL_qdat MODELJSONL_clean
import json, glob, sys, collections
from teacher import site_labels
toks = json.load(open('/workspace/bench-data/sites/toks.json'))
app, mq, mc = sys.argv[1:4]
T = {}
for f in (mq, mc):
    for l in open(f): r = json.loads(l); T[r['id']] = r['text']
G = {'ghunna': 'ghunna', 'ikhfa': 'ikhfa', 'munfasil': 'madd4', 'muttasil': 'madd4', 'qalqala-mid': 'qalqala', 'qalqala-end': 'qalqala', 'long': 'long'}
S = collections.defaultdict(lambda: [0, 0, 0, 0])
for src in ('qdat', 'clean'):
    for j in glob.glob(f'/workspace/bench-data/sites/{app}.{src}.*.jsonl'):
        for l in open(j):
            m = json.loads(l); g = G.get(m['rule'])
            if not g or m['id'] not in T: continue
            if src == 'qdat':
                if m['label'] is None or m['set'] != 'test': continue
                key = ('qdat-test', g, 'err' if m['label'] else 'ok')
            else: key = ('clean-pro', g, 'FA')
            y = site_labels(toks[f"{m['s']}:{m['a']}"], T[m['id']], m['fi'])
            s = S[key]; a = m['app'] is not None; h = y == 1; s[0] += a; s[1] += h; s[2] += a or h; s[3] += 1
for k in sorted(S): a, h, o, n = S[k]; print(f'{k[0]:9} {k[1]:8} {k[2]:3}  app {a:3}/{n:<4} model {h:3}/{n:<4} either {o:3}/{n}')
