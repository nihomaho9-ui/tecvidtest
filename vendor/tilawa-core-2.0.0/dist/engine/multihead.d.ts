import type { MultiHeadPosteriors, PhonemeEvidence } from "./evidence.js";
/**
 * Merges the word-boundary token into blank in one log-probability row: `p'_blank = p_blank + p_|`, `p'_| = 0`,
 * in log space (no exp underflow), then renormalized so the row sums to 1 in float64.
 */
export declare function mergeBoundaryIntoBlank(row: ArrayLike<number>, boundaryId: number): Float64Array;
/** Shannon entropy, in nats, of one log-probability row. */
export declare function rowEntropy(row: ArrayLike<number>): number;
/**
 * Splits `ref-v3` word-boundary tokens out of the decoded phonemes. The tracker and checker align phonemes only;
 * the boundary is timing, returned as the frame where each `|` run started. No-op (same object) without one.
 */
export declare function splitBoundaries(evidence: PhonemeEvidence, boundary: string | undefined): {
    evidence: PhonemeEvidence;
    boundaries: number[];
};
export interface FrameStats {
    /** Mean per-frame entropy of the final head, nats. */
    entropy?: number;
    /** Mean and minimum `conf` probability over the 20 ms frames inside the span. */
    confMean?: number;
    confMin?: number;
    /** Mean local SNR, dB. */
    snr?: number;
}
/**
 * Multi-head rows accumulated across a session, by absolute frame. Each head is optional: rows a chunk did not carry
 * read as absent (`null`), never as zeros.
 */
export declare class HeadFrames {
    private readonly boundaryId?;
    private inter1;
    private snr;
    private conf;
    private gem;
    private boundary;
    private timing;
    private vocab;
    /** Which heads the session has carried; sticky, so dropping old rows never turns a feature off. */
    private seen;
    /** Latest aux (20 ms) frame + 1 seen; the right edge delayed duration checks wait on. */
    auxEnd: number;
    end: number;
    constructor(boundaryId?: number | undefined);
    get hasInter1(): boolean;
    get hasConf(): boolean;
    get hasSnr(): boolean;
    get hasTiming(): boolean;
    get hasAny(): boolean;
    append(h: MultiHeadPosteriors): void;
    /** Forget 40 ms rows before `frame` (and their 20 ms rows). */
    dropBefore(frame: number): void;
    /** Early-layer row with `|` merged into blank; null when absent. */
    inter1Row(frame: number): Float64Array | null;
    /** CTC NLL on the early-layer head over `[from, to)`; null when any row is missing. */
    inter1Nll(labels: ArrayLike<number>, from: number, to: number): number | null;
    timingRow(auxFrame: number): Float64Array | null;
    gemAt(auxFrame: number): number | null;
    /** P(word boundary / unit onset) at a 20 ms frame. */
    boundaryAt(auxFrame: number): number | null;
    /** `conf` and SNR over the 40 ms frames `[from, to)`; fields stay undefined where the head is absent. */
    stats(from: number, to: number): FrameStats;
}
/**
 * Contiguous multi-head rows, appended per frame and cut into chunks of whole 40 ms frames (with their two 20 ms
 * frames each). The listener builds its chunks with it, and rechunking (the session's evidence grid) keeps the heads
 * aligned with `posteriors`.
 */
export declare class HeadsBuffer {
    startFrame: number;
    vocab: number;
    private inter1;
    private snr;
    private aux;
    private frames;
    get length(): number;
    add(h: MultiHeadPosteriors): void;
    /** The first `n` 40 ms frames (fewer if not held), removed from the buffer; null when nothing is held. */
    take(n: number): MultiHeadPosteriors | null;
}
