# GOP (goodness of pronunciation) on Tilawa v2 lite posteriors

1. Run the v2 bench with `LPDIR=/path` (worker-v2.mjs saves each clip's log_probs, 40 ms x 38, f32).
2. `python gop.py RES_DIR LP_DIR OUT.jsonl`: reference scorer (numpy), per word mean GOP of each heard ayah.
3. `addgop.py BASE OUT.jsonl NEW TH NB` / `sweep.sh TH NB nb`: add flags to a result set and score every set.
4. `addgop-js.mjs BASE SET NEW`: the same with the app's own `src/gop.ts` (it reproduces addgop.py exactly).
`feat.py` joins word scores with the app verdicts and v2 candidates for inspection.
