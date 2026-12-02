/** Streaming windowed-sinc resampler, low-passed just under the output Nyquist. */
export declare class Resampler {
    readonly from: number;
    readonly to: number;
    private readonly ratio;
    private readonly cutoff;
    private history;
    /** Input position of the next output sample, relative to `history[0]`. */
    private pos;
    private static readonly TAPS;
    constructor(from: number, to: number);
    push(input: Float32Array): Float32Array;
    /** The samples still held back for the filter's right side. */
    flush(): Float32Array;
}
export interface VadOptions {
    /** Speech starts above this RMS level in dBFS once the noise floor is learnt; default 12 dB above the floor. */
    marginDb?: number;
    /** Keep this much audio after speech ends before closing, and this much before it starts. */
    hangMs?: number;
    preRollMs?: number;
}
/**
 * Energy VAD with an adaptive noise floor, on 16 kHz audio in 20 ms frames. It gates what reaches the listener, so the
 * model doesn't run on long silences. Dropped audio compresses the session's timeline, so the hangover must outlast the
 * checker's confirm delay (2.5 s by default): pending errors confirm on the blanks decoded during the hangover.
 */
export declare class Vad {
    private floorDb;
    private speaking;
    private silentMs;
    private pre;
    private rest;
    private readonly margin;
    private readonly hang;
    private readonly preRoll;
    private static readonly FRAME;
    constructor(options?: VadOptions);
    get active(): boolean;
    /** Returns the audio to pass on: speech plus pre-roll and hangover, in order. */
    push(samples: Float32Array): Float32Array;
}
