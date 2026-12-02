import type { CheckerEvent, EngineEvent, WordRef } from "./events.js";
import type { PhonemeEvidence } from "./evidence.js";
import { type ChannelCounts } from "./noisy-channel.js";
import type { PhraseAsset, ReferenceIndex } from "./reference.js";
import type { GatingConfig } from "./gating.js";
import type { DurationConfig, DurationRatio } from "./duration.js";
export interface CheckerPolicy {
    /** When a suspected wrong or added word is confirmed: after `ms` (2–3 s), or once the next word has begun. Default 2500 ms. */
    confirm?: {
        after: "delay";
        ms: number;
    } | {
        after: "next-word";
    };
    /** Whether resolved errors (self-corrections, recovered skips) count as mistakes. Default false. */
    countResolved?: boolean;
    /** Mean decoder confidence over an error's phonemes below which it ends `uncertain`, never `confirmed`. Default 0.6. */
    minConfidence?: number;
    /**
     * Before confirming a wrong, omitted or added word, compare how well the chunk posteriors around it (the word and one
     * either side) support the written words versus what was decoded, over all CTC timings. If the written words fit
     * nearly as well, the error ends `uncertain`. Default on; it needs posteriors on every chunk, and without them nothing
     * changes. `nats` overrides the margin the decode must win by (`SUPPORT`, doubled for a wrong word heard `UNSURE`).
     */
    localWindow?: boolean | {
        nats: number;
    };
    /**
     * Free recitation, while latched: at session end, confirm a suspected wrong or added word once a later word was
     * recited right, as a declared session does. Default true.
     */
    finaliseFree?: boolean;
}
export interface SeamInsertionCandidate {
    word: number;
    said: string;
    fromFrame: number;
    toFrame: number;
    seamFromFrame: number;
    seamToFrame: number;
    prefixFrame?: number;
}
/**
 * Tilawa-v2 engine features. Each defaults on with a `ref-v3` index (or, for the evidence-driven ones, once the
 * evidence carries the heads they read) and off on `ref-v2`, so a v1 session is unchanged. `false` turns one off.
 */
export interface CheckerV2Options {
    /** Dual-head LLR fusion and uncertainty-adaptive margins. See {@link GatingConfig}. */
    gating?: GatingConfig;
    /**
     * Score `supported()` over up to `maxWindows` flank windows, the decoded one plus those snapped to heard `|`
     * boundaries within `snapFrames`, and against each flank's legal waqf / wasl / isolated forms. The error stands only
     * if it wins in every window against the best legal reading. Default on with `ref-v3`; `snapFrames` 3, `maxWindows` 3.
     */
    boundaryWindows?: boolean | {
        snapFrames?: number;
        maxWindows?: number;
    };
    /** Posterior-verify `skipped_passage`: the frames between the flanks must not carry the skipped words. */
    verifySkips?: boolean;
    /** Declared mode without a tracker lock: confirm only an error with a heard flank. */
    declaredFlankAnchor?: boolean;
    /** Key decisions by recitation occurrence, so a later pass over the same words is judged afresh. */
    occurrences?: boolean;
    /** Speaker-rate-normalized delayed madd / gemination ratios from the 20 ms heads; read via `durations()`. */
    durations?: boolean | DurationConfig;
}
export interface CheckerOptions {
    /** Tilawa-v2 features; see {@link CheckerV2Options}. */
    v2?: CheckerV2Options;
    /** Auxiliary listener evidence may veto only posterior-certified seam spellings. */
    seamInsertion?: (candidate: SeamInsertionCandidate) => boolean;
    policy?: CheckerPolicy;
    /** Non-Quran phrases: an inserted block that is one of these (or a basmala) is not an added word. */
    phrases?: PhraseAsset;
    /**
     * The passage the session declared (memorization): the checker aligns against it rather than the tracker's lock, so
     * a wrong word that forms another ayah is still wrong. A tracker lock off the passage spanning `JUMP_WORDS` words is
     * a deliberate jump, followed until the tracker locks back inside the passage.
     */
    passage?: {
        from: WordRef;
        to: WordRef;
    };
    /**
     * Listener confusion counts for closed omission placement and ayah-final formula choices. The scored
     * build uses {@link LISTENER_CHANNEL}. An empty phone list leaves the channel decisions off.
     */
    channel?: ChannelCounts;
}
export interface Checker {
    /** One evidence chunk and the events the tracker returned for it. */
    push(evidence: PhonemeEvidence, events: EngineEvent[]): CheckerEvent[];
    /** Decides every open error: the session is over, so pending skips are not coming back. */
    end(events?: EngineEvent[]): CheckerEvent[];
    /** Confirmed errors, plus resolved ones when the policy counts them. */
    mistakes(): CheckerEvent[];
    /** Tilawa-v2: duration ratios measured so far (empty unless enabled and the evidence carries `timing`). */
    durations(): readonly DurationRatio[];
}
export declare function createChecker(index: ReferenceIndex, options?: CheckerOptions): Checker;
