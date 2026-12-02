import { cacheStorage } from "./runtime/web.js";
import type { WebModelOptions } from "./runtime/web.js";
import type { WebProvider } from "./runtime/web.js";
import type { Microphone, MicrophoneOptions, PreparedMicrophone, Tilawa, TilawaOptions } from "./tilawa.js";
import type { TilawaSession } from "./session.js";
export { cacheStorage };
/** Loads a tier with onnxruntime-web and warms it up. `registry` defaults to `MODEL_REGISTRY` (v2). */
export declare const loadWebModel: (o?: WebModelOptions) => Promise<import("./runtime/model.js").LoadedModel & {
    fromCache: boolean;
    fallbacks: string[];
}>;
export type { WebModelOptions, WebProvider } from "./runtime/web.js";
export { decodeWav } from "./runtime/wav.js";
export type { Microphone, MicrophoneOptions, PreparedMicrophone, Tilawa, TilawaOptions, LoadProgress, TilawaModelInfo } from "./tilawa.js";
export interface WebTilawaOptions extends TilawaOptions {
    providers?: WebProvider[];
}
/** Model + reference (cached in the Cache API), then a ready `Tilawa`. */
export declare function createTilawa(options?: WebTilawaOptions): Promise<Tilawa>;
/**
 * Call synchronously inside a click/tap handler: creates and resumes the AudioContext and asks for the microphone
 * while the gesture is still fresh (needed on iOS Safari), so `listen(session, { prepared })` works after awaits.
 */
export declare function prepareMicrophone(): PreparedMicrophone;
/**
 * Microphone → session: native rate, resampled to 16 kHz, optionally VAD-gated (off by default). Rejects with
 * `MicrophoneError` (`denied`, `unavailable`, `insecure-context`), or `SessionEndedError` for a session that has ended.
 * The loop mirrors the research `startMicrophone`; only the context and stream may be supplied by the caller.
 */
export declare function startMicrophone(session: TilawaSession, o?: MicrophoneOptions): Promise<Microphone>;
