import type { InferenceBackend } from "./model.js";
/** The subset of the API that onnxruntime-node, onnxruntime-web and onnxruntime-react-native share. */
export interface OrtModule {
    Tensor: new (type: "float32" | "int64", data: Float32Array | BigInt64Array, dims: readonly number[]) => unknown;
    InferenceSession: {
        create(model: string | Uint8Array, options?: Record<string, unknown>): Promise<OrtSession>;
    };
}
interface OrtSession {
    run(feeds: Record<string, unknown>): Promise<Record<string, {
        type: string;
        data: unknown;
        dims: readonly number[];
    }>>;
    release?(): Promise<void>;
}
export declare function ortBackend(ort: OrtModule, model: string | Uint8Array, name: string, options?: Record<string, unknown>): Promise<InferenceBackend>;
export {};
