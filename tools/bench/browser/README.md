# Browser benchmarks (headless Chromium)

Needs `npm i puppeteer-core` in this folder (not a repo dependency) and Google Chrome.

- `serve.mjs`: static server for the repo (or `ROOT=dist`), with COOP/COEP unless `ISO=0`. `PORT` sets the port.
- `bench.html` + `bench.mjs` + `run.mjs`: ms per streaming chunk of the app model and Tilawa v2 lite in onnxruntime-web
  (`node run.mjs "t=4&ep=wasm&n=60&m=app,v2"`; `ep=webgpu` for WebGPU).
- `coi-test.mjs`: opens the built app with `?mt=1` on a server *without* the headers and checks that the service worker
  isolates the page after one reload, that it still renders, and that the model loads with worker threads.

Phase 6 numbers (8-core box, shared, medians): app model 57.7 ms (1 thread), 37.8 (2), 31.8 (4); v2 lite 23.4, 17.8,
14.9. Without isolation `t=4` gives no gain. WebGPU (SwiftShader) fails in both models at an `Expand` node in
onnxruntime-web 1.31.1.
