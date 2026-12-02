#!/usr/bin/env python3
"""Qalqala-end head: qdat_bench (Apache-2.0) + Setya54 Ikhlas (CC BY 4.0).
Wav-only features (no Zipformer). 0-FA threshold on qdat clean dev-ok.
Professionals used only as a false-flag check.
"""
from __future__ import annotations
import csv, json, os, time
import numpy as np
from sklearn.linear_model import LogisticRegression
import soundfile as sf
import librosa

ROOT = "/workspace/bench-data"
IK = "/workspace/phase11-data/ikhlas"
SR = 16000
HOP = 160  # 10 ms, finer than the 40 ms decoder hop

res = {r["id"]: r for r in json.load(open(f"{ROOT}/qdat/res-cur.json"))["rows"]}
cafe_res = {r["id"]: r for r in json.load(open(f"{ROOT}/qdat/res-curcafe10.json"))["rows"]}
labs = {m["id"]: m for m in json.load(open(f"{ROOT}/qdat/labels.json"))}


def load_pcm(path):
    if path.endswith(".f32"):
        return np.fromfile(path, dtype=np.float32)
    x, s = sf.read(path, always_2d=False)
    if x.ndim > 1:
        x = x.mean(-1)
    x = np.asarray(x, dtype=np.float32)
    if s != SR:
        x = librosa.resample(x, orig_sr=s, target_sr=SR)
    return x


def qalqala_feats(pcm):
    n = len(pcm) // HOP
    if n < 12:
        return None
    rms = np.array([np.sqrt(np.mean(pcm[i * HOP : (i + 1) * HOP] ** 2) + 1e-12) for i in range(n)])
    thr = max(0.2 * np.percentile(rms, 95), 1e-3)
    voiced = np.where(rms >= thr)[0]
    e = int(voiced[-1]) if len(voiced) else n - 1
    last = pcm[max(0, e - 2) * HOP : min(len(pcm), (e + 3) * HOP)]
    prev = pcm[max(0, e - 8) * HOP : max(0, e - 2) * HOP]
    if last.size < 32:
        return None

    def band(x, lo, hi):
        w = x * np.hanning(x.size)
        sp = np.abs(np.fft.rfft(w)) ** 2
        fr = np.fft.rfftfreq(x.size, 1 / SR)
        tot = sp.sum() + 1e-12
        part = sp[(fr >= lo) & (fr < hi)].sum()
        return float(part / tot), float(np.log(part + 1e-12))

    hn, hlog = band(last, 2000, 7000)
    _, plog = band(prev, 2000, 7000) if prev.size > 32 else (hn, hlog)
    pk = float(np.max(np.abs(last)) / (np.sqrt(np.mean(last ** 2)) + 1e-6))
    zcr = float(np.mean(np.abs(np.diff(np.sign(last))) > 0))
    burst = float((np.mean(rms[max(0, e - 2) : e + 1]) + 1e-9) / (np.mean(rms[max(0, e - 8) : max(0, e - 2)]) + 1e-9))
    loud = float(np.log(np.sqrt(np.mean(last ** 2) + 1e-12) + 1e-6))
    return dict(hn=hn, rel_high=hlog - plog, pk=pk, zcr=zcr, burst=burst, loud=loud)


NAMES = ["hn", "rel_high", "pk", "zcr", "burst", "loud"]


def vec(pcm):
    f = qalqala_feats(pcm)
    if not f:
        return None
    v = np.array([f[k] for k in NAMES], dtype=np.float64)
    return v if np.isfinite(v).all() else None


def collect_qdat():
    X, y, meta = [], [], []
    for mid, lab in labs.items():
        pcm = load_pcm(f"{ROOT}/qdat/wav/{mid}.f32")
        v = vec(pcm)
        if v is None:
            continue
        split = res[mid]["set"]
        X.append(v)
        y.append(int(int(lab["qalqalah"]) == 0))
        meta.append(dict(id=mid, src="qdat", split=split, app=any(i[1] == "qalqala" for i in res[mid]["issues"])))
    # cafe copies
    for mid, lab in labs.items():
        path = f"{ROOT}/noisy/cafe10-qdat/{mid}.f32"
        if not os.path.exists(path):
            continue
        v = vec(load_pcm(path))
        if v is None:
            continue
        split = cafe_res.get(mid, res[mid])["set"]
        X.append(v)
        y.append(int(int(lab["qalqalah"]) == 0))
        app = mid in cafe_res and any(i[1] == "qalqala" for i in cafe_res[mid]["issues"])
        meta.append(dict(id=mid, src="cafe", split=split, app=app))
    return np.stack(X), np.array(y), meta


