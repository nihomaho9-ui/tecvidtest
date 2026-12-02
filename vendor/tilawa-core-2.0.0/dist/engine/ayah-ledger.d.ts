import type { PosteriorFrames } from "./ctc.js";
/**
 * One closed hypothesis over stored posteriors: ayahs in mushaf order, each word a contiguous
 * repeat arc and each ayah one too. The same forward sum the parallel phrase graph uses, plus
 * those repeat arcs. There is no phone-loop filler.
 */
export declare function hypothesis(ayahs: readonly (readonly string[])[], idOf: (phone: string) => number): {
    ids: number[];
    repeats: [number, number][];
};
/**
 * How many nats the in-order text with `ayahs[drop]` removed beats the text that keeps it,
 * on frames `[from, to)`. Positive means the ayah is absent. Null when either sum is impossible.
 */
export declare function absenceMargin(frames: PosteriorFrames, idOf: (phone: string) => number, ayahs: readonly (readonly string[])[], drop: number, from: number, to: number): number | null;
