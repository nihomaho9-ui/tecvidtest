#!/usr/bin/env python3
"""Train tiny MLPs on already-scored synth word features; threshold on real
clean+restart interiors (0 FA there by construction); evaluate once on real
held-out benches. Selection uses synth recall only, never held-out labels."""
from __future__ import annotations
import json, time, sys
import numpy as np
from sklearn.neural_network import MLPClassifier

sys.path.insert(0, "/workspace/phase12-data")
sys.path.insert(0, str(__import__("pathlib").Path(__file__).resolve().parent))
from run_phase12 import rows_from_synth, collect_real_clean_rows, FEATS_W, ROOT, CKPT, save_json
from eval_wrong import SETS, score_set, fmt

def mlp_score(clf, X):
    # use proba so a JSON export (relu hidden + logistic out) can match
    return clf.predict_proba(X)[:, 1]

def export_mlp(clf, feats, thr):
    # coefs_[0] (H, F)? sklearn stores (n_in, n_hidden)
    W1 = clf.coefs_[0]  # (F, H)
    b1 = clf.intercepts_[0]
    W2 = clf.coefs_[1]  # (H, 1)
    b2 = clf.intercepts_[1]
    return dict(
        kind="mlp", activation="relu", out="logistic",
        feats=feats, thr=float(thr),
        W1=W1.astype("float32").T.tolist(),  # (H, F) for y = relu(W1@x+b1)
        b1=b1.astype("float32").tolist(),
        W2=W2.astype("float32").ravel().tolist(),
        b2=float(np.asarray(b2).ravel()[0]),
    )

def main():
    t0 = time.time()
    X, y, meta = rows_from_synth(f"{ROOT}/feats/word.jsonl")
    clean = collect_real_clean_rows()
    Xc = np.array([[r[k] for k in FEATS_W] for r in clean], dtype=np.float64)
    print(f"synth {len(y)} pos {int(y.sum())} clean-words {len(Xc)}", flush=True)
    rng = np.random.default_rng(11)
    trials = []
    best = None
    for i in range(16):
        hidden = int(rng.choice([8, 16, 24]))
        alpha = float(10 ** rng.uniform(-6, -3))
        seed = int(rng.integers(1e9))
        clf = MLPClassifier(hidden_layer_sizes=(hidden,), activation="relu", alpha=alpha,
                            max_iter=400, random_state=seed, early_stopping=True)
        t1 = time.time()
        clf.fit(X, y)
        dt = time.time() - t1
        sc = mlp_score(clf, Xc)
        thr = float(np.max(sc)) + 1e-4
        ss = mlp_score(clf, X)
        rec = float(((ss > thr) & (y == 1)).sum()) / max(int(y.sum()), 1)
        fa_s = int(((ss > thr) & (y == 0)).sum())
        rec_by = {}
        for kind in ("sub", "omit", "rep", "trunc"):
            m = np.array([r["kind"] == kind for r in meta])
            # positives of that kind at the labeled target
            rec_by[kind] = float(((ss > thr) & (y == 1) & m).sum()) / max(int((y[m] == 1).sum()) if m.any() else 0, 1)
        recd = dict(i=i, hidden=hidden, alpha=alpha, seed=seed, rec=rec, fa_s=fa_s, thr=thr, dt=round(dt, 3), rec_by=rec_by)
        trials.append(recd)
        print(f"  trial {i} H={hidden} rec={rec:.4f} synth-fa={fa_s} {rec_by} {dt:.2f}s", flush=True)
        if best is None or rec > best[0]["rec"] + 1e-12:
            best = (recd, clf, thr)
    print(f"best synth-rec {best[0]['rec']:.4f} H={best[0]['hidden']}", flush=True)
    # one eval on real benches
    clf, thr = best[1], best[2]
    head_lin_dummy = None  # custom scoring below

    # wrap score_set by computing extra flags via a patched features loop
    from eval_wrong import load_res, gop_words, features, rule_flags, CASES, is_hit, RB
    ev = {}
    for name, agr, timesn, lpn in SETS:
        agrs = load_res(agr)
        times = load_res(timesn)
        lpdir = f"{RB}/lp/{lpn}"
        stats = {k: dict(n=0, det=0, loc=0, fp=0, fpclips=0) for k in
                 ("clean", "restart", "omit", "sub", "rep", "trunc", "skip", "order")}
        n = 0
        head_only = {k: 0 for k in stats}
        for cid, c in CASES.items():
            if cid not in agrs or cid not in times:
                continue
            if not __import__("os").path.exists(f"{lpdir}/{cid}.f32"):
                continue
            n += 1
            base = list(agrs[cid].get("issues") or [])
            gw = gop_words(cid, c, times[cid], lpdir)
            fl = rule_flags(gw)
            extra = [{"s": c["exp"]["surah"], "a": f["a"], "w": f["w"], "src": "gop"} for f in fl]
            rows = [row for row in features(gw) if not row["edge"]]
            if rows:
                Xm = np.array([[row[k] for k in FEATS_W] for row in rows], dtype=np.float64)
                sc = mlp_score(clf, Xm)
                for row, s in zip(rows, sc):
                    if float(s) > thr:
                        extra.append({"s": row["s"], "a": row["a"], "w": row["w"], "src": "head"})
            iss = base + extra
            k = c["kind"]
            st = stats[k]
            st["n"] += 1
            if k in ("clean", "restart"):
                st["fp"] += len(iss)
                st["fpclips"] += int(len(iss) > 0)
            else:
                st["det"] += int(is_hit(iss, c) or (k in ("skip", "order") and len(iss) > 0))
                st["loc"] += int(is_hit(iss, c))
        ev[name] = {"n": n, "stats": stats,
                    "sub": f"{stats['sub']['det']}/{stats['sub']['n']}",
                    "clean_clips": stats["clean"]["fpclips"],
                    "restart_clips": stats["restart"]["fpclips"]}
        print(f"== {name} ({n} clips)")
        print(fmt(stats))
        print(f"  SUB {stats['sub']['det']}/{stats['sub']['n']}")
    model = export_mlp(clf, FEATS_W, thr)
    model["trial"] = best[0]
    save_json(f"{CKPT}/word_mlp.json", model)
    save_json(f"{CKPT}/word_mlp_eval.json", ev)
    save_json(f"{CKPT}/word_mlp_trials.json", trials)
    nbytes = 4 * (np.array(model["W1"]).size + np.array(model["b1"]).size + len(model["W2"]) + 1)
    print(f"exported {CKPT}/word_mlp.json ~{nbytes} bytes, wall {time.time()-t0:.1f}s")

if __name__ == "__main__":
    main()
