import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { SHEET } from "../src/contracts.js";
import {
  buildLockedApertureCollarData,
  computeCollarTrackingState,
} from "../src/layout/frame-geometry.js";
import {
  applyApertureClip,
  clampAperturePan,
  isClientPointOutsideAperture,
} from "../src/ui/guided-camera.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HEAVENS_ROOT = path.resolve(__dirname, "..");

test("buildLockedApertureCollarData constructs centered antique double rim, 72 ticks, angle strokes, and exterior aperture mask", () => {
  const data = buildLockedApertureCollarData();

  assert.equal(data.innerRimRM, SHEET.discRM);
  assert.equal(data.outerRimRM, SHEET.discOuterRimRM);
  assert.equal(data.maskInnerRM, SHEET.discRM);
  assert.ok(data.maskOuterRM >= SHEET.discRM * 6.0, "maskOuterRM must cover ultrawide viewport corners");
  assert.equal(data.tickCount, 72);
  assert.equal(data.ticks.length, 72);
  assert.equal(data.angleStrokes.length, 12); // 4 cardinal + 8 30° strokes

  // Verify exact horizon azimuth orientation (0° N = +Y, 90° E = -X, 180° S = -Y, 270° W = +X)
  const tickN = data.ticks.find((t) => t.azDeg === 0);
  const tickE = data.ticks.find((t) => t.azDeg === 90);
  const tickS = data.ticks.find((t) => t.azDeg === 180);
  const tickW = data.ticks.find((t) => t.azDeg === 270);
  assert.ok(tickN && Math.abs(tickN.x0M) < 1e-5 && Math.abs(tickN.y0M - SHEET.discRM) < 1e-5);
  assert.ok(tickE && Math.abs(tickE.x0M + SHEET.discRM) < 1e-5 && Math.abs(tickE.y0M) < 1e-5);
  assert.ok(tickS && Math.abs(tickS.x0M) < 1e-5 && Math.abs(tickS.y0M + SHEET.discRM) < 1e-5);
  assert.ok(tickW && Math.abs(tickW.x0M - SHEET.discRM) < 1e-5 && Math.abs(tickW.y0M) < 1e-5);

  // Verify all geometry parts have non-empty finite typed arrays
  for (const key of ["rimMerged", "ticksMerged", "indexStrokeMerged", "collarMerged", "apertureMaskData"]) {
    const part = data[key];
    assert.ok(part && part.positions instanceof Float32Array && part.positions.length > 0, `${key} positions`);
    assert.ok(part.normals instanceof Float32Array && part.normals.length === part.positions.length, `${key} normals`);
    assert.ok(part.uvs instanceof Float32Array && part.uvs.length === (part.positions.length / 3) * 2, `${key} uvs`);
    assert.ok(part.entityIndices instanceof Float32Array && part.entityIndices.length === part.positions.length / 3, `${key} entityIndices`);
    assert.ok(part.indices instanceof Uint32Array && part.indices.length > 0, `${key} indices`);
  }

  // Verify exterior aperture mask sits strictly outside r = SHEET.discRM with upward (+Z) normals
  const mp = data.apertureMaskData.positions;
  const mn = data.apertureMaskData.normals;
  let minR = Infinity;
  let maxR = 0;
  for (let i = 0; i < mp.length; i += 3) {
    const r = Math.hypot(mp[i], mp[i + 1]);
    if (r < minR) minR = r;
    if (r > maxR) maxR = r;
    assert.equal(mn[i], 0);
    assert.equal(mn[i + 1], 0);
    assert.equal(mn[i + 2], 1);
  }
  assert.ok(Math.abs(minR - SHEET.discRM) < 1e-5, `mask inner radius ${minR} should equal SHEET.discRM`);
  assert.ok(Math.abs(maxR - data.maskOuterRM) < 1e-5, `mask outer radius ${maxR} should equal maskOuterRM`);
});

