import type { EngineEvent } from "./events.js";
import type { PhonemeEvidence } from "./evidence.js";
import type { AyahRef, PhraseAsset, ReferenceIndex } from "./reference.js";
import type { HypothesisOptions } from "./hypotheses.js";
export interface TrackerOptions {
    mode?: "free" | "memorization";
    /** Grams occurring more often than this carry too little location information to vote. */
    maxGramOccurrences?: number;
    maxCandidates?: number;
    /** Fit: a candidate fits only with PER at most this. Default 0.35. */
    maxPer?: number;
    /** Fit: and weighted cost per observed phoneme at most this. Default {@link MISFIT_MAX_COST}. */
    maxCost?: number;
    /** Evidence: `locked` needs at least this many observed phonemes. Default 10. */
    minPhonemes?: number;
    /** Evidence: and a span of at least this many words. Default 2. */
    minWords?: number;
    /**
     * Separation: `locked` needs the best distinct candidate to trail by `max(minSeparation, separationScale / n)`
     * plain edits for `n` observed phonemes, so short clips need a wider margin. Defaults {@link COMMIT_MIN_SEPARATION}
     * and {@link COMMIT_SEPARATION_SCALE}.
     */
    minSeparation?: number;
    separationScale?: number;
    /** `locked` also needs the top candidate's confidence at least this; a unique but poor fit stays `acquiring`. Default 0.08. */
    minLockConfidence?: number;
    /** Bonus for the intended or filename ayah (full) and its neighbours (half). Bounded so it can't override fit or separation. */
    prior?: {
        surah: number;
        ayah: number;
        weight: number;
    };
    /** Full prior bonus, uniformly, for any ayah inside one of the inclusive ranges (a surah or a page); `ayah: Infinity` ends at the surah's last ayah. Same cap as `prior`. */
    priorRange?: {
        ranges: {
            from: AyahRef;
            to: AyahRef;
        }[];
        weight: number;
    };
    /**
     * Once locked, a distant location must hold a global lock for this many consecutive observed phonemes before the
     * tracker jumps there. Default 8.
     */
    jumpPhonemes?: number;
    /**
     * Non-Quran phrases to recognise and skip in a stream. A basmala outside 1:1 and 27:30 is skipped too, and then
     * favours surah openings. Skipping only acts on earlier pushes, so a single-push clip is unaffected.
     */
    phrases?: PhraseAsset;
    /** Attach shortlist, state transition and alignment path to every position event. */
    trace?: boolean;
    /**
     * Streaming: before the first lock, run global search once per this much audio on a fixed grid of evidence time
     * rather than once per push. How often a stream is searched decides how short a prefix can lock, so with this set
     * the events don't depend on how the caller chunks evidence. Default: once per push (offline locate of a whole clip).
     */
    acquireMs?: number;
    /**
     * Tilawa-v2: retain the top-K competing hypotheses across ambiguous (mutashabihat) phrases and resolve one early
     * once the continuation picks it (see {@link Hypotheses}). Ambiguous events then list them in `hypotheses`.
     * Default on with a `ref-v3` index, off otherwise; `false` turns it off.
     */
    hypotheses?: boolean | HypothesisOptions;
    /**
     * Tilawa-v2: ranking cost, in `UNIT`s, for each heard `|` word boundary a candidate's alignment puts inside a word.
     * Used only when the evidence carries boundaries. Default `UNIT / 4`.
     */
    boundaryCost?: number;
}
export interface Tracker {
    push(evidence: PhonemeEvidence): EngineEvent[];
    end(): EngineEvent[];
}
/** Local recent cost above this, in plain edits per phoneme, is the misfit that starts a hold. */
export declare const MISFIT_MAX_COST = 0.35;
/** Commit separation, in plain edits: `max(COMMIT_MIN_SEPARATION, COMMIT_SEPARATION_SCALE / n)`. */
export declare const COMMIT_MIN_SEPARATION = 1;
export declare const COMMIT_SEPARATION_SCALE = 30;
/** The lock's commit margin for `n` observed phonemes, in plain edits. */
export declare function commitMargin(n: number, minSeparation?: number, separationScale?: number): number;
export interface IssueDropFit {
    n: number;
    /** Weighted cost per observed phoneme, in plain edits. */
    unedited: number;
    edited: number;
    /** Plain edits by which the edited anchor beats the written one. */
    gain: number;
    /** {@link commitMargin} for this span. */
    margin: number;
    explains: boolean;
}
/**
 * Cost of aligning every heard phoneme to a substring of `reference`, starting at its first phoneme, in `UNIT`s.
 * The same weighted word costs as local tracking (`subCost`, `insertionCost`, `deletionCost`).
 */
export declare function anchorFitCost(reference: string, heard: string): number | null;
/**
 * Whether applying an issue's edit to the anchor text explains a misfit. `written` is the anchor from the issue
 * through the drop; `edited` is that text with the issue's own edit applied; `heard` is the phonemes between them.
 * The edited fit must beat the unedited fit by the commit margin and fall below the misfit cost. No new threshold.
 */
export declare function issueDropFit(written: string, edited: string, heard: string, maxCost?: number, minSeparation?: number, separationScale?: number): IssueDropFit | null;
/**
 * An added word's heard phones deleted, the phones after them kept. `heard` is the issue through the drop;
 * `kept` is `heard` without the inserted span. The margin is the commit margin of the full span, so a short
 * tail is not asked to clear the margin a longer one would. Same word costs as {@link issueDropFit}.
 */
export declare function insertionDropFit(reference: string, heard: string, kept: string, maxCost?: number, minSeparation?: number, separationScale?: number): IssueDropFit | null;
export interface DestinationWord {
    /** Phonemes of the destination word this span aligned to. */
    destination: string;
    /** Heard phonemes the destination alignment gave that word. */
    heard: string;
}
/**
 * Heard words that fit a relocation's destination better than the anchor continuation with exactly one
 * inserted heard word, by the commit margin. A word the insertion hypothesis also fits, such as the anchor's
 * own next word, counts zero. `total` is the winning hypothesis's cost, in `UNIT`s, so callers can prefer the
 * anchor start the hypothesis actually explains.
 */
export declare function relocationSupport(anchorWords: readonly string[], heard: readonly DestinationWord[], minSeparation?: number, separationScale?: number): {
    count: number;
    total: number;
} | null;
/** What the tracker is fed from one chunk of listener evidence, in the product and in every bench alike: phonemes only. */
export declare function trackerInput(evidence: PhonemeEvidence): PhonemeEvidence;
/** The live session and lab replay first search on the same one-second grid. */
export declare const TRACKER_ACQUIRE_MS = 1000;
export declare function createTracker(index: ReferenceIndex, options?: TrackerOptions): Tracker;
