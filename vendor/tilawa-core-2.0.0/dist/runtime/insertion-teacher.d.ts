import type { PhonemeEvidence } from "../engine/index.js";
import type { InferenceBackend } from "./model.js";
/** The KD teacher's SeamlessM4T front end: Kaldi mel bins to Nyquist, per-bin unbiased variance, stride two. */
export declare function teacherFeatures(samples: Float32Array): {
    data: Float32Array;
    frames: number;
    mask: BigInt64Array;
};
export declare function createInsertionTeacher(backend: InferenceBackend, tokens: string, inventory: string): {
    decode(samples: Float32Array, k: number): Promise<PhonemeEvidence>;
};
