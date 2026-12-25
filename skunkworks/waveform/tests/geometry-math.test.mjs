import test from "node:test";
import assert from "node:assert/strict";
import {
  CYLINDER_RADIUS,
  CYLINDER_LENGTH,
  computeAxialScale,
  computeTrailOpacity,
  computeEffectiveStratifyAmp,
  computeCameraPose,
  projectToCylinder,
  getAnchorLonDeg,
  getVerticalAxisMeta,
  binarySearchSample,
  spreadWheelAngles,
  signedWrap180,
} from "../geometry-math.js";
import { SHOWCASE_PERSONAS, computeBirthChart } from "../../../heavens/src/ephemeris/astrology.js";

function dot(a, b) {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function sub(a, b) {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function norm(a) {
  const len = Math.hypot(a.x, a.y, a.z) || 1;
  return { x: a.x / len, y: a.y / len, z: a.z / len };
}

function cross(a, b) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

test("Option B Wheel orientation: +X looking -X places ASC 9 o'clock, +90 6 o'clock, DSC 3 o'clock, -90 12 o'clock CCW", () => {
  const wheelPose = computeCameraPose(0, 0, 0, 1, 0, 16 / 9);
  const fwd = norm(sub(wheelPose.target, wheelPose.position));
  const right = norm(cross(fwd, wheelPose.up));

  // Camera sits on +X looking -X -> right is -Z.
  assert.ok(wheelPose.position.x > 0);
  assert.ok(Math.abs(wheelPose.position.z) < 1e-6);
  assert.ok(Math.abs(fwd.x + 1) < 1e-6);
  assert.ok(Math.abs(right.z + 1) < 1e-6);

  const anchor = 225.48;
  const pAsc = projectToCylinder(anchor, 0, anchor, 0);
  const p90 = projectToCylinder(anchor + 90, 0, anchor, 0);
  const pDsc = projectToCylinder(anchor + 180, 0, anchor, 0);
  const p270 = projectToCylinder(anchor - 90, 0, anchor, 0);

  // Screen coordinates via dot with camera right and up.
  assert.ok(dot(pAsc, right) < -1.99 && Math.abs(pAsc.y) < 1e-6, "ASC must be 9 o'clock left");
  assert.ok(p90.y < -1.99 && Math.abs(dot(p90, right)) < 1e-6, "+90 deg must be 6 o'clock bottom");
  assert.ok(dot(pDsc, right) > 1.99 && Math.abs(pDsc.y) < 1e-6, "DSC must be 3 o'clock right");
  assert.ok(p270.y > 1.99 && Math.abs(dot(p270, right)) < 1e-6, "-90 deg must be 12 o'clock top");
  assert.equal(pAsc.z, CYLINDER_RADIUS);

  // CCW progression: cross(r(phi), r(phi + dphi)) points along +X (toward Wheel camera).
  const pStep = projectToCylinder(anchor + 10, 0, anchor, 0);
  const ccwCross = cross(pAsc, pStep);
  assert.ok(ccwCross.x > 0, "Increasing ecliptic longitude must progress CCW toward +X camera");
});

test("Option B Wave orientation: +Z looking -Z puts time left->right, +Y up, +Z toward viewer", () => {
  const wavePose = computeCameraPose(1, 0, 0, 1, 0, 16 / 9);
  const fwd = norm(sub(wavePose.target, wavePose.position));
  const right = norm(cross(fwd, wavePose.up));

  assert.ok(wavePose.position.z > 0);
  assert.ok(Math.abs(wavePose.position.x) < 1e-6);
  assert.ok(Math.abs(fwd.z + 1) < 1e-6);
  assert.ok(Math.abs(right.x - 1) < 1e-6);

  const pEarly = projectToCylinder(0, -CYLINDER_LENGTH / 2, 0, 1);
  const pLate = projectToCylinder(0, CYLINDER_LENGTH / 2, 0, 1);
  assert.ok(dot(pEarly, right) < dot(pLate, right), "Time must progress left -> right");
  assert.equal(computeAxialScale(0), 0);
  assert.equal(computeAxialScale(1), 1);
  assert.equal(computeTrailOpacity(0), 0);
  assert.equal(computeTrailOpacity(1), 1);
});

test("All five showcase personas: timed horizon vs maren MC in H11 vs kenji Noon Chart", () => {
  for (const id of ["rowan", "elena", "soren", "maren", "kenji"]) {
    const chart = computeBirthChart(SHOWCASE_PERSONAS[id]);
    const meta = getVerticalAxisMeta(chart);
    const anchor = getAnchorLonDeg(chart);

    if (id === "kenji") {
      assert.equal(chart.timeUnknown, true);
      assert.equal(chart.houses.length, 0);
      assert.equal(anchor, 0.0);
      assert.equal(meta.isTimed, false);
      assert.equal(meta.topLabel, "0° Capricorn");
      assert.equal(meta.bottomLabel, "0° Cancer");
      assert.equal(meta.midFrontLabel, "0° Aries Front");
      assert.equal(meta.midBackLabel, "0° Libra Back");
      for (const field of [meta.topLabel, meta.bottomLabel, meta.midFrontLabel, meta.midBackLabel, meta.frameSummary]) {
        assert.ok(!/\b(ASC|DSC|MC|IC|H10|H4|Horizon)\b/.test(field), `Noon chart leaked timed label: ${field}`);
      }
    } else {
      assert.equal(chart.timeUnknown, false);
      assert.equal(chart.houses.length, 12);
      assert.ok(Math.abs(anchor - chart.risingSign.eclLonDeg) < 1e-9);
      assert.equal(meta.isTimed, true);
      assert.equal(meta.topLabel, "Above Horizon · H10 Cusp");
      assert.equal(meta.bottomLabel, "Below Horizon · H4 Cusp");
      assert.ok(meta.midFrontLabel.includes("ASC Front"));
      assert.ok(meta.midBackLabel.includes("DSC Back"));
      if (id === "maren") {
        assert.equal(meta.mcHouse, 11);
        assert.equal(meta.hasMcOffset, true);
      }
    }
  }
});

test("Single-cylinder conjunction distance is exactly 0 vs stratified gap proof", () => {
  const a = projectToCylinder(142.5, 1.2, 0, 1.0, 0.0);
  const b = projectToCylinder(142.5, 1.2, 0, 1.0, 0.0);
  const dSingle = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  assert.equal(dSingle, 0);

  // Stratified in Helix creates a deliberate separation; Wave (morph=1) damps amp to 0.
  const ampHelix = computeEffectiveStratifyAmp(0.35, 0.35);
  const ampWave = computeEffectiveStratifyAmp(0.35, 1.0);
  assert.ok(ampHelix > 0.1);
  assert.equal(ampWave, 0);

  const sA = projectToCylinder(142.5, 1.2, 0, 0.35, ampHelix);
  const sB = projectToCylinder(142.5, 1.2, 0, 0.35, -ampHelix);
  assert.ok(Math.hypot(sA.x - sB.x, sA.y - sB.y, sA.z - sB.z) > 0.2);

  const wA = projectToCylinder(142.5, 1.2, 0, 1.0, ampWave);
  const wB = projectToCylinder(142.5, 1.2, 0, 1.0, -ampWave);
  assert.equal(Math.hypot(wA.x - wB.x, wA.y - wB.y, wA.z - wB.z), 0);
});

test("Aspect-aware fitDist frames cylinder inside both 390x844 portrait and 1440x900 desktop", () => {
  for (const [w, h] of [[390, 844], [1440, 900]]) {
    const aspect = w / h;
    for (const morph of [0, 0.5, 1]) {
      const pose = computeCameraPose(morph, 0, 0, 1, 0, aspect);
      const ax = computeAxialScale(morph);
      const tanHalfV = Math.tan((pose.fovDeg * Math.PI) / 360);
      const tanHalfH = tanHalfV * aspect;

      // Project all 8 corners of cylinder bounding box into camera frame.
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          for (const sz of [-1, 1]) {
            const pt = {
              x: sx * (CYLINDER_LENGTH * 0.5) * ax,
              y: sy * CYLINDER_RADIUS,
              z: sz * CYLINDER_RADIUS,
            };
            const rel = sub(pt, pose.position);
            const fwd = norm(sub(pose.target, pose.position));
            const depth = dot(rel, fwd);
            assert.ok(depth > 1.0, `Point behind camera at ${w}x${h} morph=${morph}`);
            const ndcX = Math.abs(dot(rel, pose.right)) / (depth * tanHalfH);
            const ndcY = Math.abs(dot(rel, pose.camUp)) / (depth * tanHalfV);
            assert.ok(ndcX < 0.96, `Horizontal clip (${ndcX.toFixed(2)}) at ${w}x${h} morph=${morph}`);
            assert.ok(ndcY < 0.96, `Vertical clip (${ndcY.toFixed(2)}) at ${w}x${h} morph=${morph}`);
          }
        }
      }
    }
  }
});

test("binarySearchSample performs circular shortest-arc wrap across 359 -> 1 deg", () => {
  const times = new Float64Array([10, 20, 30]);
  const vals = new Float64Array([358, 2, 10]);
  const mid = binarySearchSample(times, vals, 15);
  assert.ok(Math.abs(mid - 0) < 1e-9 || Math.abs(mid - 360) < 1e-9);
  assert.equal(signedWrap180(358 - 2), -4);
  assert.equal(signedWrap180(2 - 358), 4);
});

test("spreadWheelAngles separates tight labels while preserving exact lonDeg", () => {
  const out = spreadWheelAngles([
    { name: "Venus", lonDeg: 227.97 },
    { name: "Jupiter", lonDeg: 227.84 },
    { name: "ASC", lonDeg: 225.48 },
  ], 10.0, 24);
  assert.equal(out[0].lonDeg, 227.97);
  assert.equal(out[1].lonDeg, 227.84);
  const gap = Math.abs(signedWrap180(out[0].labelLonDeg - out[1].labelLonDeg));
  assert.ok(gap > 6.5, `Expected relaxed label separation, got ${gap.toFixed(2)} deg`);
});
