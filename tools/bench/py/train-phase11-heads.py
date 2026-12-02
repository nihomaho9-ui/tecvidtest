#!/usr/bin/env python3
"""Phase 11: more training for remaining tajwid weak spots.

Train tiny logistic heads on qdat_bench (Apache-2.0) plus on-the-fly
augmentation (street/café/kitchen/office noise from DEMAND CC BY-SA 3.0,
synthetic reverb, speed, pitch). Optional extra learner data:
Setya54/Surah_Ikhlas-Labeled_Dataset (CC BY 4.0) for qalqala.

No Zipformer embeddings, no token index, no NC/NPL/QML.
Professionals (EveryAyah) are used only as a false-flag check.
"""
from __future__ import annotations

import glob, json, os, time, warnings
import numpy as np
from sklearn.linear_model import LogisticRegression

warnings.filterwarnings("ignore")

ROOT = "/workspace/bench-data"
OUT_DIR = "/workspace/phase11-data"
HOP, SR = 640, 16000
FEATS_G = ["r", "rr", "emit", "loud_mean", "loud_std", "loud_max", "nasal", "mid", "high", "loud_span", "nfr"]
P10_RMAX = {"ghunna": 1.55, "ikhfa": 1.30}
DEMAND = {
    "street": f"{ROOT}/demand/STRAFFIC/ch01.wav",
    "cafe": f"{ROOT}/demand/PCAFETER/ch01.wav",
    "kitchen": f"{ROOT}/demand/DKITCHEN/ch01.wav",
    "office": f"{ROOT}/demand/OOFFICE/ch01.wav",
}

res = {r["id"]: r for r in json.load(open(f"{ROOT}/qdat/res-cur.json"))["rows"]}
cafe_res = {r["id"]: r for r in json.load(open(f"{ROOT}/qdat/res-curcafe10.json"))["rows"]}
labs = {m["id"]: m for m in json.load(open(f"{ROOT}/qdat/labels.json"))}
p10 = json.load(open("/workspace/repos/tecvidtest/src/tajwid-heads.json"))


def load_sites(pat):
    rows = []
    for j in sorted(glob.glob(pat)):
        for line in open(j):
            rows.append(json.loads(line))
    return rows


def wav_f32(path):
    return np.fromfile(path, dtype=np.float32) if os.path.exists(path) else None


def load_wav_any(path, sr=SR):
    import soundfile as sf
    import librosa
    x, s = sf.read(path, always_2d=False)
    if x.ndim > 1:
        x = x.mean(-1)
    if s != sr:
        x = librosa.resample(np.asarray(x, dtype=np.float32), orig_sr=s, target_sr=sr)
    return np.asarray(x, dtype=np.float32)


_noise_cache = {}


def noise_track(name):
    if name not in _noise_cache:
        _noise_cache[name] = load_wav_any(DEMAND[name])
    return _noise_cache[name]


def mix_snr(pcm, noise, snr_db, rng):
    if len(noise) < len(pcm) + 1:
        reps = int(np.ceil((len(pcm) + 1) / len(noise)))
        noise = np.tile(noise, reps)
    i0 = int(rng.integers(0, len(noise) - len(pcm)))
    n = noise[i0 : i0 + len(pcm)].astype(np.float64)
    sig = np.sqrt(np.mean(pcm.astype(np.float64) ** 2) + 1e-12)
    ns = np.sqrt(np.mean(n ** 2) + 1e-12)
    g = sig / ns / (10 ** (snr_db / 20))
    y = pcm.astype(np.float64) + g * n
    peak = np.max(np.abs(y)) + 1e-9
    if peak > 0.99:
        y *= 0.99 / peak
    return y.astype(np.float32)


def reverb(pcm, rng):
    # short synthetic IR: decaying noise, 0.25–0.55 s
    n = int(SR * float(rng.uniform(0.25, 0.55)))
    decay = np.exp(-np.linspace(0, 4, n))
    ir = rng.normal(0, 1, n).astype(np.float64) * decay
    ir[0] = 1.0
    ir /= np.sqrt(np.sum(ir ** 2)) + 1e-12
    wet = float(rng.uniform(0.12, 0.28))
    y = np.convolve(pcm.astype(np.float64), ir, mode="full")[: len(pcm)]
    out = (1 - wet) * pcm + wet * y
    peak = np.max(np.abs(out)) + 1e-9
    if peak > 0.99:
        out *= 0.99 / peak
    return out.astype(np.float32)


def time_stretch(pcm, rate):
    import librosa
    if abs(rate - 1) < 1e-3:
        return pcm, 1.0
    y = librosa.effects.time_stretch(pcm.astype(np.float32), rate=rate)
    return np.asarray(y, dtype=np.float32), rate


