import type { ReferenceIndex } from "./reference.js";
/**
 * A run of ayahs, four words or longer, copied elsewhere in the mushaf with at most one different word in each
 * ayah and at least one such slot. Exact copies are not spans: nothing differs, so nothing is held. Built from
 * letter skeletons only.
 */
export interface SlotSpan {
    /** Word index of each member's first word. */
    starts: readonly number[];
    /** Words in the run. The same for every member. */
    length: number;
    /** Word offsets that differ between members. */
    slots: readonly number[];
}
export declare function spanId(span: SlotSpan): string;
/** The longest span that contains `word`, if several copies of a refrain cover it. */
export declare function longestSpanAt(spans: readonly SlotSpan[], word: number): SlotSpan | null;
export declare function slotSpans(index: ReferenceIndex): readonly SlotSpan[];
/**
 * Min plain-edit cost of aligning the whole of `word` to any substring of `heard`, using the tracker's word costs.
 * `phones` is how much of `heard` that alignment consumed. `end` is the exclusive index in `heard` where it finished.
 */
export declare function wordSubstringCost(word: string, heard: string, tail?: boolean): {
    edits: number;
    phones: number;
    end: number;
} | null;
export interface ContinuationPick {
    id: number;
    edits: number;
    phones: number;
}
/**
 * Which member's next word the heard phones are. The current member wins when it fits and nobody beats it by
 * `margin`. Another member wins only when the current word does not fit and that one member does, ahead by the
 * margin. Otherwise wait: the word is not finished, or the copies still tie.
 */
export declare function continuationDecision(heard: string, candidates: readonly {
    id: number;
    phonemes: string;
}[], current: number, margin: (n: number) => number, maxCost: number): ContinuationPick | null;
