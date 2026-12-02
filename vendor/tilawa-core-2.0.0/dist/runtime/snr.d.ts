export declare class SnrEstimator {
    private readonly riseDb;
    private readonly maxDb;
    private floor;
    constructor(riseDb?: number, maxDb?: number);
    /** One fbank frame (natural-log mel energies); returns its SNR in dB. */
    push(logMel: Float32Array): number;
}
