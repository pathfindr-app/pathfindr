/**
 * Pure 3D geometry, projection, and interpolation math for the
 * Pathfindr Wheel-to-Waveform Explorer (Node & browser safe, zero DOM).
 *
 * Option B right-handed cylinder basis (R_0 = 2.0, L = 12.0):
 *   phi = (lonDeg - anchorLonDeg) * PI / 180
 *   x = uAxialScale * xBase(t)
 *   y = -R_0 * sin(phi)
 *   z = +R_0 * cos(phi)
 *
 * Wheel camera sits at +X looking -X (up = +Y):
 *   - screenRight = forward x up = (-1, 0, 0) x (0, 1, 0) = (0, 0, -1)
 *   - phi = 0 deg   (ASC / 0 Aries)   -> (0,  0, +R_0) = 9 o'clock (LEFT)
 *   - phi = +90 deg                   -> (0, -R_0, 0)  = 6 o'clock (BOTTOM)
 *   - phi = 180 deg (DSC / 0 Libra)   -> (0,  0, -R_0) = 3 o'clock (RIGHT)
 *   - phi = -90 deg                   -> (0, +R_0, 0)  = 12 o'clock (TOP)
 *   - Increasing ecliptic longitude runs counter-clockwise.
 *
 * Wave camera sits at +Z looking -Z (up = +Y):
 *   - screenRight = forward x up = (0, 0, -1) x (0, 1, 0) = (+1, 0, 0)
 *   - Time runs left (-L/2) to right (+L/2).
 *   - +Y is above horizon (timed charts) or 0 deg Capricorn (noon charts).
 *   - +Z faces the viewer.
 */

export const CYLINDER_RADIUS = 2.0;
export const CYLINDER_LENGTH = 12.0;
export const DEG2RAD = Math.PI / 180;
export const RAD2DEG = 180 / Math.PI;