def pitch_shift(pcm, steps):
    import librosa
    if abs(steps) < 1e-6:
        return pcm
    y = librosa.effects.pitch_shift(pcm.astype(np.float32), sr=SR, n_steps=steps)
    return np.asarray(y, dtype=np.float32)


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
        loud_span=float(loge.max() - loge.min()),
        nasal=band_ratio(spec, freqs, 200, 500),
        mid=band_ratio(spec, freqs, 500, 2000),
        high=band_ratio(spec, freqs, 2000, 4000),
        nfr=float(b - a),
    )


def vec(m, pcm, names, s0=None):
    s0 = m["s0"] if s0 is None else s0
    f = frame_feats(pcm, s0)
    if not f:
        return None
    rH, r = m.get("refH"), m.get("r")
    rr = (r / rH) if (r is not None and rH not in (None, 0)) else 1.0
    bag = dict(f, r=float(r if r is not None else 0), rr=float(rr), emit=float(m.get("emit") or 0))
    return np.array([bag[k] for k in names], dtype=np.float64)


def official_flag(mid, kind, src):
    rows = res if src == "base" else cafe_res
    return mid in rows and any(i[1] == kind for i in rows[mid]["issues"])


def collect_rule(rule, names, augs=True):
    """Base + café engine sites, plus on-the-fly augs of the clean wav (dev only)."""
    X, y, meta = [], [], []
    for src, pat, wavdir in [
        ("base", f"{ROOT}/sites/base.qdat.*.jsonl", f"{ROOT}/qdat/wav"),
        ("cafe", f"{ROOT}/sites/cafe.qdat.*.jsonl", f"{ROOT}/noisy/cafe10-qdat"),
    ]:
        for m in load_sites(pat):
            if m["rule"] != rule or m["label"] is None:
                continue
            pcm = wav_f32(f"{wavdir}/{m['id']}.f32")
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
            meta.append(dict(id=m["id"], src=src, split=split, app=official_flag(m["id"], rule, src), r=m.get("r"), aug="none"))

    if not augs:
        return np.stack(X), np.array(y), meta

    # on-the-fly augs of CLEAN dev clips only, reusing site r/emit/s0 (speed scales s0)
    rng = np.random.default_rng(11)
    plan = [
        ("street5", lambda p, s0, rng: (mix_snr(p, noise_track("street"), 5, rng), s0)),
        ("kitchen10", lambda p, s0, rng: (mix_snr(p, noise_track("kitchen"), 10, rng), s0)),
        ("office10", lambda p, s0, rng: (mix_snr(p, noise_track("office"), 10, rng), s0)),
        ("reverb", lambda p, s0, rng: (reverb(p, rng), s0)),
        ("speed092", lambda p, s0, rng: (lambda y, rate: (y, s0 / rate))(*time_stretch(p, 0.92))),
        ("speed108", lambda p, s0, rng: (lambda y, rate: (y, s0 / rate))(*time_stretch(p, 1.08))),
        ("pitch_m2", lambda p, s0, rng: (pitch_shift(p, -2), s0)),
        ("pitch_p2", lambda p, s0, rng: (pitch_shift(p, 2), s0)),
    ]
    base_sites = [
        m
        for m in load_sites(f"{ROOT}/sites/base.qdat.*.jsonl")
        if m["rule"] == rule and m["label"] is not None and res.get(m["id"], {}).get("set") == "dev"
    ]
    for tag, fn in plan:
        for m in base_sites:
            pcm = wav_f32(f"{ROOT}/qdat/wav/{m['id']}.f32")
            if pcm is None:
                continue
            try:
                apcm, s0 = fn(pcm, m["s0"], rng)
            except Exception:
                continue
            v = vec(m, apcm, names, s0=s0)
            if v is None or not np.isfinite(v).all():
                continue
            X.append(v)
            y.append(int(m["label"]))
            meta.append(dict(id=m["id"], src="aug", split="dev", app=False, r=m.get("r"), aug=tag))
    return np.stack(X), np.array(y), meta


