import type { MemorizationErrorClass } from "./events.js";
import type { FrameStats } from "./multihead.js";
/**
 * Tilawa-v2 confirmation gating: dual-head LLR fusion and uncertainty-adaptive margins.
 */
export interface GatingConfig {
    /** `true` forces it on, `false` off. Default `"auto"`: on once the evidence carries `inter1`, `conf` or SNR. */
    enabled?: boolean | "auto";
    /**
     * `fusedLLR = alpha * LLR_final + (1 - alpha) * LLR_inter1`, per error class. Without `inter1`, `LLR_final`.
     * Defaults: 0.5 for substitutions (`wrong_word`), 0.8 for omissions (`omitted_word`, `skipped_passage`) and additions.
     */
    alpha?: Partial<Record<MemorizationErrorClass, number>>;
    /**
     * Mean final-head entropy (nats): at `clean` or below it adds no uncertainty, at `noisy` or above, full. Default
     * 0.5 / 1.5: a top-5 row at 0.9 with the rest spread already reads about 0.5.
     */
    entropy?: {
        clean: number;
        noisy: number;
    };
    /** Mean `conf` probability: at `clean` or above no uncertainty, at `noisy` or below full. Default 0.85 / 0.45. */
    conf?: {
        clean: number;
        noisy: number;
    };
    /** Minimum `conf` over the span, same mapping. Default 0.6 / 0.15. */
    confMin?: {
        clean: number;
        noisy: number;
    };
    /** Local SNR (dB): at `clean` or above no uncertainty, at `noisy` or below full. Default 25 / 5. */
    snr?: {
        clean: number;
        noisy: number;
    };
    /** For omissions and skips, use the quality of the span that contains the gap. Default on with ref-v3. */
    absenceSpanQuality?: boolean;
    /** At full uncertainty the required margin is `need * (1 + marginGain)`. Default 1. */
    marginGain?: number;
    /** Above this uncertainty the early head must agree: its own LLR at least `agreeShare * need`. Default 0.35 / 0.5. */
    agreeAbove?: number;
    agreeShare?: number;
    /** At or above this uncertainty nothing confirms: the event ends `uncertain`. Default 0.95. */
    suppressAbove?: number;
}
export declare const DEFAULT_ALPHA: Record<MemorizationErrorClass, number>;
export interface GateInput {
    cls: MemorizationErrorClass;
    /** `nll(written) - nll(decoded)` on each head; inter1 null when the model has no early head. */
    llrFinal: number;
    llrInter1: number | null;
    /** The margin the static checker requires. */
    need: number;
    stats: FrameStats;
}
export interface GateResult {
    pass: boolean;
    fused: number;
    required: number;
    /** 0 = clean and confident, 1 = as unreliable as the config's `noisy` ends. */
    uncertainty: number;
    agree: boolean;
}
export declare function uncertainty(stats: FrameStats, cfg?: GatingConfig, cls?: MemorizationErrorClass): number;
export declare function gate(input: GateInput, cfg?: GatingConfig): GateResult;
