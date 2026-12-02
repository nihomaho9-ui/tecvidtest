import type { PhonemeEvidence, ReferenceIndex } from "../engine/index.js";
import type { LoadedModel } from "./model.js";
export interface LockPoint {
    wi: number;
    timeMs: number;
}
/**
 * Re-encode each pause between two confidently matched words with a fresh model, and where that decode
 * carries an addition the neighbours do not explain, replace the gap's phones and posterior rows with it.
 * Returns the evidence to record. The in-context decode is kept wherever the cropped window adds nothing.
 */
export declare function spliceContextFreeGaps(model: LoadedModel, audio: Float32Array, sampleRate: number, chunks: PhonemeEvidence[], locks: LockPoint[], index: ReferenceIndex): Promise<PhonemeEvidence[]>;
