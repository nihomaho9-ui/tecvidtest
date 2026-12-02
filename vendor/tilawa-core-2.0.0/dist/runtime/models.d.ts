import type { ErrorClass } from "../engine/index.js";
import type { ModelManifest } from "./model.js";
/** PLAN.md: every tier a device holds, together, within 200 MB. */
export declare const MODEL_BUDGET_BYTES: number;
export type TierName = "lite" | "full";
export interface ModelTier {
    tier: TierName;
    id: string;
    /** Versioned separately from the SDK; a new version replaces the cached one. */
    version: string;
    /** URL prefix of the model files; `manifest.file` is fetched from here. */
    base: string;
    bytes: number;
    sha256: string;
    supported: ErrorClass[];
    manifest: ModelManifest;
    /** Shown to developers; e.g. that the tier is over budget until it is quantised. */
    note?: string;
}
export interface ModelRegistry {
    schema: 1;
    tiers: ModelTier[];
    auxiliary?: {
        id: string;
        purpose: "seam-insertion";
        precision: "float32";
        inventory: string;
        file: string;
        bytes: number;
        sha256: string;
        externalData: {
            file: string;
            bytes: number;
            sha256: string;
        }[];
    }[];
}
/** Persistent bytes by key: Cache API on web, a directory on Node, an app-provided store on React Native. */
export interface ModelStorage {
    get(key: string): Promise<Uint8Array | null>;
    put(key: string, bytes: Uint8Array): Promise<void>;
    delete(key: string): Promise<void>;
    keys(): Promise<string[]>;
}
export declare class ModelBudgetError extends Error {
}
export declare class ModelIntegrityError extends Error {
}
export interface FetchModelOptions {
    tier: TierName;
    registry: ModelRegistry;
    storage: ModelStorage;
    fetch?: (url: string) => Promise<Response>;
    onProgress?: (loaded: number, total: number) => void;
    /** Load a tier that doesn't fit the budget (the fp32 export before ticket 10 quantises it). Default false. */
    allowOverBudget?: boolean;
    budgetBytes?: number;
}
export interface FetchedModel {
    tier: ModelTier;
    bytes: Uint8Array;
    fromCache: boolean;
}
export declare function fetchModel(o: FetchModelOptions): Promise<FetchedModel>;
export declare function memoryStorage(): ModelStorage;
