/**
 * Map of the Heavens — Platform-Agnostic Sky Sight Sensors, GPS, Compass, Haptics & AR Camera
 * ============================================================================================
 * Shared across Web/PWA, Capacitor iOS, and Capacitor Android from a single ES module codebase
 * with zero bare npm imports (compatible with unbundled `dist/` builds and Node unit tests).
 *
 * Frame Conventions:
 *   - ENU World Frame:  +X = East, +Y = North, +Z = Up
 *   - Camera / Device:  +X = Screen Right, +Y = Screen Top, +Z = Out of Screen toward Viewer
 *                       -Z = Rear Camera / Sky Sightline
 *   - Azimuth (`azDeg`): [0, 360) clockwise from True North (0=N, 90=E, 180=S, 270=W)
 *   - Altitude (`altDeg`): [-90, 90] above local horizon (+90 = Zenith, -90 = Nadir)
 */

import { WORLD_CITIES } from "../data/world-cities.js";
import { toFiniteNumberOrNull } from "../ephemeris/compass-engine.js";
import {
  buildLocationProfile,
  resolveTimezoneForDate,
} from "../ui/world-location-picker.js";

const DEG2RAD = Math.PI / 180.0;
const RAD2DEG = 180.0 / Math.PI;
const EARTH_RADIUS_KM = 6371.0;
export const MANUAL_HEADING_OFFSET_KEY = "pathfindr.heavens.skysight.headingOffset.v1";

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function mod360(deg) {
  const r = deg % 360.0;
  return r < 0.0 ? r + 360.0 : r;
}

function wrapSigned180(deg) {
  return mod360(deg + 180.0) - 180.0;
}

