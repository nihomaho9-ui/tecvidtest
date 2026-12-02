/**
 * Context-free gap decode. The streaming model carries a long left context, so speech in a pause between two
 * matched words can come out blank or as the verse word the pause should not contain. A second decode of just
 * that gap has no verse context. Phonemes it recovers, and that are not the anchored neighbours, are the ones
 * the checker's added-word rule can confirm.
 *
 * `GAP_PAD_S` is both the audio kept either side of the gap (so the cropped model still sees the consonants at
 * the edges) and the shortest gap worth re-decoding: anything shorter is neighbour audio, not a pause.
 * `GAP_MIN_CONF` is the checker's default confidence for treating a decoded phone as sure.
 */
export declare const GAP_PAD_S = 0.3;
export declare const GAP_MIN_CONF = 0.6;
export interface GapPhoneme {
    p: string;
    /** Inclusive frame index. */
    start: number;
    end: number;
    conf: number;
}
export interface WordGap {
    /** Half-open frame range between the left word's last aligned phone and the right word's first. */
    fromFrame: number;
    toFrame: number;
    /** Reference phonemes of the anchored words. */
    left: string;
    right: string;
}
export declare function minGapFrames(frameMs: number): number;
/** Phones already in the gap are replaced by the cropped decode; everything outside the gap stays. */
export declare function placeGap(phonemes: GapPhoneme[], gap: WordGap, kept: GapPhoneme[]): GapPhoneme[];
/**
 * An insertion the checker can call an added word: at least `MIN_ADDED` phones and two consonants.
 * Shorter recoveries are breath, a held waqf vowel, or one noisy edge, and are not spliced.
 */
export declare function gapCarriesAddition(phones: {
    p: string;
}[]): boolean;
/**
 * Phones from a context-free decode of the padded gap whose centres lie in `[gapStart, gapEnd)`,
 * dropping a prefix that repeats the left word and a suffix that repeats the right word.
 */
export declare function recoverGapPhonemes(decoded: GapPhoneme[], gapStart: number, gapEnd: number, left: string, right: string): GapPhoneme[];
/**
 * Frame gaps between consecutive reference words in one monotonic recitation of `obs` against `phonemes[from, to)`.
 * A word anchors a side only when some phone aligned to it is at least `minConf`. The boundary itself is that
 * word's first and last aligned phone, so a low-confidence tail of the word stays with the word.
 */
export declare function interWordGaps(args: {
    phonemes: string;
    from: number;
    to: number;
    wordAt: (offset: number) => number;
    wordText: (wi: number) => string;
    obs: GapPhoneme[];
    minFrames: number;
    minConf?: number;
}): WordGap[];
