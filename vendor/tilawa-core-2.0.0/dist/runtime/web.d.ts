import type { EngineEvent } from "../engine/index.js";
import type { VadOptions } from "./audio.js";
import type { LoadedModel } from "./model.js";
import type { ModelRegistry, ModelStorage, TierName } from "./models.js";
import type { Session } from "./session.js";
export * from "./index.js";
export declare function cacheStorage(name?: string): ModelStorage;
export type WebProvider = "webgpu" | "wasm";
export interface WebModelOptions {
    tier?: TierName;
    registry?: ModelRegistry;
    storage?: ModelStorage;
    /** Tried in order; a provider that fails to load or run a first window falls through to the next. */
    providers?: WebProvider[];
    /** WASM threads; above 1 needs cross-origin isolation. Ticket 02: 1 thread is as fast for a model this size. */
    threads?: number;
    /** Where the onnxruntime-web `.wasm`/`.mjs` files are served; self-host them for offline use. */
    wasmPaths?: string;
    allowOverBudget?: boolean;
    onProgress?: (loaded: number, total: number) => void;
}
/** `fallbacks`: why each earlier provider was skipped. */
export declare function loadWebModel(o?: WebModelOptions): Promise<LoadedModel & {
    fromCache: boolean;
    fallbacks: string[];
}>;
export interface Microphone {
    readonly sampleRate: number;
    /** True while the VAD hears speech (or its hangover). */
    readonly speaking: boolean;
    /** Stops capture and ends the session: the final events. */
    stop(): Promise<EngineEvent[]>;
}
export interface MicrophoneOptions {
    vad?: VadOptions | false;
    /** Raw input level in dBFS, about every 20 ms; for a meter. */
    onLevel?: (db: number) => void;
    onEvents?: (events: EngineEvent[]) => void;
    onError?: (e: unknown) => void;
}
/**
 * Captures the microphone into a session: native rate, resampled to 16 kHz, gated by the VAD. Browser echo
 * cancellation, noise suppression and AGC are off; they distort recitation more than they help a phoneme model.
 */
export declare function startMicrophone(session: Session, o?: MicrophoneOptions): Promise<Microphone>;
