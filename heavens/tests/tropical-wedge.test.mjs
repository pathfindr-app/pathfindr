#!/usr/bin/env node
/**
 * Map of the Heavens — 30° Tropical Ecliptic Wedge Unit & Guardrail Tests
 * =======================================================================
 * Run: `node --test heavens/tests/tropical-wedge.test.mjs`
 *
 * Verifies:
 *   1. `computeTropicalWedgeSpec` Law 2 null/invalid rejection (zero null-to-0 coercion).
 *   2. Exact 30° Tropical Ecliptic wedge math (`214°` -> `210°–240°` Scorpio, `0°` Aries
 *      preservation, wraparound/negative angles, all 12 signs, optional spec fields).
 *   3. `createSkyDemoLayer` live rendering of `spec.tropicalWedges` in BOTH
 *      `renderNatalTransitsMode` and `renderAspectMode`, plus unified `renderPrecessionMode`
 *      and `renderNatalPlacementMode`, with zero NaN/Infinity vertices and zero coercion of
 *      invalid `{ startDeg: null, signIndex: null }` entries.
 *   4. Static Law 2 & structural guardrails on `heavens/src/render/sky-demo-layer.js`.
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  computeTropicalWedgeSpec,
  createSkyDemoLayer,
} from "../src/render/sky-demo-layer.js";
import {
  buildSkyMatrix,
  computeTimeState,
} from "../src/ephemeris/ephemeris.js";
import { MAUI_BENCHMARK } from "../src/contracts.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HEAVENS_DIR = path.resolve(__dirname, "..");
const SKY_DEMO_LAYER_PATH = path.join(HEAVENS_DIR, "src", "render", "sky-demo-layer.js");

function makeTestLayer() {
  return createSkyDemoLayer({
    sharedUniforms: {
      uDiscCenter: { value: [0, 0] },
      uDiscRadius: { value: 0.1 },
    },
  });
}

function assertBufferFinite(layer) {
  const geo = layer.mesh.geometry;
  const count = geo.drawRange.count;
  const pos = geo.getAttribute("position").array;
  const col = geo.getAttribute("aColor").array;
  for (let i = 0; i < count; i++) {
    assert.ok(Number.isFinite(pos[i * 3]), `Non-finite position.x at vertex ${i}`);
    assert.ok(Number.isFinite(pos[i * 3 + 1]), `Non-finite position.y at vertex ${i}`);
    assert.ok(Number.isFinite(pos[i * 3 + 2]), `Non-finite position.z at vertex ${i}`);
    assert.ok(Number.isFinite(col[i * 4]), `Non-finite color.r at vertex ${i}`);
    assert.ok(Number.isFinite(col[i * 4 + 1]), `Non-finite color.g at vertex ${i}`);
    assert.ok(Number.isFinite(col[i * 4 + 2]), `Non-finite color.b at vertex ${i}`);
    assert.ok(Number.isFinite(col[i * 4 + 3]), `Non-finite color.a at vertex ${i}`);
  }
  return count;
}

// =============================================================================
// 1. computeTropicalWedgeSpec — Law 2 Null Rejection
// =============================================================================

test("computeTropicalWedgeSpec rejects null, undefined, blank strings, booleans, objects, arrays, NaN, and Infinity", () => {
  const rejected = [
    null,
    undefined,
    "",
    "   ",
    "\t\n",
    false,
    true,
    NaN,
    Infinity,
    -Infinity,
    "NaN",
    "Infinity",
    "-Infinity",
    "214deg",
    "Scorpio",
    {},
    [],
    [0],
    [214],
  ];
  for (const input of rejected) {
    assert.strictEqual(
      computeTropicalWedgeSpec(input),
      null,
      `Expected computeTropicalWedgeSpec(${JSON.stringify(input)}) to return null`
    );
  }
});

// =============================================================================
// 2. computeTropicalWedgeSpec — Exact 30° Wedge Math & Edge Cases
// =============================================================================

test("computeTropicalWedgeSpec maps 214° to exact 210°–240° Scorpio wedge and preserves 0° Aries", () => {
  // Scorpio Moon at 214° -> 210°–240° Tropical Scorpio wedge
  const scorpio = computeTropicalWedgeSpec(214);
  assert.deepEqual(scorpio, {
    signIndex: 7,
    signName: "Scorpio",
    startDeg: 210,
    endDeg: 240,
    spanDeg: 30,
    degInSign: 4,
  });

  // Legitimate 0° Aries preservation (0, -0, "0", " 0 ", 360)
  for (const zeroInput of [0, -0, "0", " 0 ", 360, -360]) {
    const aries = computeTropicalWedgeSpec(zeroInput);
    assert.deepEqual(aries, {
      signIndex: 0,
      signName: "Aries",
      startDeg: 0,
      endDeg: 30,
      spanDeg: 30,
      degInSign: 0,
    });
    assert.strictEqual(Object.is(aries.startDeg, 0), true);
    assert.strictEqual(Object.is(aries.degInSign, 0), true);
  }
});

test("computeTropicalWedgeSpec handles negative angles, multi-turn wraparound, tiny negative epsilon, and all 12 signs", () => {
  const negPisces = computeTropicalWedgeSpec(-10);
  assert.deepEqual(negPisces, {
    signIndex: 11,
    signName: "Pisces",
    startDeg: 330,
    endDeg: 360,
    spanDeg: 30,
    degInSign: 20,
  });

  const wrappedScorpio = computeTropicalWedgeSpec(360 + 214);
  assert.deepEqual(wrappedScorpio, {
    signIndex: 7,
    signName: "Scorpio",
    startDeg: 210,
    endDeg: 240,
    spanDeg: 30,
    degInSign: 4,
  });

  // Negative sub-ULP angle that rounds to 360 in floating-point modulo must wrap cleanly to Aries 0°
  const tinyNeg = computeTropicalWedgeSpec(-1e-16);
  assert.strictEqual(tinyNeg.signIndex, 0);
  assert.strictEqual(tinyNeg.startDeg, 0);
  assert.strictEqual(tinyNeg.endDeg, 30);
  assert.strictEqual(tinyNeg.spanDeg, 30);

  const expectedSigns = [
    "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
    "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces",
  ];
  for (let k = 0; k < 12; k++) {
    const spec = computeTropicalWedgeSpec(k * 30 + 15.5);
    assert.strictEqual(spec.signIndex, k);
    assert.strictEqual(spec.signName, expectedSigns[k]);
    assert.strictEqual(spec.startDeg, k * 30);
    assert.strictEqual(spec.endDeg, k * 30 + 30);
    assert.strictEqual(spec.spanDeg, 30);
    assert.ok(Math.abs(spec.degInSign - 15.5) < 1e-9);
  }

  // Optional styling passthrough & Law 2 validation on opts.alpha
  const styled = computeTropicalWedgeSpec("214.25", {
    tone: "gold",
    alpha: 0.75,
    showTicks: true,
    showGates: false,
  });
  assert.strictEqual(styled.signIndex, 7);
  assert.strictEqual(styled.startDeg, 210);
  assert.strictEqual(styled.endDeg, 240);
  assert.strictEqual(styled.tone, "gold");
  assert.strictEqual(styled.alpha, 0.75);
  assert.strictEqual(styled.showTicks, true);
  assert.strictEqual(styled.showGates, false);

  const nullAlpha = computeTropicalWedgeSpec(214, { alpha: null });
  assert.strictEqual("alpha" in nullAlpha, false);
});

// =============================================================================
// 3. Live Geometry Rendering — natal_transits, aspect, precession, natal_placement
// =============================================================================

test("sky-demo-layer renders spec.tropicalWedges in natal_transits & aspect modes and skips null wedges without coercion", () => {
  const ts = computeTimeState(
    MAUI_BENCHMARK.dateStr,
    MAUI_BENCHMARK.timeStr,
    MAUI_BENCHMARK.tzOffsetStr,
    MAUI_BENCHMARK.lonDeg
  );
  const skyMatrix = { elements: buildSkyMatrix(ts.lstDeg, MAUI_BENCHMARK.latDeg, ts.jdUtc) };
  const layer = makeTestLayer();
  layer.setSkyTimeState(ts);

  // Pick a visible ecliptic longitude at the Maui benchmark epoch so the wedge definitely projects on-disc
  // (At 2026-12-13 21:11 HST, Aries/Taurus/Gemini/Cancer/Leo/Virgo longitudes around 30°–120° are high overhead)
  const visibleWedge = computeTropicalWedgeSpec(64.0, { tone: "cyan", alpha: 0.9 });
  assert.strictEqual(visibleWedge.signIndex, 2); // Gemini 60°–90°

  // A. natal_transits mode: baseline vs with valid wedge vs with null/malformed wedges
  const baseNatalSpec = {
    mode: "natal_transits",
    natalAnchors: [{ label: "Natal Sun", lonDeg: 88.7 }],
    transitPoints: [{ label: "Uranus", lonDeg: 63.0 }],
    beams: [],
  };
  layer.setDemo(baseNatalSpec);
  layer.update(skyMatrix, 0.016);
  const baseNatalVerts = assertBufferFinite(layer);

  layer.setDemo({
    ...baseNatalSpec,
    tropicalWedges: [
      { startDeg: null, signIndex: null },
      { startDeg: "", signIndex: undefined },
      { startDeg: NaN, signIndex: false },
    ],
  });
  layer.update(skyMatrix, 0.016);
  const nullWedgeNatalVerts = assertBufferFinite(layer);
  assert.strictEqual(
    nullWedgeNatalVerts,
    baseNatalVerts,
    "Invalid/null tropicalWedges entries must emit zero vertices (no 0° Aries coercion)"
  );

  layer.setDemo({
    ...baseNatalSpec,
    tropicalWedges: [visibleWedge],
  });
  layer.update(skyMatrix, 0.016);
  const withWedgeNatalVerts = assertBufferFinite(layer);
  assert.ok(
    withWedgeNatalVerts > baseNatalVerts,
    `Expected tropicalWedges in natal_transits to emit wedge geometry (${withWedgeNatalVerts} > ${baseNatalVerts})`
  );

  // Also test signIndex-only resolution (e.g. { signIndex: 2 } -> 60°–90°)
  layer.setDemo({
    ...baseNatalSpec,
    tropicalWedges: [{ signIndex: 2, tone: "gold" }],
  });
  layer.update(skyMatrix, 0.016);
  const signIdxVerts = assertBufferFinite(layer);
  assert.ok(signIdxVerts > baseNatalVerts, "Expected signIndex-based tropicalWedge to render");

  // B. aspect mode (standard, Conjunction, Opposition): baseline vs with wedge vs null wedge
  for (const aspectCase of [
    { name: "Trine", lonADeg: 64.0, lonBDeg: 184.0, angleDeg: 120, tone: "flow" },
    { name: "Conjunction", lonADeg: 64.0, lonBDeg: 66.0, angleDeg: 0, tone: "gold" },
    { name: "Opposition", lonADeg: 64.0, lonBDeg: 244.0, angleDeg: 180, tone: "tension" },
  ]) {
    const baseAspect = {
      mode: "aspect",
      aspectName: aspectCase.name,
      lonADeg: aspectCase.lonADeg,
      lonBDeg: aspectCase.lonBDeg,
      angleDeg: aspectCase.angleDeg,
      tone: aspectCase.tone,
      animateSweep: false,
    };
    layer.setDemo(baseAspect);
    layer.update(skyMatrix, 0.016);
    const baseVerts = assertBufferFinite(layer);

    layer.setDemo({
      ...baseAspect,
      tropicalWedges: [{ startDeg: null, signIndex: null }],
    });
    layer.update(skyMatrix, 0.016);
    const nullVerts = assertBufferFinite(layer);
    assert.strictEqual(nullVerts, baseVerts, `${aspectCase.name}: null wedge must emit zero vertices`);

    layer.setDemo({
      ...baseAspect,
      tropicalWedges: [visibleWedge],
    });
    layer.update(skyMatrix, 0.016);
    const wedgeVerts = assertBufferFinite(layer);
    assert.ok(
      wedgeVerts > baseVerts,
      `${aspectCase.name}: expected tropicalWedges to emit wedge geometry (${wedgeVerts} > ${baseVerts})`
    );
  }

  // C. precession & natal_placement reuse drawTropicalSignWedge cleanly with finite buffers
  layer.setDemo({
    mode: "precession",
    tropicalStartDeg: 60,
    tropicalEndDeg: 90,
    animateSweep: false,
  });
  layer.update(skyMatrix, 0.016);
  assert.ok(assertBufferFinite(layer) > 0, "Expected precession mode to emit wedge geometry");

  layer.setDemo({
    mode: "natal_placement",
    targetLonDeg: 72.5,
    animateSweep: false,
  });
  layer.update(skyMatrix, 0.016);
  assert.ok(assertBufferFinite(layer) > 0, "Expected natal_placement mode to emit wedge geometry");

  layer.dispose();
});

// =============================================================================
// 4. Static Law 2 & Structural Guardrails on sky-demo-layer.js
// =============================================================================

test("Static Law 2 & structural guardrails on heavens/src/render/sky-demo-layer.js", () => {
  const src = fs.readFileSync(SKY_DEMO_LAYER_PATH, "utf8");
  const lines = src.split(/\r?\n/);

  // 1. Zero unguarded Number.isFinite(Number(...))
  const unguarded = [];
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (trimmed.startsWith("//") || trimmed.startsWith("*")) continue;
    if (/Number\.isFinite\s*\(\s*Number\s*\(/.test(trimmed)) {
      unguarded.push(`L${i + 1}: ${trimmed}`);
    }
  }
  assert.deepEqual(unguarded, [], `Found unguarded Number.isFinite(Number(...)):\n${unguarded.join("\n")}`);

  // 2. Zero bare Number(x) || 0 on wedge / ecliptic longitude fields
  const bannedCoercions = [];
  const bannedRe = /Number\s*\([^)]*(startDeg|endDeg|spanDeg|signIndex|eclLonDeg|lonDeg|lonADeg|lonBDeg)[^)]*\)\s*\|\|\s*0/;
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (trimmed.startsWith("//") || trimmed.startsWith("*")) continue;
    if (bannedRe.test(trimmed)) {
      bannedCoercions.push(`L${i + 1}: ${trimmed}`);
    }
  }
  assert.deepEqual(bannedCoercions, [], `Found banned Number(...) || 0 coercion:\n${bannedCoercions.join("\n")}`);

  // 3. Structural invariants: single drawTropicalSignWedge helper reused across modes, wired before beams/markers
  assert.ok(src.includes("export function computeTropicalWedgeSpec("), "Missing exported computeTropicalWedgeSpec");
  assert.ok(src.includes("function drawTropicalSignWedge("), "Missing drawTropicalSignWedge helper");
  assert.ok(src.includes("function renderTropicalWedges("), "Missing renderTropicalWedges helper");

  const aspectIdx = src.indexOf("function renderAspectMode(");
  const aspectWedgeCall = src.indexOf("renderTropicalWedges(spec.tropicalWedges", aspectIdx);
  const aspectConjIdx = src.indexOf('spec.aspectName === "Conjunction"', aspectIdx);
  assert.ok(aspectWedgeCall > aspectIdx && aspectWedgeCall < aspectConjIdx,
    "renderAspectMode must render spec.tropicalWedges before Conjunction/aspect beams & markers");

  const natalIdx = src.indexOf("function renderNatalTransitsMode(");
  const natalWedgeCall = src.indexOf("renderTropicalWedges(spec.tropicalWedges", natalIdx);
  const natalBeamsIdx = src.indexOf("if (revealStage >= 3 && showBeams)", natalIdx);
  assert.ok(natalWedgeCall > natalIdx && natalWedgeCall < natalBeamsIdx,
    "renderNatalTransitsMode must render spec.tropicalWedges before beams & markers");
});
