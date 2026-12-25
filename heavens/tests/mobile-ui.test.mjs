import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  SAVED_MOMENTS_KEY,
  createMobileUndoStack,
  createMobileInstruments,
  formatLunarPhaseGlyph,
  computeHorizonCollarTickGeometry,
  loadSavedMoments,
  saveSkyMoment,
  deleteSavedMoment,
} from "../src/ui/mobile-instruments.js";
import { createCalendarJournalController } from "../src/ui/calendar-journal.js";
import { evaluateCompassMeasurement } from "../src/ephemeris/compass-engine.js";
import {
  MANUAL_HEADING_OFFSET_KEY,
  createSkySightSensors,
} from "../src/sky-sight/sensors.js";
import {
  TEXT_SCALE_STORAGE_KEY,
  TEXT_SCALE_PRESETS,
  clampTextScale,
  resolveTextScalePreset,
  createTextScaleController,
} from "../src/ui/text-scale.js";
import { computeUprightLabelAngleDeg, orientHorizonArcUpright } from "../src/layout/layout-renderer.js";
import { buildArcTextSpec } from "../src/layout/frame-geometry.js";
import { SOURCE_CITATIONS, OWNER_EBOOK_WISHLIST } from "../src/data/astro-citations.js";
import { extractTargetDetail } from "../src/ui/constellation-inspector.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HEAVENS_ROOT = path.resolve(__dirname, "..");

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(String(k), String(v)); },
    removeItem: (k) => { map.delete(String(k)); },
    clear: () => map.clear(),
  };
}

