# Tasheeh (Təshih)

Quranı mikrofonla oxu: Mədinə mushafı səhifəsində ayələr gizlənir, oxuduqca sözlər açılır; səhv, buraxılmış söz,
ayə sırası, oxşar hərf və (Çətin səviyyədə) təcvid müddəti yoxlanır. Sayt: <https://quran.mushafuk.online>.

Tanıma telefonda, açıq mənbə [Tilawa](https://github.com/yazinsai/tilawa) Zipformer modeli ilə gedir
(`@tilawa/core` + `onnxruntime-web`, WASM). Səs heç yerə göndərilmir. Model və lüğət **NPL-1.2** (qeyri-kommersiya) — bax `NOTICE.md`.

## Quruluş

| Yol | Nədir |
|-----|-------|
| `src/main.ts` | Səhifə, mikrofon, tanıma sessiyası, söz açma, səhv kartları |
| `public/mic-worklet.js` | Mikrofon axını: 16 kHz-ə band-məhdud resample, 80 Hz HP, AGC, 0.48 s bloklar |
| `src/resample.js` | Eyni resampler (ScriptProcessor ehtiyat yolu və testlər üçün) |
| `src/recite-gate.ts` | Söz açma / qırmızı işarə / avto-tapma qərarları |
| `src/tajwid.ts`, `src/tajwid-core.js` | Təcvid (mədd, ğunnə, ixfa, qalqalə) hakimi |
| `src/letter-gop.js` | Oxşar hərf cütləri (GOP) yoxlaması |
| `src/weak-spots.ts` | Zəif yerlər xəritəsi (səhv tarixçəsi) |
| `tools/recitation-bench/` | Real qari səsləri ilə tanıma sınağı |
| `tools/resample-bench.mjs` | Canlı mikrofon resample yolunu ffmpeg 16 kHz ilə müqayisə |
| `lab/`, `docs/`, `sinaqstatiskasi/` | Laboratoriya skriptləri, hesabatlar, sınaq statistikası |

## İşə salmaq

```bash
npm ci
npm run dev     # http://127.0.0.1:8099
npm test        # resample + weak-spots + i18n testləri
npm run build   # dist/
```

Yaxşılaşdırma planı və açıq mənbələr: [docs/IMPROVEMENT-PLAN.md](docs/IMPROVEMENT-PLAN.md).
