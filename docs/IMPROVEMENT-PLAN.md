# Improvement plan (Grok Bot review, 30 Nov 2026)

Ranked by impact ÷ effort. Licences checked on 30 Nov 2026.

## Done on branch `grokbot/improvements`

1. **Band-limited mic resampling** (`src/resample.js`, `public/mic-worklet.js`, ScriptProcessor fallback in `src/main.ts`).
   The model, the recitation bench and all tajwid/letter tuning use ffmpeg-made 16 kHz audio, but live audio went
   44.1/48 kHz → 16 kHz through a one-pole 7.4 kHz low-pass, so 9–20 kHz passed at only −3.5…−6.7 dB and folded into
   0–8 kHz (sibilants س ص ش ز ث, fan hiss). Now a 190–208-tap Blackman windowed-sinc (≥ 87 dB stop-band from 9 kHz).
   `node tools/resample-bench.mjs tones` / `asr DIR`: SNR against ffmpeg 12.7 → 20.4 dB (15 surah takes, 3 qaris,
   also with hiss 20 dB under the voice); word tracking was already perfect on these clean takes (303/303 words,
   0 false flags, before and after), so the gain is expected in the letter/tajwid checks and noisy rooms — confirm on
   real phones. The fallback path is now stateful (the old one dropped a fraction of a sample per 4096 chunk).
   CPU ≈ 7–8 ms per second of audio on a desktop core. SW shell bumped to v35.
2. `npm test` script; README rewritten (it still described the old Tartil page).

## Next (not done)

