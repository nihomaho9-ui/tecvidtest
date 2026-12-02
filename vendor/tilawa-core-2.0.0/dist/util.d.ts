/** RFC 4122 v4. `crypto.randomUUID` is missing in insecure browser contexts and some React Native runtimes. */
export declare function uuid(): string;
/** Hex sha256, or null where WebCrypto is unavailable (plain-http pages, React Native). */
export declare function sha256Hex(bytes: Uint8Array): Promise<string | null>;
