#!/usr/bin/env node
/**
 * Pathfindr Astro Tool — Track 3 Hard Cartographic & Layout Gate Test Suite
 * =======================================================================
 * Runs directly in Node (`node heavens/tests/layout.test.mjs`) with zero DOM/WebGL.
 *
 * Tests BOTH:
 *   A. Live Track 1 Ephemeris (`computeSkyState`) + Binary Catalogs (`stars.bin`,
 *      `constellations.bin`, `sky_meta.json`) on Maui Dec 13, 2026 21:11 HST AND
 *      60-minute live scrub motion (verifying exact column-major `skyMatrix` parity!).
 *   B. Canonical Maui Benchmark JSON (`output/celestial-heavens/data/maui_2026_12_13_2111.json`
 *      + `constellation_vectors.json` 44/44 art parity including PUPPIS & TRIANGULUM).
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  SHEET,
  ENTITY_SLOTS,
  MAUI_BENCHMARK,
  computeLayerZState,
} from "../src/contracts.js";
import {
  buildSheetFrame,
  buildCompleteFrameGeometryData,
  measureTextM,
  EB_GARAMOND_ADV_REGULAR,
} from "../src/layout/frame-geometry.js";
import {
  buildAllGreatCircleBands,
  buildRailroadBandMeshesData,
  buildGraticuleData,
  buildBoundariesData,
  computeGreatCirclesFromSky,
} from "../src/layout/great-circles.js";
import {
  solveSkyLabels,
  auditLabelSolution,
  pointToObbDistM,
} from "../src/layout/label-solver.js";
import { computeSkyState } from "../src/ephemeris/ephemeris.js";
import {
  parseStarsBuffer,
  parseConstellationsBuffer,
  parseMilkyWayBuffer,
} from "../src/ephemeris/catalog-loader.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");
const DEG2RAD = Math.PI / 180.0;

/**
 * Hard mathematical normal & CCW winding gate (NEW-BLOCKER B):
 * Verifies EVERY vertex normal AND EVERY geometric triangle face normal `(v1-v0)x(v2-v0)`
 * has strictly `nz > 0.0` (ZERO inverted downward chamfer normals!).
 */
function assertAllNormalsUpward(geom, label) {
  assert.ok(geom && geom.positions.length > 0, `${label}: empty positions`);
  assert.ok(geom.normals && geom.normals.length === geom.positions.length, `${label}: missing normals`);
  assert.ok(geom.indices && geom.indices.length > 0, `${label}: empty indices`);

  let badVertNormals = 0;
  let minVertNz = Infinity;
  for (let i = 0; i < geom.normals.length; i += 3) {
    const nz = geom.normals[i + 2];
    if (nz < minVertNz) minVertNz = nz;
    if (!(nz > 0.0)) badVertNormals++;
  }
  assert.equal(badVertNormals, 0, `${label}: ${badVertNormals} inverted vertex normals (min nz=${minVertNz})`);

  let badTriFaces = 0;
  let minTriNz = Infinity;
  const pos = geom.positions;
  const idx = geom.indices;
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    if (len < 1e-14) continue; // skip zero-area degenerate seam if any
    const nzn = nz / len;
    if (nzn < minTriNz) minTriNz = nzn;
    if (!(nzn > 0.0)) badTriFaces++;
  }
  assert.equal(badTriFaces, 0, `${label}: ${badTriFaces} inverted CCW triangle faces (min face nz=${minTriNz})`);
  return { triCount: idx.length / 3, minVertNz, minTriNz };
}

/**
 * Column-major 3x3 matrix rotating equatorial unit vector (J2026/date) to (East, North, Up),
 * matching Track 1 `buildSkyMatrix` & Three.js/GLSL `mat3` convention.
 */
