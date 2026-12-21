import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { MAUI_BENCHMARK } from "../src/contracts.js";
import {
  parseConstellationsBuffer,
  parseStarsBuffer,
} from "../src/ephemeris/catalog-loader.js";
import { computeSkyState } from "../src/ephemeris/ephemeris.js";
import { createSkySightController } from "../src/sky-sight/controller.js";
import { createModeASight } from "../src/sky-sight/mode-a-sight.js";
import {
  aimToEnuQuaternion,
  createSkySightSensors,
  extractSightFromQuaternion,
  reverseNearestCityLabel,
  slerpQuaternion,
  w3cEulerToEnuQuaternion,
} from "../src/sky-sight/sensors.js";
import {
  azAltToEnu,
  createSkyTargetResolver,
  enuToJ2000,
  formatCompassCardinal,
} from "../src/sky-sight/target-resolver.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HEAVENS_DIR = path.resolve(__dirname, "..");
const ROOT_DIR = path.resolve(HEAVENS_DIR, "..");

function loadCatalogsFromDisk() {
  const starsBuf = fs.readFileSync(path.join(HEAVENS_DIR, "data/stars.bin"));
  const consBuf = fs.readFileSync(path.join(HEAVENS_DIR, "data/constellations.bin"));
  const meta = JSON.parse(fs.readFileSync(path.join(HEAVENS_DIR, "data/sky_meta.json"), "utf8"));
  return {
    stars: parseStarsBuffer(starsBuf.buffer.slice(starsBuf.byteOffset, starsBuf.byteOffset + starsBuf.byteLength)),
    constellations: parseConstellationsBuffer(consBuf.buffer.slice(consBuf.byteOffset, consBuf.byteOffset + consBuf.byteLength)),
    meta,
  };
}

test("1. vercel.json Permissions-Policy allows geolocation=(self) & camera=(self) while preserving security headers", () => {
  const vercel = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "vercel.json"), "utf8"));
  const headers = vercel.routes[0].headers;
  assert.equal(headers["Permissions-Policy"], "geolocation=(self), camera=(self), microphone=()");
  assert.ok(headers["Strict-Transport-Security"].includes("max-age=63072000"));
  assert.equal(headers["X-Content-Type-Options"], "nosniff");
  assert.equal(headers["Referrer-Policy"], "strict-origin-when-cross-origin");
});

test("2. W3C Orientation & ENU Quaternion math: upright North/East/Up, zenith stability, and heading continuity", () => {
  // Upright North: alpha=0, beta=90, gamma=0 -> sightEnu=[0,1,0] (az=0, alt=0)
  const qN = w3cEulerToEnuQuaternion(0, 90, 0, 0);
  const sN = extractSightFromQuaternion(qN);
  assert.ok(Math.abs(sN.sightEnu[0]) < 1e-6 && Math.abs(sN.sightEnu[1] - 1) < 1e-6 && Math.abs(sN.sightEnu[2]) < 1e-6);
  assert.ok(sN.altDeg < 0.01 && sN.altDeg > -0.01);

  // Upright East: alpha=270, beta=90, gamma=0 -> sightEnu=[1,0,0] (az=90, alt=0)
  const qE = w3cEulerToEnuQuaternion(270, 90, 0, 0);
  const sE = extractSightFromQuaternion(qE);
  assert.ok(Math.abs(sE.sightEnu[0] - 1) < 1e-6 && Math.abs(sE.azDeg - 90) < 0.05);

  // Tilted up 45 deg facing North: alpha=0, beta=135, gamma=0 -> alt=+45 deg
  const qUp = w3cEulerToEnuQuaternion(0, 135, 0, 0);
  const sUp = extractSightFromQuaternion(qUp);
  assert.ok(Math.abs(sUp.altDeg - 45) < 0.05);

  // Heading continuity across flat (beta=0) through upright sky tilt (beta=135) while facing East (alpha=270)
  for (const beta of [0, 20, 45, 70, 90, 115, 135]) {
    const q = w3cEulerToEnuQuaternion(270, beta, 0, 0);
    const st = extractSightFromQuaternion(q);
    assert.ok(Math.abs(st.headingDeg - 90) < 1.0, `beta=${beta} heading=${st.headingDeg}`);
  }

  // Zenith gimbal-lock immunity at alt=89.9 deg
  const qZen = aimToEnuQuaternion(142.5, 89.9, 0);
  const sZen = extractSightFromQuaternion(qZen);
  assert.ok(Math.abs(sZen.altDeg - 89.9) < 0.02);

  // Shortest-path SLERP across 350 -> 10 deg
  const qA = aimToEnuQuaternion(350, 20, 0);
  const qB = aimToEnuQuaternion(10, 20, 0);
  const qMid = slerpQuaternion(qA, qB, 0.5);
  const sMid = extractSightFromQuaternion(qMid);
  assert.ok(sMid.azDeg < 1.0 || sMid.azDeg > 359.0, `Expected North ~0 deg, got ${sMid.azDeg}`);
});

