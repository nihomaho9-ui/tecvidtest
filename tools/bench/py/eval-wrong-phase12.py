#!/usr/bin/env python3
"""Score agreement (G_*) OR GOP (TH=0, main-engine times) OR an optional head, on real benches."""
from __future__ import annotations
import json, os, sys
import numpy as np

sys.path.insert(0, "/workspace/phase12-data")
sys.path.insert(0, str(__import__("pathlib").Path(__file__).resolve().parent))
from v2infer import words_of, align, gop_of

REF = json.load(open("/workspace/repos/tecvidtest/public/tilawa-v2/ref-v3.json"))
A = {(x["s"], x["a"]): x for x in REF["ayahs"]}
CASES = {c["id"]: c for c in json.load(open("/workspace/bench-data/rb/cases.json"))}
RB = "/workspace/bench-data/rb"
SETS = [
    ("mini", "G_cur", "cur", "p6cur"),
    ("cafe", "G_cafe", "curcafe10", "p6cafe"),
    ("street", "G_street", "curstreet5", "p6street"),
    ("held", "G_h", "cur_h", "p6cur_h"),
    ("heldcafe", "G_hc", "curcafe10_h", "p6cafe_h"),
]


def load_res(n):
    m = {}
    for f in os.listdir(f"{RB}/res/{n}"):
        for line in open(f"{RB}/res/{n}/{f}"):
            if line.strip():
                r = json.loads(line)
                m[r["id"]] = r
    return m


def gop_words(cid, c, times, lpdir):
    p = f"{lpdir}/{cid}.f32"
    if not os.path.exists(p) or times.get("err"):
        return []
    lp = np.fromfile(p, dtype=np.float32).reshape(-1, 38)
    T = len(lp)
    s = c["exp"]["surah"]
    tw = {}
    for k, t in (times.get("words") or {}).items():
        ks, ka, kw = map(int, k.split(":"))
        if ks == s:
            tw.setdefault(ka, []).append(t)
    out = []
    for a in sorted(x for x in tw if x > c["exp"]["ayah"]):
        t0 = max(0, int((min(tw[a]) - 2.5) / 0.04))
        t1 = min(T, int((max(tw[a]) + 1.0) / 0.04))
        if t1 - t0 < 10 or (s, a) not in A:
            continue
        sl = lp[t0:t1]
        per = align(sl, words_of(A[(s, a)]))
        for wi, fr in enumerate(per):
            gmin, gmean, n = gop_of(sl, fr)
            out.append({"s": s, "a": a, "w": wi, "gmin": gmin, "gmean": gmean, "n": n})
    return out


def rule_flags(words, th=0.0, nb=1.0):
    by = {}
    for w in words:
        if w.get("gmean") is None:
            continue
        by.setdefault((w["s"], w["a"]), {})[w["w"]] = w
    out = []
    for d in by.values():
        ws = sorted(d)
        for i, wi in enumerate(ws):
            if i == 0 or i == len(ws) - 1:
                continue
            v, l, r = d[wi], d[ws[i - 1]], d[ws[i + 1]]
            if v["gmean"] < th and l["gmean"] > nb and r["gmean"] > nb:
                out.append(v)
    return out


def is_hit(iss, c):
    tw = c.get("tw", -99)
    for i in iss:
        if i.get("s") == c["s"] and i.get("a") == c["b"]:
            w = i.get("w")
            if w is None or abs(w - tw) <= 1:
                return True
    return any(i.get("s") == c["s"] and i.get("a") == c["b"] for i in iss)


def features(words):
    """Per-word feature dicts including neighbors (for a head)."""
    by = {}
    for w in words:
        by.setdefault((w["s"], w["a"]), {})[w["w"]] = w
    rows = []
    for (s, a), d in by.items():
        ws = sorted(d)
        for i, wi in enumerate(ws):
            v = d[wi]
            l = d[ws[i - 1]] if i else None
            r = d[ws[i + 1]] if i + 1 < len(ws) else None
            rows.append(dict(
                s=s, a=a, w=wi,
                gmin=v["gmin"] if v["gmin"] is not None else -20,
                gmean=v["gmean"] if v["gmean"] is not None else -20,
                n=v["n"],
                lg=l["gmean"] if l and l["gmean"] is not None else 0,
                rg=r["gmean"] if r and r["gmean"] is not None else 0,
                edge=int(i == 0 or i == len(ws) - 1),
            ))
    return rows


def score_set(name, agr, timesn, lpn, head=None, head_th=0.0):
    agrs = load_res(agr)
    times = load_res(timesn)
    lpdir = f"{RB}/lp/{lpn}"
    stats = {k: dict(n=0, det=0, loc=0, fp=0, fpclips=0) for k in
             ("clean", "restart", "omit", "sub", "rep", "trunc", "skip", "order")}
    n = 0
    for cid, c in CASES.items():
        if cid not in agrs or cid not in times:
            continue
        if not os.path.exists(f"{lpdir}/{cid}.f32"):
            continue
        n += 1
        base = list(agrs[cid].get("issues") or [])
        gw = gop_words(cid, c, times[cid], lpdir)
        fl = rule_flags(gw)
        extra = [{"s": c["exp"]["surah"], "a": f["a"], "w": f["w"], "src": "gop"} for f in fl]
        if head is not None:
            w = np.array(head["w"], dtype=np.float64)
            b = head["b"]
            for row in features(gw):
                if row["edge"]:
                    continue
                vec = np.array([row[k] for k in head["feats"]], dtype=np.float64)
                if float(vec @ w + b) > head_th:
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
    return n, stats


def fmt(stats):
    lines = []
    for k, st in stats.items():
        if not st["n"]:
            continue
        if k in ("clean", "restart"):
            lines.append(f"  {k:8} n={st['n']} flags={st['fp']} clips={st['fpclips']} ({100*st['fpclips']/st['n']:.1f}%)")
        else:
            lines.append(f"  {k:8} n={st['n']} det={100*st['det']/st['n']:.1f}% loc={100*st['loc']/st['n']:.1f}%")
    return "\n".join(lines)


if __name__ == "__main__":
    head = None
    if len(sys.argv) > 1:
        head = json.load(open(sys.argv[1]))
        if "word" in head:
            head = head["word"]
    for name, agr, timesn, lpn in SETS:
        n, st = score_set(name, agr, timesn, lpn, head=head)
        print(f"== {name} ({n} clips)")
        print(fmt(st))
        if st["sub"]["n"]:
            print(f"  SUB {st['sub']['det']}/{st['sub']['n']} = {100*st['sub']['det']/st['sub']['n']:.1f}%")
