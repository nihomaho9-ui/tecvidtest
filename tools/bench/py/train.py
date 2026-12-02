# Train small encoder heads (the app's qprobe format: logistic on mean|max of 512-d Zipformer rows over a window from the
# site start) per tajwid rule, from qdat_bench human labels (dev half) + clean pro negatives (half the ayahs) + optional
# muaalem teacher labels on IqraEval readers; evaluate on qdat test (human labels) and held-out clean ayahs, clean and noisy.
#   python train.py [--teacher fp32] [--feat A|AB] [--aug]
import json, glob, sys, zlib, numpy as np
from sklearn.linear_model import LogisticRegression
A = sys.argv[1:]; teacher = 'fp32'; useT = '--train-teacher' in A
feat = A[A.index('--feat') + 1] if '--feat' in A else 'A'; FPR = float(A[A.index('--fpr') + 1]) if '--fpr' in A else 0.02; aug = '--aug' in A
D = '/workspace/bench-data/sites'
def load(name, src):
    M, X = [], []
    for j in sorted(glob.glob(f'{D}/{name}.{src}.*.jsonl')):
        m = [json.loads(l) for l in open(j)]; x = np.fromfile(j[:-6] + '.f32', dtype='<f4').reshape(-1, 2048)
        assert len(m) == len(x); M += m; X.append(x)
    return M, (np.concatenate(X) if X else np.zeros((0, 2048), 'f4'))
GROUP = {'ghunna': 'ghunna', 'ikhfa': 'ikhfa', 'munfasil': 'madd4', 'muttasil': 'madd4', 'qalqala-mid': 'qalqala', 'qalqala-end': 'qalqala', 'long': 'long'}
half = lambda m: zlib.crc32(f"{m['s']}:{m['a']}".encode()) % 2  # 0 = train ayahs, 1 = held-out ayahs
TL = {}
if teacher:
    toks = json.load(open(f'{D}/toks.json'))
    from teacher import site_labels
    for l in open(f'/workspace/bench-data/muaalem/{teacher}.iqra.jsonl'):
        r = json.loads(l); TL[r['id']] = r['text']
def rows(name):
    out = []
    for src in ['qdat', 'clean', 'iqra']:
        M, X = load(name, src)
        for m, x in zip(M, X):
            g = GROUP.get(m['rule']);
            if not g or not np.isfinite(x).all(): continue
            if src == 'qdat':
                if m['label'] is None: continue
                split = 'train' if m['set'] == 'dev' else 'test'; y = m['label']
            elif src == 'clean': split = 'train' if half(m) == 0 else 'test'; y = 0
            else:
                if m['id'] not in TL: continue
                y = site_labels(toks[f"{m['s']}:{m['a']}"], TL[m['id']], m['i']);
                if y is None: continue
                split = 'test' if zlib.crc32(m['id'].encode()) % 3 == 0 else ('train' if useT else 'skip')
            out.append((g, src, split, y, x if feat == 'AB' else x[:1024], m))
    return out
base = rows('base'); cafe = rows('cafe') if glob.glob(f'{D}/cafe.clean.*.jsonl') else []
heads = {}; report = {}
for g in ['ghunna', 'ikhfa', 'madd4', 'qalqala', 'long']:
    tr = [r for r in base + (cafe if aug else []) if r[0] == g and r[2] == 'train']
    if not tr or sum(r[3] for r in tr) < 5: continue
    X = np.stack([r[4] for r in tr]); y = np.array([r[3] for r in tr]); mu, sd = X.mean(0), X.std(0) + 1e-4
    w_pos = (y == 0).sum() / max(1, (y == 1).sum())
    clf = LogisticRegression(C=0.05, max_iter=3000, class_weight={0: 1, 1: min(w_pos, 50)}).fit((X - mu) / sd, y)
    w = clf.coef_[0] / sd; b = float(clf.intercept_[0] - (clf.coef_[0] * mu / sd).sum())
    sc = lambda Z: Z @ w + b
    src = np.array([r[1] for r in tr]); ln = (y == 0) & (src != 'clean')  # learner negatives (qdat dev ok, IqraEval teacher-ok)
    thr = max(float(np.quantile(sc(X[(y == 0) & (src == 'clean')]), 0.995)), float(np.quantile(sc(X[ln]), 1 - FPR)) if ln.sum() >= 20 else -1e9)
    heads[g] = {'w': w.astype('f4'), 'b': b - thr}
    R = {'train': f"{int(y.sum())}+/{int((y == 0).sum())}-"}
    for tag, rs in [('clean', base), ('cafe', cafe)]:
        te = [r for r in rs if r[0] == g and r[2] == 'test']
        if not te: continue
        Xt = np.stack([r[4] for r in te]); yt = np.array([r[3] for r in te]); p = sc(Xt) - thr > 0
        app = np.array([r[5]['app'] is not None for r in te]); q = np.array([r[1] == 'qdat' for r in te]); c = np.array([r[1] == 'clean' for r in te]); iq = np.array([r[1] == 'iqra' for r in te])
        f = lambda mask, pred: f"{int(pred[mask].sum())}/{int(mask.sum())}"
        R[tag] = {'qdat_err app': f(q & (yt == 1), app), 'qdat_err head': f(q & (yt == 1), p), 'qdat_err app|head': f(q & (yt == 1), app | p),
                  'qdat_ok app': f(q & (yt == 0), app), 'qdat_ok app|head': f(q & (yt == 0), app | p),
                  'clean_FA app': f(c, app), 'clean_FA app|head': f(c, app | p),
                  'iqra_terr app': f(iq & (yt == 1), app), 'iqra_terr app|head': f(iq & (yt == 1), app | p), 'iqra_tok app': f(iq & (yt == 0), app), 'iqra_tok app|head': f(iq & (yt == 0), app | p)}
    report[g] = R
for g, R in report.items():
    print('==', g, 'train', R['train'])
    for tag in ['clean', 'cafe']:
        if tag in R: print('  ', tag.ljust(5), '  '.join(f'{k} {v}' for k, v in R[tag].items()))
np.savez(f'{D}/heads-{"T" if useT else "noT"}-{feat}-fpr{FPR}{"-aug" if aug else ""}.npz', **{g + '_w': h['w'] for g, h in heads.items()}, **{g + '_b': np.array(h['b']) for g, h in heads.items()})