def is_qalqala_err(explanation: str) -> bool:
    return "قلقلة" in (explanation or "")


def collect_ikhlas():
    meta_csv = f"{IK}/metadata.csv"
    if not os.path.exists(meta_csv):
        return None, None, None
    X, y, meta = [], [], []
    with open(meta_csv) as f:
        rows = list(csv.DictReader(f))
    n_miss = 0
    for r in rows:
        # end-ayah qalqala: verses 1, 2, 4 (dal at waqf). Verse 3 is mid-ayah (يلدْ / يولدْ) — include too, using the same end-window for يولد and a second pass later if needed.
        verse = int(r["verse_number"])
        expl = r.get("error_explanation") or ""
        label_ok = r["label_name"] == "correct" or r["label"] in ("1", 1)
        if label_ok:
            yv = 0
        elif is_qalqala_err(expl):
            yv = 1
        else:
            continue  # other error types, skip so we don't treat letter errors as missing bounce
        fn = r["file_name"] if r["file_name"].startswith("data/") else "data/" + os.path.basename(r["file_name"])
        path = os.path.join(IK, fn)
        if not os.path.exists(path):
            n_miss += 1
            continue
        v = vec(load_pcm(path))
        if v is None:
            continue
        pid = r["file_name"]
        X.append(v)
        y.append(yv)
        meta.append(dict(id=pid, src="ikhlas", split="train", app=False, verse=verse))
    print(f"  ikhlas used {len(y)} (miss files {n_miss})")
    if not y:
        return None, None, None
    return np.stack(X), np.array(y), meta


def fit(Xtr, ytr, dev_ok_X):
    mu, sd = Xtr.mean(0), Xtr.std(0) + 1e-4
    Z = lambda A: (A - mu) / sd
    n0, n1 = int((ytr == 0).sum()), int((ytr == 1).sum())
    clf = LogisticRegression(C=0.2, max_iter=4000, class_weight={0: 1, 1: min(n0 / max(n1, 1), 8)})
    t0 = time.time()
    clf.fit(Z(Xtr), ytr)
    dt = time.time() - t0
    w = clf.coef_[0] / sd
    b = float(clf.intercept_[0] - (clf.coef_[0] * mu / sd).sum())
    thr = float((dev_ok_X @ w + b).max()) + 1e-4 if len(dev_ok_X) else 0.0
    return dict(w=[float(x) for x in w.astype("float32")], b=float(b - thr), feats=NAMES, hop=HOP, sr=SR), dt


def score(X, head):
    return X @ np.array(head["w"], dtype=np.float64) + head["b"]


def report(tag, X, y, meta, head):
    p = score(X, head) > 0
    print(f"\n== {tag}")
    for src in ("qdat", "cafe"):
        for split in ("dev", "test"):
            mask = np.array([m["src"] == src and m["split"] == split for m in meta])
            if not mask.any():
                continue
            yt, pr = y[mask], p[mask]
            app = np.array([m["app"] for m in np.array(meta, dtype=object)[mask]])
            both = app | pr

            def fmt(val, pred):
                m = yt == val
                return f"{int(pred[m].sum())}/{int(m.sum())}" if m.any() else "-"

            new_fa = int(((pr & ~app) & (yt == 0)).sum())
            print(
                f"  {src:5} {split:4} head_err {fmt(1, pr):8} app_err {fmt(1, app):8} or_err {fmt(1, both):8}  "
                f"head_fa {fmt(0, pr):8} or_fa {fmt(0, both):8}  new_fa {new_fa}"
            )


