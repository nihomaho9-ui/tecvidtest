/** PCM WAV (8/16/24/32-bit int or 32-bit float) to mono float samples in [-1, 1]. */
export declare function decodeWav(bytes: Uint8Array): {
    sampleRate: number;
    samples: Float32Array;
};