function defaultDateStr() {
  return new Date().toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------
// Pure Quaternion & Orientation Math (Node-Testable, Zero Three.js Dependency)
// ---------------------------------------------------------------------------

function readQuat(q) {
  if (!q) return [0, 0, 0, 1];
  if (Array.isArray(q) || ArrayBuffer.isView(q)) {
    return [
      toFiniteNumberOrNull(q[0]) ?? 0,
      toFiniteNumberOrNull(q[1]) ?? 0,
      toFiniteNumberOrNull(q[2]) ?? 0,
      toFiniteNumberOrNull(q[3]) ?? 1,
    ];
  }
  return [
    toFiniteNumberOrNull(q.x) ?? 0,
    toFiniteNumberOrNull(q.y) ?? 0,
    toFiniteNumberOrNull(q.z) ?? 0,
    toFiniteNumberOrNull(q.w) ?? 1,
  ];
}

function writeQuat(x, y, z, w, outQuat) {
  const len = Math.hypot(x, y, z, w);
  const nx = len > 1e-12 ? x / len : 0;
  const ny = len > 1e-12 ? y / len : 0;
  const nz = len > 1e-12 ? z / len : 0;
  const nw = len > 1e-12 ? w / len : 1;

  if (!outQuat) {
    return { x: nx, y: ny, z: nz, w: nw };
  }
  if (Array.isArray(outQuat) || ArrayBuffer.isView(outQuat)) {
    outQuat[0] = nx;
    outQuat[1] = ny;
    outQuat[2] = nz;
    outQuat[3] = nw;
    return outQuat;
  }
  if (typeof outQuat.set === "function") {
    outQuat.set(nx, ny, nz, nw);
    return outQuat;
  }
  outQuat.x = nx;
  outQuat.y = ny;
  outQuat.z = nz;
  outQuat.w = nw;
  return outQuat;
}

function mulQuatTuple(a, b) {
  const [ax, ay, az, aw] = a;
  const [bx, by, bz, bw] = b;
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}

function rotateVecByQuat(vx, vy, vz, q) {
  const [qx, qy, qz, qw] = q;
  const ix = qw * vx + qy * vz - qz * vy;
  const iy = qw * vy + qz * vx - qx * vz;
  const iz = qw * vz + qx * vy - qy * vx;
  const iw = -qx * vx - qy * vy - qz * vz;
  return [
    ix * qw + iw * -qx + iy * -qz - iz * -qy,
    iy * qw + iw * -qy + iz * -qx - ix * -qz,
    iz * qw + iw * -qz + ix * -qy - iy * -qx,
  ];
}

function quatZ(rad) {
  const h = rad * 0.5;
  return [0, 0, Math.sin(h), Math.cos(h)];
}

function quatX(rad) {
  const h = rad * 0.5;
  return [Math.sin(h), 0, 0, Math.cos(h)];
}

function quatY(rad) {
  const h = rad * 0.5;
  return [0, Math.sin(h), 0, Math.cos(h)];
}

/**
 * Normalize any `{ x, y, z, w }` or `[x, y, z, w]` quaternion into `outQuat`.
 */
export function normalizeQuaternion(q, outQuat) {
  const [x, y, z, w] = readQuat(q);
  return writeQuat(x, y, z, w, outQuat);
}

/**
 * Shortest-path Spherical Linear Interpolation (SLERP) between two quaternions.
 */
export function slerpQuaternion(qA, qB, t, outQuat) {
  const [ax, ay, az, aw] = readQuat(qA);
  let [bx, by, bz, bw] = readQuat(qB);
  const tVal = toFiniteNumberOrNull(t);
  const alpha = clamp(tVal !== null ? tVal : 0, 0, 1);

  let dot = ax * bx + ay * by + az * bz + aw * bw;
  if (dot < 0) {
    bx = -bx;
    by = -by;
    bz = -bz;
    bw = -bw;
    dot = -dot;
  }

  if (dot > 0.9995) {
    return writeQuat(
      ax + alpha * (bx - ax),
      ay + alpha * (by - ay),
      az + alpha * (bz - az),
      aw + alpha * (bw - aw),
      outQuat
    );
  }

  const theta0 = Math.acos(clamp(dot, -1, 1));
  const sinTheta0 = Math.sin(theta0);
  const theta = theta0 * alpha;
  const s0 = Math.sin(theta0 - theta) / sinTheta0;
  const s1 = Math.sin(theta) / sinTheta0;
  return writeQuat(
    s0 * ax + s1 * bx,
    s0 * ay + s1 * by,
    s0 * az + s1 * bz,
    s0 * aw + s1 * bw,
    outQuat
  );
}

/**
 * Convert W3C `DeviceOrientationEvent` (`Z-X'-Y''` intrinsic -> R_z(alpha) * R_x(beta) * R_y(gamma))
 * with screen orientation compensation `R_z(-screenAngle)` into quaternion `qEnuFromCam` mapping
 * camera/device axes (+X right, +Y top, -Z rear camera sightline) into ENU (+X E, +Y N, +Z Up).
 */
export function w3cEulerToEnuQuaternion(
  alphaDeg,
  betaDeg,
  gammaDeg,
  screenAngleDeg = 0,
  outQuat
) {
  const alphaVal = toFiniteNumberOrNull(alphaDeg);
  const betaVal = toFiniteNumberOrNull(betaDeg);
  const gammaVal = toFiniteNumberOrNull(gammaDeg);
  if (alphaVal === null || betaVal === null || gammaVal === null) return null;
  const screenVal = toFiniteNumberOrNull(screenAngleDeg);
  const a = alphaVal * DEG2RAD;
  const b = betaVal * DEG2RAD;
  const g = gammaVal * DEG2RAD;
  const s = (screenVal !== null ? screenVal : 0) * DEG2RAD;

  let q = mulQuatTuple(quatZ(a), quatX(b));
  q = mulQuatTuple(q, quatY(g));
  if (Math.abs(s) > 1e-9) {
    q = mulQuatTuple(q, quatZ(-s));
  }
  return writeQuat(q[0], q[1], q[2], q[3], outQuat);
}

/**
 * Construct exact `qEnuFromCam` for desktop drag / virtual aim / deterministic QA:
 *   - `-Z_cam` points along `(azDeg, altDeg)`
 *   - At `rollDeg = 0`, `+Y_cam` lies in the vertical zenith plane (smooth even at `altDeg = 89.9°`)
 *   - Positive `rollDeg` tilts clockwise around the sightline `-Z_cam`
 */
export function aimToEnuQuaternion(azDeg, altDeg, rollDeg = 0, outQuat) {
  const azVal = toFiniteNumberOrNull(azDeg);
  const altVal = toFiniteNumberOrNull(altDeg);
  if (azVal === null || altVal === null) return null;
  const rollVal = toFiniteNumberOrNull(rollDeg);
  const az = azVal * DEG2RAD;
  const alt = clamp(altVal, -90, 90) * DEG2RAD;
  const roll = (rollVal !== null ? rollVal : 0) * DEG2RAD;

  let q = mulQuatTuple(quatZ(-az), quatX(Math.PI * 0.5 + alt));
  if (Math.abs(roll) > 1e-9) {
    q = mulQuatTuple(q, quatZ(-roll));
  }
  return writeQuat(q[0], q[1], q[2], q[3], outQuat);
}

/**
 * Extract camera sightline, device axes, azimuth/altitude, continuous compass heading,
 * and camera roll from `qEnuFromCam`.
 */
export function extractSightFromQuaternion(qEnuFromCam) {
  const [qx, qy, qz, qw] = readQuat(qEnuFromCam);
  const len = Math.hypot(qx, qy, qz, qw) || 1;
  const q = [qx / len, qy / len, qz / len, qw / len];

  const rightEnu = rotateVecByQuat(1, 0, 0, q);
  const upEnu = rotateVecByQuat(0, 1, 0, q);
  const sightEnu = rotateVecByQuat(0, 0, -1, q);

  const altDeg = Math.asin(clamp(sightEnu[2], -1, 1)) * RAD2DEG;
  const sHoriz = Math.hypot(sightEnu[0], sightEnu[1]);
  const uHoriz = Math.hypot(upEnu[0], upEnu[1]);

  let azDeg = 0;
  let rollDeg = 0;

  if (sHoriz >= 1e-6) {
    azDeg = mod360(Math.atan2(sightEnu[0], sightEnu[1]) * RAD2DEG);
    // Zero-roll horizontal right (+X_cam at roll=0) and vertical-plane up (+Y_cam at roll=0)
    const r0x = sightEnu[1] / sHoriz;
    const r0y = -sightEnu[0] / sHoriz;
    const u0x = r0y * sightEnu[2];
    const u0y = -r0x * sightEnu[2];
    const u0z = r0x * sightEnu[1] - r0y * sightEnu[0];

    const dotRight = upEnu[0] * r0x + upEnu[1] * r0y;
    const dotUp = upEnu[0] * u0x + upEnu[1] * u0y + upEnu[2] * u0z;
    rollDeg = Math.atan2(dotRight, dotUp) * RAD2DEG;
  } else {
    // Zenith / Nadir gimbal fallback
    azDeg =
      sightEnu[2] >= 0
        ? mod360(Math.atan2(-upEnu[0], -upEnu[1]) * RAD2DEG)
        : mod360(Math.atan2(upEnu[0], upEnu[1]) * RAD2DEG);
    rollDeg = 0;
  }

  // Continuous compass heading:
  // - Flat table / planisphere hold (screenNormalZ >= 0.70, beta <= 45°): use top-of-phone horizontal azimuth (`upEnu`)
  // - Upright sky pointing (screenNormalZ <= 0.42, beta >= 65° and beta > 90°): use sightline horizontal azimuth (`sightEnu`)
  // - Near exact zenith (sightEnu.z > 0.985): blend smoothly toward `-upEnu` horizontal so no zenith singularity occurs
  const screenNormalZ = -sightEnu[2];
  const uHat = uHoriz >= 1e-6 ? [upEnu[0] / uHoriz, upEnu[1] / uHoriz] : null;
  const sHat = sHoriz >= 1e-6 ? [sightEnu[0] / sHoriz, sightEnu[1] / sHoriz] : null;

  let hx = 0;
  let hy = 1;
  if (screenNormalZ > 0 && uHat) {
    const t = clamp((0.70 - screenNormalZ) / 0.28, 0, 1);
    if (t <= 0 || !sHat) {
      hx = uHat[0];
      hy = uHat[1];
    } else if (t >= 1) {
      hx = sHat[0];
      hy = sHat[1];
    } else {
      const wUp = 1 - t;
      hx = wUp * uHat[0] + t * sHat[0];
      hy = wUp * uHat[1] + t * sHat[1];
    }
  } else if (sHat) {
    if (sightEnu[2] > 0.985 && uHat) {
      const wZen = clamp((0.17 - sHoriz) / 0.12, 0, 1);
      hx = (1 - wZen) * sHat[0] - wZen * uHat[0];
      hy = (1 - wZen) * sHat[1] - wZen * uHat[1];
    } else {
      hx = sHat[0];
      hy = sHat[1];
    }
  } else if (uHat) {
    const sign = sightEnu[2] >= 0 ? -1 : 1;
    hx = sign * uHat[0];
    hy = sign * uHat[1];
  }

  const hLen = Math.hypot(hx, hy);
  const headingDeg = hLen >= 1e-9 ? mod360(Math.atan2(hx, hy) * RAD2DEG) : azDeg;

  return {
    sightEnu,
    upEnu,
    rightEnu,
    azDeg,
    altDeg,
    headingDeg,
    rollDeg,
  };
}

// ---------------------------------------------------------------------------
// Offline Reverse Nearest-City Geocoder (Zero Network Calls)
// ---------------------------------------------------------------------------

function haversineKm(lat1Deg, lon1Deg, lat2Deg, lon2Deg) {
  const lat1 = lat1Deg * DEG2RAD;
  const lat2 = lat2Deg * DEG2RAD;
  const dLat = (lat2Deg - lat1Deg) * DEG2RAD;
  const dLon = (lon2Deg - lon1Deg) * DEG2RAD;
  const sinHalfLat = Math.sin(dLat * 0.5);
  const sinHalfLon = Math.sin(dLon * 0.5);
  const a =
    sinHalfLat * sinHalfLat +
    Math.cos(lat1) * Math.cos(lat2) * sinHalfLon * sinHalfLon;
  return 2.0 * EARTH_RADIUS_KM * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
}

function formatLatLonStrings(latDeg, lonDeg) {
  const latStr = `${Math.abs(latDeg).toFixed(2)}\u00b0${latDeg >= 0 ? "N" : "S"}`;
  const lonStr = `${Math.abs(lonDeg).toFixed(2)}\u00b0${lonDeg >= 0 ? "E" : "W"}`;
  return { latStr, lonStr };
}

/**
 * Resolve nearest bundled world city + timezone offset/label for any GPS lat/lon.
 */
export function reverseNearestCityLabel(latDeg, lonDeg, dateStr = defaultDateStr()) {
  const lat = toFiniteNumberOrNull(latDeg);
  const lon = toFiniteNumberOrNull(lonDeg);
  if (lat === null || lon === null) return null;

  let nearestCity = WORLD_CITIES[0] || null;
  let distanceKm = Infinity;
  for (let i = 0; i < WORLD_CITIES.length; i++) {
    const city = WORLD_CITIES[i];
    const d = haversineKm(lat, lon, city.latDeg, city.lonDeg);
    if (d < distanceKm) {
      distanceKm = d;
      nearestCity = city;
    }
  }

  const withinRegion = nearestCity && distanceKm <= 250;
  const profile = nearestCity ? buildLocationProfile(nearestCity, dateStr) : null;
  const tz = resolveTimezoneForDate(
    withinRegion ? nearestCity.ianaTz : null,
    dateStr,
    lon
  );

  let label;
  let shortLabel;
  if (nearestCity && distanceKm <= 30) {
    label = profile.label;
    shortLabel = nearestCity.name;
  } else if (withinRegion) {
    label = `Near ${profile.label}`;
    shortLabel = `Near ${nearestCity.name}`;
  } else {
    const { latStr, lonStr } = formatLatLonStrings(lat, lon);
    label = `${latStr}, ${lonStr}`;
    shortLabel = `${latStr} ${lonStr}`;
  }

  return {
    label,
    shortLabel,
    tzOffsetStr: tz.tzOffsetStr,
    tzLabel: tz.tzLabel,
    nearestCity,
    distanceKm: Number.isFinite(distanceKm) ? Math.round(distanceKm * 10) / 10 : null,
  };
}

// ---------------------------------------------------------------------------
// Platform-Agnostic Sensor Controller (Web + Capacitor iOS / Android)
// ---------------------------------------------------------------------------

function readScreenOrientationDeg() {
  if (typeof screen !== "undefined" && screen.orientation && typeof screen.orientation.angle === "number") {
    return screen.orientation.angle;
  }
  if (typeof window !== "undefined" && typeof window.orientation === "number") {
    return window.orientation;
  }
  return 0;
}

function getCapacitorPlugins() {
  if (typeof window === "undefined") return null;
  return window.Capacitor?.Plugins ?? null;
}

function makeSensorError(code, message) {
  const err = new Error(message);
  err.code = code;
  return err;
}

/**
 * Create unified Sky Sight hardware & fallback controller:
 *   - GPS geolocation (Capacitor Geolocation -> navigator.geolocation)
 *   - Compass / Gyro orientation (Capacitor Motion -> deviceorientationabsolute -> deviceorientation + iOS webkitCompassHeading)
 *   - Smooth adaptive SLERP anti-jitter + true-north magnetic declination offset
 *   - Desktop drag / QA simulated aim fallback
 *   - Throttled Capacitor Haptics (silent no-op on web)
 *   - Rear-camera AR video underlay with clean track teardown
 */
export function createSkySightSensors(options = {}) {
  const getDateStr = typeof options.getDateStr === "function" ? options.getDateStr : defaultDateStr;
  const baseAlphaRaw = toFiniteNumberOrNull(options.smoothBaseAlpha);
  const fastAlphaRaw = toFiniteNumberOrNull(options.smoothFastAlpha);
  const smoothBaseAlpha = clamp(baseAlphaRaw !== null ? baseAlphaRaw : 0.16, 0.02, 1.0);
  const smoothFastAlpha = clamp(fastAlphaRaw !== null ? fastAlphaRaw : 0.62, smoothBaseAlpha, 1.0);

  const initDecl = toFiniteNumberOrNull(options.declinationDeg);
  let declinationDeg = initDecl !== null ? initDecl : 0;

  function readPersistedManualOffset() {
    try {
      if (typeof localStorage === "undefined") return null;
      const raw = localStorage.getItem(MANUAL_HEADING_OFFSET_KEY);
      if (raw == null || raw === "") return null;
      const parsed = toFiniteNumberOrNull(raw);
      return parsed !== null ? wrapSigned180(parsed) : null;
    } catch {
      return null;
    }
  }

  function persistManualOffset(deg) {
    try {
      if (typeof localStorage === "undefined") return;
      localStorage.setItem(MANUAL_HEADING_OFFSET_KEY, String(deg));
    } catch {
      // Ignore storage restrictions
    }
  }

  function removePersistedManualOffset() {
    try {
      if (typeof localStorage === "undefined") return;
      localStorage.removeItem(MANUAL_HEADING_OFFSET_KEY);
    } catch {
      // Ignore storage restrictions
    }
  }

  const persistedManualOffset = readPersistedManualOffset();
  let manualHeadingOffsetDeg = persistedManualOffset !== null ? persistedManualOffset : 0;
  let hasManualLock = persistedManualOffset !== null;

  let screenAngleDeg = readScreenOrientationDeg();
  let hapticsEnabled = options.hapticsEnabled !== false;

  const initAim = options.initialAim || { azDeg: 180, altDeg: 35, rollDeg: 0 };
  const initAz = toFiniteNumberOrNull(initAim.azDeg);
  const initAlt = toFiniteNumberOrNull(initAim.altDeg);
  const initRoll = toFiniteNumberOrNull(initAim.rollDeg);
  const initHeading = toFiniteNumberOrNull(initAim.headingDeg);
  let simAim = {
    azDeg: mod360(initAz !== null ? initAz : 180),
    altDeg: clamp(initAlt !== null ? initAlt : 35, -90, 90),
    rollDeg: initRoll !== null ? initRoll : 0,
    headingOverrideDeg: initHeading !== null ? mod360(initHeading) : null,
  };

  let qSim = aimToEnuQuaternion(simAim.azDeg, simAim.altDeg, simAim.rollDeg);
  let qHardwareRaw = { ...qSim };
  let qHardware = { ...qSim };
  let qTarget = { ...qSim };
  let qSmooth = { ...qSim };

  let useSimulatedAim = Boolean(options.useSimulatedAim);
  let orientationActive = false;
  let hasLiveSensor = false;
  let orientationSource = "simulated";
  let compassAccuracyDeg = null;
  let lastOrientationTs = 0;
  let lastAbsoluteTs = 0;
  let iosYawOffsetDeg = null;
  let orientationPermissionState =
    typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function"
      ? "prompt"
      : "granted";
  let rafId = null;
  let lastRafTs = 0;
  let disposed = false;
  let orientationGen = 0;

  const orientationListeners = new Set();
  if (typeof options.onOrientation === "function") {
    orientationListeners.add(options.onOrientation);
  }

  let capMotionHandles = [];
  let webListenersAttached = false;

  // Camera state
  let activeStream = null;
  let attachedVideoEl = null;
  let cameraPendingGen = 0;
  let cameraState = {
    active: false,
    status: "idle",
    error: null,
    width: 0,
    height: 0,
    facingMode: "environment",
  };

  // Haptics throttle timestamps
  const lastHapticAt = { tick: 0, lock: 0, mode: 0, horizon: 0 };
  const hapticCooldownMs = { tick: 35, lock: 90, mode: 80, horizon: 140 };

  function classifyCompassAccuracy(accDeg) {
    const acc = toFiniteNumberOrNull(accDeg);
    if (acc === null || acc < 0) return "unknown";
    if (acc <= 15) return "good";
    if (acc <= 30) return "fair";
    return "poor";
  }

  function getCalibrationState() {
    const simulated = useSimulatedAim || !hasLiveSensor;
    const acc = toFiniteNumberOrNull(compassAccuracyDeg);
    return {
      manualOffsetDeg: manualHeadingOffsetDeg,
      hasManualLock,
      compassAccuracyDeg: acc,
      accuracyQuality: classifyCompassAccuracy(acc),
      source: simulated ? "simulated" : orientationSource,
    };
  }

  function buildOrientationState() {
    const sight = extractSightFromQuaternion(qSmooth);
    const simulated = useSimulatedAim || !hasLiveSensor;
    const headingDeg =
      simulated && simAim.headingOverrideDeg != null && Number.isFinite(simAim.headingOverrideDeg)
        ? mod360(simAim.headingOverrideDeg)
        : sight.headingDeg;
    const acc = toFiniteNumberOrNull(compassAccuracyDeg);
    return {
      quaternion: { x: qSmooth.x, y: qSmooth.y, z: qSmooth.z, w: qSmooth.w },
      ...sight,
      headingDeg,
      usingSimulatedAim: simulated,
      hasLiveSensor,
      active: orientationActive,
      permissionState: orientationPermissionState,
      mode: simulated ? "desktop" : "sensor",
      source: simulated ? "simulated" : orientationSource,
      compassAccuracyDeg: acc,
      accuracyQuality: classifyCompassAccuracy(acc),
      declinationDeg,
      manualHeadingOffsetDeg,
      hasManualLock,
      screenAngleDeg,
      timestampMs: lastOrientationTs || Date.now(),
    };
  }

  function notifyOrientation() {
    if (orientationListeners.size === 0) return;
    const state = buildOrientationState();
    for (const cb of orientationListeners) {
      try {
        cb(state);
      } catch {
        // Isolate subscriber errors
      }
    }
  }

  function applyYawOffsetToEnu(qEnu, yawOffsetDeg) {
    const offset = toFiniteNumberOrNull(yawOffsetDeg);
    if (offset === null || Math.abs(offset) <= 1e-6) return { ...qEnu };
    const qYaw = quatZ(-offset * DEG2RAD);
    const out = mulQuatTuple(qYaw, [qEnu.x, qEnu.y, qEnu.z, qEnu.w]);
    return writeQuat(out[0], out[1], out[2], out[3]);
  }

  function applyDeclinationOnlyToEnu(qEnu) {
    return applyYawOffsetToEnu(qEnu, declinationDeg);
  }

  function applyHeadingAdjustmentsToEnu(qEnu) {
    const totalOffset = wrapSigned180(declinationDeg + manualHeadingOffsetDeg);
    return applyYawOffsetToEnu(qEnu, totalOffset);
  }

  function stepOrientation(dtSec = 1 / 60) {
    const dtRaw = toFiniteNumberOrNull(dtSec);
    const dt = clamp(dtRaw !== null && dtRaw > 0 ? dtRaw : 1 / 60, 0.001, 0.1);
    const dot = clamp(
      Math.abs(qSmooth.x * qTarget.x + qSmooth.y * qTarget.y + qSmooth.z * qTarget.z + qSmooth.w * qTarget.w),
      0,
      1
    );
    const angleRad = 2.0 * Math.acos(dot);
    // Adaptive anti-jitter: gentle filter when steady (< 0.85°), crisp response on fast pan (> 4.5°)
    const motionFactor = clamp((angleRad - 0.015) / 0.065, 0, 1);
    const perFrameAlpha = smoothBaseAlpha + motionFactor * (smoothFastAlpha - smoothBaseAlpha);
    const timeAdjustedAlpha = 1.0 - Math.pow(1.0 - perFrameAlpha, dt * 60.0);

    qSmooth = slerpQuaternion(qSmooth, qTarget, timeAdjustedAlpha);
    return buildOrientationState();
  }

  function ingestHardwareQuaternion(qEnuRaw, sourceName, accuracyDeg = null) {
    if (disposed) return;
    const wasFirstLive = !hasLiveSensor;
    hasLiveSensor = true;
    orientationSource = sourceName;
    const accVal = toFiniteNumberOrNull(accuracyDeg);
    if (accVal !== null) {
      compassAccuracyDeg = accVal;
    }
    lastOrientationTs = Date.now();
    qHardwareRaw = normalizeQuaternion(qEnuRaw);
    qHardware = applyHeadingAdjustmentsToEnu(qHardwareRaw);

    if (useSimulatedAim) return;

    qTarget = { ...qHardware };
    if (wasFirstLive) {
      qSmooth = { ...qTarget };
      notifyOrientation();
    } else if (rafId == null) {
      stepOrientation(1 / 60);
      notifyOrientation();
    }
  }

  function onDeviceOrientationAbsolute(e) {
    if (!e || e.alpha == null || e.beta == null || e.gamma == null) return;
    lastAbsoluteTs = Date.now();
    const acc =
      typeof e.webkitCompassAccuracy === "number" && Number.isFinite(e.webkitCompassAccuracy) && e.webkitCompassAccuracy >= 0
        ? e.webkitCompassAccuracy
        : null;
    const q = w3cEulerToEnuQuaternion(e.alpha, e.beta, e.gamma, screenAngleDeg);
    ingestHardwareQuaternion(q, "deviceorientationabsolute", acc);
  }

  function onDeviceOrientation(e) {
    if (!e || e.alpha == null || e.beta == null || e.gamma == null) return;
    const now = Date.now();

    // Yield to true absolute stream if active recently
    if (e.absolute !== true && lastAbsoluteTs > 0 && now - lastAbsoluteTs < 1500) {
      return;
    }

    if (e.absolute === true) {
      lastAbsoluteTs = now;
      const q = w3cEulerToEnuQuaternion(e.alpha, e.beta, e.gamma, screenAngleDeg);
      ingestHardwareQuaternion(q, "deviceorientationabsolute", null);
      return;
    }

    // iOS Safari: anchor relative gyro `alpha` seamlessly to `webkitCompassHeading`
    const hasCompass = typeof e.webkitCompassHeading === "number" && Number.isFinite(e.webkitCompassHeading) && e.webkitCompassHeading >= 0;
    const qUnanchored = w3cEulerToEnuQuaternion(e.alpha, e.beta, e.gamma, screenAngleDeg);

    if (hasCompass) {
      // Ignore negative iOS compass accuracy sentinels (-1 = uncalibrated/invalid)
      const acc =
        typeof e.webkitCompassAccuracy === "number" && Number.isFinite(e.webkitCompassAccuracy) && e.webkitCompassAccuracy >= 0
          ? e.webkitCompassAccuracy
          : null;
      // Compute un-anchored heading in raw portrait device frame to keep screen-angle decoupling exact
      const qDev = screenAngleDeg === 0 ? qUnanchored : w3cEulerToEnuQuaternion(e.alpha, e.beta, e.gamma, 0);
      const devSight = extractSightFromQuaternion(qDev);
      const targetOffsetDeg = wrapSigned180(devSight.headingDeg - e.webkitCompassHeading);

      if (iosYawOffsetDeg == null) {
        iosYawOffsetDeg = targetOffsetDeg;
      } else {
        const err = wrapSigned180(targetOffsetDeg - iosYawOffsetDeg);
        const gain = Math.abs(err) > 35 ? 0.18 : (acc != null && acc > 25 ? 0.015 : 0.045);
        iosYawOffsetDeg = wrapSigned180(iosYawOffsetDeg + err * gain);
      }

      const qYaw = quatZ(iosYawOffsetDeg * DEG2RAD);
      const anchored = mulQuatTuple(qYaw, [qUnanchored.x, qUnanchored.y, qUnanchored.z, qUnanchored.w]);
      ingestHardwareQuaternion(
        { x: anchored[0], y: anchored[1], z: anchored[2], w: anchored[3] },
        "webkit_compass",
        acc
      );
      return;
    }

    ingestHardwareQuaternion(qUnanchored, "deviceorientation", null);
  }

  function onScreenOrientationChange() {
    screenAngleDeg = readScreenOrientationDeg();
  }

  function startRafLoop() {
    if (typeof requestAnimationFrame !== "function" || rafId != null) return;
    lastRafTs = typeof performance !== "undefined" ? performance.now() : Date.now();
    const tick = (now) => {
      if (disposed || !orientationActive) {
        rafId = null;
        return;
      }
      const dtSec = (now - lastRafTs) * 0.001;
      lastRafTs = now;
      if (!useSimulatedAim && hasLiveSensor) {
        stepOrientation(dtSec);
        notifyOrientation();
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
  }

  function stopRafLoop() {
    if (rafId != null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(rafId);
    }
    rafId = null;
  }

  // -------------------------------------------------------------------------
  // 1. GPS / Geolocation
  // -------------------------------------------------------------------------

  async function requestGpsLocation() {
    const capGeo = getCapacitorPlugins()?.Geolocation;
    const geoOpts = { enableHighAccuracy: true, timeout: 12000, maximumAge: 15000 };
    let coords = null;
    let source = "web";

    if (capGeo && typeof capGeo.getCurrentPosition === "function") {
      try {
        if (typeof capGeo.checkPermissions === "function" && typeof capGeo.requestPermissions === "function") {
          const perm = await capGeo.checkPermissions();
          if (perm?.location !== "granted" && perm?.coarseLocation !== "granted") {
            await capGeo.requestPermissions();
          }
        }
        const pos = await capGeo.getCurrentPosition(geoOpts);
        coords = pos?.coords || pos;
        source = "capacitor";
      } catch (err) {
        const msg = err?.message || "Capacitor location permission denied or unavailable.";
        const code = /denied|permission/i.test(msg) ? "PERMISSION_DENIED" : "POSITION_UNAVAILABLE";
        throw makeSensorError(code, msg);
      }
    } else if (typeof navigator !== "undefined" && navigator.geolocation?.getCurrentPosition) {
      coords = await new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(
          (pos) => resolve(pos.coords),
          (err) => {
            const codeMap = {
              1: "PERMISSION_DENIED",
              2: "POSITION_UNAVAILABLE",
              3: "TIMEOUT",
            };
            reject(makeSensorError(codeMap[err?.code] || "POSITION_UNAVAILABLE", err?.message || "Location request failed."));
          },
          geoOpts
        );
      });
    } else {
      throw makeSensorError("UNAVAILABLE", "Geolocation API is not available on this device.");
    }

    const latDeg = toFiniteNumberOrNull(coords?.latitude);
    const lonDeg = toFiniteNumberOrNull(coords?.longitude);
    if (latDeg === null || lonDeg === null) {
      throw makeSensorError("POSITION_UNAVAILABLE", "Received invalid GPS coordinates.");
    }
    const accuracyM = toFiniteNumberOrNull(coords?.accuracy);

    const place = reverseNearestCityLabel(latDeg, lonDeg, getDateStr());
    return {
      latDeg,
      lonDeg,
      accuracyM,
      label: place.label,
      shortLabel: place.shortLabel,
      tzOffsetStr: place.tzOffsetStr,
      tzLabel: place.tzLabel,
      nearestCity: place.nearestCity,
      distanceKm: place.distanceKm,
      source,
    };
  }

  // -------------------------------------------------------------------------
  // 2. Orientation / Compass / Gyro + Simulated Desktop Aim
  // -------------------------------------------------------------------------

  async function requestOrientationPermission() {
    const plugins = getCapacitorPlugins();
    const nativeMotion = plugins?.HeavensMotion || plugins?.Motion;
    if (nativeMotion) {
      if (typeof nativeMotion.requestPermission === "function") {
        try {
          const res = await nativeMotion.requestPermission();
          const status = typeof res === "string" ? res : (res?.status || (res?.granted ? "granted" : "denied"));
          orientationPermissionState = status === "granted" ? "granted" : status || "denied";
          return {
            granted: status === "granted",
            status,
            state: orientationPermissionState,
            source: "capacitor",
          };
        } catch {
          orientationPermissionState = "denied";
          return { granted: false, status: "denied", state: "denied", source: "capacitor" };
        }
      }
      orientationPermissionState = "granted";
      return { granted: true, status: "granted", state: "granted", source: "capacitor" };
    }

    if (
      typeof DeviceOrientationEvent !== "undefined" &&
      typeof DeviceOrientationEvent.requestPermission === "function"
    ) {
      try {
        const status = await DeviceOrientationEvent.requestPermission();
        orientationPermissionState = status === "granted" ? "granted" : (status || "denied");
        return {
          granted: status === "granted",
          status: orientationPermissionState,
          state: orientationPermissionState,
          source: "ios_web",
        };
      } catch {
        orientationPermissionState = "denied";
        return { granted: false, status: "denied", state: "denied", source: "ios_web" };
      }
    }

    orientationPermissionState = "granted";
    return { granted: true, status: "granted", state: "granted", source: "web" };
  }

  async function attachCapacitorMotion(gen) {
    const plugins = getCapacitorPlugins();
    const customMotion = plugins?.HeavensMotion;
    const capMotion = plugins?.Motion;

    const handleNativeEvent = (ev) => {
      if (disposed || gen !== orientationGen || !ev) return;
      if (ev.quaternion || ev.qx != null || ev.x != null) {
        const q = ev.quaternion
          ? readQuat(ev.quaternion)
          : [
              toFiniteNumberOrNull(ev.qx ?? ev.x) ?? 0,
              toFiniteNumberOrNull(ev.qy ?? ev.y) ?? 0,
              toFiniteNumberOrNull(ev.qz ?? ev.z) ?? 0,
              toFiniteNumberOrNull(ev.qw ?? ev.w) ?? 1,
            ];
        ingestHardwareQuaternion({ x: q[0], y: q[1], z: q[2], w: q[3] }, "capacitor_motion", ev.accuracyDeg ?? null);
      } else if (ev.alpha != null && ev.beta != null && ev.gamma != null) {
        const q = w3cEulerToEnuQuaternion(ev.alpha, ev.beta, ev.gamma, screenAngleDeg);
        ingestHardwareQuaternion(q, "capacitor_motion", ev.accuracyDeg ?? null);
      }
    };

    const targetPlugin = customMotion || capMotion;
    if (!targetPlugin || typeof targetPlugin.addListener !== "function") return;

    try {
      if (typeof targetPlugin.startDeviceMotion === "function") {
        await targetPlugin.startDeviceMotion();
      }
      const eventName = customMotion ? "deviceMotion" : "orientation";
      const handle = await targetPlugin.addListener(eventName, handleNativeEvent);
      if (disposed || gen !== orientationGen) {
        handle?.remove?.();
        return;
      }
      if (handle) capMotionHandles.push(handle);
    } catch {
      // Fall back cleanly to W3C DeviceOrientation listeners
    }
  }

  function startOrientation() {
    if (disposed) return false;

    if (options.useSimulatedAim !== true) {
      useSimulatedAim = false;
      simAim.headingOverrideDeg = null;
      if (hasLiveSensor) {
        qHardware = applyHeadingAdjustmentsToEnu(qHardwareRaw);
        qTarget = { ...qHardware };
        qSmooth = { ...qTarget };
      }
    }

    if (orientationActive) {
      notifyOrientation();
      return true;
    }

    orientationActive = true;
    orientationGen += 1;
    const gen = orientationGen;

    if (typeof window !== "undefined" && !webListenersAttached) {
      window.addEventListener("deviceorientationabsolute", onDeviceOrientationAbsolute, true);
      window.addEventListener("deviceorientation", onDeviceOrientation, true);
      window.addEventListener("orientationchange", onScreenOrientationChange, false);
      if (typeof screen !== "undefined" && screen.orientation?.addEventListener) {
        screen.orientation.addEventListener("change", onScreenOrientationChange);
      }
      webListenersAttached = true;
    }

    attachCapacitorMotion(gen);
    startRafLoop();
    notifyOrientation();
    return true;
  }

  function stopOrientation() {
    orientationGen += 1;
    orientationActive = false;
    iosYawOffsetDeg = null;
    stopRafLoop();

    if (typeof window !== "undefined" && webListenersAttached) {
      window.removeEventListener("deviceorientationabsolute", onDeviceOrientationAbsolute, true);
      window.removeEventListener("deviceorientation", onDeviceOrientation, true);
      window.removeEventListener("orientationchange", onScreenOrientationChange, false);
      if (typeof screen !== "undefined" && screen.orientation?.removeEventListener) {
        screen.orientation.removeEventListener("change", onScreenOrientationChange);
      }
      webListenersAttached = false;
    }

    const plugins = getCapacitorPlugins();
    const customMotion = plugins?.HeavensMotion;
    if (typeof customMotion?.stopDeviceMotion === "function") {
      try {
        Promise.resolve(customMotion.stopDeviceMotion()).catch(() => {});
      } catch {
        // Ignore
      }
    }

    const handles = capMotionHandles.splice(0, capMotionHandles.length);
    for (const h of handles) {
      try {
        Promise.resolve(h).then((resolved) => resolved?.remove?.()).catch(() => {});
      } catch {
        // Ignore
      }
    }
  }

  function setDeclinationDeg(deg) {
    const parsed = toFiniteNumberOrNull(deg);
    if (parsed !== null) {
      declinationDeg = parsed;
    }
    if (hasLiveSensor && !useSimulatedAim) {
      qHardware = applyHeadingAdjustmentsToEnu(qHardwareRaw);
      qTarget = { ...qHardware };
      qSmooth = { ...qTarget };
      notifyOrientation();
    }
    return declinationDeg;
  }

  function setManualHeadingOffsetDeg(deg) {
    const parsed = toFiniteNumberOrNull(deg);
    if (parsed === null) return manualHeadingOffsetDeg;
    manualHeadingOffsetDeg = wrapSigned180(parsed);
    hasManualLock = true;
    persistManualOffset(manualHeadingOffsetDeg);
    if (hasLiveSensor && !useSimulatedAim) {
      qHardware = applyHeadingAdjustmentsToEnu(qHardwareRaw);
      qTarget = { ...qHardware };
      qSmooth = { ...qTarget };
    }
    notifyOrientation();
    return manualHeadingOffsetDeg;
  }

  function calibrateToCardinal(targetCardinalDeg = 180) {
    const parsedTarget = toFiniteNumberOrNull(targetCardinalDeg);
    const target = mod360(parsedTarget !== null ? parsedTarget : 180);

    if (hasLiveSensor && !useSimulatedAim) {
      const qBase = applyDeclinationOnlyToEnu(qHardwareRaw);
      const baseSight = extractSightFromQuaternion(qBase);
      const offsetDeg = wrapSigned180(target - baseSight.headingDeg);
      manualHeadingOffsetDeg = offsetDeg;
      hasManualLock = true;
      persistManualOffset(manualHeadingOffsetDeg);
      qHardware = applyHeadingAdjustmentsToEnu(qHardwareRaw);
      qTarget = { ...qHardware };
      qSmooth = { ...qTarget };
      notifyOrientation();
      const calibratedHeadingDeg = buildOrientationState().headingDeg;
      return {
        offsetDeg,
        calibratedHeadingDeg,
        targetCardinalDeg: target,
        hasManualLock: true,
      };
    }

    // Pre-sensor / simulated mode: compute real angular delta from current aim/heading,
    // persist manualHeadingOffsetDeg, update simAim to target, and NEVER set
    // `useSimulatedAim = true` so future live hardware sensor events take over seamlessly.
    const curHeading =
      toFiniteNumberOrNull(simAim.headingOverrideDeg) ??
      toFiniteNumberOrNull(simAim.azDeg) ??
      180;
    const deltaDeg = wrapSigned180(target - curHeading);
    manualHeadingOffsetDeg = deltaDeg;
    hasManualLock = true;
    persistManualOffset(manualHeadingOffsetDeg);

    const curAlt = toFiniteNumberOrNull(simAim.altDeg);
    const safeAlt = curAlt !== null ? curAlt : 35;
    const curRoll = toFiniteNumberOrNull(simAim.rollDeg);
    const safeRoll = curRoll !== null ? curRoll : 0;

    simAim.azDeg = target;
    simAim.altDeg = clamp(safeAlt, -90, 90);
    simAim.rollDeg = wrapSigned180(safeRoll);
    simAim.headingOverrideDeg = target;

    qSim = aimToEnuQuaternion(simAim.azDeg, simAim.altDeg, simAim.rollDeg);
    qTarget = { ...qSim };
    qSmooth = { ...qSim };
    lastOrientationTs = Date.now();
    notifyOrientation();

    return {
      offsetDeg: manualHeadingOffsetDeg,
      calibratedHeadingDeg: target,
      targetCardinalDeg: target,
      hasManualLock: true,
    };
  }

  function clearManualHeadingOffset() {
    manualHeadingOffsetDeg = 0;
    hasManualLock = false;
    removePersistedManualOffset();
    if (hasLiveSensor && !useSimulatedAim) {
      qHardware = applyHeadingAdjustmentsToEnu(qHardwareRaw);
      qTarget = { ...qHardware };
      qSmooth = { ...qTarget };
    }
    notifyOrientation();
    return getCalibrationState();
  }

  function setSimulatedAim({ azDeg, altDeg, rollDeg = 0, headingDeg = null } = {}) {
    const azVal = toFiniteNumberOrNull(azDeg);
    if (azVal !== null) {
      simAim.azDeg = mod360(azVal);
    }
    const altVal = toFiniteNumberOrNull(altDeg);
    if (altVal !== null) {
      simAim.altDeg = clamp(altVal, -90, 90);
    }
    const rollVal = toFiniteNumberOrNull(rollDeg);
    if (rollVal !== null) {
      simAim.rollDeg = wrapSigned180(rollVal);
    }
    const headVal = toFiniteNumberOrNull(headingDeg);
    simAim.headingOverrideDeg = headVal !== null ? mod360(headVal) : null;
    useSimulatedAim = true;
    qSim = aimToEnuQuaternion(simAim.azDeg, simAim.altDeg, simAim.rollDeg);
    qTarget = { ...qSim };
    qSmooth = { ...qSim };
    lastOrientationTs = Date.now();
    notifyOrientation();
    return buildOrientationState();
  }

  function nudgeSimulatedAim(dAzDeg = 0, dAltDeg = 0, dRollDeg = 0) {
    const dAz = toFiniteNumberOrNull(dAzDeg);
    const dAlt = toFiniteNumberOrNull(dAltDeg);
    const dRoll = toFiniteNumberOrNull(dRollDeg);
    const azStep = dAz !== null ? dAz : 0;
    const altStep = dAlt !== null ? dAlt : 0;
    const rollStep = dRoll !== null ? dRoll : 0;
    return setSimulatedAim({
      azDeg: simAim.azDeg + azStep,
      altDeg: clamp(simAim.altDeg + altStep, -89.9, 89.9),
      rollDeg: simAim.rollDeg + rollStep,
      headingDeg:
        simAim.headingOverrideDeg != null
          ? mod360(simAim.headingOverrideDeg + azStep)
          : null,
    });
  }

  function setUseSimulatedAim(flag) {
    useSimulatedAim = Boolean(flag);
    qTarget = useSimulatedAim || !hasLiveSensor ? { ...qSim } : { ...qHardware };
    qSmooth = { ...qTarget };
    notifyOrientation();
    return useSimulatedAim;
  }

  function onOrientation(cb) {
    if (typeof cb !== "function") return () => {};
    orientationListeners.add(cb);
    return () => orientationListeners.delete(cb);
  }

  // -------------------------------------------------------------------------
  // 3. Haptics (Capacitor Haptics + Silent Web No-Op)
  // -------------------------------------------------------------------------

  function triggerHaptic(kind = "tick") {
    if (disposed || !hapticsEnabled) return false;
    const haptics = getCapacitorPlugins()?.Haptics;
    if (!haptics) return false;

    const k = Object.hasOwn(hapticCooldownMs, kind) ? kind : "tick";
    const now = Date.now();
    if (now - lastHapticAt[k] < hapticCooldownMs[k]) return false;
    lastHapticAt[k] = now;

    try {
      let res;
      if (k === "tick") {
        if (typeof haptics.selectionChanged === "function") {
          res = haptics.selectionChanged();
        } else if (typeof haptics.impact === "function") {
          res = haptics.impact({ style: "LIGHT" });
        }
      } else if (k === "lock") {
        if (typeof haptics.impact === "function") {
          res = haptics.impact({ style: "MEDIUM" });
        }
      } else if (k === "mode") {
        if (typeof haptics.impact === "function") {
          res = haptics.impact({ style: "LIGHT" });
        }
      } else if (k === "horizon") {
        if (typeof haptics.impact === "function") {
          res = haptics.impact({ style: "HEAVY" });
        }
      }
      if (res && typeof res.catch === "function") {
        res.catch(() => {});
      }
      return true;
    } catch {
      return false;
    }
  }

  // -------------------------------------------------------------------------
  // 4. Camera AR Underlay
  // -------------------------------------------------------------------------

  function notifyCamera() {
    if (typeof options.onCameraChange === "function") {
      try {
        options.onCameraChange({ ...cameraState });
      } catch {
        // Ignore
      }
    }
  }

  function stopCamera() {
    cameraPendingGen += 1;
    if (activeStream) {
      try {
        activeStream.getTracks().forEach((t) => t.stop());
      } catch {
        // Ignore
      }
      activeStream = null;
    }
    if (attachedVideoEl) {
      try {
        attachedVideoEl.pause?.();
        attachedVideoEl.srcObject = null;
      } catch {
        // Ignore
      }
      attachedVideoEl = null;
    }
    cameraState = {
      active: false,
      status: "idle",
      error: null,
      width: 0,
      height: 0,
      facingMode: "environment",
    };
    notifyCamera();
    return { ...cameraState };
  }

  async function startCamera(videoEl = null) {
    if (disposed) {
      return { ...cameraState, active: false, status: "unavailable" };
    }

    stopCamera();
    const gen = cameraPendingGen;

    const getUserMedia = typeof navigator !== "undefined"
      ? navigator.mediaDevices?.getUserMedia?.bind(navigator.mediaDevices)
      : null;

    if (typeof getUserMedia !== "function") {
      cameraState = {
        active: false,
        status: "unavailable",
        error: "Camera getUserMedia API is unavailable.",
        width: 0,
        height: 0,
        facingMode: "environment",
      };
      notifyCamera();
      return { ...cameraState };
    }

    cameraState = {
      active: false,
      status: "requesting",
      error: null,
      width: 0,
      height: 0,
      facingMode: "environment",
    };
    notifyCamera();

    try {
      const stream = await getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });

      if (disposed || gen !== cameraPendingGen) {
        stream.getTracks().forEach((t) => t.stop());
        return { ...cameraState };
      }

      activeStream = stream;
      attachedVideoEl = videoEl || null;
      const track = stream.getVideoTracks?.()[0];
      const settings = track?.getSettings?.() || {};

      if (videoEl) {
        videoEl.playsInline = true;
        videoEl.muted = true;
        videoEl.setAttribute?.("playsinline", "");
        videoEl.setAttribute?.("muted", "");
        videoEl.srcObject = stream;
        if (typeof videoEl.play === "function") {
          await videoEl.play().catch(() => {});
        }
      }

      cameraState = {
        active: true,
        status: "active",
        error: null,
        width: toFiniteNumberOrNull(settings.width) ?? toFiniteNumberOrNull(videoEl?.videoWidth) ?? 0,
        height: toFiniteNumberOrNull(settings.height) ?? toFiniteNumberOrNull(videoEl?.videoHeight) ?? 0,
        facingMode: settings.facingMode || "environment",
      };
      notifyCamera();
      return { ...cameraState };
    } catch (err) {
      const name = err?.name || "";
      const denied = name === "NotAllowedError" || name === "PermissionDeniedError" || /denied|permission/i.test(err?.message || "");
      const status = denied ? "denied" : name === "NotFoundError" ? "unavailable" : "error";
      cameraState = {
        active: false,
        status,
        error: err?.message || "Camera access failed.",
        width: 0,
        height: 0,
        facingMode: "environment",
      };
      notifyCamera();
      return { ...cameraState };
    }
  }

  // -------------------------------------------------------------------------
  // 5. Lifecycle
  // -------------------------------------------------------------------------

  function dispose() {
    if (disposed) return;
    disposed = true;
    stopOrientation();
    stopCamera();
    orientationListeners.clear();
  }

  return {
    requestGpsLocation,
    requestOrientationPermission,
    startOrientation,
    stopOrientation,
    setDeclinationDeg,
    getDeclinationDeg: () => declinationDeg,
    setManualHeadingOffsetDeg,
    getManualHeadingOffsetDeg: () => manualHeadingOffsetDeg,
    calibrateToCardinal,
    clearManualHeadingOffset,
    getCalibrationState,
    setSimulatedAim,
    setManualOrientation: ({ azDeg, altDeg, headingDeg, rollDeg = 0 } = {}) => {
      const headVal = toFiniteNumberOrNull(headingDeg);
      return setSimulatedAim({
        azDeg: azDeg ?? headingDeg,
        altDeg,
        rollDeg,
        headingDeg: headVal !== null ? mod360(headVal) : null,
      });
    },
    nudgeSimulatedAim,
    setUseSimulatedAim,
    stepOrientation,
    getOrientationState: buildOrientationState,
    onOrientation,
    triggerHaptic,
    setHapticsEnabled: (flag) => {
      hapticsEnabled = Boolean(flag);
      return hapticsEnabled;
    },
    isHapticsEnabled: () => hapticsEnabled,
    startCamera,
    stopCamera,
    getCameraState: () => ({ ...cameraState }),
    dispose,
  };
}
