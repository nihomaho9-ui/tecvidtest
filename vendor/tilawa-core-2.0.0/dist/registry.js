import { MODEL_REGISTRY as MODEL_REGISTRY_V1 } from "./runtime/registry.js";
import v2 from "./models-v2.json" with { type: "json" };
/** The v2 tiers (`tilawa-atomic-v3`, `ref-v3`), the default. `base` is relative; resolve it with `withBase`. */
export const MODEL_REGISTRY = v2;
/** The 1.0 tiers (`spliced-clean`, `ref-v2`), served from `https://tilawa.dev/v1/`. */
export { MODEL_REGISTRY_V1 };
export const MODEL_SETS = Object.freeze({
    v2: { registry: MODEL_REGISTRY, assetBase: "https://tilawa.dev/v2/" },
    v1: { registry: MODEL_REGISTRY_V1, assetBase: "https://tilawa.dev/v1/" },
});