test("3. Offline GPS reverse-city resolver and sensors Capacitor/Web parity", async () => {
  const maui = reverseNearestCityLabel(MAUI_BENCHMARK.latDeg, MAUI_BENCHMARK.lonDeg, MAUI_BENCHMARK.dateStr);
  assert.ok(maui.label.includes("Maui"));
  assert.equal(maui.tzOffsetStr, "-10:00");
  assert.equal(maui.tzLabel, "HST");

  const ocean = reverseNearestCityLabel(0.0, -140.0, "2026-12-13");
  assert.ok(ocean.distanceKm > 250);
  assert.ok(ocean.label.includes("140.00"));

  const sensors = createSkySightSensors();
  const sim = sensors.setSimulatedAim({ azDeg: 249.27, altDeg: 9.2 });
  assert.ok(Math.abs(sim.azDeg - 249.27) < 0.05);
  assert.ok(Math.abs(sim.altDeg - 9.2) < 0.05);
  // Desktop web without Capacitor returns false silently for haptics
  assert.equal(sensors.triggerHaptic("lock"), false);
  sensors.dispose();
});

test("4. Celestial target resolver accurately matches Maui Moon, Polaris, Sirius, Orion & empty void", () => {
  const catalogs = loadCatalogsFromDisk();
  const sky = computeSkyState(MAUI_BENCHMARK, catalogs);
  const resolver = createSkyTargetResolver({ catalogs });

  // Point at Moon
  const moonHit = resolver.resolve({
    azDeg: sky.moon.azDeg,
    altDeg: sky.moon.altDeg,
    skyState: sky,
    skyMatrix: sky.skyMatrix,
  });
  assert.equal(moonHit?.kind, "planet");
  assert.equal(moonHit?.name, "Moon");
  assert.ok(moonHit.separationDeg < 0.1);

  // Point at Polaris (specialPoints.polaris)
  const polHit = resolver.resolve({
    azDeg: sky.specialPoints.polaris.azDeg,
    altDeg: sky.specialPoints.polaris.altDeg,
    skyState: sky,
    skyMatrix: sky.skyMatrix,
  });
  assert.equal(polHit?.kind, "star");
  assert.equal(polHit?.name, "Polaris");
  assert.equal(polHit?.constellationEntityIdx, 84); // UMi

  // Point near Orion belt/center (ra=83.8, dec=-1.2) -> Orion
  const oriEnu = [
    sky.skyMatrix[0] * 0.107 + sky.skyMatrix[3] * 0.994 + sky.skyMatrix[6] * -0.02,
    sky.skyMatrix[1] * 0.107 + sky.skyMatrix[4] * 0.994 + sky.skyMatrix[7] * -0.02,
    sky.skyMatrix[2] * 0.107 + sky.skyMatrix[5] * 0.994 + sky.skyMatrix[8] * -0.02,
  ];
  const az = ((Math.atan2(oriEnu[0], oriEnu[1]) * 180) / Math.PI + 360) % 360;
  const alt = (Math.asin(oriEnu[2]) * 180) / Math.PI;
  const oriHit = resolver.resolve({
    azDeg: az,
    altDeg: alt,
    skyState: sky,
    skyMatrix: sky.skyMatrix,
  });
  assert.ok(oriHit && (oriHit.constellationEntityIdx === 60 || oriHit.entityIndex === 60), `Got ${JSON.stringify(oriHit)}`);

  // Cardinal string & ENU<->J2000 round-trip
  assert.equal(formatCompassCardinal(90), "E");
  const enu = azAltToEnu(249.27, 9.2);
  const j2k = enuToJ2000(enu, sky.skyMatrix);
  assert.ok(Math.abs(Math.hypot(j2k[0], j2k[1], j2k[2]) - 1.0) < 1e-6);
});

