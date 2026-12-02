"""Tilawa v2 lite (CC BY 4.0) streaming log-probs, matching the JS listener."""
from __future__ import annotations
import json
import numpy as np
import onnxruntime as ort
import torch
import torchaudio

MANIFEST = "/workspace/models/tilawa-v2/lite/manifest.json"
MODEL = "/workspace/models/tilawa-v2/lite/model.onnx"
SR = 16000


class V2Lite:
    def __init__(self):
        self.m = json.load(open(MANIFEST))
        self.sess = ort.InferenceSession(MODEL, providers=["CPUExecutionProvider"])
        self.window = self.m["window"]
        self.shift = self.m["shift"]
        self.mels = self.m["fbank"]["mels"]
        self.pad = self.m["fbank"]["padValue"]
        self.states_spec = self.m["states"]
        self.in_names = [i.name for i in self.sess.get_inputs()]

    def _zero_states(self):
        st = {}
        for s in self.states_spec:
            shape = s["shape"]
            if s["dtype"] == "int64":
                st[s["name"]] = np.zeros(shape, dtype=np.int64)
            else:
                st[s["name"]] = np.zeros(shape, dtype=np.float32)
        return st

    def fbank(self, pcm: np.ndarray) -> np.ndarray:
        x = torch.from_numpy(np.asarray(pcm, dtype=np.float32))
        if x.ndim == 1:
            x = x.unsqueeze(0)
        feats = torchaudio.compliance.kaldi.fbank(
            x,
            num_mel_bins=self.mels,
            frame_length=25.0,
            frame_shift=10.0,
            sample_frequency=SR,
            high_freq=-400,
            snip_edges=True,
            dither=0.0,
            use_energy=False,
        )
        return feats.numpy().astype(np.float32)

    def log_probs(self, pcm: np.ndarray) -> np.ndarray:
        feats = self.fbank(pcm)
        nfb = len(feats)
        total = int(np.floor((np.floor((nfb - 7) / 2) + 1) / 2))  # 40 ms frames
        if total <= 0:
            return np.zeros((0, 38), dtype=np.float32)
        pad = np.full((self.mels,), self.pad, dtype=np.float32)
        # pad so the last windows can run
        need = (total + self.window) * 2  # plenty
        if len(feats) < need:
            feats = np.concatenate([feats, np.tile(pad, (need - len(feats), 1))], 0)
        states = self._zero_states()
        rows = []
        consumed = 0
        out_frames = 0
        while out_frames < total:
            window = feats[consumed : consumed + self.window]
            if len(window) < self.window:
                window = np.concatenate([window, np.tile(pad, (self.window - len(window), 1))], 0)
            feeds = {"x": window.reshape(1, self.window, self.mels)}
            for name in self.in_names:
                if name != "x":
                    feeds[name] = states[name]
            out = self.sess.run(None, feeds)
            names = [o.name for o in self.sess.get_outputs()]
            od = dict(zip(names, out))
            for s in self.states_spec:
                key = "new_" + s["name"]
                if key in od:
                    states[s["name"]] = od[key]
            lp = od["log_probs"][0]  # (8, 38)
            keep = min(len(lp), total - out_frames)
            rows.append(lp[:keep])
            out_frames += keep
            consumed += self.shift
        return np.concatenate(rows, 0).astype(np.float32)


# CTC GOP alignment (same as tools/bench/gop/gop.py)
NEG = -1e9
TOK = "|ءبتثجحخدذرزسشصضطظعغفقكلمنهويںaiuAIU~"
ID = {ch: i + 1 for i, ch in enumerate(TOK)}


def words_of(ayah: dict):
    ws = ayah["p"].split("|")
    if ayah.get("iso"):
        ws[0] = ayah["iso"][0][0]
    if ayah.get("waqf"):
        ws[-1] = ayah["waqf"][-1][0]
    return [[ID[ch] for ch in w if ch in ID] for w in ws]


def align(lp, words, pen=1.0):
    T, K = lp.shape
    garb = lp[:, 1:].max(1) - pen
    st = [(-2, -1, True), (0, -1, True)]
    for wi, w in enumerate(words):
        if wi:
            st.append((1, -1, True))
            st.append((0, -1, True))
        for t in w:
            st.append((t, wi, False))
            st.append((0, -1, True))
    st.append((-2, -1, True))
    S = len(st)
    lab = np.array([s[0] for s in st])
    E = np.where(lab[None, :] == -2, garb[:, None], lp[:, np.clip(lab, 0, None)])
    D = np.full((T, S), NEG)
    B = np.zeros((T, S), np.int16)
    D[0, 0] = E[0, 0]
    D[0, 1] = E[0, 1]
    if S > 2:
        D[0, 2] = E[0, 2]
    opt = np.array([s[2] for s in st])
    for t in range(1, T):
        p0 = D[t - 1]
        p1 = np.concatenate([[NEG], p0[:-1]])
        p2 = np.concatenate([[NEG, NEG], p0[:-2]])
        ok2 = np.zeros(S, bool)
        ok2[2:] = opt[1:-1] & (lab[2:] != lab[:-2])
        p2 = np.where(ok2, p2, NEG)
        M = np.stack([p0, p1, p2])
        j = M.argmax(0)
        D[t] = M[j, np.arange(S)] + E[t]
        B[t] = j
    s = S - 1 if D[-1, S - 1] >= D[-1, S - 2] else S - 2
    path = [s]
    for t in range(T - 1, 0, -1):
        s -= B[t, s]
        path.append(s)
    path = path[::-1]
    per = [[] for _ in words]
    for t, s in enumerate(path):
        l, wi, _ = st[s]
        if wi >= 0:
            per[wi].append((t, l))
    return per


def gop_of(lp, frames):
    if not frames:
        return None, None, 0
    sc = {}
    for t, l in frames:
        row = lp[t].copy()
        e = row[l]
        row[0] = NEG
        row[l] = NEG
        sc.setdefault(l, []).append(e - row.max())
    toks = [np.mean(v) for v in sc.values()]
    return float(min(toks)), float(np.mean(toks)), len(frames)


def score_words(lp, ayah, t0=0, t1=None):
    t1 = t1 if t1 is not None else len(lp)
    sl = lp[t0:t1]
    words = words_of(ayah)
    per = align(sl, words)
    out = []
    for wi, fr in enumerate(per):
        gmin, gmean, n = gop_of(sl, fr)
        if fr:
            a, b = fr[0][0] + t0, fr[-1][0] + t0
        else:
            a = b = t0
        out.append(dict(w=wi, gmin=gmin, gmean=gmean, n=n, t0=int(a), t1=int(b) + 1))
    return out
