/**
 * Map of the Heavens — Progressive Web App Service Worker
 * =======================================================
 * Strategy:
 *   - Network-first with `{ cache: "no-cache" }` for HTML navigations and ES/CSS/JSON code
 *     assets so deploys ALWAYS revalidate past browser HTTP disk cache immediately.
 *   - Stale-while-revalidate / cache-first for static immutable assets (fonts, binary J2000
 *     catalogs, icons, images).
 *   - Never caches `/api/*` or cross-origin payment/checkout traffic.
 */

const CACHE_NAME = "heavens-v20261224-perf-ux31";
const PRECACHE_URLS = [
  "./",
  "./manifest.json",
  "./styles.css?v=20261224ux9",
  "./themes-extra.css?v=20261224ux2",
  "./onboarding-tour.css?v=20261224ux27",
  "./src/sky-sight/sky-sight-ui.css?v=20261224ux2",
  "./desktop-ui.css?v=20261224ux2",
  "./mobile-ui.css?v=20261224ux28",
  "./natal-wheel.css?v=20261224ux2",
  "./calendar-journal.css?v=20261224ux31",
  "./first-sky-guide.css?v=20261219fs3",
  "./src/app.js?v=20261224ux31",
  "./src/contracts.js",
  "./src/ui/reading-card-state.js",
  "./src/data/astro-citations.js",
  "./src/data/astro-consensus-matrix.js",
  "./src/data/astrology-primer.js",
  "./src/data/astronomical-events.js",
  "./src/data/celestial-tokens.js",
  "./src/data/classical-rules-db.js",
  "./src/data/constellation-lore.js",
  "./src/data/deep-sky-catalog.js",
  "./src/data/esoteric-lexicon.js",
  "./src/data/iconic-skies.js",
  "./src/data/sky-events-catalog.js",
  "./src/data/transit-interpretations-db.js",
  "./src/data/world-cities.js",
  "./src/engine/celestial-rules.js",
  "./src/engine/esoteric-tarot-diagrams.js",
  "./src/engine/first-sky-episode.js",
  "./src/engine/frame-evaluator.js",
  "./src/engine/story-engine.js",
  "./src/engine/story-verifier.js",
  "./src/ephemeris/astrology.js",
  "./src/ephemeris/catalog-loader.js",
  "./src/ephemeris/compass-engine.js",
  "./src/ephemeris/ephemeris.js",
  "./src/ephemeris/readings-engine.js",
  "./src/ephemeris/solar-lunar-calendar.js",
  "./src/ephemeris/truth-engine.js",
  "./src/ephemeris/vsop87b-data.js",
  "./src/layout/focused-orbit-solver.js",
  "./src/layout/focus-typography.js",
  "./src/layout/frame-geometry.js",
  "./src/layout/great-circles.js",
  "./src/layout/index.js",
  "./src/layout/knockout-layer.js",
  "./src/layout/label-solver.js",
  "./src/layout/layout-renderer.js",
  "./src/layout/text-atlas.js",
  "./src/render/bloom.js",
  "./src/render/constellation-layer.js",
  "./src/render/dune-tarot-layer.js",
  "./src/render/engine.js",
  "./src/render/milkyway-layer.js",
  "./src/render/planet-meshes.js",
  "./src/render/presets.js",
  "./src/render/shaders/foil-ink.glsl.js",
  "./src/render/shaders/paper.glsl.js",
  "./src/render/sky-demo-layer.js",
  "./src/render/sky-sight-dome.js",
  "./src/render/star-meshes.js",
  "./src/sky-sight/controller.js",
  "./src/sky-sight/mode-a-sight.js",
  "./src/sky-sight/sensors.js",
  "./src/sky-sight/target-resolver.js",
  "./src/ui/account-drawer.js",
  "./src/ui/analytics.js",
  "./src/ui/aspect-geometry-inset.js",
  "./src/ui/calendar-journal.js",
  "./src/ui/celestial-date-picker.js",
  "./src/ui/cluster-inset.js",
  "./src/ui/commerce-studio.js",
  "./src/ui/constellation-inspector.js",
  "./src/ui/desktop-instruments.js",
  "./src/ui/dune-showing.js",
  "./src/ui/entitlements.js",
  "./src/ui/esoteric-glyphs.js",
  "./src/ui/guided-camera.js",
  "./src/ui/guided-instrument-collar.js",
  "./src/ui/guided-tour-board.js",
  "./src/ui/leda-personalization.js",
  "./src/ui/magic-square.js",
  "./src/ui/membership-veils.js",
  "./src/ui/mobile-instruments.js",
  "./src/ui/natal-wheel-view.js",
  "./src/ui/onboarding-tour.js",
  "./src/ui/personal-guide-client.js",
  "./src/ui/personal-guide-compiler.js",
  "./src/ui/planisphere-spandrels.js",
  "./src/ui/scene-directive.js",
  "./src/ui/sound-engine.js",
  "./src/ui/state-bus.js",
  "./src/ui/stearns-margins.js",
  "./src/ui/tarot-card-view.js",
  "./src/ui/text-scale.js",
  "./src/ui/world-location-picker.js",
  "./assets/audio/onboarding/intro_welcome.mp3",
  "./assets/audio/onboarding/intro_1_living_sky.mp3",
  "./assets/audio/onboarding/intro_1_living_sky_mobile.mp3",
  "./assets/audio/onboarding/intro_2_reading_desktop.mp3",
  "./assets/audio/onboarding/intro_2_reading_mobile.mp3",
  "./assets/audio/onboarding/intro_3_chart_desktop.mp3",
  "./assets/audio/onboarding/intro_3_chart_mobile.mp3",
  "./assets/audio/onboarding/intro_4_sky_key.mp3",
  "./assets/audio/onboarding/intro_5_timeline_desktop.mp3",
  "./assets/audio/onboarding/intro_5_timeline_mobile.mp3",
  "./assets/audio/onboarding/intro_6_compass_desktop.mp3",
  "./assets/audio/onboarding/intro_6_compass_mobile.mp3",
  "./assets/audio/onboarding/intro_7_journal_desktop.mp3",
  "./assets/audio/onboarding/intro_7_journal_mobile.mp3",
  "./data/sky_meta.json",
  "./data/merch-catalog.json",
  "./data/stars.bin",
  "./data/constellations.bin",
  "./data/milkyway.bin",
  "../vendor/three.module.js",
  "../vendor/supabase.js?v=2.118.0",
  "../config.js?v=59",
  "../consent.js?v=20261223sb1",
  "../auth.js?v=20261223sb1",
  "../payments.js?v=20261223sb1",
  "../prints/catalog-ssot.mjs",
  "./assets/icon-192.png?v=compass2",
  "./assets/icon-512.png",
  "./assets/apple-touch-icon.png?v=compass2",
  "./assets/icons/calendar-journal.png",
  "./assets/icons/mobile-third-eye.png",
  "./assets/fonts/EBGaramond.ttf",
  "./assets/fonts/EBGaramond-Italic.ttf",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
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
            .filter((k) => k.startsWith("heavens-") && k !== CACHE_NAME)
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

function fetchRevalidated(request) {
  try {
    return fetch(request, { cache: "no-cache" });
  } catch {
    return fetch(request.url, { cache: "no-cache", credentials: "same-origin" });
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;
  const isAllowedRootRuntime =
    url.pathname === "/config.js" ||
    url.pathname === "/consent.js" ||
    url.pathname === "/auth.js" ||
    url.pathname === "/payments.js" ||
    url.pathname === "/prints/catalog-ssot.mjs" ||
    url.pathname === "/prints/merch-engine.js";
  if (!url.pathname.startsWith("/heavens/") && !url.pathname.startsWith("/vendor/") && !isAllowedRootRuntime) return;

  // Network-first with HTTP revalidation (`cache: "no-cache"`) for HTML, JS, CSS, JSON & Guide MP3s
  if (isNavigationRequest(request) || isCodeOrGuideAsset(url.pathname)) {
    event.respondWith(
      fetchRevalidated(request)
        .then((response) => {
          if (response && response.ok && response.type === "basic") {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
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
      caches.open(CACHE_NAME).then(async (cache) => {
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