test("computeCollarTrackingState enforces 1:1 locked collar scale and position invariance across zoom 1.0..2.6x", () => {
  const halfW = 0.29 * (1440 / 900);
  const viewportW = 1440;
  const baseRadiusPx = (SHEET.discRM / (2 * halfW)) * viewportW;

  const zooms = [1.0, 1.002, 1.003, 1.25, 1.6, 1.95, 2.2, 2.4, 2.6];
  for (const z of zooms) {
    const safePan = clampAperturePan(0.06, -0.04, z, SHEET.discRM);
    const st = computeCollarTrackingState({
      zoom: z,
      panX: safePan.panX,
      panY: safePan.panY,
      compassBearingDeg: null,
      discRM: SHEET.discRM,
    });

    // Exact scale invariance: zoom * collarScale === 1.0
    assert.ok(Math.abs(st.zoom * st.collarScale - 1.0) < 1e-12, `zoom=${z} scale invariance`);

    // Screen-space collar radius stays 100% invariant (0.000 px drift) under zoomed orthoCam frustum (halfW / z)
    const zoomedWorldCollarR = SHEET.discRM * st.collarScale;
    const zoomedScreenRadiusPx = (zoomedWorldCollarR / (2 * (halfW / z))) * viewportW;
    assert.ok(
      Math.abs(zoomedScreenRadiusPx - baseRadiusPx) < 1e-9,
      `zoom=${z} screen radius drift=${Math.abs(zoomedScreenRadiusPx - baseRadiusPx)}`
    );

    // World horizon rim hidden strictly while zoom > 1.002
    assert.equal(st.isZoomed, z > 1.002);
    assert.equal(st.hideWorldHorizonRim, z > 1.002);
    assert.equal(st.apertureMaskInnerRM, SHEET.discRM);
    assert.ok(st.apertureMaskOuterRM >= SHEET.discRM * 6.0);
  }
});

test("computeCollarTrackingState computes exact pan-bearing azimuth and compass bearing dial tracking", () => {
  // Pan North (+Y) -> 0° az, pi/2 world angle
  const panN = computeCollarTrackingState({ zoom: 2.0, panX: 0, panY: 0.04 });
  assert.equal(panN.hasPanBearing, true);
  assert.ok(Math.abs(panN.panBearingAzDeg - 0) < 1e-4);
  assert.ok(Math.abs(panN.panBearingRad - Math.PI * 0.5) < 1e-6);

  // Pan East (-X) -> 90° az, pi world angle
  const panE = computeCollarTrackingState({ zoom: 2.0, panX: -0.04, panY: 0 });
  assert.equal(panE.hasPanBearing, true);
  assert.ok(Math.abs(panE.panBearingAzDeg - 90) < 1e-4);
  assert.ok(Math.abs(Math.abs(panE.panBearingRad) - Math.PI) < 1e-6);

  // Pan South (-Y) -> 180° az
  const panS = computeCollarTrackingState({ zoom: 2.0, panX: 0, panY: -0.04 });
  assert.ok(Math.abs(panS.panBearingAzDeg - 180) < 1e-4);

  // Pan West (+X) -> 270° az
  const panW = computeCollarTrackingState({ zoom: 2.0, panX: 0.04, panY: 0 });
  assert.ok(Math.abs(panW.panBearingAzDeg - 270) < 1e-4);

  // Compass bearing 90° E -> dialRotationRad = -pi/2, trackingAzimuthDeg = 90
  const compE = computeCollarTrackingState({ zoom: 1.8, panX: 0, panY: 0, compassBearingDeg: 90 });
  assert.equal(compE.compassBearingDeg, 90);
  assert.equal(compE.trackingAzimuthDeg, 90);
  assert.ok(Math.abs(compE.dialRotationRad + Math.PI * 0.5) < 1e-6);
  assert.ok(Math.abs(compE.indexStrokeWorldAngleRad - Math.PI) < 1e-6);

  // Legitimate 0° bearing preserved (Law 2)
  const comp0 = computeCollarTrackingState({ zoom: 1.5, compassBearingDeg: 0 });
  assert.equal(comp0.compassBearingDeg, 0);
  assert.equal(comp0.trackingAzimuthDeg, 0);

  // Wraparound normalization (-45° -> 315°, 450° -> 90°)
  assert.equal(computeCollarTrackingState({ compassBearingDeg: -45 }).compassBearingDeg, 315);
  assert.equal(computeCollarTrackingState({ compassBearingDeg: 450 }).compassBearingDeg, 90);
});

