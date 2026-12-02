import type { PhonemeEvidence, PhraseAsset, ReferenceIndex, SeamInsertionEvidence } from "../engine/index.js";
import type { LoadedModel } from "./model.js";
/** One native frame at a time, extending a cell through a token's entire run.
 * This is an engine evidence clock; no scoring code or labels participate. */
export declare function insertionCells(chunks: PhonemeEvidence[]): PhonemeEvidence[];
/** Auxiliary metadata is carried by the first primary token, with all primary values intact. */
export declare function carryInsertionEvidence(chunks: PhonemeEvidence[], metadata: SeamInsertionEvidence[]): PhonemeEvidence[];
/** Read-only candidate discovery and warm teacher judgment. The tracker consumes only primary tokens. */
export declare function addInsertionEvidence(model: LoadedModel, audio: Float32Array, chunks: PhonemeEvidence[], index: ReferenceIndex, phrases?: PhraseAsset): Promise<PhonemeEvidence[]>;