test("mobile-ui.css enforces strict viewport scoping with >= 1040px Desktop safety guard", () => {
  const css = fs.readFileSync(path.join(HEAVENS_ROOT, "mobile-ui.css"), "utf8");
  assert.match(css, /@media\s*\(\s*min-width:\s*1040px\s*\)/, "Expected Desktop >= 1040px safety guard");
  assert.match(css, /@media\s*\(\s*max-width:\s*1039px\s*\)/, "Expected Mobile <= 1039px scoped block");
  assert.match(css, /#mobile-view-orb[\s\S]*display:\s*none\s*!important/, "Mobile view orb must be hidden on Desktop");
  assert.match(css, /#mobile-compass-stage[\s\S]*display:\s*none\s*!important/, "Mobile compass stage must be hidden on Desktop");
  assert.match(css, /#compass-drawer\s*\{\s*display:\s*none\s*!important;\s*\}/, "Legacy screen-covering compass drawer must be suppressed on mobile");
  // Verify balanced braces
  let depth = 0;
  for (const ch of css) {
    if (ch === "{") depth += 1;
    else if (ch === "}") depth -= 1;
    assert.ok(depth >= 0, "Unbalanced closing brace in mobile-ui.css");
  }
  assert.equal(depth, 0, "Unbalanced braces in mobile-ui.css");
});

test("createMobileUndoStack supports 2-step+ undo, deduplication, and bounded history", () => {
  const stack = createMobileUndoStack({ maxSteps: 5 });
  assert.equal(stack.canUndo(), false);
  assert.equal(stack.size(), 0);

  // Initial seeded state (Archival) -> 0 undo steps yet
  stack.push({ presetId: "ASA_SMITH_1850", mode: "local", skyVeil: "figures", zoom: 1, bearingDeg: 0 });
  // Identical consecutive snapshot should deduplicate
  stack.push({ presetId: "ASA_SMITH_1850", mode: "local", skyVeil: "figures", zoom: 1, bearingDeg: 0 });
  assert.equal(stack.size(), 1);
  assert.equal(stack.canUndo(), false);

  // User switches to Rose, then Ahsoka -> 2 undo steps available!
  stack.push({ presetId: "ROSE_AMETHYST", mode: "local", skyVeil: "veiled", zoom: 1.5, bearingDeg: 35 });
  stack.push({ presetId: "AHSOKA_HOLO", mode: "birth", skyVeil: "stars", zoom: 2.0, bearingDeg: 90 });
  assert.equal(stack.size(), 3);
  assert.equal(stack.canUndo(), true);

  // Undo step 1 restores Rose
  const step1 = stack.undo();
  assert.equal(step1.presetId, "ROSE_AMETHYST");
  assert.equal(step1.zoom, 1.5);
  assert.equal(step1.bearingDeg, 35);

  // Undo step 2 restores initial Archival
  const step2 = stack.undo();
  assert.equal(step2.presetId, "ASA_SMITH_1850");
  assert.equal(stack.canUndo(), false);
  assert.equal(stack.undo(), null);
});

test("formatLunarPhaseGlyph obeys Law 2 null guards and renders accurate Moon phases", () => {
  for (const bad of [null, undefined, "", "  ", false, {}, [], NaN]) {
    const res = formatLunarPhaseGlyph(bad);
    assert.equal(res.illumPct, null, `Expected null illumPct for ${JSON.stringify(bad)}`);
    assert.equal(res.elongationDeg, null, `Expected null elongationDeg for ${JSON.stringify(bad)}`);
  }

  const newMoon = formatLunarPhaseGlyph(0);
  assert.equal(newMoon.label, "New Moon");
  assert.equal(newMoon.illumPct, 0);
  assert.ok(newMoon.svg.includes("<svg"));

  const firstQ = formatLunarPhaseGlyph(90);
  assert.equal(firstQ.label, "First Quarter");
  assert.ok(Math.abs(firstQ.illumPct - 50) <= 1);
  assert.equal(firstQ.waxing, true);

  const fullMoon = formatLunarPhaseGlyph(180);
  assert.equal(fullMoon.label, "Full Moon");
  assert.equal(fullMoon.illumPct, 100);

  const lastQ = formatLunarPhaseGlyph(270);
  assert.equal(lastQ.label, "Last Quarter");
  assert.ok(Math.abs(lastQ.illumPct - 50) <= 1);
  assert.equal(lastQ.waxing, false);
});

test("computeHorizonCollarTickGeometry preserves upright North Horizon & numerals across zoom and 0..360 twist", () => {
  // Law 2 null guard
  const invalid = computeHorizonCollarTickGeometry({ centerX: null, centerY: 400, radiusPx: 160 });
  assert.equal(invalid.valid, false);

  // Unzoomed & untwisted: inactive
  const resting = computeHorizonCollarTickGeometry({ centerX: 195, centerY: 420, radiusPx: 175, bearingDeg: 0, zoom: 1.0 });
  assert.equal(resting.valid, true);
  assert.equal(resting.isActive, false);

  // Zoomed in (> 1.005) -> active, NORTH HORIZON preserved
  const zoomed = computeHorizonCollarTickGeometry({ centerX: 195, centerY: 420, radiusPx: 175, bearingDeg: 0, zoom: 1.8 });
  assert.equal(zoomed.isActive, true);
  assert.equal(zoomed.isZoomed, true);
  const north = zoomed.cardinals.find((c) => c.azDeg === 0);
  assert.ok(north && /NORTH/i.test(north.label));
  assert.ok(zoomed.numerals.length >= 4, "Expected outer azimuth numerals while zoomed");

  // Twisted across full 360° sweep: EVERY label textAngleDeg stays upright inside [-90°, +90°]
  for (let bearing = 0; bearing < 360; bearing += 15) {
    const g = computeHorizonCollarTickGeometry({ centerX: 195, centerY: 420, radiusPx: 175, bearingDeg: bearing, zoom: 1.4 });
    assert.equal(g.valid, true);
    for (const c of g.cardinals) {
      assert.ok(c.textAngleDeg >= -90 && c.textAngleDeg <= 90, `Cardinal ${c.label} upside down (${c.textAngleDeg}°) at bearing ${bearing}°`);
    }
    for (const n of g.numerals) {
      assert.ok(n.textAngleDeg >= -90 && n.textAngleDeg <= 90, `Numeral ${n.label} upside down (${n.textAngleDeg}°) at bearing ${bearing}°`);
    }
  }
});

test("Saved Moments shares exact SAVED_MOMENTS_KEY with Desktop and persists cleanly", () => {
  assert.equal(SAVED_MOMENTS_KEY, "pathfindr.heavens.savedMoments.v1");
  const storage = createMemoryStorage();
  assert.deepEqual(loadSavedMoments(storage), []);

  const saved = saveSkyMoment({
    title: "Maui Dusk",
    mode: "local",
    presetId: "ROSE_AMETHYST",
    locationLabel: "Maui, Hawaiʻi",
    latDeg: 20.7984,
    lonDeg: -156.3319,
  }, storage);
  assert.ok(saved?.moment?.id, "Expected saved.moment object with id");
  assert.equal(saved.moment.title, "Maui Dusk");
  assert.equal(saved.moments.length, 1);

  const loaded = loadSavedMoments(storage);
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].presetId, "ROSE_AMETHYST");

  const afterDel = deleteSavedMoment(saved.moment.id, storage);
  assert.equal(afterDel.length, 0);
});

test("Brass Compass Law 3 domain separation holds for Hercules <-> Sextans via shared engine", () => {
  const skyMeta = JSON.parse(fs.readFileSync(path.join(HEAVENS_ROOT, "data/sky_meta.json"), "utf8"));
  const her = skyMeta.constellations.find((c) => c.iauCode === "Her");
  const sex = skyMeta.constellations.find((c) => c.iauCode === "Sex");
  const res = evaluateCompassMeasurement(
    { kind: "constellation", entityIndex: her.entityIndex, label: her.name, vec: her.centroidJ2000, eclLonDeg: null },
    { kind: "constellation", entityIndex: sex.entityIndex, label: sex.name, vec: sex.centroidJ2000, eclLonDeg: null },
    { catalogs: { meta: skyMeta, boundaries: skyMeta.boundaries } }
  );
  assert.equal(res.mode, "constellation_pair");
  assert.equal(res.eclDelta, null);
  assert.equal(res.aspectMatch, null);
  assert.ok(Math.abs(res.sepDeg - 102.87) < 0.2);
});

test("SkySight manual cardinal heading calibration enforces Law 2 null guards and locks South (180°)", () => {
  assert.equal(MANUAL_HEADING_OFFSET_KEY, "pathfindr.heavens.skysight.headingOffset.v1");
  const sensors = createSkySightSensors();

  // Law 2: null / blank / boolean / NaN never mutate or lock a bogus 0° calibration
  const before = sensors.getCalibrationState();
  assert.equal(before.hasManualLock, false);
  sensors.setManualHeadingOffsetDeg(null);
  sensors.setManualHeadingOffsetDeg("");
  sensors.setManualHeadingOffsetDeg(false);
  sensors.setManualHeadingOffsetDeg(NaN);
  assert.equal(sensors.getCalibrationState().hasManualLock, false);

  // Simulate manual heading at 90° (East) using exact object signature, then calibrate "Face South & Lock" (180°)
  sensors.setManualOrientation({ azDeg: 90, altDeg: 25, headingDeg: 90 });
  assert.equal(Math.round(sensors.getOrientationState().azDeg), 90);
  const locked = sensors.calibrateToCardinal(180);
  assert.equal(locked.targetCardinalDeg, 180);
  assert.equal(Math.round(locked.calibratedHeadingDeg), 180);
  assert.equal(Math.round(locked.offsetDeg), 90, "Expected +90° offset when calibrating East (90°) -> South (180°)");
  assert.equal(Math.round(sensors.getCalibrationState().manualOffsetDeg), 90);
  assert.equal(sensors.getCalibrationState().hasManualLock, true);

  // Explicitly lock +42° offset and verify passing null/""/false/NaN NEVER coerces to 0!
  sensors.setManualHeadingOffsetDeg(42);
  assert.equal(Math.round(sensors.getCalibrationState().manualOffsetDeg), 42);
  sensors.setManualHeadingOffsetDeg(null);
  sensors.setManualHeadingOffsetDeg("");
  sensors.setManualHeadingOffsetDeg(false);
  sensors.setManualHeadingOffsetDeg(NaN);
  assert.equal(Math.round(sensors.getCalibrationState().manualOffsetDeg), 42);
  assert.equal(sensors.getCalibrationState().hasManualLock, true);

  sensors.clearManualHeadingOffset();
  assert.equal(sensors.getCalibrationState().hasManualLock, false);
});

test("Zero legacy techy 'Leda voice ready' copy and zero unguarded Law 2 Number() coercions in mobile-instruments.js", () => {
  const appSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/app.js"), "utf8");
  const obSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/ui/onboarding-tour.js"), "utf8");
  const mobSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/ui/mobile-instruments.js"), "utf8");

  assert.doesNotMatch(appSrc, /Leda voice ready/i, "Remove techy 'Leda voice ready' copy from app.js");
  assert.doesNotMatch(obSrc, /Leda voice ready/i, "Remove techy 'Leda voice ready' copy from onboarding-tour.js");
  assert.doesNotMatch(mobSrc, /Number\.isFinite\s*\(\s*Number\s*\(/, "Law 2 violation in mobile-instruments.js");
  assert.doesNotMatch(mobSrc, /Number\s*\([^)]*(?:eclLon|eclLat|raDeg|decDeg|orbDeg|angleDeg|latDeg|lonDeg|altDeg|azDeg|bearing|zoom)[^)]*\)\s*\|\|\s*0/, "Law 2 || 0 coercion in mobile-instruments.js");

  // QA Tier 3 P0-VETO-1 & P1-VETO-2 guardrails: real reading key prefixes & no redundant domain boilerplate
  assert.match(appSrc, /readingKey\.startsWith\("placement:"\)/, "Expected real placement: reading key guard in app.js");
  assert.match(appSrc, /readingKey\.startsWith\("aspect:"\)/, "Expected real aspect: reading key guard in app.js");
  assert.match(appSrc, /readingKey\.startsWith\("rx:"\)/, "Expected real rx: reading key guard in app.js");
  assert.match(appSrc, /meta\?\.kind === "natal_placement"/, "Expected natal_placement kind check for isNatalFocus");
  assert.doesNotMatch(appSrc, /subtitle:\s*isNatalFocus\s*\?\s*"Your Birth Chart Placement"/, "Do not pass redundant domain boilerplate into subtitle");
  assert.doesNotMatch(appSrc, /"IAU Constellation · Astronomy"/, "Do not duplicate Astronomy suffix via subtitle");
});

test("computeUprightLabelAngleDeg keeps horizontal labels upright and flips inverted tangent labels across 0..360 deg", () => {
  // Law 2: null / NaN / empty bearing returns base angle unchanged (never coerces)
  assert.equal(computeUprightLabelAngleDeg(12, null), 12);
  assert.equal(computeUprightLabelAngleDeg(12, ""), 12);
  assert.equal(computeUprightLabelAngleDeg(12, NaN), 12);
  assert.equal(computeUprightLabelAngleDeg(null, 90), 90);
  assert.equal(computeUprightLabelAngleDeg(null, null), 0);

  // Horizontal labels (followTangent = false): counter-rotate with +bearing so screen orientation stays 0 deg upright!
  for (const bearing of [0, 45, 90, 135, 180, 225, 270, 315, 359]) {
    const out = computeUprightLabelAngleDeg(0, bearing, { followTangent: false });
    const screenRel = ((((out - bearing) % 360) + 540) % 360) - 180;
    assert.ok(Math.abs(screenRel) < 1e-6, `Horizontal label at bearing=${bearing}° must stay 0° on screen (got ${screenRel}°)`);
  }

  // Curve/line-following tangent labels (followTangent = true): stay aligned to curve and flip +180° if upside-down on screen
  for (const base of [-60, 0, 30, 85]) {
    for (const bearing of [0, 45, 120, 180, 240, 310]) {
      const out = computeUprightLabelAngleDeg(base, bearing, { followTangent: true });
      const screenRel = ((((out - bearing) % 360) + 540) % 360) - 180;
      assert.ok(
        screenRel >= -90.001 && screenRel <= 90.001,
        `Tangent label base=${base}° bearing=${bearing}° must stay readable in [-90,90] (got ${screenRel}°)`
      );
    }
  }
});

test("Shared Text-Scale Engine obeys Law 2 null guards, clamps [0.85, 1.60], and steps smoothly up to 1.50x Max", () => {
  assert.equal(TEXT_SCALE_STORAGE_KEY, "pathfindr.heavens.textScale.v1");
  assert.ok(Array.isArray(TEXT_SCALE_PRESETS) && TEXT_SCALE_PRESETS.length >= 5);

  // Law 2: null / empty / boolean / NaN never coerce to 0
  assert.equal(clampTextScale(null), null);
  assert.equal(clampTextScale(""), null);
  assert.equal(clampTextScale(false), null);
  assert.equal(clampTextScale(NaN), null);
  assert.equal(clampTextScale(0.2), 0.85);
  assert.equal(clampTextScale(3.5), 1.6);

  const storage = createMemoryStorage();
  const cssVars = new Map();
  const rootEl = { style: { setProperty: (k, v) => cssVars.set(k, v) } };
  const bodyAttrs = new Map();
  const bodyEl = { dataset: {}, setAttribute: (k, v) => bodyAttrs.set(k, v) };

  const ctrl = createTextScaleController({ storage, rootEl, bodyEl });
  assert.equal(ctrl.getScale(), 1.0);
  ctrl.setScale(null);
  ctrl.setScale("");
  assert.equal(ctrl.getScale(), 1.0, "Invalid setScale must not corrupt current scale");

  ctrl.stepUp();
  assert.equal(ctrl.getScale(), 1.15);
  ctrl.stepUp();
  assert.equal(ctrl.getScale(), 1.32);
  ctrl.stepUp();
  assert.equal(ctrl.getScale(), 1.5);
  assert.equal(resolveTextScalePreset(1.5).id, "max");
  assert.equal(cssVars.get("--heavens-text-scale"), "1.5");

  ctrl.stepDown();
  assert.equal(ctrl.getScale(), 1.32);
  ctrl.reset();
  assert.equal(ctrl.getScale(), 1.0);
});

test("Phase 2 Magical Chalkboard CSS & HTML wire zero-clip guards, Tarot border removal, EB Garamond, and Sources lineage", () => {
  const css = fs.readFileSync(path.join(HEAVENS_ROOT, "mobile-ui.css"), "utf8");
  const html = fs.readFileSync(path.join(HEAVENS_ROOT, "index.html"), "utf8");
  const appSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/app.js"), "utf8");

  assert.match(css, /\.tarot-card-hairline-frame[\s\S]*?\{\s*display:\s*none\s*!important/, "Mobile must hide mismatched outer tarot-card-hairline-frame");
  assert.match(css, /@keyframes\s+mChalkTwinkleIn/, "Expected chalkboard ink-in twinkle animation");
  assert.match(css, /--m-zero-clip-max-h/, "Expected self-enforcing zero-clip height variable in mobile-ui.css");
  assert.match(css, /#btn-mobile-dock-glyph[\s\S]*display:\s*none\s*!important/, "Collapsible dock sigil must be hidden on Desktop");
  assert.match(css, /#mobile-edge-timeline[\s\S]*display:\s*none\s*!important/, "Vertical edge timeline must be hidden on Desktop");
  assert.match(css, /#mobile-sources-drawer[\s\S]*display:\s*none\s*!important/, "Sources drawer must be hidden on Desktop");

  assert.match(html, /id="btn-mobile-dock-glyph"/, "Expected collapsible dock sigil button in index.html");
  assert.match(html, /id="mobile-edge-timeline"/, "Expected vertical edge timeline rail in index.html");
  assert.match(html, /id="mobile-sources-drawer"/, "Expected Sources & Lineage drawer in index.html");
  assert.match(html, /id="btn-mobile-text-dec"/, "Expected mobile A- text scale button in index.html");
  assert.match(html, /id="btn-mobile-text-inc"/, "Expected mobile A+ text scale button in index.html");

  assert.match(appSrc, /computeMobileZeroClipHeightPx/, "Expected dynamic zero-clip height cap in app.js");
  assert.match(appSrc, /createTextScaleController/, "Expected shared text scale controller in app.js");
  assert.ok(Object.keys(SOURCE_CITATIONS).length >= 12, "Expected classical & astronomical citations catalog");
  assert.ok(OWNER_EBOOK_WISHLIST.length >= 6, "Expected owner study library wishlist");
});

test("orientHorizonArcUpright preserves authentic word spacing on NORTH HORIZON at 135 deg rotation", () => {
  const northArc = buildArcTextSpec({
    id: "horizon_north",
    text: "NORTH HORIZON",
    centerXM: 0,
    centerYM: 0,
    radiusM: 0.175,
    midAngleDeg: 90,
    sizeMm: 2.0,
    tracking: 0.18,
    clockwise: true,
  });
  const flipped = orientHorizonArcUpright(northArc, 135);
  assert.equal(flipped.clockwise, false, "NORTH HORIZON at 135° bearing must flip clockwise to stay right-side-up");
  assert.equal(flipped.chars.length, 12, "NORTH HORIZON has 12 non-space glyphs");
  // Check Euclidean gap between 'H' (idx 4, end of NORTH) and 'H' (idx 5, start of HORIZON)
  // vs intra-word gap between 'O' (idx 6) and 'R' (idx 7) — word space MUST stay between NORTH and HORIZON!
  const gapWord = Math.hypot(
    flipped.chars[5].xM - flipped.chars[4].xM,
    flipped.chars[5].yM - flipped.chars[4].yM
  );
  const gapIntra = Math.hypot(
    flipped.chars[7].xM - flipped.chars[6].xM,
    flipped.chars[7].yM - flipped.chars[6].yM
  );
  assert.ok(
    gapWord > gapIntra * 1.45,
    `Word gap between NORTH and HORIZON (${gapWord.toFixed(5)}) must stay clearly wider than intra-word gap (${gapIntra.toFixed(5)})`
  );
  // Also verify mobile-instruments.js maps TEXT_SCALE_PRESETS via .value (not .scale)
  const mobSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/ui/mobile-instruments.js"), "utf8");
  assert.match(mobSrc, /TEXT_SCALE_PRESETS\.map\(\(p\)\s*=>\s*p\.value\)/, "mobile-instruments.js must map TEXT_SCALE_PRESETS via p.value");
});

test("Mobile Round 4: locked full-size sky circle, boxless 10-theme chalkboard, always-visible stage/planet bar, scrubbable side timeline, constellation tap readout, readings-engine wiring, and First Sky guide in index.html", () => {
  const css = fs.readFileSync(path.join(HEAVENS_ROOT, "mobile-ui.css"), "utf8");
  const html = fs.readFileSync(path.join(HEAVENS_ROOT, "index.html"), "utf8");
  const appSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/app.js"), "utf8");
  const mobSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/ui/mobile-instruments.js"), "utf8");
  const engSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/render/engine.js"), "utf8");
  const marginsSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/ui/stearns-margins.js"), "utf8");

  // 1. Mobile circle NEVER shrinks or lifts when panels/compass open
  assert.equal(
    /engine\.setMobileSheetFraming\?\.\(\s*true/.test(appSrc),
    false,
    "app.js must NEVER invoke setMobileSheetFraming(true) so the mobile sky circle stays full-size & centered"
  );

  // 2. Boxless 10-theme --cmp-* chalkboard Compass & Sheet styling
  assert.match(css, /body\.is-sun[\s\S]*--cmp-ink:\s*#22170a/, "mobile-ui.css must define light Sun --cmp-* ink tokens");
  assert.match(css, /#mobile-compass-stage\.mobile-compass-stage[\s\S]*background:\s*transparent\s*!important/, "Mobile compass must be boxless directly on the board");
  assert.match(css, /#mobile-sheet\.mobile-sheet[\s\S]*background:\s*transparent\s*!important/, "Mobile reading/chart sheet must be boxless directly on the board");

  // 3. Always-visible chalkboard View Stages + Overhead & Natal Planet key bar
  assert.match(html, /id="mobile-chalk-stage-bar"/, "index.html must include #mobile-chalk-stage-bar");
  assert.match(css, /#mobile-chalk-stage-bar[\s\S]*display:\s*none\s*!important/, "Desktop safety guard must hide #mobile-chalk-stage-bar");
  assert.match(mobSrc, /function mountStageBar/, "mobile-instruments.js must expose mountStageBar");
  assert.match(appSrc, /mobileInstruments\.mountStageBar/, "app.js must mount #mobile-chalk-stage-bar");

  // 4. Directly scrubbable vertical edge timeline on mobile
  assert.match(css, /#mobile-edge-timeline\.mobile-edge-timeline[\s\S]*touch-action:\s*none/, "Side timeline rail must set touch-action: none for direct touch scrubbing");
  assert.match(mobSrc, /applyEdgeScrubFraction/, "mobile-instruments.js must support direct vertical drag scrubbing on #mobile-edge-timeline");

  // 5. Free-explore constellation tap (e.g. Andromeda) resolves IAU polygon & opens chalkboard underneath
  assert.match(engSrc, /findIauConstellationForJ2000Vec/, "engine.js must include exact IAU boundary fallback for free-explore constellation taps");
  assert.equal(
    /if\s*\(\s*body\s*&&\s*atlasStack\.includes\(hit\.entityIndex\)\s*\)/.test(appSrc),
    false,
    "app.js must open chalkboard readout for constellations (like Andromeda) too, not only planets"
  );

  // 6. Deterministic readings-engine.js wired into Natal Climate & Mobile Aspects + Constellation live Alt/Az
  assert.match(marginsSrc, /const mhClimate = getMultiHorizonReading/, "Natal Chart Climate must use deterministic readings-engine.js");
  assert.match(marginsSrc, /const mhAspects = currentMode === "birth"[\s\S]*getMultiHorizonReading/, "Mobile Aspects pane must use deterministic readings-engine.js");
  assert.match(marginsSrc, /projectJ2000ToLiveAltAz\(conVec/, "Constellation readout must report live astronomical Alt/Az");

  // 7. New Onboarding Intro & First Sky Interactive Guide promoted to production index.html
  assert.match(html, /window\.__HEAVENS_ENTRY_MODE__\s*=\s*"first_sky"/, "index.html must activate First Sky interactive guide");
  assert.match(html, /first-sky-guide\.css/, "index.html must load first-sky-guide.css");
  assert.match(html, /id="guided-interactive-bar"/, "index.html must include #guided-interactive-bar");
  assert.match(html, /id="guided-personalize-date"/, "index.html must include #guided-personalize-date");

  // 8. All 10 themes synced cleanly (including Cosmic Rose & Cosmic Emerald) + Desktop veil toolbar Overhead/Natal parity
  const deskSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/ui/desktop-instruments.js"), "utf8");
  assert.match(appSrc, /is-cosmic-rose.*COSMIC_ROSE/, "app.js must toggle is-cosmic-rose for COSMIC_ROSE preset");
  assert.match(appSrc, /is-cosmic-emerald.*COSMIC_EMERALD/, "app.js must toggle is-cosmic-emerald for COSMIC_EMERALD preset");
  assert.match(deskSrc, /key:\s*"tonight"[\s\S]*label:\s*"Planets"/, "Desktop veil toolbar must expose always-visible Planets key toggle");
  assert.match(deskSrc, /key:\s*"birth"[\s\S]*label:\s*"Natal"/, "Desktop veil toolbar must expose always-visible Natal Planets key toggle");
  assert.match(deskSrc, /dvt-btn--layer dvt-btn--\$\{layer\.key\}/, "Desktop veil toolbar must bind layer key styling classes");
});

test("Law 3 Behavioral Guard: extractTargetDetail keeps zodiac IAU constellations strictly astronomical (zero tropical natalLine or signMeta bleed)", () => {
  const mockCatalogs = {
    constellationByEntity: new Map([
      [201, { entityIndex: 201, iauCode: "Tau", name: "Taurus", centroid: [0.35, 0.88, 0.31] }],
      [202, { entityIndex: 202, iauCode: "And", name: "Andromeda", centroid: [0.78, 0.14, 0.61] }],
    ]),
    stars: { count: 0, positions: new Float32Array(0), mags: new Float32Array(0), bvs: new Float32Array(0), conEntityIdx: new Int32Array(0) },
    namedStarByIndex: new Map(),
    asterisms: { segmentCount: 0, positions: new Float32Array(0), entityIdx: new Int32Array(0) },
    engravings: { polylines: [] },
  };
  const mockNatalChart = {
    placements: [
      { key: "Sun", name: "Sun", sign: "Taurus", degInSign: 14.2, formatted: "14°12' Taurus", house: 10 },
    ],
  };
  const tauDetail = extractTargetDetail(201, mockCatalogs, { skyMatrix: null }, mockNatalChart);
  assert.ok(tauDetail, "Expected Taurus constellation detail");
  assert.equal(tauDetail.kind, "constellation");
  assert.equal(tauDetail.natalLine, "", "IAU constellation Taurus must NEVER carry tropical natalLine placements (Law 3)");
  assert.equal(tauDetail.signMeta, null, "IAU constellation Taurus must NEVER carry tropical zodiac signMeta (Law 3)");
  assert.match(tauDetail.kicker, /IAU Constellation\s+·\s+Tau/);

  const andDetail = extractTargetDetail(202, mockCatalogs, { skyMatrix: null }, mockNatalChart);
  assert.ok(andDetail, "Expected Andromeda constellation detail");
  assert.equal(andDetail.shortTitle, "Andromeda");
  assert.equal(andDetail.natalLine, "");
  assert.equal(andDetail.signMeta, null);
});

test("Mobile Round 5: Zero-clip View Orb, Horizontal Scrubber w/ Location+Time, Tappable Moon, Condensed Aa Dial, and Sky Key Inline Compass + Search", () => {
  const css = fs.readFileSync(path.join(HEAVENS_ROOT, "mobile-ui.css"), "utf8");
  const html = fs.readFileSync(path.join(HEAVENS_ROOT, "index.html"), "utf8");
  const appSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/app.js"), "utf8");
  const mobSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/ui/mobile-instruments.js"), "utf8");

  // 1. Desktop safety guard hides all new mobile-only controls >= 1040px
  assert.match(css, /#btn-mobile-text-dial[\s\S]*display:\s*none\s*!important/, "Desktop safety guard must hide #btn-mobile-text-dial");
  assert.match(css, /#mobile-text-dial-bar[\s\S]*display:\s*none\s*!important/, "Desktop safety guard must hide #mobile-text-dial-bar");
  assert.match(css, /#mobile-sheet-compass-bar[\s\S]*display:\s*none\s*!important/, "Desktop safety guard must hide #mobile-sheet-compass-bar");
  assert.match(css, /#mobile-skykey-search-bar[\s\S]*display:\s*none\s*!important/, "Desktop safety guard must hide #mobile-skykey-search-bar");

  // 2. Zero-clip View Orb dynamically respects aperture disc top and fades horizontal timeline while open
  assert.match(mobSrc, /--m-nest-max-h/, "View Orb must dynamically clamp nest height above the sky map");
  assert.match(css, /body\.is-mobile-orb-open[\s\S]*#mobile-edge-timeline/, "Open View Orb must fade horizontal scrubber behind it");

  // 3. Horizontal always-on scrubber integrates Location & Date/Time cleanly under Stage Bar
  assert.match(html, /<div id="mobile-edge-timeline"/, "Horizontal scrubber container should be a valid non-button region");
  assert.match(mobSrc, /m-edge-meta-bar/, "Horizontal scrubber must integrate Location and Date/Time bar");
  assert.match(mobSrc, /fracFromClientX/, "Horizontal scrubber must scrub horizontally via clientX");

  // 4. Tappable Moon chip right beside Tonight's Sky / time
  assert.match(mobSrc, /data-m-top-action="locate-moon"/, "Moon chip in top readout must be tappable to locate Moon");
  assert.match(appSrc, /onLocateMoon:\s*\(\)\s*=>/, "app.js must wire onLocateMoon handler");

  // 5. Condensed Aa tactile horizontal scroll/drag Text-Size Dial
  assert.match(mobSrc, /btn-mobile-text-dial/, "mobile-instruments.js must mount condensed Aa dial button");
  assert.match(mobSrc, /mobile-text-dial-bar/, "mobile-instruments.js must mount horizontal text-size dial bar");
  assert.match(appSrc, /onChangeTextScale:\s*\(scale\)\s*=>/, "app.js must persist continuous text-scale dial changes");

  // 6. Sky Key keeps open when Brass Compass activates + exposes inline Compass bar & Search
  assert.match(appSrc, /supportsInlineCompass\s*=\s*panelId === "skykey" \|\| panelId === "chart"/, "openMobileSheet must allow inline Compass on Sky Key & Chart");
  assert.match(css, /body\.has-mobile-sheet\.is-mobile-compass-open #mobile-compass-stage\s*\{\s*display:\s*none\s*!important;\s*\}/, "Inline sheet Compass bar must suppress duplicate bottom compass stage");
  assert.match(mobSrc, /mobile-sheet-compass-bar/, "mobile-instruments.js must mount inline sheet compass bar");
  assert.match(mobSrc, /mobile-skykey-search-bar/, "mobile-instruments.js must mount integrated Sky Key search bar");
  assert.match(appSrc, /onQuerySkyKeySearch:\s*\(query\)\s*=>/, "app.js must wire Sky Key search query");
  assert.match(appSrc, /onPickSkyKeySearchResult:\s*\(item/, "app.js must wire Sky Key search selection for locate & Compass");
});

test("Mobile Round 6: Third-Eye View icon, Phase-named Top Moon, Focus Whisper under Timeline, Inline Aa Dial, Scroll-hide Reading, Dynamic Map Scaling Drag, Moving Arc Tags, Geo Prompt, and Chart Compass Canvas Fix", () => {
  const css = fs.readFileSync(path.join(HEAVENS_ROOT, "mobile-ui.css"), "utf8");
  const html = fs.readFileSync(path.join(HEAVENS_ROOT, "index.html"), "utf8");
  const appSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/app.js"), "utf8");
  const mobSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/ui/mobile-instruments.js"), "utf8");
  const engSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/render/engine.js"), "utf8");

  // 1. Third-Eye icon asset exists and is mounted on View Orb hub
  assert.ok(fs.existsSync(path.join(HEAVENS_ROOT, "assets/icons/mobile-third-eye.png")), "Third-Eye PNG asset must exist");
  assert.match(mobSrc, /mobile-third-eye\.png/, "Mobile View Orb must use Nano Banana Third-Eye icon");

  // 2. Desktop safety guard hides focus whisper, arc tags, and geo prompt >= 1040px
  assert.match(css, /#mobile-focus-whisper[\s\S]*display:\s*none\s*!important/, "Desktop safety guard must hide #mobile-focus-whisper");
  assert.match(css, /#mobile-arc-tags[\s\S]*display:\s*none\s*!important/, "Desktop safety guard must hide #mobile-arc-tags");
  assert.match(css, /#mobile-geo-prompt[\s\S]*display:\s*none\s*!important/, "Desktop safety guard must hide #mobile-geo-prompt");

  // 3. Focus/Compass whisper moves beneath timeline, keeping top bar calm with lunar phase name
  assert.match(html, /id="mobile-focus-whisper"/, "index.html must include #mobile-focus-whisper");
  assert.match(mobSrc, /function renderFocusWhisper/, "mobile-instruments.js must render Focus Whisper below timeline");
  assert.match(mobSrc, /phaseName, pctText, signText/, "Top Moon readout must include lunar phase name (Waxing/Waning)");

  // 4. Copy & per-sheet Aa buttons are hidden on mobile sheets (Text Size now lives in View Options Orb)
  assert.match(mobSrc, /m-orb-text-ruler/, "Text-size scrubber must be mounted inside the mobile View Options Orb");
  assert.match(css, /#btn-mobile-sheet-copy,[\s\S]*#btn-mobile-text-dial,[\s\S]*display:\s*none\s*!important;/, "Copy and per-sheet Aa buttons must be hidden on mobile sheet headers");

  // 5. Reading scroll-to-collapse chrome & dynamic map-scaling sheet drag
  assert.match(mobSrc, /is-reading-scrolled/, "Reading body scroll must collapse header chrome for extra prose space");
  assert.match(engSrc, /function setMobileSheetDynamicFrame/, "engine.js must expose continuous dynamic mobile sheet map scaling");
  assert.match(appSrc, /syncMobileDynamicMapScale/, "app.js must scale sky map dynamically when pulling sheet up");

  // 6. First-time geolocation prompt + Chart canvas bug fix
  assert.match(mobSrc, /GEO_PROMPT_STORAGE_KEY/, "mobile-instruments.js must expose first-time geo prompt");
  assert.match(appSrc, /onRequestGeolocation/, "app.js must wire browser geolocation + reverse geocoding");
  assert.match(appSrc, /stMiniInsetPlateEl\.hidden = true/, "Mobile Chart sheet must keep deep-sky inset canvas parked out of Chart");
});

test("Mobile Round 7: 8m stage backdrop (zero black bar), Arcs off default stage bar, Text Size in View Orb with full sheet scaling, drag-up stays put, and post-intro Geo Prompt", () => {
  const css = fs.readFileSync(path.join(HEAVENS_ROOT, "mobile-ui.css"), "utf8");
  const appSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/app.js"), "utf8");
  const mobSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/ui/mobile-instruments.js"), "utf8");
  const paperSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/render/shaders/paper.glsl.js"), "utf8");

  // 1. Wide 8m x 8m stage backdrop eliminates black bar under dynamically scaled mini-map
  assert.match(paperSrc, /new THREE\.PlaneGeometry\(8\.0,\s*8\.0,\s*2,\s*2\)/, "buildStageBackdropMesh must span 8m x 8m to prevent black bar on expanded mobile sheets");

  // 2. Arcs removed from desktop & mobile layer controls and off by default
  assert.match(appSrc, /let showAspectBeams = false;/, "Ambient aspect beams must default off across desktop and mobile");
  assert.doesNotMatch(mobSrc, /const stageLayers = \[[\s\S]*?key:\s*"arcs"/, "Mobile stage bar must not show Arcs toggle");
  assert.doesNotMatch(mobSrc, /ORBITAL_LAYER_ITEMS[\s\S]*key:\s*"arcs"/, "Mobile orbital layer items must remove Arcs toggle");
  assert.match(mobSrc, /ORBITAL_LAYER_ITEMS[\s\S]*key:\s*"tonight"[\s\S]*label:\s*"Planets"/, "Mobile orbital layer items must expose Planets toggle");

  // 3. Dragged height captured BEFORE removing `is-dragging` so sheet stays where user lifts finger
  assert.match(appSrc, /const curH = moved \? lastDraggedH : mobileSheetEl\.getBoundingClientRect\(\)\.height;\s*mobileSheetEl\.classList\.remove\("is-dragging"\);/, "endDrag must capture lastDraggedH before removing is-dragging");

  // 4. Comprehensive typography scaling rules for Aspects, Chart & Sky Key
  assert.match(css, /#mobile-sheet-body \.st-transit-detail/, "Aspects descriptions must scale with --heavens-text-scale");
  assert.match(css, /#mobile-sheet-body \.natal-triad-angle-name/, "Chart Sun/Moon/Rising side labels must scale with --heavens-text-scale");
  assert.match(css, /#mobile-sheet-body \.ephemeris-scope-note/, "Sky Key subtext must scale with --heavens-text-scale");

  // 5. Post-Tarot-Intro geolocation prompt trigger
  assert.match(appSrc, /geoEntryObs\.observe\(document\.body/, "app.js must trigger mobile geo prompt after exiting Tarot Intro / onboarding");

  // 6. Legacy #studio-rail / .chronometer-bar is unconditionally suppressed outside Time panel on mobile,
  //    and consent prompt is deferred until personal info entry (zero cold-load popup)
  assert.match(css, /#stage > #studio-rail,[\s\S]*body:not\(\.is-fullscreen\) > \.stage > \.chronometer-bar[\s\S]*display:\s*none\s*!important/, "Legacy bottom chronometer timeline must never leak onto mobile Reading when not in fullscreen");
  assert.match(css, /body\.has-mobile-sheet #mobile-edge-timeline-panel[\s\S]*display:\s*none\s*!important/, "Secondary edge timeline popover must never overlap active mobile sheets");
  assert.match(appSrc, /const shouldAutoOnboard = !cleanMode && !isStudioRender && !isShopMode && !hasDuneDeepLink &&\s*\r?\n\s*shouldAutoLaunchOnboarding/, "First-time user guide must auto-launch cleanly on desktop, mobile web, and iOS while honoring ?qa=1 / ?benchmark=1 / ?onboarding=0 / returning-user suppression");

  // 7. Round 8: Planets label, zero-clip outer-corner zoom pill, compact sheet header (no Sources/inactive Compass),
  //    preserved expanded sheet height, Compass pull-up drag, and below-horizon readout routed to Focus Whisper
  assert.match(mobSrc, /key:\s*"tonight",\s*label:\s*"Planets"/, "Stage bar must label current overhead planets cleanly as Planets");
  assert.match(css, /#sky-zoom-pill\.sky-zoom-pill[\s\S]*right:\s*(?:10px|max\(10px,\s*var\(--m-safe-right\)\))\s*!important/, "Mobile zoom pill must sit in outer top-right corner outside the sky circle");
  assert.match(css, /#btn-mobile-sources,[\s\S]*#btn-mobile-sheet-compass:not\(\.is-active\)/, "Sheet header must hide Sources and inactive Compass text buttons on mobile");
  assert.match(appSrc, /function attachMobileCompassStageGestures/, "Standalone mobile Compass stage must support pull-up map scaling and pull-down dismiss");
  assert.match(appSrc, /belowHorizonText:\s*mobileBelowTxt/, "Below-horizon targets on mobile must route into zero-clip Focus Whisper instead of clipping the map");
});

test("Mobile Round 9: Enter-the-Sky declutter + bokeh backdrop, timed Veiled/Stars preview, always-visible dock w/o Time/Hide, matched Play/Pause SVGs, smooth auto-expand & stationary outer chalkboard", () => {
  const css = fs.readFileSync(path.join(HEAVENS_ROOT, "mobile-ui.css"), "utf8");
  const html = fs.readFileSync(path.join(HEAVENS_ROOT, "index.html"), "utf8");
  const appSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/app.js"), "utf8");
  const mobSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/ui/mobile-instruments.js"), "utf8");
  const engSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/render/engine.js"), "utf8");
  const paperSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/render/shaders/paper.glsl.js"), "utf8");

  // 1. Enter-the-Sky only (subactions hidden on mobile) + live blurred bokeh canvas backdrop
  assert.match(html, /id="mobile-tarot-bokeh-bg"/, "index.html must include #mobile-tarot-bokeh-bg canvas");
  assert.match(css, /#mobile-tarot-bokeh-bg[\s\S]*display:\s*none\s*!important/, "Desktop safety guard must hide #mobile-tarot-bokeh-bg");
  assert.match(css, /#tarot-intro-overlay \.tarot-intro-subactions[\s\S]*display:\s*none\s*!important/, "Mobile Tarot intro must hide subaction links (3D, Share, Guide, Print, Sky Sight)");
  assert.match(appSrc, /function renderMobileTarotBokehBackdrop/, "app.js must render live rotating bokeh starfield backdrop on mobile Tarot intro");

  // 2. Timed preview for locked Veiled & Stars sky views
  assert.match(appSrc, /function startLockedVeilPreview/, "app.js must provide timed preview for locked Veiled/Stars views with $3 unlock whisper");

  // 3. Always-visible bottom dock without collapse circle or redundant Time button
  assert.match(mobSrc, /dockCollapsed:\s*false/, "Mobile bottom dock must start expanded (always visible)");
  assert.match(css, /#mobile-glyph-dock \[data-dock-panel="time"\],[\s\S]*#btn-mobile-dock-glyph[\s\S]*display:\s*none\s*!important/, "Mobile must hide redundant Time dock tab and collapse circle trigger");

  // 4. Matched optical-size SVG Play/Pause icons
  assert.match(mobSrc, /class="m-edge-play-svg" viewBox="0 0 16 16" width="12" height="12"/, "Timeline Play and Pause must use matched-size inline SVGs");

  // 5. Smooth auto-expand sheet animation + focus-whisper reclamp + stationary outer chalkboard shader
  assert.match(appSrc, /function animateMobileSheetToHeight/, "app.js must smoothly animate mobile sheet opening with synced map scaling");
  assert.match(appSrc, /function reclampExpandedMobileSheet/, "app.js must re-clamp expanded sheet & mini-map when Focus Whisper toggles");
  assert.match(engSrc, /useLocalPaperSpace:\s*true/, "engine.js must lock exterior aperture mask paper grain to viewport coordinates during zoom/pan");
  assert.match(paperSrc, /const useLocalPaperSpace = !isSphereInstance && Boolean\(options\.useLocalPaperSpace\)/, "paper.glsl.js must support local screen-locked paper space");
});

test("Mobile Round 10: Outer-clipped Tarot bokeh (zero card dim), butter-smooth scrolling, persistent peek bar, shutter animation, Reading/Aspects context notes, interpolated timeline scrub, and simplified Compass copy", () => {
  const css = fs.readFileSync(path.join(HEAVENS_ROOT, "mobile-ui.css"), "utf8");
  const html = fs.readFileSync(path.join(HEAVENS_ROOT, "index.html"), "utf8");
  const appSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/app.js"), "utf8");
  const mobSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/ui/mobile-instruments.js"), "utf8");
  const marginsSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/ui/stearns-margins.js"), "utf8");

  // 1. Outer clip-path wrapper around bokeh canvas so blur never dims or bleeds onto 3D Tarot card
  assert.match(html, /id="mobile-tarot-bokeh-wrap"/, "index.html must wrap bokeh canvas in #mobile-tarot-bokeh-wrap");
  assert.match(css, /#mobile-tarot-bokeh-wrap[\s\S]*display:\s*none\s*!important/, "Desktop safety guard must hide #mobile-tarot-bokeh-wrap");
  assert.match(appSrc, /polygon\(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0,/, "renderMobileTarotBokehBackdrop must clip out the exact 3D Tarot card rect on the outer wrapper");

  // 2. Butter-smooth scrolling (no height-collapsing reading-mode-tabs hide on scroll)
  assert.doesNotMatch(css, /#mobile-sheet\.is-reading-scrolled #mobile-sheet-body \.reading-mode-tabs[\s\S]*?display:\s*none/, "Scrolling Reading must never collapse body tabs and cause scroll oscillation");

  // 3. Persistent minimized peek handle bar right above dock
  assert.match(css, /#mobile-sheet\.mobile-sheet\[data-detent="peek"\]/, "mobile-ui.css must style persistent minimized peek bar");
  assert.match(appSrc, /animateMobileSheetToHeight\(curH,\s*(?:hMap|metrics)\.peek/, "Pulling sheet to bottom must snap into persistent peek bar instead of vanishing");

  // 4. Plain-English context descriptions in Reading & Aspects (hidden on Desktop)
  assert.match(marginsSrc, /Your reading compares today\\u2019s moving sky against your fixed birth chart\./, "Reading must explain itself in plain English");
  assert.match(marginsSrc, /Aspects are exact geometric angles between today\\u2019s live planets and your fixed birth placements\./, "Aspects must explain what an aspect is in plain English");
  assert.match(css, /\.mobile-sheet-context-note[\s\S]*display:\s*none\s*!important/, "Desktop safety guard must hide mobile-only context notes");

  // 5. Interpolated timeline scrubbing (no synchronous snap in onScrubFraction)
  assert.match(appSrc, /onScrubFraction:\s*\(frac\)\s*=>\s*\{[^}]*targetOffset = nextVal;[^}]*syncVernierNeedle\(nextVal\);\s*\}/, "onScrubFraction must set targetOffset and let 60fps loop interpolate smoothly");
  assert.doesNotMatch(appSrc, /onScrubFraction:\s*\(frac\)\s*=>\s*\{[^}]*applySkyAtContinuousOffset/, "onScrubFraction must not synchronously snap sky state on every touchmove");

  // 6. Simplified mobile Compass prompt copy
  assert.match(mobSrc, /Pick any two targets in the sky\./, "Mobile Compass prompt must say 'Pick any two targets in the sky.'");
  assert.match(html, /class="compass-guide-mobile">Pick any two targets in the sky\.</, "Sky Key Compass prompt must show simplified mobile copy");
});

test("Mobile Round 11: GPU-composited spring sheet physics + C1-continuous map scale, transparent Tarot footer + FS note, ambient yoga music, plain-English Reading summary, and lit Compass indicator", () => {
  const css = fs.readFileSync(path.join(HEAVENS_ROOT, "mobile-ui.css"), "utf8");
  const html = fs.readFileSync(path.join(HEAVENS_ROOT, "index.html"), "utf8");
  const appSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/app.js"), "utf8");
  const engSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/render/engine.js"), "utf8");
  const soundSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/ui/sound-engine.js"), "utf8");
  const marginsSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/ui/stearns-margins.js"), "utf8");
  const mobSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/ui/mobile-instruments.js"), "utf8");

  // 1. C1-continuous frustum & decoupled resting aperture state in engine.js (zero resize feedback loop / zero cliff)
  assert.match(engSrc, /function getRestingApertureState\(\)/, "engine.js must expose pure getRestingApertureState() decoupled from dynamic mini-map bounds");
  assert.match(engSrc, /const restingClearBottomY = normalBottomY \+ MOBILE_HORIZON_LABEL_PAD_PX;/, "engine.js must align restingClearBottomY cleanly to eliminate scale/center cliffs");

  // 2. GPU-composited translate3d spring physics & window-bound pointer tracking in app.js
  assert.match(appSrc, /translate3d\(0, \$\{ty\.toFixed\(2\)\}px, 0\)/, "Mobile sheet drag/spring must animate via GPU translate3d instead of layout height thrash");
  assert.match(appSrc, /window\.addEventListener\("pointermove",\s*moveDrag,\s*\{\s*passive:\s*false\s*\}\)/, "Sheet drag must track pointermove on window so dragging off the header never breaks");
  assert.match(appSrc, /window\.visualViewport\?\.addEventListener\("resize",\s*handleMobileViewportResize/, "Mobile layout must sync cleanly with visualViewport resize");
  assert.match(css, /#mobile-sheet\.mobile-sheet\[data-detent="peek"\]:not\(\.is-dragging\):not\(\.is-animating\)/, "Peek CSS height lock must never fire at frame 0 while spring is animating");

  // 3. Transparent Tarot Intro footer (no gray band) + subtle full-screen caption
  assert.match(css, /#tarot-intro-overlay \.tarot-intro-footer[\s\S]*?background:\s*transparent\s*!important/, "Tarot Intro footer must be transparent over outer bokeh margins");
  assert.match(html, /class="tarot-enter-fs-note">Opens in full-screen sky mode<\/p>/, "Tarot Intro must include subtle full-screen mode caption");
  assert.match(css, /\.tarot-enter-fs-note[\s\S]*display:\s*none\s*!important/, "Desktop safety guard must hide mobile full-screen caption");

  // 4. Procedural celestial yoga ambient soundscape starts on Enter the Sky & pauses on visibilitychange
  assert.match(soundSrc, /function startAmbient\(\)/, "sound-engine.js must expose procedural celestial yoga ambient soundscape");
  assert.match(appSrc, /soundEngine\.startAmbient\?\.\(\)/, "Entering the Sky must start ambient celestial yoga music on first gesture");
  assert.match(appSrc, /document\.addEventListener\("visibilitychange"/, "Audio engine must suspend/resume automatically on tab/app visibilitychange");

  // 5. Plain-English everyday Reading summary comes BEFORE technical transit glyphs
  assert.match(marginsSrc, /synth\?\.headline \|\| mhReading\?\.headline/, "Personal Reading must lead with plain-English synth headline before transit notation");
  assert.match(marginsSrc, /synth\?\.summary \|\| mhReading\?\.overview/, "Personal Reading must lead with plain-English synth summary");

  // 6. Drop 'Brass Compass' label & illuminate top Compass indicator when active
  assert.doesNotMatch(mobSrc, /domainTag = "BRASS COMPASS"/, "Mobile Compass stage must not show legacy 'BRASS COMPASS' label");
  assert.match(css, /#btn-mobile-compass-orb\.is-active,[\s\S]*?radial-gradient/, "Top Compass crown icon must clearly light up with radial glow when active");
});

test("iOS Motion, Map-Scaling SSOT, Play Loop, Placement Latency & Theme Stability Root-Cause Fixes", () => {
  const engSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/render/engine.js"), "utf8");
  const mobSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/ui/mobile-instruments.js"), "utf8");
  const marginsSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/ui/stearns-margins.js"), "utf8");
  const cjSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/ui/calendar-journal.js"), "utf8");

  // 1. Engine Bug #1: Sheet drag/animating NEVER occluded; settled full-sheet still occluded (ux23 0-frames rule!)
  assert.match(
    engSrc,
    /const isSheetInMotion = Boolean\(\s*bodyCl\?\.contains\("is-mobile-sheet-dragging"\)\s*\|\|\s*bodyCl\?\.contains\("is-mobile-sheet-animating"\)\s*\);/,
    "isSkyOccludedForIdle must never treat dragging/animating sheets as occluded"
  );
  assert.match(
    engSrc,
    /\(bodyCl\?\.contains\("is-mobile-sheet-full"\) && !isLandscapeCompact && !isSheetInMotion\)/,
    "Settled full sheet must remain occluded while dragging/animating bypasses occlusion"
  );
  assert.match(
    engSrc,
    /function setMobileSheetDynamicFrame\(boundsOrNull\)[\s\S]*?occludedDirtyReleaseAt = 0;\s*if \(!isSkyOccludedForIdle\(\)\) \{\s*dynamicFrameRenderPending = true;\s*\}\s*dirty = true;/,
    "setMobileSheetDynamicFrame must clear occludedDirtyReleaseAt and render on the very next 60fps rAF when un-occluded/in-motion (zero settled full-sheet leak)"
  );
  assert.match(
    engSrc,
    /computeDynamicMobileStageFrustum\(\s*(?:viewportW|w),\s*(?:viewportH|h),\s*aspect,\s*normalStage\.normalDiscVisualR,\s*normalStage\.normalBottomBreathY\s*\)/,
    "Dynamic mobile stage frustum must always use unshrunk normalStage resting metrics (zero clamping stalls)"
  );
  assert.match(engSrc, /setMapTextScale:\s*\(scale\)\s*=>/, "engine.js must expose setMapTextScale forwarding");
  assert.match(engSrc, /setVeiledHighlights:\s*\(ids\)\s*=>/, "engine.js must expose setVeiledHighlights forwarding");
  assert.match(engSrc, /setDeepSkyVisible:\s*\(flag\)\s*=>/, "engine.js must expose setDeepSkyVisible forwarding");

  // 2. Engine Bug #2 & #5: wakeForPlayback() + immediate occluded preset snap
  assert.match(
    engSrc,
    /function wakeForPlayback\(\)\s*\{[\s\S]*?lastTickMode = "active";[\s\S]*?lastCbAtMs = 0;[\s\S]*?occludedDirtyReleaseAt = 0;[\s\S]*?dirty = true;/,
    "engine.js must expose wakeForPlayback() to eliminate Play button idle-cadence & pointer-debounce stalls"
  );
  assert.match(
    engSrc,
    /const snapImmediately = Boolean\(options\.immediate\) \|\| \(isMobileOrNative && isSkyOccludedForIdle\(\)\);/,
    "setPreset must snap & render immediately when a full mobile sheet (e.g. Journal) occludes the sky"
  );

  // 3. Mobile Timeline Bug #2 & #4A: iOS 1-tap Play/Span dedupe + non-destructive SVG + condensed single row
  assert.match(mobSrc, /btn\.dataset\.mPlayIcon !== nextIconState/, "syncPlayEl must guard innerHTML behind state change so iOS WebKit never cancels mid-tap clicks");
  assert.match(mobSrc, /if \(e\.target\?\.closest\?\.\("\[data-m-edge-action\], \.m-edge-inline-play, \.m-edge-span-pill"\)\)/, "scrubShell must never capture Play or Span taps");
  assert.match(mobSrc, /m-edge-meta-bar--condensed/, "Mobile edge timeline must render condensed single Location · Date · Time · Lunar Phase strip");
  assert.match(mobSrc, /data-m-edge-action="locate-moon"/, "Condensed edge timeline strip must include tappable lunar phase chip");

  // 4. Stearns Margins Bug #3 & #4B: fast Chart placement focus (< 100ms) + condensed mobile sheet headers
  assert.match(marginsSrc, /if \(el\.closest\?\.\("\[hidden\]"\)\) return true;/, "isElementParkedHiddenOnMobile must treat hidden mobile-sheet-slot ancestors as hidden");
  assert.match(
    marginsSrc,
    /function focusNatalPlacement[\s\S]*?renderReadingInsert\(\);[\s\S]*?onReadingContextActivated\?\.\([\s\S]*?if \(!isElementParkedHiddenOnMobile\(miniNatalStampEl\)\) \{\s*renderNatalFolio\(\);\s*\}[\s\S]*?const runSkyPlacementSync = \(\) => \{[\s\S]*?onAstroEntityClick[\s\S]*?onStartSkyDemo[\s\S]*?requestAnimationFrame\(\(\) => \{/,
    "focusNatalPlacement must switch mobile detail slot before guarded renderNatalFolio and defer sky/demo sync post-paint"
  );
  assert.match(
    marginsSrc,
    /buildNatalPlacementWheelSvg[\s\S]*?data-deferred-wheel="1"/,
    "Natal placement reading card must hydrate 256px SVG wheel 1-rAF post-paint on mobile sheets"
  );
  assert.match(
    marginsSrc,
    /#mobile-sheet-body #st-reading-title[\s\S]*?#mobile-sheet-body \.st-skykey-tabs/,
    "stearns-margins.js must condense redundant mobile sheet headers and tighten Planets / Constellations sub-nav spacing"
  );

  // 5. Calendar/Journal Bug #5: syncTheme / refreshTheme API exposed
  assert.match(cjSrc, /syncTheme,\s*refreshTheme:\s*syncTheme/, "calendar-journal.js must expose syncTheme() and refreshTheme()");
});

test("Calendar & Journal syncTheme() preserves selected date, view, scroll position, and active typing draft without closing Journal", () => {
  const storage = createMemoryStorage();
  const scrollContainer = { scrollTop: 0 };
  let innerHtmlWrites = 0;
  let lastHtml = "";
  const rootEl = { dataset: {} };
  const activeTextarea = { tagName: "TEXTAREA", isContentEditable: false };
  let hostContainsActive = false;

  const mobileHost = {
    hidden: false,
    dataset: {},
    closest: () => scrollContainer,
    contains: (node) => hostContainsActive && node === activeTextarea,
    querySelector: (sel) => {
      if (sel === ".cj-root") return rootEl;
      if (sel === ".cj-scroll") return scrollContainer;
      return null;
    },
    addEventListener: () => {},
    get innerHTML() {
      return lastHtml;
    },
    set innerHTML(val) {
      innerHtmlWrites += 1;
      lastHtml = String(val);
    },
  };

  const prevDoc = globalThis.document;
  try {
    globalThis.document = {
      activeElement: null,
      body: { classList: { contains: () => false, add: () => {}, remove: () => {} } },
      addEventListener: () => {},
    };

    const ctrl = createCalendarJournalController({
      storage,
      initialTheme: "ASA_SMITH_1850",
      getObserverContext: () => ({
        latDeg: 20.7984,
        lonDeg: -156.3319,
        ianaTz: "Pacific/Honolulu",
        locationLabel: "Maui, HI",
      }),
    });
    ctrl.mountMobile(mobileHost);
    ctrl.selectDate("2026-07-14", { syncMonth: true });
    ctrl.setView("journal", { resetScroll: true });
    scrollContainer.scrollTop = 148;

    const writesBefore = innerHtmlWrites;
    const applied = ctrl.syncTheme("ARCHIVAL_SUN");
    assert.equal(applied, "ARCHIVAL_SUN");
    assert.equal(ctrl.getState().themeId, "ARCHIVAL_SUN");
    assert.equal(ctrl.getState().selectedDateStr, "2026-07-14", "Selected date must survive theme switch");
    assert.equal(ctrl.getState().view, "journal", "Journal view must stay open across theme switch");
    assert.equal(mobileHost.hidden, false, "Journal container must remain visible");
    assert.equal(mobileHost.dataset.cjTheme, "ARCHIVAL_SUN");
    assert.equal(scrollContainer.scrollTop, 148, "Scroll position must be preserved across theme switch");
    assert.ok(innerHtmlWrites > writesBefore, "Visible non-editing Journal should repaint theme-aware markup/SVGs");
    assert.match(lastHtml, /data-cj-theme="ARCHIVAL_SUN"/);

    // While actively typing in Journal textarea, refreshTheme must update theme attrs WITHOUT wiping DOM/focus!
    globalThis.document.activeElement = activeTextarea;
    hostContainsActive = true;
    const writesWhileEditing = innerHtmlWrites;
    ctrl.refreshTheme("ROSE_AMETHYST");
    assert.equal(ctrl.getState().themeId, "ROSE_AMETHYST");
    assert.equal(mobileHost.dataset.cjTheme, "ROSE_AMETHYST");
    assert.equal(rootEl.dataset.cjTheme, "ROSE_AMETHYST");
    assert.equal(innerHtmlWrites, writesWhileEditing, "Active typing draft must not be destroyed by theme switch");
    ctrl.destroy();
  } finally {
    globalThis.document = prevDoc;
  }
});

test("Mobile Edge Timeline Play button fires on 1 crisp iOS pointerup tap with zero double-toggle and zero scrub interference", () => {
  let playToggleCount = 0;
  let scrubStarts = 0;

  const createMockEl = (tag, initialAttrs = {}) => {
    const listeners = new Map();
    const classes = new Set();
    const el = {
      tagName: tag.toUpperCase(),
      hidden: false,
      dataset: { ...initialAttrs },
      style: { setProperty: () => {} },
      classList: {
        add: (...cs) => cs.forEach((c) => classes.add(c)),
        remove: (...cs) => cs.forEach((c) => classes.delete(c)),
        toggle: (c, f) => {
          const on = f === undefined ? !classes.has(c) : Boolean(f);
          if (on) classes.add(c);
          else classes.delete(c);
          return on;
        },
        contains: (c) => classes.has(c),
      },
      setAttribute: (k, v) => { el[k] = v; },
      getAttribute: (k) => el[k],
      removeAttribute: (k) => { delete el[k]; },
      addEventListener: (type, fn) => {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push(fn);
      },
      removeEventListener: (type, fn) => {
        const arr = listeners.get(type);
        if (!arr) return;
        const idx = arr.indexOf(fn);
        if (idx >= 0) arr.splice(idx, 1);
      },
      dispatch: (type, ev) => {
        for (const fn of listeners.get(type) || []) fn(ev);
      },
      closest: (sel) => (sel.includes("[data-m-edge-action]") && el.dataset.mEdgeAction ? el : null),
      querySelector: () => null,
      querySelectorAll: () => [],
      contains: () => false,
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 320, height: 44 }),
      innerHTML: "",
      textContent: "",
    };
    return el;
  };

  const playBtn = createMockEl("button", { mEdgeAction: "play" });
  let playInnerHtmlWrites = 0;
  let playHtml = "";
  Object.defineProperty(playBtn, "innerHTML", {
    get: () => playHtml,
    set: (v) => { playInnerHtmlWrites += 1; playHtml = String(v); },
  });
  const spanBtn = createMockEl("button", { mEdgeAction: "span" });
  const trackEl = createMockEl("div");
  const beadEl = createMockEl("span");
  const scrubShellEl = createMockEl("div");
  const railEl = createMockEl("div");
  const panelEl = createMockEl("aside");
  railEl.querySelector = (sel) => {
    if (sel === ".m-edge-inline-play") return playBtn;
    if (sel === ".m-edge-span-pill") return spanBtn;
    if (sel === ".m-edge-track") return trackEl;
    if (sel === ".m-edge-bead") return beadEl;
    if (sel === ".m-edge-scrub-shell") return scrubShellEl;
    return null;
  };

  const prevDoc = globalThis.document;
  try {
    globalThis.document = {
      body: { classList: { add: () => {}, remove: () => {}, toggle: () => {}, contains: () => false } },
      getElementById: () => null,
      addEventListener: () => {},
      removeEventListener: () => {},
    };

    const mi = createMobileInstruments({
      onTogglePlay: () => { playToggleCount += 1; },
      onScrubStart: () => { scrubStarts += 1; },
    });
    mi.mountEdgeTimeline({ railEl, panelEl });

    // Live clock updates must NOT rewrite playBtn.innerHTML when play state is unchanged
    const writesAfterMount = playInnerHtmlWrites;
    mi.syncTimelineState({ timeLabel: "10:15 PM", fraction: 0.52 });
    mi.syncTimelineState({ timeLabel: "10:16 PM", fraction: 0.54 });
    assert.equal(playInnerHtmlWrites, writesAfterMount, "Live clock sync must not tear down Play SVG mid-tap");

    // Simulate real iOS touch on Play button: pointerdown -> pointerup -> trailing synthetic click
    const makeEv = (x, y) => ({
      target: playBtn,
      pointerId: 7,
      clientX: x,
      clientY: y,
      stopPropagation: () => {},
      preventDefault: () => {},
    });
    scrubShellEl.dispatch("pointerdown", makeEv(22, 22));
    railEl.dispatch("pointerdown", makeEv(22, 22));
    railEl.dispatch("pointerup", makeEv(24, 23));
    railEl.dispatch("click", makeEv(24, 23));

    assert.equal(scrubStarts, 0, "Play tap must NEVER trigger scrubbing");
    assert.equal(playToggleCount, 1, "Play tap must fire exactly once (zero double-toggle from trailing click)");
    assert.equal(playBtn.dataset.mPlayIcon, "playing", "Play icon must flip instantaneously on 1st tap");
    mi.destroy();
  } finally {
    globalThis.document = prevDoc;
  }
});

test("Wave 2 Mobile Layout & Full SSOT Integration: Engine Team 1 wiring, drag scaling, Play wake, Journal live re-theme, condensed top chrome, miniature drag glyph, sacred dock border, circular intro & ux24 SW sync", () => {
  const engSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/render/engine.js"), "utf8");
  const appSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/app.js"), "utf8");
  const html = fs.readFileSync(path.join(HEAVENS_ROOT, "index.html"), "utf8");
  const css = fs.readFileSync(path.join(HEAVENS_ROOT, "mobile-ui.css"), "utf8");
  const sw = fs.readFileSync(path.join(HEAVENS_ROOT, "sw.js"), "utf8");

  // 1. Engine <-> Team 1 wiring
  assert.match(engSrc, /function setSkyDetailMode\(mode\)/, "engine.js must implement setSkyDetailMode(mode)");
  assert.match(engSrc, /layoutInstance\?\.setDeepSkyEnabled\?\.\(Boolean\(flag\)\)/, "engine.setDeepSkyVisible must forward to layoutInstance.setDeepSkyEnabled");
  assert.match(engSrc, /setDeepSkyEnabled:\s*\(flag\)\s*=>/, "engine.js must expose setDeepSkyEnabled alias");
  assert.match(engSrc, /constellationLayer\?\.setVeiledHighlights\?\.\(numericIds\)/, "engine.setVeiledHighlights must resolve numeric entity indices for constellationLayer");

  // 2. App.js drag scaling, Play wake, and live Theme switching while Journal open
  assert.match(appSrc, /beginDrag[\s\S]*?classList\.remove\("is-mobile-sheet-full"\)/, "beginDrag must clear is-mobile-sheet-full on frame 1");
  assert.match(appSrc, /function setPlaying\(next\)[\s\S]*?engine\.wakeForPlayback\?\.\(\)/, "setPlaying(true) must wake engine for playback");
  assert.ok(
    appSrc.includes("mobileSheetOccluding") &&
    appSrc.includes('sheetDetent === "full"') &&
    appSrc.includes("mobileSheetDragging") &&
    appSrc.includes('mobileSheetAnimTargetDetent === "full"'),
    "engine.start must suspend playback ephemeris while full sheet is settled, dragging, or opening to full"
  );
  assert.match(appSrc, /calendarJournalController\?\.syncTheme\?\.\(presetId\)/, "applyThemeAtmosphereClasses must call calendarJournalController.syncTheme(presetId)");
  assert.match(appSrc, /createCalendarJournalController\([\s\S]*?stateBus[\s\S]*?getTheme:/, "createCalendarJournalController must receive stateBus and getTheme");
  assert.match(appSrc, /createOnboardingTourController\([\s\S]*?soundEngine/, "createOnboardingTourController must receive soundEngine for WebKit unlock");
  assert.match(appSrc, /mountCircularSkyIntro\(loadingVeil/, "app.js must mount circular sky intro on #loading-veil");
  assert.match(appSrc, /pathfindr_map_text_scale/, "app.js must persist map text scale under pathfindr_map_text_scale");

  // 3. Reclaimed top space, View menu Sky Detail + Map Text, compact sheet header + miniature drag glyph, sacred dock border
  assert.match(css, /#mobile-chalk-stage-bar\.mobile-chalk-stage-bar[\s\S]*?display:\s*none\s*!important;/, "#mobile-chalk-stage-bar must stay hidden on mobile");
  assert.match(css, /body\.is-mobile-top-condensed:not\(\.is-birth-mode\) #mobile-chalk-top-readout/, "Condensed Today mode must hide redundant #mobile-chalk-top-readout");
  assert.match(css, /body\.is-mobile-orb-open #mobile-crown\.mobile-crown[\s\S]*?z-index:\s*68\s*!important;/, "View Orb / Theme popover must float above open Journal sheet at z-index 68");
  assert.match(html, /class="m-sheet-drag-svg"/, "index.html must include miniature circular drag glyph SVG on #mobile-sheet-handle");
  assert.match(html, /id="mobile-dock-sacred-border"/, "index.html must include theme-matched sacred geometry bottom dock border");
  assert.match(css, /#mobile-dock-sacred-border\.mobile-dock-sacred-border/, "mobile-ui.css must style subtle sacred geometry bottom dock border");
  assert.doesNotMatch(appSrc, /m-head-beams-btn|m-head-rx-btn/, "Redundant Aspects Beams/Rx top-bar buttons must be removed");

  // 4. Service Worker structural precache & version-token parity (no hardcoded stale cache version strings!)
  assert.ok(sw.includes('"./src/data/deep-sky-catalog.js"'), "sw.js PRECACHE_URLS must include deep-sky-catalog.js");
  assert.match(sw, /const CACHE_NAME\s*=\s*"heavens-v[0-9]{8}-[^"]+";/, "sw.js must define a versioned heavens-v* CACHE_NAME");
  for (const asset of [
    "mobile-ui.css",
    "onboarding-tour.css",
    "calendar-journal.css",
    "src/app.js",
    "icon-192.png",
    "apple-touch-icon.png",
  ]) {
    const escaped = asset.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const m = html.match(new RegExp(`${escaped}\\?v=[A-Za-z0-9_-]+`));
    assert.ok(m, `index.html missing versioned ${asset}?v=...`);
    assert.ok(sw.includes(m[0]), `sw.js PRECACHE_URLS must match index.html token "${m[0]}"`);
  }
  const precacheMatch = sw.match(/const PRECACHE_URLS\s*=\s*\[([\s\S]*?)\];/);
  assert.ok(precacheMatch, "sw.js must declare PRECACHE_URLS array");
  const precacheEntries = [...precacheMatch[1].matchAll(/"(\.\/[^"]*)"/g)].map((m) => m[1]);
  assert.ok(precacheEntries.length >= 20, "sw.js PRECACHE_URLS must list core app assets");
  for (const entry of precacheEntries) {
    if (entry === "./") continue;
    const cleanRel = entry.replace(/^\.\//, "").split("?")[0];
    assert.ok(
      fs.existsSync(path.join(HEAVENS_ROOT, cleanRel)),
      `sw.js PRECACHE_URLS references missing file on disk: ${entry}`
    );
  }
});

test("Wave 2 ux27 SSOT Integration: View sliders/toggles & store CTA, Compass non-conflict, Hitchcock immersion pull-up, esoteric North glyph, exact Saved Moments camera + Journal, Sky Key separation, Stargazer unlock sound & Tour callbacks", () => {
  const appSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/app.js"), "utf8");
  const mobSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/ui/mobile-instruments.js"), "utf8");
  const html = fs.readFileSync(path.join(HEAVENS_ROOT, "index.html"), "utf8");
  const css = fs.readFileSync(path.join(HEAVENS_ROOT, "mobile-ui.css"), "utf8");

  // 1. View Menu Redesign: Layer toggles, Art Fade & Map Text Size sliders, Themes ordering & Store CTA
  assert.match(mobSrc, /data-m-art-opacity-slider/, "mobile-instruments.js must render Constellation Art opacity slider");
  assert.match(mobSrc, /data-m-map-text-slider/, "mobile-instruments.js must render Map Text Size range slider");
  assert.match(mobSrc, /m-orb-store-link[\s\S]*?Print &amp; Merch Store/, "View orb must include prominent Print & Merch Store CTA");
  assert.match(html, /data-m-art-opacity-slider/, "#mobile-views-pane must include Constellation Art opacity slider");
  assert.match(html, /data-m-map-text-slider/, "#mobile-views-pane must include Map Text Size range slider");
  assert.match(html, /id="btn-msheet-print-banner"[\s\S]*?Print &amp; Merch Store/, "#mobile-views-pane must include Print & Merch Store CTA");

  // 2. Compass + View non-conflict & tap Compass while angle is drawn
  assert.doesNotMatch(
    appSrc,
    /onDrawerStateChange:\s*\([^)]*\)\s*=>\s*\{[\s\S]{0,140}setCompassMeasureActive\(false/,
    "Opening View Orb / drawers must NOT close an active Brass Compass"
  );
  assert.match(
    appSrc,
    /if \(compassState\.active && compassState\.pointA && compassState\.pointB\)\s*\{[\s\S]*?compassState\.armedSlot = "A";/,
    "Tapping top Compass while an angle is drawn must re-arm slot A instead of kicking the user out"
  );

  // 3. Extended Sheet Pull-Up (Full Push-In from metrics.half + 12px Soft Paper Curtain + Guided Tour circular parity)
  assert.match(appSrc, /const maxImmersiveH = Math\.max\(maxExpandedH \+ 40, Math\.floor\(vh - dockH - topSafePx - 8\)\);/, "snapshotMobileSheetMetrics must compute maxImmersiveH");
  assert.match(appSrc, /const cutoffPx = Math\.max\(metrics\.topSafePx \+ 8, Math\.floor\(metrics\.vh - metrics\.dockH - sheetH\)\);/, "syncMobileDynamicMapScale must compute cutoffPx");
  assert.match(appSrc, /const pushSpan = Math\.max\(40, maxImmersiveH - metrics\.half\);/, "syncMobileDynamicMapScale must compute pushSpan from metrics.half");
  assert.match(appSrc, /immersionT = Math\.min\(1, pushFrac \/ 0\.62\);/, "syncMobileDynamicMapScale must ramp immersionT from pushFrac / 0.62");
  assert.match(appSrc, /dissolveT = overFrac > 0\.35 \? Math\.min\(1, \(overFrac - 0\.35\) \/ 0\.65\) : 0;/, "syncMobileDynamicMapScale must compute dissolveT for overFrac > 0.35");
  assert.match(appSrc, /const curtainFrame = \{[\s\S]*?cutoffPx,[\s\S]*?pushFromResting:\s*true,[\s\S]*?curtainOnly:\s*true,[\s\S]*?\};/, "syncMobileDynamicMapScale must emit curtainOnly: true frame at resting");
  assert.match(appSrc, /const dynFrame = \{[\s\S]*?cutoffPx,[\s\S]*?immersionT,[\s\S]*?dissolveT,[\s\S]*?pushFromResting:\s*true,[\s\S]*?curtainOnly:\s*false,[\s\S]*?\};/, "syncMobileDynamicMapScale must emit pushFromResting: true, curtainOnly: false frame during push-in");
  assert.match(appSrc, /onTourMapFrame:\s*\(frameOrNull\)\s*=>\s*\{[\s\S]*?pushFromResting:\s*false,\s*disableCurtain:\s*true/, "onTourMapFrame must preserve Guided Tour circular parity with pushFromResting: false and disableCurtain: true");

  // 3b. Engine 12px soft paper cutoff curtain + interactive selection rendering above mobile sheets (0 FPS settled idle) + non-destructive in-place Reading demo sync
  const engSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/render/engine.js"), "utf8");
  const marginsSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/ui/stearns-margins.js"), "utf8");
  assert.match(engSrc, /createMobileSheetPaperCurtainMaterial\(/, "engine.js must construct sheetCutoffCurtainMat via createMobileSheetPaperCurtainMaterial");
  assert.match(engSrc, /const sheetCutoffCurtainMesh = new THREE\.Mesh\(/, "engine.js must add sheetCutoffCurtainMesh to scene");
  assert.match(engSrc, /sheetCutoffCurtainMesh\.renderOrder = 60;/, "sheetCutoffCurtainMesh must render above all sky layers");
  assert.match(engSrc, /sheetCutoffCurtainGroup\.renderOrder = 100;/, "sheetCutoffCurtainGroup must set groupOrder=100 strictly above all sky layer groups (1..30) in Three.js");
  assert.match(engSrc, /function setMobileSheetFocusTarget\(targetOrNull\)/, "engine.js must implement setMobileSheetFocusTarget for damped pushed-in target framing");
  assert.match(engSrc, /setMobileSheetFocusTarget,/, "engine.js must export setMobileSheetFocusTarget on public API");
  assert.match(appSrc, /function getMobileSheetBottomClearancePx\(\)/, "app.js must compute real mobile sheet bottom clearance via getMobileSheetBottomClearancePx()");
  assert.match(appSrc, /const sheetBottomPx = getMobileSheetBottomClearancePx\(\);/, "snapshotMobileSheetMetrics must use sheetBottomPx from getMobileSheetBottomClearancePx()");
  assert.match(appSrc, /Math\.min\(cutoffPx,\s*Math\.floor\(sheetRect\.top\)\)/, "syncMobileDynamicMapScale must lock settled cutoffPx to Math.floor(sheetRect.top) for 0px hairline alignment");
  assert.match(appSrc, /engine\.setMobileSheetFocusTarget\?\.\(/, "app.js must wire focused Reading/Chart/Aspects targets into engine.setMobileSheetFocusTarget");

  // 3c. Open-drawer pan/pinch/twist gestures, collar suppression, zoom-down continuity & 2-zone WebGL top-edge blur
  const bloomSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/render/bloom.js"), "utf8");
  assert.match(bloomSrc, /export const TopEdgeProgressiveBlurShader = \{/, "bloom.js must export TopEdgeProgressiveBlurShader");
  assert.match(bloomSrc, /function setTopChromeBlur\(opts = \{\}\)/, "bloom.js must expose setTopChromeBlur");
  assert.match(engSrc, /bloomPipeline\.setTopChromeBlur\?\.\(_topBlurOpts\);/, "engine.js must drive bloomPipeline.setTopChromeBlur from pushed-in sky bounds");
  assert.match(engSrc, /getTopChromeBlurState:\s*\(\)\s*=>\s*bloomPipeline\.getTopChromeBlurState\?\.\(\)/, "engine.js must expose getTopChromeBlurState()");
  assert.match(engSrc, /function bakeMobileSheetFocusIntoPan\(\)/, "engine.js must define bakeMobileSheetFocusIntoPan()");
  assert.match(engSrc, /const isPushedInFullBleed = Boolean\([\s\S]*?!mobileSheetDynamicBounds\.curtainOnly[\s\S]*?\(mobileSheetDynamicBounds\.immersionT \?\? 0\) > 0\.15/, "engine.js must compute isPushedInFullBleed to suppress circular collar during pushed-in gestures");
  assert.match(engSrc, /const stageZoomLocked = Boolean\(stageCollarFrame && tracking\.isApertureLocked && !isPushedInFullBleed\);/, "syncLockedApertureCollar must suppress circular collar when isPushedInFullBleed");
  assert.match(engSrc, /const immPanRadius = immT > 0\.02 \? SHEET\.discRM \* 0\.88 \* Math\.min\(1, immT \* 1\.15\) : 0;/, "clampPanForCurrentMode must unlock 1.0x pan via immPanRadius when pushed in");
  assert.match(engSrc, /function setZoom\(zoom\)[\s\S]{0,600}selectionRenderPending = true;/, "setZoom must flag selectionRenderPending for live open-drawer zoom");
  assert.match(engSrc, /function setPan\(xM, yM\)[\s\S]{0,600}selectionRenderPending = true;/, "setPan must flag selectionRenderPending for live open-drawer pan");
  assert.match(engSrc, /function setCompassBearing\(degOrNull\)[\s\S]{0,900}selectionRenderPending = true;/, "setCompassBearing must flag selectionRenderPending for live open-drawer twist");
  assert.match(appSrc, /let preDrawerZoomBaseline = 1\.0;/, "app.js must track preDrawerZoomBaseline for smooth zoom-down continuity");
  assert.match(appSrc, /const keepFrac = Math\.max\(0, Math\.min\(1, immersionT \/ dragStartImmTSnap\)\);/, "app.js must smoothly blend zoom/pan back to preDrawerZoomBaseline via keepFrac during drag-down");
  assert.match(appSrc, /engine\.bakeMobileSheetFocusIntoPan\(\)/, "app.js must bake mobile drawer focus offset into pan on finger grab");
  assert.match(engSrc, /sheetCutoffCurtainMat\.uniforms\.uCurtainCutoffNdcY\.value\s*=/, "updateCameras must update uCurtainCutoffNdcY uniform");
  assert.match(engSrc, /sheetCutoffCurtainMat\.uniforms\.uCurtainFadeNdcH\.value\s*=/, "updateCameras must update uCurtainFadeNdcH uniform");
  assert.match(engSrc, /!mobileSheetDynamicBounds\.disableCurtain/, "sheetCutoffCurtainMesh must respect disableCurtain flag");
  assert.match(engSrc, /let selectionRenderPending = false;/, "engine.js must track selectionRenderPending for interactive mobile-sheet selections");
  assert.match(engSrc, /function isSkyVisibleAboveMobileSheet\(\)/, "engine.js must define isSkyVisibleAboveMobileSheet()");
  assert.match(engSrc, /const hasInteractiveSkyUpdate =[\s\S]*?selectionRenderPending[\s\S]*?skyVisibleAboveSheet/, "occluded mobile render loop must render interactive selections while keeping settled idle at 0 FPS");
  assert.match(marginsSrc, /function syncFocusedReadingDemoButtonsInPlace\(\)/, "stearns-margins.js must define syncFocusedReadingDemoButtonsInPlace()");
  assert.match(marginsSrc, /function setActiveDemoState\(nextState\)\s*\{[\s\S]*?if \(syncFocusedReadingDemoButtonsInPlace\(\)\)\s*\{\s*return;\s*\}/, "setActiveDemoState must sync focused Reading demo buttons in place without tearing down #st-reading-body or deferred SVG diagrams");

  // 4. Esoteric circular compass-rose inline SVG North reset glyph
  assert.match(mobSrc, /class="m-north-rose-svg"/, "North reset button must render esoteric circular compass-rose SVG");
  assert.match(mobSrc, /setProperty\("--north-needle-deg"/, "syncApertureCollar must rotate North needle live via --north-needle-deg");
  assert.match(css, /\.m-north-needle-group[\s\S]*?rotate\(var\(--north-needle-deg/, "mobile-ui.css must rotate .m-north-needle-group using --north-needle-deg");

  // 5. Saved Moments exact camera preservation (round-trip) + Journal integration
  const mem = createMemoryStorage();
  const res = saveSkyMoment({
    title: "Orion Zenith",
    mode: "local",
    presetId: "GILDED_OBSIDIAN",
    locationLabel: "Maui, Hawaiʻi",
    latDeg: 20.7984,
    lonDeg: -156.3319,
    zenithZoom: 2.35,
    panX: 0.142,
    panY: -0.088,
    bearingDeg: 47.5,
    skyLayers: {
      constellationNames: true,
      constellationArt: true,
      constellationArtOpacity: 0.62,
      stars: true,
      deepSky: false,
    },
  }, mem);
  assert.equal(res.moment.zenithZoom, 2.35);
  assert.equal(res.moment.panX, 0.142);
  assert.equal(res.moment.panY, -0.088);
  assert.equal(res.moment.bearingDeg, 47.5);
  assert.equal(res.moment.skyLayers.constellationArtOpacity, 0.62);
  assert.equal(res.moment.skyLayers.deepSky, false);
  const reloaded = loadSavedMoments(mem);
  assert.equal(reloaded[0].zenithZoom, 2.35);
  assert.equal(reloaded[0].panX, 0.142);
  assert.equal(reloaded[0].bearingDeg, 47.5);
  assert.equal(reloaded[0].skyLayers.constellationArtOpacity, 0.62);
  assert.match(appSrc, /onRestoreSavedMoment:\s*\(m\)\s*=>/, "app.js must wire onRestoreSavedMoment into Calendar & Journal");
  assert.match(appSrc, /onSaveCurrentSky:\s*\(opts\)\s*=>/, "app.js must wire onSaveCurrentSky into Calendar & Journal");

  // 6. Sky Key separation, Stargazer unlock sound & grayed-out Voice Guide
  assert.match(appSrc, /panelId === "skykey"[\s\S]*?stearnsMargins\.syncSkyKeySubTabDom\?\.\(\);/, "openMobileSheet('skykey') must call stearnsMargins.syncSkyKeySubTabDom()");
  assert.match(appSrc, /soundEngine\.play\("stargazerUnlock"\)/, "app.js must play stargazerUnlock on locked -> unlocked entitlement transition");
  assert.match(html, /id="btn-msheet-guide"[^>]*is-coming-soon-disabled[^>]*disabled/, "Web Voice Guide button must be grayed out and disabled");

  // 7. All 9 Team C Guided Tour callbacks wired in app.js
  for (const cb of [
    "onTourMapFrame",
    "onOpenViewMenu",
    "onCloseViewMenu",
    "onToggleViewLayer",
    "onPreviewThemes",
    "onRestoreTheme",
    "onDemoTarotCamera",
    "onRestoreSkyView",
    "onDemoZoomSpinReset",
  ]) {
    assert.match(appSrc, new RegExp(`${cb}:\\s*\\(`), `app.js must wire ${cb} into createOnboardingTourController`);
  }
});

test("V2 Aspect Framing & Camera Reset: welded horizonPullSlots, stageZoomLocked offscreen gate, { vecA, vecB } centering clamps, resetInDrawerCameraForFocusSelection & spinSkyToRevealAspect", () => {
  const engSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/render/engine.js"), "utf8");
  const appSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/app.js"), "utf8");

  // 1. horizonPullSlots welded strictly to locked collar ONLY when stageZoomLocked === true (never floating!)
  assert.match(
    engSrc,
    /const stageZoomLocked = Boolean\(stageCollarFrame && tracking\.isApertureLocked && !isPushedInFullBleed\);\s*lastStageZoomLocked = stageZoomLocked;/,
    "engine.js must record lastStageZoomLocked from stageZoomLocked"
  );
  assert.match(
    engSrc,
    /for \(let sIdx = 0; sIdx < horizonPullSlots\.length; sIdx\+\+\) \{\s*const slot = horizonPullSlots\[sIdx\];\s*if \(stageZoomLocked\) \{[\s\S]*?slot\.mat\.uniforms\.uPullCollarZoom\.value = tracking\.zoom;\s*\} else if \(stageCollarFrame\) \{\s*slot\.mesh\.position\.set\(SHEET\.discCxM, SHEET\.discCyM,[\s\S]*?slot\.mesh\.scale\.set\(1\.0, 1\.0, 1\.0\);[\s\S]*?slot\.mat\.uniforms\.uPullCollarZoom\.value = 1\.0;/,
    "horizonPullSlots must switch strictly on stageZoomLocked and weld to SHEET.discCxM/CyM at scale 1.0 when !stageZoomLocked"
  );
  assert.match(
    engSrc,
    /const allowOffscreenPull = lastStageZoomLocked \|\| layoutMode !== "stage";[\s\S]*?if \(allowOffscreenPull && enuZ >= -0\.01 && cameraMode === "zenith" && zenithZoom > 1\.02\)/,
    "offscreenStrength rim pull must be gated on lastStageZoomLocked in stage mode"
  );

  // 2. setMobileSheetFocusTarget supports { vecA, vecB } pair framing + zero-void horizontal/vertical centering clamps
  assert.match(
    engSrc,
    /function setMobileSheetFocusTarget\(targetOrNull\)[\s\S]*?targetOrNull\.vecA[\s\S]*?targetOrNull\.vecB[\s\S]*?mobileSheetFocusPairActive = true;/,
    "setMobileSheetFocusTarget must support two-endpoint { vecA, vecB } aspect framing"
  );
  assert.match(
    engSrc,
    /const maxFocusShiftX =[\s\S]{0,120}visHalfW \* 0\.98/,
    "engine.js must clamp horizontal mobile sheet focus shift via zero-void maxFocusShiftX"
  );
  assert.match(
    engSrc,
    /const maxFocusShiftY = Math\.max\(0\.0,\s*SHEET\.discRM - visStripHalfH \* 0\.94\);/,
    "engine.js must clamp vertical mobile sheet focus shift via zero-void maxFocusShiftY"
  );

  // 3. app.js resets stale in-drawer pan/zoom on new focus selections & spins both aspect endpoints above horizon
  assert.match(
    appSrc,
    /function resetInDrawerCameraForFocusSelection\(\)\s*\{[\s\S]*?engine\.setPan\(0, 0\);[\s\S]*?engine\.setZoom\(1\.0\);[\s\S]*?drawerSessionUserZoomed = false;[\s\S]*?preDrawerZoomBaseline = 1\.0;[\s\S]*?drawerSessionUserPanned = false;[\s\S]*?syncZoomUiState\(\);/,
    "app.js must define resetInDrawerCameraForFocusSelection() clearing stale pan/zoom and syncing zoom HUD pill"
  );
  assert.match(
    appSrc,
    /function spinSkyToRevealAspect\(\{\s*vecA = null,\s*vecB = null,\s*lonADeg = null,\s*lonBDeg = null,\s*label = ""\s*\} = \{\}\)/,
    "app.js must define spinSkyToRevealAspect() to reveal both aspect endpoints above horizon"
  );
  assert.match(
    appSrc,
    /if \(isInitialOpen\) resetInDrawerCameraForFocusSelection\(\);\s*engine\.setMobileSheetFocusTarget\?\.\(\s*\(focusVecA && focusVecB\)\s*\?\s*\{\s*vecA:\s*focusVecA,\s*vecB:\s*focusVecB\s*\}/,
    "transit_aspect must reset stale in-drawer camera on isInitialOpen and pass { vecA, vecB } to setMobileSheetFocusTarget"
  );
  assert.match(
    appSrc,
    /spinSkyToRevealAspect\(\{\s*vecA:\s*focusVecA,\s*vecB:\s*focusVecB,\s*lonADeg,\s*lonBDeg,\s*label:\s*title\s*\}\);/,
    "transit_aspect must invoke spinSkyToRevealAspect on initial open in local 24h sky view"
  );
  assert.match(
    appSrc,
    /if \(!opts\?\.preserveMobileSheetDom && !opts\?\.silent\) \{\s*resetInDrawerCameraForFocusSelection\(\);\s*\}/,
    "replaceAtlasStack must guard resetInDrawerCameraForFocusSelection() against automated spin ticks and silent restores"
  );

  // 4. QA Tier 1 Blocker 2 & 3 guards: clear stale belowHorizonText when target rises & wall-clock skySpinAnim timing
  assert.match(
    appSrc,
    /const clearMobileBelowWhisper = \(force = false\) => \{[\s\S]*?const patch = \{ belowHorizonText: "" \};[\s\S]*?mobileInstruments\?\.syncFocusContext\?\.\(patch, \{ merge: true \}\);/,
    "syncSkyFocusPin must clear belowHorizonText via syncFocusContext(..., { merge: true }) once target rises above horizon"
  );
  assert.match(
    appSrc,
    /skySpinAnim = \{[\s\S]*?startPerfMs:\s*\(typeof performance !== "undefined" \? performance\.now\(\) : Date\.now\(\)\)/,
    "skySpinAnim must stamp startPerfMs for wall-clock timing under throttled mobile CPUs"
  );
  assert.match(
    appSrc,
    /skySpinAnim\.elapsedSec = Number\.isFinite\(skySpinAnim\.startPerfMs\)\s*\?\s*Math\.max\(0,\s*\(spinNowMs - skySpinAnim\.startPerfMs\) \/ 1000\)/,
    "skySpinAnim loop must derive elapsedSec from wall-clock startPerfMs so 1.35s never stretches to 4s under CPU throttling"
  );
  assert.match(
    appSrc,
    /if \(t >= 1\.0\) \{\s*skySpinAnim = null;\s*syncTargetStatusBanner\(\{ forceRefreshWhisper: true \}\);\s*\} else \{\s*syncSkyFocusPin\(\);\s*\}/,
    "skySpinAnim must refresh focus whisper mid-spin and force-clear stale below-horizon whisper on completion"
  );
});
