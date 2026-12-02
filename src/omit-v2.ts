// Second opinion from the Tilawa v2 lite listener (@tilawa/core 2.0.0, MIT code, CC BY 4.0 weights;
// vendor/tilawa-core-2.0.0/README.md). It runs beside the main engine on the same 16 kHz chunks and only adds flags:
//   - confirmed omitted_word  -> "possible_omission"     (bench: dropped words 51% -> 91%, cut-off ayahs 71% -> 83%)
//   - confirmed wrong_word    -> "possible_substitution" (bench: wrong words 66% -> 83%)
//   - its position stepping back exactly one word inside an ayah -> "possible_repetition" (repeats 17% -> 63%)
//   - an *uncertain* wrong_word, kept for the end of the take: unsure() lists them, and main.ts flags those where the
//     main engine's own final verdict for the word is "wrong" too (wrong words, street noise 63% -> 80%)
//   - at the end of each session, a CTC GOP check on its own posteriors (src/gop.ts) -> "possible_substitution"
//     Windows use markWord() times from the main engine when any were given (phase 9); otherwise v2's own locks.
//     (wrong words café 10 dB 71% -> 83%; held-out 77.1% -> 82.9% with main-engine times and TH 0)
// with no extra flag on clean or restarted takes (docs/IMPROVEMENT-PLAN.md, phases 3, 4 and 9).
// Off unless enabled (?v2=1, sticky; ?v2=0 turns it off).
import type { Engine, EngineEvent, TilawaSession } from "../vendor/tilawa-core-2.0.0/dist/index.js";
import { gopFlags, wordHeadFlags, type GopAyah } from "./gop.ts";
import WORD_HEAD from "./word-head.json" with { type: "json" };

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

const V2KEY = "tecvid.v2";

export function omitV2Enabled(): boolean {
  try {
    const q = new URLSearchParams(location.search).get("v2");
    if (q === "1" || q === "0") localStorage.setItem(V2KEY, q);
    return localStorage.getItem(V2KEY) === "1";
  } catch {
    return false;
  }
}

