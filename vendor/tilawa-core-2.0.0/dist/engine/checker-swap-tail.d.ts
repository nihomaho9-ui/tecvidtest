import type { MemorizationErrorClass } from "./events.js";
interface Span {
    obsFrom: number;
    obsTo: number;
}
interface Accusation extends Span {
    cls: MemorizationErrorClass;
    word: number;
    last: number;
    lexicon?: boolean;
}
/**
 * A split substitution can leave an added-word tail across an ordinary inter-phone blank. Adjacency is
 * structural: no labelled pause or counting word visit between the accusations, and together they spell
 * one whole non-neighbour word. Spell-rule additions keep their independent accusation.
 */
export declare function swapTailUnion(wrong: Accusation | undefined, added: Accusation, context: {
    nextWord(wi: number): number;
    visits: readonly Span[];
    labelledPause(prev: number): boolean;
    heard(span: Span): string;
    spellsWord(wi: number, heard: string): string | null;
}): {
    obsFrom: number;
    obsTo: number;
    observed: string;
} | null;
export {};
