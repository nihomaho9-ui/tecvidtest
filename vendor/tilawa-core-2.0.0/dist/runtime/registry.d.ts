import type { ModelRegistry } from "./models.js";
/** The shipped tiers. `base` is relative; point it at wherever the app hosts the files with `withBase`. */
export declare const MODEL_REGISTRY: ModelRegistry;
export declare function withBase(r: ModelRegistry, base: string): ModelRegistry;