/** Persist the second-opinion toggle (settings UI). Query ?v2=1|0 still wins on the next load. */
export function setOmitV2Enabled(on: boolean): void {
  try { localStorage.setItem(V2KEY, on ? "1" : "0"); } catch { /* quota */ }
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
  /** The main engine first placed this word (0-based) of the current session's surah. Times are audio seconds since follow(). */
  markWord(ayah: number, word0: number): void;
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
  type Out = Record<string, { data: unknown; dims?: readonly number[] }>;
  const raw = (await core.ortBackend(ort as never, new Uint8Array(model), "onnxruntime-web/wasm", { executionProviders: ["wasm"] })) as unknown as { run(f: unknown): Promise<Out> };
  // Keep the listener's per-frame log_probs for the GOP check. Runs while an old session is still closing cannot be
  // told apart from the new session's, so a session that saw any is not GOP-checked.
  const V = 38;
  type Cap = { lp: Float32Array[]; n: number; ok: boolean };
  let cap: Cap | null = null, closingCap: Cap | null = null, closing = 0;
  const backend = { ...raw, run: async (f: unknown) => {
    const o = await raw.run(f);
    const d = o.log_probs?.data;
    if (d instanceof Float32Array) {
      if (cap && closing) cap.ok = false;
      const c = cap ?? closingCap;
      if (c && c.n < 25 * 60 * 20 * V) { c.lp.push(Float32Array.from(d)); c.n += d.length; } // up to 20 min
    }
    return o;
  } };
  const refJson = JSON.parse(dec.decode(refBuf)) as { ayahs: (GopAyah & { w?: string[] })[] };
  const nAyah = new Map<number, number>();
  const ayahRef = new Map<string, GopAyah & { w?: string[] }>();
  for (const x of refJson.ayahs) { nAyah.set(x.s, Math.max(nAyah.get(x.s) ?? 0, x.a)); ayahRef.set(`${x.s}:${x.a}`, x); }
  const nWords = (s: number, a: number) => ayahRef.get(`${s}:${a}`)?.p.split("|").length ?? 0;
  // When the listener first placed each word of the session (s from session start), per ayah.
  let heard = new Map<number, number[]>();
  const heardKey = new Set<string>();
  // Main engine first-lock times, same clock (audio seconds since follow()). Preferred for GOP windows.
  let mainHeard = new Map<number, number[]>();
  const mainHeardKey = new Set<string>();
  let pushed = 0;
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
        const h = (e.state === "locked" || e.state === "ambiguous") ? e.observed?.[0] : null;
        if (h && h.span.start.surah === cur.s && h.span.end.surah === cur.s && h.span.start.ayah >= cur.from) {
          let { ayah: a, word: k } = h.span.start;
          const end = h.span.end;
          for (let guard = 0; guard < 400 && (a < end.ayah || (a === end.ayah && k <= end.word)); guard++) {
            const key = `${a}:${k}`;
            if (!heardKey.has(key)) { heardKey.add(key); if (!heard.has(a)) heard.set(a, []); heard.get(a)!.push(e.timeMs / 1000); }
            k++;
            if (k > nWords(cur.s, a)) { a++; k = 1; }
          }
        }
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
  const gop = (c: Cap | null, h: Map<number, number[]>, at: { s: number; from: number }) => {
    if (!c || !c.ok || !c.n) return;
    const lp = new Float32Array(c.n);
    let o = 0;
    for (const x of c.lp) { lp.set(x, o); o += x.length; }
    const ayahOf = (a: number) => ayahRef.get(`${at.s}:${a}`);
    for (const f of gopFlags(lp, V, h, ayahOf, at.from)) flag(at.s, f.ayah, f.word0, "possible_substitution");
    for (const f of wordHeadFlags(lp, V, h, ayahOf, at.from, WORD_HEAD)) flag(at.s, f.ayah, f.word0, "possible_substitution");
  };
  const close = async () => {
    const s = sess;
    sess = null;
    if (!s) return;
    const c = cap, h = mainHeard.size ? mainHeard : heard, at = { s: cur.s, from: cur.from };
    cap = null; closingCap = c; closing++;
    try { take(await s.end()); } catch { /* ended */ }
    try { s.dispose(); } catch { /* disposed */ }
    closing--;
    if (closingCap === c) closingCap = null;
    try { gop(c, h, at); } catch { /* best effort */ }
  };
  return {
    follow(surah, ayah) {
      if (sess && surah === cur.s && ayah >= cur.last && ayah <= cur.last + 2) { cur.last = ayah; return; }
      if (sess && surah === cur.s && ayah >= cur.from && ayah < cur.last) return; // a repeat: keep going
      void close();
      if (ended) { last.clear(); ended = false; }
      cur = { s: surah, from: ayah, last: ayah };
      pos = null;
      heard = new Map(); heardKey.clear();
      mainHeard = new Map(); mainHeardKey.clear();
      pushed = 0;
      cap = { lp: [], n: 0, ok: closing === 0 };
      sess = engine.startMemorization({ surah, fromAyah: ayah, toAyah: nAyah.get(surah) ?? ayah });
    },
    markWord(ayah, word0) {
      if (!sess || ayah < cur.from) return;
      const key = `${ayah}:${word0}`;
      if (mainHeardKey.has(key)) return;
      mainHeardKey.add(key);
      if (!mainHeard.has(ayah)) mainHeard.set(ayah, []);
      mainHeard.get(ayah)!.push(pushed);
    },
    push(pcm) {
      const s = sess;
      if (!s) return;
      pushed += pcm.length / 16000;
      s.pushAudio(pcm, 16000).then(take, () => { if (sess === s) sess = null; });
    },
    end: async () => { await close(); ended = true; },
    unsure: () => [...last.values()].filter((x) => x.wrong && x.state === "uncertain").map(({ surah, ayah, word0 }) => ({ surah, ayah, word0 })),
  };
}
