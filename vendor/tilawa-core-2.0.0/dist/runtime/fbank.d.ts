/**
 * Streaming 80-dim log-mel fbank at 16 kHz, identical to the student's training features:
 * `torchaudio.compliance.kaldi.fbank(w, num_mel_bins=80, dither=0, energy_floor=1e-10, high_freq=-400)` on float
 * samples in [-1, 1]: 25 ms povey window, 10 ms shift, snip_edges, per-frame DC removal, pre-emphasis 0.97.
 */
export declare const SAMPLE_RATE = 16000;
export declare class Fbank {
    private readonly bank;
    constructor(options?: {
        highFrequency?: number;
    });
    private pending;
    private readonly re;
    private readonly im;
    /** Accepts 16 kHz float samples in [-1, 1]; returns every newly complete frame. */
    push(samples: Float32Array): Float32Array[];
}
