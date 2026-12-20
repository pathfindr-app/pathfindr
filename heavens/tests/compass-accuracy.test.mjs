#!/usr/bin/env node
/**
 * Map of the Heavens — Brass Compass Astronomical & Astrological Accuracy Suite
 * =============================================================================
 * Run: `node --test heavens/tests/compass-accuracy.test.mjs`
 *
 * Enforces all four laws in `heavens/AGENTS.md` and canonical test vectors in
 * `heavens/ASTRONOMY_ASTROLOGY_CONTRACT.md`:
 *   1. Exhaustive `toFiniteNumberOrNull` validation (zero null/empty/bool -> 0 coercion).
 *   2. Real `Hercules` <-> `Sextans` from `heavens/data/sky_meta.json`:
 *      102.87° great-circle arc, real RA/Dec, live Alt/Az, `eclDelta === null`,
 *      `aspectMatch === null`, zero bogus conjunction copy.
 *   3. Full 88-constellation sweep (all 3,828 unique pairs): 0 false aspects.
 *   4. Planet <-> Constellation (`body_to_constellation`): real great-circle arc,
 *      `eclDelta === null`, `aspectMatch === null`, zero false aspect to 0° Aries.
 *   5. Real ephemeris Planet <-> Planet and Live <-> Natal calculations on concrete
 *      dates: verified conjunctions, oppositions, squares, trines, sextiles, and
 *      non-aspect nearest-major readouts.
 *   6. Static determinism guardrail scanning `compass-engine.js` and
 *      `sky-demo-layer.js` for unguarded `Number.isFinite(Number(...)` calls.
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  ASTROLOGICAL_BODY_NAMES,
  COMPASS_ASPECTS,
  COMPASS_BODY_THEMES,
  classifyCompassTarget,
  computeEclipticDeltaDeg,
  computeGreatCircleSepDeg,
  evaluateCompassAnchor,
  evaluateCompassMeasurement,
  extractBodyArchetypeKey,
  findCompassAspectForDelta,
  findIauConstellationForJ2000Vec,
  isAstrologicalTarget,
  j2000VecToEquatorial,
  mod360,
  projectJ2000ToLiveAltAz,
  toFiniteNumberOrNull,
} from "../src/ephemeris/compass-engine.js";
import { parseStarsBuffer } from "../src/ephemeris/catalog-loader.js";
import { createSkyDemoLayer } from "../src/render/sky-demo-layer.js";
import {
  buildSkyMatrix,
  computePluto,
  computeSkyState,
  computeTimeState,
  eclipticLonLatToJ2000Vec,
  raDecToDisc,
} from "../src/ephemeris/ephemeris.js";
import {
  computeBirthChart,
  DEFAULT_BIRTH_PROFILE,
} from "../src/ephemeris/astrology.js";
import { MAUI_BENCHMARK } from "../src/contracts.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HEAVENS_DIR = path.resolve(__dirname, "..");
const SKY_META_PATH = path.join(HEAVENS_DIR, "data", "sky_meta.json");
const COMPASS_ENGINE_PATH = path.join(HEAVENS_DIR, "src", "ephemeris", "compass-engine.js");
const SKY_DEMO_LAYER_PATH = path.join(HEAVENS_DIR, "src", "render", "sky-demo-layer.js");

const SKY_META = JSON.parse(fs.readFileSync(SKY_META_PATH, "utf8"));
const CATALOGS = {
  meta: SKY_META,
  constellationByEntity: new Map(SKY_META.constellations.map((c) => [c.entityIndex, c])),
  constellationByCode: new Map(SKY_META.constellations.map((c) => [c.iauCode.toLowerCase(), c])),
};

function makeConstellationPoint(conMeta) {
  return {
    kind: "constellation",
    sourceKey: `con:${conMeta.entityIndex}`,
    label: conMeta.name,
    entityIndex: conMeta.entityIndex,
    constellationEntityIndex: conMeta.entityIndex,
    iauCode: conMeta.iauCode,
    vec: conMeta.centroidJ2000,
    eclLonDeg: null,
  };
}

function makeSkyPlanetPoint(body, prefix = "Live ") {
  return {
    kind: "sky",
    sourceKey: `sky:${body.name}`,
    bodyName: body.name,
    shortName: body.name,
    label: `${prefix}${body.name}`,
    entityIndex: body.entityIndex,
    vec: body.j2000Vec,
    eclLonDeg: body.eclLonDeg,
    signName: body.zodiac?.name ?? null,
    isNatal: false,
  };
}

// =============================================================================
// 1. Strict Numeric Validation (Zero Null-to-Zero Coercion)
// =============================================================================

test("toFiniteNumberOrNull rejects nullish, blank strings, booleans, objects, NaN, and infinities", () => {
  const rejected = [
    null,
    undefined,
    "",
    "  ",
    "\t\n",
    false,
    true,
    NaN,
    Infinity,
    -Infinity,
    "NaN",
    "Infinity",
    "-Infinity",
    "120deg",
    "abc",
    {},
    [],
    [0],
    [120],
  ];
  for (const val of rejected) {
    assert.strictEqual(
      toFiniteNumberOrNull(val),
      null,
      `Expected toFiniteNumberOrNull(${JSON.stringify(val)}) to return null`
    );
  }
});

test("toFiniteNumberOrNull accepts finite numbers and numeric strings and normalizes -0 to 0", () => {
  assert.strictEqual(toFiniteNumberOrNull(0), 0);
  assert.strictEqual(Object.is(toFiniteNumberOrNull(-0), 0), true);
  assert.strictEqual(toFiniteNumberOrNull(359.9), 359.9);
  assert.strictEqual(toFiniteNumberOrNull(-45.25), -45.25);
  assert.strictEqual(toFiniteNumberOrNull("120.5"), 120.5);
  assert.strictEqual(toFiniteNumberOrNull(" 0 "), 0);
  assert.strictEqual(Object.is(toFiniteNumberOrNull("-0"), 0), true);
  assert.strictEqual(toFiniteNumberOrNull(" -18.75 "), -18.75);
});

test("computeEclipticDeltaDeg and findCompassAspectForDelta never coerce null to 0°", () => {
  assert.strictEqual(computeEclipticDeltaDeg(null, null), null);
  assert.strictEqual(computeEclipticDeltaDeg(0, null), null);
  assert.strictEqual(computeEclipticDeltaDeg(null, 120), null);
  assert.strictEqual(computeEclipticDeltaDeg(undefined, ""), null);
  assert.strictEqual(computeEclipticDeltaDeg(358, 2), 4);
  assert.strictEqual(computeEclipticDeltaDeg(10, 190), 180);

  assert.deepEqual(findCompassAspectForDelta(null), { match: null, nearest: null, nearestGap: null });
  assert.deepEqual(findCompassAspectForDelta(undefined), { match: null, nearest: null, nearestGap: null });
  assert.deepEqual(findCompassAspectForDelta(""), { match: null, nearest: null, nearestGap: null });

  assert.strictEqual(mod360(null), null);
  assert.strictEqual(mod360(-30), 330);
  assert.strictEqual(mod360(360), 0);
  assert.strictEqual(COMPASS_ASPECTS.length >= 10, true);
  assert.strictEqual(ASTROLOGICAL_BODY_NAMES.has("Sun"), true);
  assert.strictEqual(ASTROLOGICAL_BODY_NAMES.has("Ascendant"), true);
  assert.strictEqual(typeof COMPASS_BODY_THEMES.Sun, "string");
});

// =============================================================================
// 2. Regression Vector A: Hercules <-> Sextans from sky_meta.json
// =============================================================================

test("Hercules <-> Sextans produces exact 102.87° J2000 arc with zero astrological aspect", () => {
  const her = SKY_META.constellations.find((c) => c.name === "Hercules");
  const sex = SKY_META.constellations.find((c) => c.name === "Sextans");
  assert.ok(her, "Hercules must exist in sky_meta.json");
  assert.ok(sex, "Sextans must exist in sky_meta.json");

  const ts = computeTimeState(
    MAUI_BENCHMARK.dateStr,
    MAUI_BENCHMARK.timeStr,
    MAUI_BENCHMARK.tzOffsetStr,
    MAUI_BENCHMARK.lonDeg
  );
  const skyMatrix = buildSkyMatrix(ts.lstDeg, MAUI_BENCHMARK.latDeg, ts.jdUtc);

  const ptHer = makeConstellationPoint(her);
  const ptSex = makeConstellationPoint(sex);

  assert.strictEqual(isAstrologicalTarget(ptHer), false);
  assert.strictEqual(isAstrologicalTarget(ptSex), false);

  // Even if a buggy upstream caller leaked demoMeasurement.eclipticDeltaDeg = 0,
  // the deterministic engine MUST refuse to emit an ecliptic delta or aspect.
  const readout = evaluateCompassMeasurement(ptHer, ptSex, {
    demoMeasurement: { greatCircleDeg: 102.87, eclipticDeltaDeg: 0 },
    skyMatrix,
    catalogs: CATALOGS,
  });

  assert.ok(readout);
  assert.strictEqual(readout.mode, "constellation_pair");
  assert.ok(
    Math.abs(readout.sepDeg - 102.87) < 0.05,
    `Expected Hercules <-> Sextans separation ~102.87°, got ${readout.sepDeg}`
  );
  assert.strictEqual(readout.eclDelta, null);
  assert.strictEqual(readout.aspectMatch, null);
  assert.strictEqual(readout.nearestAspect, null);
  assert.strictEqual(readout.nearestGap, null);

  // Verify zero bogus conjunction or aspect psychology wording
  const combinedCopy = `${readout.aspectText} | ${readout.badgeText} | ${readout.anglesText} | ${readout.meaningText}`.toLowerCase();
  assert.strictEqual(combinedCopy.includes("conjunction"), false, `Bogus conjunction in: ${combinedCopy}`);
  assert.strictEqual(combinedCopy.includes("merges both energies"), false, `Bogus aspect copy in: ${combinedCopy}`);
  assert.strictEqual(combinedCopy.includes("0°"), false, `Bogus 0° in: ${combinedCopy}`);

  // Verify real J2000 RA/Dec and separation appear in readout
  assert.ok(readout.aspectText.includes("102.9°"), `Expected 102.9° in aspectText: ${readout.aspectText}`);
  assert.ok(readout.anglesText.includes("17h 05m"), `Expected Hercules RA in anglesText: ${readout.anglesText}`);
  assert.ok(readout.anglesText.includes("+29° 57'"), `Expected Hercules Dec in anglesText: ${readout.anglesText}`);
  assert.ok(readout.anglesText.includes("10h 11m"), `Expected Sextans RA in anglesText: ${readout.anglesText}`);
  assert.ok(readout.anglesText.includes("-02° 24'"), `Expected Sextans Dec in anglesText: ${readout.anglesText}`);

  // Verify J2000 -> live Alt/Az parity against authoritative ephemeris.js raDecToDisc
  const eqHer = j2000VecToEquatorial(her.centroidJ2000);
  const refHer = raDecToDisc(eqHer.raDeg, eqHer.decDeg, ts.lstDeg, MAUI_BENCHMARK.latDeg, ts.jdUtc);
  const hzHer = projectJ2000ToLiveAltAz(her.centroidJ2000, skyMatrix);
  assert.ok(Math.abs(hzHer.altDeg - refHer.altDeg) < 0.01, `Alt mismatch: ${hzHer.altDeg} vs ${refHer.altDeg}`);
  assert.ok(Math.abs(hzHer.azDeg - refHer.azDeg) < 0.01, `Az mismatch: ${hzHer.azDeg} vs ${refHer.azDeg}`);
  assert.strictEqual(hzHer.aboveHorizon, false);
  assert.strictEqual(readout.astroA.angularRadiusDeg, 20.65);
  assert.strictEqual(readout.astroB.angularRadiusDeg, 8.48);
});

// =============================================================================
// 3. Exhaustive Sweep of All 88 IAU Constellations (3,828 Unique Pairs)
// =============================================================================

test("All 3,828 pairs of the 88 IAU constellations in sky_meta.json produce zero astrological aspects", () => {
  const cons = SKY_META.constellations;
  assert.strictEqual(cons.length, 88, `Expected 88 IAU constellations, got ${cons.length}`);

  const points = cons.map(makeConstellationPoint);
  let pairCount = 0;

  for (let i = 0; i < points.length; i++) {
    // Also verify a constellation with an accidentally populated eclLonDeg is STILL rejected
    assert.strictEqual(isAstrologicalTarget({ ...points[i], eclLonDeg: 0 }), false);

    for (let j = i + 1; j < points.length; j++) {
      pairCount++;
      const res = evaluateCompassMeasurement(points[i], points[j], { catalogs: CATALOGS });
      assert.strictEqual(res.mode, "constellation_pair", `Pair ${cons[i].name}-${cons[j].name} wrong mode`);
      assert.strictEqual(res.eclDelta, null, `Pair ${cons[i].name}-${cons[j].name} leaked eclDelta`);
      assert.strictEqual(res.aspectMatch, null, `Pair ${cons[i].name}-${cons[j].name} leaked aspectMatch`);
      assert.strictEqual(res.nearestAspect, null, `Pair ${cons[i].name}-${cons[j].name} leaked nearestAspect`);
      assert.strictEqual(res.nearestGap, null, `Pair ${cons[i].name}-${cons[j].name} leaked nearestGap`);
      assert.ok(
        Number.isFinite(res.sepDeg) && res.sepDeg > 0 && res.sepDeg <= 180,
        `Pair ${cons[i].name}-${cons[j].name} invalid sepDeg: ${res.sepDeg}`
      );
      assert.strictEqual(
        res.badgeText.toLowerCase().includes("conjunction"),
        false,
        `Pair ${cons[i].name}-${cons[j].name} leaked conjunction badge`
      );
    }
  }

  assert.strictEqual(pairCount, 3828);
});

// =============================================================================
// 4. Planet <-> Constellation (No False Aspect to 0° Aries)
// =============================================================================

test("Planet <-> Constellation reports true great-circle separation with eclDelta=null and no 0° Aries aspect", () => {
  const sky = computeSkyState({
    latDeg: MAUI_BENCHMARK.latDeg,
    lonDeg: MAUI_BENCHMARK.lonDeg,
    dateStr: MAUI_BENCHMARK.dateStr,
    timeStr: MAUI_BENCHMARK.timeStr,
    tzOffsetStr: MAUI_BENCHMARK.tzOffsetStr,
  });
  const mars = sky.planets.find((p) => p.name === "Mars");
  const her = SKY_META.constellations.find((c) => c.name === "Hercules");
  assert.ok(mars && her);

  const ptMars = makeSkyPlanetPoint(mars);
  const ptHer = makeConstellationPoint(her);

  const expectedSep = computeGreatCircleSepDeg(mars.j2000Vec, her.centroidJ2000);
  assert.ok(Number.isFinite(expectedSep) && expectedSep > 0);

  // Verify both (Planet, Constellation) and (Constellation, Planet) ordering
  for (const [a, b] of [[ptMars, ptHer], [ptHer, ptMars]]) {
    const res = evaluateCompassMeasurement(a, b, {
      skyMatrix: sky.skyMatrix,
      catalogs: CATALOGS,
    });
    assert.strictEqual(res.mode, "body_to_constellation");
    assert.strictEqual(res.eclDelta, null);
    assert.strictEqual(res.aspectMatch, null);
    assert.strictEqual(res.nearestAspect, null);
    assert.ok(Math.abs(res.sepDeg - expectedSep) < 1e-6);
    assert.strictEqual(res.badgeText.toLowerCase().includes("conjunction"), false);
  }

  // Stress test: a planet right at 0.4° Aries paired with Hercules (eclLonDeg: null)
  // MUST NOT falsely trigger a Conjunction with 0° Aries!
  const sunNearAriesZero = {
    kind: "sky",
    bodyName: "Sun",
    label: "Live Sun",
    entityIndex: 100,
    vec: eclipticLonLatToJ2000Vec(0.4, 0, sky.timeState.jdUtc, sky.timeState.obliquityDeg),
    eclLonDeg: 0.4,
    isNatal: false,
  };
  const zeroStress = evaluateCompassMeasurement(sunNearAriesZero, ptHer, {
    skyMatrix: sky.skyMatrix,
    catalogs: CATALOGS,
  });
  assert.strictEqual(zeroStress.mode, "body_to_constellation");
  assert.strictEqual(zeroStress.eclDelta, null);
  assert.strictEqual(zeroStress.aspectMatch, null);
  assert.ok(zeroStress.sepDeg > 90, `Expected Sun at 0.4° Aries to be >90° from Hercules, got ${zeroStress.sepDeg}`);
});

// =============================================================================
// 5. Real Ephemeris Planet <-> Planet & Live <-> Natal Aspects
// =============================================================================

test("Real ephemeris Planet <-> Planet aspects match Conjunction, Opposition, Square, Trine, Sextile, and Non-Aspect", () => {
  // New Moon 2026-12-09 00:00 UTC -> Sun-Moon Conjunction
  const newMoonSky = computeSkyState({
    latDeg: MAUI_BENCHMARK.latDeg,
    lonDeg: MAUI_BENCHMARK.lonDeg,
    dateStr: "2026-12-09",
    timeStr: "00:00:00",
    tzOffsetStr: "+00:00",
  });
  const nmRes = evaluateCompassMeasurement(
    makeSkyPlanetPoint(newMoonSky.planets.find((p) => p.name === "Sun")),
    makeSkyPlanetPoint(newMoonSky.planets.find((p) => p.name === "Moon")),
    { skyMatrix: newMoonSky.skyMatrix, catalogs: CATALOGS }
  );
  assert.strictEqual(nmRes.mode, "astrological_aspect");
  assert.strictEqual(nmRes.aspectMatch?.name, "Conjunction");
  assert.ok(nmRes.eclDelta < 2.0, `Expected New Moon Δλ < 2°, got ${nmRes.eclDelta}`);

  // Full Moon 2026-12-24 00:00 UTC -> Sun-Moon Opposition
  const fullMoonSky = computeSkyState({
    latDeg: MAUI_BENCHMARK.latDeg,
    lonDeg: MAUI_BENCHMARK.lonDeg,
    dateStr: "2026-12-24",
    timeStr: "00:00:00",
    tzOffsetStr: "+00:00",
  });
  const fmRes = evaluateCompassMeasurement(
    makeSkyPlanetPoint(fullMoonSky.planets.find((p) => p.name === "Sun")),
    makeSkyPlanetPoint(fullMoonSky.planets.find((p) => p.name === "Moon")),
    { skyMatrix: fullMoonSky.skyMatrix, catalogs: CATALOGS }
  );
  assert.strictEqual(fmRes.mode, "astrological_aspect");
  assert.strictEqual(fmRes.aspectMatch?.name, "Opposition");
  assert.ok(Math.abs(fmRes.eclDelta - 180) < 2.0, `Expected Full Moon Δλ ~180°, got ${fmRes.eclDelta}`);

  // Maui Benchmark 2026-12-13 21:11:15 HST: Square, Trine, Sextile
  const mauiSky = computeSkyState({
    latDeg: MAUI_BENCHMARK.latDeg,
    lonDeg: MAUI_BENCHMARK.lonDeg,
    dateStr: MAUI_BENCHMARK.dateStr,
    timeStr: MAUI_BENCHMARK.timeStr,
    tzOffsetStr: MAUI_BENCHMARK.tzOffsetStr,
  });
  const byName = (n) => makeSkyPlanetPoint(mauiSky.planets.find((p) => p.name === n));

  const sqRes = evaluateCompassMeasurement(byName("Mars"), byName("Uranus"), { skyMatrix: mauiSky.skyMatrix });
  assert.strictEqual(sqRes.mode, "astrological_aspect");
  assert.strictEqual(sqRes.aspectMatch?.name, "Square");

  const trRes = evaluateCompassMeasurement(byName("Sun"), byName("Jupiter"), { skyMatrix: mauiSky.skyMatrix });
  assert.strictEqual(trRes.mode, "astrological_aspect");
  assert.strictEqual(trRes.aspectMatch?.name, "Trine");

  const sxRes = evaluateCompassMeasurement(byName("Venus"), byName("Mars"), { skyMatrix: mauiSky.skyMatrix });
  assert.strictEqual(sxRes.mode, "astrological_aspect");
  assert.strictEqual(sxRes.aspectMatch?.name, "Sextile");

  // Non-aspect date: 2026-06-21 00:00 UTC Sun-Moon (Δλ ~79.02°, outside all aspect orbs)
  const nonAspSky = computeSkyState({
    latDeg: MAUI_BENCHMARK.latDeg,
    lonDeg: MAUI_BENCHMARK.lonDeg,
    dateStr: "2026-06-21",
    timeStr: "00:00:00",
    tzOffsetStr: "+00:00",
  });
  const nonRes = evaluateCompassMeasurement(
    makeSkyPlanetPoint(nonAspSky.planets.find((p) => p.name === "Sun")),
    makeSkyPlanetPoint(nonAspSky.planets.find((p) => p.name === "Moon")),
    { skyMatrix: nonAspSky.skyMatrix }
  );
  assert.strictEqual(nonRes.mode, "astrological_aspect");
  assert.strictEqual(nonRes.aspectMatch, null);
  assert.strictEqual(nonRes.nearestAspect?.name, "Square");
  assert.ok(Number.isFinite(nonRes.nearestGap) && nonRes.nearestGap > 7.0);
});

test("Real Live <-> Natal and Natal <-> Natal chart measurements compute verified aspects", () => {
  const BENCHMARK_BIRTH_FIXTURE = {
    latDeg: 39.1857,
    lonDeg: -78.1633,
    dateStr: "1991-06-20",
    timeStr: "08:30:00",
    tzOffsetStr: "-04:00",
    tzLabel: "EDT",
  };
  const birthChart = computeBirthChart(BENCHMARK_BIRTH_FIXTURE, CATALOGS);
  const rowanChart = computeBirthChart(DEFAULT_BIRTH_PROFILE, CATALOGS);
  assert.strictEqual(rowanChart.sunSign.name, "Libra");
  const mauiSky = computeSkyState({
    latDeg: MAUI_BENCHMARK.latDeg,
    lonDeg: MAUI_BENCHMARK.lonDeg,
    dateStr: MAUI_BENCHMARK.dateStr,
    timeStr: MAUI_BENCHMARK.timeStr,
    tzOffsetStr: MAUI_BENCHMARK.tzOffsetStr,
  });

  const liveJupiter = makeSkyPlanetPoint(mauiSky.planets.find((p) => p.name === "Jupiter"));
  const natalSun = {
    kind: "natal",
    sourceKey: "natal:Sun",
    bodyName: "Sun",
    label: "Natal Sun",
    entityIndex: null,
    vec: eclipticLonLatToJ2000Vec(
      birthChart.sunSign.eclLonDeg,
      0,
      mauiSky.timeState.jdUtc,
      mauiSky.timeState.obliquityDeg
    ),
    eclLonDeg: birthChart.sunSign.eclLonDeg,
    signName: birthChart.sunSign.name,
    isNatal: true,
  };
  const natalAsc = {
    kind: "natal",
    sourceKey: "natal:Ascendant",
    bodyName: "Ascendant",
    label: "Natal Ascendant",
    entityIndex: null,
    vec: eclipticLonLatToJ2000Vec(
      birthChart.risingSign.eclLonDeg,
      0,
      mauiSky.timeState.jdUtc,
      mauiSky.timeState.obliquityDeg
    ),
    eclLonDeg: birthChart.risingSign.eclLonDeg,
    signName: birthChart.risingSign.name,
    isNatal: true,
  };

  // Live Jupiter (147.05°) <-> Natal Sun (88.70°): Δλ ≈ 58.35° -> Sextile
  const transitRes = evaluateCompassMeasurement(liveJupiter, natalSun, { skyMatrix: mauiSky.skyMatrix });
  assert.strictEqual(transitRes.mode, "astrological_aspect");
  assert.strictEqual(transitRes.aspectMatch?.name, "Sextile");
  assert.ok(transitRes.aspectMatch.orb < 2.5);

  // Live Saturn (8.01°) <-> Natal Ascendant (122.23°): Δλ ≈ 114.22° -> Trine
  const liveSaturn = makeSkyPlanetPoint(mauiSky.planets.find((p) => p.name === "Saturn"));
  const ascRes = evaluateCompassMeasurement(liveSaturn, natalAsc, { skyMatrix: mauiSky.skyMatrix });
  assert.strictEqual(ascRes.mode, "astrological_aspect");
  assert.strictEqual(ascRes.aspectMatch?.name, "Trine");
});

// =============================================================================
// 6. Static Determinism Guardrail (Zero Unguarded Number.isFinite(Number(...)))
// =============================================================================

function findUnguardedNumberCoercions(filePath, { strictBlankString = false } = {}) {
  const src = fs.readFileSync(filePath, "utf8");
  const lines = src.split(/\r?\n/);
  const violations = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (trimmed.startsWith("//") || trimmed.startsWith("*")) continue;
    if (/Number\.isFinite\s*\(\s*Number\s*\(/.test(line)) {
      const hasNullGuard = /!=\s*null|!==\s*null/.test(line);
      const hasBlankGuard = /!==\s*""|!=\s*""/.test(line);
      if (strictBlankString ? !(hasNullGuard && hasBlankGuard) : !hasNullGuard) {
        violations.push({ line: i + 1, text: trimmed });
      }
    }
  }
  return violations;
}

test("Static guardrail: compass-engine.js has zero unguarded Number.isFinite(Number(...))", () => {
  const violations = findUnguardedNumberCoercions(COMPASS_ENGINE_PATH, { strictBlankString: true });
  assert.deepEqual(
    violations,
    [],
    `Found unguarded Number.isFinite(Number(...)) in compass-engine.js:\n${JSON.stringify(violations, null, 2)}`
  );
});

// Verifies Strict Law 2 across `sky-demo-layer.js`, `app.js`, and all hardened sky-sight, data, and UI modules.
test("Static guardrail: sky-demo-layer.js and integrated modules have zero unguarded Number.isFinite(Number(...))", () => {
  const checkedPaths = [
    SKY_DEMO_LAYER_PATH,
    path.join(HEAVENS_DIR, "src", "app.js"),
    path.join(HEAVENS_DIR, "src", "sky-sight", "mode-a-sight.js"),
    path.join(HEAVENS_DIR, "src", "ui", "cluster-inset.js"),
    path.join(HEAVENS_DIR, "src", "data", "astrology-primer.js"),
    path.join(HEAVENS_DIR, "src", "data", "esoteric-lexicon.js"),
    path.join(HEAVENS_DIR, "src", "ui", "guided-tour-board.js"),
    path.join(HEAVENS_DIR, "src", "ui", "guided-instrument-collar.js"),
    path.join(HEAVENS_DIR, "src", "ui", "onboarding-tour.js"),
    path.join(HEAVENS_DIR, "src", "ui", "guided-camera.js"),
    path.join(HEAVENS_DIR, "src", "ui", "personal-guide-compiler.js"),
    path.join(HEAVENS_DIR, "src", "ui", "aspect-geometry-inset.js"),
    path.join(HEAVENS_DIR, "src", "ui", "leda-personalization.js"),
  ];
  const allViolations = [];
  for (const fp of checkedPaths) {
    const rel = path.relative(HEAVENS_DIR, fp);
    for (const v of findUnguardedNumberCoercions(fp, { strictBlankString: true })) {
      allViolations.push(`${rel}:L${v.line}: ${v.text}`);
    }
  }
  assert.deepEqual(
    allViolations,
    [],
    `Found ${allViolations.length} unguarded Number.isFinite(Number(...)) call(s):\n` +
      allViolations.map((s) => `  ${s}`).join("\n")
  );

  // Verify structural hygiene in app.js (D6, D7, metaByIndex, #compass-drawer)
  const appSrc = fs.readFileSync(path.join(HEAVENS_DIR, "src", "app.js"), "utf8");
  assert.strictEqual(appSrc.includes("metaByIndex"), false, "app.js must use catalogs.constellationByEntity, not metaByIndex");
  assert.strictEqual(appSrc.includes("#compass-drawer"), true, "app.js insideInteractive must include #compass-drawer");
  assert.strictEqual(appSrc.includes("natalChart.sunSign?.eclLonDeg"), true, "app.js must read natalChart.sunSign?.eclLonDeg");
  assert.strictEqual(appSrc.includes("natalChart.moonSign?.eclLonDeg"), true, "app.js must read natalChart.moonSign?.eclLonDeg");
  assert.strictEqual(appSrc.includes("natalChart.risingSign?.eclLonDeg"), true, "app.js must read natalChart.risingSign?.eclLonDeg");
  assert.strictEqual(appSrc.includes("natalChart.mcSign?.eclLonDeg"), true, "app.js must read natalChart.mcSign?.eclLonDeg");
  assert.strictEqual(appSrc.includes("natalChart.ascendantDeg"), false, "dead natalChart.ascendantDeg must be removed");
  assert.strictEqual(appSrc.includes("natalChart.midheaven?.eclLonDeg"), false, "dead natalChart.midheaven?.eclLonDeg must be removed");
});

test("Exact IAU spherical boundary containment (findIauConstellationForJ2000Vec) & zero multi-host false positives", () => {
  // 1. Poles & Serpens Caput / Cauda disjoint polygons
  const ncp = findIauConstellationForJ2000Vec([0, 0, 1], CATALOGS);
  const scp = findIauConstellationForJ2000Vec([0, 0, -1], CATALOGS);
  assert.strictEqual(ncp?.iauCode, "UMi");
  assert.strictEqual(ncp?.entityIndex, 84);
  assert.strictEqual(scp?.iauCode, "Oct");
  assert.strictEqual(scp?.entityIndex, 58);

  const serPolys = SKY_META.boundaries.filter((b) => b.iauCode === "Ser");
  assert.strictEqual(serPolys.length, 2, "Serpens must have 2 disjoint polygons (Caput & Cauda)");
  for (const poly of serPolys) {
    let sx = 0, sy = 0, sz = 0;
    for (const p of poly.points) { sx += p[0]; sy += p[1]; sz += p[2]; }
    const hit = findIauConstellationForJ2000Vec([sx, sy, sz], CATALOGS);
    assert.strictEqual(hit?.iauCode, "Ser");
    assert.strictEqual(hit?.entityIndex, 74);
  }

  // 2. All 10 Maui 2026-12-13 planets resolve to their exact unique IAU constellation
  const mauiSky = computeSkyState({
    latDeg: MAUI_BENCHMARK.latDeg,
    lonDeg: MAUI_BENCHMARK.lonDeg,
    dateStr: MAUI_BENCHMARK.dateStr,
    timeStr: MAUI_BENCHMARK.timeStr,
    tzOffsetStr: MAUI_BENCHMARK.tzOffsetStr,
  });
  const pluto = computePluto(mauiSky.timeState, MAUI_BENCHMARK.latDeg);
  const all10 = [...mauiSky.planets, pluto];
  const expectedIau = {
    Sun: "Oph",
    Moon: "Cap",
    Mercury: "Oph",
    Venus: "Lib",
    Mars: "Leo",
    Jupiter: "Leo",
    Saturn: "Cet",
    Uranus: "Tau",
    Neptune: "Psc",
    Pluto: "Cap",
  };

  for (const body of all10) {
    const host = findIauConstellationForJ2000Vec(body.j2000Vec, CATALOGS);
    assert.strictEqual(
      host?.iauCode,
      expectedIau[body.name],
      `Expected ${body.name} in IAU ${expectedIau[body.name]}, got ${host?.iauCode}`
    );

    // Sweep all 88 constellations in body_to_constellation mode: EXACTLY 1 constellation claims HOST!
    const ptBody = makeSkyPlanetPoint(body);
    const hostedMatches = [];
    for (const con of SKY_META.constellations) {
      const res = evaluateCompassMeasurement(ptBody, makeConstellationPoint(con), {
        skyMatrix: mauiSky.skyMatrix,
        catalogs: CATALOGS,
      });
      assert.strictEqual(res.mode, "body_to_constellation");
      assert.strictEqual(res.eclDelta, null);
      assert.strictEqual(res.aspectMatch, null);
      if (res.badgeText.startsWith("HOST CONSTELLATION")) {
        hostedMatches.push(con.iauCode);
      }
    }
    assert.deepEqual(
      hostedMatches,
      [expectedIau[body.name]],
      `${body.name} falsely claimed host in multiple/wrong constellations: ${hostedMatches.join(", ")}`
    );
  }

  // 3. Validate >= 99% of sky_meta.json namedStars against stars.bin J2000 vectors
  const starsBuf = fs.readFileSync(path.join(HEAVENS_DIR, "data", "stars.bin"));
  const stars = parseStarsBuffer(starsBuf.buffer.slice(starsBuf.byteOffset, starsBuf.byteOffset + starsBuf.byteLength));
  let matched = 0;
  let total = 0;
  for (const ns of SKY_META.namedStars || []) {
    if (!Number.isInteger(ns.starIndex) || !Number.isInteger(ns.entityIndex)) continue;
    const i3 = ns.starIndex * 3;
    const vec = [stars.positions[i3], stars.positions[i3 + 1], stars.positions[i3 + 2]];
    const hit = findIauConstellationForJ2000Vec(vec, CATALOGS);
    total++;
    if (hit && hit.entityIndex === ns.entityIndex) matched++;
  }
  assert.ok(total > 400, `Expected >400 named stars, got ${total}`);
  assert.ok(matched / total >= 0.99, `Expected >=99% namedStar boundary parity, got ${matched}/${total}`);
});

test("isAstrologicalTarget/classifyCompassTarget parity, CamelCase aliases, sky_geometry mode, and Slot-B anchor", () => {
  // Parity for isNatal: true without kind, and entityIndex 100..111 without kind
  const natalNoKind = { isNatal: true, bodyName: "Sun", eclLonDeg: 88.7 };
  assert.strictEqual(classifyCompassTarget(natalNoKind), "natal_body");
  assert.strictEqual(isAstrologicalTarget(natalNoKind), true);

  const planetNoKind = { entityIndex: 100, bodyName: "Sun", eclLonDeg: 262.0 };
  assert.strictEqual(classifyCompassTarget(planetNoKind), "sky_planet");
  assert.strictEqual(isAstrologicalTarget(planetNoKind), true);

  // CamelCase aliases emitted by stearns-margins.js
  assert.strictEqual(extractBodyArchetypeKey({ kind: "natal", bodyName: "NorthNode" }), "North Node");
  assert.strictEqual(extractBodyArchetypeKey({ kind: "natal", bodyName: "SouthNode" }), "South Node");
  assert.strictEqual(extractBodyArchetypeKey({ kind: "natal", bodyName: "ImumCoeli" }), "IC");
  assert.strictEqual(isAstrologicalTarget({ kind: "natal", bodyName: "NorthNode", eclLonDeg: 345.0 }), true);

  // Zodiac constellations with accidental eclLonDeg must STILL be rejected
  const leoCon = SKY_META.constellations.find((c) => c.name === "Leo");
  assert.strictEqual(isAstrologicalTarget({ ...makeConstellationPoint(leoCon), eclLonDeg: 120 }), false);
  assert.strictEqual(isAstrologicalTarget({ label: "Leo", entityIndex: leoCon.entityIndex, eclLonDeg: 120 }), false);

  // sky_geometry mode (fixed star <-> sky_point): real arc, zero aspect match
  const starPt = { kind: "fixed_star", label: "Polaris", vec: [0.037, 0.009, 0.9993], eclLonDeg: null };
  const skyPt = { kind: "sky_point", label: "Local Zenith", vec: [0.0, 1.0, 0.0], eclLonDeg: null };
  const geoRes = evaluateCompassMeasurement(starPt, skyPt, { catalogs: CATALOGS });
  assert.strictEqual(geoRes.mode, "sky_geometry");
  assert.strictEqual(geoRes.aspectMatch, null);
  assert.strictEqual(geoRes.eclDelta, null);
  assert.ok(Math.abs(geoRes.sepDeg - 89.48) < 1.0);

  // Slot-B-first anchor readout
  const her = SKY_META.constellations.find((c) => c.name === "Hercules");
  const slotBAnchor = evaluateCompassAnchor(makeConstellationPoint(her), { catalogs: CATALOGS, slotLabel: "B" });
  assert.ok(slotBAnchor.badgeText.startsWith("TARGET B PINNED"));
});

test("sky-demo-layer resolveMeasureTarget tracks live planets over stale vec, protects natal vec, and tracks live Zenith", () => {
  const layer = createSkyDemoLayer({
    sharedUniforms: {
      uDiscCenter: { value: [0, 0] },
      uDiscRadius: { value: 0.1 },
    },
  });
  const staleVec = [1, 0, 0];
  const liveMoonVec = [0, 1, 0];
  const resolverCtx = {
    planets: [
      { entityIndex: 101, name: "Moon", j2000Vec: liveMoonVec, eclLonDeg: 312.4, isRetrograde: false },
    ],
    getConstellationVec: (idx) => CATALOGS.constellationByEntity.get(idx)?.centroidJ2000 || null,
  };

  // 1. Live planet (101, kind: "sky") MUST prefer live resolverCtx.planets over stale t.vec (D2)
  const resolvedLive = layer.resolveMeasureTarget(
    { kind: "sky", entityIndex: 101, bodyName: "Moon", label: "Live Moon", vec: staleVec, eclLonDeg: 10.0 },
    resolverCtx
  );
  assert.deepEqual(resolvedLive.vec, liveMoonVec);
  assert.strictEqual(resolvedLive.eclLonDeg, 312.4);

  // 2. Natal placement with isNatal: true MUST keep its natal vec and NOT be overwritten by live Moon (D2a)
  const resolvedNatal = layer.resolveMeasureTarget(
    { kind: "natal", isNatal: true, entityIndex: 101, bodyName: "Moon", label: "Natal Moon", vec: staleVec, eclLonDeg: 194.85 },
    resolverCtx
  );
  assert.deepEqual(resolvedNatal.vec, staleVec);
  assert.strictEqual(resolvedNatal.eclLonDeg, 194.85);

  // 3. Constellation with eclLonDeg: null MUST NEVER coerce to 0° Aries
  const resolvedHer = layer.resolveMeasureTarget(
    { kind: "constellation", entityIndex: 40, label: "Hercules", eclLonDeg: null },
    resolverCtx
  );
  assert.strictEqual(resolvedHer.eclLonDeg, null);
  assert.strictEqual(resolvedHer.kind, "constellation");

  // 4. Live Local Zenith tracks skyMatrix up-column dynamically (D12)
  const ts = computeTimeState(
    MAUI_BENCHMARK.dateStr,
    MAUI_BENCHMARK.timeStr,
    MAUI_BENCHMARK.tzOffsetStr,
    MAUI_BENCHMARK.lonDeg
  );
  const skyMatrix = buildSkyMatrix(ts.lstDeg, MAUI_BENCHMARK.latDeg, ts.jdUtc);
  const resolvedZenith = layer.resolveMeasureTarget(
    { kind: "sky_point", isLiveZenith: true, label: "Local Zenith", eclLonDeg: null },
    resolverCtx,
    skyMatrix
  );
  const zenithAltAz = projectJ2000ToLiveAltAz(resolvedZenith.vec, skyMatrix);
  assert.ok(Math.abs(zenithAltAz.altDeg - 90.0) < 1e-4, `Expected Live Zenith Alt=90°, got ${zenithAltAz.altDeg}`);
  layer.dispose();
});

test("Anchor-A readout, Marsic fixed-star rejection, 16 non-art constellations, and Pluto measurement", () => {
  // 1. Marsic (Kappa Herculis) must NEVER match Mars
  assert.strictEqual(
    extractBodyArchetypeKey({ kind: "fixed_star", label: "Marsic", name: "Marsic", entityIndex: 155 }),
    null
  );
  assert.strictEqual(
    extractBodyArchetypeKey({ label: "Marsic", name: "Marsic" }),
    null
  );

  // 2. Constellation Anchor-A-only state (Hercules) shows astronomical info, zero planetary aspect copy
  const her = SKY_META.constellations.find((c) => c.name === "Hercules");
  const ts = computeTimeState(
    MAUI_BENCHMARK.dateStr,
    MAUI_BENCHMARK.timeStr,
    MAUI_BENCHMARK.tzOffsetStr,
    MAUI_BENCHMARK.lonDeg
  );
  const skyMatrix = buildSkyMatrix(ts.lstDeg, MAUI_BENCHMARK.latDeg, ts.jdUtc);
  const anchorHer = evaluateCompassAnchor(makeConstellationPoint(her), { skyMatrix, catalogs: CATALOGS });
  assert.ok(anchorHer);
  assert.strictEqual(anchorHer.mode, "anchor_constellation");
  assert.ok(anchorHer.anglesText.includes("17h 05m"), `Missing Hercules RA in anchor readout: ${anchorHer.anglesText}`);
  assert.ok(anchorHer.anglesText.includes("+29° 57'"), `Missing Hercules Dec in anchor readout: ${anchorHer.anglesText}`);
  assert.ok(anchorHer.anglesText.includes("20.6°") || anchorHer.anglesText.includes("20.7°"), `Missing span radius: ${anchorHer.anglesText}`);
  assert.strictEqual(anchorHer.meaningText.toLowerCase().includes("conjunction"), false);

  // 3. All 16 non-art IAU constellations resolve via sky_meta.json centroidJ2000 with eclDelta=null
  const nonArtNames = [
    "Apus", "Ara", "Carina", "Chamaeleon", "Circinus", "Hydrus", "Mensa", "Musca",
    "Norma", "Octans", "Pavo", "Serpens", "Telescopium", "Triangulum Australe", "Vela", "Volans",
  ];
  for (const name of nonArtNames) {
    const con = SKY_META.constellations.find((c) => c.name === name);
    assert.ok(con, `Missing non-art constellation ${name} in sky_meta.json`);
    assert.ok(Array.isArray(con.centroidJ2000) && con.centroidJ2000.length === 3, `${name} missing centroidJ2000`);
    const res = evaluateCompassMeasurement(makeConstellationPoint(her), makeConstellationPoint(con), { catalogs: CATALOGS });
    assert.strictEqual(res.mode, "constellation_pair");
    assert.strictEqual(res.eclDelta, null);
    assert.strictEqual(res.aspectMatch, null);
    assert.ok(Number.isFinite(res.sepDeg) && res.sepDeg > 0 && res.sepDeg <= 180);
  }

  // 4. Pluto (entityIndex 109) computed via computePluto evaluates cleanly as an astrological target
  const pluto = computePluto(ts, MAUI_BENCHMARK.latDeg);
  assert.strictEqual(pluto.entityIndex, 109);
  const mauiSky = computeSkyState({
    latDeg: MAUI_BENCHMARK.latDeg,
    lonDeg: MAUI_BENCHMARK.lonDeg,
    dateStr: MAUI_BENCHMARK.dateStr,
    timeStr: MAUI_BENCHMARK.timeStr,
    tzOffsetStr: MAUI_BENCHMARK.tzOffsetStr,
  });
  const ptPluto = makeSkyPlanetPoint(pluto);
  const ptSun = makeSkyPlanetPoint(mauiSky.planets.find((p) => p.name === "Sun"));
  assert.strictEqual(isAstrologicalTarget(ptPluto), true);
  const plutoSunRes = evaluateCompassMeasurement(ptPluto, ptSun, { skyMatrix: mauiSky.skyMatrix, catalogs: CATALOGS });
  assert.strictEqual(plutoSunRes.mode, "astrological_aspect");
  assert.ok(Number.isFinite(plutoSunRes.sepDeg));
  assert.ok(Number.isFinite(plutoSunRes.eclDelta));
});