function buildEqToEnuMatrixColMajor(lstDeg, latDeg) {
  const cL = Math.cos(lstDeg * DEG2RAD);
  const sL = Math.sin(lstDeg * DEG2RAD);
  const cP = Math.cos(latDeg * DEG2RAD);
  const sP = Math.sin(latDeg * DEG2RAD);
  // Column 0 (x-eq): [-sL, -sP*cL, cP*cL]
  // Column 1 (y-eq): [ cL, -sP*sL, cP*sL]
  // Column 2 (z-eq): [  0,     cP,    sP]
  return new Float32Array([
    -sL, -sP * cL, cP * cL,
     cL, -sP * sL, cP * sL,
    0.0,       cP,      sP,
  ]);
}

function loadTrack1Catalogs() {
  const dataDir = path.join(ROOT, "heavens/data");
  const starsBuf = fs.readFileSync(path.join(dataDir, "stars.bin"));
  const consBuf = fs.readFileSync(path.join(dataDir, "constellations.bin"));
  const mwBuf = fs.readFileSync(path.join(dataDir, "milkyway.bin"));
  const meta = JSON.parse(fs.readFileSync(path.join(dataDir, "sky_meta.json"), "utf-8"));

  const stars = parseStarsBuffer(starsBuf);
  const constellations = parseConstellationsBuffer(consBuf);
  const milkyway = parseMilkyWayBuffer(mwBuf);
  const namedStarByIndex = new Map((meta.namedStars || []).map((ns) => [ns.starIndex, ns]));

  return { stars, constellations, milkyway, meta, namedStarByIndex };
}

function loadBenchmarkFallback() {
  const astroPath = path.join(ROOT, "output/celestial-heavens/data/maui_2026_12_13_2111.json");
  const spherePath = path.join(ROOT, "output/celestial-heavens/data/constellation_sphere_vectors.json");
  const engPath = path.join(ROOT, "output/celestial-heavens/data/constellation_vectors.json");

  const astro = JSON.parse(fs.readFileSync(astroPath, "utf-8"));
  const sphere = JSON.parse(fs.readFileSync(spherePath, "utf-8"));
  const engravings = JSON.parse(fs.readFileSync(engPath, "utf-8"));

  const latDeg = astro.metadata.lat_deg;
  const lstDeg = astro.metadata.lst_deg;
  const skyMatrix = buildEqToEnuMatrixColMajor(lstDeg, latDeg);

  const engByCode = new Map(engravings.constellations.map((c) => [c.iau_code || c.abbr, c]));
  const visByCode = new Map(astro.visible_constellations.map((c) => [c.id || c.iau_code, c]));

  const metaConstellations = [];
  let entityCounter = ENTITY_SLOTS.CONSTELLATION_BASE;
  for (const sc of sphere.constellations) {
    const code = sc.iau_code || sc.abbr;
    const eng = engByCode.get(code);
    const vc = visByCode.get(code);
    if (!eng) continue;
    metaConstellations.push({
      iauCode: code,
      name: sc.name || eng.name || vc?.name || code,
      entityIndex: entityCounter++,
      hasArt: true,
      rank: vc?.rank ?? 2,
      visibleArea: vc?.visible_area ?? 0.045,
      starCount: vc?.star_count ?? 12,
      centroidDisc: eng.centroid_disc,
      bboxDisc: eng.bounding_box_disc,
      centroid_sphere: sc.centroid_sphere,
      label_pocket_candidates: sc.label_pocket_candidates || [],
    });
  }
  for (const eng of engravings.constellations) {
    const code = eng.iau_code || eng.abbr;
    if (!metaConstellations.some((m) => m.iauCode === code)) {
      const vc = visByCode.get(code);
      metaConstellations.push({
        iauCode: code,
        name: eng.name || vc?.name || code,
        entityIndex: entityCounter++,
        hasArt: true,
        rank: vc?.rank ?? 2,
        visibleArea: vc?.visible_area ?? 0.04,
        starCount: vc?.star_count ?? 10,
        centroidDisc: eng.centroid_disc,
        bboxDisc: eng.bounding_box_disc,
        label_pocket_candidates: [],
      });
    }
  }

  const skyState = {
    locationName: MAUI_BENCHMARK.locationName,
    titleLocation: MAUI_BENCHMARK.titleLocation,
    latDeg,
    lonDeg: astro.metadata.lon_deg,
    lstDeg,
    obliquityDeg: astro.metadata.obliquity_deg,
    dateStr: MAUI_BENCHMARK.dateStr,
    timeStr: MAUI_BENCHMARK.timeStr,
    tzLabel: MAUI_BENCHMARK.tzLabel,
    starCounts: MAUI_BENCHMARK.expected.starCounts,
    skyMatrix,
    stars: astro.stars,
    planets: astro.planets,
    specialPoints: astro.special_points,
    greatCircles: astro.great_circles,
    graticule: astro.graticule,
    boundaries: astro.constellation_boundaries,
    visibleConstellations: astro.visible_constellations,
  };

  return { skyState, catalogs: { skyMeta: { constellations: metaConstellations }, engravings }, engravings };
}

