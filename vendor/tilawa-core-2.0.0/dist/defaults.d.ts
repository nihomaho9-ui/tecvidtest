import type { CheckerPolicy } from "./engine/index.js";
/** A reference asset: fetched from `<assetBase><path>`, also in `assets/`. */
export interface ReferenceFile {
    version: string;
    path: string;
    bytes: number;
    sha256: string;
}
/** The reference each model inventory is built against. `createTilawa` picks it from the model's manifest. */
export declare const REFERENCES: Readonly<Record<string, Readonly<ReferenceFile>>>;
/** The reference the default (v2) models are built against. */
export declare const REFERENCE: Readonly<ReferenceFile>;
/** What `createTilawa` and sessions use when an option is left out. */
export declare const DEFAULTS: Readonly<{
    /** Models at `models/<id>/<version>/model.onnx`, the reference at `reference/ref-v3.json`, ORT wasm at `runtime/ort/<ortVersion>/`. */
    assetBase: "https://tilawa.dev/v2/";
    /** `"v1"` loads the 1.0 models from `https://tilawa.dev/v1/` instead. */
    models: "v1" | "v2";
    tier: "full" | "lite" | "auto";
    /** Cache API cache (web) holding model and reference bytes. */
    cacheName: "tilawa-models";
    /** `listen()` gates audio with the VAD only when asked. */
    vad: false;
    policy: Readonly<{
        countSelfCorrections: false;
        confirm: Readonly<CheckerPolicy["confirm"] & object>;
        minConfidence: 0.6;
    }>;
}>;
