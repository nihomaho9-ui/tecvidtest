/** Running median over the latest `window` values. */
export class RunningMedian {
    window;
    values = [];
    constructor(window = 64) {
        this.window = window;
    }
    get count() {
        return this.values.length;
    }
    push(v) {
        if (!Number.isFinite(v) || v <= 0)
            return;
        this.values.push(v);
        if (this.values.length > this.window)
            this.values.shift();
    }
    median() {
        if (!this.values.length)
            return null;
        const s = [...this.values].sort((a, b) => a - b);
        const m = s.length >> 1;
        return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
    }
}
/** Soft occupancy: sum over `[from, to)` of the timing head's probability of `token`; null if a row is missing. */
export function occupancy(heads, token, from, to) {
    let n = 0;
    for (let f = from; f < to; f++) {
        const row = heads.timingRow(f);
        if (!row)
            return null;
        n += Math.exp(row[token]);
    }
    return n;
}
export class DelayedDurations {
    heads;
    pending = new Map();
    done = new Set();
    rate;
    results = [];
    rightContext;
    minVowels;
    constructor(heads, cfg = {}) {
        this.heads = heads;
        this.rate = new RunningMedian(cfg.window ?? 64);
        this.rightContext = cfg.rightContext ?? 10;
        this.minVowels = cfg.minVowels ?? 5;
    }
    /** Queue a site; the same reference phoneme at the same onset is queued once. */
    add(site) {
        const key = `${site.ref}@${site.from}`;
        if (this.done.has(key) || this.pending.has(key) || site.to <= site.from)
            return;
        this.pending.set(key, site);
    }
    /** Median short vowel, in 20 ms frames, so far. */
    get median() {
        return this.rate.count >= this.minVowels ? this.rate.median() : null;
    }
    /** Measure every site whose right context has landed, oldest first. Short vowels update the rate before later sites. */
    flush() {
        const edge = this.heads.auxEnd - this.rightContext;
        const ready = [...this.pending.entries()].filter(([, s]) => s.to <= edge).sort((a, b) => a[1].from - b[1].from);
        const out = [];
        for (const [key, s] of ready) {
            this.pending.delete(key);
            this.done.add(key);
            const frames = occupancy(this.heads, s.token, s.from, s.to);
            if (frames === null)
                continue;
            if (s.kind === "short") {
                this.rate.push(frames);
                continue;
            }
            const median = this.median;
            if (median === null)
                continue;
            const r = { ...s, frames, ratio: frames / median };
            if (s.kind === "gem") {
                let n = 0, sum = 0;
                for (let f = s.from; f < s.to; f++) {
                    const g = this.heads.gemAt(f);
                    if (g !== null)
                        (n++, (sum += g));
                }
                if (n)
                    r.gemProb = sum / n;
            }
            out.push(r);
            this.results.push(r);
        }
        return out;
    }
    all() {
        return this.results;
    }
}
