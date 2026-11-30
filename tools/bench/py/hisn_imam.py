# Run HisnLabs' rule engine (imam.py, its intended reader) on heard scripts; map each remark to the corpus token string
# of the ayah (char offset), so remarks can be scored on the app's own tajwid sites.  python hisn_imam.py IN.jsonl OUT.jsonl
import sys, json, difflib
sys.path.insert(0, '/workspace/models/hisn'); import imam
from quran_transcript import Aya
toks = json.load(open('/workspace/bench-data/sites/toks.json'))
out = open(sys.argv[2], 'w')
for l in open(sys.argv[1]):
    r = json.loads(l); s, a = r['s'], r['a']
    words = Aya(s, a).get().uthmani.split(' ')
    if r['id'] and s == 5 and a == 109 and len(r['id']) == 8: words = words[7:]
    try:
        ref = imam.recited(words, r['text'])
        W = imam.listen(ref, r['text'], heard_probs=r['probs'], heard_times=r['times'], min_prob=0.3, min_prob_jali=0.7, langs=('en',))
    except Exception as e:
        out.write(json.dumps({'id': r['id'], 'err': str(e)[:200]}) + '\n'); continue
    corp = ''.join(toks[f'{s}:{a}']); rp = ref.phonemes
    m = {}
    for op, a0, a1, b0, b1 in difflib.SequenceMatcher(None, rp, corp, autojunk=False).get_opcodes():
        for k in range(a0, a1): m[k] = b0 + (k - a0 if op == 'equal' else 0)
    notes = []
    for w in W:
        for n in w['notes']:
            p = n.get('pos'); notes.append([n['rule'], n['severity'], m.get(p) if p is not None else None, w['index']])
    out.write(json.dumps({'id': r['id'], 'notes': notes}, ensure_ascii=False) + '\n')
