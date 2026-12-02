const SHELL = "tecvid-shell-v39";
const FONTS = "https://mushafuk.online/yazi-fonts/";
// Replaced at build time with the hashed JS/CSS filenames in dist/assets.
const ASSETS = ["./assets/dist-BusMmvJz.js","./assets/dist-DUZEO4hb.js","./assets/index-B8rB6jZd.js","./assets/index-BfGlE6dL.css","./assets/letter-gop-BWyI7mD8.js","./assets/ort.wasm.bundle.min-BOkBIqcr.js","./assets/structural-index-KcQGXqV0.js"];

function shellList() {
  const base = self.registration.scope;
  const listed = Array.isArray(ASSETS) ? ASSETS : [];
  const defaults = [
    "./",
    "./index.html",
    "./sura_names.woff2",
    "./corpus.json",
    "./ort/ort-wasm-simd-threaded.wasm",
    "./ort/ort-wasm-simd-threaded.mjs",
    "./fonts/AmiriQuran-arabic.woff2",
    "./mic-worklet.js",
    "./surah-banner.png",
    "./manifest.webmanifest",
    "./pg/index.json",
    "./favicon.ico",
    "./favicon-32.png",
    "./icon-192.png",
    "./apple-touch-icon.png",
  ];
  return [...new Set([...defaults, ...listed])].map((path) => new URL(path, base).href);
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((cache) =>
        Promise.all(shellList().map((url) => cache.add(url).catch(() => undefined))),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => (key.startsWith("tecvid-shell-") && key !== SHELL) || key === "tartil-audio").map((key) => caches.delete(key))),
    ).then(() => self.clients.claim()),
  );
});

// Opt-in multi-threaded WASM (?mt=1). GitHub Pages cannot send COOP/COEP, so the worker adds them to same-origin
// responses (the coi-serviceworker approach, MIT). COEP "credentialless" keeps the CORS fonts from mushafuk.online
// working; browsers without it (Safari) stay non-isolated and simply keep 1 thread.
const FLAGS = "tecvid-flags";
let coi = null;
async function coiOn() {
  if (coi === null) {
    try { coi = !!(await (await caches.open(FLAGS)).match("coi")); } catch { coi = false; }
  }
  return coi;
}
function isolate(res) {
  if (!res || res.type === "opaque" || res.status === 0) return res;
  const h = new Headers(res.headers);
  h.set("Cross-Origin-Opener-Policy", "same-origin");
  h.set("Cross-Origin-Embedder-Policy", "credentialless");
  h.set("Cross-Origin-Resource-Policy", "same-origin");
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}

self.addEventListener("message", (event) => {
  const data = event.data;
  if (data && data.type === "coi") {
    coi = !!data.on;
    event.waitUntil(caches.open(FLAGS).then((c) => (data.on ? c.put("coi", new Response("1")) : c.delete("coi"))).catch(() => undefined));
    return;
  }
  if (!data || data.type !== "precache" || !Array.isArray(data.urls)) return;
  event.waitUntil(
    caches.open(SHELL).then((cache) => Promise.all(data.urls.map((url) => cache.add(url).catch(() => undefined)))),
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET") return;
  const font = url.href.startsWith(FONTS);
  if (url.origin !== self.location.origin && !font) return;
  const same = url.origin === self.location.origin;
  if (url.pathname.endsWith("/model.onnx")) {
    // Not cached here (the page keeps it in its own cache), but an isolated page still needs the headers.
    if (coi) event.respondWith(fetch(event.request).then(isolate));
    return;
  }
  event.respondWith(
    (async () => {
      const iso = same && (await coiOn());
      const wrap = (res) => (iso ? isolate(res) : res);
      try {
        const res = await fetch(event.request);
        if (res.ok) {
          const copy = res.clone();
          caches.open(SHELL).then((cache) => cache.put(event.request, copy)).catch(() => undefined);
        }
        return wrap(res);
      } catch {
        const hit = (await caches.match(event.request)) || (await caches.match(event.request, { ignoreSearch: true }));
        if (hit) return wrap(hit);
        if (event.request.mode === "navigate") {
          const page =
            (await caches.match(new URL("./", self.registration.scope))) ||
            (await caches.match(new URL("./index.html", self.registration.scope)));
          return page ? wrap(page) : Response.error();
        }
        return Response.error();
      }
    })(),
  );
});
