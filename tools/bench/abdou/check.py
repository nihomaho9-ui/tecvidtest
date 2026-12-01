# python check.py AUDIODIR OUTNAME [MINSIM]  -- Abdou/quran-asr-small word check on rb cases -> rb/res/OUTNAME/w0.jsonl
# Transcribe the take, align it to the expected passage (start fixed, free end), and report
#   reference word deleted -> possible_omission; clearly different word (letter similarity < MINSIM) -> possible_substitution;
#   an inserted copy of the previous/next word -> repeat note (notes never count as false flags).
import sys, json, os, re, numpy as np, sherpa_onnx
D, OUT = sys.argv[1], sys.argv[2]; MINSIM = float(sys.argv[3]) if len(sys.argv) > 3 else 0.5
ref = json.load(open('/workspace/repos/tecvidtest/public/tilawa-v2/ref-v3.json'))
A = {(x['s'], x['a']): x['w'] for x in ref['ayahs']}
DIA = re.compile('[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]')
def norm(w):
    w = DIA.sub('', w)
    for a, b in (('ٱ', 'ا'), ('أ', 'ا'), ('إ', 'ا'), ('آ', 'ا'), ('ئ', 'ي'), ('ؤ', 'و'), ('ة', 'ه'), ('ى', 'ي'), ('ۥ', ''), ('ۦ', '')): w = w.replace(a, b)
    return w
def lev(a, b):
    p = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        c = [i]
        for j, cb in enumerate(b, 1): c.append(min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (ca != cb)))
        p = c
    return p[-1]
def sim(a, b): return 1 - lev(a, b) / max(len(a), len(b), 1)
def align(R, H):
    n, m = len(R), len(H); INF = 1e9
    C = np.full((n + 1, m + 1), INF); C[0, :] = np.arange(m + 1); C[:, 0] = np.arange(n + 1); B = {}
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            s = sim(R[i - 1], H[j - 1]); sc = 0 if s >= 0.75 else (0.6 if s >= MINSIM else 1)
            C[i, j], B[i, j] = min((C[i - 1, j - 1] + sc, 'M'), (C[i - 1, j] + 1, 'D'), (C[i, j - 1] + 1, 'I'))
    i = int(np.argmin(C[:, m])); j = m; ops = []  # free end on the reference
    while i > 0 and j > 0:
        o = B[i, j]; ops.append((o, i - 1, j - 1)); i, j = (i - 1, j - 1) if o == 'M' else (i - 1, j) if o == 'D' else (i, j - 1)
    while i > 0: ops.append(('D', i - 1, -1)); i -= 1
    while j > 0: ops.append(('I', -1, j - 1)); j -= 1
    return ops[::-1]
def asr(x):
    st = rec.create_stream(); st.accept_waveform(16000, x); rec.decode_stream(st); return st.result.text.replace('▁', ' ')
def cut(x, lo=4.0, hi=14.0, cap=24.0):  # long takes lose words in one pass: split in real pauses (>= 0.3 s quiet), else the quietest frame
    f = 320; n = len(x) // f
    if n < 2: return [x]
    e = np.sqrt((x[: n * f].reshape(-1, f) ** 2).mean(1)); thr = 0.1 * np.median(e[e > 0]) if (e > 0).any() else 0
    q = np.convolve((e < thr).astype(float), np.ones(15), 'same') >= 15  # centre of a 0.3 s quiet run
    out = []; s0 = 0
    while n - s0 > hi * 50:
        a, b = s0 + int(lo * 50), min(n, s0 + int(hi * 50)); idx = np.flatnonzero(q[a:b])
        if not len(idx): b2 = min(n, s0 + int(cap * 50)); idx = np.flatnonzero(q[a:b2])
        k = a + int(idx[-1]) if len(idx) else a + int(np.argmin(e[a:b]))
        out.append(x[s0 * f: k * f]); s0 = k
    out.append(x[s0 * f:]); return out
rec = sherpa_onnx.OfflineRecognizer.from_zipformer_ctc(model='/workspace/models/abdou/model.int8.onnx', tokens='/workspace/models/abdou/tokens.txt', num_threads=4)
cases = {c['id']: c for c in json.load(open('/workspace/bench-data/rb/cases.json'))}
os.makedirs(f'/workspace/bench-data/rb/res/{OUT}', exist_ok=True); fo = open(f'/workspace/bench-data/rb/res/{OUT}/w0.jsonl', 'w')
import time
for x in json.load(open(f'{D}/list.json')):
    c = cases[x['id']]; pcm = np.fromfile(f"{D}/{x['id']}.f32", dtype=np.float32)
    t0 = time.time(); H = [norm(w) for seg in cut(pcm) for w in asr(seg).split()]; wall = (time.time() - t0) * 1000
    s = c['exp']['surah']; R = []; pos = []
    for a in range(c['exp']['ayah'], c['exp']['ayahEnd'] + 1):
        for k, w in enumerate(A[(s, a)]): R.append(norm(w)); pos.append((s, a, k))
    ops = align(R, H); iss = []; last_m = max([i for o, i, j in ops if o == 'M'], default=-1)
    for k, (o, i, j) in enumerate(ops):
        if o == 'D' and i <= last_m: iss.append({'s': pos[i][0], 'a': pos[i][1], 'w': pos[i][2], 'kind': 'possible_omission', 'src': 'abdou'})
        elif o == 'M' and sim(R[i], H[j]) < MINSIM: iss.append({'s': pos[i][0], 'a': pos[i][1], 'w': pos[i][2], 'kind': 'possible_substitution', 'src': 'abdou'})
        elif o == 'I':
            prev = next((ops[q] for q in range(k - 1, -1, -1) if ops[q][0] == 'M'), None)
            if prev and j > 0 and sim(H[j], H[j - 1]) >= 0.75 and prev[1] >= 0:
                p = pos[prev[1]]; iss.append({'s': p[0], 'a': p[1], 'w': p[2], 'kind': 'repeat', 'note': 'repeat', 'src': 'abdou'})
    fo.write(json.dumps({'id': x['id'], 'issues': iss, 'words': {}, 'wall': wall, 'dur': len(pcm) / 16000, 'maxFeed': 0, 'hyp': ' '.join(H)}, ensure_ascii=False) + '\n')