| # | Item | Impact | Effort |
|---|------|--------|--------|
| 1 | Real-device A/B of the new resampler on the letter-GOP and tajwid "Çətin" rules (phone + noisy room) | high | low |
| 2 | Silence/VAD gate ([Silero VAD](https://github.com/snakers4/silero-vad), MIT, ~2 MB ONNX) so breaths/noise between ayahs never reach the CTC decoder (fewer spurious "skipped"/"wrong") | med-high | med |
| 3 | Optional noise suppression before the model ([RNNoise](https://github.com/xiph/rnnoise), BSD-3; [DeepFilterNet](https://github.com/Rikorose/DeepFilterNet), MIT/Apache-2.0) — only if the bench shows no tajwid timing damage | med | med |
| 4 | Phoneme + sifat model for letter/tajwid errors: [obadx/muaalem-model-v3_2](https://huggingface.co/obadx/muaalem-model-v3_2) (model card: MIT; code [obadx/quran-muaalem](https://github.com/obadx/quran-muaalem) is "QML" = Apache-2.0 + extra conditions: AI-advisory notice, no ads, free path) trained on [obadx/muaalem-annotated-v3](https://huggingface.co/datasets/obadx/muaalem-annotated-v3) (MIT). Could fix the weak ikhfa / qalqala-sughra / idgham rules; needs size/latency test (wav2vec2-BERT is large; server or desktop-only option) | high | high |
| 5 | Phonetic script generator [obadx/quran-transcript](https://github.com/obadx/quran-transcript) (MIT code; bundled Tanzil text under Tanzil terms) to derive idgham/izhar/iqlab sites instead of hand rules | med | med |
| 6 | More eval data: [IqraEval/Iqra_train](https://huggingface.co/datasets/IqraEval/Iqra_train) (CC BY-NC 4.0, fits NPL non-commercial), [tarteel-ai/everyayah](https://huggingface.co/datasets/tarteel-ai/everyayah), [obadx/qdat_bench](https://huggingface.co/datasets/obadx/qdat_bench) (Apache-2.0, already used) | med | low-med |
| 7 | Native Android path via [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) (Apache-2.0, runs Zipformer natively, multi-thread) for speed/battery in the Capacitor app | med | high |
| 8 | Lazy-load the tajwid/letter modules: `letter-gop.js` statically imports `@tilawa/core`, so Vite warns `INEFFECTIVE_DYNAMIC_IMPORT` and the engine lands in the 486 kB first-load chunk | low-med | low |
| 9 | Tajweed rule annotations [cpfair/quran-tajweed](https://github.com/cpfair/quran-tajweed) (CC BY 4.0 data on Tanzil text) and [TarteelAI/quranic-universal-library](https://github.com/TarteelAI/quranic-universal-library) (MIT code; per-dataset terms) for cross-checking rule sites | low-med | low |
| 10 | Unit tests for `recite-gate.ts` and `tajwid-core.js` `judge()` on frozen fixtures, run in CI | med | low |

Whisper-style models ([tarteel-ai/whisper-base-ar-quran](https://huggingface.co/tarteel-ai/whisper-base-ar-quran), Apache-2.0)
are not recommended as the main engine: non-streaming, they normalise toward the correct text and hide mistakes.

## Phase 2 results (real audio, 30 Nov – 1 Dec 2026)

Benches (all scripts in `tools/bench`, `tools/recitation-bench`, `tools/bench/py`; data under `/workspace/bench-data`,
not in the repo): recitation mini set = 252 EveryAyah/quran.com clips (177 min, 4 qaris, synthetic omit/sub/rep/trunc/
skip/order mistakes); tajwid clean = 451 pro ayahs (106 min); qdat_bench = 159 real learners on 5:109 with human labels
(dev = id < 8…, test = rest); IqraEval Iqra_train dev = 667 whole-ayah non-pro clips (no labels); noise = DEMAND PCAFETER
at 10 dB / STRAFFIC at 5 dB, played through the real 48 kHz worklet path.

| Change | Result | Kept? |
|---|---|---|
| Windowed-sinc mic resampler | word bench and tajwid within ±1–2 cases of the old worklet, clean and in noise (no regression, no measurable gain) | kept (removes aliasing; tested) |
| refFallback "med" (multi-qari band where Husary has no ref) | qdat munfasil 0% → 83% dev / 66% test; clean FA unchanged | kept, on |
| Silero VAD gate | cafe 10 dB: +1 clean false flag, rep 17→9%, sub 66→60% | dropped |
| RNNoise | 356 ms CPU per s of 48 kHz audio; not finished on tajwid timing | not shipped |
| muaalem-v3_2 int8 "deep check" | see below: ≈ app on ghunna/ikhfa/munfasil, better qalqala recall but +7/57 false flags | optional, not shipped |
| Encoder heads (qprobe format, 11 kB each) | big recall gains on qdat test but more learner false flags; trained on one ayah | candidates in /workspace/models/heads, not shipped |

The Tilawa model's PyTorch checkpoint (`Quran-Lab/zipformer_p-arabic-v3`, `.pt` 263 MB) exists but is a gated HF repo
(needs a logged-in account that accepts the terms). NPL-1.2 allows non-commercial derivatives including fine-tunes
(share-alike, no charge). @tilawa/core 2.0 (GitHub, not on npm) ships new CC BY 4.0 int8 listeners (lite 24.7 MB) with a
38-symbol vocab — incompatible with this app's 251-token tajwid pipeline without a port.

## Phase 3 (Dec 2026): licence-clean models, Tilawa v2 second opinion (branch `grokbot/tilawa-v2`)

`Quran-Lab/zipformer_p-arabic-v3` is now NPL-1.3 and gated, and it may not be used for training. Its replacement,
TajweedFormer V4, is also NPL-1.3. The licence rules it out for this app:

- §14: no training on the Work or its outputs (logits and embeddings included).
- §15: a model "evaluated, benchmarked, ranked, or compared" with it becomes a Derivative that must be released free
  under NPL-1.3 within 30 days.
- §16–17: outputs are only for the feature itself, with no bulk or batch use.
- §18: protected models run only through the official SDK with a `qlk_v1_` key from sdk.quranlab.ai, and may not be
  extracted, converted or bundled.
- The licence can be revoked or changed at any time.

No account was created and no terms were accepted.

Candidates checked:

| Model | Licence | Size | Fit |
|---|---|---|---|
| @tilawa/core 2.0 v2 lite/full (yazinsai/tilawa 01fb9ec) | code MIT, weights CC BY 4.0, clean-room (no Quran-Lab/NPL data) | 24.7 / 67.8 MB int8 | streaming, browser, memorization only |
| Hisnlabs/tajweed-v2 | Apache-2.0 | 23 MB int8 | per-ayah phonemes + tajweed rule engine |
| Muno459/fastconformer-quran | NPL-1.1 | 437 MB | licence and size: no |
| uabbas79/quran-phoneme-w2v-bert | MIT | 2.4 GB | size: no |
| quranic-orgz/* | CC BY-NC | – | NC share terms, no |

The A/B ran on the same harness: `tools/recitation-bench` mini set (252 clips), the phone path (48 kHz worklet plus
noise), and detection %.

| | app | v2 lite alone | app + v2 lite omissions (shipped, opt-in) |
|---|---|---|---|
| false flags clean / restart | 0 / 2 of 17 | 0 / 0 | 0 / 2 (unchanged) |
| omit | 51.4 | 88.6 | **91.4** |
| sub | 65.7 | 62.9 | 65.7 |
| rep / trunc | 17.1 / 71.4 | 2.9 / 85.7 | 17.1 / **85.7** |
| skip / order | 96 / 95.8 | 92 / 20.8 | 96 / 95.8 |
| café 10 dB omit / trunc / sub | 51.4 / 68.6 / 65.7 | 88.6 / 82.9 / 31.4 | **91.4 / 80.0** / 65.7 |
| street 5 dB omit / trunc / sub | 57.1 / 68.6 / 60.0 | 88.6 / 82.9 / 28.6 | **91.4 / 80.0** / 60.0, false flags unchanged |

v2 alone is worse on substitutions in noise, on repetitions, and on order. So it does not replace the app engine; it
only adds confirmed `omitted_word` events. On WASM with one thread on a desktop core, the app runs at 120.7 ms per
second of audio and v2 lite at 78 ms, about 199 ms together. Peak RAM is 0.75 GB for the app and 0.93 GB for v2 lite
(measured separately). v2 lite adds a 24.7 MB model and an 8.5 MB reference download, fetched only with `?v2=1`. On the
unlabelled IqraEval learner clips, 21 of 667 have a flag, against 18 of 667 for the app alone.

Tajweed, on the qdat test set (recall, with the app in brackets): Hisn finds ghunna 8/21 (14), ikhfa 6/54 (28), munfasil
23/32 (21) with 5/56 false flags (1), and qalqala 27/31 (22). Hisn's imam.py finds ghunna 15/21 with 2/203 false alarms
on pro clips, rising to 13/203 in café noise. That is not better overall, so the app's tajweed stays. Hisn's qalqala is
a possible add-on later.

Leakage: v2 was trained on qdat and EveryAyah, and Hisn chose checkpoints on qdat, so their numbers are optimistic.

Not done: porting the 251-token tajweed pipeline onto the v2 38-token vocabulary. It needs new Husary/band references
and features, so it is a separate project. v2 also stays off by default until it is tested on a real phone.
`NOTICE.md` carries the CC BY credit "Tilawa (tilawa.dev)".

## Phase 4 (Dec 2026): more from the v2 listener; other open models (branch `grokbot/phase4`)

The same 252-clip mini set was used, plus a **new held-out set of 262 clips** (`run.mjs … heldmini`, never used for
tuning). Both go through the phone path. Numbers are detection %; false flags are hard flags on clean or restarted takes.

**Kept, opt-in with `?v2=1`.** v2 now also reports:

- confirmed `wrong_word` as `possible_substitution`;
- a *repeat* note (`possible_repetition`) when its locked position steps back exactly one word inside an ayah, at least
  0.2 s after the last position and not straight after another backward step. A chain of backward steps is a relock,
  not a repeat. The rule was tuned on the mini set and checked on the held-out set.

| set | metric | app | + v2 omissions (phase 3) | + wrong words + repeats (phase 4) |
|---|---|---|---|---|
| mini | false flags clean / restart | 0 / 2 | 0 / 2 | **0 / 2**, 0 repeat notes on clean takes |
| mini | omit / sub / rep / trunc | 51.4 / 65.7 / 17.1 / 71.4 | 91.4 / 65.7 / 17.1 / 82.9 | **91.4 / 82.9 / 62.9 / 82.9** |
| mini, café 10 dB | omit / sub / rep / trunc | 51.4 / 65.7 / 17.1 / 68.6 | 91.4 / 65.7 / 17.1 / 80.0 | **91.4 / 68.6 / 60.0 / 80.0**, false flags 0 / 0 |
| mini, street 5 dB | omit / sub / rep / trunc | 57.1 / 60.0 / 20.0 / 68.6 | 91.4 / 60.0 / 20.0 / 80.0 | **91.4 / 62.9 / 60.0 / 80.0**, false flags unchanged (0 / 3) |
| held-out | false flags clean / restart | 0 / 1 | 0 / 1 | **0 / 1** (repeat notes: 0 on clean takes, 3 → 4 on restarts) |
| held-out | omit / sub / rep / trunc | 68.6 / 45.7 / 8.6 / 65.7 | 88.6 / 48.6 / 8.6 / 74.3 | **88.6 / 77.1 / 57.1 / 74.3** |
| held-out, café 10 dB | omit / sub / rep / trunc | 65.7 / 51.4 / 11.4 / 65.7 | – | **85.7 / 65.7 / 54.3 / 74.3**, false flags 0 / 2 (unchanged) |

Skip (96%) and order (92–96%) are unchanged everywhere. The cost is the phase-3 v2 lite cost; nothing new runs.

**Caveat on learners.** On the IqraEval learner clips, which are single ayahs with no word labels, v2 `wrong_word`
fires on 9 words in 7 clips the app does not flag. The independent letters-only ASR below hears the expected letters in
10 of the 12 v2 flags. These are vowel-level mispronunciations (IqraEval is built around them) or false flags. In the
app the first ayah of a take is never judged, so single-ayah use does not show them. A labelled learner set is needed
before turning v2 on by default.

**Tried and dropped:**

- **Abdou/quran-asr-small** (MIT; 33M params, 36 MB int8 offline CTC through sherpa-onnx, letters only, very fast at
  about 190× realtime per core natively). Used as an independent word checker: transcribe the take split at pauses,
  then align it to the passage (`tools/bench/abdou`). On clean audio it reaches omit 80%, sub 83% and rep notes 51%,
  but raises false flags on 13% of clean takes. In noise this rises to 59% (café) and 63% (street) of clean takes.
  Its repeat notes added to the kept stack give rep 46% with 1 note on a clean take, worse than v2's trace. Its
  training data also includes 21 h of IqraEval (CC BY-NC), so it is excluded under the no-non-commercial rule. It is
  kept as an evaluation-only arbiter.
- **Hisn qalqala add-on** (Apache-2.0). Recall on qdat is 27/31 against the app's 22/31, but it adds false alarms on
  pro reciters: 3/91 qalqala sites on clean audio and 8/91 in café noise, against the app's 0 and 1.
- v2 `skipped` events (no gain over the app's 96%) and a two-word back-step for repeats (5 notes on clean takes).

**Licences reviewed (new candidates):**

- **Usable:**
  - mrmuminov/quran-fastconformer-ctc-ar (CC BY 4.0; 174 MB int8; pro reciters only).
  - mostafanewir70/quran-recitation-ctc-onnx (Apache-2.0; wav2vec2-large q4, 241 MB).
  - jodijhouranda/ayata-quran-ctc-v3 (Apache-2.0; 122 MB; no data card).
  - obadx/recitation-segmenter-v2 (MIT; pause and waqf segmenter).
  - Hisnlabs/tajweed-v2 and its ggml/ONNX mirrors (Apache-2.0).
- **Rejected:**
  - yousifgamalo/quran-asr-onnx and quranic-orgz (CC BY-NC).
  - Muno459/* (NPL-1.1) and Quran-Lab/* (NPL-1.3).
  - Repos with no stated licence (ayata-tajweed-multilevel, tilawi-quran-asr-onnx, …).
  - Abdou/quran-asr-small: MIT, but trained partly on CC BY-NC data.

Mirrors such as michkat-tilawa-v1 and zikrhub-recitation-tilawa are copies of Tilawa v1 assets.

## Phase 5 (Dec 2026): ensembling the two engines (branch `grokbot/phase5`)

`worker-v2.mjs` now also saves v2 checker events that did not end up `confirmed` (`cands`, with state and confidence).
`tools/recitation-bench/ensu.cjs` replays rules over them against the app's last word verdicts. These verdicts are the
same `zipformer.verdicts()` that `main.ts` reads.

**Kept: two-engine agreement on wrong words.** At the end of a take, flag a v2 `wrong_word` that stayed `uncertain`
when the app's own final verdict for that word is `wrong` too. Neither engine was sure alone; together they agree. The
v2 list comes from `omitV2.unsure()` and the check runs in `stopMic`. SW is now v38.

Wrong-word detection %. False flags on clean and restarted takes, and extra flags in error clips, are unchanged on
every set:

| set | phase 4 | + agreement rule |
|---|---|---|
| mini | 82.9 | **85.7** |
| mini café 10 dB | 68.6 | **71.4** |
| mini street 5 dB | 62.9 | **80.0** |
| held-out | 77.1 | 77.1 |
| held-out café | 65.7 | **80.0** |

Omissions, repeats, cut-off ayahs, skips and order are unchanged.

A looser variant also accepted an app verdict of `unsure`. It caught more (street 85.7%), but it put 2 false flags on
clean held-out café takes and 1 extra flag elsewhere, so it was dropped. Note that this choice was made after seeing
held-out café, so that set is no longer fully untouched for this rule.

**Tried and dropped:**

- **Uncertain v2 omissions, same agreement rule.** They put an omission into the next ayah on café takes (1 mini,
  1 held-out), a new false flag. Uncertain v2 omissions also occur on clean takes (3 on mini) where the app says `ok`.
- **Restart veto.** Drop an app flag inside a restart seen in the v2 trace (a jump back by ≥2 words, within 4 s). It
  removed 1–2 restart false flags (street 3 → 2, held-out café 2 → 1), but it also removed a true wrong-word hit on mini
  clean and mini street. That is a trade, not a gain.
- **obadx/recitation-segmenter-v2** (MIT): a 2.3 GB wav2vec2 checkpoint, too big for a phone. Not run.
- **mrmuminov/quran-fastconformer-ctc-ar** (CC BY 4.0, 174 MB int8, fully diacritized output; numpy NeMo-style mel in
  `tools/bench/fastconformer/fc.py`). Too big to ship, and its card says not to use it to judge students. It was used
  offline to re-read the 12 IqraEval learner clips where v2 adds a flag. About 6 of the 12 v2 flags look like real
  learner errors:
  - a dropped فَإِذَا;
  - a dropped مِّن;
  - بِزِينَةِ read for بِزِينَةٍ;
  - no idgham in مَّعَهُمْ;
  - a garbled عنه;
  - سَأَلَهَ read for سَأَلَهَا.

  Two more are stutters on the first word, and about 4 look false (ءَأَنتُمْ, شَىْءٍ, وَلِتَصْغَىٰٓ, إِن). So the
  IqraEval risk noted in phase 4 is roughly half real errors.
- Not tried:
  - Text-constrained beam search and forced alignment: both engines already align against the known ayah.
  - Per-ayah thresholds: no per-ayah labelled data.
  - mostafanewir70 (241 MB) and ayata (122 MB) as cross-checks: too big to ship, and fastconformer already covers the
    offline arbiter role.

## Phase 6 (Dec 2026): GOP scoring and multi-threaded WASM (branch `grokbot/phase6`)

**Kept: CTC GOP on the v2 listener's own posteriors** (`src/gop.ts`, used by `src/omit-v2.ts`, so only with `?v2=1`).
`omit-v2` keeps the Tilawa v2 lite `log_probs` (40 ms frames, 38 symbols) for each session, and the time it first
placed each word. When the session ends, each ayah after the start ayah is force-aligned to its phonemes over a window
from 2.5 s before its first placed word to 1 s after its last. The Viterbi has garbage states at both ends, so other
speech in the window does not distort it. A word's GOP is the mean over its phonemes of log P(expected) − max log P(any
other phoneme) on its aligned frames. A word with GOP < −1, between two neighbours with GOP > 1, becomes a
`possible_substitution`. There is no new model and no extra download. The cost is one Viterbi per ayah at the end of a
take: a few ms.

Why the neighbour condition: on clean takes the low-GOP words come in whole bad ayahs (a window that misses the audio,
or an ayah only partly read), never as one bad word between good ones. On mini, the lowest such clean or non-target
word scores 1.36. On held-out, a clean word scores 0.66 and a word in a skip take scores −0.32. A threshold of 0 put that
last word on the list as one new flag in a held-out skip take, so the threshold is −1. That choice was made after seeing
held-out, so held-out is not fully untouched for it.

Wrong-word detection % on top of phase 5. False flags on clean and restarted takes are unchanged everywhere, as are
extra flags in error takes:

| set | phase 5 | + GOP |
|---|---|---|
| mini | 85.7 | **88.6** |
| mini café 10 dB | 71.4 | **82.9** |
| mini street 5 dB | 80.0 | **82.9** |
| held-out | 77.1 | 77.1 |
| held-out café | 80.0 | **82.9** |

Omissions on held-out café rose from 85.7 to 88.6 (a dropped word also scores low). Repeats, cut-off ayahs, skips and
order are unchanged.

Checks:
- `tools/gop-test.mjs` checks `src/gop.ts` against the numpy reference scorer (`tools/bench/gop/gop.py`) on 5,007 words
  of real posteriors: max difference 0.0005, and 8 words differ by a float tie at a word edge.
- `tools/bench/gop/addgop-js.mjs` gives the same table with the app's own code.
- `tools/omit-v2-test.mjs` runs onnxruntime-web end to end: wrong words caught 2/6 → 3/6, still 0 flags on 8
  clean/restarted takes.

**Kept (opt-in): multi-threaded WASM, `?mt=1`** (sticky; `?mt=0` turns it off). This is `src/threads.ts`.
- GitHub Pages cannot send COOP/COEP, so `public/sw.js` (v39) adds them to same-origin responses once the page asks.
  This is the coi-serviceworker approach (MIT). It uses COEP `credentialless`, so the CORS fonts from mushafuk.online
  still load. The page reloads once to become isolated.
- onnxruntime-web then gets min(4, cores − 1) threads. Browsers that cannot isolate (Safari has no credentialless)
  stay at 1 thread. The guard is one reload per tab.
- Headless Chrome, 8-core box, ms per streaming chunk:

  | model | 1 thread | 2 threads | 4 threads |
  |---|---|---|---|
  | app | 57.7 | 37.8 | 31.8 (1.8× faster) |
  | v2 lite | 23.4 | 17.8 | 14.9 (1.6× faster) |

- It is the same model with the same outputs, so detection is unchanged.
- `tools/bench/browser/coi-test.mjs` checked it on the built app, served without the headers:
  - after one reload the page is `crossOriginIsolated`;
  - it renders and the fonts load;
  - the mic starts with a fake device;
  - the app model and v2 load, with 3 pthread workers beside the proxy worker.
- It stays opt-in because it is untested on real phones (memory, battery, and iOS behaviour).

**Tried and dropped:**
- WebGPU (onnxruntime-web 1.31.1, headless Chrome on SwiftShader): both models fail at an `Expand` node ("shape to be
  broadcastable") in the WebGPU EP. Not usable without re-exporting the graphs.
- GOP threshold 0 (or −0.5): one or two more wrong words on held-out and street, but the margin to clean held-out words
  is 0.2–0.7, and threshold 0 added a flag in a held-out skip take.
- Raw GOP with no neighbour condition: clean and wrong words overlap completely, because of whole-ayah failures.

**Searched, not adopted (licences checked):**
- HisnLabs/tajweed-v2: Apache-2.0 card, 20.6M params, 23 MB int8 ONNX, Whisper-base encoder with phoneme and sifat CTC
  heads. The best phone-sized candidate. It is distilled from obadx/muaalem-model-v3_2, which is now under the Quran
  Muaalem License (QML: Apache-2.0 plus an AI notice, a ban on ads, and a free-access path). It is not streaming (Whisper
  windows) and needs its own phoneme set and aligner. Next candidate to bench as an offline arbiter.
- ArabicNLP 2026, "Real-Time Quranic Recitation Assessment on Mobile Devices": w2v-BERT pruned to 24.5M params, 36 MB
  int8, RTF 0.225 on Android. The weights are not released.
- Iqra'Eval.2 (Interspeech 2026, QuranMB.v2): best F1 0.72 (two-stage plus ensemble). Its data is CC BY-NC, so it can
  only be used for evaluation.
- Muno459 GOP consensus (NPL) and Quran-Lab TajweedFormer V4 (Quran-Lab SDK terms): ideas only, not used.

## Phase 7 (2 Dec 2026): research pass and settings for the phase 5–6 flags (branch `grokbot/phase7`)

PRs #1–#5 were still open and unmerged. This pass looked for new open models and datasets (no NC or NPL), gaps in the
current code, and what competing Play Store apps offer. Nothing new was adopted into the recogniser: the measured
gains from phases 5 and 6 are still behind `?v2=1` and `?mt=1`, which almost no user will type.

**Kept: settings toggles for the second opinion and for faster recognition.** Both already persisted in localStorage;
they now have a switch in the Recognition sheet, in all 13 UI languages. `?v2=` and `?mt=` still override on load.
Turning the second opinion on starts Tilawa v2 (about 33 MB, fetched once). Turning faster recognition on or off
reloads once so the service worker can isolate (or stop isolating) the page. Detection numbers are unchanged: they are
the phase 6 numbers, now reachable without a hidden URL.

A home-screen shortcut ("Oxumağa başla") was added to the web-app manifest.

**Tried earlier, not repeated:** a VAD gate on café-noise takes (`res/curcafe10vad`) cut omission detection from 91.4%
to 48.6% and added a false flag. RNNoise was only smoked on 5 clips.

**Looked at, not adopted:**
- HisnLabs/tajweed-v2 as a live tajweed engine: already weaker overall than the app on qdat (phase 3), and distilled
  from muaalem, now under QML.
- New verse/word audio sets (zaibihassan/Quranic-Recitation-Data, Apache-2.0 card; dev-ahmedhany/quran-wbw-audio, CC0):
  useful later for training a small model, not for a CPU-only change today.
- Quran-Lab MFA Hafs (Apache-2.0): forced alignment only, not a live checker. Other Quran-Lab models stay NPL.
- Silero VAD, enabling v2 by default (an extra 33 MB download), WebGPU (still broken in ort-web 1.31.1).

## Phase 8 (2 Dec 2026): streaks, daily goal, heatmap, on-page tajwid captions (branch `grokbot/phase8`)

Stacked on phase 7. No new recognition model. Both features stay on the device.

**Kept: streak, daily goal and 17-week heatmap.** The app already counted today's and this week's ayahs in `tartil.week` / `tartil.day`, but it only kept 7 days and had no streak or goal. The week map now keeps 120 days. A streak is consecutive days with at least one recited ayah (if today is still empty, yesterday still counts). The daily goal is 3 / 5 / 10 / 20 ayahs (default 5). The home screen shows the streak, a goal bar and a Monday-first heatmap. Settings still show the today/week pills, plus the streak. `tools/progress-test.mjs` pins the date arithmetic.

Latin under-word letters were tried and then removed at the owner's request. Tanzil's `en.transliteration` file was never used (it is non-commercial only).

**Kept: plain-language tajwid captions on the mushaf.** The review card already had full sentences from the existing judge (`tj.madd`, `tj.ghunna`, …). Flagged words now also show the short label already in the UI language (`tj.label.*`) under the word, and the full sentence on the `title` tooltip. No QML or NPL model is involved.

**Play listing readiness (`online.mushafuk.quran`, closed test), read-only check:**
- Digital Asset Links are live at `https://quran.mushafuk.online/.well-known/assetlinks.json` (also in `public/.well-known/`). Package `online.mushafuk.quran`, two SHA-256 fingerprints. Google's DAL API returns both statements (checked 2 Dec 2026).
- The web manifest is a standalone PWA with 192 / 512 / maskable icons, `start_url` and `scope`. Phase 7 added a home-screen shortcut; this branch adds `related_applications` for the Play package and `prefer_related_applications: false`.
- Privacy policy already covers the Android / Play app (quran.mushafuk.online/privacy/), last updated 24 November 2026, contact nibrascode@gmail.com. No account, no analytics, audio stays on the device.
- This repo is not the Play package's Android project. `mushafuk-app` is a different app (`com.nibras.mushafuk`, Capacitor 7). The closed-test Tasheeh listing is a TWA/PWA wrapper of this site; its signing certs are the two fingerprints above, not the Mushafuk upload cert in that other repo.
- Still needed before a production listing (store-side, not this branch): Play screenshots and a short description, a completed content-rating questionnaire, a production track (the closed test can stay), and a check that the TWA declares `RECORD_AUDIO` and the same asset-link fingerprints as the store app-signing cert. The live manifest on GitHub Pages will only pick up the new shortcut and `related_applications` after a deploy of these branches.

## Phase 9 (2 Dec 2026): recitation accuracy, new sources, own scoring (branch `grokbot/phase9`)

Local branch from Latin-free phase 8. Not pushed. The brief was to look for new permissive-licence (no NC / NPL / QML) models, datasets, decoders and alignment tools, and where nothing suitable existed, to build our own scoring or decoding and measure it on the existing bench.

### Ranked findings (new or re-checked this pass)

1. **Own GOP windows + threshold (adopted).** No new model. Tilawa v2 lite posteriors (CC BY 4.0) already scored GOP, but the alignment window used v2's own word times. On held-out clean `alafasy-1-2`, v2 stamped all four words of ayah 2 at 12.8 s; the window was الرحمن الرحيم, not الحمد لله, and clean interior words scored as low as −3.6. That is why phase 6 had to keep the threshold at −1 and why held-out wrong-word detection stayed at 77.1%. The main engine's times for the same take are 7.2 / 8.16 / 9.12 / 9.6 s, and GOP then scores 4–6. With those windows, held-out clean interiors stay ≥ 0.66, so the threshold can be 0. The live app now calls `omitV2.markWord` when the main engine first places a word; GOP uses those times (audio seconds since `follow()`). If no marks were given, it still falls back to v2's locks.

2. **Abdou/quran-asr-small and tiny** (MIT weights, 19–36 MB int8, paper 2026). Still excluded: training includes about 21 h of IqraEval, which is CC BY-NC. Already measured earlier as an independent word checker: omit 80%, sub 83%, rep 51% on clean audio, but false flags on 13% of clean takes and 59–63% in café/street noise. Kept as an evaluation-only arbiter.

3. **Quran-Lab MFA Hafs** (Apache-2.0, Aug 2026). Phone-level forced aligner, 10–20 ms median boundary error, useful for offline tajweed duration work. Not a live checker; other Quran-Lab models stay NPL.

4. **CC BY / Apache CTC models, too large for the PWA, not adopted:** mrmuminov/quran-fastconformer-ctc-ar (CC BY 4.0, 174 MB, pro reciters only); muhdur/tilawi-fastconformer-quran (CC BY 4.0, 88 MB); mohammed/fastconformer-quran-ar (CC BY 4.0, 115M); mostafanewir70/quran-recitation-ctc-onnx (Apache-2.0, 241 MB); jodijhouranda/ayata-quran-ctc-v3 (Apache-2.0, 122 MB, no data card).

5. **obadx/recitation-segmenter-v2** (MIT). Pause and waqf segmenter, not a word checker.

6. **HisnLabs/tajweed-v2** (Apache-2.0 card). Already weaker overall than the app on qdat, and distilled from muaalem, now under QML. Still needs an owner decision; not adopted.

7. **Training sets for a later small head, not used this pass:** zaibihassan/Quranic-Recitation-Data (Apache-2.0) and dev-ahmedhany/quran-wbw-audio (CC0). A CPU fine-tune was not needed once the GOP window fix moved held-out.

**Still rejected:** yousifgamalo/* and quranic-orgz (CC BY-NC); Muno459/* (NPL-1.1); Quran-Lab Zipformer / TajweedFormer (NPL); unlicensed repos; Tanzil `en.transliteration` (NC, never used).

**Tried and dropped this pass:** GOP on first/last words of an ayah (new false flags on clean and restart takes); threshold 1 (one clean flag on held-out); threshold 0.5 (more held-out hits, but only a 0.16 margin to clean `husary-102-4`).

### Measured wrong-word detection (sub %)

Same harness as phases 5 and 6: mini (252 clips), café 10 dB, street 5 dB, held-out (262), held-out café. Phase 5 is agreement only (`G_*`); phase 6 is that plus GOP at −1 on v2 times (`J_*`); phase 9 is agreement plus GOP at 0 on main-engine times.

| set | main engine (pre-v2) | phase 5 | phase 6 | **phase 9** |
| --- | --- | --- | --- | --- |
| mini | 82.9 | 85.7 | 88.6 | **88.6** (unchanged) |
| mini, café 10 dB | 68.6 | 71.4 | 82.9 | **82.9** (unchanged) |
| mini, street 5 dB | 62.9 | 80.0 | 82.9 | **85.7** |
| held-out | 77.1 | 77.1 | 77.1 | **82.9** |
| held-out, café 10 dB | 65.7 | 80.0 | 82.9 | **85.7** |

No new false flags on clean or restarted takes (the existing restart counts are unchanged: mini 2, street 3, held-out 1, held-out café 2). No extra flags elsewhere in error takes. New wrong-word hits at threshold 0: `alafasy-2-40-sub` (street), `husary-93-4-sub` and `alafasy-1-2-sub` (held-out), `alafasy-2-29-sub` (held-out café). Skip detection rose from 96% to 100% on every set (the previously missed skip/order clips on 102:4 / 102:4 held-out). Omissions, repeats and cut-off ayahs are unchanged.

## Phase 10 (2 Dec 2026): train the weak spots (branch `grokbot/phase10`)

Local branch from phase 9. Not pushed. The brief was to train the weak areas ourselves — ikhfa, ghunna and qalqala heads, held-out wrong-word detection (82.9%), and noisy takes — with small on-device heads on CPU, only permissive data, many reciters and noise augmentation (avoid the earlier 1-ayah overfit), added size under 5 MB, and ship only if there are 0 new false flags versus phase 9.

### Data and licences

**Used to train the shipped weights:** [obadx/qdat_bench](https://huggingface.co/datasets/obadx/qdat_bench) (Apache-2.0), 159 learners reciting 5:109, official split (`original_id` 0–7… dev, 8–f… test), plus café 10 dB copies of those same clips for noise augmentation. Labels are the human length marks: `noon_moshaddadah_len==0` (ghunna error), `noon_mokhfah_len<2` (ikhfa error). Features are duration, per-frame loudness, and nasal/mid FFT band ratios on the wav itself. No token index and no Zipformer encoder embeddings, so the heads are not tied to this ayah and do not train on the NPL Quran-Lab model.

**Checked and not used to train:**

- tarteel-ai/tlog (CC BY 4.0) is gated on Hugging Face; no access.
- tarteel-ai/everyayah recordings are undocumented (“use at your own risk”).
- zaibihassan/Quranic-Recitation-Data has an Apache-2.0 card, but `DATA_LICENSE.md` says the audio comes from Qul/Tarteel, quranicaudio and quran.com and origins may be mixed or unknown.
- dev-ahmedhany/quran-wbw-audio is CC0, but it is only Sheikh Alafasy, who is also a recitation-bench speaker. Shards 7–9 (surahs 87–114) were downloaded for audit and left out of the shipped weights.
- IqraEval is CC BY-NC.
- EveryAyah professional reciters were held out for false-flag checks only, not used as training audio.
- Nothing NPL or QML.

A wrong-word adapter was not trained: the remaining permissive word-level audio is either gated (tlog), a bench speaker (wbw Alafasy), or undocumented. Recitation (wrong-word) scores stay at the phase 9 figures; that path is unchanged.

### What was trained and what was dropped

Two logistic heads, fit with scikit-learn (`C=0.2`) on the official dev half (clean + café). The decision threshold is the maximum score on clean dev-ok plus 1e-4, so `score > 0` is 0 false alarms on that set. Duration caps, chosen on dev only and then frozen: ghunna `rmax=1.55` (below the dev-ok minimum ratio of 1.62), ikhfa `rmax=1.30`. Wall time 0.96 s (fit 0.009 s ghunna, 0.004 s ikhfa) on CPU. Shipped file `src/tajwid-heads.json` is 1749 bytes.

The live app extracts the same features in JS (hanning `rfft` power, hop 640, 10-frame window from `al.start[i]`) from a PCM hop ring filled in lockstep with the recogniser, and ORs a head flag with the existing duration/LLR judge. No double flag.

**Tried and not shipped:**

- A qalqala-end burst / ZCR head: 0 recall on qdat errors, and one test false alarm at the default threshold.
- The same ghunna/ikhfa heads without a duration cap, or with a cap high enough to reach professional reciters: new clean false flags (including Sudais 93:11 and Husary 113:4 on ghunna, Alafasy 2:30 on ikhfa).
- A loudness-only retrain (no FFT bands), so the app would not need a signal window: still 1 clean professional false flag on each head. The FFT bands were kept.

### Measured versus phase 9

Official qdat harness (`res-cur` / `res-curcafe10`) OR the new head. “New FA” means a head flag on a site the phase 9 judge did not already flag.

| set | phase 9 (official) | **phase 10** | new false flags |
| --- | --- | --- | --- |
| ghunna test | 15/21, FA 2/67 | **17/21**, FA 2/67 | 0 |
| ghunna test, café 10 dB | 15/21, FA 2/67 | 15/21, FA 2/67 | 0 |
| ghunna dev | 15/20, FA 0/51 | **16/20**, FA 0/51 | 0 |
| ikhfa test | 29/54, FA 0/34 | **33/54**, FA 0/34 | 0 |
| ikhfa test, café 10 dB | 29/54, FA 0/34 | **32/54**, FA 0/34 | 0 |
| ikhfa dev | 21/41, FA 0/30 | **22/41**, FA 0/30 | 0 |
| clean professional sites | — | head FA **0/298** ghunna, **0/358** ikhfa | 0 |
| qalqala | unchanged (head not shipped) | unchanged | 0 |
| wrong-word (mini / café / street / held-out / held-out café) | 88.6 / 82.9 / 85.7 / 82.9 / 85.7 | unchanged (no adapter shipped) | 0 (path not modified) |

Existing ghunna test-ok flags (2/67 official) are unchanged. Café ghunna did not gain extra detections. Reproduce the fit with `tools/bench/py/train-phase10-heads.py` (writes a work-dir JSON; copy to `src/` only after the printed FA columns stay at 0 new flags).

## Phase 11 (2 Dec 2026): train more (branch `grokbot/phase11`)

Local branch from phase 10. Not pushed. The brief was to train more of the remaining weak spots — qalqala (retry), madd length, leftover ghunna/ikhfa misses, and wrong-word detection — with more permissive data and augmentation, and to ship only heads with 0 new false flags on clean professional reciters and on learner dev.

No new head met that bar with a gain over phase 10, so the live judge and `src/tajwid-heads.json` are unchanged. The measurements below are against the official phase-10 qdat figures.

### Data and licences

**Used in these experiments (not in any newly shipped weights):**

- [obadx/qdat_bench](https://huggingface.co/datasets/obadx/qdat_bench) (Apache-2.0), official dev/test split, plus the existing café 10 dB copies.
- New on-the-fly augmentation of the qdat *dev* clips only: street 5 dB, kitchen 10 dB and office 10 dB from [DEMAND](https://zenodo.org/records/1227121) (CC BY-SA 3.0; the noise tracks and mixed wavs are not shipped), plus synthetic reverb and librosa speed (0.92 / 1.08) and pitch (±2 semitones).
- [Setya54/Surah_Ikhlas-Labeled_Dataset](https://huggingface.co/datasets/Setya54/Surah_Ikhlas-Labeled_Dataset) (CC BY 4.0, not gated): 1,506 learner takes of 112:1–4, including many human qalqala-on-dal labels. Used only for a qalqala experiment. This is a different ayah from qdat 5:109, so it is not a 1-ayah overfit. The audio is not shipped.

**Checked and not used:**

- RetaSy/quranic_audio_dataset: licence unstated (HF discussions are still asking). Not used.
- AbrahimAli/everyayah-wav / dev-ahmedhany/everyayah-wav: card says CC0, but the audio is a re-encode of everyayah.com recordings, whose licence was already treated as undocumented. Not used for training.
- zaibihassan/*: Apache card, mixed/unknown recording origins (same as phase 10). Not used.
- tarteel-ai/tlog: CC BY 4.0, still gated.
- IqraEval: CC BY-NC.
- obadx/mualem-recitations-annotated is MIT on the card but is expert-reciter audio of unclear origin relative to QML / EveryAyah; not used.
- ashraf-ali/quran-data (CC0 card) mixes Tarteel.io user clips and “7 Imam” professional recitations. Not used.
- A CPU fine-tune of Tilawa v2 lite was considered and not started: there is still no permissive, non-bench, word-level error audio (tlog gated, wbw is Alafasy, RetaSy unstated), and an adapter would not stay tiny with a safe licence.

Professionals (EveryAyah in `rb/audio`) were used only as a false-flag check, never as training audio. Features stayed local (duration, loudness, FFT bands, or a 10 ms end-window for qalqala). No Zipformer embeddings, no token index, no NPL or QML.

### What was tried

1. **Ghunna / ikhfa retraining** with the new augs and two extra features (`high`, `loud_span`). Wall 35 s (most of that is pitch/speed). Fit time ~0.01–0.03 s.
   - Same duration caps as phase 10: 0 new FA, but official+head test scores did not improve (ghunna stayed 17/21; ikhfa dropped 33/54 → 32/54, so those weights were not kept).
   - Removing the duration cap, or raising it (ghunna 1.62, ikhfa 1.40), again hit professionals: Husary 113:4 and Sudais 93:11 on ghunna, Alafasy 2:30 on ikhfa. Not shipped. Most remaining misses already have a ratio at or above the cap (the hold sounds long enough), so a looser cap is the only way to reach them and it is not safe.

2. **Qalqala-end, retry.** Phase 10's last-8-frame burst head had 0 recall, likely because those frames are often silence after the ayah. A 10 ms hop around the last voiced frame (peak factor, high-band, ZCR, burst) was trained on qdat dev, on qdat+Ikhlas, and on Ikhlas alone. Wall 8 s; fit <0.01 s.
   - qdat-only: 0 new FA on learners and 0/57 on professional end-qalqala ayahs, but almost no extra recall (test official+head stays 22/31).
   - Adding Ikhlas (823 qalqala errors, 655 correct, many reciters) did not transfer to 5:109: test official+head still 22/31, and 2 new false flags on qdat test-ok. Not shipped.

3. **Madd length.** Natural-madd “too long” labels on 5:109 do not separate on the app's duration ratio (errors sit around r ≈ 1.4; dev-ok goes up to 3.75). A 0-FA threshold catches 0 errors. Short munfasil *is* separable on r, but every hit that stays below the professional minimum (Husary 67:7 is already r = 1.55) is already flagged by the live judge; a looser cap would false-flag professionals and would also fight the qasr (2-count) setting. No madd head shipped. Official `res-cur` still has no madd flags; `res-fbmed` / sites-app already cover the safe munfasil cases.

4. **Wrong-word adapter.** No new permissive word-level data. Scores stay at the phase 9/10 figures.

### Measured versus phase 10

| set | phase 10 | phase 11 (best *safe* candidate) | shipped? |
| --- | --- | --- | --- |
| ghunna test | **17/21**, FA 2/67 | 17/21, FA 2/67 | no (no gain) |
| ikhfa test | **33/54**, FA 0/34 | 32/54 with the retrained cap (worse) | no |
| qalqala test | **22/31**, FA 0/57 | 22/31, FA 0/57 (qdat-only retry) | no |
| qalqala test, café 10 dB | 16/31, FA 0/57 | 16/31, FA 0/57 | no |
| clean professional | 0 new FA on shipped p10 heads | uncapped / looser caps add FAs; safe retrains add 0 | no change |
| madd / munfasil | no new head | no safe gain | no |
| wrong-word (mini / café / street / held-out / held-out café) | 88.6 / 82.9 / 85.7 / 82.9 / 85.7 | unchanged | no |

Reproduce the experiments with `tools/bench/py/train-phase11-heads.py` and `tools/bench/py/train-phase11-qalqala.py` (they write work-dir JSON; they do not overwrite `src/tajwid-heads.json`).

## Phase 12 (2 Dec 2026): long training with synthesized word errors (branch `grokbot/phase12`)

Local branch from phase 11 (itself from phase 10). Not pushed. Permissive word-level learner-error audio still does not exist, so errors were synthesized from verified CC0/CC BY/Apache recitation audio: word substitutions (splices from a *different* word text), omissions, truncations, repetitions, plus light synthetic noise and reverb. A nasal band-stop (duration kept) was used only to try to retrain the ghunna/ikhfa heads. Shortened-madd time-stretch was implemented in the runner but not used in a shipped model.

A linear word head, thresholded to 0 false flags on real clean and restart interiors, had 0 synth recall and no live gain. A tiny ReLU–logistic MLP on the same five GOP features, selected only by synth recall at that same 0-FA threshold and then evaluated once on the real benches, did transfer. It is shipped as `src/word-head.json` (~1.8 KB). Phase-10 ghunna/ikhfa weights in `src/tajwid-heads.json` are unchanged.

### Data and licences

**Used for training (audio not shipped):**

- [obadx/qdat_bench](https://huggingface.co/datasets/obadx/qdat_bench) (Apache-2.0), official *dev* split only (71 aligned clips of 5:109). The official test split was held out.
- [Setya54/Surah_Ikhlas-Labeled_Dataset](https://huggingface.co/datasets/Setya54/Surah_Ikhlas-Labeled_Dataset) (CC BY 4.0, not gated): 1,495 aligned learner takes of 112:1–4 (1,500 wavs on disk; a few alignments were skipped). Learner 112 is training audio; professional 112 in the recitation bench was used only as a false-flag check.
- Tilawa v2 lite (CC BY 4.0) GOP / log-probs as features only. The 24.7 MB encoder was not fine-tuned, and Quran-Lab Zipformer embeddings were not used.

Alignments: 1,566 usable sources, 6,151 donor words. 45,000 scored synth clips (after a same-text-splice bug was fixed and those features discarded): substitutions required a different phoneme sequence, not merely a different `(s, a, w)` — Ikhlas reuses لم / الله across ayahs, and those splices would have been clean audio with a positive label.

**Checked and not used:**

- Common Voice Arabic (CC0) is no longer downloadable from Hugging Face as of October 2025 (moved to the Mozilla Data Collective; 17_0 / 11 / 16 / 22 were 401 or not found). Not used; the job was not blocked on it.
- google/fleurs `ar_eg` (CC-BY-4.0) was an optional non-Quranic donor and was not downloaded.
- AbrahimAli / dev-ahmedhany everyayah-wav, fawazahmed0/quran-audio (CC0 card, EveryAyah / qurancomplex origin): undocumented origins, not used.
- dev-ahmedhany/quran-wbw-audio (CC0 card, Alafasy / bench speaker): not used.
- tarteel-ai/tlog: CC BY 4.0, still gated.
- IqraEval: NC. RetaSy/quranic_audio_dataset: licence unstated. zaibihassan/* and ashraf-ali/quran-data: mixed/unknown origins. muaalem-recitations-annotated: MIT card, expert-reciter / unclear vs QML. None of these were used.
- DEMAND noise was not mixed into the shipped word head (synthetic pink-ish noise and a simple reverb were used instead).
- No NC, NPL, or QML data or models.

Professionals (EveryAyah in `rb/audio`, reciters alafasy, husary, minshawi, sudais) were never training audio. qdat *test* was never training audio.

### Training

CPU only (no CUDA). The checkpointed runner is `tools/bench/py/train-phase12-heads.py` (work dir `/workspace/phase12-data`). Wall time of the successful run was **6,287.5 s** (~1 h 45 min, 14:59:43–16:44:31 Asia/Riyadh / UTC+3) after a 3 minute source-alignment pass (14:54:15–14:57:17) whose cache was reused. An earlier same-text synth start was stopped and discarded. Source alignment: 1,577 listed, 1,566 usable. Synth scored 45,000 clips (~7.4 clips/s). Word-head training used 114,847 interior-word rows (29,876 positives) plus 4,948 real clean+restart interior words for the threshold. The extra MLP selection/eval after the main job took 63.9 s.

Threshold protocol (not tuned on held-out error labels): score > max(score on real clean+restart interior words) + 1e-4. That guarantees 0 head flags on those words. Logistic regression at that bar had 0 synth recall (the linear score on real clean interiors sat above almost every synth positive). The 8-unit MLP reached 20.2% synth recall (sub 19.0%, omit 54.9%, trunc 9.8%, rep ~0.3%) and was evaluated once on the real benches.

### Measured versus phase 10

Wrong-word detection is official `score.mjs` protocol as reproduced by `tools/bench/py/eval-wrong-phase12.py`: agreement (`G_*`) OR GOP with TH=0 on main-engine times, OR the new head. Phase 10 is the no-head baseline (identical to phase 9). Restart clip counts are compared to that same baseline (they already include pre-existing agreement flags; they are higher than the brief “existing restart counts” in the phase-9 write-up).

| set | phase 10 (sub) | phase 12 MLP (sub) | clean clips | restart clips (p10 → p12) | shipped? |
| --- | --- | --- | --- | --- | --- |
| mini | 31/35 (**88.6%**) | **32/35 (91.4%)** | 0 → 0 | 5 → 5 | yes |
| café | 29/35 (**82.9%**) | 29/35 (82.9%); trunc 28/35 → **29/35** (80.0% → 82.9%) | 0 → 0 | 2 → 2 | yes |
| street | 30/35 (**85.7%**) | 30/35 (85.7%) | 0 → 0 | 6 → 6 | yes |
| held-out | 29/35 (**82.9%**) | **30/35 (85.7%)** | 0 → 0 | 5 → 5 | yes |
| held-out café | 30/35 (**85.7%**) | **31/35 (88.6%)** | 0 → 0 | 6 → 6 | yes |

omit / rep / skip / order were otherwise unchanged versus the phase-10 baseline on these sets.

| tajwid | phase 10 | phase 12 (best *safe* candidate) | shipped? |
| --- | --- | --- | --- |
| ghunna test | **17/21**, FA 2/67 | uncapped: 17/21 but 9/298 clean professional FAs and +1 new test-ok FA; capped: 15/21 (worse) and still 2 professional FAs | no |
| ikhfa test | **33/54**, FA 0/34 | 30/54, FA 0/34, 0 new dev FA, 0/358 clean FA (safe but a regression) | no |
| clean professional (shipped p10 heads) | 0 new FA | no new tajwid head | no change |

Nasal-removed copies of ok dev sites (duration kept) were not enough to beat phase 10 at 0 clean FA. Most remaining misses still sit at or above the duration cap, as in phase 11.

### Size and wiring

`src/word-head.json` is 1,801 bytes (8×5 ReLU hidden, logistic output). Total added size is well under 5 MB. The live hook is in `src/omit-v2.ts`: after the existing GOP rule, `wordHeadFlags` may add a `possible_substitution` (deduped by word). Features are the same GOP values the app already computes; no extra PCM ring. `src/tajwid-heads.json` was not overwritten.

Reproduce with `tools/bench/py/train-phase12-heads.py` and `tools/bench/py/train-phase12-word-mlp.py` (they write work-dir JSON under `/workspace/phase12-data`; they do not overwrite shipped weights by themselves). `tools/bench/py/eval-wrong-phase12.py` scores the real benches, optionally with a head.

## Phase 13 (2 Dec 2026): 95% wrong-word target (branch `grokbot/phase13`)

Local branch from phase 12. Not pushed. The goal is ≥95% substitution detection on the official held-out set (ideally held-out café too) with 0 new false flags on clean takes. Thresholds and model selection were not tuned on held-out error labels.

### Bench bug: Sudais substitutions were no-ops

`tools/recitation-bench/cases.mjs` `seg()` kept EveryAyah segment `st`/`en` as strings on the Sudais files (`['0','1','200','1330']`; other reciters are numbers). Midpoint arithmetic in `clip.mjs` then *concatenated* those strings (`"1330"+"620"`), so every Sudais word slice was clamped to the same near-empty or near-full region. All 31 Sudais “sub” clips were almost identical to the matching clean take (same length, max |PCM| ≈ 0.03–0.08). The official Tilawa v2 log-probs for those clips were therefore almost clean, both engines scored them as OK, and they were uncatchable without false flags.

`seg()` now coerces `pos`/`st`/`en` with `Number(...)`. The affected Sudais omit/sub/rep/trunc/restart log-probs in the local bench (`p6cur`, `p6cur_h`, `p6cafe`, `p6street`, `p6cafe_h`) were rescored from the repaired assemblies (café = DEMAND PCAFETER 10 dB, street = STRAFFIC 5 dB, same `front.mjs` mix). Clean professional audio was not changed. The phase-12 word head and tajwid heads were not retrained and were not tuned on held-out errors.

### Versus the 95% target (phase-12 head, official protocol)

| set | phase 12 | **phase 13 (Sudais splice fix + rescore)** | 95% line (34/35) | new false flags |
| --- | --- | --- | --- | --- |
| mini | 32/35 (91.4%) | **35/35 (100%)** | met | 0 |
| café | 29/35 (82.9%) | **32/35 (91.4%)** | not yet (need 34) | 0 |
| street | 30/35 (85.7%) | **33/35 (94.3%)** | 1 shy | 0 |
| held-out | 30/35 (85.7%) | **33/35 (94.3%)** | 1 shy | 0 |
| held-out café | 31/35 (88.6%) | **34/35 (97.1%)** | **met** | 0 |
| clean clips | 0 | 0 | — | 0 |
| restart clips | 5 / 2 / 6 / 5 / 6 | 5 / 2 / 6 / 5 / 6 (no increase) | — | 0 |

omit also rose (e.g. mini/held 88.6–91.4% → 94.3%) because Sudais omissions used the same broken slices.

Held-out café meets the 95% target. Held-out quiet is 33/35 = 94.3%, one clip short of 34/35. Remaining noisy misses on the mini/café/street side (not used to retune the head) are real, already-different splices: `alafasy-1-1-sub` (target ayah is the session start, which GOP leaves unscored), plus two mid-range GOP cases (`husary-1-2-sub` café p=0.73, `minshawi-36-10-sub` p=0.89–0.92 vs thr 0.93). A first-ayah policy change was not shipped because of false-flag risk on mid-ayah starts.

`npm test` passed after regenerating the local GOP reference `cur.jsonl` against the rescored posteriors.

