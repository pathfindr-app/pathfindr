import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  SAVED_MOMENTS_KEY,
  createMobileUndoStack,
  formatLunarPhaseGlyph,
  computeHorizonCollarTickGeometry,
  loadSavedMoments,
  saveSkyMoment,
  deleteSavedMoment,
} from "../src/ui/mobile-instruments.js";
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
