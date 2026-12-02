# CTC GOP on the Tilawa v2 lite posteriors (40 ms frames, 38 symbols), per word of each ayah the listener followed.
# python gop.py V2RES LPDIR OUT.jsonl  -> per case: [{s,a,w,gop,frames}] for every word of every scored ayah
import sys, json, os, numpy as np
V2, LPD, OUT = sys.argv[1:4]
R = json.load(open('/workspace/repos/tecvidtest/public/tilawa-v2/ref-v3.json'))
TOK = '|ءبتثجحخدذرزسشصضطظعغفقكلمنهويںaiuAIU~'; ID = {ch: i + 1 for i, ch in enumerate(TOK)}
A = {(x['s'], x['a']): x for x in R['ayahs']}
cases = {c['id']: c for c in json.load(open('/workspace/bench-data/rb/cases.json'))}
def words_of(s, a):
    x = A[(s, a)]; ws = x['p'].split('|')
    if x.get('iso'): ws[0] = x['iso'][0][0]
    if x.get('waqf'): ws[-1] = x['waqf'][-1][0]
    return [[ID[ch] for ch in w if ch in ID] for w in ws]
NEG = -1e9
def align(lp, words, pen=1.0):
    """Viterbi over [garbage] blank w1 [|] w2 ... blank [garbage]; returns per word (frame list, token per frame)."""
    T, K = lp.shape
    garb = lp[:, 1:].max(1) - pen
    st = []  # (label or -1 blank or -2 garbage, word index, optional)
    st.append((-2, -1, True)); st.append((0, -1, True))
    for wi, w in enumerate(words):
        if wi: st.append((1, -1, True)); st.append((0, -1, True))
        for k, t in enumerate(w):
            st.append((t, wi, False)); st.append((0, -1, True))
    st.append((-2, -1, True))
    S = len(st); lab = np.array([s[0] for s in st])
    E = np.where(lab[None, :] == -2, garb[:, None], lp[:, np.clip(lab, 0, None)])
    # predecessors: self, -1, and -2 when skipping an optional state with a different label
    D = np.full((T, S), NEG); B = np.zeros((T, S), np.int16)
    D[0, 0] = E[0, 0]; D[0, 1] = E[0, 1]; D[0, 2] = E[0, 2]
    opt = np.array([s[2] for s in st])
    for t in range(1, T):
        p0 = D[t - 1]; p1 = np.concatenate([[NEG], p0[:-1]]); p2 = np.concatenate([[NEG, NEG], p0[:-2]])
        ok2 = np.zeros(S, bool); ok2[2:] = opt[1:-1] & (lab[2:] != lab[:-2])
        # garbage at the end may be entered from the last blank or last label; at the start it can only stay
        p2 = np.where(ok2, p2, NEG)
        M = np.stack([p0, p1, p2]); j = M.argmax(0); D[t] = M[j, np.arange(S)] + E[t]; B[t] = j
    s = S - 1 if D[-1, S - 1] >= D[-1, S - 2] else S - 2
    path = [s]
    for t in range(T - 1, 0, -1): s -= B[t, s]; path.append(s)
    path = path[::-1]
    per = [[] for _ in words]
    for t, s in enumerate(path):
        l, wi, _ = st[s]
        if wi >= 0: per[wi].append((t, l))
    return per
def gop(lp, frames):
    if not frames: return None
    sc = {}
    for t, l in frames:
        row = lp[t].copy(); e = row[l]; row[0] = NEG; row[l] = NEG; sc.setdefault(l, []).append(e - row.max())
    toks = [np.mean(v) for v in sc.values()]
    return float(min(toks)), float(np.mean(toks))
out = open(OUT, 'w')
for f in sorted(os.listdir(V2)):
    for line in open(f'{V2}/{f}'):
        r = json.loads(line); c = cases[r['id']]; p = f"{LPD}/{r['id']}.f32"
        if r.get('err') or not os.path.exists(p): continue
        lp = np.fromfile(p, dtype=np.float32).reshape(-1, 38); T = len(lp); s = c['exp']['surah']
        tw = {}
        for k, t in r.get('words', {}).items():
            ks, ka, kw = map(int, k.split(':'))
            if ks == s: tw.setdefault(ka, []).append(t)
        ays = sorted(a for a in tw if a > c['exp']['ayah'])
        res = []
        for a in ays:
            t0 = max(0, int((min(tw[a]) - 2.5) / 0.04)); t1 = min(T, int((max(tw[a]) + 1.0) / 0.04))
            if t1 - t0 < 10 or (s, a) not in A: continue
            ws = words_of(s, a); per = align(lp[t0:t1], ws)
            for wi, fr in enumerate(per):
                g = gop(lp[t0:t1], fr); res.append({'s': s, 'a': a, 'w': wi, 'gmin': None if g is None else round(g[0], 3), 'gmean': None if g is None else round(g[1], 3), 'n': len(fr)})
        out.write(json.dumps({'id': r['id'], 'words': res}) + '\n')
