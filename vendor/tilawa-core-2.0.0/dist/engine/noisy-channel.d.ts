/**
 * P(heard token | written phone) of the shipped listener, counted by {@link accumulateChannel} on
 * gold-excluded decodes under the shipped augmentation. Additive smoothing is the estimator, not a
 * fitted gate. A deletion is the written phone producing nothing. An insertion is a heard token
 * with no written phone.
 */
export interface ChannelCounts {
    phones: string[];
    /** Substitution counts, row = written phone, column = heard token. */
    sub: number[][];
    /** Deletion counts per written phone. */
    del: number[];
    /** Insertion counts per heard token. */
    ins: number[];
    /** Written phones that were aligned (substitutions + deletions). */
    nWritten: number;
    /**
     * Highest log-odds by which a non-neighbour word beat the best competitor on a clean
     * gold-excluded seam, under this span score. Unused by omission placement.
     */
    cut: number;
}
export interface Channel {
    phones: string[];
    index: Map<string, number>;
    /** log P(heard | written), including the match. Rows sum with `del` over the simplex. */
    logSub: Float64Array[];
    logDel: Float64Array;
    /** log probability of inserting this heard token, scaled per written phone. */
    logIns: Float64Array;
    cut: number;
}
export declare function channelFromCounts(c: ChannelCounts): Channel;
/** Viterbi log P(heard | written) under the channel. */
export declare function spanLogP(heard: readonly string[], written: readonly string[], ch: Channel): number;
/**
 * Count listener confusions along one minimum-cost alignment of a gold-excluded decode to its
 * canonical phones. Costs are the checker's existing edit costs, so the path is not fit here.
 */
export declare function accumulateChannel(counts: ChannelCounts, writtenRaw: string, heardRaw: string): void;
export declare function emptyCounts(phones: readonly string[], cut?: number): ChannelCounts;
