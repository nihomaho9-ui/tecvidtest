# Teacher label for one site: align the reference phoneme string (corpus tokens) with muaalem's phoneme output.
import difflib
MADD = set('اۥۦ')
def run_at(p, lo, hi, chars):
    """longest run of `chars` in p touching [lo, hi)"""
    best = 0; i = max(0, lo - 1)
    while i < min(len(p), hi + 1):
        if p[i] in chars:
            j = i
            while j < len(p) and p[j] in chars: j += 1
            k = i
            while k > 0 and p[k - 1] in chars: k -= 1
            best = max(best, j - k); i = j
        else: i += 1
    return best
def site_labels(toks, pred, i):
    ref = ''.join(toks); c0 = sum(len(t) for t in toks[:i]); c1 = c0 + len(toks[i]); tok = toks[i]
    sm = difflib.SequenceMatcher(None, ref, pred, autojunk=False)
    lo = hi = None
    for op, a0, a1, b0, b1 in sm.get_opcodes():
        if a1 <= c0 or a0 >= c1: continue
        if op == 'equal': s, e = b0 + max(0, c0 - a0), b0 + min(a1, c1) - a0
        else: s, e = b0, b1
        lo = s if lo is None else min(lo, s); hi = e if hi is None else max(hi, e)
    if lo is None: return None  # deleted region: let the word-level checks handle it
    if 'ڇ' in tok: return 0 if 'ڇ' in pred[max(0, lo - 1):hi + 1] else 1
    if tok[0] in 'ںۜ۾' or 'ں' in tok or '۾' in tok:  # ikhfa: the hidden nasal must stay hidden and held
        key = 'ں' if 'ں' in tok else '۾'; return 0 if run_at(pred, lo, hi, {key}) >= 2 else 1
    if tok[0] in MADD:
        n = run_at(pred, lo, hi, {tok[0]}); L = len(tok)
        if n == 0: return None
        return 1 if (n < 4 if L >= 4 else n >= 4) else 0
    if tok[0] in 'نم' and len(tok) >= 3: return 0 if run_at(pred, lo, hi, {tok[0]}) >= 3 else 1
    return None
