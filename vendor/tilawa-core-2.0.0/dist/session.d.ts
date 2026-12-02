/**
 * The public session: the research session (algorithm unchanged) inside a lifecycle (contract §3) and an audio tap.
 * Nothing here reads or changes what the listener, tracker or checker compute.
 */
import type { CapabilityEvent as ResearchCapabilityEvent, CheckerEvent, PhonemeEvidence, PositionEvent, WordRef } from "./engine/index.js";
import type { EngineOptions as ResearchEngineOptions, MemorizationPassage, SessionPolicy } from "./runtime/session.js";
export type { MemorizationPassage, SessionPolicy };
/** Schema v1 `capabilities`, plus the optional fields V1 adds. */
export interface CapabilityEvent extends ResearchCapabilityEvent {
    sdkVersion?: string;
    /** Registry version of the model, e.g. `1-int8` (`modelVersion` above is the model id, e.g. `spliced-clean`). */
    modelRelease?: string;
    modelSha256?: string;
    tier?: string;
    backend?: string;
}
export type EngineEvent = PositionEvent | CheckerEvent | CapabilityEvent;
/** `SessionPolicy` with every default filled in. */
export interface ResolvedSessionPolicy {
    countSelfCorrections: boolean;
    confirm: {
        after: "delay";
        ms: number;
    } | {
        after: "next-word";
    };
    minConfidence: number;
    evidenceMs: number;
}
/** The declared passage: its first and last words, and the ayah range it was declared with. */
export interface DeclaredPassage extends MemorizationPassage {
    from: WordRef;
    to: WordRef;
}
export type SessionState = "active" | "ending" | "ended" | "disposed";
/** Receives exactly the 16 kHz samples the listener gets, in order; `startMs` is the first sample's session-clock time. */
export type AudioTap = (pcm16k: Float32Array, startMs: number) => void;
export interface TilawaSession {
    /** uuid v4. */
    readonly id: string;
    readonly mode: "memorization" | "free";
    readonly passage: DeclaredPassage | null;
    readonly policy: Readonly<ResolvedSessionPolicy>;
    readonly capabilities: CapabilityEvent;
    readonly state: SessionState;
    /** ISO wall-clock time of the first sample pushed; null before any audio. */
    readonly startedAt: string | null;
    /** True while `listen()` gates this session's audio with the VAD. */
    readonly vad: boolean;
    /** Session-clock ms: 16 kHz audio delivered to the listener so far (after any VAD gating). */
    now(): number;
    /** The event channel. Called with `capabilities` first, then every event. Returns an unsubscribe function. */
    subscribe(listener: (event: EngineEvent) => void): () => void;
    /**
     * Taps the audio the listener receives (after resampling to 16 kHz). Never changes it; don't mutate the array.
     * Returns an unsubscribe function.
     */
    onAudio(fn: AudioTap): () => void;
    /**
     * Audio at any sample rate. Calls run one at a time in call order; callers need not await. Rejects with
     * `SessionEndedError` once `end()` has started, or with the backend error if inference fails (the session then ends).
     * Resolves with the events this audio produced, which subscribers also get (a convenience for tests).
     */
    pushAudio(samples: Float32Array, sampleRate: number): Promise<EngineEvent[]>;
    /** Drains the listener and decides every open error. Idempotent: every call returns the same promise. */
    end(): Promise<EngineEvent[]>;
    /** Drops subscribers, taps and retained buffers and rejects queued pushes. Does not release the shared model. */
    dispose(): void;
    /** Resolves once every queued `pushAudio`/`end` has run: all events for the audio received so far are out. */
    idle(): Promise<void>;
    /**
     * Called once when the session ends (`end()` settles, `endEvidence()`, or an inference failure) or is disposed;
     * at once if that already happened. Returns an unsubscribe function.
     */
    onEnded(fn: () => void): () => void;
    /** Evidence from another listener, bypassing the model (tests, replays). Don't mix with `pushAudio`. */
    pushEvidence(evidence: PhonemeEvidence): EngineEvent[];
    endEvidence(): EngineEvent[];
    /** Confirmed errors, plus resolved ones when the policy counts self-corrections. */
    mistakes(): CheckerEvent[];
    /** The evidence so far when the engine records it (`recordEvidence`); otherwise empty. */
    evidence(): PhonemeEvidence[];
}
/** Alias of `TilawaSession`. */
export type Session = TilawaSession;
export interface EngineOptions extends ResearchEngineOptions {
    /** Filled into `capabilities`; `backend` and `modelSha256` default to the model's. */
    info?: {
        tier?: string;
        backend?: string;
        modelSha256?: string;
        modelRelease?: string;
    };
}
export interface Engine {
    readonly capabilities: CapabilityEvent;
    startMemorization(passage: MemorizationPassage, policy?: SessionPolicy): TilawaSession;
    startFreeRecitation(policy?: SessionPolicy): TilawaSession;
}
/** Internal: the hooks `listen()` and the Tilawa instance use. */
export declare const internals: WeakMap<TilawaSession, {
    setVad(on: boolean): void;
    onClose(fn: () => void): void;
}>;
export declare function resolvePolicy(p: SessionPolicy | undefined, frameMs: number): ResolvedSessionPolicy;
export declare function createEngine(options: EngineOptions): Engine;