export function clamp(val, lo, hi) {
  return val < lo ? lo : val > hi ? hi : val;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function mod360Local(deg) {
  return ((deg % 360) + 360) % 360;
}

export function signedWrap180(deg) {
  const r = (((deg + 180) % 360) + 360) % 360 - 180;
  return r === -180 ? 180 : r;
}

export function computeAxialScale(morph) {
  return smoothstep(0.0, 0.35, clamp(morph, 0, 1));
}

export function computeTrailOpacity(morph) {
  return smoothstep(0.04, 0.28, clamp(morph, 0, 1));
}

export function computeWheelFlatFactor(morph) {
  return 1.0 - smoothstep(0.0, 0.16, clamp(morph, 0, 1));
}

/**
 * Nested ring radial stratification automatically damps to 0 as morph -> 1.0
 * so Wave mode always preserves exact geometric intersections on one cylinder.
 */
export function computeEffectiveStratifyAmp(requestedAmp, morph) {
  if (!Number.isFinite(requestedAmp) || requestedAmp <= 0) return 0.0;
  return requestedAmp * (1.0 - smoothstep(0.25, 0.92, clamp(morph, 0, 1)));
}

export function getAnchorLonDeg(natalChart) {
  if (!natalChart || natalChart.timeUnknown === true) return 0.0;
  const asc = natalChart.risingSign?.eclLonDeg;
  return typeof asc === "number" && Number.isFinite(asc) ? mod360Local(asc) : 0.0;
}

export function jdToBaseX(jdUtc, jdStart, jdEnd, length = CYLINDER_LENGTH) {
  const span = jdEnd - jdStart;
  if (!Number.isFinite(span) || span <= 0) return 0.0;
  return ((jdUtc - jdStart) / span - 0.5) * length;
}

export function baseXToJd(xBase, jdStart, jdEnd, length = CYLINDER_LENGTH) {
  const u = clamp(xBase / length + 0.5, 0, 1);
  return jdStart + u * (jdEnd - jdStart);
}

/**
 * Map tropical ecliptic longitude + axial coordinate onto the Option B cylinder.
 * `radialOffset` is 0 on the canonical single-cylinder default.
 */
export function projectToCylinder(lonDeg, xBase, anchorLonDeg, morph, radialOffset = 0.0) {
  const axialScale = computeAxialScale(morph);
  const r = CYLINDER_RADIUS + radialOffset;
  const phi = (lonDeg - anchorLonDeg) * DEG2RAD;
  return {
    x: axialScale * xBase,
    y: -r * Math.sin(phi),
    z: r * Math.cos(phi),
    phiRad: phi,
  };
}

/**
 * Compute camera FOV blended cleanly across Wheel (28), Helix (30), and Wave (26).
 */
export function computeBlendedFovDeg(morph) {
  const m = clamp(morph, 0, 1);
  const linear = 28.0 * (1.0 - m) + 26.0 * m;
  const helixBump = 3.0 * Math.sin(m * Math.PI);
  return linear + helixBump;
}

/**
 * Aspect-aware camera pose in the single (+X, +Z) morph quadrant.
 * Wheel (morph=0): +X looking -X (up +Y).
 * Wave (morph=1): +Z looking -Z (up +Y).
 */
export function computeCameraPose(
  morph,
  orbitAz = 0,
  orbitEl = 0,
  zoomFactor = 1,
  focusX = 0,
  aspect = 16 / 9,
  fovDegOverride = null
) {
  const m = clamp(morph, 0, 1);
  const axialScale = computeAxialScale(m);
  const fovDeg = fovDegOverride !== null && Number.isFinite(fovDegOverride)
    ? fovDegOverride
    : computeBlendedFovDeg(m);
  const safeAspect = Number.isFinite(aspect) && aspect > 0.1 ? aspect : 16 / 9;

  // Base single-quadrant azimuth: +pi/2 (+X Wheel) -> 0 (+Z Wave).
  const baseAz = (1.0 - m) * (Math.PI * 0.5);
  const baseEl = 0.28 * Math.sin(m * Math.PI);
  const az = baseAz + (Number.isFinite(orbitAz) ? orbitAz : 0);
  const el = clamp(baseEl + (Number.isFinite(orbitEl) ? orbitEl : 0), -1.25, 1.25);

  const cosEl = Math.cos(el);
  const dir = {
    x: cosEl * Math.sin(az),
    y: Math.sin(el),
    z: cosEl * Math.cos(az),
  };

  // Bounding half-extents of cylinder + zodiac label skirt in world axes.
  const cylHalfX = (CYLINDER_LENGTH * 0.5 + 0.65) * axialScale;
  const cylHalfY = CYLINDER_RADIUS + 0.72;
  const cylHalfZ = CYLINDER_RADIUS + 0.72;

  // Orthonormal camera basis matching lookAt(target, up=(0,1,0)).
  const fwdX = -dir.x;
  const fwdY = -dir.y;
  const fwdZ = -dir.z;
  let rightX = -fwdZ;
  let rightY = 0;
  let rightZ = fwdX;
  const rightLen = Math.hypot(rightX, rightZ) || 1;
  rightX /= rightLen;
  rightZ /= rightLen;

  const upX = rightY * fwdZ - rightZ * fwdY;
  const upY = rightZ * fwdX - rightX * fwdZ;
  const upZ = rightX * fwdY - rightY * fwdX;

  // Project box half-extents onto camera right, up, and depth axes.
  const projHalfW =
    Math.abs(rightX) * cylHalfX + Math.abs(rightY) * cylHalfY + Math.abs(rightZ) * cylHalfZ;
  const projHalfH =
    Math.abs(upX) * cylHalfX + Math.abs(upY) * cylHalfY + Math.abs(upZ) * cylHalfZ;
  const projHalfD =
    Math.abs(dir.x) * cylHalfX + Math.abs(dir.y) * cylHalfY + Math.abs(dir.z) * cylHalfZ;

  // Extra clearance keeps top bar, bottom dock, Wheel outer labels, and left-margin axis labels unclipped.
  const portraitPad = safeAspect < 0.75 ? (m > 0.7 ? 1.05 : 1.15) : m > 0.7 ? 1.26 : 1.18;
  const vPad = safeAspect < 0.75 ? 1.32 : m < 0.3 ? 1.48 : 1.22;
  const vFovRad = fovDeg * DEG2RAD;
  const tanHalfV = Math.tan(vFovRad * 0.5);
  const tanHalfH = tanHalfV * safeAspect;

  const distV = (projHalfH * vPad) / Math.max(tanHalfV, 1e-4);
  const distH = (projHalfW * portraitPad) / Math.max(tanHalfH, 1e-4);
  const fitDist = Math.max(distV, distH) + projHalfD * 1.04;

  const clampedZoom = clamp(Number.isFinite(zoomFactor) ? zoomFactor : 1, 0.28, 3.2);
  const dist = fitDist / clampedZoom;

  const targetX = (Number.isFinite(focusX) ? focusX : 0) * axialScale;
  const target = { x: targetX, y: 0, z: 0 };
  const position = {
    x: target.x + dir.x * dist,
    y: target.y + dir.y * dist,
    z: target.z + dir.z * dist,
  };

  return {
    position,
    target,
    up: { x: 0, y: 1, z: 0 },
    fovDeg,
    fitDist,
    distance: dist,
    axialScale,
    direction: dir,
    right: { x: rightX, y: rightY, z: rightZ },
    camUp: { x: upX, y: upY, z: upZ },
  };
}

/**
 * Binary search with circular shortest-arc interpolation over sampled Float64 arrays.
 * Returns null if arrays are empty or targetJd is non-finite.
 */
export function binarySearchSample(times, values, targetJd) {
  if (!times || !values || times.length === 0 || values.length !== times.length) {
    return null;
  }
  if (!Number.isFinite(targetJd)) return null;

  const n = times.length;
  if (targetJd <= times[0]) return values[0];
  if (targetJd >= times[n - 1]) return values[n - 1];

  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (times[mid] <= targetJd) {
      lo = mid;
    } else {
      hi = mid;
    }
  }

  const t0 = times[lo];
  const t1 = times[hi];
  const span = t1 - t0;
  const f = span > 0 ? (targetJd - t0) / span : 0;
  const v0 = values[lo];
  const v1 = values[hi];
  return mod360Local(v0 + signedWrap180(v1 - v0) * f);
}

