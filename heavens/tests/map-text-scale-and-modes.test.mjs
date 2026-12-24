#!/usr/bin/env node
/**
 * Map of the Heavens — Sky Map Typography Scaling, Detail Modes & Deep-Sky Catalog Test Suite
 * ===========================================================================================
 * Runs directly in Node (`node --test heavens/tests/map-text-scale-and-modes.test.mjs`).
 *
 * Verifies:
 *   1. Strict Law 2 null guards & [0.85, 1.65] clamping for `mapTextScale`.
 *   2. Real astronomical J2000 deep-sky catalog provenance (Law 1), strict astronomy
 *      domain separation (`eclLonDeg: null`, Law 3), and exact stereographic projection (`altDeg > 6°`).
 *   3. Proportional label bounding-box scaling & ZERO overlaps across `mapTextScale = 1.0, 1.35, 1.60`
 *      in ALL modes (`full`, `veiled`, `stars`, `deep`, and legacy `figures` -> `deep`),
 *      tested across BOTH Northern (Maui Dec 2026) and Southern (Sydney Jun 2026) skies.
 *   4. Crisp analytical leader lines anchored to exact target coordinates for displaced
 *      planets, stars, deep-sky objects, and constellations.
 *   5. Upgraded `veiled` mode highlighting 12 zodiac + active transit constellations (~1.18x boost,
 *      reduced clutter on minor constellations).
 *   6. Deep-sky engraved marker geometry & role tint palette parity.
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { MAUI_BENCHMARK, SHEET, uvToMeters } from "../src/contracts.js";
import { computeSkyState } from "../src/ephemeris/ephemeris.js";
import {
  parseStarsBuffer,
  parseConstellationsBuffer,
  parseMilkyWayBuffer,
} from "../src/ephemeris/catalog-loader.js";
import {
  DEEP_SKY_CATALOG,
  DEEP_SKY_TYPES,
  j2000RaDecToUnitVec,
  projectVisibleDeepSkyObjects,
  getDeepSkyObjectById,
} from "../src/data/deep-sky-catalog.js";
import {
  MAP_TEXT_SCALE_MIN,
  MAP_TEXT_SCALE_MAX,
  VEILED_HIGHLIGHT_BOOST,
  ZODIAC_IAU_CODES,
  parseMapTextScaleOrNull,
  clampMapTextScale,
  normalizeSkyDetailMode,
  normalizeVeiledHighlights,
  computeLeaderLineSegment,
  solveSkyLabels,
  auditLabelSolution,
  pointToObbDistM,
} from "../src/layout/label-solver.js";
import { buildDeepSkyMarkersData } from "../src/layout/layout-renderer.js";
import { encodeLabelRoleTint, getRoleTintPaletteForPreset } from "../src/layout/text-atlas.js";
import * as layoutIndex from "../src/layout/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, "../data");

const meta = JSON.parse(fs.readFileSync(path.join(dataDir, "sky_meta.json"), "utf8"));
const catalogs = {
  stars: parseStarsBuffer(fs.readFileSync(path.join(dataDir, "stars.bin"))),
  constellations: parseConstellationsBuffer(fs.readFileSync(path.join(dataDir, "constellations.bin"))),
  milkyway: parseMilkyWayBuffer(fs.readFileSync(path.join(dataDir, "milkyway.bin"))),
  meta,
  constellationByEntity: new Map(meta.constellations.map((c) => [c.entityIndex, c])),
  constellationByCode: new Map(meta.constellations.map((c) => [c.iauCode.toLowerCase(), c])),
  namedStarByIndex: new Map(meta.namedStars.map((ns) => [ns.starIndex, ns])),
};

const mauiSky = computeSkyState({
  latDeg: MAUI_BENCHMARK.latDeg,
  lonDeg: MAUI_BENCHMARK.lonDeg,
  dateStr: MAUI_BENCHMARK.dateStr,
  timeStr: MAUI_BENCHMARK.timeStr,
  tzOffsetStr: MAUI_BENCHMARK.tzOffsetStr,
}, catalogs);

// Second real observer sky: Sydney Southern Hemisphere winter evening (Omega Centauri, Carina, LMC, Lagoon/Trifid!)
const sydneySky = computeSkyState({
  latDeg: -33.8688,
  lonDeg: 151.2093,
  dateStr: "2026-06-21",
  timeStr: "21:30:00",
  tzOffsetStr: "+10:00",
}, catalogs);

// ---------------------------------------------------------------------------
// 1. Law 2 Null Guards, Clamping & Mode Normalization
// ---------------------------------------------------------------------------
test("Law 2 null guards & [0.85, 1.65] clamping on mapTextScale", () => {
  const invalidInputs = [null, undefined, "", "   ", false, true, {}, [], NaN, Infinity, -Infinity, "abc"];
  for (const bad of invalidInputs) {
    assert.equal(parseMapTextScaleOrNull(bad), null, `parseMapTextScaleOrNull(${JSON.stringify(bad)}) must return null`);
    assert.equal(clampMapTextScale(bad), 1.0, `clampMapTextScale(${JSON.stringify(bad)}) must fall back to 1.0`);
  }
  assert.equal(parseMapTextScaleOrNull(0), MAP_TEXT_SCALE_MIN, "finite 0 clamps to 0.85 (valid numeric input)");
  assert.equal(parseMapTextScaleOrNull(0.2), MAP_TEXT_SCALE_MIN);
  assert.equal(parseMapTextScaleOrNull(0.85), 0.85);
  assert.equal(parseMapTextScaleOrNull(1.0), 1.0);
  assert.equal(parseMapTextScaleOrNull("1.35"), 1.35);
  assert.equal(parseMapTextScaleOrNull(1.60), 1.60);
  assert.equal(parseMapTextScaleOrNull(2.8), MAP_TEXT_SCALE_MAX);

  assert.equal(normalizeSkyDetailMode("full"), "full");
  assert.equal(normalizeSkyDetailMode("veiled"), "veiled");
  assert.equal(normalizeSkyDetailMode("stars"), "stars");
  assert.equal(normalizeSkyDetailMode("deep"), "deep");
  assert.equal(normalizeSkyDetailMode("figures"), "deep", "Legacy 'figures' maps cleanly to 'deep'");
  assert.equal(normalizeSkyDetailMode("deep_sky"), "deep");
  assert.equal(normalizeSkyDetailMode(null), "full");
  assert.equal(normalizeSkyDetailMode(undefined), "full");
});

// ---------------------------------------------------------------------------
// 2. Real J2000 Deep-Sky Catalog (Law 1, Law 2, Law 3) & Exact Projection
// ---------------------------------------------------------------------------
test("Deep-sky catalog has >= 20 real J2000 objects, strict Law 3 domain separation & exact stereographic projection", () => {
  assert.ok(DEEP_SKY_CATALOG.length >= 20 && DEEP_SKY_CATALOG.length <= 24, `Expected 20..24 deep-sky objects, got ${DEEP_SKY_CATALOG.length}`);
  const validTypes = new Set(Object.values(DEEP_SKY_TYPES));

  for (const obj of DEEP_SKY_CATALOG) {
    assert.ok(obj.id && obj.designation && obj.name, `Missing identity fields on ${JSON.stringify(obj)}`);
    assert.ok(validTypes.has(obj.type), `Invalid type ${obj.type} on ${obj.id}`);
    assert.equal(obj.kind, "deep_sky", "Law 3: kind must be deep_sky");
    assert.equal(obj.eclLonDeg, null, `Law 3: deep-sky object ${obj.id} must have eclLonDeg === null`);
    assert.ok(obj.raDeg >= 0 && obj.raDeg < 360, `RA out of range for ${obj.id}`);
    assert.ok(obj.decDeg >= -90 && obj.decDeg <= 90, `Dec out of range for ${obj.id}`);
    assert.ok(Math.abs(obj.raDeg - obj.raHours * 15.0) < 0.01, `RA hours/deg mismatch for ${obj.id}`);
    const len = Math.hypot(obj.j2000Vec[0], obj.j2000Vec[1], obj.j2000Vec[2]);
    assert.ok(Math.abs(len - 1.0) < 1e-6, `Non-unit j2000Vec on ${obj.id}: len=${len}`);
  }

  // Canonical J2000 spot checks (SIMBAD/Messier published coordinates)
  const m31 = getDeepSkyObjectById("M31");
  assert.ok(m31 && m31.type === "galaxy");
  assert.ok(Math.abs(m31.raDeg - 10.685) < 0.05 && Math.abs(m31.decDeg - 41.269) < 0.05);

  const m42 = getDeepSkyObjectById("M42");
  assert.ok(m42 && m42.type === "nebula");
  assert.ok(Math.abs(m42.raDeg - 83.822) < 0.05 && Math.abs(m42.decDeg - (-5.391)) < 0.05);

  const m45 = getDeepSkyObjectById("M45");
  assert.ok(m45 && m45.type === "cluster");
  assert.ok(Math.abs(m45.raDeg - 56.85) < 0.05 && Math.abs(m45.decDeg - 24.117) < 0.05);

  const lmc = getDeepSkyObjectById("LMC");
  assert.ok(lmc && lmc.type === "galaxy");
  assert.ok(Math.abs(lmc.raDeg - 80.894) < 0.05 && Math.abs(lmc.decDeg - (-69.756)) < 0.05);

  // Law 2 guard on projection inputs
  assert.equal(j2000RaDecToUnitVec(null, 10), null);
  assert.equal(j2000RaDecToUnitVec(10, undefined), null);
  assert.deepEqual(projectVisibleDeepSkyObjects(null), []);
  assert.deepEqual(projectVisibleDeepSkyObjects({ skyMatrix: [1, 2, null, 4, 5, 6, 7, 8, 9] }), []);

  // Exact stereographic projection check on Maui Dec 2026 sky
  const mauiDsos = projectVisibleDeepSkyObjects(mauiSky, { catalogs, minAltDeg: 6.0 });
  assert.ok(mauiDsos.length >= 6, `Expected >= 6 visible DSOs on Maui Dec 2026 sky, got ${mauiDsos.length}`);
  const mauiIds = new Set(mauiDsos.map((d) => d.id));
  assert.ok(mauiIds.has("m31") && mauiIds.has("m42") && mauiIds.has("m45") && mauiIds.has("m33"), "Maui winter sky must show M31, M33, M42, M45");

  const M = mauiSky.skyMatrix;
  for (const d of mauiDsos) {
    assert.ok(d.altDeg > 6.0, `${d.designation} must be > 6° altitude, got ${d.altDeg}`);
    assert.ok(d.r <= 0.94, `${d.designation} must be inside r <= 0.94, got ${d.r}`);
    const [ex, ey, ez] = d.j2000Vec;
    const e = M[0] * ex + M[3] * ey + M[6] * ez;
    const n = M[1] * ex + M[4] * ey + M[7] * ez;
    const up = M[2] * ex + M[5] * ey + M[8] * ez;
    const expU = -e / (1.0 + up);
    const expV = n / (1.0 + up);
    const [expXM, expYM] = uvToMeters(expU, expV);
    assert.ok(Math.abs(d.u - expU) < 1e-4 && Math.abs(d.v - expV) < 1e-4, `${d.designation} stereographic UV mismatch`);
    assert.ok(Math.abs(d.xM - expXM) < 1e-5 && Math.abs(d.yM - expYM) < 1e-5, `${d.designation} sheet meter mismatch`);
  }

  // Southern hemisphere check: Sydney winter sky must show Omega Centauri, Carina Nebula, Lagoon/Trifid
  const sydneyDsos = projectVisibleDeepSkyObjects(sydneySky, { catalogs, minAltDeg: 6.0 });
  const sydIds = new Set(sydneyDsos.map((d) => d.id));
  assert.ok(sydIds.has("ngc5139") && sydIds.has("ngc3372") && sydIds.has("m8"), "Sydney winter sky must show Omega Centauri, Carina Nebula & Lagoon Nebula");

  // Engraved deep-sky marker geometry builder produces clean finite line segments for all 3 types
  const markers = buildDeepSkyMarkersData(mauiDsos);
  assert.ok(markers.segmentCount >= mauiDsos.length * 10, `Expected engraved marker segments, got ${markers.segmentCount}`);
  for (let i = 0; i < markers.positions.length; i++) {
    assert.ok(Number.isFinite(markers.positions[i]), "Marker vertex coordinate must be finite");
  }
});

// ---------------------------------------------------------------------------
// 3. Zero Overlaps & Proportional Bounding-Box Scaling at 1.0, 1.35, 1.60
// ---------------------------------------------------------------------------
test("Zero overlaps & proportional bounding-box scaling across mapTextScale = 1.0, 1.35, 1.60 in all modes", () => {
  const scales = [1.0, 1.35, 1.60];
  const modes = ["full", "veiled", "stars", "deep", "figures"];

  for (const sky of [mauiSky, sydneySky]) {
    const skyName = sky === mauiSky ? "Maui" : "Sydney";
    for (const mode of modes) {
      const byScale = new Map();
      for (const scale of scales) {
        const sol = solveSkyLabels({
          skyState: sky,
          catalogs,
          mapTextScale: scale,
          skyDetailMode: mode,
          veiledHighlights: ["Ori", "And", "Sco"],
        });
        const audit = auditLabelSolution(sol, { skyState: sky, catalogs });
        assert.equal(audit.pairwiseOverlaps.length, 0, `${skyName} ${mode}@${scale}: overlaps=${JSON.stringify(audit.pairwiseOverlaps)}`);
        assert.equal(audit.star14Collisions.length, 0, `${skyName} ${mode}@${scale}: star14=${JSON.stringify(audit.star14Collisions)}`);
        assert.equal(audit.railroadCollisions.length, 0, `${skyName} ${mode}@${scale}: rails=${JSON.stringify(audit.railroadCollisions)}`);
        assert.equal(audit.rimViolations.length, 0, `${skyName} ${mode}@${scale}: rim=${JSON.stringify(audit.rimViolations)}`);
        byScale.set(scale, sol);
      }

      // Verify genuine proportional scaling across 1.0 -> 1.35 -> 1.60 on shared labels!
      const s100 = byScale.get(1.0);
      const s135 = byScale.get(1.35);
      const s160 = byScale.get(1.60);
      const map100 = new Map(s100.labels.map((l) => [l.id, l]));
      const map135 = new Map(s135.labels.map((l) => [l.id, l]));
      const map160 = new Map(s160.labels.map((l) => [l.id, l]));

      let checkedShared = 0;
      for (const [id, l100] of map100.entries()) {
        if (l100.category === "meridian_deg" || l100.category === "great_circle_deg") continue;
        const l135 = map135.get(id);
        const l160 = map160.get(id);
        if (!l135 || !l160) continue;
        if (l135.text !== l100.text || l160.text !== l100.text) continue;
        checkedShared++;
        assert.ok(l135.sizeMm > l100.sizeMm * 1.15, `${skyName} ${mode} ${id}: sizeMm@1.35 (${l135.sizeMm}) must exceed 1.0 (${l100.sizeMm})`);
        assert.ok(l160.sizeMm > l135.sizeMm * 1.08, `${skyName} ${mode} ${id}: sizeMm@1.60 (${l160.sizeMm}) must exceed 1.35 (${l135.sizeMm})`);
        assert.ok(l135.boxHMm > l100.boxHMm * 1.15, `${skyName} ${mode} ${id}: boxHMm@1.35 must scale proportionally`);
        assert.ok(l160.boxHMm > l135.boxHMm * 1.08, `${skyName} ${mode} ${id}: boxHMm@1.60 must scale proportionally`);
      }
      assert.ok(checkedShared >= 5, `${skyName} ${mode}: expected >= 5 shared scaled labels, got ${checkedShared}`);
    }
  }
});

// ---------------------------------------------------------------------------
// 4. Leader Lines Anchored to Exact Target Coordinates
// ---------------------------------------------------------------------------
test("Displaced labels generate exact collinear leader lines anchored to target celestial coordinates", () => {
  const sol = solveSkyLabels({
    skyState: mauiSky,
    catalogs,
    mapTextScale: 1.60,
    skyDetailMode: "deep",
    starLabelTier: 1,
  });

  const audit = auditLabelSolution(sol, { skyState: mauiSky, catalogs });
  assert.ok(audit.passed, "Deep@1.60 with Tier-1 named stars must pass zero-collision audit");

  const withLeaders = sol.labels.filter((l) => l.needsLeader);
  assert.ok(withLeaders.length >= 6, `Expected >= 6 displaced leader lines at 1.60x deep sky, got ${withLeaders.length}`);

  const visibleDsoById = new Map(sol.deepSkyObjects.map((d) => [`dso_${d.id}`, d]));
  const visiblePlanetById = new Map(
    (mauiSky.planets || [])
      .filter((p) => p.visible)
      .map((p) => [`planet_${p.name.toLowerCase()}`, p])
  );

  for (const lbl of withLeaders) {
    assert.ok(Number.isFinite(lbl.anchorXM) && Number.isFinite(lbl.anchorYM), `${lbl.id} missing finite anchor`);
    const seg = lbl.leaderLine || computeLeaderLineSegment(lbl);
    assert.ok(seg, `${lbl.id} marked needsLeader=true must yield valid leaderLine segment`);
    assert.ok(Math.abs(seg.anchorXM - lbl.anchorXM) < 1e-5 && Math.abs(seg.anchorYM - lbl.anchorYM) < 1e-5);
    assert.ok(seg.lengthM >= 0.0006, `${lbl.id} leader line length too short: ${seg.lengthM}`);

    // Verify exact collinearity along ray (anchor -> label center)
    const rdx = lbl.xM - lbl.anchorXM;
    const rdy = lbl.yM - lbl.anchorYM;
    const rLen = Math.hypot(rdx, rdy);
    const sdx = seg.x1M - seg.x0M;
    const sdy = seg.y1M - seg.y0M;
    const sLen = Math.hypot(sdx, sdy);
    const sinAngle = Math.abs(rdx * sdy - rdy * sdx) / (rLen * sLen);
    assert.ok(sinAngle < 1e-3, `${lbl.id} leader line not collinear with anchor->label ray (sin=${sinAngle})`);
    const dot = (rdx * sdx + rdy * sdy) / (rLen * sLen);
    assert.ok(dot > 0.999, `${lbl.id} leader line direction inverted (dot=${dot})`);

    // Verify leader line starts cleanly outside or at target and ends outside label OBB
    const endToObb = pointToObbDistM(seg.x1M, seg.y1M, lbl.xM, lbl.yM, lbl.boxWMm * 0.001, lbl.boxHMm * 0.001, lbl.angleDeg);
    assert.ok(endToObb >= 0.0002, `${lbl.id} leader line endpoint intrudes into label OBB (${endToObb} m)`);

    // Verify exact anchor matches true projected celestial object coordinates!
    if (lbl.category === "deep_sky") {
      const dso = visibleDsoById.get(lbl.id);
      assert.ok(dso, `Deep-sky label ${lbl.id} must match a visible DSO`);
      assert.ok(Math.hypot(lbl.anchorXM - dso.xM, lbl.anchorYM - dso.yM) < 1e-5, `${lbl.id} anchor must match projected DSO`);
    } else if (lbl.category === "planet") {
      const pl = visiblePlanetById.get(lbl.id);
      assert.ok(pl, `Planet label ${lbl.id} must match a visible planet`);
      const [pxM, pyM] = uvToMeters(pl.u, pl.v);
      assert.ok(Math.hypot(lbl.anchorXM - pxM, lbl.anchorYM - pyM) < 1e-5, `${lbl.id} anchor must match projected planet`);
    }
  }
});

// ---------------------------------------------------------------------------
// 5. Upgraded Veiled Mode (12 Zodiac + Active Transit Constellations + 1.18x Boost)
// ---------------------------------------------------------------------------
test("Veiled mode highlights 12 zodiac + active transit constellations with ~1.18x boost and reduced clutter", () => {
  const fullSol = solveSkyLabels({ skyState: mauiSky, catalogs, skyDetailMode: "full", mapTextScale: 1.0 });
  const oriEntity = catalogs.constellationByCode.get("ori").entityIndex;
  const veiledSol = solveSkyLabels({
    skyState: mauiSky,
    catalogs,
    skyDetailMode: "veiled",
    veiledHighlights: [oriEntity, "And"], // Mix of numeric entityIndex & IAU code!
    mapTextScale: 1.0,
  });

  const audit = auditLabelSolution(veiledSol, { skyState: mauiSky, catalogs });
  assert.ok(audit.passed, "Veiled mode must pass zero-collision audit");

  const fullCons = fullSol.labels.filter((l) => l.category === "constellation");
  const veiledCons = veiledSol.labels.filter((l) => l.category === "constellation");

  // Clutter reduction: veiled places substantially fewer background constellations than full
  assert.ok(veiledCons.length < fullCons.length * 0.65, `Veiled (${veiledCons.length}) should declutter compared to full (${fullCons.length})`);

  // All visible zodiac + explicit transit highlights (Ori, And) are highlighted
  const hiCons = veiledCons.filter((l) => l.isVeiledHighlight);
  const bgCons = veiledCons.filter((l) => !l.isVeiledHighlight);
  const hiCodes = new Set(hiCons.map((l) => l.iauCode));
  assert.ok(hiCodes.has("Ori"), "Active transit highlight Orion (by entityIndex) must be highlighted");
  assert.ok(hiCodes.has("And"), "Active transit highlight Andromeda (by IAU code) must be highlighted");
  for (const zCode of ["Ari", "Tau", "Gem", "Cnc", "Cap", "Aqr", "Psc"]) {
    assert.ok(hiCodes.has(zCode), `Visible zodiac constellation ${zCode} must be highlighted in veiled mode`);
  }
  assert.equal(ZODIAC_IAU_CODES.length, 12);

  // Highlighted zodiac/transit constellations have larger typography (~1.18x boost) and higher opacity than background
  const avgHiSize = hiCons.reduce((s, l) => s + l.sizeMm, 0) / hiCons.length;
  const avgBgSize = bgCons.reduce((s, l) => s + l.sizeMm, 0) / Math.max(1, bgCons.length);
  assert.ok(avgHiSize > avgBgSize * 1.20, `Highlighted avg (${avgHiSize.toFixed(2)} mm) must clearly exceed background avg (${avgBgSize.toFixed(2)} mm)`);
  assert.ok(VEILED_HIGHLIGHT_BOOST >= 1.15 && VEILED_HIGHLIGHT_BOOST <= 1.22);

  // Verify highlight normalization rejects invalid Law 2 values safely
  const norm = normalizeVeiledHighlights([null, undefined, false, "", NaN, "Ori", 78], catalogs);
  assert.ok(norm.codes.has("ori") && norm.codes.has("tau") && norm.entityIds.has(78));
  assert.ok(!norm.entityIds.has(0));
});

// ---------------------------------------------------------------------------
// 6. Upgraded Stars Mode, Deep Mode & Public Barrel Exports
// ---------------------------------------------------------------------------
test("Stars mode, Deep/Figures mode, Role Tint & Layout Index barrel exports", () => {
  const starsSol = solveSkyLabels({ skyState: mauiSky, catalogs, skyDetailMode: "stars", mapTextScale: 1.35 });
  assert.ok(auditLabelSolution(starsSol, { skyState: mauiSky, catalogs }).passed);
  assert.equal(starsSol.labels.filter((l) => l.category === "constellation").length, 0, "Stars mode hides unfocused constellations");
  assert.ok(starsSol.labels.filter((l) => l.category === "named_star").length >= 5, "Stars mode renders crisp named bright stars");
  assert.ok(starsSol.labels.filter((l) => l.category === "planet").length >= 2, "Stars mode renders visible planets");

  // Legacy "figures" maps identically to "deep" with visible deep-sky labels
  const deepSol = solveSkyLabels({ skyState: mauiSky, catalogs, skyDetailMode: "deep", mapTextScale: 1.0 });
  const figSol = solveSkyLabels({ skyState: mauiSky, catalogs, skyDetailMode: "figures", mapTextScale: 1.0 });
  assert.equal(deepSol.solveMeta.skyDetailMode, "deep");
  assert.equal(figSol.solveMeta.skyDetailMode, "deep");
  assert.ok(deepSol.labels.filter((l) => l.category === "deep_sky").length >= 6, "Deep mode places visible Messier/NGC labels");
  assert.equal(
    figSol.labels.filter((l) => l.category === "deep_sky").length,
    deepSol.labels.filter((l) => l.category === "deep_sky").length,
    "Legacy 'figures' produces identical deep-sky labels to 'deep'",
  );

  // Role tint encoding & preset palettes
  assert.equal(encodeLabelRoleTint("deep_sky"), 4.0);
  const darkPal = getRoleTintPaletteForPreset("ASA_SMITH_1850");
  const lightPal = getRoleTintPaletteForPreset("ARCHIVAL_SUN");
  assert.ok(Number.isFinite(darkPal.deepSkyHex) && Number.isFinite(lightPal.deepSkyHex));
  assert.notEqual(darkPal.deepSkyHex, lightPal.deepSkyHex);

  // Barrel re-exports for Wave 2 Integrator
  assert.equal(typeof layoutIndex.projectVisibleDeepSkyObjects, "function");
  assert.equal(typeof layoutIndex.clampMapTextScale, "function");
  assert.equal(typeof layoutIndex.normalizeSkyDetailMode, "function");
  assert.equal(typeof layoutIndex.computeLeaderLineSegment, "function");
  assert.equal(typeof layoutIndex.buildDeepSkyMarkersData, "function");
  assert.ok(Array.isArray(layoutIndex.DEEP_SKY_CATALOG));
});
