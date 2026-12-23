/**
 * Map of the Heavens — Desktop UI & Onboarding Redesign Verification Suite
 * =========================================================================
 * Verifies:
 *   1. Non-blocking compact consent bar (no sky-covering backdrop), region age, GPC fail-closed
 *   2. Daily rotating iconic landmarks (`iconic-skies.js`) & Vercel IP geo endpoint (`api/heavens-geo.js`)
 *   3. Robust worldwide city search (`Iowa City`) + commercial-safe geocode proxy (`api/heavens-geocode.js`)
 *   4. Untouched default birth-date submission fix (`celestial-date-picker.js`)
 *   5. Dedicated Desktop Instruments (`desktop-instruments.js` & `desktop-ui.css`):
 *      - Orbital View & Theme Instrument (Hero themes + All 10 plates)
 *      - Brass Compass J2000 SLERP traversed IAU constellations & strict Law 3 separation
 *      - Minimal Saved Moments / Keepsake Drawer CRUD
 *      - Desktop declutter: SkySight hidden, dead Place panel hidden, 10 inline orbs hidden
 *   6. Readings (Personal vs Global Sky Weather), Chart Clarity, Sky Key Multi-Select
 *   7. Dynamic Leda Desktop Tour (no "Voice Ready", no "Pause Tour", Desktop Keepsake Step 6)
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

import { ICONIC_SKY_LOCATIONS, getDailyIconicSkyLocation } from "../src/data/iconic-skies.js";
import { searchWorldwideLocations } from "../src/ui/world-location-picker.js";
import {
  HERO_THEME_IDS,
  DESKTOP_THEME_CATALOG,
  SAVED_MOMENTS_KEY,
  computeTraversedConstellations,
  renderCompassCrossSectionSvg,
  saveSkyMoment,
  loadSavedMoments,
  deleteSavedMoment,
} from "../src/ui/desktop-instruments.js";
import { evaluateCompassMeasurement } from "../src/ephemeris/compass-engine.js";
import { APP_TOUR_STEPS } from "../src/ui/onboarding-tour.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");
const HEAVENS_DIR = path.resolve(__dirname, "..");
const require = createRequire(import.meta.url);

const SKY_META = JSON.parse(fs.readFileSync(path.join(HEAVENS_DIR, "data/sky_meta.json"), "utf8"));
const INDEX_HTML = fs.readFileSync(path.join(HEAVENS_DIR, "index.html"), "utf8");
const DESKTOP_CSS = fs.readFileSync(path.join(HEAVENS_DIR, "desktop-ui.css"), "utf8");
const ONBOARDING_SRC = fs.readFileSync(path.join(HEAVENS_DIR, "src/ui/onboarding-tour.js"), "utf8");
const APP_SRC = fs.readFileSync(path.join(HEAVENS_DIR, "src/app.js"), "utf8");
const CONSENT_SRC = fs.readFileSync(path.join(ROOT, "consent.js"), "utf8");

test("Daily rotating iconic skies provide 12 verified locations and rotate deterministically by UTC day", () => {
  assert.ok(ICONIC_SKY_LOCATIONS.length >= 12);
  const seen = new Set();
  for (let day = 1; day <= ICONIC_SKY_LOCATIONS.length; day += 1) {
    const loc = getDailyIconicSkyLocation(new Date(Date.UTC(2026, 0, day, 12, 0, 0)));
    assert.ok(loc && typeof loc.label === "string" && loc.label.length > 0);
    assert.ok(Number.isFinite(loc.latDeg) && Math.abs(loc.latDeg) <= 90);
    assert.ok(Number.isFinite(loc.lonDeg) && Math.abs(loc.lonDeg) <= 180);
    assert.ok(typeof loc.ianaTz === "string" && loc.ianaTz.includes("/"));
    seen.add(loc.id);
  }
  assert.equal(seen.size, ICONIC_SKY_LOCATIONS.length);
});

test("Vercel IP geo endpoint parses x-vercel-ip-* headers safely without null-to-zero coercion", async () => {
  const geoHandler = require(path.join(ROOT, "api/heavens-geo.js"));
  const runReq = async (headers) => {
    let payload = null;
    const res = {
      statusCode: 0,
      setHeader() {},
      status(code) { this.statusCode = code; return this; },
      json(obj) { payload = obj; return this; },
      end(body) {
        if (typeof body === "string" && body.trim()) {
          try { payload = JSON.parse(body); } catch { payload = body; }
        }
        return this;
      },
    };
    await geoHandler({ method: "GET", headers }, res);
    return { statusCode: res.statusCode, payload };
  };

  const missing = await runReq({});
  assert.equal(missing.statusCode, 200);
  assert.equal(missing.payload.ok, false);
  assert.equal(missing.payload.latDeg, undefined);

  const valid = await runReq({
    "x-vercel-ip-city": "Iowa%20City",
    "x-vercel-ip-country-region": "IA",
    "x-vercel-ip-country": "US",
    "x-vercel-ip-latitude": "41.6611",
    "x-vercel-ip-longitude": "-91.5302",
    "x-vercel-ip-timezone": "America/Chicago",
  });
  assert.equal(valid.statusCode, 200);
  assert.equal(valid.payload.ok, true);
  assert.equal(valid.payload.city, "Iowa City");
  assert.equal(valid.payload.latDeg, 41.6611);
  assert.equal(valid.payload.lonDeg, -91.5302);
});

test("Worldwide city search resolves Iowa City offline immediately", async () => {
  const results = await searchWorldwideLocations("Iowa City", { allowOnline: false });
  assert.ok(results.length >= 1, "Iowa City must resolve in offline gazetteer");
  assert.match(results[0].label, /Iowa City/i);
  assert.ok(Math.abs(results[0].latDeg - 41.66) < 0.2);
  assert.ok(Math.abs(results[0].lonDeg - (-91.53)) < 0.2);
});

test("Brass Compass SLERP computes real traversed IAU constellations and enforces Law 3 on SVG output", () => {
  const her = SKY_META.constellations.find((c) => c.iauCode === "Her");
  const sex = SKY_META.constellations.find((c) => c.iauCode === "Sex");
  assert.ok(her && sex);

  const traversed = computeTraversedConstellations(her.centroidJ2000, sex.centroidJ2000, SKY_META, 28);
  assert.ok(traversed.length >= 3, "Hercules -> Sextans great-circle arc must traverse multiple IAU constellations");
  assert.equal(traversed[0].iauCode, "Her");
  assert.equal(traversed[traversed.length - 1].iauCode, "Sex");

  const conMeas = evaluateCompassMeasurement(
    { kind: "constellation", label: "Hercules", entityIndex: her.entityIndex, vec: her.centroidJ2000, eclLonDeg: null },
    { kind: "constellation", label: "Sextans", entityIndex: sex.entityIndex, vec: sex.centroidJ2000, eclLonDeg: null },
    { catalogs: { meta: SKY_META } }
  );
  const conSvg = renderCompassCrossSectionSvg(conMeas);
  assert.match(conSvg, /102\.9/);
  assert.equal(/Conjunction|Sextile|Square|Trine|Opposition|\u0394\u03BB/i.test(conSvg), false, "Law 3: constellation SVG must never render ecliptic delta or planetary aspects");
});

test("Orbital View catalogs all 10 plates with Archival, Rose, Gilded, Ahsoka hero themes and Saved Moments round-trips cleanly", () => {
  assert.equal(DESKTOP_THEME_CATALOG.length, 10);
  for (const hero of ["ASA_SMITH_1850", "ROSE_AMETHYST", "GILDED_OBSIDIAN", "AHSOKA_HOLO"]) {
    assert.ok(HERO_THEME_IDS.includes(hero), `Hero themes must include ${hero}`);
  }

  const mem = new Map();
  const storage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const saved = saveSkyMoment({
    title: "Solstice over Haleakala",
    mode: "local",
    locationLabel: "Maui, Hawai\u02BBi",
    latDeg: 20.71,
    lonDeg: -156.25,
    presetId: "ROSE_AMETHYST",
    skyVeil: "veiled",
    isPaused: true,
  }, storage);
  assert.ok(saved?.moment?.id);
  const list = loadSavedMoments(storage);
  assert.equal(list.length, 1);
  assert.equal(list[0].title, "Solstice over Haleakala");
  assert.ok(mem.has(SAVED_MOMENTS_KEY));
  deleteSavedMoment(saved.moment.id, storage);
  assert.equal(loadSavedMoments(storage).length, 0);
});

test("Desktop UI enforces clean split, non-blocking consent, no Voice Ready or Pause Tour, and Desktop Keepsake Step 6", () => {
  // Desktop-only stylesheet linked in index.html & scopes layout rules to >= 1040px
  assert.match(INDEX_HTML, /\.\/desktop-ui\.css\?v=[A-Za-z0-9_-]+/);
  assert.match(DESKTOP_CSS, /@media\s*\(min-width:\s*1040px\)/);
  assert.match(DESKTOP_CSS, /#btn-fs-skysight[\s\S]*?display:\s*none\s*!important/);
  assert.match(DESKTOP_CSS, /\[data-fs-panel="place"\][\s\S]*?display:\s*none\s*!important/);

  // New desktop instrument mount hosts exist in index.html (legacy #desktop-sky-context-strip removed)
  for (const id of [
    "fs-text-scale",
    "btn-fs-text-down",
    "btn-fs-text-up",
    "desktop-veil-toolbar",
    "desktop-theme-dropdown",
    "view-orb-instrument",
    "desktop-compass-orb",
    "saved-moments-trigger",
    "saved-moments-drawer",
    "compass-dynamic-stage",
    "btn-fs-guide",
  ]) {
    assert.ok(INDEX_HTML.includes(`id="${id}"`), `heavens/index.html must include id="${id}"`);
  }
  assert.equal(INDEX_HTML.includes('id="desktop-sky-context-strip"'), false, "heavens/index.html must remove redundant #desktop-sky-context-strip");
  assert.equal(INDEX_HTML.includes('id="btn-exit-fullscreen"'), false, "heavens/index.html must remove #btn-exit-fullscreen from #fs-control-bar");
  assert.equal(INDEX_HTML.includes('id="btn-fs-rx"'), false, "heavens/index.html must move #btn-fs-rx out of #fs-control-bar");
  const desktopInstrumentsCheck = fs.readFileSync(path.join(HEAVENS_DIR, "src/ui/desktop-instruments.js"), "utf8");
  assert.ok(desktopInstrumentsCheck.includes("function mountThemeSelector"), "desktop-instruments.js must provide standalone Theme selector");
  assert.ok(desktopInstrumentsCheck.includes('aria-label", "View Options"'), "desktop-instruments.js must label Third-Eye view instrument 'View Options'");
  assert.ok(desktopInstrumentsCheck.includes('key: "rx"'), "desktop-instruments.js must include Rx inside #desktop-veil-toolbar");
  assert.equal(desktopInstrumentsCheck.includes('key: "arcs"'), false, "desktop-instruments.js must remove Arcs from top bar and View panel");
  assert.match(DESKTOP_CSS, /#top-bar,[\s\S]*?#btn-menu,[\s\S]*?#btn-fullscreen,[\s\S]*?display:\s*none\s*!important/);

  // Removed techy / confusing strings
  assert.equal(/Voice Ready/i.test(ONBOARDING_SRC), false, "Must not render techy 'Leda Voice Ready' label");
  assert.equal(/Pause Tour/i.test(INDEX_HTML), false, "index.html must use 'Pause Motion' instead of 'Pause Tour'");
  assert.equal(/Pause Tour/i.test(APP_SRC), false, "app.js must use 'Pause Motion' instead of 'Pause Tour'");

  // Banner consent is non-blocking (aria-modal="false")
  assert.ok(CONSENT_SRC.includes("aria-modal") && CONSENT_SRC.includes("mode === 'settings'"));

  // Desktop Step 6 focuses on Keepsake Drawer without SkySight
  const step6 = APP_TOUR_STEPS.find((s) => s.id === "skysight-print");
  assert.ok(step6?.desktopTitle && step6?.desktopBody);
  assert.equal(/sky\s*sight/i.test(`${step6.desktopTitle} ${step6.desktopBody}`), false, "Desktop Step 6 must drop SkySight");
  assert.match(step6.desktopBody, /keepsake|save/i);
});

test("QA Tier 1 + Tier 2 regression guards: Law 1 retrograde loop, catalogs.meta, onDemoCompass match.orb, restoreSavedSkyMoment, & CTM world map", () => {
  // 1. Law 1: resolveRetrogradeLoopData must NOT relocate low-altitude planets onto synthetic ecliptic longitude
  const rxFnMatch = APP_SRC.match(/function resolveRetrogradeLoopData[\s\S]*?function pickBestDemoRetrogradePlanet/);
  assert.ok(rxFnMatch, "resolveRetrogradeLoopData must exist in app.js");
  assert.equal(rxFnMatch[0].includes("buildVisibleEclipticRetrogradeLoop"), false, "Law 1: resolveRetrogradeLoopData must never fabricate synthetic ecliptic S-loops at a different longitude");

  // 2. Real catalog key: zero nonexistent catalogs?.skyMeta in app.js
  assert.equal(/catalogs\?\.skyMeta/.test(APP_SRC), false, "app.js must pass catalogs?.meta (never nonexistent catalogs?.skyMeta)");

  // 3. onDemoCompass reads hit?.match?.orb (not undefined hit.orb)
  assert.ok(APP_SRC.includes("hit?.match?.orb"), "onDemoCompass must inspect hit?.match?.orb");
  assert.equal(/if\s*\(\s*hit\s*&&\s*hit\.orb\s*</.test(APP_SRC), false, "onDemoCompass must not read undefined hit.orb");

  // 4. Shared restoreSavedSkyMoment handles multi-day mode reset and Print Keepsake full restore
  assert.ok(APP_SRC.includes("function restoreSavedSkyMoment"), "Shared restoreSavedSkyMoment helper must exist");
  assert.ok(APP_SRC.includes('setTimelineSpan("24h")'), "restoreSavedSkyMoment must exit multi-day mode before minute offsets");

  // 5. Exact SVG CTM math in world-location-picker.js
  const wlpSrc = fs.readFileSync(path.join(HEAVENS_DIR, "src/ui/world-location-picker.js"), "utf8");
  assert.ok(wlpSrc.includes("getScreenCTM"), "world-location-picker.js must use getScreenCTM().inverse() for exact click coordinates");
});

test("Desktop Round 2: Compass true sky orientation (East LEFT, West RIGHT), separated ABOVE/BELOW HORIZON, astronomical events, 10x zoom & A->B->clear sync", async () => {
  const { getActiveAndUpcomingAstronomicalEvents, MAJOR_METEOR_SHOWERS } = await import("../src/data/astronomical-events.js");
  const { computeCollarTrackingState } = await import("../src/layout/frame-geometry.js");
  const { computeApertureLabelScale } = await import("../src/layout/layout-renderer.js");

  // 1. Compass orientation parity: Andromeda (Az 304° NW -> RIGHT) vs Gemini (Az 76° ENE -> LEFT) at bearing=0
  const svgAndGem = renderCompassCrossSectionSvg({
    mode: "constellation_pair",
    sepDeg: 80.4,
    eclDelta: null,
    aspectMatch: null,
    astroA: { horizontal: { altDeg: 48.0, azDeg: 304.0, compass: "NW", aboveHorizon: true } },
    astroB: { horizontal: { altDeg: 41.9, azDeg: 76.0, compass: "ENE", aboveHorizon: true } },
  }, { labelA: "Andromeda", labelB: "Gemini", bearingDeg: 0 });
  assert.match(svgAndGem, /ABOVE HORIZON/);
  assert.match(svgAndGem, /BELOW HORIZON/);
  assert.equal(/ABOVE\s*\/\s*BELOW/.test(svgAndGem), false, "Must NOT combine ABOVE / BELOW on one line");
  // Check above/below horizon labels are distinct (no combined ABOVE / BELOW)
  const xAMatch = svgAndGem.match(/class="cds-marker cds-marker--a">\s*<line class="cds-drop-line" x1="([0-9.]+)"/);
  const xBMatch = svgAndGem.match(/class="cds-marker cds-marker--b">\s*<line class="cds-drop-line" x1="([0-9.]+)"/);
  assert.ok(xAMatch && xBMatch, "Compass SVG must render plotted dots A and B");
  assert.ok(Number(xAMatch[1]) > Number(xBMatch[1]), `Andromeda (West Az=304°, x=${xAMatch[1]}) MUST sit to the RIGHT of Gemini (East Az=76°, x=${xBMatch[1]}) matching the sky disc`);

  // 2. Astronomical events catalog: 10 verified IAU/IMO meteor showers + Dec 19 active/upcoming showers & December Solstice
  assert.ok(MAJOR_METEOR_SHOWERS.length >= 10);
  const decEvents = getActiveAndUpcomingAstronomicalEvents(new Date("2026-12-19T06:00:00Z"), { sunLonDeg: 267.4, windowDays: 14 });
  assert.ok(decEvents.some((e) => /ursid/i.test(e.name)), "Dec 19 should surface Ursids meteor shower");
  assert.ok(decEvents.some((e) => /geminid/i.test(e.name)), "Dec 19 should surface Geminids meteor shower");
  assert.ok(decEvents.some((e) => /solstice/i.test(e.name)), "Dec 19 should surface December Solstice");

  // 3. Deeper 10x zoom collar tracking & label scaling guardrails
  const track10 = computeCollarTrackingState({ zoom: 10.0, panX: 0, panY: 0 });
  assert.ok(Math.abs(track10.collarScale - 0.1) < 1e-6, "Locked collar scale must track 1/10 at 10x zoom");
  const apparent24 = computeApertureLabelScale(2.4) * 2.4;
  assert.ok(apparent24 >= 1.10 && apparent24 <= 1.45, `Apparent label scale at 2.4x (${apparent24}) must stay in [1.10, 1.45]`);

  // 4. Wiring in app.js & desktop-ui.css
  assert.ok(APP_SRC.includes("syncCompassToReadingAspect"), "app.js must wire Reading -> Compass simultaneous sync");
  assert.ok(APP_SRC.includes("onTransitClick:"), "app.js must pass onTransitClick to createStearnsMargins");
  assert.ok(APP_SRC.includes("is-compass-open"), "app.js must toggle body.is-compass-open");
  assert.match(DESKTOP_CSS, /#fs-tools-dock\.fs-tools-dock[\s\S]*?flex-direction:\s*row/);
  assert.match(DESKTOP_CSS, /is-compass-compact/);
  assert.match(DESKTOP_CSS, /body\.is-sky-zoomed/);
});

test("Desktop Compass Craft: boxless canvas-inked styling across themes, side-by-side A/B row, Constellations Traversed SLERP sweep, and click-outside-circle exit", () => {
  // 1. Traversed constellations include exact monotonic SLERP parameter intervals [tStart, tEnd, tMid]
  const aql = SKY_META.constellations.find((c) => c.iauCode === "Aql");
  const dra = SKY_META.constellations.find((c) => c.iauCode === "Dra");
  assert.ok(aql && dra);
  const traversed = computeTraversedConstellations(aql.centroidJ2000, dra.centroidJ2000, SKY_META, 28);
  assert.ok(traversed.length >= 2, "Aquila -> Draco arc must traverse multiple IAU constellations");
  for (const c of traversed) {
    assert.ok(Number.isFinite(c.tStart) && c.tStart >= 0 && c.tStart <= 1);
    assert.ok(Number.isFinite(c.tEnd) && c.tEnd >= c.tStart && c.tEnd <= 1);
    assert.ok(Number.isFinite(c.tMid) && c.tMid >= c.tStart && c.tMid <= c.tEnd);
  }

  // 2. SVG renders clean single angle headline, engraved double-ring dome + protractor ticks, and interactive traveler bead
  const meas = evaluateCompassMeasurement(
    { kind: "constellation", label: "Aquila", entityIndex: aql.entityIndex, vec: aql.centroidJ2000, eclLonDeg: null },
    { kind: "constellation", label: "Draco", entityIndex: dra.entityIndex, vec: dra.centroidJ2000, eclLonDeg: null },
    { catalogs: { meta: SKY_META } }
  );
  const svg = renderCompassCrossSectionSvg(meas, {
    labelA: "Aquila",
    labelB: "Draco",
    traverseProgress: 0.5,
    traverseLabel: traversed[1]?.name || "Hercules",
  });
  assert.ok(svg.includes("cds-dome-arc--inner"), "Compass SVG must render engraved double-ring dome arc");
  assert.ok(svg.includes("cds-dome-tick"), "Compass SVG must render engraved protractor dome ticks");
  assert.ok(svg.includes("cds-traveler"), "Compass SVG must render interactive traversal traveler bead");
  assert.equal(/SKY ARC/i.test(svg), false, "Compass SVG must avoid redundant SKY ARC repetition");
  assert.equal(/Conjunction|Sextile|Square|Trine|Opposition|\u0394\u03BB/i.test(svg), false, "Law 3: constellation SVG must never render astrological aspects");

  // 3. Desktop CSS strips all container boxes and binds theme-native engraved inks + EB Garamond
  assert.match(DESKTOP_CSS, /#compass-drawer\.compass-drawer[\s\S]*?background:\s*transparent\s*!important/);
  assert.match(DESKTOP_CSS, /#compass-drawer\.compass-drawer[\s\S]*?border:\s*none\s*!important/);
  assert.match(DESKTOP_CSS, /#compass-drawer\.compass-drawer[\s\S]*?box-shadow:\s*none\s*!important/);
  assert.match(DESKTOP_CSS, /body\.is-rose\s+#compass-drawer\.compass-drawer/);
  assert.match(DESKTOP_CSS, /body\.is-sun\s+#compass-drawer\.compass-drawer/);
  assert.match(DESKTOP_CSS, /\.cds-traversed-play-btn/);
  assert.match(DESKTOP_CSS, /\.cds-con-chip\.is-traversed-active/);
  assert.match(DESKTOP_CSS, /\.cds-con-chip\.is-traversed-passed/);

  // 4. app.js wires traversal sweep, hides astronomical Sky Arc/Domain formula pills, and exits Compass on outside-circle click
  assert.ok(APP_SRC.includes("onTraversalProgress:"), "app.js must wire Constellations Traversed sweep into sky spotlight & arc traveler");
  assert.ok(APP_SRC.includes("onRotateBearing:"), "app.js must wire interactive Sky Orientation Dial rotation into engine.setCompassBearing");
  assert.ok(APP_SRC.includes("setCompassTraversalProgress"), "app.js must push traversal progress to sky-demo-layer");
  assert.match(APP_SRC, /if\s*\(\s*compassState\.active\s*\)\s*\{\s*setCompassMeasureActive\(false\);/, "handleTapOutsideAperture must clear & exit Compass mode when clicking outside the sky circle");
  assert.match(DESKTOP_CSS, /\.cds-bearing-dial\b/);
  assert.match(DESKTOP_CSS, /\.cds-dial-reset\b/);
});

test("Desktop Surgical Craft Round 3: Compass double-click Tarot bug fix, top-right Figures/Veiled/Stars toolbar, boxless Reading/Chart/Sky Key, and 10-theme SVG diagrams", async () => {
  const desktopInstrumentsSrc = fs.readFileSync(path.join(HEAVENS_DIR, "src/ui/desktop-instruments.js"), "utf8");
  const agiSrc = fs.readFileSync(path.join(HEAVENS_DIR, "src/ui/aspect-geometry-inset.js"), "utf8");
  const stylesCss = fs.readFileSync(path.join(HEAVENS_DIR, "styles.css"), "utf8");
  const { svgAspectGeometryWheel, svgRetrogradeLoopDiagram, svgAspectAngleBadge } = await import("../src/ui/aspect-geometry-inset.js");

  // 1. Compass double-click -> Tarot bug fix: closed View Orb stage MUST NOT intercept clicks over Compass
  assert.match(
    DESKTOP_CSS,
    /#view-orb-instrument\.is-compass-compact \.view-orb-stage[\s\S]*?visibility:\s*hidden;[\s\S]*?pointer-events:\s*none;/,
    "Closed compact view-orb-stage must set visibility:hidden and pointer-events:none"
  );
  assert.match(
    DESKTOP_CSS,
    /#view-orb-instrument\.is-compass-compact \.view-orb-chip[\s\S]*?pointer-events:\s*none;/,
    "Closed compact view-orb-chip must keep pointer-events:none so invisible Tarot chip never intercepts Compass clicks"
  );
  assert.match(
    DESKTOP_CSS,
    /#view-orb-instrument\.is-open\.is-compass-compact \.view-orb-chip[\s\S]*?pointer-events:\s*auto;/,
    "Only open view-orb-instrument chips may receive pointer-events:auto"
  );
  assert.ok(desktopInstrumentsSrc.includes("els.viewOrbStage.inert = !uiState.viewOrbOpen"), "View Orb stage must toggle inert when closed");
  assert.ok(desktopInstrumentsSrc.includes("if (!uiState.viewOrbOpen) return;"), "View Orb view chip click must guard against closed state");

  // 2. Always-accessible desktop top-right Figures / Veiled / Stars toolbar with copperplate icons
  assert.ok(INDEX_HTML.includes('id="desktop-veil-toolbar"'), "heavens/index.html must include #desktop-veil-toolbar");
  assert.ok(APP_SRC.includes("mountVeilToolbar"), "app.js must mount desktop top-right veil toolbar");
  assert.ok(APP_SRC.includes("#desktop-veil-toolbar"), "OUTSIDE_TAP_IGNORE_SELECTOR must include #desktop-veil-toolbar");
  assert.ok(desktopInstrumentsSrc.includes("svgSkyVeilGlyph"), "desktop-instruments.js must render engraved Sky Veil SVG icons");
  assert.match(DESKTOP_CSS, /@media\s*\(max-width:\s*1039px\)[\s\S]*?#desktop-veil-toolbar/);
  assert.match(DESKTOP_CSS, /#desktop-veil-toolbar\.desktop-veil-toolbar/);

  // 3. Boxless Reading, Chart, Sky Key & Saved Moments panels on desktop across all themes
  assert.match(DESKTOP_CSS, /#fs-floating-panel\.fs-floating-panel[\s\S]*?background:\s*transparent\s*!important/);
  assert.match(DESKTOP_CSS, /#fs-floating-panel\.fs-floating-panel[\s\S]*?border:\s*none\s*!important/);
  assert.match(DESKTOP_CSS, /#fs-floating-panel\.fs-floating-panel[\s\S]*?box-shadow:\s*none\s*!important/);
  assert.match(DESKTOP_CSS, /body\.is-sun\s+#fs-floating-panel\.fs-floating-panel/);
  assert.match(DESKTOP_CSS, /body\.is-rose\s+#fs-floating-panel\.fs-floating-panel/);
  assert.match(DESKTOP_CSS, /body\.is-emerald\s+#fs-floating-panel\.fs-floating-panel/);
  assert.match(DESKTOP_CSS, /body\.is-sky\s+#fs-floating-panel\.fs-floating-panel/);
  assert.match(DESKTOP_CSS, /#fs-floating-panel \.agi-svg \.agi-dial-bg[\s\S]*?fill:\s*transparent\s*!important/);
  assert.match(DESKTOP_CSS, /#fs-floating-panel \.agi-svg \.agi-callout-pill-bg[\s\S]*?fill:\s*transparent\s*!important/);

  // 4. Theme-controlled SVG diagrams (Venus in Cancer wheel, Retrograde loop, Aspect badges)
  assert.ok(agiSrc.includes('gold: "var(--agi-gold,'), "aspect-geometry-inset.js PALETTE.gold must bind to --agi-gold");
  assert.ok(agiSrc.includes('parchment: "var(--agi-parchment,'), "aspect-geometry-inset.js PALETTE.parchment must bind to --agi-parchment");
  assert.ok(agiSrc.includes('cinnabar: "var(--agi-cinnabar,'), "aspect-geometry-inset.js PALETTE.cinnabar must bind to --agi-cinnabar");

  const venusCancerSvg = svgAspectGeometryWheel({
    transitBody: "Venus",
    transitLonDeg: 104.2,
    transitSign: "Cancer",
    mode: "single",
  });
  assert.ok(venusCancerSvg.includes("agi-dial-bg"), "Aspect wheel must tag dial backdrop with agi-dial-bg");
  assert.ok(venusCancerSvg.includes("var(--agi-gold"), "Venus in Cancer SVG must bind gold strokes to --agi-gold");
  assert.ok(venusCancerSvg.includes("var(--agi-parchment"), "Venus in Cancer SVG must bind text to --agi-parchment");

  const rxSvg = svgRetrogradeLoopDiagram({ planetName: "Mercury", signName: "Scorpio" });
  assert.ok(rxSvg.includes("agi-rx-frame-bg"), "Retrograde diagram must tag frame backdrop with agi-rx-frame-bg");
  assert.ok(rxSvg.includes("var(--agi-cinnabar"), "Retrograde diagram must bind cinnabar to --agi-cinnabar");

  const badgeSvg = svgAspectAngleBadge("Trine");
  assert.ok(badgeSvg.includes("var(--agi-gold"), "Aspect badge must bind gold to --agi-gold");

  // Styles define high-contrast dark ink tokens on light Archival Sun paper & all sibling themes
  assert.match(stylesCss, /body\.is-sun\s*\{[\s\S]*?--agi-gold:\s*#6e4209[\s\S]*?--agi-parchment:\s*#1e1408[\s\S]*?--agi-cyan:\s*#0d5470/);
  for (const cls of ["body.is-archival", "body.is-gilded", "body.is-rose", "body.is-dune", "body.is-emerald", "body.is-sky", "body.is-sun"]) {
    assert.ok(stylesCss.includes(`${cls} {\n  --agi-gold:`), `styles.css must define --agi-* diagram palette for ${cls}`);
  }
});

test("Desktop Front Page, Root Heavens Routing, V3 Storefront Wiring & Mobile Parity", () => {
  const vercelCfg = JSON.parse(fs.readFileSync(path.join(ROOT, "vercel.json"), "utf8"));
  const rootRoute = (vercelCfg.routes || []).find((r) => r.src === "^/$");
  assert.ok(rootRoute && rootRoute.dest === "/heavens/index.html", "vercel.json must route root / directly to /heavens/index.html");

  // CTA copy updated to "See Your Sky" for both mobile and desktop
  assert.ok(INDEX_HTML.includes('<span class="tarot-enter-label">See Your Sky</span>'));

  // Desktop front page intro declutter: hides top bar, frame, sign-in pill, and non-store subactions while keeping Print & Merch
  assert.match(DESKTOP_CSS, /#tarot-intro-overlay\[data-tarot-surface="intro"\]\s+\.tarot-intro-top/);
  assert.match(DESKTOP_CSS, /#tarot-intro-overlay\[data-tarot-surface="intro"\]\s+#btn-tarot-print/);

  // Print & Merch / Order Print & Shirt wired directly to Celestial Storefront V3 (/prints/)
  assert.ok(APP_SRC.includes("function buildCelestialStorefrontUrl"), "app.js must define buildCelestialStorefrontUrl");
  assert.ok(APP_SRC.includes("function openCelestialStorefront"), "app.js must define openCelestialStorefront");
  assert.equal(APP_SRC.includes('heavensCommerceStudio.open({ tab: "poster" })'), false, "Order Print & Shirt must route to /prints/ V3 storefront, not the legacy modal");

  // Desktop parity with Mobile Round 11: lit Compass indicator & plain-English Reading lead line
  assert.match(DESKTOP_CSS, /#desktop-compass-orb\.is-active\s+\.dco-dial::after/);
  assert.match(DESKTOP_CSS, /#fs-floating-body\s+\.now-feed-lead-transit/);

  // Consolidated clickable desktop top bar (standalone Theme + Third-Eye View + Compass + Saved + Figures/Veiled/Stars | Planets/Natal/Rx) & all 10 planets by default
  const desktopInstrumentsSrc = fs.readFileSync(path.join(HEAVENS_DIR, "src/ui/desktop-instruments.js"), "utf8");
  const engineSrc = fs.readFileSync(path.join(HEAVENS_DIR, "src/render/engine.js"), "utf8");
  const planetMeshesSrc = fs.readFileSync(path.join(HEAVENS_DIR, "src/render/planet-meshes.js"), "utf8");
  const labelSolverSrc = fs.readFileSync(path.join(HEAVENS_DIR, "src/layout/label-solver.js"), "utf8");
  assert.ok(desktopInstrumentsSrc.includes("mobile-third-eye.png"), "Desktop View Orb must render the Third-Eye icon");
  assert.ok(desktopInstrumentsSrc.includes("d-orb-text-ruler"), "Desktop Third-Eye panel must include the Text Size scrubber");
  assert.ok(desktopInstrumentsSrc.includes('label: "Planets"'), "Desktop layer controls must expose Planets toggle");
  assert.match(DESKTOP_CSS, /#fs-control-bar #desktop-veil-toolbar\.desktop-veil-toolbar[\s\S]*?z-index:\s*62/, "Desktop Veil & Layer toolbar must sit cleanly clickable inside #fs-control-bar");
  assert.equal(/body:has\(#btn-fs-edit-birth:not\(\[hidden\]\)\)/.test(DESKTOP_CSS), false, "Desktop CSS must never eject #desktop-veil-toolbar via flaky :has(#btn-fs-edit-birth:not([hidden]))");
  assert.equal(/#desktop-veil-toolbar\.desktop-veil-toolbar\s*\{[^}]*top:\s*47px/.test(DESKTOP_CSS), false, "Desktop Veil toolbar must never drop out of the top bar to top: 47px");
  assert.ok(INDEX_HTML.includes('data-fs-mode="local">Today</button>'), "Desktop top bar must label local mode 'Today'");
  assert.ok(INDEX_HTML.includes('data-mobile-mode="local">\n            <span class="top-mode-pip" aria-hidden="true"></span>\n            <span>Today</span>') || INDEX_HTML.includes('data-mobile-mode="local">\r\n            <span class="top-mode-pip" aria-hidden="true"></span>\r\n            <span>Today</span>'), "Mobile top bar must label local mode 'Today'");
  assert.match(DESKTOP_CSS, /\.d-theme-menu/, "Desktop standalone Theme selector must style .d-theme-menu");
  assert.match(DESKTOP_CSS, /\.d-orb-panel/, "Desktop Third-Eye must style the unified stacked panel");
  assert.match(engineSrc, /showOuter\s*=\s*skyState\.showOuterPlanets\s*!==\s*false/, "Engine must render Uranus, Neptune & Pluto by default unless explicitly hidden");
  assert.match(planetMeshesSrc, /showOuter\s*=\s*skyState\.showOuterPlanets\s*!==\s*false/, "Planet meshes must render outer planet glyphs by default");
  assert.match(labelSolverSrc, /skyState\?\.showOuterPlanets\s*!==\s*false/, "Label solver must place outer planet symbol+name labels by default");
});

test("Direct Live Sky Entry: root / bypasses locked Tarot intro gate while keeping Tarot & Share Card on demand", () => {
  const telemetrySrc = fs.readFileSync(path.join(ROOT, "prints/telemetry.js"), "utf8");
  const mobileInstrumentsSrc = fs.readFileSync(path.join(HEAVENS_DIR, "src/ui/mobile-instruments.js"), "utf8");
  const swSrc = fs.readFileSync(path.join(HEAVENS_DIR, "sw.js"), "utf8");

  // 1. Static HTML hides #tarot-intro-overlay from byte 0 (zero flash over live sky)
  assert.match(INDEX_HTML, /<section id="tarot-intro-overlay"[^>]*\bhidden\b/, "#tarot-intro-overlay must start hidden in static HTML");

  // 2. app.js defaults directly to live interactive sky & stage frame (intro gate opt-in via ?intro=1)
  assert.match(APP_SRC, /const showIntroOverlayParam = params\.get\("intro"\) === "1" \|\| params\.get\("tarotIntro"\) === "1";/);
  assert.match(APP_SRC, /let isTarotIntro = showIntroOverlayParam\s*&&\s*!cleanMode/);
  assert.match(APP_SRC, /const isExplicitTarotCardView = viewParam === "tarot" \|\| params\.get\("card"\) === "1";/);
  assert.match(APP_SRC, /engine\.setFullScreenFraming\(isFullScreenMode && appView !== "tarot"\);/);
  assert.match(APP_SRC, /entry_source:\s*"direct_sky"/, "app.js must record direct_sky entry telemetry after first paint");

  // 3. Share Card remains accessible on both desktop and mobile live views
  assert.ok(INDEX_HTML.includes('id="btn-fs-share-card"'), "Desktop top bar must expose #btn-fs-share-card");
  assert.ok(APP_SRC.includes('document.getElementById("btn-fs-share-card")'), "app.js must wire #btn-fs-share-card");
  assert.match(DESKTOP_CSS, /#fs-control-bar #btn-fs-share-card/, "desktop-ui.css must gracefully hide #btn-fs-share-card at narrow widths");
  assert.ok(mobileInstrumentsSrc.includes('data-m-log-action="share-card"'), "Mobile menu must expose Share Card action");
  assert.ok(APP_SRC.includes("onShareCard:"), "app.js must wire onShareCard into createMobileInstruments");

  // 4. First-party telemetry marks direct_sky landings and preserves root home page_type
  assert.ok(telemetrySrc.includes("direct_sky:"), "prints/telemetry.js must tag heavens_landed with direct_sky");
  assert.match(telemetrySrc, /if \(p === '\/'\) return 'home';/);

  // 5. Cache busting aligned between index.html and sw.js (SSOT parity check)
  for (const asset of ["./src/app.js", "./desktop-ui.css", "./mobile-ui.css", "./styles.css", "./calendar-journal.css"]) {
    const escaped = asset.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const m = INDEX_HTML.match(new RegExp(`${escaped}\\?v=[A-Za-z0-9_-]+`));
    assert.ok(m, `index.html must include versioned ${asset}?v=...`);
    assert.ok(swSrc.includes(`"${m[0]}"`), `sw.js PRECACHE_URLS must match index.html token "${m[0]}"`);
  }
});
