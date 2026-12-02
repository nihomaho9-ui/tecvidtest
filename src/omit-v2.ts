// Second opinion from the Tilawa v2 lite listener (@tilawa/core 2.0.0, MIT code, CC BY 4.0 weights;
// vendor/tilawa-core-2.0.0/README.md). It runs beside the main engine on the same 16 kHz chunks and only adds flags:
//   - confirmed omitted_word  -> "possible_omission"     (bench: dropped words 51% -> 91%, cut-off ayahs 71% -> 83%)
//   - confirmed wrong_word    -> "possible_substitution" (bench: wrong words 66% -> 83%)
//   - its position stepping back exactly one word inside an ayah -> "possible_repetition" (repeats 17% -> 63%)
//   - an *uncertain* wrong_word, kept for the end of the take: unsure() lists them, and main.ts flags those where the
//     main engine's own final verdict for the word is "wrong" too (wrong words, street noise 63% -> 80%)
// with no extra flag on clean or restarted takes (docs/IMPROVEMENT-PLAN.md, phase 3 and 4).
// Off unless enabled (?v2=1, sticky; ?v2=0 turns it off).
import type { Engine, EngineEvent, TilawaSession } from "../vendor/tilawa-core-2.0.0/dist/index.js";

type OrtLike = { InferenceSession: { create(model: Uint8Array, opts?: unknown): Promise<unknown> } };
export type V2Kind = "possible_omission" | "possible_substitution" | "possible_repetition";
export type OmitHandler = (surah: number, ayah: number, word0: number, kind: V2Kind) => void;
const CHECKER: Record<string, V2Kind> = { omitted_word: "possible_omission", wrong_word: "possible_substitution" };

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
  /** Words v2 suspected as wrong but left uncertain this take (cleared when the next take starts). */
  unsure(): { surah: number; ayah: number; word0: number }[];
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
  let pos: { a: number; w: number; t: number; back: boolean } | null = null;
  let ended = false;
  const last = new Map<string, { state: string; surah: number; ayah: number; word0: number; wrong: boolean }>();
  const flag = (surah: number, ayah: number, word0: number, kind: V2Kind) => {
    const key = `${surah}:${ayah}:${word0}:${kind}`;
    if (seen.has(key)) return;
    seen.add(key);
    onOmit(surah, ayah, word0, kind);
  };
  const take = (events: EngineEvent[]) => {
    for (const e of events) {
      if (e.type === "position") {
        // A repeat: the locked position steps back exactly one word in the same ayah, at least 0.2 s after the last
        // position and not straight after another backward step (a chain of those is a relock, not a repeat).
        const o = e.state === "locked" ? e.observed?.[0]?.word : null;
        if (!o || o.surah !== cur.s) continue;
        const t = e.timeMs / 1000;
        const back = !!pos && o.ayah === pos.a && o.word < pos.w;
        if (back && pos && !pos.back && pos.w - o.word === 1 && t - pos.t >= 0.2 && o.ayah >= cur.from) flag(o.surah, o.ayah, o.word - 1, "possible_repetition");
        pos = { a: o.ayah, w: o.word, t, back };
        continue;
      }
      if (e.type === "checker" && e.location.surah === cur.s && e.location.ayah > cur.from) {
        last.set(e.id, { state: e.state, surah: e.location.surah, ayah: e.location.ayah, word0: e.location.word - 1, wrong: e.errorClass === "wrong_word" });
      }
      const kind = e.type === "checker" && e.state === "confirmed" ? CHECKER[e.errorClass] : undefined;
      if (!kind || e.type !== "checker") continue;
      const { surah, ayah, word } = e.location;
      // The session starts where the main engine locked, often mid-ayah: never judge that first ayah.
      if (surah !== cur.s || ayah <= cur.from) continue;
      flag(surah, ayah, word - 1, kind);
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
      if (ended) { last.clear(); ended = false; }
      cur = { s: surah, from: ayah, last: ayah };
      pos = null;
      sess = engine.startMemorization({ surah, fromAyah: ayah, toAyah: nAyah.get(surah) ?? ayah });
    },
    push(pcm) {
      const s = sess;
      if (!s) return;
      s.pushAudio(pcm, 16000).then(take, () => { if (sess === s) sess = null; });
    },
    end: async () => { await close(); ended = true; },
    unsure: () => [...last.values()].filter((x) => x.wrong && x.state === "uncertain").map(({ surah, ayah, word0 }) => ({ surah, ayah, word0 })),
  };
}
