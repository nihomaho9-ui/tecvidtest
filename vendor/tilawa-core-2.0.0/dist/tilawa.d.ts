import type { PhraseAsset, ReferenceAsset, ReferenceAssetV3 } from "./engine/index.js";
import type { VadOptions } from "./runtime/audio.js";
import type { LoadedModel } from "./runtime/model.js";
import type { ModelRegistry, ModelStorage, TierName } from "./runtime/models.js";
import type { ModelSet } from "./registry.js";
import type { ReferenceFile } from "./defaults.js";
import type { LoadStage } from "./errors.js";
import type { CapabilityEvent, EngineEvent, MemorizationPassage, SessionPolicy, TilawaSession } from "./session.js";
export declare const BUNDLED_PHRASES: PhraseAsset;
export interface LoadProgress {
    stage: LoadStage;
    loaded: number;
    total: number;
    /** 0..1 within the stage. */
    fraction: number;
    fromCache: boolean;
}
export interface TilawaOptions {
    /** Default "auto": `full`, unless the device reports under 4 GB of memory, or is mobile without WebGPU (`lite`). */
    tier?: TierName | "auto";
    /** Default "v2". "v1" loads the 1.0 models (`ref-v2`), with `assetBase` defaulting to `https://tilawa.dev/v1/`. */
    models?: ModelSet;
    /** Mirror of `https://tilawa.dev/v2/` (the default; `/v1/` with `models: "v1"`). */
    assetBase?: string;
    /**
     * The reference asset for the model's inventory (`@tilawa/core/assets/ref-v3.json` for the v2 models, `ref-v2.json`
     * for v1), for offline use; otherwise fetched from `assetBase` (bundled on Node).
     */
    reference?: ReferenceAsset | ReferenceAssetV3;
    /** Default: the bundled `phrases-v1`. */
    phrases?: PhraseAsset;
    /** A model you loaded yourself. The app keeps ownership: `dispose()` won't release it. */
    model?: LoadedModel;
    /** Where model (and, on web, reference) bytes are cached. */
    storage?: ModelStorage;
    providers?: string[];
    threads?: number;
    /** Where onnxruntime-web's `.wasm`/`.mjs` files are served. Default `<assetBase>runtime/ort/<ortVersion>/`. */
    wasmPaths?: string;
    onProgress?: (p: LoadProgress) => void;
    /** Cancels the download; `createTilawa` then rejects with an `AbortError`. */
    signal?: AbortSignal;
    /** Keep every session's evidence for `session.evidence()` (bug reports, benchmarks). Default false. */
    recordEvidence?: boolean;
}
export interface TilawaModelInfo {
    id: string;
    /** Null for a model passed in that isn't in the registry. */
    version: string | null;
    sha256: string | null;
    tier: TierName | null;
    backend: string;
    /** Why each earlier execution provider was skipped (web). */
    fallbacks: string[];
}
export interface MicrophoneOptions {
    /** Gate the audio with the energy VAD. Default off: the session clock then matches the wall clock. */
    vad?: VadOptions | boolean;
    /** Raw input level in dBFS, about every 20 ms; for a meter. */
    onLevel?: (db: number) => void;
    onEvents?: (events: EngineEvent[]) => void;
    /** A failed push (inference error). Default: logged, except `SessionEndedError`. */
    onError?: (e: unknown) => void;
    /**
     * Web: a context + stream acquired by `prepareMicrophone()` inside the user's tap. iOS Safari only starts audio
     * created or resumed during a user gesture, so call `prepareMicrophone()` synchronously in the click handler when
     * anything async (such as the first model download) happens before `listen()`. `listen()` takes ownership.
     */
    prepared?: PreparedMicrophone;
}
/** Web only: see `prepareMicrophone()` in `@tilawa/core/web`. */
export interface PreparedMicrophone {
    readonly context: AudioContext;
    readonly stream: Promise<MediaStream>;
    /** Releases the context and tracks if `listen()` is never called. */
    release(): void;
}
export interface Microphone {
    readonly sampleRate: number;
    /** True while the VAD hears speech (or its hangover); always true without the VAD. */
    readonly speaking: boolean;
    /** Stops the tracks, then ends the session: its final events. */
    stop(): Promise<EngineEvent[]>;
}
export interface Tilawa {
    startFreeRecitation(policy?: SessionPolicy): TilawaSession;
    startMemorization(passage: MemorizationPassage, policy?: SessionPolicy): TilawaSession;
    /** Microphone → session (web). Rejects with `MicrophoneError`. */
    listen(session: TilawaSession, options?: MicrophoneOptions): Promise<Microphone>;
    readonly capabilities: CapabilityEvent;
    readonly model: TilawaModelInfo;
    /** Disposes every open session and releases the ONNX session. */
    dispose(): Promise<void>;
}
export interface LoadContext {
    assetBase: string;
    registry: ModelRegistry;
    tier: TierName;
    signal?: AbortSignal;
    fetch: (url: string) => Promise<Response>;
    progress(stage: LoadStage, loaded: number, total: number, fromCache: boolean): void;
}
export interface Platform<O extends TilawaOptions> {
    autoTier(): TierName;
    loadModel(o: O, ctx: LoadContext): Promise<{
        model: LoadedModel;
        info: TilawaModelInfo;
    }>;
    loadReference(o: O, ctx: LoadContext, ref: ReferenceFile): Promise<ReferenceAsset | ReferenceAssetV3>;
    listen(session: TilawaSession, options?: MicrophoneOptions): Promise<Microphone>;
}
/** The registry entry a model came from (`registry`, or either shipped set), when it came from one. */
export declare function infoFor(model: LoadedModel, registry: ModelRegistry, fallbacks?: string[]): TilawaModelInfo;
export declare function createTilawaWith<O extends TilawaOptions>(platform: Platform<O>, o: O): Promise<Tilawa>;
/** The reference from `<assetBase><ref.path>`, kept in `storage` once verified. */
export declare function fetchReference(ctx: LoadContext, storage: ModelStorage, ref: ReferenceFile): Promise<ReferenceAsset | ReferenceAssetV3>;
/** A storage that already holds `bytes` at `key`, so a research loader takes the cached path. */
export declare function holding(key: string, bytes: Uint8Array): ModelStorage;
export declare const tierKey: (t: ModelRegistry["tiers"][number]) => string;
