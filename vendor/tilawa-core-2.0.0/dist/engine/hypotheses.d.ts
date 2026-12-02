/**
 * Top-K competing tracker hypotheses across ambiguous (mutashabihat) phrases. Each global assessment's fitting
 * candidates are matched to the retained hypotheses by overlapping word ranges; a hypothesis that stops being
 * listed for `dropAfter` assessments is dropped. One resolves early once it has led every retained competitor for
 * `resolveAfter` assessments in a row, its lead never shrinking, at least `minLeadShare` of the commit margin, while
 * its words kept extending and the runner-up's did not: the continuation picked it.
 */
export interface HypothesisOptions {
    /** Hypotheses retained. Default 3. */
    k?: number;
    /** Consecutive assessments the leader must hold. Default 2. */
    resolveAfter?: number;
    /** Share of the separation margin the leader's lead must reach. Default 0.5. */
    minLeadShare?: number;
    /** Assessments a hypothesis may go unlisted before it is dropped. Default 2. */
    dropAfter?: number;
}
export interface HypothesisCandidate {
    firstWord: number;
    lastWord: number;
    score: number;
}
export interface Hypothesis {
    firstWord: number;
    lastWord: number;
    score: number;
    /** Consecutive assessments this one was the leader. */
    led: number;
    /** Lead over the runner-up at each of those assessments. */
    leads: number[];
    missed: number;
    /** Its last word advanced at the latest assessment. */
    extended: boolean;
}
export declare class Hypotheses {
    private list;
    private readonly k;
    private readonly resolveAfter;
    private readonly minLeadShare;
    private readonly dropAfter;
    constructor(o?: HypothesisOptions);
    get retained(): readonly Hypothesis[];
    reset(): void;
    /**
     * One assessment: `pool` ranked best (lowest score) first, distinct locations. Returns whether the leader resolved
     * the ambiguity given the commit margin `required`.
     */
    update(pool: readonly HypothesisCandidate[], required: number): {
        resolved: boolean;
    };
}