test("5. Mode A Live Astrolabe snapshot, compass bearing rotation, trace isolation & clean restore", () => {
  const catalogs = loadCatalogsFromDisk();
  const sky = computeSkyState(MAUI_BENCHMARK, catalogs);
  const resolver = createSkyTargetResolver({ catalogs });
  const sensors = createSkySightSensors();

  const state = {
    layoutMode: "plate",
    cameraMode: "macro3q",
    zoom: 1.35,
    panX: 0.02,
    panY: -0.01,
    bearing: null,
    veil: "veiled",
    focus: [7],
  };

  const fakeEngine = {
    setLayoutMode: (m) => { state.layoutMode = m; },
    getLayoutMode: () => state.layoutMode,
    setCameraMode: (m) => { state.cameraMode = m; },
    getCameraMode: () => state.cameraMode,
    setZoom: (z) => { state.zoom = z; },
    getZoom: () => state.zoom,
    setPan: (x, y) => { state.panX = x; state.panY = y; },
    getPan: () => ({ x: state.panX, y: state.panY }),
    setCompassBearing: (b) => { state.bearing = b; },
    setSkyVeilMode: (v) => { state.veil = v; },
    getSkyVeilMode: () => state.veil,
    getPosterScreenBounds: () => ({
      discCenterX: 500,
      discCenterY: 400,
      discRadiusPx: 300,
      viewportW: 1000,
      viewportH: 800,
    }),
    focus: {
      selected: new Set(state.focus),
      selectMany: (ids) => { state.focus = [...ids]; },
      clear: () => { state.focus = []; },
    },
  };

  const modeA = createModeASight({
    hostEl: null,
    engine: fakeEngine,
    sensors,
    resolver,
  });

  modeA.enter();
  assert.equal(state.layoutMode, "stage");
  assert.equal(state.cameraMode, "zenith");

  sensors.setSimulatedAim({ azDeg: sky.moon.azDeg, altDeg: sky.moon.altDeg });
  const tel = modeA.update({ skyState: sky, dtSec: 0.5 });
  assert.equal(tel.target?.name, "Moon");
  assert.ok(Math.abs(state.bearing - tel.headingDeg) < 0.01);

  const traceRes = modeA.toggleTraceTarget();
  assert.equal(traceRes.pinned, true);
  assert.equal(modeA.toggleApertureZoom(), true);

  // Below horizon clamps cleanly
  sensors.setSimulatedAim({ azDeg: 180, altDeg: -12 });
  const telLow = modeA.update({ skyState: sky, dtSec: 0.5 });
  assert.equal(telLow.belowHorizon, true);
  assert.ok(Math.hypot(telLow.discUv.u, telLow.discUv.v) <= 0.99);

  modeA.exit({ restore: true });
  assert.equal(state.layoutMode, "plate");
  assert.equal(state.cameraMode, "macro3q");
  assert.equal(state.zoom, 1.35);
  assert.equal(state.bearing, null);
  assert.deepEqual(state.focus, [7]);
  assert.equal(state.veil, "veiled");
  sensors.dispose();
});

