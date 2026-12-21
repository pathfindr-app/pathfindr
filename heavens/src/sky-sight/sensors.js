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
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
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

  const poleAzDeg =
    sightEnu[2] >= 0
      ? mod360(Math.atan2(-upEnu[0], -upEnu[1]) * RAD2DEG)
      : mod360(Math.atan2(upEnu[0], upEnu[1]) * RAD2DEG);

  if (sHoriz >= 1e-6) {
    const rawAzDeg = mod360(Math.atan2(sightEnu[0], sightEnu[1]) * RAD2DEG);
    // Zero-roll horizontal right (+X_cam at roll=0) and vertical-plane up (+Y_cam at roll=0)
    const r0x = sightEnu[1] / sHoriz;
    const r0y = -sightEnu[0] / sHoriz;
    const u0x = r0y * sightEnu[2];
    const u0y = -r0x * sightEnu[2];
    const u0z = r0x * sightEnu[1] - r0y * sightEnu[0];

    const dotRight = upEnu[0] * r0x + upEnu[1] * r0y;
    const dotUp = upEnu[0] * u0x + upEnu[1] * u0y + upEnu[2] * u0z;
    const rawRollDeg = Math.atan2(dotRight, dotUp) * RAD2DEG;

    // C¹ smoothstep transition into the zenith/nadir pole gauge (|alt| > 85°, sHoriz < 0.0872)
    // so pitch smoothly traversing +89.9° -> +90.0° has zero roll/azimuth snap discontinuity.
    if (sHoriz < 0.0872 && uHoriz >= 1e-6) {
      const tPole = clamp((0.0872 - sHoriz) / 0.0872, 0, 1);
      const wPole = tPole * tPole * (3 - 2 * tPole);
      azDeg = mod360(rawAzDeg + wPole * wrapSigned180(poleAzDeg - rawAzDeg));
      rollDeg = rawRollDeg * (1 - wPole);
    } else {
      azDeg = rawAzDeg;
      rollDeg = rawRollDeg;
    }
  } else {
    // Exact Zenith / Nadir pole gauge (continuous limit of the smoothstep above)
    azDeg = poleAzDeg;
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
  const isFlatHold = screenNormalZ >= Math.SQRT1_2;

  return {
    sightEnu,
    upEnu,
    rightEnu,
    azDeg,
    altDeg,
    headingDeg,
    rollDeg,
    screenNormalZ,
    isFlatHold,
  };
}

// ---------------------------------------------------------------------------
// Offline World Magnetic Model (NOAA / BGS WMM-2025, Epoch 2025.0, N = 12)
// ---------------------------------------------------------------------------
// Official WMM-2025 spherical harmonic Gauss coefficients [n, m, g_nm, h_nm, dg_nm, dh_nm]
// in nT and nT/yr (released 11/13/2024, valid 2025.0-2030.0). Full degree/order 12
// (90 Gauss coefficient rows) achieves < 0.01 deg worldwide declination accuracy vs
// NOAA NCEI with zero network calls.