test("Law 2 null guards: invalid/nullish inputs never coerce to 0° bearing or bogus hit-tests", () => {
  const invalidValues = [null, undefined, "", "   ", false, true, {}, [], NaN, Infinity, -Infinity];
  for (const bad of invalidValues) {
    const st = computeCollarTrackingState({
      zoom: bad,
      panX: bad,
      panY: bad,
      compassBearingDeg: bad,
      discRM: bad,
    });
    assert.equal(st.zoom, 1.0, `zoom fallback for ${String(bad)}`);
    assert.equal(st.collarScale, 1.0, `collarScale fallback for ${String(bad)}`);
    assert.equal(st.compassBearingDeg, null, `compassBearingDeg must stay null for ${String(bad)}`);
    assert.equal(st.panBearingAzDeg, null, `panBearingAzDeg must stay null when unpanned for ${String(bad)}`);
    assert.equal(st.apertureMaskInnerRM, SHEET.discRM);
    assert.ok(Number.isFinite(st.dialRotationRad) && Number.isFinite(st.indexStrokeWorldAngleRad));

    const bounds = { discCenterX: 720, discCenterY: 420, discRadiusPx: 260 };
    assert.equal(
      isClientPointOutsideAperture(bad, 420, bounds),
      false,
      `clientX=${String(bad)} must not coerce to 0 and trigger outside hit`
    );
    assert.equal(
      isClientPointOutsideAperture(720, bad, bounds),
      false,
      `clientY=${String(bad)} must not coerce to 0 and trigger outside hit`
    );
  }

  // Legitimate numeric 0 at clientX=0 IS outside a circle centered at (720, 420) r=260!
  assert.equal(
    isClientPointOutsideAperture(0, 420, { discCenterX: 720, discCenterY: 420, discRadiusPx: 260 }),
    true
  );
  assert.equal(
    isClientPointOutsideAperture("0", "420", { discCenterX: 720, discCenterY: 420, discRadiusPx: 260 }),
    true
  );
});

test("isClientPointOutsideAperture hit-tests base viewport circle identically at 1.0x and 2.4x", () => {
  const baseBounds1x = {
    discCenterX: 720,
    discCenterY: 410,
    discRadiusPx: 256,
    zoom: 1.0,
  };
  const baseBounds24x = {
    discCenterX: 720,
    discCenterY: 410,
    discRadiusPx: 256,
    zoom: 2.4,
  };

  for (const bounds of [baseBounds1x, baseBounds24x]) {
    // Center & interior -> inside (false)
    assert.equal(isClientPointOutsideAperture(720, 410, bounds), false);
    assert.equal(isClientPointOutsideAperture(720 + 255.9, 410, bounds), false);
    // Exact circumference -> not strictly outside (false)
    assert.equal(isClientPointOutsideAperture(720 + 256, 410, bounds), false);
    // Just outside circumference -> true
    assert.equal(isClientPointOutsideAperture(720 + 256.5, 410, bounds), true);
    // Diagonal corner outside -> true
    assert.equal(isClientPointOutsideAperture(720 + 200, 410 + 200, bounds), true);
    // Margin extends threshold cleanly
    assert.equal(isClientPointOutsideAperture(720 + 258, 410, bounds, 4), false);
    assert.equal(isClientPointOutsideAperture(720 + 260.5, 410, bounds, 4), true);
  }

  // Alternate { cx, cy, r } shape & invalid bounds safety
  assert.equal(isClientPointOutsideAperture(100, 100, { cx: 300, cy: 300, r: 150 }), true);
  assert.equal(isClientPointOutsideAperture(310, 310, { cx: 300, cy: 300, r: 150 }), false);
  assert.equal(isClientPointOutsideAperture(100, 100, null), false);
  assert.equal(isClientPointOutsideAperture(100, 100, { discCenterX: 300, discCenterY: 300, discRadiusPx: 0 }), false);
});

