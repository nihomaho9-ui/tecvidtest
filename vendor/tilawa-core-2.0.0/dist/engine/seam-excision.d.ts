import type { PosteriorFrames } from "./ctc.js";
/** A held nasal after phones tentatively excised as surplus is a stopped nun, not
 * the previous word's tail. A bare nasal at the span's edge still strips normally.
 * The counterfactual neighbour fit must establish that these phones are surplus. */
export declare function surplusNasal(raw: string): string;
/** Closed read versus each neighbour omitted, on the same remaining frames.
 * Each word may use its canonical or pausal form. Both competitors get the same
 * choices and contiguous word-repeat arcs; neither has a filler path. The third
 * word is right context, not another neighbour being certified. */
export declare function excisedNeighbourMargins(frames: PosteriorFrames, idOf: (phone: string) => number, forms: readonly (readonly string[])[], from: number, to: number, cut: readonly [number, number]): number[] | null;