const WMM2025_EPOCH = 2025.0;
const WMM2025_MAX_YEAR = 2030.0;
const WMM2025_MAX_N = 12;
const WMM2025_COEFFS = Object.freeze([
  [1, 0, -29351.8, 0.0, 12.0, 0.0],
  [1, 1, -1410.8, 4545.4, 9.7, -21.5],
  [2, 0, -2556.6, 0.0, -11.6, 0.0],
  [2, 1, 2951.1, -3133.6, -5.2, -27.7],
  [2, 2, 1649.3, -815.1, -8.0, -12.1],
  [3, 0, 1361.0, 0.0, -1.3, 0.0],
  [3, 1, -2404.1, -56.6, -4.2, 4.0],
  [3, 2, 1243.8, 237.5, 0.4, -0.3],
  [3, 3, 453.6, -549.5, -15.6, -4.1],
  [4, 0, 895.0, 0.0, -1.6, 0.0],
  [4, 1, 799.5, 278.6, -2.4, -1.1],
  [4, 2, 55.7, -133.9, -6.0, 4.1],
  [4, 3, -281.1, 212.0, 5.6, 1.6],
  [4, 4, 12.1, -375.6, -7.0, -4.4],
  [5, 0, -233.2, 0.0, 0.6, 0.0],
  [5, 1, 368.9, 45.4, 1.4, -0.5],
  [5, 2, 187.2, 220.2, 0.0, 2.2],
  [5, 3, -138.7, -122.9, 0.6, 0.4],
  [5, 4, -142.0, 43.0, 2.2, 1.7],
  [5, 5, 20.9, 106.1, 0.9, 1.9],
  [6, 0, 64.4, 0.0, -0.2, 0.0],
  [6, 1, 63.8, -18.4, -0.4, 0.3],
  [6, 2, 76.9, 16.8, 0.9, -1.6],
  [6, 3, -115.7, 48.8, 1.2, -0.4],
  [6, 4, -40.9, -59.8, -0.9, 0.9],
  [6, 5, 14.9, 10.9, 0.3, 0.7],
  [6, 6, -60.7, 72.7, 0.9, 0.9],
  [7, 0, 79.5, 0.0, 0.0, 0.0],
  [7, 1, -77.0, -48.9, -0.1, 0.6],
  [7, 2, -8.8, -14.4, -0.1, 0.5],
  [7, 3, 59.3, -1.0, 0.5, -0.8],
  [7, 4, 15.8, 23.4, -0.1, 0.0],
  [7, 5, 2.5, -7.4, -0.8, -1.0],
  [7, 6, -11.1, -25.1, -0.8, 0.6],
  [7, 7, 14.2, -2.3, 0.8, -0.2],
  [8, 0, 23.2, 0.0, -0.1, 0.0],
  [8, 1, 10.8, 7.1, 0.2, -0.2],
  [8, 2, -17.5, -12.6, 0.0, 0.5],
  [8, 3, 2.0, 11.4, 0.5, -0.4],
  [8, 4, -21.7, -9.7, -0.1, 0.4],
  [8, 5, 16.9, 12.7, 0.3, -0.5],
  [8, 6, 15.0, 0.7, 0.2, -0.6],
  [8, 7, -16.8, -5.2, 0.0, 0.3],
  [8, 8, 0.9, 3.9, 0.2, 0.2],
  [9, 0, 4.6, 0.0, 0.0, 0.0],
  [9, 1, 7.8, -24.8, -0.1, -0.3],
  [9, 2, 3.0, 12.2, 0.1, 0.3],
  [9, 3, -0.2, 8.3, 0.3, -0.3],
  [9, 4, -2.5, -3.3, -0.3, 0.3],
  [9, 5, -13.1, -5.2, 0.0, 0.2],
  [9, 6, 2.4, 7.2, 0.3, -0.1],
  [9, 7, 8.6, -0.6, -0.1, -0.2],
  [9, 8, -8.7, 0.8, 0.1, 0.4],
  [9, 9, -12.9, 10.0, -0.1, 0.1],
  [10, 0, -1.3, 0.0, 0.1, 0.0],
  [10, 1, -6.4, 3.3, 0.0, 0.0],
  [10, 2, 0.2, 0.0, 0.1, 0.0],
  [10, 3, 2.0, 2.4, 0.1, -0.2],
  [10, 4, -1.0, 5.3, 0.0, 0.1],
  [10, 5, -0.6, -9.1, -0.3, -0.1],
  [10, 6, -0.9, 0.4, 0.0, 0.1],
  [10, 7, 1.5, -4.2, -0.1, 0.0],
  [10, 8, 0.9, -3.8, -0.1, -0.1],
  [10, 9, -2.7, 0.9, 0.0, 0.2],
  [10, 10, -3.9, -9.1, 0.0, 0.0],
  [11, 0, 2.9, 0.0, 0.0, 0.0],
  [11, 1, -1.5, 0.0, 0.0, 0.0],
  [11, 2, -2.5, 2.9, 0.0, 0.1],
  [11, 3, 2.4, -0.6, 0.0, 0.0],
  [11, 4, -0.6, 0.2, 0.0, 0.1],
  [11, 5, -0.1, 0.5, -0.1, 0.0],
  [11, 6, -0.6, -0.3, 0.0, 0.0],
  [11, 7, -0.1, -1.2, 0.0, 0.1],
  [11, 8, 1.1, -1.7, -0.1, 0.0],
  [11, 9, -1.0, -2.9, -0.1, 0.0],
  [11, 10, -0.2, -1.8, -0.1, 0.0],
  [11, 11, 2.6, -2.3, -0.1, 0.0],
  [12, 0, -2.0, 0.0, 0.0, 0.0],
  [12, 1, -0.2, -1.3, 0.0, 0.0],
  [12, 2, 0.3, 0.7, 0.0, 0.0],
  [12, 3, 1.2, 1.0, 0.0, -0.1],
  [12, 4, -1.3, -1.4, 0.0, 0.1],
  [12, 5, 0.6, 0.0, 0.0, 0.0],
  [12, 6, 0.6, 0.6, 0.1, 0.0],
  [12, 7, 0.5, -0.1, 0.0, 0.0],
  [12, 8, -0.1, 0.8, 0.0, 0.0],
  [12, 9, -0.4, 0.1, 0.0, 0.0],
  [12, 10, -0.2, -1.0, -0.1, 0.0],
  [12, 11, -1.3, 0.1, 0.0, 0.0],
  [12, 12, -0.7, 0.2, -0.1, -0.1],
]);