def fit_head(name, X, y, meta, names, rmax=None, train_src=None):
    """Train on dev (optionally including augs). Threshold = max score on clean dev-ok + 1e-4."""
    if train_src is None:
        tr = np.array([m["split"] == "dev" for m in meta])
    else:
        tr = np.array([m["split"] == "dev" and m["src"] in train_src for m in meta])
    Xtr, ytr = X[tr], y[tr]
    if len(Xtr) < 10 or ytr.sum() == 0 or (ytr == 0).sum() == 0:
        return None, 0.0
    mu, sd = Xtr.mean(0), Xtr.std(0) + 1e-4
    Z = lambda A: (A - mu) / sd
    n0, n1 = int((ytr == 0).sum()), int((ytr == 1).sum())
    clf = LogisticRegression(C=0.2, max_iter=4000, class_weight={0: 1, 1: min(n0 / max(n1, 1), 8)})
    t0 = time.time()
    clf.fit(Z(Xtr), ytr)
    dt = time.time() - t0
    w = clf.coef_[0] / sd
    b = float(clf.intercept_[0] - (clf.coef_[0] * mu / sd).sum())
    # 0 FA on clean (base) dev-ok, unaugmented
    dev_ok = tr & (y == 0) & np.array([m["src"] == "base" and m["aug"] == "none" for m in meta])
    if not dev_ok.any():
        dev_ok = tr & (y == 0) & np.array([m["src"] == "base" for m in meta])
    thr = float((X[dev_ok] @ w + b).max()) + 1e-4 if dev_ok.any() else 0.0
    b2 = b - thr
    head = dict(w=[float(x) for x in w.astype("float32")], b=float(b2), feats=list(names))
    if rmax is not None:
        head["rmax"] = rmax
    return head, dt


def pred(X, meta, head):
    w = np.array(head["w"], dtype=np.float64)
    s = X @ w + head["b"]
    rmax = head.get("rmax")
    ok_r = np.array([
        (m["r"] is not None and np.isfinite(m["r"]) and (rmax is None or m["r"] < rmax))
        for m in meta
    ])
    return (s > 0) & ok_r


def report(name, X, y, meta, head, tag=""):
    p = pred(X, meta, head)
    print(f"\n== {name} {tag}")
    for src in ("base", "cafe"):
        for split in ("dev", "test"):
            mask = np.array([m["split"] == split and m["src"] == src and m["aug"] == "none" for m in meta])
            if not mask.any():
                continue
            yt, pr, app = y[mask], p[mask], np.array([m["app"] for m in np.array(meta, dtype=object)[mask]])
            both = app | pr

            def fmt(val, pred):
                m = yt == val
                return f"{int(pred[m].sum())}/{int(m.sum())}" if m.any() else "-"

            new_fa = int(((pr & ~app) & (yt == 0)).sum())
            print(
                f"  {split:4} {src:4} head_err {fmt(1, pr):8} app_err {fmt(1, app):8} or_err {fmt(1, both):8}  "
                f"head_fa {fmt(0, pr):8} app_fa {fmt(0, app):8} or_fa {fmt(0, both):8}  new_fa {new_fa}"
            )


def clean_fa(head, rule, names):
    n = fa = 0
    hits = []
    for m in load_sites(f"{ROOT}/sites/base.clean.*.jsonl"):
        if m["rule"] != rule or m.get("r") is None:
            continue
        path = f"{ROOT}/rb/audio/{m['id']}.f32"
        pcm = wav_f32(path)
        if pcm is None:
            continue
        v = vec(m, pcm, names)
        if v is None:
            continue
        n += 1
        rmax = head.get("rmax")
        if rmax is not None and not (m["r"] < rmax):
            continue
        if float(np.dot(v, head["w"]) + head["b"]) > 0:
            fa += 1
            hits.append((m["id"], m["r"]))
    print(f"  clean pro FA {rule}: {fa}/{n}" + (f"  e.g. {hits[:5]}" if hits else ""))
    return fa, n, hits


def official_or_counts(rule, is_err, head, names, sites_by, wavdir_of):
    """Official res-cur OR head, unaugmented."""
    out = {}
    for src, rows in (("base", res), ("cafe", cafe_res)):
        for split in ("dev", "test"):
            eh = en = fa = ok = new = head_only = 0
            for mid, lab in labs.items():
                if rows.get(mid, {}).get("set") != split:
                    continue
                app = official_flag(mid, rule, src)
                m = sites_by.get((src, mid))
                h = False
                if m and head:
                    pcm = wav_f32(f"{wavdir_of[src]}/{mid}.f32")
                    if pcm is not None:
                        v = vec(m, pcm, names)
                        if v is not None:
                            rmax = head.get("rmax")
                            if m.get("r") is not None and np.isfinite(m["r"]) and (rmax is None or m["r"] < rmax):
                                h = float(np.dot(v, head["w"]) + head["b"]) > 0
                both = app or h
                if is_err(lab):
                    en += 1
                    eh += int(both)
                    head_only += int(h and not app)
                else:
                    ok += 1
                    fa += int(both)
                    new += int(h and not app)
            out[(rule, split, src)] = dict(err=f"{eh}/{en}", fa=f"{fa}/{ok}", new_fa=new, head_only=head_only)
            print(f"  official+head {rule} {split} {src}: err {eh}/{en} (head-only +{head_only}) fa {fa}/{ok} (new +{new})")
    return out


