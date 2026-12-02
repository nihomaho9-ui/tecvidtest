import type { AyahRef, EngineEvent as ResearchEvent } from "./engine/index.js";
import type { EngineEvent } from "./session.js";
/**
 * The ayahs recited, in order, from a session's position events: the best observed word of every `locked` position,
 * with consecutive repeats of the same ayah collapsed. Replaces 0.x `final_sequence`.
 */
export declare function ayahsRecited(events: Iterable<EngineEvent | ResearchEvent>): AyahRef[];