function dateToUtcDecimalYear(date = new Date()) {
  const y0 = date.getUTCFullYear();
  const startMs = Date.UTC(y0, 0, 1);
  const endMs = Date.UTC(y0 + 1, 0, 1);
  return y0 + (date.getTime() - startMs) / (endMs - startMs);
}

/**
 * Compute offline geomagnetic declination in degrees (East positive, West negative)
 * using full degree/order 12 NOAA/BGS WMM-2025 spherical harmonic Gauss coefficients
 * (< 0.01 deg worldwide vs NOAA NCEI) on the WGS-84 reference ellipsoid at mean sea level.
 * Defaults `year` to current UTC decimal year and clamps to the WMM-2025 validity
 * window [2025.0, 2030.0]. Returns `null` if `latDeg` or `lonDeg` is non-finite.
 */
export function computeMagneticDeclinationDeg(latDeg, lonDeg, year) {
  const latRaw = toFiniteNumberOrNull(latDeg);
  const lonRaw = toFiniteNumberOrNull(lonDeg);
  if (latRaw === null || lonRaw === null) return null;

  let yr;
  if (year instanceof Date && Number.isFinite(year.getTime())) {
    yr = dateToUtcDecimalYear(year);
  } else {
    const parsedYear = toFiniteNumberOrNull(year);
    yr = parsedYear !== null ? parsedYear : dateToUtcDecimalYear();
  }
  yr = clamp(yr, WMM2025_EPOCH, WMM2025_MAX_YEAR);

  const N = WMM2025_MAX_N;
  const lat = clamp(latRaw, -89.99, 89.99);
  const phi = lat * DEG2RAD;
  const lam = lonRaw * DEG2RAD;
  const dt = yr - WMM2025_EPOCH;

  // WGS-84 geodetic (h = 0 km) -> geocentric spherical coordinates
  const aWgs = 6378.137;
  const bWgs = 6356.7523142;
  const e2 = 1.0 - (bWgs * bWgs) / (aWgs * aWgs);
  const sinPhi = Math.sin(phi);
  const cosPhi = Math.cos(phi);
  const rc = aWgs / Math.sqrt(1.0 - e2 * sinPhi * sinPhi);
  const p = rc * cosPhi;
  const z = rc * (1.0 - e2) * sinPhi;
  const r = Math.hypot(p, z);
  const sinPhiGc = z / r;
  const cosPhiGc = p / r;
  const phiGc = Math.atan2(z, p);

  // Schmidt quasi-normalized associated Legendre functions P[n][m] and dP[n][m]/d(phiGc)
  const P = Array.from({ length: N + 1 }, () => new Float64Array(N + 1));
  const dP = Array.from({ length: N + 1 }, () => new Float64Array(N + 1));
  P[0][0] = 1.0;
  dP[0][0] = 0.0;

  for (let n = 1; n <= N; n++) {
    for (let m = 0; m <= n; m++) {
      if (n === m) {
        if (n === 1) {
          P[1][1] = cosPhiGc;
          dP[1][1] = -sinPhiGc;
        } else {
          const k = Math.sqrt((2 * n - 1) / (2 * n));
          P[n][n] = k * cosPhiGc * P[n - 1][n - 1];
          dP[n][n] = k * (cosPhiGc * dP[n - 1][n - 1] - sinPhiGc * P[n - 1][n - 1]);
        }
      } else {
        const denom = Math.sqrt(n * n - m * m);
        const c1 = (2 * n - 1) / denom;
        const c2 = n - 1 >= m ? Math.sqrt((n - 1) * (n - 1) - m * m) / denom : 0.0;
        const pPrev2 = n - 2 >= m ? P[n - 2][m] : 0.0;
        const dpPrev2 = n - 2 >= m ? dP[n - 2][m] : 0.0;
        P[n][m] = c1 * sinPhiGc * P[n - 1][m] - c2 * pPrev2;
        dP[n][m] = c1 * (cosPhiGc * P[n - 1][m] + sinPhiGc * dP[n - 1][m]) - c2 * dpPrev2;
      }
    }
  }

  const cosM = new Float64Array(N + 1);
  const sinM = new Float64Array(N + 1);
  cosM[0] = 1.0;
  sinM[0] = 0.0;
  for (let m = 1; m <= N; m++) {
    cosM[m] = Math.cos(m * lam);
    sinM[m] = Math.sin(m * lam);
  }

  const aRef = 6371.2;
  const ar = aRef / r;
  const arPow = new Float64Array(N + 3);
  arPow[0] = 1.0;
  for (let k = 1; k <= N + 2; k++) {
    arPow[k] = arPow[k - 1] * ar;
  }

  let xGc = 0.0;
  let yGc = 0.0;
  let zGc = 0.0;
  for (let i = 0; i < WMM2025_COEFFS.length; i++) {
    const [n, m, g0, h0, dg, dh] = WMM2025_COEFFS[i];
    const g = g0 + dt * dg;
    const h = h0 + dt * dh;
    const scale = arPow[n + 2];
    const gCosHSin = g * cosM[m] + h * sinM[m];
    const gSinHCos = g * sinM[m] - h * cosM[m];

    xGc -= scale * gCosHSin * dP[n][m];
    yGc += scale * m * gSinHCos * P[n][m];
    zGc -= scale * (n + 1) * gCosHSin * P[n][m];
  }
  yGc /= cosPhiGc;

  // Rotate geocentric (North, East, Down) -> geodetic (North, East, Down)
  const psi = phiGc - phi;
  const xGd = xGc * Math.cos(psi) - zGc * Math.sin(psi);
  const yGd = yGc;
  const decl = Math.atan2(yGd, xGd) * RAD2DEG;
  return Number.isFinite(decl) ? decl : null;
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
export function reverseNearestCityLabel(latDeg, lonDeg, dateStr = defaultDateStr(), timeStr = "12:00:00") {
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
  const profile = nearestCity ? buildLocationProfile(nearestCity, dateStr, timeStr) : null;
  const tz = resolveTimezoneForDate(
    withinRegion ? nearestCity.ianaTz : null,
    dateStr,
    lon,
    timeStr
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
    isEstimatedTz: Boolean(tz.isEstimatedTz),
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
  const getTimeStr = typeof options.getTimeStr === "function" ? options.getTimeStr : () => "12:00:00";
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
  let hardwareIsTrueNorth = false;
  let orientationSource = "simulated";
  let compassAccuracyDeg = null;
  let lastOrientationTs = 0;
  let lastAbsoluteTs = 0;
  let iosYawOffsetDeg = null;
  let iosYawLockedInCleanBand = false;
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
      declinationDeg,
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
    if (hardwareIsTrueNorth) return { ...qEnu };
    return applyYawOffsetToEnu(qEnu, declinationDeg);
  }

  function applyHeadingAdjustmentsToEnu(qEnu) {
    const effectiveDecl = hardwareIsTrueNorth ? 0 : declinationDeg;
    const totalOffset = wrapSigned180(effectiveDecl + manualHeadingOffsetDeg);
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

  function ingestHardwareQuaternion(qEnuRaw, sourceName, accuracyDeg = null, isTrueNorth = false) {
    if (disposed) return;
    const wasFirstLive = !hasLiveSensor;
    hasLiveSensor = true;
    hardwareIsTrueNorth = Boolean(isTrueNorth);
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
    if (!q) return;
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
      if (!q) return;
      ingestHardwareQuaternion(q, "deviceorientationabsolute", null);
      return;
    }

    // iOS Safari: anchor relative gyro `alpha` seamlessly to `webkitCompassHeading`
    const hasCompass = typeof e.webkitCompassHeading === "number" && Number.isFinite(e.webkitCompassHeading) && e.webkitCompassHeading >= 0;
    const qUnanchored = w3cEulerToEnuQuaternion(e.alpha, e.beta, e.gamma, screenAngleDeg);
    if (!qUnanchored) return;

    if (hasCompass) {
      // Ignore negative iOS compass accuracy sentinels (-1 = uncalibrated/invalid)
      const acc =
        typeof e.webkitCompassAccuracy === "number" && Number.isFinite(e.webkitCompassAccuracy) && e.webkitCompassAccuracy >= 0
          ? e.webkitCompassAccuracy
          : null;
      // Orientation-invariant screen-normal tilt guard derived from physical device frame `qDev`:
      // `tiltFromFlatDeg` is 0 deg flat face-up, 90 deg upright, >90 deg tilted overhead toward stars.
      // Only slew `iosYawOffsetDeg` while face-up (`screenNormalZ > 0`) in the clean non-gimbal-locked
      // band [15 deg, 72 deg] so both portrait and landscape orientations anchor cleanly while upright
      // or overhead sky pointing freezes gyro yaw lock without mid-observation +/-180 deg compass jumps.
      const qDev = screenAngleDeg === 0 ? qUnanchored : w3cEulerToEnuQuaternion(e.alpha, e.beta, e.gamma, 0);
      if (qDev) {
        const devSight = extractSightFromQuaternion(qDev);
        const tiltFromFlatDeg = Math.acos(clamp(devSight.screenNormalZ, -1, 1)) * RAD2DEG;
        const inCleanCompassBand = devSight.screenNormalZ > 0 && tiltFromFlatDeg >= 15 && tiltFromFlatDeg <= 72;

        if (iosYawOffsetDeg == null || inCleanCompassBand) {
          // iOS Safari `webkitCompassHeading` reports magnetic azimuth of the physical portrait +Y_dev axis
          // (falling back to rear sightline only when +Y_dev is nearly vertical during upright portrait cold start).
          // Anchoring `qDev` against physical +Y_dev guarantees 0.00 deg heading error across portrait (0 deg),
          // landscape-left (+90 deg), and landscape-right (-90 / 270 deg) at any tilt angle.
          const devUpHoriz = Math.hypot(devSight.upEnu[0], devSight.upEnu[1]);
          const devCompassAzDeg =
            devUpHoriz >= 0.15
              ? mod360(Math.atan2(devSight.upEnu[0], devSight.upEnu[1]) * RAD2DEG)
              : devSight.headingDeg;
          const targetOffsetDeg = wrapSigned180(devCompassAzDeg - e.webkitCompassHeading);

          if (iosYawOffsetDeg == null) {
            iosYawOffsetDeg = targetOffsetDeg;
            iosYawLockedInCleanBand = inCleanCompassBand;
          } else if (!iosYawLockedInCleanBand) {
            // First clean-band sample after cold-starting at flat or high pitch: lock cleanly
            iosYawOffsetDeg = targetOffsetDeg;
            iosYawLockedInCleanBand = true;
          } else {
            const err = wrapSigned180(targetOffsetDeg - iosYawOffsetDeg);
            const gain = Math.abs(err) > 35 ? 0.18 : (acc != null && acc > 25 ? 0.015 : 0.045);
            iosYawOffsetDeg = wrapSigned180(iosYawOffsetDeg + err * gain);
          }
        }
      }

      const qYaw = quatZ((iosYawOffsetDeg ?? 0) * DEG2RAD);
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

    const place = reverseNearestCityLabel(latDeg, lonDeg, getDateStr(), getTimeStr());
    return {
      latDeg,
      lonDeg,
      accuracyM,
      label: place.label,
      shortLabel: place.shortLabel,
      tzOffsetStr: place.tzOffsetStr,
      tzLabel: place.tzLabel,
      isEstimatedTz: Boolean(place.isEstimatedTz),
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
      const isTrueNorth = ev.isTrueNorth === true || ev.referenceFrame === "true_north";
      if (ev.quaternion || ev.qx != null || ev.x != null) {
        const q = ev.quaternion
          ? readQuat(ev.quaternion)
          : [
              toFiniteNumberOrNull(ev.qx ?? ev.x) ?? 0,
              toFiniteNumberOrNull(ev.qy ?? ev.y) ?? 0,
              toFiniteNumberOrNull(ev.qz ?? ev.z) ?? 0,
              toFiniteNumberOrNull(ev.qw ?? ev.w) ?? 1,
            ];
        ingestHardwareQuaternion({ x: q[0], y: q[1], z: q[2], w: q[3] }, "capacitor_motion", ev.accuracyDeg ?? null, isTrueNorth);
      } else if (ev.alpha != null && ev.beta != null && ev.gamma != null) {
        const q = w3cEulerToEnuQuaternion(ev.alpha, ev.beta, ev.gamma, screenAngleDeg);
        if (q) {
          ingestHardwareQuaternion(q, "capacitor_motion", ev.accuracyDeg ?? null, isTrueNorth);
        }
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
    hasLiveSensor = false;
    hardwareIsTrueNorth = false;
    iosYawOffsetDeg = null;
    iosYawLockedInCleanBand = false;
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

  function evaluateCalibration({
    targetAzDeg,
    targetAltDeg = null,
    targetName = "Target",
    maxAltDiffDeg = 22,
    maxYawJumpDeg = 60,
  } = {}) {
    const parsedAz = toFiniteNumberOrNull(targetAzDeg);
    if (parsedAz === null) {
      return {
        valid: false,
        needsConfirmation: false,
        warnings: [{ code: "INVALID_BEARING", message: "Enter a valid bearing between 0\u00b0 and 360\u00b0." }],
        targetAzDeg: null,
        targetAltDeg: null,
        sightAltDeg: null,
        baseHeadingDeg: null,
        proposedOffsetDeg: null,
      };
    }

    const targetAz = mod360(parsedAz);
    const parsedAlt = toFiniteNumberOrNull(targetAltDeg);
    const liveCompass = hasLiveSensor && !useSimulatedAim;

    let baseHeadingDeg;
    let sightAltDeg;
    if (liveCompass) {
      const qBase = applyDeclinationOnlyToEnu(qHardwareRaw);
      const baseSight = extractSightFromQuaternion(qBase);
      baseHeadingDeg = baseSight.headingDeg;
      sightAltDeg = baseSight.altDeg;
    } else {
      const simOrient = buildOrientationState();
      baseHeadingDeg =
        toFiniteNumberOrNull(simAim.headingOverrideDeg) ??
        toFiniteNumberOrNull(simOrient.headingDeg) ??
        180;
      sightAltDeg = toFiniteNumberOrNull(simOrient.altDeg) ?? simAim.altDeg;
    }

    const proposedOffsetDeg = wrapSigned180(targetAz - baseHeadingDeg);
    const warnings = [];
    const safeName = targetName || "Target";

    // Fail-safe 1: Altitude sanity check for celestial targets (Moon / Planet / Star)
    const altTol = toFiniteNumberOrNull(maxAltDiffDeg) ?? 22;
    if (parsedAlt !== null && sightAltDeg !== null) {
      const altDiffDeg = Math.abs(sightAltDeg - parsedAlt);
      if (altDiffDeg > altTol) {
        const roundedTargetAlt = Math.round(parsedAlt);
        const roundedSightAlt = Math.round(sightAltDeg);
        const capName = safeName.charAt(0).toUpperCase() + safeName.slice(1);
        warnings.push({
          code: "ALTITUDE_MISMATCH",
          altDiffDeg,
          sightAltDeg,
          targetAltDeg: parsedAlt,
          message: `${capName} is at ${roundedTargetAlt}\u00b0 above the horizon, but your phone is aimed at ${roundedSightAlt}\u00b0 \u2014 double-check you\u2019re aiming at ${safeName}.`,
        });
      }
    }

    // Fail-safe 2: Massive yaw-jump sanity check relative to WMM-corrected magnetic north
    const yawTol = toFiniteNumberOrNull(maxYawJumpDeg) ?? 60;
    const acc = toFiniteNumberOrNull(compassAccuracyDeg);
    const compassReliable = liveCompass && (acc === null || acc >= 0);
    if (compassReliable && Math.abs(proposedOffsetDeg) > yawTol) {
      const roundedOffset = Math.round(proposedOffsetDeg);
      const sign = roundedOffset >= 0 ? "+" : "";
      warnings.push({
        code: "LARGE_YAW_JUMP",
        proposedOffsetDeg,
        message: `Large compass offset (${sign}${roundedOffset}\u00b0) detected \u2014 nearby metal/magnets can interfere. Confirm or try again.`,
      });
    }

    return {
      valid: true,
      needsConfirmation: warnings.length > 0,
      warnings,
      targetAzDeg: targetAz,
      targetAltDeg: parsedAlt,
      sightAltDeg,
      baseHeadingDeg,
      proposedOffsetDeg,
    };
  }

  function calibrateToTarget({
    targetAzDeg,
    targetAltDeg = null,
    targetName = "Target",
    force = false,
    maxAltDiffDeg = 22,
    maxYawJumpDeg = 60,
  } = {}) {
    const check = evaluateCalibration({
      targetAzDeg,
      targetAltDeg,
      targetName,
      maxAltDiffDeg,
      maxYawJumpDeg,
    });
    if (!check.valid) {
      return { applied: false, ...check };
    }
    if (check.needsConfirmation && !force) {
      return { applied: false, ...check };
    }
    const calRes = calibrateToCardinal(check.targetAzDeg);
    return {
      applied: true,
      ...check,
      ...calRes,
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
    evaluateCalibration,
    calibrateToTarget,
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
