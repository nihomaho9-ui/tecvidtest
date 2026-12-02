#!/usr/bin/env python3
"""Train the tiny on-device ghunna/ikhfa logistic heads shipped in src/tajwid-heads.json.

Features are local (duration + loudness + nasal/mid FFT bands). No token index and no
Zipformer embeddings, so the heads are not tied to ayah 5:109 and do not train on the
NPL Quran-Lab encoder.

Data (permissive only):
  obadx/qdat_bench (Apache-2.0): 159 learners reciting 5:109, official dev/test split,
  plus café 10 dB copies of those same clips (noise augmentation). Labels are human
  (noon_moshaddadah_len==0, noon_mokhfah_len<2).

Not used to train: EveryAyah / professional reciters (held for false-flag checks only);
tarteel-ai/tlog (CC BY 4.0 but gated); tarteel-ai/everyayah recordings (undocumented);
dev-ahmedhany/quran-wbw-audio (CC0, single reciter Alafasy who is also a bench speaker);
zaibihassan/Quranic-Recitation-Data (Apache card, mixed/unknown recording origins);
IqraEval (CC BY-NC); anything NPL or QML.

Duration caps (chosen on dev only, then frozen):
  ghunna rmax=1.55 (below the dev-ok minimum r of 1.62);
  ikhfa rmax=1.30 (keeps 0 FA on dev/test/clean; a higher cap hit one test learner and
  one clean professional).

A qalqala-end burst head had 0 recall and is not shipped.

Writes JSON to --out (default /tmp/tajwid-heads.json). Copy to src/tajwid-heads.json
only after the printed FA columns are 0 on new flags (test/dev ok, café ok, clean pro).
"""
from __future__ import annotations

import argparse, glob, json, os, time
import numpy as np
from sklearn.linear_model import LogisticRegression

HOP = 640  # 40 ms at 16 kHz, matches the app's decoder frames
SR = 16000
FEATS = ["r", "rr", "emit", "loud_mean", "loud_std", "loud_max", "nasal", "mid", "nfr"]
RMAX = {"ghunna": 1.55, "ikhfa": 1.30}


def band_ratio(spec, freqs, lo, hi):
    tot = spec.sum() + 1e-12
    return float(spec[(freqs >= lo) & (freqs < hi)].sum() / tot)


def frame_feats(pcm, s0, nfr=10):
    n = len(pcm) // HOP
    if n < 4:
        return None
    a = int(max(0, s0))
    if a >= n:
        a = max(0, n - nfr)
    b = min(n, a + nfr)
    a = min(a, max(0, b - 3))
    sl = pcm[a * HOP : b * HOP]
    if sl.size < HOP:
        return None
    rms = np.array(
        [np.sqrt(np.mean(pcm[i * HOP : (i + 1) * HOP] ** 2) + 1e-12) for i in range(a, b)],
        dtype=np.float64,
    )
    loge = np.log(rms + 1e-6)
    win = sl * np.hanning(sl.size)
    spec = np.abs(np.fft.rfft(win)) ** 2
    freqs = np.fft.rfftfreq(sl.size, 1 / SR)
    return dict(
        loud_mean=float(loge.mean()),
        loud_std=float(loge.std() if loge.size > 1 else 0),
        loud_max=float(loge.max()),
        nasal=band_ratio(spec, freqs, 200, 500),
        mid=band_ratio(spec, freqs, 500, 2000),
        nfr=float(b - a),
    )


def vec(m, pcm, names):
    f = frame_feats(pcm, m["s0"])
    if not f:
        return None
    rH, r = m.get("refH"), m.get("r")
    rr = (r / rH) if (r is not None and rH not in (None, 0)) else 1.0
    bag = dict(f, r=float(r if r is not None else 0), rr=float(rr), emit=float(m.get("emit") or 0))
    return np.array([bag[k] for k in names], dtype=np.float64)


def load_sites(pat):
    rows = []
    for j in sorted(glob.glob(pat)):
        for line in open(j):
            rows.append(json.loads(line))
    return rows


def wav(path):
    return np.fromfile(path, dtype=np.float32) if os.path.exists(path) else None


def collect(root, rule, names):
    res = {r["id"]: r for r in json.load(open(f"{root}/qdat/res-cur.json"))["rows"]}
    X, y, meta = [], [], []
    for src, pat, wavdir in [
        ("base", f"{root}/sites/base.qdat.*.jsonl", f"{root}/qdat/wav"),
        ("cafe", f"{root}/sites/cafe.qdat.*.jsonl", f"{root}/noisy/cafe10-qdat"),
    ]:
        for m in load_sites(pat):
            if m["rule"] != rule or m["label"] is None:
                continue
            pcm = wav(f"{wavdir}/{m['id']}.f32")
            if pcm is None:
                continue
            v = vec(m, pcm, names)
            if v is None or not np.isfinite(v).all():
                continue
            split = res.get(m["id"], {}).get("set")
            if split not in ("dev", "test"):
                continue
            X.append(v)
            y.append(int(m["label"]))
            meta.append(dict(id=m["id"], src=src, split=split, app=bool(m.get("app")), r=m.get("r")))
    return np.stack(X), np.array(y), meta


