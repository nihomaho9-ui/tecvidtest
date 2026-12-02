import type { ErrorClass } from "../engine/index.js";
export declare const MEMORIZATION_CLASSES: ErrorClass[];
export declare const ALL_CLASSES: ErrorClass[];
/** Every class the model's metadata doesn't list as supported is `unsupported`, so v1 can ship memorization-only. */
export declare function capabilities(supported: readonly ErrorClass[]): {
    supported: ErrorClass[];
    unsupported: ErrorClass[];
};
