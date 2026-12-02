import type { WordRef } from "./events.js";
/** `ref-v2`: one continuous phoneme string per ayah. */
export interface ReferenceAsset {
    version: string;
    text: string;
    profile: Record<string, unknown>;
    inventory: {
        id: string;
        tokens: string;
    };
    ayahs: {
        s: number;
        a: number;
        w: string[];
        p: string;
        o: number[];
        iso: string[];
    }[];
}
/** Per-token factorized metadata in `ref-v3`, one digit per character of `p`. See the asset's `aux_schema`. */
export interface AuxStrings {
    gem: string;
    madd: string;
    tafkheem: string;
    ghunna: string;
    qalqalah: string;
}
/**
 * `ref-v3` (`tilawa-atomic-v3`): 38 atomic CTC ids, `1 = "|"` between the words of `p`, legal pausal forms per word
 * (`waqf`), isolated (ibtida + waqf) forms (`iso`), pausal madd classes (`wm`), the ayah-final word joined to the next
 * ayah (`we`), and per-token aux metadata.
 */
export interface ReferenceAssetV3 {
    version: string;
    source?: string;
    profile: Record<string, unknown>;
    inventory: {
        id: string;
        size: number;
        compact_tokens: string;
        vocab?: {
            id: number;
            symbol: string;
            char: string;
        }[];
    };
    ayahs: {
        s: number;
        a: number;
        w: string[];
        p: string;
        o: number[];
        iso: string[][];
        waqf: string[][];
        wm: number[];
        we: string;
        aux: AuxStrings;
    }[];
}
/** The `|` word-boundary token of `ref-v3`. */
export declare const WORD_BOUNDARY = "|";
/** Non-Quran phrases said around a recitation (isti'adha, takbir, amin...), phonemized with the reference profile. */
export interface PhraseAsset {
    version: string;
    phrases: {
        name: string;
        text: string;
        p: string;
    }[];
}
/** Convert legacy labels to the reference inventory. Atomic labels already in that inventory are preserved. */
export declare function normalizePhonemesForReference(phonemes: string, index: ReferenceIndex): string;
export interface AyahRef {
    surah: number;
    ayah: number;
}
/** Madani (Hafs, 604-page) mushaf page boundaries: `pages[n - 1]` is `[fromSurah, fromAyah, toSurah, toAyah]` of page n. */
export interface PageAsset {
    version: string;
    source: string;
    sourceSha256: string;
    pages: [number, number, number, number][];
}
export declare function pageRange(asset: PageAsset, page: number): {
    from: AyahRef;
    to: AyahRef;
};
export interface ReferenceWord extends WordRef {
    /** Half-open range in `ReferenceIndex.phonemes`. Empty when fully assimilated into a neighbour. */
    start: number;
    end: number;
}
export interface ReferenceIndex {
    version: string;
    inventoryId: string;
    tokens: ReadonlySet<string>;
    /** Every ayah's continuous phonemes, concatenated in mushaf order. */
    phonemes: string;
    words: ReferenceWord[];
    /** Supported connected and isolated pronunciations, in word order. */
    wordForms?: readonly (readonly string[])[];
    /** Context-free pause pronunciations, kept separate from connected forms. */
    isolatedWordForms?: readonly string[];
    /** Mushaf word text, in word order. Letter identity for parallel phrases; absent on hand-built indexes. */
    wordText?: readonly string[];
    gramSize: number;
    grams: ReadonlyMap<string, readonly number[]>;
    /** Index into `words` of the word covering a phoneme offset. */
    wordAt(offset: number): number;
    /**
     * `ref-v3` only. The word-boundary token: in `tokens` (so CTC ids follow the model) but never in `phonemes`;
     * evidence carries it as a timing signal (see `splitBoundaries`).
     */
    boundary?: string;
    /** `ref-v3` only. Legal pausal (waqf) forms of each word, in word order. */
    waqfForms?: readonly (readonly string[])[];
    /** `ref-v3` only. The ayah-final word as joined to the next ayah (wasl); undefined for other words. */
    waslForms?: readonly (string | undefined)[];
    /** `ref-v3` only. Aux metadata aligned 1:1 with `phonemes`. */
    aux?: AuxStrings;
}
export declare function loadReferenceIndex(asset: ReferenceAsset | ReferenceAssetV3): ReferenceIndex;
