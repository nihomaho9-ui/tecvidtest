import type { AlignmentOp } from "./align.js";
/** Integer cost units; one plain edit costs `UNIT`. */
export declare const UNIT = 10;
export declare function subCost(ref: string, obs: string): number;
export declare const isHeld: (p: string) => boolean;
/**
 * Collapse held-sound runs so CTC scoring doesn't charge length: a madd or ghunna run becomes one token, and a noon or
 * meem run of 3 or more (ghunna on a shadda) becomes two. Length stays the decoded alignment's job.
 */
export declare function collapseHeld(tokens: string[]): string[];
/**
 * Inserting `p` before `ref[at]`: lengthening when it sits beside a reference run of `p`. Only `ref` before `end` counts
 * as a neighbour.
 */
export declare function insertionCost(ref: string, at: number, p: string, end?: number): number;
/** Dropping `ref[at]`: shortening when it's part of a held run. */
export declare function deletionCost(ref: string, at: number): number;
export interface SpanAlignment {
    /** Half-open phoneme range in the searched reference. */
    start: number;
    end: number;
    /** Weighted cost in `UNIT`s, for ranking only. */
    cost: number;
    /** Unweighted phoneme edits along `path` divided by the matched reference length. */
    per: number;
    /** `refAt` is relative to `start`. */
    path: AlignmentOp[];
}
/** Starting inside a word: the clip was cut mid-word. */
export declare const MID_WORD_START = 10;
export interface AlignOptions {
    /** Per-phoneme decoder confidence. Leading observed phonemes can be dropped at `UNIT * conf` each. */
    conf?: ArrayLike<number>;
    /** Only allow starts where this holds. Other starts cost `MID_WORD_START`. */
    strictStart?: boolean;
}
/**
 * Semi-global weighted alignment of all of `obs` against a substring of `ref[lo, hi)`.
 * Word starts (`isStart`) are free; its end is free so an in-progress word can match.
 */
export declare function alignSubstring(ref: string, lo: number, hi: number, obs: string, isStart: (offset: number) => boolean, options?: AlignOptions): SpanAlignment | null;
