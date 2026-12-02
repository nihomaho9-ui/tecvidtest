export type AlignmentOp = {
    op: "match";
    ref: string;
    refAt: number;
    obsAt: number;
} | {
    op: "sub";
    ref: string;
    obs: string;
    refAt: number;
    obsAt: number;
} | {
    op: "del";
    ref: string;
    refAt: number;
} | {
    op: "ins";
    obs: string;
    obsAt: number;
};
/** Unit-cost Levenshtein alignment of observed phonemes against a reference span. */
export declare function align(ref: string, obs: string): AlignmentOp[];
