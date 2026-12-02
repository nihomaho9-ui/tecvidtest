import type { EngineEvent } from "../engine/index.js";
import type { Session } from "./session.js";
/**
 * Event latency of a session fed audio in real time, from measured compute: push `i` arrives at `(i + 1) * pushMs`
 * of audio, starts once it has arrived and the previous push is done, and delivers its events when it finishes.
 *
 * - Word highlight: a `locked` position event moving to a new word, from the evidence time it carries (the end of the
 *   phoneme that moved it there) to delivery.
 * - Suspected: an error's first `suspected` event, from the onset of the first word after the error (the first position
 *   event past it, about when the wrong or skipped word ended) to delivery; 0 when the error was suspected earlier.
 */
export interface LatencyRun {
    audioMs: number;
    computeMs: number;
    highlight: number[];
    suspected: number[];
    events: EngineEvent[];
}
export declare function measureLatency(session: Session, samples: Float32Array, sampleRate: number, pushMs?: number, 
/** Wait for each push's arrival time on the wall clock, as a microphone would (battery and thermal runs). */
realtime?: boolean): Promise<LatencyRun>;
export declare function percentile(xs: number[], p: number): number | null;
