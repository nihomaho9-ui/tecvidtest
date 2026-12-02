import type { ReferenceIndex } from "./reference.js";
export interface LocalPosition {
    /** Reference phonemes consumed up to here (exclusive end of the last matched phoneme). */
    offset: number;
    /** Where the current contiguous run began; resets on a jump. */
    origin: number;
    /** Unweighted edits along the run, for its PER. */
    edits: number;
    /** Weighted cost per observed phoneme over the last `RECENT` phonemes, in plain edits. */
    recentCost: number;
    /** Weighted cost of the last observed phoneme, in plain edits. */
    stepCost: number;
}
export interface LocalSearch {
    /** Consume one observed phoneme. */
    step(p: string): void;
    position(): LocalPosition;
    /** The search state, to rewind to with `restore`. */
    save(): unknown;
    restore(state: unknown): void;
}
/**
 * Streaming alignment around a bookmark: one DP column over a window of nearby ayahs, advanced one observed phoneme at
 * a time, with jump arcs from the best state to any word start in the window. Work per phoneme is bounded by the window.
 */
export declare function createLocalSearch(index: ReferenceIndex, start: Omit<LocalPosition, "recentCost" | "stepCost">): LocalSearch;
