/** Disambiguation points (GLOSSARY): how far a reciter starting at a word must get before the text is unique. */
import type { ReferenceIndex } from "./reference.js";
/** Prefix-doubling suffix array of `s`. */
export declare function suffixArray(s: string): Int32Array;
/** Kasai: `lcp[r]` is the common prefix length of the suffixes at `sa[r - 1]` and `sa[r]` (`lcp[0] = 0`). */
export declare function lcpArray(s: string, sa: Int32Array): {
    lcp: Int32Array;
    rank: Int32Array;
};
/**
 * For every word, the number of further words a reciter starting there must recite before the phonemes so far occur
 * nowhere else in the Quran (0: the first word alone is unique), or -1 when the text never becomes unique. Exact
 * phoneme matches only, so near-identical passages disambiguate earlier here than they can in noisy evidence, and a
 * case ending that differs only because one copy ends its ayah can make a point one word early for a reciter who
 * pauses there.
 */
export declare function disambiguationWords(index: ReferenceIndex): Int32Array;
