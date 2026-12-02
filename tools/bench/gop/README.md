# GOP (goodness of pronunciation) on Tilawa v2 lite posteriors

1. Run the v2 bench with `LPDIR=/path` (worker-v2.mjs saves each clip's log_probs, 40 ms x 38, f32).
2. `python gop.py RES_DIR LP_DIR OUT.jsonl`: reference scorer (numpy), per word mean GOP of each heard ayah.
3. `addgop.py BASE OUT.jsonl NEW TH NB` / `sweep.sh TH NB nb`: add flags to a result set and score every set.
4. `addgop-js.mjs BASE SET NEW [TIMES]`: the same with the app's own `src/gop.ts`. Pass the main-engine result set as TIMES (phase 9) so windows follow its word locks, not v2's.
`feat.py` joins word scores with the app verdicts and v2 candidates for inspection.