def clean_pro_fa(head):
    audio = f"{ROOT}/rb/audio"
    n = fa = 0
    hits = []
    if not os.path.isdir(audio):
        return 0, 0, []
    for fn in sorted(os.listdir(audio)):
        # end-qalqala ayahs we can check without alignment: 112:1, 112:2, 112:4 (dal at waqf); 103:1? skip unknowns
        # also 93:11? keep to 112 and a few known endings
        if not fn.endswith(".f32"):
            continue
        rec, *rest = fn[:-4].split("-")
        if rec not in ("alafasy", "husary", "minshawi", "sudais"):
            continue
        if len(rest) < 2:
            continue
        s, a = int(rest[0]), int(rest[1])
        # conservative list of ayahs that end with a qalqala letter (د/ب/ج/ط/ق)
        ENDS = {
            (112, 1), (112, 2), (112, 4),
            (108, 1), (108, 2),
            (111, 1), (111, 2), (111, 4),
            (113, 1), (113, 2),
            (114, 1),
            (1, 1), (1, 3),
            (2, 2),
            (36, 1),
            (67, 1),
            (78, 1),
            (102, 1),
            (103, 1), (103, 3),
        }
        if (s, a) not in ENDS:
            continue
        v = vec(load_pcm(os.path.join(audio, fn)))
        if v is None:
            continue
        n += 1
        if float(np.dot(v, head["w"]) + head["b"]) > 0:
            fa += 1
            hits.append(fn[:-4])
    print(f"  clean pro end-qalqala FA: {fa}/{n}" + (f"  {hits[:8]}" if hits else ""))
    return fa, n, hits


def main():
    t0 = time.time()
    Xq, yq, mq = collect_qdat()
    print("qdat+cafe", len(yq), "err", int(yq.sum()), "ok", int((yq == 0).sum()))
    Xi, yi, mi = collect_ikhlas()
    if Xi is not None:
        print("ikhlas", len(yi), "err", int(yi.sum()), "ok", int((yi == 0).sum()))

    dev = np.array([m["src"] == "qdat" and m["split"] == "dev" for m in mq])
    dev_ok = dev & (yq == 0)

    # 1) qdat dev only
    h1, dt1 = fit(Xq[dev], yq[dev], Xq[dev_ok])
    print(f"fit qdat-only {dt1:.3f}s")
    report("qdat-only", Xq, yq, mq, h1)
    fa1, n1, _ = clean_pro_fa(h1)

    heads = {"qdat-only": (h1, fa1, dt1)}

    if Xi is not None:
        # 2) qdat dev + all ikhlas, threshold still on qdat dev ok
        Xtr = np.concatenate([Xq[dev], Xi], 0)
        ytr = np.concatenate([yq[dev], yi], 0)
        h2, dt2 = fit(Xtr, ytr, Xq[dev_ok])
        print(f"fit qdat+ikhlas {dt2:.3f}s")
        report("qdat+ikhlas", Xq, yq, mq, h2)
        fa2, n2, _ = clean_pro_fa(h2)
        heads["qdat+ikhlas"] = (h2, fa2, dt2)

        # 3) ikhlas only, threshold on qdat dev ok
        h3, dt3 = fit(Xi, yi, Xq[dev_ok])
        print(f"fit ikhlas-only {dt3:.3f}s")
        report("ikhlas-only", Xq, yq, mq, h3)
        fa3, n3, _ = clean_pro_fa(h3)
        heads["ikhlas-only"] = (h3, fa3, dt3)

    safe = {k: v for k, v in heads.items() if v[1] == 0}
    print("\nSAFE (0 clean pro FA):", list(safe))
    out = {k: v[0] | {"train_s": round(v[2], 3), "clean_fa": v[1]} for k, v in heads.items()}
    json.dump({"heads": out, "feats": NAMES, "hop": HOP, "sr": SR, "wall_s": round(time.time() - t0, 2)},
              open("/workspace/phase11-data/qalqala-heads.json", "w"), indent=2)
    print("wrote qalqala-heads.json wall", round(time.time() - t0, 2))


if __name__ == "__main__":
    main()
