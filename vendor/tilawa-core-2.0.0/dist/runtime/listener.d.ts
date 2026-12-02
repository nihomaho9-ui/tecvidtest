import type { PhonemeEvidence } from "../engine/index.js";
import type { LoadedModel } from "./model.js";
export interface ListenerOptions {
    /** Attach per-frame top-k posteriors to each chunk: the checker's local-window check reads them. Default false; sessions turn it on. */
    posteriors?: boolean;
    topK?: number;
    /**
     * Attach a Tilawa-v2 multi-head model's extra outputs (`inter1_log_probs`, `timing_log_probs`, `gem`, `boundary`,
     * `conf`, articulatory heads) plus a per-frame local SNR as `evidence.heads`. Default: with `posteriors`. A
     * single-head model has none, and its evidence is unchanged.
     */
    heads?: boolean;
}
/** Tilawa-v2 head names in one streaming graph (`modal/v2_student_export.py`). */
export declare const V2_HEADS: readonly ["inter1_log_probs", "timing_log_probs", "gem", "boundary", "conf", "tafkheem", "ghunna", "qalqalah"];
/** Whether a graph's outputs include any Tilawa-v2 head. */
export declare const isMultiHead: (outputs: Record<string, unknown>) => boolean;
export interface Listener {
    /** Audio at any sample rate; returns the evidence that became final, or null when none did. */
    push(samples: Float32Array, sampleRate: number): Promise<PhonemeEvidence | null>;
    /** Pads and drains the stream: the rest of the evidence. */
    end(): Promise<PhonemeEvidence | null>;
    /** Fbank frames consumed so far; audio time is `frames * 10 ms`. */
    readonly frames: number;
    /** Output frames before this one are final: every phoneme starting earlier has been returned. */
    readonly decoded: number;
}
/**
 * Streaming phoneme listener: fbank, then the streaming Zipformer one window at a time, then a greedy CTC decode.
 * A chunk covers every frame decoded so far. A token run cut by a window's end is emitted with that window, its end
 * frame where the window ended.
 */
export declare function createListener(model: LoadedModel, options?: ListenerOptions): Listener;
export declare function topK(row: Float32Array, k: number): [number, number][];