test("applyApertureClip applies and clears CSS clip-path cleanly for stage zoom vs plate mode", () => {
  const fakeEl = { style: { clipPath: "", webkitClipPath: "" } };
  const clipStr = applyApertureClip(fakeEl, { discCenterX: 720, discCenterY: 410, discRadiusPx: 268.5 }, { enabled: true });
  assert.equal(clipStr, "circle(268.50px at 720.00px 410.00px)");
  assert.equal(fakeEl.style.clipPath, clipStr);
  assert.equal(fakeEl.style.webkitClipPath, clipStr);

  // Disabling (e.g., plate mode or unzoomed explorer) clears clip-path cleanly
  const cleared = applyApertureClip(fakeEl, null, { enabled: false });
  assert.equal(cleared, "");
  assert.equal(fakeEl.style.clipPath, "");
  assert.equal(fakeEl.style.webkitClipPath, "");
});

test("Static engine & plate-mode preservation guardrails (uApertureZoom, locked collar, plate hidden, Law 2)", () => {
  const engineSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/render/engine.js"), "utf8");
  const frameSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/layout/frame-geometry.js"), "utf8");
  const cameraSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/ui/guided-camera.js"), "utf8");
  const appSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/app.js"), "utf8");

  // Engine contracts
  assert.match(engineSrc, /sharedUniforms\.uApertureZoom\s*=\s*\{\s*value:\s*1\.0\s*\}/);
  assert.match(engineSrc, /lockedApertureCollarGroup/);
  assert.match(engineSrc, /getObjectByName\?\.\("heavens_horizon_rim"\)/);
  assert.match(engineSrc, /layoutInstance\?\.\s*setApertureZoom\?\.\(zenithZoom\)/);
  assert.match(engineSrc, /function getApertureState\(\)/);
  assert.match(engineSrc, /getApertureState,/);
  // Plate & cleanPrint preservation: stageCollarFrame gated strictly on layoutMode === "stage" && !cleanPrintActive
  assert.match(engineSrc, /layoutMode === "stage" && !cleanPrintActive && cameraBlend <= 0\.05/);
  assert.match(engineSrc, /lockedApertureCollarGroup\.visible = false;/);

  // App hooks: Explorer stage zoom clip + outside-aperture tap reset on #stage
  assert.match(appSrc, /isClientPointOutsideAperture/);
  assert.match(appSrc, /inExplorerStageZoomClip/);
  assert.match(appSrc, /handleTapOutsideAperture/);
  assert.match(appSrc, /userManualTapOverride/);

  // Law 2 static guardrail: zero unguarded Number.isFinite(Number(...)) across owned pure-math modules
  for (const [name, src] of [
    ["frame-geometry.js", frameSrc],
    ["guided-camera.js", cameraSrc],
  ]) {
    assert.equal(
      /Number\.isFinite\s*\(\s*Number\s*\(/.test(src),
      false,
      `${name} must not contain unguarded Number.isFinite(Number(...))`
    );
  }
});

test("Rotation-locked stationary outer chalkboard: 1x twist engages aperture mask counter-rotation without spinning outer substrate", () => {
  // At resting 1x with no bearing (or 0°), collar is unlocked and counter-rotation is 0
  const restNull = computeCollarTrackingState({ zoom: 1.0, compassBearingDeg: null });
  assert.equal(restNull.hasCompassRotation, false);
  assert.equal(restNull.isApertureLocked, false);
  assert.equal(restNull.maskCounterRotationRad, 0);

  const restZero = computeCollarTrackingState({ zoom: 1.0, compassBearingDeg: 0 });
  assert.equal(restZero.hasCompassRotation, false);
  assert.equal(restZero.isApertureLocked, false);
  assert.equal(restZero.maskCounterRotationRad, 0);

  // At 1x zoom with non-zero compass rotation (e.g. 45°, 135°, 270°, 359°), aperture locks and mask counter-rotates by +bearingRad
  for (const deg of [15, 45, 90, 135, 180, 270, 355]) {
    const st = computeCollarTrackingState({ zoom: 1.0, compassBearingDeg: deg });
    assert.equal(st.isZoomed, false, `deg=${deg} at 1x should not claim isZoomed`);
    assert.equal(st.hasCompassRotation, true, `deg=${deg} must flag hasCompassRotation`);
    assert.equal(st.isApertureLocked, true, `deg=${deg} at 1x must lock aperture collar & stationary chalkboard mask`);
    assert.equal(st.hideWorldHorizonRim, true, `deg=${deg} at 1x must hide world rim under locked collar`);
    const expectedRad = (deg * Math.PI) / 180.0;
    assert.ok(
      Math.abs(st.maskCounterRotationRad - expectedRad) < 1e-12,
      `deg=${deg} maskCounterRotationRad=${st.maskCounterRotationRad} expected=${expectedRad}`
    );
    // Exact camera-roll cancellation check: camera up = (-sin b, cos b), right = (cos b, sin b);
    // mask rotated by +maskCounterRotationRad maps local (1,0) -> (cos b, sin b) = camera right,
    // and local (0,1) -> (-sin b, cos b) = camera up (0.000 screen-space rotation!)
    const c = Math.cos(st.maskCounterRotationRad);
    const s = Math.sin(st.maskCounterRotationRad);
    const screenXofLocalX = c * Math.cos(expectedRad) + s * Math.sin(expectedRad);
    const screenYofLocalX = -c * Math.sin(expectedRad) + s * Math.cos(expectedRad);
    assert.ok(Math.abs(screenXofLocalX - 1.0) < 1e-12);
    assert.ok(Math.abs(screenYofLocalX) < 1e-12);
  }

  // Combined zoom + twist preserves both exact scale invariance AND mask counter-rotation
  const zoomedTwist = computeCollarTrackingState({ zoom: 2.0, panX: 0.03, panY: -0.02, compassBearingDeg: 120 });
  assert.equal(zoomedTwist.isZoomed, true);
  assert.equal(zoomedTwist.hasCompassRotation, true);
  assert.equal(zoomedTwist.isApertureLocked, true);
  assert.ok(Math.abs(zoomedTwist.collarScale - 0.5) < 1e-12);
  assert.ok(Math.abs(zoomedTwist.maskCounterRotationRad - (120 * Math.PI) / 180.0) < 1e-12);

  // Static engine & shader contracts
  const engineSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/render/engine.js"), "utf8");
  const paperSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/render/shaders/paper.glsl.js"), "utf8");
  assert.match(engineSrc, /tracking\.isApertureLocked/, "engine.js must lock collar on zoom OR compass rotation");
  assert.match(engineSrc, /lockedApertureMaskMesh\.rotation\.z\s*=\s*tracking\.maskCounterRotationRad/, "engine.js must counter-rotate exterior chalkboard mask during rotation");
  assert.match(paperSrc, /useLocalPaperSpace\s*\?\s*"vec3\(uDiscCenter, 1\.2\)"\s*:\s*"cameraPosition"/, "paper.glsl.js must keep local-space mask viewDir invariant to camera roll/pan");
});
