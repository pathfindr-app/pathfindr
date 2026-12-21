/**
 * Map of the Heavens — Progressive Web App Service Worker
 * =======================================================
 * Strategy:
 *   - Network-first for HTML navigations so Friday & post-launch updates ship immediately.
 *   - Stale-while-revalidate / cache-first for static immutable assets (fonts, binary J2000
 *     catalogs, icons, stylesheets, modules).
 *   - Never caches `/api/*` or cross-origin payment/checkout traffic.
 */

const CACHE_VERSION = "heavens-folio-v61";
const PRECACHE_URLS = [
  "./",
  "./manifest.json",
  "./styles.css?v=20261220b11",
  "./themes-extra.css?v=20261220b11",
  "./onboarding-tour.css?v=20261220b11",
  "./src/sky-sight/sky-sight-ui.css?v=20261220b11",
  "./desktop-ui.css?v=20261220b11",
  "./mobile-ui.css?v=20261220b11",
  "./first-sky-guide.css?v=20261219fs3",
  "./src/app.js?v=20261220b11",
  "./assets/audio/onboarding/step_1_your_sky.mp3",
  "./src/engine/celestial-rules.js",
  "./src/engine/esoteric-tarot-diagrams.js",
  "./src/engine/first-sky-episode.js",
  "./src/engine/frame-evaluator.js",
  "./src/engine/story-engine.js",
  "./src/engine/story-verifier.js",
  "./src/ephemeris/compass-engine.js",
  "./src/ephemeris/readings-engine.js",
  "./src/ephemeris/truth-engine.js",
  "./src/ephemeris/vsop87b-data.js",
  "./src/data/astro-citations.js",
  "./src/data/astro-consensus-matrix.js",
  "./src/data/celestial-tokens.js",
  "./src/data/classical-rules-db.js",
  "./src/layout/focus-typography.js",
  "./src/data/iconic-skies.js",
  "./src/data/astronomical-events.js",
  "./src/data/sky-events-catalog.js",
  "./src/data/transit-interpretations-db.js",
  "./src/ui/desktop-instruments.js",
  "./src/ui/mobile-instruments.js",
  "./src/ui/text-scale.js",
  "./src/ui/state-bus.js",
  "./src/ui/scene-directive.js",
  "./src/ui/guided-instrument-collar.js",
  "./src/ui/magic-square.js",
  "./src/ui/tarot-card-view.js",
  "./src/ui/esoteric-glyphs.js",
  "./src/ui/onboarding-tour.js",
  "./src/ui/aspect-geometry-inset.js",
  "./src/ui/stearns-margins.js",
  "./src/ui/personal-guide-compiler.js",
  "./src/ui/personal-guide-client.js",
  "./src/ui/celestial-date-picker.js",
  "./src/sky-sight/controller.js",
  "./src/sky-sight/sensors.js",
  "./src/sky-sight/target-resolver.js",
  "./src/sky-sight/mode-a-sight.js",
  "./src/render/sky-sight-dome.js",
  "./src/ui/sound-engine.js",
  "./data/merch-catalog.json",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/apple-touch-icon.png",
  "./assets/fonts/EBGaramond.ttf",
  "./assets/fonts/EBGaramond-Italic.ttf",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) =>
        Promise.allSettled(
          PRECACHE_URLS.map((url) =>
            cache.add(new Request(url, { cache: "reload" }))
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("heavens-folio-") && k !== CACHE_VERSION)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

function isNavigationRequest(request) {
  if (request.mode === "navigate") return true;
  const accept = request.headers.get("accept") || "";
  return accept.includes("text/html");
}

function isCodeOrGuideAsset(pathname) {
  return /\.(?:css|js|mjs|json|mp3)$/i.test(pathname);
}

function isStaticAsset(pathname) {
  return /\.(?:bin|ttf|woff2?|png|jpg|jpeg|webp|svg)$/i.test(pathname);
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;
  if (!url.pathname.startsWith("/heavens/") && !url.pathname.startsWith("/heavens1/") && !url.pathname.startsWith("/vendor/")) return;

  // Network-first for HTML, JS, CSS, JSON & Guide MP3s so updates ship immediately!
  if (isNavigationRequest(request) || isCodeOrGuideAsset(url.pathname)) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === "basic") {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return response;
        })
        .catch(() =>
          caches.match(request).then((hit) => hit || (isNavigationRequest(request) ? caches.match("./") : new Response("", { status: 504 })))
        )
    );
    return;
  }

  // Static assets: cache-first with background refresh for instant offline/PWA startup
  if (isStaticAsset(url.pathname)) {
    event.respondWith(
      caches.open(CACHE_VERSION).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((response) => {
            if (response && response.ok && response.type === "basic") {
              cache.put(request, response.clone()).catch(() => {});
            }
            return response;
          })
          .catch(() => null);

        if (cached) {
          event.waitUntil(networkPromise);
          return cached;
        }
        const fresh = await networkPromise;
        return fresh || new Response("", { status: 504, statusText: "Offline" });
      })
    );
  }
});
