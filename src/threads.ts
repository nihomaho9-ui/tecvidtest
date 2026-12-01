// Opt-in multi-threaded inference (?mt=1, sticky; ?mt=0 turns it off). onnxruntime-web needs SharedArrayBuffer, i.e. a
// cross-origin-isolated page; GitHub Pages cannot send the COOP/COEP headers, so public/sw.js adds them once asked to.
// Headless Chrome, 8-core box (tools/bench/browser): app model 57.7 -> 37.8 (2 threads) -> 31.8 ms (4 threads) per
// streaming chunk, Tilawa v2 lite 23.4 -> 17.8 -> 14.9 ms. Same models and outputs, so detection is unchanged.
const KEY = "tecvid.mt";

export function mtWanted(): boolean {
  try {
    const q = new URLSearchParams(location.search).get("mt");
    if (q === "1" || q === "0") localStorage.setItem(KEY, q);
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

/** Persist the multi-thread toggle (settings UI). Query ?mt=1|0 still wins on the next load. */
export function setMtWanted(on: boolean): void {
  try { localStorage.setItem(KEY, on ? "1" : "0"); } catch { /* quota */ }
}

/** Threads for onnxruntime-web: up to 4, leaving a core for audio and UI; 1 unless the page is isolated. */
export function ortThreads(): number {
  if (!mtWanted() || !(globalThis as { crossOriginIsolated?: boolean }).crossOriginIsolated) return 1;
  const n = navigator.hardwareConcurrency || 2;
  return Math.max(1, Math.min(4, n - 1));
}

/** Tell the service worker whether to isolate the page; reload once so the headers apply. */
export function syncCoi(sw: ServiceWorker | null | undefined): void {
  if (!sw) return;
  const want = mtWanted();
  sw.postMessage({ type: "coi", on: want });
  const iso = !!(globalThis as { crossOriginIsolated?: boolean }).crossOriginIsolated;
  if (want === iso) {
    try { sessionStorage.removeItem(KEY); } catch { /* ignore */ }
    return;
  }
  try {
    if (sessionStorage.getItem(KEY)) return; // tried once this tab: the browser cannot isolate (e.g. no credentialless)
    sessionStorage.setItem(KEY, "1");
  } catch {
    return;
  }
  // Give the worker a moment to store the flag, then reload under (or out of) isolation.
  window.setTimeout(() => location.reload(), 300);
}
