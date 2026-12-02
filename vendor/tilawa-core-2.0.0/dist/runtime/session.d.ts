import type { CapabilityEvent, CheckerEvent, CheckerPolicy, EngineEvent, PhonemeEvidence, PhraseAsset, ReferenceIndex, WordRef } from "../engine/index.js";
import type { ListenerOptions } from "./listener.js";
import type { LoadedModel } from "./model.js";
export interface SessionPolicy {
    /** Decision 5: a self-correction (or a recovered skip) goes `suspected` then `resolved`; count it as a mistake? Default false. */
    countSelfCorrections?: boolean;
    /** When a suspected wrong or added word is confirmed. Default 2.5 s after it. */
    confirm?: CheckerPolicy["confirm"];
    /** Below this mean decoder confidence an error ends `uncertain`. Default 0.6. */
    minConfidence?: number;
    /**
     * The tracker and checker see evidence in cells of this much audio on a fixed grid, so their events don't depend on
     * how the caller chunks audio or evidence. Default: one CTC frame (40 ms), so a cell is passed on as soon as it is decoded.
     */
    evidenceMs?: number;
}
export interface MemorizationPassage {
    surah: number;
    fromAyah: number;
    toAyah: number;
}
export interface EngineOptions {
    reference: ReferenceIndex;
    phrases?: PhraseAsset;
    model: LoadedModel;
    listener?: ListenerOptions;
    /** Keep every evidence chunk the listener produced, for `Session.evidence()` (benchmarks, bug reports). */
    recordEvidence?: boolean;
}
export interface Session {
    readonly mode: "memorization" | "free";
    /** The declared passage's first and last words; null in free recitation. */
    readonly passage: {
        from: WordRef;
        to: WordRef;
    } | null;
    readonly capabilities: CapabilityEvent;
    /** Called with every event, starting with `capabilities`. Returns an unsubscribe function. */
    subscribe(listener: (event: EngineEvent) => void): () => void;
    /** Microphone or file audio at any sample rate. */
    pushAudio(samples: Float32Array, sampleRate: number): Promise<EngineEvent[]>;
    /** Drains the listener and decides every open error, including warm-crop seam judgments when a teacher is installed. */
    end(): Promise<EngineEvent[]>;
    /** Evidence from another listener, bypassing the model; use `endEvidence` to finish. */
    pushEvidence(evidence: PhonemeEvidence): EngineEvent[];
    endEvidence(): EngineEvent[];
    /** Confirmed errors, plus resolved ones when the policy counts self-corrections. */
    mistakes(): CheckerEvent[];
    /** The evidence so far, when the engine records it; otherwise empty. */
    evidence(): PhonemeEvidence[];
}
export interface Engine {
    startMemorization(passage: MemorizationPassage, policy?: SessionPolicy): Session;
    startFreeRecitation(policy?: SessionPolicy): Session;
}
export declare function createEngine(options: EngineOptions): Engine;
