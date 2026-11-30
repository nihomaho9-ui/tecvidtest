# Per-rule: app judge vs HisnLabs imam.py remarks (tajweed rules only, not clear-letter remarks), on the app's sites.
import json, glob, sys, collections
toks = json.load(open('toks.json')); app, fq, fc = sys.argv[1:4]
N = {}
for f in (fq, fc):
    for l in open(f): r = json.loads(l); N[r['id']] = r.get('notes')
JALI = {'letter', 'dropped', 'vowel', 'word', 'added', 'extra'}
G = {'ghunna': 'ghunna', 'ikhfa': 'ikhfa', 'munfasil': 'madd4', 'muttasil': 'madd4', 'qalqala-mid': 'qalqala', 'qalqala-end': 'qalqala', 'long': 'long'}
S = collections.defaultdict(lambda: [0, 0, 0, 0]); rules = collections.Counter()
for src in ('qdat', 'clean'):
    for j in glob.glob(f'{app}.{src}.*.jsonl'):
        for l in open(j):
            m = json.loads(l); g = G.get(m['rule'])
            if not g or N.get(m['id']) is None: continue
            if src == 'qdat':
                if m['label'] is None or m['set'] != 'test': continue
                key = ('qdat-test', g, 'err' if m['label'] else 'ok')
            else: key = ('clean-pro', g, 'FA')
            t = toks[f"{m['s']}:{m['a']}"]; c0 = sum(len(x) for x in t[:m['fi']]); c1 = c0 + len(t[m['fi']])
            hit = [n for n in N[m['id']] if n[2] is not None and c0 - 1 <= n[2] <= c1 and n[0].split(':')[0] not in JALI]
            for n in hit: rules[(g, n[0])] += 1
            s = S[key]; a = m['app'] is not None; h = bool(hit); s[0] += a; s[1] += h; s[2] += a or h; s[3] += 1
for k in sorted(S): a, h, o, n = S[k]; print(f'{k[0]:9} {k[1]:8} {k[2]:3}  app {a:3}/{n:<4} hisn {h:3}/{n:<4} either {o:3}/{n}')
print(dict(rules.most_common(12)))
