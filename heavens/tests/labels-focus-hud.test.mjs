#!/usr/bin/env node
/**
 * Map of the Heavens — Module 2B Unit & Regression Tests
 * ======================================================
 * Run: `node --test heavens/tests/labels-focus-hud.test.mjs`
 *
 * Verifies:
 *   1. Off-icon outside-circle geometry invariant & deterministic cluster staggering
 *      (Saturn / Uranus / Pluto / Moon conjunctions + Gold Birth Diamonds), color-matched
 *      role semantics, Law 2 sign formatting, and dynamic aperture zoom scaling.
 *   2. Editorial reticle/ring radius cap (<= 7.0 mm) & zero oversized pulsing/shockwave rings
 *      in `sky-demo-layer.js`.
 *   3. Upstream Ticket `M1-T2`: Law 2 null-safety on `eclipticLonToJ2000Vec` & internal
 *      `eclipticLonToUnitVec`, plus deletion of unreachable dead inner `pick()`.
 *   4. Exterior instrument collar SVG geometry clearance: zero 6-o'clock bottom-rim text
 *      collisions with `#guided-whisper-cue` ("Tap outside the circle for full starfield")
 *      across all collar modes (including `"◎ LIVE SKY · DEC 18"`), plus outside-circle
 *      clearance on pinned sky callouts.
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  solveSkyLabels,
  pointToObbDistM,
  computeOffIconCenterForAngle,
  formatAstroBodyLabel,
  getMarkerExclusionRadiusM,
  MIN_MARKER_LABEL_CLEARANCE_M,
} from "../src/layout/label-solver.js";
import { computeApertureLabelScale } from "../src/layout/layout-renderer.js";
import {
  encodeLabelRoleTint,
  getRoleTintPaletteForPreset,
} from "../src/layout/text-atlas.js";
import {
  MAX_EDITORIAL_RETICLE_RADIUS_M,
  eclipticLonToJ2000Vec,
  createSkyDemoLayer,
} from "../src/render/sky-demo-layer.js";
import {
  COLLAR_VIEWBOX_SIZE,
  COLLAR_DISC_R,
  COLLAR_BOTTOM_SAFE_ZONE_DEG,
  PINNED_CALLOUT_MIN_CLEARANCE_PX,
  isAngleInBottomWhisperZone,
  avoidBottomWhisperZone,
  renderExteriorInstrumentCollar,
  getCollarPalette,
} from "../src/ui/guided-instrument-collar.js";
import {
  buildSkyMatrix,
  computeSkyState,
  computeTimeState,
} from "../src/ephemeris/ephemeris.js";
import {
  parseStarsBuffer,
  parseConstellationsBuffer,
  parseMilkyWayBuffer,
} from "../src/ephemeris/catalog-loader.js";
import { ENTITY_SLOTS, MAUI_BENCHMARK, SHEET, uvToMeters } from "../src/contracts.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HEAVENS_DIR = path.resolve(__dirname, "..");
const SKY_DEMO_LAYER_PATH = path.join(HEAVENS_DIR, "src", "render", "sky-demo-layer.js");

function loadCatalogs() {
  const dataDir = path.join(HEAVENS_DIR, "data");
  const meta = JSON.parse(fs.readFileSync(path.join(dataDir, "sky_meta.json"), "utf8"));
  return {
    stars: parseStarsBuffer(fs.readFileSync(path.join(dataDir, "stars.bin"))),
    constellations: parseConstellationsBuffer(fs.readFileSync(path.join(dataDir, "constellations.bin"))),
    milkyway: parseMilkyWayBuffer(fs.readFileSync(path.join(dataDir, "milkyway.bin"))),
    meta,
    namedStarByIndex: new Map((meta.namedStars || []).map((ns) => [ns.starIndex, ns])),
  };
}

function makeTestSkyDemoLayer() {
  return createSkyDemoLayer({
    sharedUniforms: {
      uDiscCenter: { value: [SHEET.discCxM, SHEET.discCyM] },
      uDiscRadius: { value: SHEET.discRM },
    },
  });
}

function obbOverlap(a, b) {
  const ax = a.xM, ay = a.yM, ahw = (a.boxWMm * 0.001) * 0.5, ahh = (a.boxHMm * 0.001) * 0.5;
  const bx = b.xM, by = b.yM, bhw = (b.boxWMm * 0.001) * 0.5, bhh = (b.boxHMm * 0.001) * 0.5;
  return Math.abs(ax - bx) < (ahw + bhw) && Math.abs(ay - by) < (ahh + bhh);
}

// =============================================================================
// 1. Off-Icon Outside-Circle Clearance Invariant & Clustered Outer-Planet Test
// =============================================================================

test("computeOffIconCenterForAngle guarantees exact outside-circle clearance across all 360 degrees", () => {
  const ax = SHEET.discCxM + 0.015;
  const ay = SHEET.discCyM - 0.020;
  const wM = 0.028;
  const hM = 0.0052;
  const reqDistM = 0.0078;

  for (let deg = 0; deg < 360; deg += 5) {
    const [cx, cy] = computeOffIconCenterForAngle(ax, ay, wM, hM, deg, reqDistM);
    const d = pointToObbDistM(ax, ay, cx, cy, wM, hM, 0.0);
    assert.ok(
      d >= reqDistM - 1e-9,
      `Angle ${deg}° violated clearance: got ${(d * 1000).toFixed(3)}mm < ${(reqDistM * 1000).toFixed(3)}mm`
    );
  }
});

test("formatAstroBodyLabel emits compact Planet + Zodiac symbols without clashing sign words and obeys Law 2 null-safety", () => {
  assert.equal(
    formatAstroBodyLabel({ bodyName: "Sun", eclLonDeg: 88.7 }, { isNatal: true }),
    "\u2609 SUN \u00B7 \u264A"
  );
  assert.equal(
    formatAstroBodyLabel({ bodyName: "Sun", eclLonDeg: 88.7 }, { isNatal: true, isFocused: true }),
    "\u2609 SUN \u00B7 28\u00B0\u264A"
  );
  assert.equal(
    formatAstroBodyLabel({ bodyName: "Moon", eclLonDeg: 214.0 }, { isNatal: true }),
    "\u263D MOON \u00B7 \u264F"
  );
  assert.equal(
    formatAstroBodyLabel({ bodyName: "Ascendant", sign: "Leo" }, { isNatal: true }),
    "\u25C6 RISING \u00B7 \u264C"
  );
  assert.equal(
    formatAstroBodyLabel({ name: "Moon", eclLonDeg: 214.0 }, { isFocused: true }),
    "\u263D MOON \u00B7 \u264F"
  );
  assert.equal(
    formatAstroBodyLabel({ name: "Jupiter", eclLonDeg: 147.0, isRetrograde: true }, { isFocused: true }),
    "\u2643 JUPITER \u00B7 \u264C \u211E"
  );
  assert.equal(
    formatAstroBodyLabel({ name: "Saturn", eclLonDeg: 10.0 }, { isFocused: false }),
    "\u2644 SATURN"
  );
  assert.equal(
    formatAstroBodyLabel({ name: "Uranus", eclLonDeg: 63.0 }, { isFocused: false }),
    "\u2645 URANUS"
  );

  // Law 2: null/undefined/blank eclLonDeg must NEVER coerce to Aries (♈ / ARIES)!
  for (const badLon of [null, undefined, "", "  ", NaN, false, {}]) {
    const lbl = formatAstroBodyLabel({ name: "Saturn", eclLonDeg: badLon }, { isFocused: true });
    assert.ok(!lbl.includes("ARIES") && !lbl.includes("\u2648"), `Invalid lon ${JSON.stringify(badLon)} coerced to Aries: ${lbl}`);
    assert.ok(lbl.includes("SATURN"), `Expected planet name in label, got ${lbl}`);
  }
});

test("Tight Saturn/Uranus/Pluto/Moon + Gold Birth Diamond cluster maintains strict outside-circle clearance and zero overlaps", () => {
  const catalogs = loadCatalogs();
  const baseSky = computeSkyState({
    latDeg: MAUI_BENCHMARK.latDeg,
    lonDeg: MAUI_BENCHMARK.lonDeg,
    dateStr: MAUI_BENCHMARK.dateStr,
    timeStr: MAUI_BENCHMARK.timeStr,
    tzOffsetStr: MAUI_BENCHMARK.tzOffsetStr,
  }, catalogs);

  // Synthesize a tight conjunction cluster near mid-disc (u, v around +0.18, +0.14):
  // Saturn, Uranus, Pluto, Moon + Natal Sun & Natal Moon all within ~10–18 mm of one another!
  const clusterPlanets = [
    { name: "Moon",    visible: true, u: 0.180, v: 0.140, mag: -10.0, eclLonDeg: 214.0, phasePct: 32, isHighlighted: true },
    { name: "Saturn",  visible: true, u: 0.245, v: 0.160, mag: 0.8,   eclLonDeg: 356.0, isRetrograde: false, isHighlighted: true },
    { name: "Uranus",  visible: true, u: 0.125, v: 0.185, mag: 5.7,   eclLonDeg: 63.0,  isRetrograde: true,  isHighlighted: true },
    { name: "Pluto",   visible: true, u: 0.210, v: 0.085, mag: 14.3,  eclLonDeg: 304.0, isRetrograde: false, isHighlighted: true },
    { name: "Jupiter", visible: true, u: -0.220, v: 0.260, mag: -2.4, eclLonDeg: 147.0, isRetrograde: true },
  ];
  const [nSunX, nSunY] = uvToMeters(0.155, 0.095);
  const [nMoonX, nMoonY] = uvToMeters(0.265, 0.105);
  const natalAnchors = [
    { label: "Natal Sun", bodyName: "Sun", sign: "Gemini", lonDeg: 88.7, xM: nSunX, yM: nSunY, isFocused: true },
    { label: "Natal Moon", bodyName: "Moon", sign: "Scorpio", lonDeg: 214.0, xM: nMoonX, yM: nMoonY, isFocused: false },
  ];

  const clusterSky = {
    ...baseSky,
    showOuterPlanets: true,
    focusedEntityIds: new Set([
      ENTITY_SLOTS.PLANET_IDS.Moon,
      ENTITY_SLOTS.PLANET_IDS.Saturn,
      ENTITY_SLOTS.PLANET_IDS.Uranus,
      ENTITY_SLOTS.PLANET_IDS.Pluto,
    ]),
    planets: clusterPlanets,
    natalAnchors,
  };

  for (const rigidMotionLock of [false, true]) {
    const sol = solveSkyLabels({ skyState: clusterSky, catalogs, rigidMotionLock });
    const astroLabels = sol.labels.filter((l) => l.category === "planet" || l.category === "natal");
    assert.equal(
      astroLabels.length,
      clusterPlanets.length + natalAnchors.length,
      `rigid=${rigidMotionLock}: all ${clusterPlanets.length + natalAnchors.length} planet/natal markers must receive labels (got ${astroLabels.length})`
    );

    // Collect all marker centers & required exclusion radii
    const allMarkers = astroLabels.map((l) => ({
      id: l.id,
      xM: l.anchorXM,
      yM: l.anchorYM,
      markerRadiusM: l.markerRadiusM,
      reqClearanceM: l.markerRadiusM + MIN_MARKER_LABEL_CLEARANCE_M,
    }));

    // 1. Verify HARD outside-circle clearance against OWN and ALL neighbor markers
    for (const lbl of astroLabels) {
      const wM = lbl.boxWMm * 0.001;
      const hM = lbl.boxHMm * 0.001;
      // Verify label text includes name (never bare icon alone!)
      assert.ok(lbl.text.replace(/[^A-Z]/g, "").length >= 3, `Bare icon without text name: ${lbl.text}`);
      // Verify semantic color-matching role
      if (lbl.category === "natal") {
        assert.equal(lbl.labelRole, "natal", `Natal label ${lbl.id} must have labelRole="natal"`);
        assert.equal(encodeLabelRoleTint(lbl.labelRole), 1.0);
      } else {
        assert.ok(
          lbl.labelRole === "live_focus" || lbl.labelRole === "live_planet",
          `Live planet ${lbl.id} must have cyan live role, got ${lbl.labelRole}`
        );
        assert.equal(encodeLabelRoleTint(lbl.labelRole), 2.0);
      }
      // Verify rim containment (r <= 0.965)
      assert.ok(Math.hypot(lbl.u, lbl.v) <= 0.965, `Label ${lbl.id} exceeded rim r <= 0.965`);

      for (const mk of allMarkers) {
        const edgeDist = pointToObbDistM(mk.xM, mk.yM, lbl.xM, lbl.yM, wM, hM, lbl.angleDeg || 0.0);
        assert.ok(
          edgeDist >= mk.reqClearanceM - 1e-5,
          `rigid=${rigidMotionLock}: ${lbl.id} ("${lbl.text}") infringed marker ${mk.id} circle: ${(edgeDist * 1000).toFixed(2)}mm < ${(mk.reqClearanceM * 1000).toFixed(2)}mm`
        );
      }
    }

    // 2. Verify ZERO pairwise OBB overlaps among clustered planet & natal labels
    for (let i = 0; i < astroLabels.length; i++) {
      for (let j = i + 1; j < astroLabels.length; j++) {
        assert.equal(
          obbOverlap(astroLabels[i], astroLabels[j]),
          false,
          `rigid=${rigidMotionLock}: Clustered labels overlapped: "${astroLabels[i].text}" vs "${astroLabels[j].text}"`
        );
      }
    }
  }
});

test("Dynamic aperture zoom scaling and preset role-tint palettes (dark & light archival paper)", () => {
  // Default / invalid zoom falls back safely to 1.0 (never shrinks below legibility at 1.0x)
  assert.equal(computeApertureLabelScale(1.0), 1.0);
  assert.equal(computeApertureLabelScale(null), 1.0);
  assert.equal(computeApertureLabelScale(undefined), 1.0);
  assert.equal(computeApertureLabelScale(0.8), 1.0);

  // Smooth inverse sub-linear scaling across zoom 1.0 -> 2.6x
  const s15 = computeApertureLabelScale(1.5);
  const s20 = computeApertureLabelScale(2.0);
  const s24 = computeApertureLabelScale(2.4);
  assert.ok(s15 < 1.0 && s15 > s20 && s20 > s24, `Expected monotonic inverse zoom scaling: 1.0 > ${s15} > ${s20} > ${s24}`);
  // Apparent on-screen size (zoom * scale) stays gently readable (~1.1x..1.35x, never giant 2.4x!)
  const apparent24 = 2.4 * s24;
  assert.ok(apparent24 >= 1.10 && apparent24 <= 1.45, `Apparent label size at 2.4x must stay editorial (got ${apparent24.toFixed(2)}x)`);

  // Dark vs light archival paper tint palettes stay distinct & legible
  const darkPal = getRoleTintPaletteForPreset("ASA_SMITH_1850");
  const sunPal = getRoleTintPaletteForPreset("ARCHIVAL_SUN");
  assert.equal(darkPal.isLightPaper, false);
  assert.equal(sunPal.isLightPaper, true);
  assert.notEqual(darkPal.natalHex, darkPal.liveHex, "Gold natal & cyan live tints must be visually distinct");
  assert.notEqual(sunPal.natalHex, sunPal.liveHex, "Archival sun bronze-gold & deep cerulean must be visually distinct");
  assert.notEqual(darkPal.liveHex, sunPal.liveHex, "Archival sun light-paper live tint must adapt for light paper contrast");
});

// =============================================================================
// 2. Reticle/Ring Radius Cap <= 7.0 mm & Zero Expanding Shockwaves
// =============================================================================

test("sky-demo-layer enforces <= 7.0 mm editorial reticle cap and zero expanding shockwaves", () => {
  assert.ok(
    MAX_EDITORIAL_RETICLE_RADIUS_M <= 0.0070,
    `MAX_EDITORIAL_RETICLE_RADIUS_M must be <= 7.0 mm, got ${(MAX_EDITORIAL_RETICLE_RADIUS_M * 1000).toFixed(2)} mm`
  );

  const ts = computeTimeState(
    MAUI_BENCHMARK.dateStr,
    MAUI_BENCHMARK.timeStr,
    MAUI_BENCHMARK.tzOffsetStr,
    MAUI_BENCHMARK.lonDeg
  );
  const skyMatrix = { elements: buildSkyMatrix(ts.lstDeg, MAUI_BENCHMARK.latDeg, ts.jdUtc) };
  const layer = makeTestSkyDemoLayer();
  layer.setSkyTimeState(ts);

  // Measure max radial extent of vertices emitted around a visible focused marker in natal_transits
  // (using a single visible natalAnchor with natalIgnitePulse + focusedNatalLabel, no beams/wedges)
  layer.setDemo({
    mode: "natal_transits",
    natalAnchors: [{ label: "Natal Sun", bodyName: "Sun", lonDeg: 64.0, sign: "Gemini" }],
    transitPoints: [],
    beams: [],
    natalIgnitePulse: true,
    focusedNatalLabel: "Natal Sun",
    showCyan: false,
    showBeams: false,
  });
  layer.update(skyMatrix, 0.5);
  const markers = layer.group.userData.overlayMarkers || [];
  assert.equal(markers.length, 1, "Expected 1 rendered natal anchor marker");
  const anchor = markers[0];
  {
    const geo = layer.mesh.geometry;
    const count = geo.drawRange.count;
    const pos = geo.getAttribute("position").array;
    let maxDistM = 0;
    for (let i = 0; i < count; i++) {
      const d = Math.hypot(pos[i * 3] - anchor.xM, pos[i * 3 + 1] - anchor.yM);
      if (d > maxDistM) maxDistM = d;
    }
    assert.ok(
      maxDistM > 0.003 && maxDistM <= 0.0070,
      `Focused natal anchor ring radius must be <= 7.0 mm (got ${(maxDistM * 1000).toFixed(2)} mm)`
    );
  }

  // Verify single spotlighted live planet hair-ring in natal_transits <= 7.0 mm
  layer.setDemo({
    mode: "natal_transits",
    natalAnchors: [],
    transitPoints: [{ label: "Uranus", lonDeg: 64.0, spotlight: true }],
    beams: [],
    focusedTransitName: "Uranus",
    showGold: false,
    showBeams: false,
  });
  layer.update(skyMatrix, 0.5);
  {
    const tp = (layer.group.userData.overlayMarkers || [])[0];
    assert.ok(tp, "Expected visible transit point marker");
    const geo = layer.mesh.geometry;
    const count = geo.drawRange.count;
    const pos = geo.getAttribute("position").array;
    let maxDistM = 0;
    for (let i = 0; i < count; i++) {
      const d = Math.hypot(pos[i * 3] - tp.xM, pos[i * 3 + 1] - tp.yM);
      if (d > maxDistM) maxDistM = d;
    }
    assert.ok(
      maxDistM > 0.004 && maxDistM <= 0.0070,
      `Focused live planet spotlight reticle must be <= 7.0 mm (got ${(maxDistM * 1000).toFixed(2)} mm)`
    );
  }

  // Verify selection reticle stays <= 7.0 mm across time
  layer.clearDemo();
  layer.setSelectionReticle({ name: "Saturn", lonDeg: 64.0 });
  for (const dt of [0.0, 0.35, 0.7, 1.2]) {
    layer.update(skyMatrix, dt);
    const geo = layer.mesh.geometry;
    const count = geo.drawRange.count;
    const pos = geo.getAttribute("position").array;
    let maxDistM = 0;
    for (let i = 0; i < count; i++) {
      const d = Math.hypot(pos[i * 3] - anchor.xM, pos[i * 3 + 1] - anchor.yM);
      if (d > maxDistM) maxDistM = d;
    }
    assert.ok(
      maxDistM > 0.004 && maxDistM <= 0.0070,
      `Selection reticle at dt=${dt} must be <= 7.0 mm (got ${(maxDistM * 1000).toFixed(2)} mm)`
    );
  }

  // Static audit: zero legacy oversized pulse/shockwave rings in sky-demo-layer.js
  const src = fs.readFileSync(SKY_DEMO_LAYER_PATH, "utf8");
  assert.ok(!src.includes("0.0138 + 0.0022"), "Legacy 16.0 mm pulsing ring must be removed");
  assert.ok(!src.includes("0.0052 + 0.0135"), "Legacy 18.7 mm expanding shockwave must be removed");
  assert.ok(!/addRing\([^)]*0\.0086/.test(src), "Legacy 8.6 mm natal ring must be removed");
  assert.ok(!/addSpotlightReticle\([^)]*1\.38/.test(src), "Legacy oversized addSpotlightReticle(..., 1.38) must be removed");
  assert.ok(!/addSpotlightReticle\([^)]*1\.32/.test(src), "Legacy oversized addSpotlightReticle(..., 1.32) must be removed");

  layer.dispose();
});

// =============================================================================
// 3. Upstream Ticket M1-T2: Null-Safety on eclipticLonToJ2000Vec & Dead pick()
// =============================================================================

test("M1-T2: eclipticLonToJ2000Vec returns null on invalid inputs, preserves 0° Aries, and dead inner pick() is removed", () => {
  const invalidInputs = [null, undefined, "", "   ", false, true, NaN, Infinity, -Infinity, {}, [], "Aries"];
  for (const bad of invalidInputs) {
    assert.strictEqual(
      eclipticLonToJ2000Vec(bad),
      null,
      `eclipticLonToJ2000Vec(${JSON.stringify(bad)}) must return null (zero 0° Aries coercion)`
    );
  }

  for (const zeroVal of [0, -0, "0", " 0 ", 360]) {
    const v = eclipticLonToJ2000Vec(zeroVal);
    assert.ok(Array.isArray(v) && v.length === 3, `Valid 0° Aries input ${JSON.stringify(zeroVal)} must return 3-vector`);
    const len = Math.hypot(v[0], v[1], v[2]);
    assert.ok(Math.abs(len - 1.0) < 1e-6, `Expected unit vector for ${zeroVal}, got len=${len}`);
  }

  // Verify sky-demo-layer.js has ONLY ONE `function pick(` declaration (dead inner pick deleted!)
  const src = fs.readFileSync(SKY_DEMO_LAYER_PATH, "utf8");
  const pickMatches = src.match(/\bfunction\s+pick\s*\(/g) || [];
  assert.equal(pickMatches.length, 1, `Expected exactly 1 function pick() in sky-demo-layer.js, found ${pickMatches.length}`);

  // Verify internal eclipticLonToUnitVec never falls back to [1, 0, 0]
  assert.ok(!/if\s*\(\s*safeLon\s*===\s*null\s*\)\s*return\s*\[\s*1\s*,\s*0\s*,\s*0\s*\]/.test(src),
    "eclipticLonToUnitVec must return null on invalid input, never [1, 0, 0]");

  // Runtime check: malformed null longitudes across modes emit zero NaN vertices and never throw
  const ts = computeTimeState(MAUI_BENCHMARK.dateStr, MAUI_BENCHMARK.timeStr, MAUI_BENCHMARK.tzOffsetStr, MAUI_BENCHMARK.lonDeg);
  const skyMatrix = { elements: buildSkyMatrix(ts.lstDeg, MAUI_BENCHMARK.latDeg, ts.jdUtc) };
  const layer = makeTestSkyDemoLayer();
  layer.setSkyTimeState(ts);
  for (const spec of [
    { mode: "aspect", lonADeg: null, lonBDeg: 120, angleDeg: 120 },
    { mode: "natal_placement", targetLonDeg: null },
    { mode: "natal_transits", natalAnchors: [{ label: "Bad", lonDeg: null }], transitPoints: [{ label: "Bad", lonDeg: "" }], beams: [{ fromLonDeg: null, toLonDeg: NaN }] },
  ]) {
    layer.setDemo(spec);
    assert.doesNotThrow(() => layer.update(skyMatrix, 0.1));
    assert.equal(layer.mesh.geometry.drawRange.count, 0, `Invalid spec ${spec.mode} must emit 0 vertices`);
  }
  layer.dispose();
});

// =============================================================================
// 4. Exterior Collar SVG Bottom-Rim Clearance & Pinned Callout Invariant
// =============================================================================

function extractReferencedTextPathGeometry(svg) {
  const pathById = new Map();
  const pathRe = /<path\s+id="([^"]+)"\s+d="([^"]+)"/g;
  let m;
  while ((m = pathRe.exec(svg)) !== null) {
    pathById.set(m[1], m[2]);
  }
  const results = [];
  const tpRe = /<text[^>]*fill="([^"]+)"[^>]*><textPath\s+href="#([^"]+)"[^>]*>([^<]*)<\/textPath><\/text>/g;
  while ((m = tpRe.exec(svg)) !== null) {
    const [, fill, pathId, text] = m;
    const d = pathById.get(pathId) || "";
    // Parse M x0 y0 A rx ry rot largeArc sweep x1 y1
    const dm = d.match(/M\s+([-\d.]+)\s+([-\d.]+)\s+A\s+([-\d.]+)\s+([-\d.]+)\s+\d+\s+(\d)\s+(\d)\s+([-\d.]+)\s+([-\d.]+)/);
    if (!dm) continue;
    const x0 = Number(dm[1]), y0 = Number(dm[2]);
    const r = Number(dm[3]);
    const sweep = Number(dm[6]);
    const x1 = Number(dm[7]), y1 = Number(dm[8]);
    // Compute midpoint angle on circle centered at (300, 300)
    const cx = COLLAR_VIEWBOX_SIZE * 0.5;
    const cy = COLLAR_VIEWBOX_SIZE * 0.5;
    const a0 = ((Math.atan2(y0 - cy, x0 - cx) * 180) / Math.PI + 90 + 360) % 360;
    const a1 = ((Math.atan2(y1 - cy, x1 - cx) * 180) / Math.PI + 90 + 360) % 360;
    const span = sweep === 1 ? ((a1 - a0 + 360) % 360) : ((a0 - a1 + 360) % 360);
    const midDeg = sweep === 1 ? (a0 + span * 0.5) % 360 : (a0 - span * 0.5 + 360) % 360;
    const midRad = ((midDeg - 90) * Math.PI) / 180;
    const midX = cx + Math.cos(midRad) * r;
    const midY = cy + Math.sin(midRad) * r;
    results.push({ pathId, text, fill, r, midDeg, midX, midY, startDeg: a0, endDeg: a1, span });
  }
  return results;
}

test("Exterior instrument collar keeps 6-o'clock bottom rim 100% clear of #guided-whisper-cue across all modes", () => {
  assert.equal(isAngleInBottomWhisperZone(180), true);
  assert.equal(isAngleInBottomWhisperZone(avoidBottomWhisperZone(180)), false);
  assert.equal(isAngleInBottomWhisperZone(avoidBottomWhisperZone(165)), false);
  assert.equal(isAngleInBottomWhisperZone(avoidBottomWhisperZone(195)), false);

  const pal = getCollarPalette("ASA_SMITH_1850");
  const testCases = [
    {
      name: "dual_layer LIVE SKY DEC 18 (both)",
      ctx: { mode: "dual_layer", activeLayer: "both", birthLabel: "◆ GOLD · BIRTH SKY", liveLabel: "◎ LIVE SKY · DEC 18" },
      expectText: "◎ LIVE SKY · DEC 18",
    },
    {
      name: "dual_layer LIVE SKY DEC 18 (live only)",
      ctx: { mode: "dual_layer", activeLayer: "live", liveLabel: "◎ LIVE SKY · DEC 18" },
      expectText: "◎ LIVE SKY · DEC 18",
    },
    {
      name: "dual_layer active transit at 180°",
      ctx: { mode: "dual_layer", activeLayer: "transit", liveLabel: "◎ LIVE SKY · DEC 18", orbDeg: 1.4, transitAngleDeg: 180 },
      expectText: "◎ LIVE SKY · DEC 18",
    },
    {
      name: "degree_tracker pointing 180° with driveModifier",
      ctx: { mode: "degree_tracker", bodyName: "Mercury", signName: "Gemini", eclLonDeg: 75, pointerAngleDeg: 180, driveModifier: "MERCURY (MIND) × GEMINI (AIR)" },
    },
    {
      name: "aspect_vernier midpoint at 180°",
      ctx: { mode: "aspect_vernier", angleDeg: 120, startAngleDeg: 120, endAngleDeg: 240, aspectName: "Trine" },
    },
    {
      name: "pace_compare planetary_pace portal",
      ctx: { mode: "pace_compare", portalActive: true, portalKind: "planetary_pace" },
    },
    {
      name: "pace_compare live bodies at 180°",
      ctx: { mode: "pace_compare", moonAngleDeg: 180, jupiterAngleDeg: 170, saturnAngleDeg: 190 },
    },
    {
      name: "precession_dial equinox",
      ctx: { mode: "precession_dial", phase: "equinox", equinoxAngleDeg: 0 },
    },
    {
      name: "precession_dial drift",
      ctx: { mode: "precession_dial", year: 2026, driftDeg: 30.4, equinoxAngleDeg: 0 },
    },
    {
      name: "element_triad with bottom vertex at 180°",
      ctx: { mode: "element_triad", element: "Air", signAnglesDeg: [60, 180, 300] },
    },
    {
      name: "retrograde portal",
      ctx: { mode: "dual_layer", portalActive: true, portalKind: "retrograde", rxPhase: "retrograde" },
    },
  ];

  for (const tc of testCases) {
    const svg = renderExteriorInstrumentCollar(tc.ctx);
    const items = extractReferencedTextPathGeometry(svg);
    assert.ok(items.length > 0, `${tc.name}: expected collar rim labels`);

    if (tc.expectText) {
      const liveItem = items.find((it) => it.text === tc.expectText);
      assert.ok(liveItem, `${tc.name}: expected "${tc.expectText}" label in collar SVG`);
      assert.equal(liveItem.fill, pal.cyan, `${tc.name}: live sky label must be color-matched in cyan`);
      assert.ok(liveItem.midY < COLLAR_VIEWBOX_SIZE * 0.5, `${tc.name}: "${tc.expectText}" should sit cleanly in upper shoulder (midY=${liveItem.midY.toFixed(1)})`);
    }

    for (const it of items) {
      assert.equal(
        isAngleInBottomWhisperZone(it.midDeg),
        false,
        `${tc.name}: collar label "${it.text}" landed in 6-o'clock whisper collision zone (midDeg=${it.midDeg.toFixed(1)}°, safe zone [${COLLAR_BOTTOM_SAFE_ZONE_DEG.min}°, ${COLLAR_BOTTOM_SAFE_ZONE_DEG.max}°])`
      );
      // Confirm no text midpoint drops into the bottom whisper region directly beneath the circle (y > 540 near x=300)
      assert.ok(
        !(it.midY > 540 && Math.abs(it.midX - 300) < 110),
        `${tc.name}: collar label "${it.text}" intruded into bottom whisper band at (${it.midX.toFixed(1)}, ${it.midY.toFixed(1)})`
      );
    }
  }
});

test("Pinned sky callouts enforce outside-circle clearance and zero pairwise pill overlap in clustered sky regions", () => {
  const anchors = [
    { x: 310, y: 260, title: "◆ SUN · GEMINI", sub: "Birth Placement", accent: "gold" },
    { x: 326, y: 274, title: "◎ LIVE JUPITER", sub: "Trine · 1.2° Orb", accent: "cyan" },
    { x: 294, y: 278, title: "◎ SATURN", sub: "Live Outer Ring", accent: "cyan" },
  ];
  const svg = renderExteriorInstrumentCollar({
    mode: "dual_layer",
    activeLayer: "both",
    liveLabel: "◎ LIVE SKY · DEC 18",
    pinnedCallouts: anchors,
  });

  // Extract rendered callout pill rectangles
  const rectRe = /<rect\s+x="([-\d.]+)"\s+y="([-\d.]+)"\s+width="([-\d.]+)"\s+height="([-\d.]+)"[^>]*stroke="([^"]+)"/g;
  const rects = [];
  let rm;
  while ((rm = rectRe.exec(svg)) !== null) {
    rects.push({
      x: Number(rm[1]),
      y: Number(rm[2]),
      w: Number(rm[3]),
      h: Number(rm[4]),
      stroke: rm[5],
    });
  }
  assert.equal(rects.length, anchors.length, `Expected ${anchors.length} pinned callout pills`);

  const pal = getCollarPalette("ASA_SMITH_1850");
  assert.equal(rects[0].stroke, pal.goldBright, "Gold Birth Diamond callout must be gold");
  assert.equal(rects[1].stroke, pal.cyan, "Live Jupiter callout must be cyan");
  assert.equal(rects[2].stroke, pal.cyan, "Live Saturn callout must be cyan");

  // 1. Every pill must sit strictly OUTSIDE every anchor's marker circle
  for (let i = 0; i < rects.length; i++) {
    const r = rects[i];
    const rcx = r.x + r.w * 0.5;
    const rcy = r.y + r.h * 0.5;
    for (let j = 0; j < anchors.length; j++) {
      const a = anchors[j];
      const ox = Math.max(0, Math.abs(a.x - rcx) - r.w * 0.5);
      const oy = Math.max(0, Math.abs(a.y - rcy) - r.h * 0.5);
      const dist = Math.hypot(ox, oy);
      assert.ok(
        dist >= PINNED_CALLOUT_MIN_CLEARANCE_PX - 1.0,
        `Callout pill #${i} encroached anchor #${j}: dist=${dist.toFixed(1)}px < ${PINNED_CALLOUT_MIN_CLEARANCE_PX}px`
      );
    }
  }

  // 2. Zero pairwise pill overlap
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i], b = rects[j];
      const overlap = a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
      assert.equal(overlap, false, `Pinned callout pills #${i} and #${j} overlapped!`);
    }
  }
});

// =============================================================================
// 5. Rigid Solver Rim Containment (r <= 0.955), Gold Diamond Clearance,
//    ZENITH/Constellation Avoidance & Guided Tour / Print Studio Chrome Hiding
// =============================================================================

test("solveSkyLabelsRigid enforces r <= 0.955 rim containment, Gold Birth Diamond clearance, and ZENITH/constellation avoidance", () => {
  const catalogs = loadCatalogs();
  const baseSky = computeSkyState(MAUI_BENCHMARK, catalogs);
  const seedSol = solveSkyLabels({ skyState: baseSky, catalogs });

  const pegLabel = seedSol.labels.find((l) => l.iauCode === "Peg");
  const zenLabel = seedSol.labels.find((l) => l.id === "special_zenith");
  assert.ok(zenLabel, "Expected ZENITH label in seed solution");

  const [sunX, sunY] = uvToMeters(-0.925, 0.045);
  const [ascX, ascY] = uvToMeters(-0.945, -0.055);
  const moonU = pegLabel ? pegLabel.u : 0.02;
  const moonV = pegLabel ? pegLabel.v : 0.01;

  const rigidSky = {
    ...baseSky,
    showSun: true,
    showPlanetSigns: true,
    isPlanetsVeil: true,
    planets: [
      { name: "Sun", visible: true, u: -0.925, v: 0.045, mag: -26.7, eclLonDeg: 195.0, sign: "Libra", isHighlighted: true },
      { name: "Moon", visible: true, u: moonU, v: moonV, mag: -10.5, eclLonDeg: 332.0, phasePct: 58 },
      { name: "Saturn", visible: true, u: 0.01, v: -0.01, mag: 0.8, eclLonDeg: 356.0 },
    ],
    natalAnchors: [
      { id: "rising_scorpio", label: "Scorpio Rising", bodyName: "Rising", sign: "Scorpio", lonDeg: 224.0, xM: ascX, yM: ascY, isFocused: true },
      { id: "sun_libra_natal", label: "Natal Sun", bodyName: "Sun", sign: "Libra", lonDeg: 195.0, xM: sunX + 0.008, yM: sunY + 0.012, isFocused: true },
    ],
  };

  const rigidSol = solveSkyLabels({
    skyState: rigidSky,
    catalogs,
    prevSolution: seedSol,
    isScrubbing: true,
    rigidMotionLock: true,
  });

  const astroLabels = rigidSol.labels.filter((l) => l.category === "planet" || l.category === "natal");
  const staticLabels = rigidSol.labels.filter(
    (l) => l.category === "special" || l.category === "constellation" || l.category === "great_circle"
  );

  assert.ok(astroLabels.some((l) => /SUN/.test(l.text) && /\u264E/.test(l.text)), "Expected compact ☉ SUN · ♎ label in rigid solution");
  assert.ok(astroLabels.some((l) => /RISING/.test(l.text) && /\u264F/.test(l.text)), "Expected compact ◆ RISING · ♏ Gold Birth label");

  const maxRimM = 0.955 * SHEET.discRM + 1e-4;
  for (const lbl of astroLabels) {
    const hw = lbl.boxWMm * 0.0005;
    const hh = lbl.boxHMm * 0.0005;
    const adx = Math.abs(lbl.xM - SHEET.discCxM) + hw;
    const ady = Math.abs(lbl.yM - SHEET.discCyM) + hh;
    const maxCornerR = Math.hypot(adx, ady);
    assert.ok(
      maxCornerR <= maxRimM,
      `Rigid label "${lbl.text}" clipped inner rim: corner r=${(maxCornerR / SHEET.discRM).toFixed(4)} > 0.955`
    );

    const ownDist = pointToObbDistM(lbl.anchorXM, lbl.anchorYM, lbl.xM, lbl.yM, hw * 2, hh * 2, lbl.angleDeg || 0);
    const reqClear = lbl.markerRadiusM + MIN_MARKER_LABEL_CLEARANCE_M;
    assert.ok(
      ownDist >= reqClear - 1e-5,
      `Rigid label "${lbl.text}" sat over its own marker: ${(ownDist * 1000).toFixed(2)}mm < ${(reqClear * 1000).toFixed(2)}mm`
    );

    for (const st of staticLabels) {
      assert.equal(
        obbOverlap(lbl, st),
        false,
        `Rigid astro label "${lbl.text}" overlapped static sky label "${st.text}" (${st.id})`
      );
    }
  }

  // Verify non-planet rigid labels (ECLIPTIC, EQUATOR, degree numerals, constellations) NEVER jump > 2.2mm even with isPlanetsVeil: true!
  const nextSky = computeSkyState({
    latDeg: MAUI_BENCHMARK.latDeg,
    lonDeg: MAUI_BENCHMARK.lonDeg,
    jdUtc: baseSky.timeState.jdUtc + 0.25,
    tzOffsetStr: MAUI_BENCHMARK.tzOffsetStr,
    lstDegOverride: baseSky.timeState.lstDeg + 0.98564736629 * 0.25,
  }, catalogs);
  const nextSol = solveSkyLabels({
    skyState: { ...nextSky, isPlanetsVeil: true },
    catalogs,
    prevSolution: rigidSol,
    isScrubbing: true,
    rigidMotionLock: true,
  });
  const prevMap = new Map(rigidSol.labels.map((l) => [l.id, l]));
  let maxStaticJumpMm = 0;
  for (const l of nextSol.labels) {
    if (l.category === "planet" || l.category === "natal") continue;
    const p = prevMap.get(l.id);
    if (!p) continue;
    const dMm = Math.hypot(l.xM - p.xM, l.yM - p.yM) * 1000;
    if (dMm > maxStaticJumpMm) maxStaticJumpMm = dMm;
  }
  assert.ok(maxStaticJumpMm < 2.2, `Rigid static label jump under isPlanetsVeil was ${maxStaticJumpMm.toFixed(2)} mm (limit 2.2 mm)`);
});

test("styles.css hides Explorer chrome (.fs-control-bar & .fs-tools-dock) in Guided Tour & Print Studio and clears desktop zoom pill", () => {
  const css = fs.readFileSync(path.join(HEAVENS_DIR, "styles.css"), "utf8");
  for (const selector of [
    "body.is-guided-tour .fs-control-bar",
    "body.is-guided-tour .fs-tools-dock",
    "body.is-print-studio .fs-control-bar",
    "body.is-print-studio .fs-tools-dock",
  ]) {
    assert.ok(css.includes(selector), `styles.css must hide "${selector}" with display: none !important`);
  }
  assert.ok(
    /\.sky-zoom-pill\s*\{[\s\S]*?bottom:\s*74px;/.test(css),
    "Desktop .sky-zoom-pill must be shifted down to bottom: 74px to clear the 6-o'clock outer aperture rim"
  );
});