def is_err_fn(rule):
    if rule == "ghunna":
        return lambda lab: int(lab["noon_moshaddadah_len"]) == 0
    if rule == "ikhfa":
        return lambda lab: int(lab["noon_mokhfah_len"]) < 2
    if rule == "qalqala":
        return lambda lab: int(lab["qalqalah"]) == 0
    if rule == "munfasil":
        return lambda lab: int(lab["separate_madd"]) < 4
    return lambda lab: False


def main():
    t_all = time.time()
    os.makedirs(OUT_DIR, exist_ok=True)
    shipped = {}
    notes = []

    # ---- ghunna / ikhfa ----
    for rule in ("ghunna", "ikhfa"):
        print(f"\n##### {rule}: collect with augmentation")
        t0 = time.time()
        X, y, meta = collect_rule(rule, FEATS_G, augs=True)
        print(f"  collected {len(y)} rows ({int(y.sum())}+ / {int((y==0).sum())}-) in {time.time()-t0:.1f}s")
        sites_by = {}
        for m in meta:
            if m["aug"] == "none" and m["src"] in ("base", "cafe"):
                sites_by[(m["src"], m["id"])] = {"s0": None, "r": m["r"], "refH": None, "emit": 0}
        # reload proper site dicts for eval (need s0, refH, emit)
        sites_by = {}
        wavdir_of = {"base": f"{ROOT}/qdat/wav", "cafe": f"{ROOT}/noisy/cafe10-qdat"}
        for src, pat in (("base", f"{ROOT}/sites/base.qdat.*.jsonl"), ("cafe", f"{ROOT}/sites/cafe.qdat.*.jsonl")):
            for m in load_sites(pat):
                if m["rule"] == rule:
                    sites_by[(src, m["id"])] = m

        candidates = []
        # A: same rmax as phase 10, new feats + augs
        h, dt = fit_head(rule, X, y, meta, FEATS_G, rmax=P10_RMAX[rule])
        print(f"  fit A (rmax={P10_RMAX[rule]}) {dt:.3f}s")
        report(rule, X, y, meta, h, "A rmax+aug+feats")
        fa, n, hits = clean_fa(h, rule, FEATS_G)
        official_or_counts(rule, is_err_fn(rule), h, FEATS_G, sites_by, wavdir_of)
        candidates.append(("A", h, fa, dt))

        # B: no rmax (rely on threshold + features)
        h2, dt2 = fit_head(rule, X, y, meta, FEATS_G, rmax=None)
        print(f"  fit B (no rmax) {dt2:.3f}s")
        report(rule, X, y, meta, h2, "B no-rmax")
        fa2, n2, hits2 = clean_fa(h2, rule, FEATS_G)
        official_or_counts(rule, is_err_fn(rule), h2, FEATS_G, sites_by, wavdir_of)
        candidates.append(("B", h2, fa2, dt2))

        # C: slightly looser rmax, only if B had FA
        loose = {"ghunna": 1.62, "ikhfa": 1.40}
        h3, dt3 = fit_head(rule, X, y, meta, FEATS_G, rmax=loose[rule])
        print(f"  fit C (rmax={loose[rule]}) {dt3:.3f}s")
        report(rule, X, y, meta, h3, f"C rmax={loose[rule]}")
        fa3, n3, hits3 = clean_fa(h3, rule, FEATS_G)
        official_or_counts(rule, is_err_fn(rule), h3, FEATS_G, sites_by, wavdir_of)
        candidates.append(("C", h3, fa3, dt3))

        # keep a candidate only with 0 clean FA; prefer more test recall via later official counts
        safe = [(tag, h, fa, dt) for tag, h, fa, dt in candidates if fa == 0]
        if not safe:
            notes.append(f"{rule}: no new head with 0 clean FA; keep phase 10")
            print(f"  !! no safe {rule} head, keeping phase 10")
        else:
            # pick later by test base official+head in the printed logs; store all safe, choose below
            shipped[rule] = {"safe": safe, "names": FEATS_G}

    out = {
        "heads": {k: p10["heads"][k] for k in p10["heads"]},
        "hop": HOP,
        "sr": SR,
        "nfr": 10,
        "wall_s": round(time.time() - t_all, 2),
        "notes": notes,
        "phase11_candidates": {
            k: [{"tag": t, "rmax": h.get("rmax"), "fa0": True} for t, h, fa, dt in v["safe"]]
            for k, v in shipped.items()
        },
    }
    path = f"{OUT_DIR}/candidates.json"
    # write full safe heads for inspection
    dump = {"ghunna": {}, "ikhfa": {}}
    for k, v in shipped.items():
        for tag, h, fa, dt in v["safe"]:
            dump[k][tag] = dict(h, train_s=round(dt, 3))
    json.dump({"safe": dump, "notes": notes, "wall_s": out["wall_s"]}, open(path, "w"), indent=2)
    print("\nwrote", path, "wall", out["wall_s"], "s")


if __name__ == "__main__":
    main()