test("6. Sensors permission denial/granted state, manual heading preservation, and live sensor drag recovery", async () => {
  const prevDOE = globalThis.DeviceOrientationEvent;
  const prevWin = globalThis.window;
  const listeners = new Map();
  globalThis.window = {
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
  };
  let permReply = "denied";
  globalThis.DeviceOrientationEvent = {
    requestPermission: async () => permReply,
  };

  try {
    const sensors = createSkySightSensors();
    assert.equal(sensors.getOrientationState().permissionState, "prompt");

    const deniedRes = await sensors.requestOrientationPermission();
    assert.equal(deniedRes.granted, false);
    assert.equal(deniedRes.status, "denied");
    assert.equal(deniedRes.state, "denied");
    assert.equal(sensors.getOrientationState().permissionState, "denied");

    permReply = "granted";
    const okRes = await sensors.requestOrientationPermission();
    assert.equal(okRes.granted, true);
    assert.equal(okRes.status, "granted");
    assert.equal(sensors.getOrientationState().permissionState, "granted");

    // Manual tap-to-aim in Mode A must keep explicit compass heading steady while placing reticle at star az/alt
    const m = sensors.setManualOrientation({ azDeg: 62, altDeg: 28, headingDeg: 180 });
    assert.ok(Math.abs(m.azDeg - 62) < 0.01);
    assert.ok(Math.abs(m.altDeg - 28) < 0.01);
    assert.ok(Math.abs(m.headingDeg - 180) < 0.01, `Expected heading 180 preserved, got ${m.headingDeg}`);

    // Receive live deviceorientationabsolute -> drag to simulated -> startOrientation() recovers live sensor mode
    sensors.startOrientation();
    for (const fn of listeners.get("deviceorientationabsolute") || []) {
      fn({ alpha: 180, beta: 70, gamma: 0, absolute: true });
    }
    assert.equal(sensors.getOrientationState().hasLiveSensor, true);
    assert.equal(sensors.getOrientationState().mode, "sensor");

    sensors.nudgeSimulatedAim(10, -5, 0);
    assert.equal(sensors.getOrientationState().mode, "desktop");
    sensors.startOrientation();
    assert.equal(sensors.getOrientationState().usingSimulatedAim, false);
    assert.equal(sensors.getOrientationState().mode, "sensor");
    sensors.dispose();
  } finally {
    if (prevDOE === undefined) delete globalThis.DeviceOrientationEvent;
    else globalThis.DeviceOrientationEvent = prevDOE;
    if (prevWin === undefined) delete globalThis.window;
    else globalThis.window = prevWin;
  }
});

test("7. Target resolver strictly enforces aboveHorizonOnly and hideSun", () => {
  const catalogs = loadCatalogsFromDisk();
  const sky = computeSkyState(MAUI_BENCHMARK, catalogs);
  const resolver = createSkyTargetResolver({ catalogs });

  // Point directly below horizon (-15 deg): must NEVER lock underground targets
  const lowHit = resolver.resolve({
    azDeg: sky.moon.azDeg,
    altDeg: -15,
    skyState: sky,
    skyMatrix: sky.skyMatrix,
    aboveHorizonOnly: true,
  });
  assert.equal(lowHit, null);

  // Night Sun suppression: even if aim matches Sun az/alt, hideSun / showSun=false skips Sun
  const nightSky = { ...sky, showSun: false };
  const sunAz = nightSky.sun.azDeg;
  const sunAlt = 15;
  nightSky.planets = nightSky.planets.map((p) =>
    p.name === "Sun" ? { ...p, azDeg: sunAz, altDeg: sunAlt } : p
  );
  const sunSkipped = resolver.resolve({
    azDeg: sunAz,
    altDeg: sunAlt,
    skyState: nightSky,
    skyMatrix: nightSky.skyMatrix,
    aboveHorizonOnly: true,
    hideSun: true,
  });
  assert.notEqual(sunSkipped?.name, "Sun");
});

test("8. Sky Sight controller Node lifecycle, Mode A updates, trace transfer, & clean restore", () => {
  const catalogs = loadCatalogsFromDisk();
  const sky = computeSkyState(MAUI_BENCHMARK, catalogs);
  const state = {
    layoutMode: "plate",
    cameraMode: "zenith",
    zoom: 1.15,
    panX: 0.01,
    panY: 0.02,
    bearing: null,
    veil: "stars",
    focus: [12],
    started: false,
  };
  const fakeEngine = {
    setLayoutMode: (m) => { state.layoutMode = m; },
    getLayoutMode: () => state.layoutMode,
    setCameraMode: (m) => { state.cameraMode = m; },
    getCameraMode: () => state.cameraMode,
    setZoom: (z) => { state.zoom = z; },
    getZoom: () => state.zoom,
    setPan: (x, y) => { state.panX = x; state.panY = y; },
    getPan: () => ({ x: state.panX, y: state.panY }),
    setCompassBearing: (b) => { state.bearing = b; },
    setSkyVeilMode: (v) => { state.veil = v; },
    getSkyVeilMode: () => state.veil,
    start: () => { state.started = true; },
    stop: () => { state.started = false; },
    resize: () => {},
    renderOnce: () => {},
    getPosterScreenBounds: () => ({
      discCenterX: 500,
      discCenterY: 400,
      discRadiusPx: 300,
      viewportW: 1000,
      viewportH: 800,
    }),
    focus: {
      selected: new Set(state.focus),
      getDimLevel: () => 0.16,
      setDimLevel: () => {},
      selectMany: (ids) => { state.focus = [...ids]; },
      clear: () => { state.focus = []; },
    },
  };

  let modeChanges = 0;
  const ctl = createSkySightController({
    engine: fakeEngine,
    catalogs,
    getSkyState: () => sky,
    getPreset: () => "ROSE_AMETHYST",
    getSkyVeilMode: () => state.veil,
    onModeChange: () => { modeChanges += 1; },
  });

  const entered = ctl.enter("a");
  assert.equal(entered.active, true);
  assert.equal(entered.mode, "a");
  ctl.setSimulatedAim({ azDeg: sky.moon.azDeg, altDeg: sky.moon.altDeg });
  const tel = ctl.getTelemetry();
  assert.equal(tel.target?.name, "Moon");
  assert.equal(ctl.toggleApertureZoom(), true);

  ctl.exit({ restore: true });
  assert.equal(ctl.isActive(), false);
  assert.equal(state.layoutMode, "plate");
  assert.equal(state.zoom, 1.15);
  assert.equal(state.bearing, null);
  assert.equal(state.veil, "stars");
  assert.deepEqual(state.focus, [12]);
  assert.ok(modeChanges >= 2);
  ctl.dispose();
});

