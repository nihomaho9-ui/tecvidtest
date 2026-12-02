import type { HeadFrames } from "./multihead.js";
/**
 * Speaker-rate-normalized duration ratios from the 20 ms `timing_log_probs` and `gem` heads. A site is measured only
 * once `rightContext` frames past its end have landed, never at the causal edge, and its duration is divided by the
 * speaker's running median short-vowel duration: a madd of ratio ~2 is two harakat for this reciter at this pace.
 */
export interface DurationConfig {
    /** 20 ms frames of evidence past a site's end before it is measured. Default 10 (200 ms). */
    rightContext?: number;
    /** Most recent short vowels the median runs over. Default 64. */
    window?: number;
    /** Short vowels measured before any ratio is reported. Default 5. */
    minVowels?: number;
}
export type DurationKind = "short" | "madd" | "gem";
export interface DurationSite {
    kind: DurationKind;
    /** Reference phoneme offset the site measures. */
    ref: number;
    /** CTC id of its token. */
    token: number;
    /** Half-open 20 ms frame range the token may occupy: from its onset to the next phone's onset. */
    from: number;
    to: number;
    /** `ref-v3` aux madd class (`aux_schema.madd`), for madd sites. */
    maddClass?: number;
}
export interface DurationRatio extends DurationSite {
    /** Expected occupied 20 ms frames: the timing head's probability mass on the token over the range. */
    frames: number;
    /** `frames` over the running median short-vowel frames at measuring time. */
    ratio: number;
    /** Mean P(geminated) over the range, for `gem` sites with the head present. */
    gemProb?: number;
}
/** Running median over the latest `window` values. */
export declare class RunningMedian {
    private readonly window;
    private values;
    constructor(window?: number);
    get count(): number;
    push(v: number): void;
    median(): number | null;
}
/** Soft occupancy: sum over `[from, to)` of the timing head's probability of `token`; null if a row is missing. */
export declare function occupancy(heads: HeadFrames, token: number, from: number, to: number): number | null;
export declare class DelayedDurations {
    private readonly heads;
    private readonly pending;
    private readonly done;
    private readonly rate;
    private readonly results;
    private readonly rightContext;
    private readonly minVowels;
    constructor(heads: HeadFrames, cfg?: DurationConfig);
    /** Queue a site; the same reference phoneme at the same onset is queued once. */
    add(site: DurationSite): void;
    /** Median short vowel, in 20 ms frames, so far. */
    get median(): number | null;
    /** Measure every site whose right context has landed, oldest first. Short vowels update the rate before later sites. */
    flush(): DurationRatio[];
    all(): readonly DurationRatio[];
}
