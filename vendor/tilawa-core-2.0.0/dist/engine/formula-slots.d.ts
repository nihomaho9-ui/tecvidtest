import type { ReferenceIndex } from "./reference.js";
/**
 * Pausal fillers of an ayah's final word after the identical two-word lead. The ayah boundary closes
 * the choice. Phones come from final occurrences, where the reference already has the pausal ending.
 * Mid-ayah words and indexes without mushaf text have no slots.
 */
export declare function formulaSlots(index: ReferenceIndex): ReadonlyMap<number, readonly string[]>;
