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
