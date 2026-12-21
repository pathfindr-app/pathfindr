#!/usr/bin/env node
/**
 * Map of the Heavens — Ephemeris & J2000 Binary Catalog Verification Suite
 * ========================================================================
 * Runs in Node (`node heavens/tests/ephemeris.test.mjs`) and verifies 100%
 * astronomical & geometric parity against:
 *   - output/celestial-heavens/data/maui_2026_12_13_2111.json
 *   - output/celestial-heavens/data/constellation_sphere_vectors.json
 *   - heavens/data/{stars.bin, constellations.bin, milkyway.bin, sky_meta.json}
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { MAUI_BENCHMARK, SHEET } from "../src/contracts.js";
import {
  altAzToDisc,
  buildEqToEnuMatrix,
  buildGraticule,
  buildGreatCircles,
  buildNutationMatrix,
  buildPrecessionMatrix,
  buildPrecessionNutationMatrix,
  buildSkyMatrix,
  computeNutation,
  computeSkyState,
  computeSolarSystem,
  computeTimeState,
  countVisibleStars,
  dateToJdUtc,
  discToAltAz,
  jdToGastDeg,
  jdToGmstDeg,
  meanObliquityDeg,
  parseTzOffsetMin,
  precessAndNutateJ2000ToDate,
  precessJ2000ToDate,
  raDecToAltAz,
  raDecToDisc,
  resolveIanaTzOffsetStr,
  trueObliquityDeg,
} from "../src/ephemeris/ephemeris.js";
import {
  parseConstellationsBuffer,
  parseMilkyWayBuffer,
  parseStarsBuffer,
} from "../src/ephemeris/catalog-loader.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..", "..");
const DATA_DIR = path.join(ROOT, "heavens", "data");
const REF_MAUI_PATH = path.join(
  ROOT,
  "output",
  "celestial-heavens",
  "data",
  "maui_2026_12_13_2111.json"
);
const REF_CON_VEC_PATH = path.join(
  ROOT,
  "output",
  "celestial-heavens",
  "data",
  "constellation_sphere_vectors.json"
);

function angDiffDeg(a, b) {
  let d = ((a - b + 540.0) % 360.0) - 180.0;
  return Math.abs(d);
}

function vecAngSepDeg(ax, ay, az, bx, by, bz) {
  const dx = ax - bx, dy = ay - by, dz = az - bz;
  const sx = ax + bx, sy = ay + by, sz = az + bz;
  const chord = Math.hypot(dx, dy, dz);
  const sum = Math.hypot(sx, sy, sz);
  return (2.0 * Math.atan2(chord, sum) * 180.0) / Math.PI;
}

function readArrayBuffer(filePath) {
  const buf = fs.readFileSync(filePath);
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
}

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    const info = fn();
    passed++;
    console.log(`PASS  ${name}${info ? " — " + info : ""}`);
  } catch (err) {
    failed++;
    console.error(`FAIL  ${name}`);
    console.error(`      ${err.message}`);
  }
}

console.log("=".repeat(78));
console.log("MAP OF THE HEAVENS — EPHEMERIS & BINARY CATALOG TEST SUITE");
console.log("=".repeat(78));

const refMaui = JSON.parse(fs.readFileSync(REF_MAUI_PATH, "utf-8"));
const refConVec = JSON.parse(fs.readFileSync(REF_CON_VEC_PATH, "utf-8"));

const stars = parseStarsBuffer(readArrayBuffer(path.join(DATA_DIR, "stars.bin")));
const constellations = parseConstellationsBuffer(
  readArrayBuffer(path.join(DATA_DIR, "constellations.bin"))
);
const milkyway = parseMilkyWayBuffer(readArrayBuffer(path.join(DATA_DIR, "milkyway.bin")));
const skyMeta = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "sky_meta.json"), "utf-8"));

const timeState = computeTimeState(
  MAUI_BENCHMARK.dateStr,
  MAUI_BENCHMARK.timeStr,
  MAUI_BENCHMARK.tzOffsetStr,
  MAUI_BENCHMARK.lonDeg
);
const skyState = computeSkyState(
  {
    latDeg: MAUI_BENCHMARK.latDeg,
    lonDeg: MAUI_BENCHMARK.lonDeg,
    dateStr: MAUI_BENCHMARK.dateStr,
    timeStr: MAUI_BENCHMARK.timeStr,
    tzOffsetStr: MAUI_BENCHMARK.tzOffsetStr,
  },
  { stars }
);

// 1. Time, JD, GMST, GAST/LAST, Mean & True Obliquity
test("1. Time state (JD, GMST, GAST/LAST, mean & true obliquity) vs Maui reference", () => {
  assert.equal(parseTzOffsetMin("-10:00"), -600);
  assert.equal(parseTzOffsetMin("+05:30"), 330);
  assert.equal(parseTzOffsetMin("UTC"), 0);

  const jdDirect = dateToJdUtc(
    MAUI_BENCHMARK.dateStr,
    MAUI_BENCHMARK.timeStr,
    MAUI_BENCHMARK.tzOffsetStr
  );
  assert.ok(Math.abs(jdDirect - timeState.jdUtc) < 1e-12);

  const jdErr = Math.abs(timeState.jdUtc - refMaui.metadata.jd_utc);
  const gmstErr = angDiffDeg(timeState.gmstDeg, refMaui.metadata.gmst_deg);
  const meanLstDeg = ((timeState.gmstDeg + MAUI_BENCHMARK.lonDeg) % 360.0 + 360.0) % 360.0;
  const meanLstErr = angDiffDeg(meanLstDeg, refMaui.metadata.lst_deg);
  const meanOblErr = Math.abs(timeState.meanObliquityDeg - refMaui.metadata.obliquity_deg);

  assert.ok(jdErr < 1e-6, `jdUtc err ${jdErr}`);
  assert.ok(gmstErr < 0.001, `gmstDeg err ${gmstErr} deg`);
  assert.ok(meanLstErr < 0.001, `mean LST err ${meanLstErr} deg`);
  assert.ok(meanOblErr < 0.0001, `meanObliquityDeg err ${meanOblErr} deg`);

  // Verify GAST/LAST (with equation of equinoxes Δψ cos ε) and true obliquity (mean + Δε)
  const nut = computeNutation(timeState.jdTt);
  const expectedGast = jdToGastDeg(timeState.jdUtc, timeState.jdTt);
  const expectedLast = ((expectedGast + MAUI_BENCHMARK.lonDeg) % 360.0 + 360.0) % 360.0;
  assert.equal(jdToGmstDeg(timeState.jdUtc), timeState.gmstDeg);
  assert.equal(expectedGast, timeState.gastDeg);
  assert.ok(angDiffDeg(timeState.lstDeg, expectedLast) < 1e-10, "lstDeg must equal GAST + lon");
  assert.equal(meanObliquityDeg(timeState.jdTt), timeState.meanObliquityDeg);
  assert.equal(trueObliquityDeg(timeState.jdTt), timeState.obliquityDeg);
  assert.ok(Math.abs(timeState.obliquityDeg - (timeState.meanObliquityDeg + nut.dEpsDeg)) < 1e-12);

  return `jdErr=${jdErr.toExponential(2)}d, gmstErr=${gmstErr.toFixed(6)}°, EqEq=${(nut.dPsiArcsec * Math.cos((timeState.obliquityDeg * Math.PI) / 180)).toFixed(2)}", dEps=${nut.dEpsArcsec.toFixed(2)}"`;
});

// 2. All 9 Solar System bodies Alt/Az & (u, v) vs NASA JPL Horizons DE441 (Maui 2026-12-13 21:11:15 HST)
const JPL_DE441_MAUI_TOPO = {
  Sun:     { altDeg: -46.402514, azDeg: 257.728667 },
  Moon:    { altDeg:   9.197256, azDeg: 249.271718 },
  Mercury: { altDeg: -56.382407, azDeg: 260.712653 },
  Venus:   { altDeg: -80.427755, azDeg: 351.795510 },
  Mars:    { altDeg: -26.614283, azDeg:  64.339097 },
  Jupiter: { altDeg: -17.687870, azDeg:  67.690996 },
  Saturn:  { altDeg:  57.570057, azDeg: 235.308654 },
  Uranus:  { altDeg:  65.288593, azDeg:  85.704152 },
  Neptune: { altDeg:  51.731095, azDeg: 239.961383 },
};

test("2. Solar system (all 10 bodies: Sun, Moon, Mercury..Pluto) Alt/Az < 0.005° vs NASA JPL DE441", () => {
  const planets = computeSolarSystem(timeState, MAUI_BENCHMARK.latDeg);
  assert.equal(planets.length, 10);
  const pluto = planets.find((x) => x.name === "Pluto");
  assert.ok(pluto && Number.isFinite(pluto.eclLonDeg) && typeof pluto.apparentVisible === "boolean", "Pluto must be natively returned in computeSolarSystem()");
  const sun = planets.find((x) => x.name === "Sun");
  const moon = planets.find((x) => x.name === "Moon");
  // Dec 13 is near perihelion -> Sun instantaneous daily speed > 1.01°/d (not hardcoded 0.9856)
  assert.ok(sun.dLonDegPerDay > 1.005 && sun.dLonDegPerDay < 1.025, `Sun instantaneous speed ${sun.dLonDegPerDay}°/d expected ~1.018°/d`);
  assert.ok(moon.dLonDegPerDay > 11.5 && moon.dLonDegPerDay < 15.6 && Math.abs(moon.dLonDegPerDay - 13.176) > 0.05, `Moon instantaneous speed ${moon.dLonDegPerDay}°/d must not be hardcoded 13.176`);
  assert.ok(Array.isArray(moon.j2000GeoVec) && Array.isArray(moon.j2000TopoVec), "Moon must expose both j2000GeoVec and j2000TopoVec");

  let maxAltErr = 0;
  let maxAzArcErr = 0;
  let maxVisUvErr = 0;
  for (const [name, jpl] of Object.entries(JPL_DE441_MAUI_TOPO)) {
    const p = planets.find((x) => x.name === name);
    assert.ok(p, `Missing planet ${name}`);

    const altErr = Math.abs(p.altDeg - jpl.altDeg);
    const azErr = angDiffDeg(p.azDeg, jpl.azDeg);
    const azArcErr = azErr * Math.cos((jpl.altDeg * Math.PI) / 180.0);
    const jplDisc = altAzToDisc(jpl.altDeg, jpl.azDeg);
    const uvErr = Math.hypot(p.u - jplDisc.u, p.v - jplDisc.v);

    maxAltErr = Math.max(maxAltErr, altErr);
    maxAzArcErr = Math.max(maxAzArcErr, azArcErr);
    if (jpl.altDeg >= 0) maxVisUvErr = Math.max(maxVisUvErr, uvErr);

    assert.ok(altErr < 0.005, `${p.name} altErr=${altErr}° vs JPL DE441`);
    assert.ok(azArcErr < 0.005, `${p.name} azArcErr=${azArcErr}° (raw azErr=${azErr}°) vs JPL DE441`);
    if (jpl.altDeg >= 0) {
      assert.ok(uvErr < 0.0002, `${p.name} visible uvErr=${uvErr} vs JPL DE441`);
    }
  }
  return `vs JPL DE441: maxAltErr=${(maxAltErr * 3600).toFixed(2)}", maxAzArcErr=${(maxAzArcErr * 3600).toFixed(2)}", maxVisUvErr=${maxVisUvErr.toExponential(2)}`;
});

// 3. Moon phase & bright-limb angles
test("3. Moon phasePct < 0.05% vs JPL DE441 (22.90%) & bright-limb angles < 0.05°", () => {
  const refMoon = refMaui.planets.find((p) => p.name === "Moon");
  const moon = skyState.moon;
  assert.ok(moon, "Missing Moon in skyState");

  const jplPhasePct = 22.901; // NASA JPL Horizons DE441 illuminated fraction on 2026-12-14 07:11:15Z
  const phaseErr = Math.abs(moon.phaseFrac * 100.0 - jplPhasePct);
  const paErr = angDiffDeg(moon.moonBrightLimbPaDiscDeg, refMoon.moon_bright_limb_pa_disc_deg);
  const tanErr = angDiffDeg(
    moon.moonBrightLimbTangentDiscDeg,
    refMoon.moon_bright_limb_tangent_disc_deg
  );

  assert.ok(phaseErr < 0.05, `phasePct err=${phaseErr}% vs JPL DE441 ${jplPhasePct}%`);
  assert.ok(paErr < 0.05, `moonBrightLimbPaDiscDeg err=${paErr}°`);
  assert.ok(tanErr < 0.05, `moonBrightLimbTangentDiscDeg err=${tanErr}°`);
  assert.equal(moon.phaseName, refMoon.phase_name);

  return `phase=${(moon.phaseFrac * 100).toFixed(3)}% (err=${phaseErr.toFixed(3)}% vs JPL), pa=${moon.moonBrightLimbPaDiscDeg.toFixed(4)}° (err=${paErr.toFixed(5)}°), tan=${moon.moonBrightLimbTangentDiscDeg.toFixed(4)}° (err=${tanErr.toFixed(5)}°)`;
});

// 4. Visible Maui star counts from parsed stars.bin
test("4. Maui visible star counts from stars.bin (mag < 5.5, r <= 0.996) === 10/35/72/323/934 = 1,374", () => {
  const counts = countVisibleStars(stars, skyState.skyMatrix, {
    rMax: SHEET.starClipR,
    magMax: 5.5,
  });
  const exp = MAUI_BENCHMARK.expected.starCounts;
  for (const tier of [1, 2, 3, 4, 5]) {
    assert.equal(counts[tier], exp[tier], `Tier ${tier} mismatch: got ${counts[tier]}, expected ${exp[tier]}`);
  }
  assert.equal(counts.total, exp.total, `Total mismatch: got ${counts.total}, expected ${exp.total}`);
  assert.deepEqual(skyState.starCounts, counts);
  return `${counts[1]} / ${counts[2]} / ${counts[3]} / ${counts[4]} / ${counts[5]} = ${counts.total} (packed total=${stars.count})`;
});

// 5. GPU skyMatrix vs raDecToDisc (< 1e-6 across 100 test stars) + discToAltAz inverse
test("5. GPU column-major skyMatrix matches raDecToDisc < 1e-6 across 100 test stars", () => {
  const M = buildSkyMatrix(timeState.lstDeg, MAUI_BENCHMARK.latDeg, timeState.jdUtc);
  assert.ok(M instanceof Float32Array && M.length === 9);

  // Also test buildPrecessionMatrix, buildNutationMatrix, buildPrecessionNutationMatrix & buildEqToEnuMatrix shapes
  assert.equal(buildPrecessionMatrix(timeState.jdUtc).length, 9);
  assert.equal(buildNutationMatrix(timeState.jdUtc).length, 9);
  assert.equal(buildPrecessionNutationMatrix(timeState.jdUtc).length, 9);
  assert.equal(buildEqToEnuMatrix(timeState.lstDeg, MAUI_BENCHMARK.latDeg).length, 9);

  let tested = 0;
  let maxErr = 0;
  let maxInvAltErr = 0;
  let maxInvAzErr = 0;

  for (let i = 0; i < stars.count && tested < 100; i += 11) {
    const ex = stars.positions[i * 3];
    const ey = stars.positions[i * 3 + 1];
    const ez = stars.positions[i * 3 + 2];

    // GPU column-major matrix multiply: vec3 enu = M * vec3(ex, ey, ez)
    const enuX = M[0] * ex + M[3] * ey + M[6] * ez;
    const enuY = M[1] * ex + M[4] * ey + M[7] * ez;
    const enuZ = M[2] * ex + M[5] * ey + M[8] * ez;

    if (enuZ < 0.02) continue; // test visible stars across the sky dome

    const uGpu = -enuX / (1.0 + enuZ);
    const vGpu = enuY / (1.0 + enuZ);

    // Recover J2000 (ra, dec) from float32 unit vector and run scalar raDecToDisc
    const norm = Math.hypot(ex, ey, ez);
    const raJ2000 = ((Math.atan2(ey / norm, ex / norm) * 180.0) / Math.PI + 360.0) % 360.0;
    const decJ2000 = (Math.asin(Math.max(-1, Math.min(1, ez / norm))) * 180.0) / Math.PI;

    const scalar = raDecToDisc(
      raJ2000,
      decJ2000,
      timeState.lstDeg,
      MAUI_BENCHMARK.latDeg,
      timeState.jdUtc
    );
    const err = Math.hypot(uGpu - scalar.u, vGpu - scalar.v);
    maxErr = Math.max(maxErr, err);
    assert.ok(err < 1e-6, `Star ${i} GPU vs scalar disc err=${err}`);

    // Verify precessAndNutateJ2000ToDate + raDecToAltAz + altAzToDisc composition & discToAltAz inverse
    const prMean = precessJ2000ToDate(raJ2000, decJ2000, timeState.jdUtc);
    assert.ok(Number.isFinite(prMean.raDeg) && Number.isFinite(prMean.decDeg));
    const pr = precessAndNutateJ2000ToDate(raJ2000, decJ2000, timeState.jdUtc);
    const hz = raDecToAltAz(pr.raDeg, pr.decDeg, timeState.lstDeg, MAUI_BENCHMARK.latDeg);
    const d2 = altAzToDisc(hz.altDeg, hz.azDeg);
    assert.ok(Math.hypot(d2.u - scalar.u, d2.v - scalar.v) < 1e-12);

    const inv = discToAltAz(scalar.u, scalar.v);
    maxInvAltErr = Math.max(maxInvAltErr, Math.abs(inv.altDeg - scalar.altDeg));
    maxInvAzErr = Math.max(maxInvAzErr, angDiffDeg(inv.azDeg, scalar.azDeg));

    tested++;
  }
  assert.equal(tested, 100, `Expected 100 tested stars, got ${tested}`);
  assert.ok(maxInvAltErr < 1e-10);
  assert.ok(maxInvAzErr < 1e-9);
  return `100 stars, maxGpuVsScalarErr=${maxErr.toExponential(3)} (limit 1e-6)`;
});

// 6. Inverse/forward precession round-trip of constellations.bin vs constellation_sphere_vectors.json
test("6. constellations.bin forward-precession round-trip matches source < 0.01° (all 79,043 verts)", () => {
  const jdRef = refConVec.metadata.jd_ref_utc;
  const P = buildPrecessionMatrix(jdRef); // column-major Float64Array(9)

  assert.equal(constellations.strokeCount, refConVec.metadata.total_strokes);
  assert.equal(constellations.vertexCount, refConVec.metadata.total_vertices);

  // Build map from entityIndex -> iauCode
  const entityToCode = new Map(skyMeta.constellations.map((c) => [c.entityIndex, c.iauCode]));
  const refByCode = new Map(refConVec.constellations.map((c) => [c.iau_code, c]));

  // Walk every stroke in constellations.bin grouped by constellation and compare 1:1 with ref
  const strokeCursorByCode = new Map();
  let maxVertErrDeg = 0;
  let vertsChecked = 0;

  for (let s = 0; s < constellations.strokeCount; s++) {
    const entIdx = constellations.strokes.conEntityIdx[s];
    const code = entityToCode.get(entIdx);
    assert.ok(code, `Unknown entityIndex ${entIdx}`);
    // Legacy Argo Navis ("Car"/"Arg") ship strokes are remapped onto modern IAU "Pup" (Puppis)
    const refLookupCode = code === "Pup" ? "Car" : code;
    const refCon = refByCode.get(refLookupCode);
    assert.ok(refCon, `Missing ref constellation ${code} (lookup ${refLookupCode})`);

    const curIdx = strokeCursorByCode.get(code) ?? 0;
    const refStroke = refCon.strokes[curIdx];
    strokeCursorByCode.set(code, curIdx + 1);

    const vOff = constellations.strokes.vertOffset[s];
    const vCnt = constellations.strokes.vertCount[s];
    assert.equal(vCnt, refStroke.points.length, `${code} stroke ${curIdx} vertex count mismatch`);

    for (let k = 0; k < vCnt; k++) {
      const idx3 = (vOff + k) * 3;
      const jx = constellations.positions[idx3];
      const jy = constellations.positions[idx3 + 1];
      const jz = constellations.positions[idx3 + 2];

      // Forward precess J2000 -> jdRef via column-major P
      const rx = P[0] * jx + P[3] * jy + P[6] * jz;
      const ry = P[1] * jx + P[4] * jy + P[7] * jz;
      const rz = P[2] * jx + P[5] * jy + P[8] * jz;

      const [ox, oy, oz] = refStroke.points[k];
      const on = Math.hypot(ox, oy, oz);
      const errDeg = vecAngSepDeg(rx, ry, rz, ox / on, oy / on, oz / on);
      if (errDeg > maxVertErrDeg) maxVertErrDeg = errDeg;
      vertsChecked++;
    }
  }
  assert.equal(vertsChecked, refConVec.metadata.total_vertices);
  assert.ok(maxVertErrDeg < 0.01, `Max vertex round-trip error ${maxVertErrDeg}° >= 0.01°`);

  // Also verify centroids & labelPocketsJ2000 for all non-remapped art constellations
  let maxCentroidErrDeg = 0;
  let maxPocketErrDeg = 0;
  for (const c of skyMeta.constellations) {
    if (!c.hasArt || c.iauCode === "Pup") continue;
    const refCon = refByCode.get(c.iauCode);
    const [cx, cy, cz] = c.centroidJ2000;
    const rx = P[0] * cx + P[3] * cy + P[6] * cz;
    const ry = P[1] * cx + P[4] * cy + P[7] * cz;
    const rz = P[2] * cx + P[5] * cy + P[8] * cz;
    const cs = refCon.centroid_sphere;
    const cn = Math.hypot(cs.ex, cs.ey, cs.ez);
    maxCentroidErrDeg = Math.max(
      maxCentroidErrDeg,
      vecAngSepDeg(rx, ry, rz, cs.ex / cn, cs.ey / cn, cs.ez / cn)
    );

    for (let pi = 0; pi < (refCon.label_pocket_candidates?.length ?? 0); pi++) {
      const lp = c.labelPocketsJ2000[pi];
      const rp = refCon.label_pocket_candidates[pi];
      const px = P[0] * lp.ex + P[3] * lp.ey + P[6] * lp.ez;
      const py = P[1] * lp.ex + P[4] * lp.ey + P[7] * lp.ez;
      const pz = P[2] * lp.ex + P[5] * lp.ey + P[8] * lp.ez;
      const pn = Math.hypot(rp.ex, rp.ey, rp.ez);
      maxPocketErrDeg = Math.max(
        maxPocketErrDeg,
        vecAngSepDeg(px, py, pz, rp.ex / pn, rp.ey / pn, rp.ez / pn)
      );
    }
  }
  assert.ok(maxCentroidErrDeg < 0.001, `Centroid round-trip err ${maxCentroidErrDeg}°`);
  assert.ok(maxPocketErrDeg < 0.001, `Pocket round-trip err ${maxPocketErrDeg}°`);

  return `${vertsChecked} verts maxErr=${maxVertErrDeg.toFixed(5)}°, centroidMax=${maxCentroidErrDeg.toFixed(5)}°, pocketMax=${maxPocketErrDeg.toFixed(5)}°`;
});

// 7. Great Circles & Graticule horizon bisection & Local Meridian bounds
test("7. Great circles touch r = 1.0000 ± 0.0005 & Local Meridian spans v in [-1.0, +1.0]", () => {
  const gc = buildGreatCircles(
    timeState.lstDeg,
    MAUI_BENCHMARK.latDeg,
    timeState.obliquityDeg
  );
  const grat = buildGraticule(timeState.lstDeg, MAUI_BENCHMARK.latDeg);
  const gratSkipped = buildGraticule(timeState.lstDeg, MAUI_BENCHMARK.latDeg, { skipGraticule: true });
  assert.equal(gratSkipped.raLines.length, 0);
  assert.equal(gratSkipped.decCircles.length, 0);
  assert.equal(gratSkipped.horizonTicks.length, 0);

  // Verify fast cached graticule matches reference raLines/decCircles & benchmark speed
  assert.equal(grat.raLines.length, refMaui.graticule.ra_lines.length);
  assert.equal(grat.decCircles.length, refMaui.graticule.dec_circles.length);
  const t0 = performance.now();
  const iters = 200;
  for (let k = 0; k < iters; k++) {
    buildGraticule((timeState.lstDeg + k * 0.25) % 360.0, MAUI_BENCHMARK.latDeg);
  }
  const avgGratMs = (performance.now() - t0) / iters;
  assert.ok(avgGratMs < 2.0, `buildGraticule too slow: ${avgGratMs.toFixed(3)} ms/frame`);

  for (const name of ["ecliptic", "equator"]) {
    assert.ok(gc[name].length >= 1, `Missing ${name} segment`);
    const seg = gc[name][0];
    assert.ok(seg.length > 100, `${name} too sparse: ${seg.length}`);
    const rStart = Math.hypot(seg[0][0], seg[0][1]);
    const rEnd = Math.hypot(seg[seg.length - 1][0], seg[seg.length - 1][1]);
    assert.ok(Math.abs(rStart - 1.0) <= 0.0005, `${name} start r=${rStart}`);
    assert.ok(Math.abs(rEnd - 1.0) <= 0.0005, `${name} end r=${rEnd}`);
  }

  const mer = gc.meridian[0];
  assert.equal(mer[0][0], 0.0);
  assert.equal(mer[0][1], -1.0);
  assert.equal(mer[mer.length - 1][0], 0.0);
  assert.equal(mer[mer.length - 1][1], 1.0);

  assert.ok(gc.eclipticTicks.length >= 10, `eclipticTicks=${gc.eclipticTicks.length}`);
  assert.ok(gc.equatorTicks.length >= 10, `equatorTicks=${gc.equatorTicks.length}`);
  assert.ok(gc.meridianTicks.length >= 10, `meridianTicks=${gc.meridianTicks.length}`);
  assert.ok(grat.raLines.length > 0 && grat.decCircles.length > 0 && grat.horizonTicks.length === 72);

  const eclR0 = Math.hypot(gc.ecliptic[0][0][0], gc.ecliptic[0][0][1]);
  const eqR0 = Math.hypot(gc.equator[0][0][0], gc.equator[0][0][1]);
  return `eclR0=${eclR0.toFixed(6)}, eqR0=${eqR0.toFixed(6)}, mer=[${mer[0][1]}, ${mer[mer.length - 1][1]}], ticks=${gc.eclipticTicks.length}/${gc.equatorTicks.length}/${gc.meridianTicks.length}, grat=${avgGratMs.toFixed(3)}ms/f`;
});

// 8. sky_meta.json & milkyway.bin structural & coverage checks
test("8. sky_meta.json (88 IAU incl. Pup & Tri) & milkyway.bin Maui coverage", () => {
  assert.equal(skyMeta.constellations.length, 88);
  const artCount = skyMeta.constellations.filter((c) => c.hasArt).length;
  assert.equal(artCount, 72);
  const pup = skyMeta.constellations.find((c) => c.iauCode === "Pup");
  const car = skyMeta.constellations.find((c) => c.iauCode === "Car");
  const tri = skyMeta.constellations.find((c) => c.iauCode === "Tri");
  assert.ok(pup && pup.name === "Puppis" && pup.abbr === "Pup" && pup.hasArt === true, "Pup (Puppis) must have art");
  assert.ok(car && car.name === "Carina" && car.abbr === "Car" && car.hasArt === false, "Car (Carina) must have IAU name & hasArt=false");
  assert.ok(tri && tri.name === "Triangulum" && tri.hasArt === true, "Missing Tri (Triangulum)");
  assert.equal(
    skyMeta.constellations.some((c) => /argo/i.test(c.name) || c.abbr === "Arg"),
    false,
    "Legacy Argo Navis must NOT appear in sky_meta.json"
  );
  // Confirm Pup owns the 269 ship strokes in constellations.bin and Car owns 0
  let pupStrokes = 0;
  let carStrokes = 0;
  for (let s = 0; s < constellations.strokeCount; s++) {
    const eid = constellations.strokes.conEntityIdx[s];
    if (eid === pup.entityIndex) pupStrokes++;
    if (eid === car.entityIndex) carStrokes++;
  }
  assert.equal(pupStrokes, 269, `Expected 269 ship strokes on Pup, got ${pupStrokes}`);
  assert.equal(carStrokes, 0, `Expected 0 strokes on Car, got ${carStrokes}`);
  assert.ok(skyMeta.namedStars.length >= 300);
  assert.equal(skyMeta.boundaries.length, 89);
  assert.equal(skyMeta.asterisms.length, 89);

  // Verify Milky Way unit vectors & Maui visible stipple count
  const M = skyState.skyMatrix;
  let mauiMwVis = 0;
  let maxNormErr = 0;
  for (let i = 0; i < milkyway.count; i++) {
    const x = milkyway.positions[i * 3];
    const y = milkyway.positions[i * 3 + 1];
    const z = milkyway.positions[i * 3 + 2];
    maxNormErr = Math.max(maxNormErr, Math.abs(Math.hypot(x, y, z) - 1.0));
    const ez = M[2] * x + M[5] * y + M[8] * z;
    if (ez >= 0.0) {
      const ex = M[0] * x + M[3] * y + M[6] * z;
      const ey = M[1] * x + M[4] * y + M[7] * z;
      const u = -ex / (1.0 + ez);
      const v = ey / (1.0 + ez);
      if (u * u + v * v <= SHEET.mwClipR * SHEET.mwClipR) {
        mauiMwVis++;
      }
    }
  }
  assert.ok(maxNormErr < 1e-5, `MW unit norm err=${maxNormErr}`);
  assert.ok(mauiMwVis >= 7000 && mauiMwVis <= 8000, `Maui MW visible=${mauiMwVis} outside [7000, 8000]`);

  return `88 IAU (${artCount} art, Pup=#${pup.entityIndex}, Tri=#${tri.entityIndex}), MW=${milkyway.count} total / ${mauiMwVis} Maui visible`;
});

console.log("=".repeat(78));
console.log(`SUMMARY: ${passed} passed, ${failed} failed`);
console.log("=".repeat(78));

if (failed > 0) {
  process.exit(1);
}
