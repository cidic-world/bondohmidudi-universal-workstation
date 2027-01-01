const CACHE_NAME = "zerash-shell-v5";
const APP_SHELL = [
  "/",
  "/index.html",
  "/workstation.html",
  "/plans.html",
  "/articles.html",
  "/api-platform.html",
  "/manifest.webmanifest",
  "/input-validation.js",
  "/expression-parser.js",
  "/math-core.js",
  "/matrix-analysis.js",
  "/financial-analysis.js",
  "/financial-ui.js",
  "/workstation-enhancements.js",
  "/qr-generator.js",
  "/qrcode.mini.js",
  "/ai-assistant.js",
  "/engineering-analysis.js",
  "/engineering-ui.js",
  "/module-explanations.js",
  "/special-input-validation.js",
  "/history-renderer.js",
  "/script.js",
  "/assets/zerash-logo.svg",
  "/pwa-register.js",
  "/analytics-consent.js"
];

const OPTIONAL_CDN_ASSETS = [
  "https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.css",
  "https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.js",
  "https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/contrib/auto-render.min.js",
  "https://cdn.jsdelivr.net/npm/mathjs@12.4.0/lib/browser/math.js",
  "https://cdn.jsdelivr.net/npm/nerdamer@1.1.13/nerdamer.core.js",
  "https://cdn.jsdelivr.net/npm/nerdamer@1.1.13/Algebra.js",
  "https://cdn.jsdelivr.net/npm/nerdamer@1.1.13/Calculus.js",
  "https://cdn.jsdelivr.net/npm/nerdamer@1.1.13/Solve.js",
  "https://cdn.jsdelivr.net/npm/nerdamer@1.1.13/Extra.js"
];

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(APP_SHELL);
    // CDN libraries are optional for install: a CDN outage must not prevent
    // the core workstation shell from installing.
    await Promise.all(OPTIONAL_CDN_ASSETS.map(async url => {
      try {
        const request = new Request(url, { mode: "no-cors" });
        const response = await fetch(request);
        if (response.ok || response.type === "opaque") {
          await cache.put(request, response);
        }
      } catch (error) {
        console.warn("Optional symbolic library was not cached:", url, error);
      }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

const TRUSTED_SCRIPT_CDN = new Set(["cdn.jsdelivr.net"]);
self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET") return;
  if (TRUSTED_SCRIPT_CDN.has(url.hostname) && /\\.(?:js|css)(?:$|\\?)/i.test(url.pathname + url.search)) {
    event.respondWith(caches.open(CACHE_NAME).then(async cache => {
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok || response.type === "opaque") {
        try { await cache.put(request, response.clone()); } catch (error) {
          console.warn("Optional CDN asset could not be cached:", error);
        }
      }
      return response;
    }).catch(async () => (await caches.match(request)) || Response.error()));
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).then(response => {
      if (response.ok) {
        const copy = response.clone();
        return caches.open(CACHE_NAME).then(cache => cache.put(request, copy)).then(() => response);
      }
      return response;
    }).catch(async () => (await caches.match(request)) || (await caches.match("/workstation.html"))));
    return;
  }
  event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(response => {
    if (response.ok && response.type === "basic") {
      const copy = response.clone();
      return caches.open(CACHE_NAME).then(cache => cache.put(request, copy)).then(() => response);
    }
    return response;
  })));
});
