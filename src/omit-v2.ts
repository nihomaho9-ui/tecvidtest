// Second opinion on omitted words from the Tilawa v2 lite listener (@tilawa/core 2.0.0, MIT code, CC BY 4.0 weights;
// vendor/tilawa-core-2.0.0/README.md). It runs beside the main engine on the same 16 kHz chunks and only ever adds
// "possible_omission" flags: on the recitation bench (252 clips) it lifts dropped-word detection 51% -> 91% and
// truncated ayahs 71% -> 86% with no extra flag on clean or restarted takes (IqraEval non-pro readers: 18 -> 21 of
// 667 clips with a flag). Off unless enabled (?v2=1, sticky; ?v2=0 turns it off).
import type { Engine, EngineEvent, TilawaSession } from "../vendor/tilawa-core-2.0.0/dist/index.js";

type OrtLike = { InferenceSession: { create(model: Uint8Array, opts?: unknown): Promise<unknown> } };
export type OmitHandler = (surah: number, ayah: number, word0: number) => void;

const CACHE = "tecvid-tilawa-v2-1";
const FILES = {
  model: ["tilawa-v2/lite/model.onnx", "46a9eb19dd20174dd7236364202f98d6f35027c6aba9e1c550d4ad69f34557af"],
  manifest: ["tilawa-v2/lite/manifest.json", "59d3cf7b005014bdac542a1400dff68a2130b8722b3c6ab2c1fe2f569d220046"],
  ref: ["tilawa-v2/ref-v3.json", "e99a307aec4fd5d5d5bf8f3ad0d9dcb7f6f92c92f3e98c56a0ece874482d1c37"],
} as const;

export function omitV2Enabled(): boolean {
  try {
    const q = new URLSearchParams(location.search).get("v2");
    if (q === "1" || q === "0") localStorage.setItem("tecvid.v2", q);
    return localStorage.getItem("tecvid.v2") === "1";
  } catch {
    return false;
  }
}

async function hex(buf: ArrayBuffer): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", buf));
  return Array.from(d, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function getChecked(asset: (p: string) => string, path: string, sha: string): Promise<ArrayBuffer> {
  const url = asset(path);
  const cache = "caches" in window ? await caches.open(CACHE) : null;
  const hit = await cache?.match(url);
  if (hit) return hit.arrayBuffer();
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  const buf = await res.arrayBuffer();
  if ((await hex(buf)) !== sha) throw new Error(`${path}: sha256 mismatch`);
  try { await cache?.put(url, new Response(buf.slice(0))); } catch { /* cache optional */ }
  return buf;
}

export interface OmitV2 {
  /** The main engine is locked at surah:ayah. Starts (or restarts after a jump) the v2 session there. */
  follow(surah: number, ayah: number): void;
  push(pcm16k: Float32Array): void;
  end(): Promise<void>;
}

export async function createOmitV2(ort: OrtLike, asset: (p: string) => string, onOmit: OmitHandler): Promise<OmitV2> {
  const core = await import("../vendor/tilawa-core-2.0.0/dist/index.js");
  const [model, manifestBuf, refBuf] = await Promise.all([
    getChecked(asset, ...FILES.model), getChecked(asset, ...FILES.manifest), getChecked(asset, ...FILES.ref),
  ]);
  const dec = new TextDecoder();
  const manifest = JSON.parse(dec.decode(manifestBuf));
  const backend = await core.ortBackend(ort as never, new Uint8Array(model), "onnxruntime-web/wasm", { executionProviders: ["wasm"] });
  const refJson = JSON.parse(dec.decode(refBuf)) as { ayahs: { s: number; a: number }[] };
  const nAyah = new Map<number, number>();
  for (const x of refJson.ayahs) nAyah.set(x.s, Math.max(nAyah.get(x.s) ?? 0, x.a));
  const reference = core.loadReferenceIndex(refJson as never);
  const engine: Engine = core.createEngine({ reference, model: { manifest, backend, supported: manifest.supported } } as never);
  let sess: TilawaSession | null = null;
  let cur = { s: 0, from: 0, last: 0 };
  const seen = new Set<string>();
  const take = (events: EngineEvent[]) => {
    for (const e of events) {
      if (e.type !== "checker" || e.state !== "confirmed" || e.errorClass !== "omitted_word") continue;
      const { surah, ayah, word } = e.location;
      // The session starts where the main engine locked, often mid-ayah: never judge that first ayah.
      if (surah !== cur.s || ayah <= cur.from) continue;
      const key = `${surah}:${ayah}:${word}`;
      if (seen.has(key)) continue;
      seen.add(key);
      onOmit(surah, ayah, word - 1);
    }
  };
  const close = async () => {
    const s = sess;
    sess = null;
    if (!s) return;
    try { take(await s.end()); } catch { /* ended */ }
    try { s.dispose(); } catch { /* disposed */ }
  };
  return {
    follow(surah, ayah) {
      if (sess && surah === cur.s && ayah >= cur.last && ayah <= cur.last + 2) { cur.last = ayah; return; }
      if (sess && surah === cur.s && ayah >= cur.from && ayah < cur.last) return; // a repeat: keep going
      void close();
      cur = { s: surah, from: ayah, last: ayah };
      sess = engine.startMemorization({ surah, fromAyah: ayah, toAyah: nAyah.get(surah) ?? ayah });
    },
    push(pcm) {
      const s = sess;
      if (!s) return;
      s.pushAudio(pcm, 16000).then(take, () => { if (sess === s) sess = null; });
    },
    end: close,
  };
}
