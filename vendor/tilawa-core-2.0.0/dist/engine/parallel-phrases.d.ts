import type { ReferenceIndex } from "./reference.js";
/**
 * Nats by which an attested parallel phrase must beat the written phrase on the CTC forward sum.
 * Correct unspliced surah-37 recitations by four readers outside the lab held-out set, decoded with the
 * shipped listener, never preferred the parallel (175 phrases, worst −8.0 nats). On phone audio the same
 * contrast moves up: fully clean practice spans stay negative (worst −0.7), and the worst correct span
 * away from a planted mistake is +2.9. Four nats sits above that tail and below the planted swaps.
 * Not a per-edit cost. One switch, per phrase.
 */
export declare const PHRASE_SWITCH = 4;
/**
 * Mean probability of the best non-blank token, on frames the blank does not own, below which the window is
 * not a heard phrase. A flat inventory sits near 0.02; 0.1 is a few times that.
 */
export declare const PHRASE_PEAK = 0.1;
/** Letter skeleton of a mushaf word: diacritics off, alef and alif maqsura folded. */
export declare function letterSkeleton(word: string): string;
/**
 * One attested substitute for the written phrase: the shared words keep the phonemes written here, and the
 * interior word takes the phonemes of a parallel occurrence. No inserted or restarted speech, only that word.
 */
export interface ParallelPath {
    /** Word index of the phrase's first word. */
    start: number;
    /** Word index of the interior word that differs. */
    word: number;
    /** Phonemes of the four written words. */
    written: string;
    /** The same phrase with `word` replaced by the parallel word's phonemes. */
    alt: string;
    /** Phonemes of the parallel word alone. */
    altWord: string;
}
/**
 * Every 4-word mushaf phrase whose interior word has another attested completion, keyed by that word.
 * Longer phrases with one interior difference contain one of these: the three shared words are a subset.
 * Paths do not cross a surah. Built once per index.
 */
export declare function parallelPaths(index: ReferenceIndex): ReadonlyMap<number, readonly ParallelPath[]>;