function runAllTests() {
  console.log("=== Pathfindr Astro Tool — Track 3 Layout & Typography Verification ===\n");

  const t1Catalogs = loadTrack1Catalogs();
  const t1Sky = computeSkyState({
    latDeg: MAUI_BENCHMARK.latDeg,
    lonDeg: MAUI_BENCHMARK.lonDeg,
    dateStr: MAUI_BENCHMARK.dateStr,
    timeStr: MAUI_BENCHMARK.timeStr,
    tzOffsetStr: MAUI_BENCHMARK.tzOffsetStr,
  }, t1Catalogs);

  // -------------------------------------------------------------------------
  // TEST 1: Equal-Inset Double Neatline, Arched Header Symmetry, Okina & Legend
  // -------------------------------------------------------------------------
  const frame = buildSheetFrame({
    locationName: MAUI_BENCHMARK.locationName,
    titleLocation: MAUI_BENCHMARK.titleLocation,
    latDeg: t1Sky.latDeg,
    lonDeg: t1Sky.lonDeg,
    dateStr: MAUI_BENCHMARK.dateStr,
    timeStr: MAUI_BENCHMARK.timeStr,
    tzLabel: MAUI_BENCHMARK.tzLabel,
    lstDeg: t1Sky.timeState.lstDeg,
    starCounts: t1Sky.starCounts,
  });

  assert.equal(frame.neatline.insetAsymmetryMm, 0, `Neatline inset asymmetry must be 0.000 mm, got ${frame.neatline.insetAsymmetryMm}`);
  assert.equal(frame.neatline.outer.insetM, 0.0175);
  assert.equal(frame.neatline.inner.insetM, 0.0207);
  assert.equal(frame.neatline.outer.strokeMm, 0.95);
  assert.equal(frame.neatline.inner.strokeMm, 0.62);

  assert.equal(frame.mirrorSymmetryErrDeg, 0, `Arched title mirror symmetry error must be 0.000°, got ${frame.mirrorSymmetryErrDeg}`);
  assert.equal(frame.archedTitle[0].startAngleDeg, 138.0);
  assert.equal(frame.archedTitle[0].endAngleDeg, 97.0);
  assert.equal(frame.archedTitle[1].startAngleDeg, 83.0);
  assert.equal(frame.archedTitle[1].endAngleDeg, 42.0);
  assert.equal(frame.archedTitle[0].text, "CELESTIAL SKY OVER MAUI");
  assert.equal(frame.archedTitle[1].text, "DECEMBER 13TH, 2026  \u00b7  21:11 HST");

  const longLocFrame = buildSheetFrame({ titleLocation: "HALEAKALA SUMMIT, MAUI" });
  assert.equal(longLocFrame.mirrorSymmetryErrDeg, 0, "Long location header must preserve 0.000° symmetry");

  assert.equal(frame.horizonTicks.length, 72);
  assert.equal(frame.horizonTicks.filter((t) => t.major).length, 24);
  assert.equal(frame.horizonNumerals.length, 20);
  assert.equal(frame.horizonLabels.length, 4);
  assert.deepEqual(frame.horizonLabels.map((h) => h.text), ["NORTH HORIZON", "SOUTH HORIZON", "EAST HORIZON", "WEST HORIZON"]);

  assert.equal(frame.legend.rows.length, 5);
  assert.deepEqual(frame.legend.rows.map((r) => r.count), [10, 35, 72, 323, 934]);
  assert.equal(frame.legendStarAnchors.length, 5);
  assert.equal(frame.colophon.length, 5);
  assert.equal(frame.colophon[0].text, "MAUI, HAWAI\u02BBI");
  assert.ok(frame.colophon[0].text.includes("\u02BB"));
  assert.equal(frame.colophon[1].text, "20\u00b0 48' N  \u00b7  156\u00b0 20' W");
  assert.equal(frame.colophon[2].text, "21:11 HST  \u00b7  LST 02h 18m");
  assert.equal(frame.colophon[3].text, "STEREOGRAPHIC PROJECTION");
  assert.equal(frame.colophon[4].text, "HYG v4.1  \u00b7  PREC. 2026");

  const frameGeom = buildCompleteFrameGeometryData(frame);
  assert.ok(frameGeom.frameMerged.positions.length > 3000);
  assert.ok(frameGeom.zenithMerged.positions.length > 200);
  assert.equal(frameGeom.zenithMerged.entityIndices[0], ENTITY_SLOTS.ZENITH);
  assert.ok(measureTextM("MAUI, HAWAI\u02BBI", 5.6, "regular", 0.14).widthM > 0.03);
  assert.ok(EB_GARAMOND_ADV_REGULAR["\u00d6"] > 0.7, "EB_GARAMOND_ADV_REGULAR must include Ö for BOÖTES");

  // Hard NEW-BLOCKER B check: 0 inverted chamfer normals on neatline, horizon rims, 72 ticks, Zenith reticle!
  const frameNormStats = assertAllNormalsUpward(frameGeom.frameMerged, "frameMerged");
  const zenithNormStats = assertAllNormalsUpward(frameGeom.zenithMerged, "zenithMerged");

  console.log(`[PASS] 1. Sheet Frame: 0.000 mm neatline asymmetry, 0.000° arched title symmetry, 72 ticks, U+02BB okina + Ö metrics, 0 inverted bevel normals (frame=${frameNormStats.triCount} tris minNz=${frameNormStats.minTriNz.toFixed(3)}, zenith=${zenithNormStats.triCount} tris)`);

  // -------------------------------------------------------------------------
  // TEST 2: Great Circles, Knockouts, Graticule & Dashed Boundaries (Track 1 Sky!)
  // -------------------------------------------------------------------------
  const bands = buildAllGreatCircleBands(t1Sky);
  const mer = bands.local_meridian;
  const eq = bands.celestial_equator;
  const ecl = bands.ecliptic;

  assert.ok(mer.minV <= -0.999 && mer.maxV >= +0.999, `Local meridian truncated: [${mer.minV}, ${mer.maxV}]`);
  assert.equal(mer.entityIndex, ENTITY_SLOTS.MERIDIAN);
  const merRailYs = mer.rails.flat().map((p) => p[1]);
  const merRailMinV = (Math.min(...merRailYs) - SHEET.discCyM) / SHEET.discRM;
  const merRailMaxV = (Math.max(...merRailYs) - SHEET.discCyM) / SHEET.discRM;
  assert.ok(merRailMinV <= -0.999 && merRailMaxV >= +0.999);

  assert.equal(eq.entityIndex, ENTITY_SLOTS.EQUATOR);
  assert.equal(ecl.entityIndex, ENTITY_SLOTS.ECLIPTIC);
  let totalRailroadTris = 0;
  for (const [bname, band] of [["local_meridian", mer], ["celestial_equator", eq], ["ecliptic", ecl]]) {
    if (bname !== "local_meridian") {
      assert.equal(band.endpointRadii.length, 2);
      for (const r of band.endpointRadii) {
        assert.ok(Math.abs(r - 1.0) < 1e-4, `${bname} endpoint not flush at r=1.000: r=${r}`);
      }
    }
    const meshes = buildRailroadBandMeshesData(band);
    assert.ok(meshes.lightBars.positions.length > 0 && meshes.darkBars.positions.length > 0);
    assert.ok(meshes.rails.positions.length > 0 && meshes.knockoutRibbon.positions.length > 0);
    assert.equal(meshes.lightBars.entityIndices[0], band.entityIndex);
    assert.equal(meshes.knockoutRibbon.entityIndices[0], band.entityIndex);

    // Hard NEW-BLOCKER B check: EVERY checkered bar wall/cap, rail slope/top, and knockout ribbon has nz > 0!
    totalRailroadTris += assertAllNormalsUpward(meshes.lightBars, `${bname}.lightBars`).triCount;
    totalRailroadTris += assertAllNormalsUpward(meshes.darkBars, `${bname}.darkBars`).triCount;
    totalRailroadTris += assertAllNormalsUpward(meshes.rails, `${bname}.rails`).triCount;
    totalRailroadTris += assertAllNormalsUpward(meshes.knockoutRibbon, `${bname}.knockoutRibbon`).triCount;
  }

  const analyticalGc = computeGreatCirclesFromSky(t1Sky.timeState.lstDeg, t1Sky.latDeg, t1Sky.timeState.obliquityDeg);
  const firstEclR = Math.hypot(analyticalGc.ecliptic_pts_deg[0][0], analyticalGc.ecliptic_pts_deg[0][1]);
  const lastEclR = Math.hypot(
    analyticalGc.ecliptic_pts_deg[analyticalGc.ecliptic_pts_deg.length - 1][0],
    analyticalGc.ecliptic_pts_deg[analyticalGc.ecliptic_pts_deg.length - 1][1],
  );
  assert.ok(Math.abs(firstEclR - 1.0) < 1e-5 && Math.abs(lastEclR - 1.0) < 1e-5);

  // Graticule & Track 1 J2000 Dashed Boundaries clipped cleanly to r <= 0.996
  const grat = buildGraticuleData(t1Sky);
  assert.equal(grat.entityIndex, ENTITY_SLOTS.GRATICULE);
  assert.ok(grat.segmentCount > 100);
  for (let i = 0; i < grat.positions.length; i += 3) {
    const u = (grat.positions[i] - SHEET.discCxM) / SHEET.discRM;
    const v = (grat.positions[i + 1] - SHEET.discCyM) / SHEET.discRM;
    assert.ok(Math.hypot(u, v) <= SHEET.starClipR + 1e-4);
  }

  const bnds = buildBoundariesData(t1Sky, t1Catalogs);
  assert.equal(bnds.entityIndex, ENTITY_SLOTS.BOUNDARIES);
  assert.ok(bnds.segmentCount > 200, `Track 1 J2000 boundaries must project cleanly, got ${bnds.segmentCount} segs`);
  for (let i = 0; i < bnds.positions.length; i += 3) {
    const u = (bnds.positions[i] - SHEET.discCxM) / SHEET.discRM;
    const v = (bnds.positions[i + 1] - SHEET.discCyM) / SHEET.discRM;
    assert.ok(Math.hypot(u, v) <= SHEET.starClipR + 1e-4);
  }

  const zState = computeLayerZState(1.0);
  assert.ok(zState.gc_meridian_ko.zTop < zState.gc_meridian.zBot);
  assert.ok(zState.gc_meridian.zTop < zState.gc_equator_ko.zBot);
  assert.ok(zState.gc_equator_ko.zTop < zState.gc_equator.zBot);
  assert.ok(zState.gc_equator.zTop < zState.gc_ecliptic_ko.zBot);
  assert.ok(zState.gc_ecliptic_ko.zTop < zState.gc_ecliptic.zBot);
  assert.ok(zState.text_knockouts.zTop < zState.typography.zBot);

  console.log(`[PASS] 2. Great Circles & Clipping (Track 1 live sky): Meridian v=[${merRailMinV.toFixed(4)}, ${merRailMaxV.toFixed(4)}], Equator/Ecliptic flush r=1.0000, 0 inverted bevel normals across ${totalRailroadTris} railroad tris, Graticule (${grat.segmentCount} segs) & J2000 Dashed Boundaries (${bnds.segmentCount} segs) clipped <= 0.996`);

  // -------------------------------------------------------------------------
  // TEST 3A: Real-Time Zero-Collision Solver on Track 1 Live Maui Sky + Binary Catalogs
  // -------------------------------------------------------------------------
  for (let w = 0; w < 3; w++) {
    solveSkyLabels({ skyState: t1Sky, catalogs: t1Catalogs, railroadBands: bands }); // JIT warmup
  }
  const t1Samples = [];
  let t1Sol = null;
  for (let s = 0; s < 5; s++) {
    t1Sol = solveSkyLabels({ skyState: t1Sky, catalogs: t1Catalogs, railroadBands: bands });
    t1Samples.push(t1Sol.stats.solveMs);
  }
  const t1MedianMs = [...t1Samples].sort((a, b) => a - b)[2];
  const t1Audit = auditLabelSolution(t1Sol, { skyState: t1Sky, catalogs: t1Catalogs, railroadBands: bands });

  console.log(`[INFO] 3A. Track 1 Live Maui Solver: median=${t1MedianMs.toFixed(2)} ms | labels=${t1Sol.stats.totalSkyLabels} | cons=${t1Sol.stats.constellationsPlaced}/${t1Sol.stats.constellationsTarget} | art=${t1Sol.stats.artConstellationsPlaced}/${t1Sol.stats.artConstellationsTarget}`);

  assert.equal(t1Audit.pairwiseOverlaps.length, 0, `Track 1 overlaps: ${JSON.stringify(t1Audit.pairwiseOverlaps)}`);
  assert.equal(t1Audit.star14Collisions.length, 0, `Track 1 Mag 1..4 star collisions: ${JSON.stringify(t1Audit.star14Collisions)}`);
  assert.equal(t1Audit.railroadCollisions.length, 0, `Track 1 railroad collisions: ${JSON.stringify(t1Audit.railroadCollisions)}`);
  assert.equal(t1Audit.rimViolations.length, 0, `Track 1 rim violations: ${JSON.stringify(t1Audit.rimViolations)}`);
  assert.ok(t1MedianMs < 15.0, `Track 1 median solve too slow: ${t1MedianMs.toFixed(2)} ms (samples: ${t1Samples.map((v) => v.toFixed(2)).join(", ")})`);
  assert.equal(t1Sol.stats.artConstellationsPlaced, t1Sol.stats.artConstellationsTarget, `Missed art constellations: ${JSON.stringify(t1Sol.stats.omittedConstellations)}`);

  const t1Ids = new Set(t1Sol.labels.map((l) => l.id));
  const t1Codes = new Set(t1Sol.labels.filter((l) => l.iauCode).map((l) => l.iauCode));
  assert.ok(t1Codes.has("Pup"), "Track 1 Maui sky must place PUPPIS!");
  assert.ok(t1Codes.has("Tri"), "Track 1 Maui sky must place TRIANGULUM!");
  assert.ok(t1Ids.has("special_zenith") && t1Ids.has("special_pole_star"));
  assert.ok(t1Ids.has("planet_saturn") && t1Ids.has("planet_moon"));
  assert.ok(t1Ids.has("great_circle_ecliptic") && t1Ids.has("great_circle_celestial_equator") && t1Ids.has("landmark_milky_way"));

  const t1ById = new Map(t1Sol.labels.map((l) => [l.id, l]));
  assert.equal(t1ById.get("planet_saturn").entityIndex, ENTITY_SLOTS.PLANET_IDS.Saturn);
  assert.equal(t1ById.get("planet_moon").entityIndex, ENTITY_SLOTS.PLANET_IDS.Moon);
  assert.equal(t1ById.get("special_zenith").entityIndex, ENTITY_SLOTS.ZENITH);
  assert.equal(t1ById.get("special_pole_star").entityIndex, ENTITY_SLOTS.POLE_STAR);
  assert.equal(t1ById.get("great_circle_ecliptic").entityIndex, ENTITY_SLOTS.ECLIPTIC);
  assert.equal(t1ById.get("great_circle_celestial_equator").entityIndex, ENTITY_SLOTS.EQUATOR);
  assert.equal(t1ById.get("landmark_milky_way").entityIndex, ENTITY_SLOTS.MILKY_WAY);
  assert.equal(t1Sol.labelPocketsForMilkyWay.length, t1Sol.labels.length);

  // Fix 5 checks:
  // (a) Non-numeral sky labels occupy slots 0..primaryCount-1 BEFORE degree numerals (<= 64 GPU cap!)
  const nonDegCount = t1Sol.labels.filter((l) => l.category !== "meridian_deg" && l.category !== "great_circle_deg").length;
  assert.equal(t1Sol.primaryMilkyWayPocketCount, nonDegCount, "Primary Milky Way pockets must match exact non-numeral sky label count");
  assert.ok(t1Sol.primaryMilkyWayPocketCount <= 64, `Primary Milky Way pockets (${t1Sol.primaryMilkyWayPocketCount}) must fit inside Track 2's 64-slot GPU budget!`);

  // (b) URSA MINOR sits cleanly left of North Meridian (u < 0) away from DRACO
  const umiLbl = t1Sol.labels.find((l) => l.iauCode === "UMi");
  assert.ok(umiLbl && umiLbl.u < 0, `URSA MINOR must sit left of North Meridian (u < 0), got u=${umiLbl?.u}`);

  // (c) Every degree numeral maintains >= 9.2 mm clearance from visible Moon ring
  const t1Moon = t1Sky.planets.find((p) => p.name === "Moon" && p.visible);
  if (t1Moon) {
    const moonXM = SHEET.discCxM + t1Moon.u * SHEET.discRM;
    const moonYM = SHEET.discCyM + t1Moon.v * SHEET.discRM;
    for (const lbl of t1Sol.labels) {
      if (lbl.category === "meridian_deg" || lbl.category === "great_circle_deg") {
        const dMoon = pointToObbDistM(moonXM, moonYM, lbl.xM, lbl.yM, lbl.boxWMm * 0.001, lbl.boxHMm * 0.001, lbl.angleDeg);
        assert.ok(dMoon >= 0.0091, `Degree numeral ${lbl.id} too close to Moon (${(dMoon * 1000).toFixed(2)} mm < 9.2 mm)`);
      }
    }
  }

  console.log(`[PASS] 3A. Track 1 Live Maui Zero-Collision Audit: 0 overlaps, 0 Mag 1..4 hits, 0 railroad hits, 0 rim clips, 100% art (${t1Sol.stats.artConstellationsPlaced}/${t1Sol.stats.artConstellationsTarget}) + PUPPIS & TRIANGULUM | primaryMWPockets=${t1Sol.primaryMilkyWayPocketCount}/64 | UMi u=${umiLbl.u}`);

  // -------------------------------------------------------------------------
  // TEST 3B: Canonical Maui Benchmark JSON (44/44 Engraved Art Parity)
  // -------------------------------------------------------------------------
  const { skyState: benchSky, catalogs: benchCatalogs, engravings } = loadBenchmarkFallback();
  const benchBands = buildAllGreatCircleBands(benchSky);
  const benchSol = solveSkyLabels({ skyState: benchSky, catalogs: benchCatalogs, railroadBands: benchBands });
  const benchAudit = auditLabelSolution(benchSol, { skyState: benchSky, catalogs: benchCatalogs, railroadBands: benchBands });

  assert.equal(benchAudit.pairwiseOverlaps.length, 0);
  assert.equal(benchAudit.star14Collisions.length, 0);
  assert.equal(benchAudit.railroadCollisions.length, 0);
  assert.equal(benchAudit.rimViolations.length, 0);
  assert.equal(benchSol.stats.artConstellationsPlaced, engravings.constellations.length);
  const benchCodes = new Set(benchSol.labels.filter((l) => l.iauCode).map((l) => l.iauCode));
  assert.ok(benchCodes.has("Pup") && benchCodes.has("Tri"));
  console.log(`[PASS] 3B. Benchmark 44/44 Art Parity Audit: ${benchSol.stats.solveMs.toFixed(2)} ms, 0 overlaps, 0 Mag 1..4 hits, 0 railroad hits, 44/44 art incl. PUPPIS & TRIANGULUM`);

  // -------------------------------------------------------------------------
  // TEST 4: Live 60-Min Time-Scrubbing Hysteresis (Real Track 1 `computeSkyState`!)
  // -------------------------------------------------------------------------
  let prevSol = t1Sol;
  let maxScrubMs = 0;
  let sumScrubMs = 0;
  let totalHeld = 0;
  let totalChecked = 0;

  for (let step = 1; step <= 6; step++) {
    const scrubSky = computeSkyState({
      latDeg: MAUI_BENCHMARK.latDeg,
      lonDeg: MAUI_BENCHMARK.lonDeg,
      jdUtc: t1Sky.timeState.jdUtc + (step * 10) / 1440.0, // +10 min/step
      tzOffsetStr: MAUI_BENCHMARK.tzOffsetStr,
    }, t1Catalogs);

    const scrubBands = buildAllGreatCircleBands(scrubSky);
    const scrubSol = solveSkyLabels({
      skyState: scrubSky,
      catalogs: t1Catalogs,
      railroadBands: scrubBands,
      prevSolution: prevSol,
      isScrubbing: true,
    });
    const scrubAudit = auditLabelSolution(scrubSol, {
      skyState: scrubSky,
      catalogs: t1Catalogs,
      railroadBands: scrubBands,
    });

    assert.equal(scrubAudit.pairwiseOverlaps.length, 0, `Scrub step ${step} overlaps!`);
    assert.equal(scrubAudit.star14Collisions.length, 0, `Scrub step ${step} Mag 1..4 collisions!`);
    assert.equal(scrubAudit.railroadCollisions.length, 0, `Scrub step ${step} railroad collisions!`);
    assert.equal(scrubAudit.rimViolations.length, 0, `Scrub step ${step} rim violations!`);
    assert.ok(scrubSol.stats.solveMs < 50.0, `Scrub step ${step} too slow: ${scrubSol.stats.solveMs} ms`);
    if (scrubSol.stats.solveMs > maxScrubMs) maxScrubMs = scrubSol.stats.solveMs;
    sumScrubMs += scrubSol.stats.solveMs;

    for (const [code, st] of Object.entries(scrubSol.constellationState)) {
      const prevSt = prevSol.constellationState[code];
      if (prevSt) {
        totalChecked++;
        if (st.pocketIndex === prevSt.pocketIndex) totalHeld++;
      }
    }
    prevSol = scrubSol;
  }

  const avgScrubMs = sumScrubMs / 6;
  assert.ok(avgScrubMs < 15.0, `Average scrub solve time exceeded 15ms budget: ${avgScrubMs.toFixed(2)} ms`);
  const holdPct = totalChecked > 0 ? (100.0 * totalHeld / totalChecked) : 100.0;
  assert.ok(holdPct >= 75.0, `Scrub hysteresis stability too low: ${holdPct.toFixed(1)}%`);
  console.log(`[PASS] 4. Live 60-Min Track 1 Scrub Motion (6 steps): 0 collisions across all frames, avg=${avgScrubMs.toFixed(2)} ms, max=${maxScrubMs.toFixed(2)} ms, pocket hold stability=${holdPct.toFixed(1)}%`);

  console.log("\nALL TRACK 3 LAYOUT & TYPOGRAPHY HARD GATES PASSED!");
}

runAllTests();