/**
 * Spread overlapping label angles slightly on Wheel badges ONLY,
 * leaving ticks, beads, and aspect chords pinned to exact R_0 coordinates.
 */
export function spreadWheelAngles(entries, minGapDeg = 9.5, iterations = 48) {
  if (!Array.isArray(entries) || entries.length <= 1) {
    return (entries || []).map((e) => ({ ...e, labelLonDeg: e.lonDeg }));
  }
  const n = entries.length;
  const effectiveGap = Math.min(minGapDeg, 360 / n);
  const items = entries
    .map((e, origIdx) => ({
      ...e,
      origIdx,
      anchor: mod360Local(e.lonDeg),
      angle: mod360Local(e.lonDeg),
    }))
    .sort((a, b) => a.angle - b.angle);

  // Unwrap monotonically around the sorted ring so neighbors never invert order.
  const unwrapped = items.map((it) => it.angle);
  for (let it = 0; it < iterations; it++) {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const gap = j === 0 ? unwrapped[0] + 360 - unwrapped[n - 1] : unwrapped[j] - unwrapped[i];
      if (gap < effectiveGap) {
        const push = (effectiveGap - gap) * 0.5;
        unwrapped[i] -= push;
        if (j === 0) unwrapped[0] += push;
        else unwrapped[j] += push;
      }
    }
  }

  return items
    .map((item, i) => {
      const { origIdx, anchor: _a, angle: _ang, ...rest } = item;
      return { origIdx, ...rest, labelLonDeg: mod360Local(unwrapped[i]) };
    })
    .sort((a, b) => a.origIdx - b.origIdx)
    .map(({ origIdx: _o, ...rest }) => rest);
}

/**
 * Honest vertical & depth axis metadata for timed vs Noon charts.
 * Timed charts show ASC/DSC midline + H10/H4 cusps plus true quadrant MC/IC house.
 * Noon charts (`timeUnknown === true`) show ecliptic cardinal anchor degrees ONLY
 * and never emit fake ASC, DSC, MC, or IC labels.
 */
export function getVerticalAxisMeta(natalChart) {
  if (!natalChart || natalChart.timeUnknown === true) {
    return {
      isTimed: false,
      anchorLonDeg: 0.0,
      anchorLabel: "0° Aries",
      topLabel: "0° Capricorn",
      bottomLabel: "0° Cancer",
      midFrontLabel: "0° Aries Front",
      midBackLabel: "0° Libra Back",
      frameSummary: "Noon Chart · Tropical Ecliptic Frame",
      mcLonDeg: null,
      icLonDeg: null,
      mcHouse: null,
      icHouse: null,
      hasMcOffset: false,
      axisNote:
        "Birth time unknown. Zero house cusps or chart angles are computed; vertical height maps directly to tropical ecliptic longitude anchored at 0° Aries.",
    };
  }

  const ascLon = natalChart.risingSign?.eclLonDeg;
  const mcLon = natalChart.mcSign?.eclLonDeg;
  const icLon = natalChart.icSign?.eclLonDeg;
  const mcHouse = Number.isInteger(natalChart.mcSign?.house) ? natalChart.mcSign.house : null;
  const icHouse = Number.isInteger(natalChart.icSign?.house) ? natalChart.icSign.house : null;
  const ascSignName = natalChart.risingSign?.name || "";
  const dscSignName = natalChart.descendantSign?.name || "";
  const hasMcOffset = mcHouse !== null && mcHouse !== 10;

  return {
    isTimed: true,
    anchorLonDeg: typeof ascLon === "number" && Number.isFinite(ascLon) ? mod360Local(ascLon) : 0.0,
    anchorLabel: `ASC · ${ascSignName}`,
    topLabel: "Above Horizon · H10 Cusp",
    bottomLabel: "Below Horizon · H4 Cusp",
    midFrontLabel: `ASC Front (${ascSignName})`,
    midBackLabel: `DSC Back (${dscSignName})`,
    frameSummary: hasMcOffset
      ? `Horizon Frame · True MC in H${mcHouse}`
      : `Horizon Frame · ASC ${ascSignName}`,
    mcLonDeg: typeof mcLon === "number" && Number.isFinite(mcLon) ? mod360Local(mcLon) : null,
    icLonDeg: typeof icLon === "number" && Number.isFinite(icLon) ? mod360Local(icLon) : null,
    mcHouse,
    icHouse,
    hasMcOffset,
    axisNote: hasMcOffset
      ? `Vertical axis aligns to ASC (${ascSignName}) at midline. At this birth latitude, the astronomical Midheaven falls in Whole-Sign House ${mcHouse} and is drawn on its true ecliptic tick rather than forced to 12 o'clock.`
      : `Vertical axis aligns to ASC (${ascSignName}) at midline, +Y above horizon toward the H10 cusp, -Y below horizon toward the H4 cusp.`,
  };
}