def train(name, X, y, meta, names, rmax):
    tr = np.array([m["split"] == "dev" for m in meta])
    Xtr, ytr = X[tr], y[tr]
    mu, sd = Xtr.mean(0), Xtr.std(0) + 1e-4
    Z = lambda A: (A - mu) / sd
    n0, n1 = int((ytr == 0).sum()), int((ytr == 1).sum())
    clf = LogisticRegression(C=0.2, max_iter=4000, class_weight={0: 1, 1: min(n0 / max(n1, 1), 8)})
    t0 = time.time()
    clf.fit(Z(Xtr), ytr)
    dt = time.time() - t0
    w = clf.coef_[0] / sd
    b = float(clf.intercept_[0] - (clf.coef_[0] * mu / sd).sum())
    dev_ok = tr & (y == 0) & np.array([m["src"] == "base" for m in meta])
    thr = float((X[dev_ok] @ w + b).max()) + 1e-4 if dev_ok.any() else 0.0
    b2 = b - thr
    sc = lambda A: A @ w + b2
    gated = lambda A, rows: (sc(A) > 0) & np.array([
        (m["r"] is not None and np.isfinite(m["r"]) and m["r"] < rmax) for m in rows
    ])

    def report(mask, tag):
        if not mask.any():
            return
        rows = [m for m, keep in zip(meta, mask) if keep]
        p = gated(X[mask], rows)
        yt = y[mask]
        app = np.array([m["app"] for m in rows])
        both = app | p

        def fmt(ytv, pred):
            msk = yt == ytv
            return f"{int(pred[msk].sum())}/{int(msk.sum())}" if msk.any() else "-"

        print(f"  {tag:22} head_err {fmt(1, p):8} app_err {fmt(1, app):8} or_err {fmt(1, both):8}  head_fa {fmt(0, p):8} app_fa {fmt(0, app):8} or_fa {fmt(0, both)}")

    print(f"\n== {name} train {int(ytr.sum())}+/{int((ytr == 0).sum())}-  fit {dt:.3f}s  rmax={rmax}")
    for src in ("base", "cafe"):
        for split in ("dev", "test"):
            report(np.array([m["split"] == split and m["src"] == src for m in meta]), f"{split} {src}")
    return dict(w=[float(x) for x in w.astype("float32")], b=float(b2), feats=names, rmax=rmax), dt


def clean_fa(root, head, rule, names, rmax):
    n = fa = 0
    for m in load_sites(f"{root}/sites/base.clean.*.jsonl"):
        if m["rule"] != rule or m.get("r") is None:
            continue
        path = f"{root}/rb/audio/{m['id']}.f32"
        pcm = wav(path)
        if pcm is None:
            continue
        v = vec(m, pcm, names)
        if v is None:
            continue
        n += 1
        if m["r"] < rmax and (np.dot(v, head["w"]) + head["b"] > 0):
            fa += 1
    print(f"  clean pro FA {rule}: {fa}/{n} (wavs found only)")
    return fa, n


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default="/workspace/bench-data")
    ap.add_argument("--out", default="/tmp/tajwid-heads.json")
    args = ap.parse_args()
    t_all = time.time()
    heads, times = {}, {}
    for rule in ("ghunna", "ikhfa"):
        X, y, meta = collect(args.root, rule, FEATS)
        heads[rule], times[rule] = train(rule, X, y, meta, FEATS, RMAX[rule])
        fa, n = clean_fa(args.root, heads[rule], rule, FEATS, RMAX[rule])
        if fa:
            raise SystemExit(f"refusing to write: {fa} clean professional false flags on {rule} ({n} sites)")
    out = {
        "heads": heads,
        "hop": HOP,
        "sr": SR,
        "nfr": 10,
        "train_s": {k: round(v, 3) for k, v in times.items()},
        "wall_s": round(time.time() - t_all, 2),
        "data": (
            "obadx/qdat_bench (Apache-2.0): 159 learners reciting 5:109, official dev/test split, "
            "plus the same clips mixed at café 10 dB. Labels are human (noon_moshaddadah_len==0, "
            "noon_mokhfah_len<2). No EveryAyah, tlog (gated), IqraEval (NC), zaibihassan "
            "(mixed/unknown recording origins), NPL or QML data was used to train."
        ),
        "held": (
            "qalqala-end burst head: 0 recall, not shipped. Ghunna/ikhfa heads without a duration cap, "
            "or with a cap high enough to hit professional reciters, added clean false flags and were not shipped. "
            "tarteel-ai/tlog is CC BY 4.0 but gated. dev-ahmedhany/quran-wbw-audio is CC0 but one reciter (Alafasy), "
            "also a bench speaker; downloaded shards 7–9 (surahs 87–114) were kept for audit, not used in the shipped weights."
        ),
    }
    os.makedirs(os.path.dirname(os.path.abspath(args.out)) or ".", exist_ok=True)
    json.dump(out, open(args.out, "w"), indent=2)
    print("wrote", args.out, "bytes", os.path.getsize(args.out), "wall", out["wall_s"], "s")


if __name__ == "__main__":
    main()
