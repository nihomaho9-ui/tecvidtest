export { ModelBudgetError, ModelIntegrityError } from "./runtime/models.js";
/** `pushAudio`, `pushEvidence` or `end` on a session that has ended or been disposed. */
export declare class SessionEndedError extends Error {
    name: string;
    constructor(message?: string);
}
export type LoadStage = "model" | "reference" | "warmup";
/** `createTilawa` could not load its model or reference. `cause` is the underlying error. */
export declare class TilawaLoadError extends Error {
    readonly stage: LoadStage;
    readonly cause: unknown;
    name: string;
    constructor(stage: LoadStage, cause: unknown);
}
export type MicrophoneErrorReason = "denied" | "unavailable" | "insecure-context";
/** `listen()` could not open the microphone. */
export declare class MicrophoneError extends Error {
    readonly reason: MicrophoneErrorReason;
    name: string;
    constructor(reason: MicrophoneErrorReason, message: string, options?: {
        cause?: unknown;
    });
}
export declare function abortError(signal?: AbortSignal): Error;
export declare const isAbortError: (e: unknown) => boolean;
