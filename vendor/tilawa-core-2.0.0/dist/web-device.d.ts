import type { TierName } from "./runtime/models.js";
type Nav = Partial<Navigator> & {
    gpu?: unknown;
    deviceMemory?: number;
    userAgentData?: {
        mobile?: boolean;
    };
};
/**
 * iPhone/iPad, where every browser is WebKit and a tab is killed past a tight memory cap. iPadOS reports a
 * desktop Mac user agent, so a touch "Mac" counts too.
 */
export declare function isAppleMobile(nav: Nav): boolean;
/** `tier: "auto"` on the web: lite on low-memory devices, phones without WebGPU and all iOS devices. */
export declare function autoWebTier(nav: Nav): TierName;
export {};
