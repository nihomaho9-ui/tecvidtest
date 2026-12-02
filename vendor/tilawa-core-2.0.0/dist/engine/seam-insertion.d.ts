import type { PosteriorFrames } from "./ctc.js";
/**
 * Closed seam CTC lattice with an optional exact word between the two text sides.
 * Each word may have attested pronunciation variants. Word and contiguous side
 * repeats use today's repeat transitions. No repeat crosses the optional word,
 * so its entrance is traversed at most once. Its marginal is the forward-backward
 * mass through that entrance, summed over all frame timings, divided by total mass.
 * Blank runs are shared at boundaries, including the no-insertion boundary; there
 * is no epsilon path that counts the same blank timing twice. No phone-loop filler.
 */
export declare function seamInsertionMarginal(frames: Pick<PosteriorFrames, "startFrame" | "endFrame" | "row">, before: readonly (readonly (readonly number[])[])[], candidate: readonly (readonly number[])[], after: readonly (readonly (readonly number[])[])[], from: number, to: number, insertionCost: number, repeats?: boolean): number | null;
