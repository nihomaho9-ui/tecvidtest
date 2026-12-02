import type { TopKPosteriors } from "./evidence.js";
/**
 * Top-k posterior rows accumulated across a session, expanded on demand into per-frame log-probabilities over the
 * blank (id 0) and the inventory tokens (ids 1..size).
 */
export declare class PosteriorFrames {
    private readonly size;
    private readonly boundaryId?;
    private ids;
    private probs;
    private k;
    private start;
    private readonly cache;
    /**
     * `boundaryId`: a word-boundary token (`ref-v3` `|`) whose probability is merged into blank, exactly, in every
     * row. Label sequences never carry it, so its mass is timing, not identity. Omitted, rows are unchanged.
     */
    constructor(size: number, boundaryId?: number | undefined);
    get startFrame(): number;
    get endFrame(): number;
    append(p: TopKPosteriors): void;
    /** Forget rows before `frame`. */
    dropBefore(frame: number): void;
    /** Whether token `id` is among the listed top-k at `frame`. */
    lists(frame: number, id: number): boolean;
    /** Log-probabilities of blank and every token at `frame`; omitted mass is spread over the unlisted tokens. */
    row(frame: number): Float64Array;
    /**
     * CTC negative log-likelihood, in nats, of `labels` (token ids, no blanks) over frames `[from, to)`.
     * `repeats` are inclusive label spans that may be said again: from the end of the span, the forward
     * sum may re-enter its first label. The same arcs the alignment already uses to repeat a contiguous
     * word or ayah. No filler loop. Omitted, the sum is the plain chain.
     * `cut`, when present, removes those frames from both the emissions and the
     * recurrence; it does not replace them with blank or modify stored evidence.
     */
    nll(labels: ArrayLike<number>, from: number, to: number, repeats?: ReadonlyArray<readonly [number, number]>, cut?: readonly [number, number]): number;
}
/**
 * CTC negative log-likelihood of `labels` over frames `[from, to)` of any log-probability rows (blank at 0). The sum
 * {@link PosteriorFrames.nll} runs, shared with the dense multi-head rows.
 */
export declare function ctcNll(rowAt: (frame: number) => ArrayLike<number>, labels: ArrayLike<number>, from: number, to: number, repeats?: ReadonlyArray<readonly [number, number]>, cut?: readonly [number, number]): number;
export declare function logAdd(a: number, b: number): number;
