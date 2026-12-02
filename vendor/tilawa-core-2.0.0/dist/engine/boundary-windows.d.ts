import type { ReferenceIndex } from "./reference.js";
/** Legal pronunciations of one word: connected, then (`ref-v3`) pausal, wasl into the next ayah, and isolated. */
export declare function legalForms(index: ReferenceIndex, wi: number): string[];
/**
 * Readings of the words `ws` in order: the canonical one, each word in `vary` swapped to each of its legal forms, and
 * the first and last swapped together (a stop before the span and one after it). At most `cap`, canonical first.
 */
export declare function legalReadings(index: ReferenceIndex, ws: readonly number[], vary: ReadonlySet<number>, cap?: number): string[];
/**
 * Flank windows to score an error over: the decoded `[f0, f1)`, the same with each edge snapped to the nearest heard
 * `|` boundary within `snap` frames, and their intersection. Distinct, at least 2 frames, inside `[lo, hi)`; at most `max`.
 */
export declare function boundaryWindows(f0: number, f1: number, boundaries: readonly number[], snap: number, max: number, lo: number, hi: number): [number, number][];
