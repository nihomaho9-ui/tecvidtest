import type { ReferenceIndex } from "./reference.js";
/**
 * Align individual consonants independently of vowels, using the existing costs. Hard edits sharing an original
 * contiguous run on either side count as one independent change. This keeps a doubled identity change together
 * without inventing edits when vowels split a run, or erasing separate changes on both sides of a vowel.
 */
export declare function hardConsonantEdits(expected: string, observed: string): number;
export declare function lexicalWords(index: ReferenceIndex): {
    matches: (wi: number, heard: string) => boolean;
    ending: (wi: number, heardRaw: string) => {
        observedConsonant: boolean;
    } | null;
    droppedSuffixes: (wi: number) => string[];
    surplusWord: (wi: number, heard: string) => string | null;
    /** A substring of the nearby text can leave enough of its word to beat total omission.
     * Excision must not call that fragment surplus, even when it is itself an attested word. */
    fragmentOfSeam: (wi: number, heard: string) => boolean;
    alternative(wi: number, heard: string, context?: {
        before?: string;
        after?: string;
    }): boolean;
};
