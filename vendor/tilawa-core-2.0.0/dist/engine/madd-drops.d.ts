import type { ReferenceIndex } from "./reference.js";
export declare const isMaddLetter: (p: string) => boolean;
/**
 * Last consonant of the word once its final madd run is set aside. The duration of a connected madd is measured
 * from this consonant's onset to the next word's hamza.
 */
export declare function stemConsonant(phonemes: string, start: number, end: number): number;
export interface MaddDrop {
    /** The hamza-initial word that follows. */
    next: number;
    /** Phonemes of the shorter word at the parallel ayah. */
    alt: string;
}
export interface MaddSites {
    /** Word index to the hamza word after it. Connected madd munfasil, from the written phonemes. */
    munfasil: ReadonlyMap<number, number>;
    /**
     * Munfasil words whose final long vowel, dropped, is another mushaf word, and whose 4-word phrase with that
     * word occurs at another ayah. The parallel word itself does not end in a madd: a second spelling of the same
     * long vowel is not the shorter form.
     */
    drops: ReadonlyMap<number, MaddDrop>;
}
export declare function maddSites(index: ReferenceIndex): MaddSites;