test("9. Law 2 target-resolver guards: omitted az/alt returns null (zero 0°/0° fabrication) & null starIndex/bv never coerce to 0", () => {
  const catalogs = loadCatalogsFromDisk();
  const sky = computeSkyState(MAUI_BENCHMARK, catalogs);
  const resolver = createSkyTargetResolver({ catalogs });

  // Omitted or undefined azDeg / altDeg must NEVER fabricate 0° North, 0° Horizon
  const omitted = resolver.resolveWithContext();
  assert.deepEqual(omitted, { azDeg: null, altDeg: null, enuVec: null, j2000Vec: null, target: null });

  const undefOri = resolver.resolveWithContext({
    azDeg: undefined,
    altDeg: undefined,
    skyState: sky,
    skyMatrix: sky.skyMatrix,
  });
  assert.deepEqual(undefOri, { azDeg: null, altDeg: null, enuVec: null, j2000Vec: null, target: null });

  // Genuine numeric 0° az / 0° alt MUST still be preserved (Law 2)
  const genuineZero = resolver.resolveWithContext({ azDeg: 0, altDeg: 0 });
  assert.equal(genuineZero.azDeg, 0);
  assert.equal(genuineZero.altDeg, 0);
  assert.ok(Array.isArray(genuineZero.enuVec));

  // Synthetic catalog: null/"" starIndex must NOT collide with star #0, and missing bvs must stay null (not 0)
  const syntheticCatalogs = {
    meta: {
      constellations: [
        { entityIndex: 1, iauCode: "Ori", abbr: "Ori", name: "Orion", centroidJ2000: [0, 1, 0], angularRadiusDeg: 10 },
      ],
      namedStars: [
        { starIndex: null, name: "BogusNullStar", entityIndex: 1 },
        { starIndex: "", name: "BogusEmptyStar", entityIndex: 1 },
      ],
    },
    stars: {
      count: 1,
      positions: new Float32Array([0, 1, 0]),
      mags: new Float32Array([1.25]),
      bvs: null,
      conEntityIdx: new Uint8Array([1]),
      tiers: null,
    },
    constellations: null,
  };
  const synthResolver = createSkyTargetResolver({ catalogs: syntheticCatalogs });
  // Identity skyMatrix maps ENU [0, 1, 0] (North horizon: az=0, alt=0) directly to J2000 [0, 1, 0]
  const hit = synthResolver.resolve({
    azDeg: 0,
    altDeg: 0,
    skyMatrix: [1, 0, 0, 0, 1, 0, 0, 0, 1],
  });
  assert.ok(hit && hit.kind === "star", `Expected fallback bright star #0, got ${JSON.stringify(hit)}`);
  assert.notEqual(hit.name, "BogusNullStar");
  assert.notEqual(hit.name, "BogusEmptyStar");
  assert.equal(hit.name, "Ori Star");
  assert.equal(hit.bodyData.bv, null, "Missing bvs array must emit bv: null, never coerce to 0");
  assert.equal(hit.bodyData.tier, null);
});
