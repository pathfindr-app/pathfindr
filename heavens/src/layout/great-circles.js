/**
 * Map of the Heavens — Flush r = 1.000 Checkered Railroad Great Circles,
 * Staggered Paper-Knockout Ribbons, Graticule, and Dashed IAU Boundaries
 * ======================================================================
 * Pure-math, zero-DOM module (runs identically in Node tests and WebGL browser).
 *
 * Strictly implements the 3 staggered 1850 Asa Smith railroad-track bands:
 *   1. Local Meridian    (`ENTITY_SLOTS.MERIDIAN`,  0.80 mm wide, full v = -1.0..+1.0)
 *   2. Celestial Equator (`ENTITY_SLOTS.EQUATOR`,   0.86 mm wide, flush r = 1.0000 both ends)
 *   3. Ecliptic          (`ENTITY_SLOTS.ECLIPTIC`,  0.86 mm wide, flush r = 1.0000 both ends)
 * Each band also produces a matching paper-knockout ribbon (`gc_*_ko`) so crossings
 * obey the 19-layer monotonic Z-stack with ZERO Z-fighting.
 */

import {
  SHEET,
  ENTITY_SLOTS,
  uvToMeters,
} from "../contracts.js";

const DEG2RAD = Math.PI / 180.0;
const RAD2DEG = 180.0 / Math.PI;

// ---------------------------------------------------------------------------
// Exact Stereographic Projection Helpers (Matches SHARED_FINDINGS.md)
//   disc_u = -e / (1 + up)   (East = -u LEFT, West = +u RIGHT)
//   disc_v = +n / (1 + up)   (North = +v TOP, South = -v BOTTOM)
// ---------------------------------------------------------------------------
function eqUnitToEnu(ex, ey, ez, cosLst, sinLst, cosLat, sinLat) {
  // Rotate equatorial unit vector by LST into meridian frame (X = South meridian, Y = East, Z = NCP)
  // Using ha = lst - ra:
  //   cos(dec)*cos(ha) =  ex*cosLst + ey*sinLst
  //   cos(dec)*sin(ha) =  ex*sinLst - ey*cosLst
  const cosDecCosHa = ex * cosLst + ey * sinLst;
  const cosDecSinHa = ex * sinLst - ey * cosLst;
  const e = -cosDecSinHa;
  const n = ez * cosLat - cosDecCosHa * sinLat;
  const up = ez * sinLat + cosDecCosHa * cosLat;
  return [e, n, up];
}

function enuToUv(e, n, up) {
  const denom = 1.0 + up;
  if (denom <= 1e-6) return [NaN, NaN];
  return [-e / denom, n / denom];
}

/**
 * Compute exact visible branches + 1-deg samples + 15-deg ticks for Celestial Equator
 * and Ecliptic directly from (lstDeg, latDeg, obliquityDeg) with bisected flush r=1.0000 endpoints.
 */
export function computeGreatCirclesFromSky(lstDeg, latDeg, obliquityDeg = 23.4366) {
  const cosLst = Math.cos(lstDeg * DEG2RAD);
  const sinLst = Math.sin(lstDeg * DEG2RAD);
  const cosLat = Math.cos(latDeg * DEG2RAD);
  const sinLat = Math.sin(latDeg * DEG2RAD);
  const cosEps = Math.cos(obliquityDeg * DEG2RAD);
  const sinEps = Math.sin(obliquityDeg * DEG2RAD);

  function sampleCircle(evalUnitEq, name) {
    // Sample 360 points at 1° intervals and extract visible contiguous arcs (up >= 0)
    const N = 360;
    const raw = new Array(N);
    for (let i = 0; i < N; i++) {
      const deg = i;
      const [ex, ey, ez] = evalUnitEq(deg);
      const [e, n, up] = eqUnitToEnu(ex, ey, ez, cosLst, sinLst, cosLat, sinLat);
      raw[i] = { deg, e, n, up };
    }

    function bisectHorizon(degA, degB) {
      let a = degA;
      let b = degB;
      const upA = eqUnitToEnu(...evalUnitEq(a), cosLst, sinLst, cosLat, sinLat)[2];
      for (let it = 0; it < 28; it++) {
        const m = 0.5 * (a + b);
        const upM = eqUnitToEnu(...evalUnitEq(m), cosLst, sinLst, cosLat, sinLat)[2];
        if ((upA >= 0 && upM >= 0) || (upA < 0 && upM < 0)) {
          a = m;
        } else {
          b = m;
        }
      }
      const m = 0.5 * (a + b);
      const [e, n, up] = eqUnitToEnu(...evalUnitEq(m), cosLst, sinLst, cosLat, sinLat);
      const [u, v] = enuToUv(e, n, Math.max(0.0, up));
      const rr = Math.hypot(u, v) || 1.0;
      return [u / rr, v / rr, ((m % 360) + 360) % 360];
    }

    // Find start of visible arc (rising crossing up < 0 -> up >= 0)
    let startIdx = -1;
    let allVisible = true;
    let anyVisible = false;
    for (let i = 0; i < N; i++) {
      if (raw[i].up >= 0) anyVisible = true;
      else allVisible = false;
      const prev = raw[(i + N - 1) % N];
      if (prev.up < 0 && raw[i].up >= 0) {
        startIdx = i;
      }
    }

    const ptsDeg = [];
    if (!anyVisible) {
      return { ptsDeg: [], ticks: [] };
    }
    if (allVisible) {
      for (let i = 0; i <= N; i++) {
        const r = raw[i % N];
        const [u, v] = enuToUv(r.e, r.n, r.up);
        ptsDeg.push([u, v, i]);
      }
    } else if (startIdx >= 0) {
      // Bisect exact rising endpoint
      const prevDeg = startIdx - 1;
      ptsDeg.push(bisectHorizon(prevDeg, startIdx));
      let idx = startIdx;
      for (let step = 0; step < N; step++) {
        const cur = raw[idx];
        if (cur.up < 0) {
          // Bisect exact setting endpoint
          const prevIdx = (idx + N - 1) % N;
          let dPrev = raw[prevIdx].deg;
          let dCur = cur.deg;
          if (dCur < dPrev) dCur += 360;
          ptsDeg.push(bisectHorizon(dPrev, dCur));
          break;
        }
        const [u, v] = enuToUv(cur.e, cur.n, cur.up);
        ptsDeg.push([u, v, cur.deg]);
        idx = (idx + 1) % N;
      }
    }

    // 15° ticks
    const ticks = [];
    for (let deg = 0; deg < 360; deg += 15) {
      const [e, n, up] = eqUnitToEnu(...evalUnitEq(deg), cosLst, sinLst, cosLat, sinLat);
      if (up <= 0.01) continue;
      const [u, v] = enuToUv(e, n, up);
      if (Math.hypot(u, v) > 0.96) continue;
      const [e2, n2, up2] = eqUnitToEnu(...evalUnitEq(deg + 0.5), cosLst, sinLst, cosLat, sinLat);
      const [u2, v2] = enuToUv(e2, n2, Math.max(0.0, up2));
      const tangDeg = Math.atan2(v2 - v, u2 - u) * RAD2DEG;
      ticks.push({ deg, u, v, tangent_deg: tangDeg });
    }

    return { ptsDeg, ticks, name };
  }

  const eq = sampleCircle((raDeg) => {
    const r = raDeg * DEG2RAD;
    return [Math.cos(r), Math.sin(r), 0.0];
  }, "celestial_equator");

  const ecl = sampleCircle((lamDeg) => {
    const l = lamDeg * DEG2RAD;
    return [Math.cos(l), Math.sin(l) * cosEps, Math.sin(l) * sinEps];
  }, "ecliptic");

  // Local meridian 15° ticks (upper + lower culmination)
  const meridianTicks = [];
  const dMin = latDeg - 90.0;
  const dMax = latDeg + 90.0;
  for (let du = Math.ceil(dMin / 15) * 15; du <= Math.floor(dMax / 15) * 15; du += 15) {
    const za = du - latDeg;
    const v = Math.tan((za * 0.5) * DEG2RAD);
    if (Math.abs(v) > 0.96) continue;
    const isLower = du > 90.0 || du < -90.0;
    const dec = du > 90.0 ? (180.0 - du) : (du < -90.0 ? (-180.0 - du) : du);
    meridianTicks.push({
      deg: dec,
      branch: isLower ? "lower" : "upper",
      u: 0.0,
      v,
      tangent_deg: 90.0,
    });
  }

  return {
    ecliptic_pts_deg: ecl.ptsDeg,
    ecliptic_ticks: ecl.ticks,
    equator_pts_deg: eq.ptsDeg,
    equator_ticks: eq.ticks,
    meridian_ticks: meridianTicks,
  };
}

// ---------------------------------------------------------------------------
// 1. Local Meridian Band (Full South-to-North v = -1.0..+1.0, 0.80 mm wide)
// ---------------------------------------------------------------------------
export function buildLocalMeridianBand({
  latDeg,
  ticks = [],
  polarisUv = null,
  bandWidthMm = 0.80,
  degPerBar = 2.5,
}) {
  const halfWM = (bandWidthMm * 0.001) * 0.5;
  const cx = SHEET.discCxM;
  const cy = SHEET.discCyM;
  const rM = SHEET.discRM;

  const dMin = latDeg - 90.0; // South Horizon (v = -1.0)
  const dMax = latDeg + 90.0; // North Horizon (v = +1.0)

  function decUnwrappedToV(dU) {
    return Math.tan(((dU - latDeg) * 0.5) * DEG2RAD);
  }

  // Exact bar transitions aligned to multiples of degPerBar across [dMin, dMax]
  const gridD = [dMin];
  let curD = Math.ceil(dMin / degPerBar) * degPerBar;
  while (curD < dMax - 1e-6) {
    if (curD > dMin + 1e-6) gridD.push(curD);
    curD += degPerBar;
  }
  gridD.push(dMax);

  const vs = gridD.map(decUnwrappedToV);
  const ysM = vs.map((v) => cy + v * rM);

  // Full vertical rails & centerline (201 points spanning exact v = -1.0..+1.0)
  const nRail = 201;
  const centerlineM = new Array(nRail);
  for (let i = 0; i < nRail; i++) {
    const v = -1.0 + (2.0 * i) / (nRail - 1);
    centerlineM[i] = [cx, cy + v * rM];
  }

  // Pause gaps around Zenith (r=2.4mm) and visible Polaris (r=4.2mm) so reticle/star shine cleanly
  const gaps = [{ xM: cx, yM: cy, rM: 0.0024 }];
  if (polarisUv && Math.hypot(polarisUv[0], polarisUv[1]) < 0.98) {
    const [px, py] = uvToMeters(polarisUv[0], polarisUv[1]);
    if (Math.abs(px - cx) < 0.006) {
      gaps.push({ xM: px, yM: py, rM: 0.0042 });
    }
  }

  function quadHitsGap(y0, y1) {
    const midY = 0.5 * (y0 + y1);
    const halfLen = Math.abs(y1 - y0) * 0.5;
    for (let g = 0; g < gaps.length; g++) {
      const gp = gaps[g];
      const dx = Math.abs(cx - gp.xM);
      if (dx >= gp.rM + halfWM) continue;
      const dyClear = Math.sqrt(Math.max(0, gp.rM * gp.rM - dx * dx));
      if (Math.abs(midY - gp.yM) < dyClear + halfLen) return true;
    }
    return false;
  }

  function splitVerticalRail(xM) {
    // Start with single interval [cy - rM, cy + rM] and subtract gap intervals
    let intervals = [[cy - rM, cy + rM]];
    for (let g = 0; g < gaps.length; g++) {
      const gp = gaps[g];
      const dx = Math.abs(xM - gp.xM);
      if (dx >= gp.rM) continue;
      const dy = Math.sqrt(gp.rM * gp.rM - dx * dx);
      const cut0 = gp.yM - dy;
      const cut1 = gp.yM + dy;
      const next = [];
      for (const [a, b] of intervals) {
        if (b <= cut0 || a >= cut1) {
          next.push([a, b]);
        } else {
          if (a < cut0 - 1e-6) next.push([a, cut0]);
          if (b > cut1 + 1e-6) next.push([cut1, b]);
        }
      }
      intervals = next;
    }
    // Sample each sub-interval smoothly
    const polylines = [];
    for (const [a, b] of intervals) {
      const steps = Math.max(2, Math.ceil(((b - a) / (2 * rM)) * 180));
      const pts = new Array(steps + 1);
      for (let i = 0; i <= steps; i++) {
        pts[i] = [xM, a + ((b - a) * i) / steps];
      }
      polylines.push(pts);
    }
    return polylines;
  }

  const rails = [
    ...splitVerticalRail(cx - halfWM),
    ...splitVerticalRail(cx + halfWM),
  ];

  const innerHw = halfWM * 0.84;
  const lightSegments = [];
  const darkSegments = [];

  for (let i = 0; i < ysM.length - 1; i++) {
    const y0 = ysM[i];
    const y1 = ysM[i + 1];
    if (quadHitsGap(y0, y1)) continue;
    const midD = 0.5 * (gridD[i] + gridD[i + 1]);
    const barIdx = Math.floor(midD / degPerBar);
    const quad = [
      [cx - innerHw, y0],
      [cx - innerHw, y1],
      [cx + innerHw, y1],
      [cx + innerHw, y0],
    ];
    if (((barIdx % 2) + 2) % 2 === 0) {
      lightSegments.push(quad);
    } else {
      darkSegments.push(quad);
    }
  }

  const minV = vs[0];
  const maxV = vs[vs.length - 1];

  // Knockout ribbon split identically around Zenith & Polaris gaps
  const knockoutPolylines = splitVerticalRail(cx);

  return {
    name: "local_meridian",
    entityIndex: ENTITY_SLOTS.MERIDIAN,
    layerKey: "gc_meridian",
    knockoutLayerKey: "gc_meridian_ko",
    bandWidthMm,
    railStrokeMm: 0.15,
    degPerBar,
    rails,
    lightSegments,
    darkSegments,
    centerlinesM: [centerlineM],
    knockoutPolylines,
    rawTicks: ticks,
    minV,
    maxV,
    endpointRadii: [Math.abs(minV), Math.abs(maxV)],
  };
}

// ---------------------------------------------------------------------------
// 2. Curved Railroad-Track Band (Celestial Equator & Ecliptic, Flush r=1.0000)
// ---------------------------------------------------------------------------
function snapEndpointToUnitCircle(pAdj, pEnd) {
  const rEnd = Math.hypot(pEnd[0], pEnd[1]);
  if (Math.abs(rEnd - 1.0) < 1e-5) {
    return { pt: [pEnd[0] / rEnd, pEnd[1] / rEnd], t: 1.0, snapped: false };
  }
  if (rEnd > 1.0) {
    // Clamp outside point back onto unit circle along pAdj -> pEnd
    const dx = pEnd[0] - pAdj[0];
    const dy = pEnd[1] - pAdj[1];
    const a = dx * dx + dy * dy;
    const b = 2.0 * (pAdj[0] * dx + pAdj[1] * dy);
    const c = pAdj[0] * pAdj[0] + pAdj[1] * pAdj[1] - 1.0;
    const disc = b * b - 4.0 * a * c;
    if (a > 1e-12 && disc >= 0) {
      const t = (-b + Math.sqrt(disc)) / (2.0 * a);
      if (t >= 0 && t <= 1.2) {
        const px = pAdj[0] + t * dx;
        const py = pAdj[1] + t * dy;
        const rr = Math.hypot(px, py) || 1.0;
        return { pt: [px / rr, py / rr], t, snapped: true };
      }
    }
    return { pt: [pEnd[0] / rEnd, pEnd[1] / rEnd], t: 1.0, snapped: true };
  }
  if (rEnd > 0.85) {
    // Ray-circle intersection extending from pAdj through pEnd to exact r = 1.0000
    const dx = pEnd[0] - pAdj[0];
    const dy = pEnd[1] - pAdj[1];
    const a = dx * dx + dy * dy;
    const b = 2.0 * (pAdj[0] * dx + pAdj[1] * dy);
    const c = pAdj[0] * pAdj[0] + pAdj[1] * pAdj[1] - 1.0;
    const disc = b * b - 4.0 * a * c;
    if (a > 1e-12 && disc >= 0) {
      const t = (-b + Math.sqrt(disc)) / (2.0 * a);
      if (t >= 0.9 && t <= 4.0) {
        const px = pAdj[0] + t * dx;
        const py = pAdj[1] + t * dy;
        const rr = Math.hypot(px, py) || 1.0;
        return { pt: [px / rr, py / rr], t, snapped: true };
      }
    }
  }
  return { pt: [pEnd[0], pEnd[1]], t: 1.0, snapped: false };
}

function interpArray(xs, ys, targetX) {
  const n = xs.length;
  if (targetX <= xs[0]) return ys[0];
  if (targetX >= xs[n - 1]) return ys[n - 1];
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (xs[mid] <= targetX) lo = mid;
    else hi = mid;
  }
  const span = xs[hi] - xs[lo];
  const f = span > 1e-12 ? (targetX - xs[lo]) / span : 0.0;
  return ys[lo] + f * (ys[hi] - ys[lo]);
}

export function buildCurvedRailroadBand({
  name,
  entityIndex,
  layerKey,
  knockoutLayerKey,
  ptsDeg = [],
  ticks = [],
  bandWidthMm = 0.86,
  degPerBar = 2.5,
}) {
  const halfWM = (bandWidthMm * 0.001) * 0.5;
  const rails = [];
  const lightSegments = [];
  const darkSegments = [];
  const centerlinesM = [];
  const knockoutPolylines = [];
  const endpointRadii = [];

  if (ptsDeg && ptsDeg.length >= 4) {
    // Clone & unwrap sky degrees across 359 -> 0 seam
    const ptsUv = ptsDeg.map((p) => [Number(p[0]), Number(p[1])]);
    const degs = ptsDeg.map((p) => Number(p[2]));

    for (let i = 0; i < degs.length - 1; i++) {
      const diff = degs[i + 1] - degs[i];
      if (diff > 180.0) {
        for (let j = i + 1; j < degs.length; j++) degs[j] -= 360.0;
      } else if (diff < -180.0) {
        for (let j = i + 1; j < degs.length; j++) degs[j] += 360.0;
      }
    }
    if (degs[degs.length - 1] < degs[0]) {
      ptsUv.reverse();
      degs.reverse();
    }

    // Deduplicate non-increasing degrees
    const cleanUv = [ptsUv[0]];
    const cleanDeg = [degs[0]];
    for (let i = 1; i < degs.length; i++) {
      if (degs[i] > cleanDeg[cleanDeg.length - 1] + 1e-6) {
        cleanUv.push(ptsUv[i]);
        cleanDeg.push(degs[i]);
      }
    }

    // Snap both endpoints seamlessly to exact r = 1.0000 horizon circle
    if (cleanUv.length >= 2) {
      const startSnap = snapEndpointToUnitCircle(cleanUv[1], cleanUv[0]);
      if (startSnap.snapped && startSnap.t > 1.001) {
        const extraDeg = cleanDeg[1] + startSnap.t * (cleanDeg[0] - cleanDeg[1]);
        cleanUv.unshift(startSnap.pt);
        cleanDeg.unshift(extraDeg);
      } else {
        cleanUv[0] = startSnap.pt;
      }

      const last = cleanUv.length - 1;
      const endSnap = snapEndpointToUnitCircle(cleanUv[last - 1], cleanUv[last]);
      if (endSnap.snapped && endSnap.t > 1.001) {
        const extraDeg = cleanDeg[last - 1] + endSnap.t * (cleanDeg[last] - cleanDeg[last - 1]);
        cleanUv.push(endSnap.pt);
        cleanDeg.push(extraDeg);
      } else {
        cleanUv[last] = endSnap.pt;
      }

      endpointRadii.push(
        Math.hypot(cleanUv[0][0], cleanUv[0][1]),
        Math.hypot(cleanUv[cleanUv.length - 1][0], cleanUv[cleanUv.length - 1][1]),
      );
    }

    const rawXM = cleanUv.map((p) => SHEET.discCxM + p[0] * SHEET.discRM);
    const rawYM = cleanUv.map((p) => SHEET.discCyM + p[1] * SHEET.discRM);
    const centerline = rawXM.map((x, i) => [x, rawYM[i]]);
    centerlinesM.push(centerline);

    // Build exact bar transition grid aligned to multiples of degPerBar
    const dStart = cleanDeg[0];
    const dEnd = cleanDeg[cleanDeg.length - 1];
    const gridDegs = [dStart];
    let cur = Math.ceil(dStart / degPerBar) * degPerBar;
    while (cur < dEnd - 1e-6) {
      if (cur > dStart + 1e-6) gridDegs.push(cur);
      cur += degPerBar;
    }
    gridDegs.push(dEnd);

    const rpts = gridDegs.map((d) => [
      interpArray(cleanDeg, rawXM, d),
      interpArray(cleanDeg, rawYM, d),
    ]);

    // Smooth 0.5° rails + knockout centerline
    const nRail = Math.max(120, Math.round((dEnd - dStart) * 2));
    const rlPts = new Array(nRail);
    for (let i = 0; i < nRail; i++) {
      const d = dStart + ((dEnd - dStart) * i) / (nRail - 1);
      rlPts[i] = [interpArray(cleanDeg, rawXM, d), interpArray(cleanDeg, rawYM, d)];
    }
    knockoutPolylines.push(rlPts);

    const leftRail = new Array(nRail);
    const rightRail = new Array(nRail);
    for (let i = 0; i < nRail; i++) {
      const pPrev = rlPts[Math.max(0, i - 1)];
      const pNext = rlPts[Math.min(nRail - 1, i + 1)];
      const tx = pNext[0] - pPrev[0];
      const ty = pNext[1] - pPrev[1];
      const tl = Math.hypot(tx, ty) || 1.0;
      const nx = -ty / tl;
      const ny = tx / tl;
      leftRail[i] = [rlPts[i][0] + nx * halfWM, rlPts[i][1] + ny * halfWM];
      rightRail[i] = [rlPts[i][0] - nx * halfWM, rlPts[i][1] - ny * halfWM];
    }
    rails.push(leftRail, rightRail);

    // Alternating 2.5° checkered bar quads
    const innerHw = halfWM * 0.84;
    const nBar = rpts.length;
    const lIn = new Array(nBar);
    const rIn = new Array(nBar);
    for (let i = 0; i < nBar; i++) {
      const pPrev = rpts[Math.max(0, i - 1)];
      const pNext = rpts[Math.min(nBar - 1, i + 1)];
      const tx = pNext[0] - pPrev[0];
      const ty = pNext[1] - pPrev[1];
      const tl = Math.hypot(tx, ty) || 1.0;
      const nx = -ty / tl;
      const ny = tx / tl;
      lIn[i] = [rpts[i][0] + nx * innerHw, rpts[i][1] + ny * innerHw];
      rIn[i] = [rpts[i][0] - nx * innerHw, rpts[i][1] - ny * innerHw];
    }

    for (let i = 0; i < nBar - 1; i++) {
      const midD = 0.5 * (gridDegs[i] + gridDegs[i + 1]);
      const barIdx = Math.floor(midD / degPerBar);
      const quad = [lIn[i], lIn[i + 1], rIn[i + 1], rIn[i]];
      if (((barIdx % 2) + 2) % 2 === 0) {
        lightSegments.push(quad);
      } else {
        darkSegments.push(quad);
      }
    }
  }

  return {
    name,
    entityIndex,
    layerKey,
    knockoutLayerKey,
    bandWidthMm,
    railStrokeMm: 0.16,
    degPerBar,
    rails,
    lightSegments,
    darkSegments,
    centerlinesM,
    knockoutPolylines,
    rawTicks: ticks,
    endpointRadii,
  };
}

/**
 * Build all 3 staggered Great Circle bands from `skyState` (supports both Track 1
 * camelCase `skyState` and Python ephemeris JSON `maui_2026_12_13_2111.json`).
 */
export function buildAllGreatCircleBands(skyState) {
  const latDeg = skyState.latDeg ?? skyState.metadata?.lat_deg ?? 20.7984;
  const lstDeg = skyState.lstDeg ?? skyState.timeState?.lstDeg ?? skyState.metadata?.lst_deg ?? 34.456277;
  const obliqDeg = skyState.obliquityDeg ?? skyState.timeState?.obliquityDeg ?? skyState.metadata?.obliquity_deg ?? 23.4366;

  const gcIn = skyState.greatCircles || skyState.great_circles || null;
  let eclPts = gcIn?.eclipticPtsDeg || gcIn?.ecliptic_pts_deg || null;
  let eqPts = gcIn?.equatorPtsDeg || gcIn?.equator_pts_deg || null;
  let eclTicks = gcIn?.eclipticTicks || gcIn?.ecliptic_ticks || null;
  let eqTicks = gcIn?.equatorTicks || gcIn?.equator_ticks || null;
  let merTicks = gcIn?.meridianTicks || gcIn?.meridian_ticks || null;

  // Compute exact analytical great circles if not supplied or incomplete
  if (!eclPts || !eqPts || eclPts.length < 4 || eqPts.length < 4) {
    const computed = computeGreatCirclesFromSky(lstDeg, latDeg, obliqDeg);
    if (!eclPts || eclPts.length < 4) eclPts = computed.ecliptic_pts_deg;
    if (!eqPts || eqPts.length < 4) eqPts = computed.equator_pts_deg;
    if (!eclTicks) eclTicks = computed.ecliptic_ticks;
    if (!eqTicks) eqTicks = computed.equator_ticks;
    if (!merTicks) merTicks = computed.meridian_ticks;
  }

  const pol = skyState.specialPoints?.polaris || skyState.special_points?.polaris || null;
  const polarisUv = pol && Number.isFinite(pol.u) && Number.isFinite(pol.v) ? [pol.u, pol.v] : null;

  const local_meridian = buildLocalMeridianBand({
    latDeg,
    ticks: merTicks || [],
    polarisUv,
    bandWidthMm: 0.80,
    degPerBar: 2.5,
  });

  const celestial_equator = buildCurvedRailroadBand({
    name: "celestial_equator",
    entityIndex: ENTITY_SLOTS.EQUATOR,
    layerKey: "gc_equator",
    knockoutLayerKey: "gc_equator_ko",
    ptsDeg: eqPts,
    ticks: eqTicks || [],
    bandWidthMm: 0.86,
    degPerBar: 2.5,
  });

  const ecliptic = buildCurvedRailroadBand({
    name: "ecliptic",
    entityIndex: ENTITY_SLOTS.ECLIPTIC,
    layerKey: "gc_ecliptic",
    knockoutLayerKey: "gc_ecliptic_ko",
    ptsDeg: eclPts,
    ticks: eclTicks || [],
    bandWidthMm: 0.86,
    degPerBar: 2.5,
  });

  return {
    local_meridian,
    celestial_equator,
    ecliptic,
  };
}

// ---------------------------------------------------------------------------
// 3D Beveled Geometry Builders for Railroad Bands & Paper-Knockout Ribbons
// ---------------------------------------------------------------------------
function buildFlatRibbonFromPolylines(polylines, widthM, entityIndex) {
  const halfW = widthM * 0.5;
  const positions = [];
  const normals = [];
  const uvs = [];
  const entityIndices = [];
  const indices = [];

  for (let p = 0; p < polylines.length; p++) {
    const pts = polylines[p];
    if (!pts || pts.length < 2) continue;
    const base = positions.length / 3;
    let dist = 0.0;
    for (let i = 0; i < pts.length; i++) {
      const pPrev = pts[Math.max(0, i - 1)];
      const pNext = pts[Math.min(pts.length - 1, i + 1)];
      if (i > 0) dist += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      const tx = pNext[0] - pPrev[0];
      const ty = pNext[1] - pPrev[1];
      const tl = Math.hypot(tx, ty) || 1.0;
      const nx = -ty / tl;
      const ny = tx / tl;

      positions.push(
        pts[i][0] + nx * halfW, pts[i][1] + ny * halfW, 0.0,
        pts[i][0] - nx * halfW, pts[i][1] - ny * halfW, 0.0,
      );
      normals.push(0, 0, 1, 0, 0, 1);
      uvs.push(dist, 0, dist, 1);
      entityIndices.push(entityIndex, entityIndex);

      if (i > 0) {
        const v0 = base + (i - 1) * 2;
        const v1 = v0 + 1;
        const v2 = v0 + 2;
        const v3 = v0 + 3;
        indices.push(v0, v1, v3, v0, v3, v2);
      }
    }
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    entityIndices: new Float32Array(entityIndices),
    indices: new Uint32Array(indices),
  };
}

function buildBeveledQuadsData(quads, heightM, entityIndex) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const entityIndices = [];
  const indices = [];

  function pushFace(a, b, c, d) {
    const base = positions.length / 3;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const nl = Math.hypot(nx, ny, nz) || 1.0;
    nx /= nl; ny /= nl; nz /= nl;
    let flipped = false;
    if (nz < 0) {
      nx = -nx; ny = -ny; nz = -nz;
      flipped = true;
    }
    positions.push(
      a[0], a[1], a[2],
      b[0], b[1], b[2],
      c[0], c[1], c[2],
      d[0], d[1], d[2],
    );
    for (let k = 0; k < 4; k++) {
      normals.push(nx, ny, nz);
      entityIndices.push(entityIndex);
    }
    uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
    if (flipped) {
      indices.push(base, base + 3, base + 2, base, base + 2, base + 1);
    } else {
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }

  for (let i = 0; i < quads.length; i++) {
    const rawQ = quads[i]; // [p0, p1, p2, p3]
    // Force strictly CCW 2D footprint (signedArea > 0) so top cap & all 4 bevel walls have nz > 0!
    const p0 = rawQ[0], p1 = rawQ[1], p2 = rawQ[2], p3 = rawQ[3];
    const signedArea2 =
      (p1[0] - p0[0]) * (p2[1] - p0[1]) - (p1[1] - p0[1]) * (p2[0] - p0[0]) +
      (p2[0] - p0[0]) * (p3[1] - p0[1]) - (p2[1] - p0[1]) * (p3[0] - p0[0]);
    if (Math.abs(signedArea2) < 1e-14) continue;
    const q = signedArea2 < 0 ? [p0, p3, p2, p1] : [p0, p1, p2, p3];

    const cx = 0.25 * (q[0][0] + q[1][0] + q[2][0] + q[3][0]);
    const cy = 0.25 * (q[0][1] + q[1][1] + q[2][1] + q[3][1]);
    const inset = 0.14;
    const b0 = [q[0][0], q[0][1], 0];
    const b1 = [q[1][0], q[1][1], 0];
    const b2 = [q[2][0], q[2][1], 0];
    const b3 = [q[3][0], q[3][1], 0];
    const t0 = [q[0][0] + (cx - q[0][0]) * inset, q[0][1] + (cy - q[0][1]) * inset, heightM];
    const t1 = [q[1][0] + (cx - q[1][0]) * inset, q[1][1] + (cy - q[1][1]) * inset, heightM];
    const t2 = [q[2][0] + (cx - q[2][0]) * inset, q[2][1] + (cy - q[2][1]) * inset, heightM];
    const t3 = [q[3][0] + (cx - q[3][0]) * inset, q[3][1] + (cy - q[3][1]) * inset, heightM];

    // Top cap + 4 outward & upward (nz > 0) chamfered side slopes catching raking light
    pushFace(t0, t1, t2, t3);
    pushFace(b0, b1, t1, t0);
    pushFace(b1, b2, t2, t1);
    pushFace(b2, b3, t3, t2);
    pushFace(b3, b0, t0, t3);
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    entityIndices: new Float32Array(entityIndices),
    indices: new Uint32Array(indices),
  };
}

function buildBeveledPolylineStripData(polylines, widthM, heightM, entityIndex) {
  const halfW = widthM * 0.5;
  const topHw = halfW * 0.62;
  const positions = [];
  const normals = [];
  const uvs = [];
  const entityIndices = [];
  const indices = [];

  function pushQuad(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz) {
    const base = positions.length / 3;
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = dx - ax, vy = dy - ay, vz = dz - az;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const nl = Math.hypot(nx, ny, nz) || 1.0;
    nx /= nl; ny /= nl; nz /= nl;
    let flipped = false;
    if (nz < 0) {
      nx = -nx; ny = -ny; nz = -nz;
      flipped = true;
    }
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz);
    for (let k = 0; k < 4; k++) {
      normals.push(nx, ny, nz);
      entityIndices.push(entityIndex);
    }
    uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
    if (flipped) {
      indices.push(base, base + 3, base + 2, base, base + 2, base + 1);
    } else {
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }

  for (let p = 0; p < polylines.length; p++) {
    const pts = polylines[p];
    if (!pts || pts.length < 2) continue;
    const norms = new Array(pts.length);
    for (let i = 0; i < pts.length; i++) {
      const pPrev = pts[Math.max(0, i - 1)];
      const pNext = pts[Math.min(pts.length - 1, i + 1)];
      const tx = pNext[0] - pPrev[0];
      const ty = pNext[1] - pPrev[1];
      const tl = Math.hypot(tx, ty) || 1.0;
      norms[i] = [-ty / tl, tx / tl];
    }

    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i], p1 = pts[i + 1];
      if (Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) < 1e-8) continue;
      const n0 = norms[i], n1 = norms[i + 1];
      const l0x = p0[0] + n0[0] * halfW, l0y = p0[1] + n0[1] * halfW;
      const l1x = p1[0] + n1[0] * halfW, l1y = p1[1] + n1[1] * halfW;
      const tl0x = p0[0] + n0[0] * topHw, tl0y = p0[1] + n0[1] * topHw;
      const tl1x = p1[0] + n1[0] * topHw, tl1y = p1[1] + n1[1] * topHw;
      const tr0x = p0[0] - n0[0] * topHw, tr0y = p0[1] - n0[1] * topHw;
      const tr1x = p1[0] - n1[0] * topHw, tr1y = p1[1] - n1[1] * topHw;
      const r0x = p0[0] - n0[0] * halfW, r0y = p0[1] - n0[1] * halfW;
      const r1x = p1[0] - n1[0] * halfW, r1y = p1[1] - n1[1] * halfW;

      // Strictly CCW outward & upward (nz > 0) left chamfer, top plateau, and right chamfer
      pushQuad(l0x, l0y, 0, tl0x, tl0y, heightM, tl1x, tl1y, heightM, l1x, l1y, 0);
      pushQuad(tl0x, tl0y, heightM, tr0x, tr0y, heightM, tr1x, tr1y, heightM, tl1x, tl1y, heightM);
      pushQuad(tr0x, tr0y, heightM, r0x, r0y, 0, r1x, r1y, 0, tr1x, tr1y, heightM);
    }
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    entityIndices: new Float32Array(entityIndices),
    indices: new Uint32Array(indices),
  };
}

/**
 * Build complete 3D mesh buffers (light checkered bars, dark recessed bars,
 * outer rails, and staggered paper-knockout ribbon) for a railroad band.
 */
export function buildRailroadBandMeshesData(band, heightM = 0.000068) {
  const eIdx = band.entityIndex;
  const lightBars = buildBeveledQuadsData(band.lightSegments, heightM, eIdx);
  const darkBars = buildBeveledQuadsData(band.darkSegments, heightM * 0.12, eIdx);
  const rails = buildBeveledPolylineStripData(band.rails, band.railStrokeMm * 0.001, heightM, eIdx);
  const knockoutRibbon = buildFlatRibbonFromPolylines(
    band.knockoutPolylines,
    (band.bandWidthMm * 0.001) + 0.00032,
    eIdx,
  );
  return { lightBars, darkBars, rails, knockoutRibbon };
}

// ---------------------------------------------------------------------------
// 3. Quiet RA/Dec Graticule & Dashed IAU Delporte Boundaries (Clipped r <= 0.996)
// ---------------------------------------------------------------------------

/**
 * Clip a UV polyline to circle radius `clipR`, splitting into contiguous sub-polylines
 * with exact circle-intersection endpoints.
 */
export function clipPolylineUvToDisc(ptsUv, clipR = SHEET.starClipR) {
  if (!ptsUv || ptsUv.length < 2) return [];
  const r2 = clipR * clipR;
  const out = [];
  let cur = [];

  function intersectSegment(a, b) {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const A = dx * dx + dy * dy;
    if (A < 1e-14) return [];
    const B = 2.0 * (a[0] * dx + a[1] * dy);
    const C = a[0] * a[0] + a[1] * a[1] - r2;
    const disc = B * B - 4.0 * A * C;
    if (disc < 0) return [];
    const s = Math.sqrt(disc);
    const t1 = (-B - s) / (2.0 * A);
    const t2 = (-B + s) / (2.0 * A);
    const ts = [];
    if (t1 >= 0 && t1 <= 1) ts.push(t1);
    if (t2 >= 0 && t2 <= 1 && Math.abs(t2 - t1) > 1e-9) ts.push(t2);
    ts.sort((x, y) => x - y);
    return ts.map((t) => [a[0] + t * dx, a[1] + t * dy]);
  }

  for (let i = 0; i < ptsUv.length - 1; i++) {
    const a = ptsUv[i];
    const b = ptsUv[i + 1];
    const inA = (a[0] * a[0] + a[1] * a[1]) <= r2;
    const inB = (b[0] * b[0] + b[1] * b[1]) <= r2;

    if (inA && inB) {
      if (cur.length === 0) cur.push(a);
      cur.push(b);
    } else if (inA && !inB) {
      const hits = intersectSegment(a, b);
      if (cur.length === 0) cur.push(a);
      if (hits.length > 0) cur.push(hits[hits.length - 1]);
      if (cur.length >= 2) out.push(cur);
      cur = [];
    } else if (!inA && inB) {
      const hits = intersectSegment(a, b);
      if (hits.length > 0) cur = [hits[0], b];
      else cur = [b];
    } else {
      const hits = intersectSegment(a, b);
      if (hits.length === 2) {
        out.push([hits[0], hits[1]]);
      }
    }
  }
  if (cur.length >= 2) out.push(cur);
  return out;
}

/**
 * Convert clipped UV polylines into line-segment pairs (Float32Array xyz + entityIndices)
 * ready for `THREE.LineSegments` or thin ribbon quads.
 */
function polylinesUvToSegmentData(polylinesUv, entityIndex, dashSpec = null) {
  const positions = [];
  const entityIndices = [];

  for (let p = 0; p < polylinesUv.length; p++) {
    const poly = polylinesUv[p];
    if (!poly || poly.length < 2) continue;

    if (!dashSpec) {
      for (let i = 0; i < poly.length - 1; i++) {
        const [x0, y0] = uvToMeters(poly[i][0], poly[i][1]);
        const [x1, y1] = uvToMeters(poly[i + 1][0], poly[i + 1][1]);
        positions.push(x0, y0, 0, x1, y1, 0);
        entityIndices.push(entityIndex, entityIndex);
      }
    } else {
      const { dashM, gapM } = dashSpec;
      const period = dashM + gapM;
      let phase = 0.0;
      for (let i = 0; i < poly.length - 1; i++) {
        const [x0, y0] = uvToMeters(poly[i][0], poly[i][1]);
        const [x1, y1] = uvToMeters(poly[i + 1][0], poly[i + 1][1]);
        const segLen = Math.hypot(x1 - x0, y1 - y0);
        if (segLen < 1e-8) continue;
        let walked = 0.0;
        while (walked < segLen - 1e-8) {
          const inDash = phase < dashM;
          const remainInState = inDash ? (dashM - phase) : (period - phase);
          const step = Math.min(segLen - walked, remainInState);
          if (inDash && step > 1e-6) {
            const t0 = walked / segLen;
            const t1 = (walked + step) / segLen;
            positions.push(
              x0 + (x1 - x0) * t0, y0 + (y1 - y0) * t0, 0,
              x0 + (x1 - x0) * t1, y0 + (y1 - y0) * t1, 0,
            );
            entityIndices.push(entityIndex, entityIndex);
          }
          walked += step;
          phase = (phase + step) % period;
        }
      }
    }
  }

  return {
    positions: new Float32Array(positions),
    entityIndices: new Float32Array(entityIndices),
    segmentCount: positions.length / 6,
  };
}

/**
 * Build quiet RA/Dec graticule line segments clipped to `r <= 0.996` (`ENTITY_SLOTS.GRATICULE`).
 * Uses `skyState.graticule` if provided, otherwise analytically computes 15° RA/Dec mesh live!
 */
export function buildGraticuleData(skyState, clipR = SHEET.starClipR) {
  const clippedPolylines = [];
  const rawGrat = skyState.graticule;

  if (rawGrat && (rawGrat.raLines || rawGrat.ra_lines || rawGrat.decCircles || rawGrat.dec_circles)) {
    const raLines = rawGrat.raLines || rawGrat.ra_lines || [];
    const decCircles = rawGrat.decCircles || rawGrat.dec_circles || [];
    for (const item of [...raLines, ...decCircles]) {
      const segs = Array.isArray(item) ? [item] : (item.segments || []);
      for (const seg of segs) {
        clippedPolylines.push(...clipPolylineUvToDisc(seg, clipR));
      }
    }
  } else {
    const latDeg = skyState.latDeg ?? skyState.metadata?.lat_deg ?? 20.7984;
    const lstDeg = skyState.lstDeg ?? skyState.timeState?.lstDeg ?? skyState.metadata?.lst_deg ?? 34.456277;
    const cosLst = Math.cos(lstDeg * DEG2RAD);
    const sinLst = Math.sin(lstDeg * DEG2RAD);
    const cosLat = Math.cos(latDeg * DEG2RAD);
    const sinLat = Math.sin(latDeg * DEG2RAD);

    // 24 RA hour circles (every 15°), Dec -75° to +75°
    for (let ra = 0; ra < 360; ra += 15) {
      const raR = ra * DEG2RAD;
      const cosRa = Math.cos(raR), sinRa = Math.sin(raR);
      const poly = [];
      for (let dec = -75; dec <= 75; dec += 3) {
        const dR = dec * DEG2RAD;
        const [e, n, up] = eqUnitToEnu(
          Math.cos(dR) * cosRa, Math.cos(dR) * sinRa, Math.sin(dR),
          cosLst, sinLst, cosLat, sinLat,
        );
        if (up > -0.15) {
          poly.push(enuToUv(e, n, up));
        } else if (poly.length >= 2) {
          clippedPolylines.push(...clipPolylineUvToDisc(poly, clipR));
          poly.length = 0;
        } else {
          poly.length = 0;
        }
      }
      if (poly.length >= 2) clippedPolylines.push(...clipPolylineUvToDisc(poly, clipR));
    }

    // 11 Declination parallels (-75°..+75° every 15°, skipping 0° which is Celestial Equator)
    for (let dec = -75; dec <= 75; dec += 15) {
      if (dec === 0) continue;
      const dR = dec * DEG2RAD;
      const cosD = Math.cos(dR), sinD = Math.sin(dR);
      const poly = [];
      for (let ra = 0; ra <= 360; ra += 3) {
        const raR = ra * DEG2RAD;
        const [e, n, up] = eqUnitToEnu(
          cosD * Math.cos(raR), cosD * Math.sin(raR), sinD,
          cosLst, sinLst, cosLat, sinLat,
        );
        if (up > -0.15) {
          poly.push(enuToUv(e, n, up));
        } else if (poly.length >= 2) {
          clippedPolylines.push(...clipPolylineUvToDisc(poly, clipR));
          poly.length = 0;
        } else {
          poly.length = 0;
        }
      }
      if (poly.length >= 2) clippedPolylines.push(...clipPolylineUvToDisc(poly, clipR));
    }
  }

  return {
    entityIndex: ENTITY_SLOTS.GRATICULE,
    layerKey: "graticule",
    clippedPolylines,
    ...polylinesUvToSegmentData(clippedPolylines, ENTITY_SLOTS.GRATICULE, null),
  };
}

/**
 * Build fine engraved 5° RA/Dec sub-graticule mesh (intermediate lines at 5° and 10°
 * offsets between the primary 15° graticule lines) PLUS subtle 5° ecliptic graduation
 * micro-ticks, clipped cleanly to `r <= clipR` (`SHEET.starClipR`).
 * Built once on sky geometry update and faded purely on the GPU via `uApertureZoom`.
 */
export function buildSubGraticuleData(skyState, clipR = SHEET.starClipR) {
  const latDeg = skyState.latDeg ?? skyState.metadata?.lat_deg ?? 20.7984;
  const lstDeg = skyState.lstDeg ?? skyState.timeState?.lstDeg ?? skyState.metadata?.lst_deg ?? 34.456277;
  const obliqDeg = skyState.obliquityDeg ?? skyState.timeState?.obliquityDeg ?? skyState.metadata?.obliquity_deg ?? 23.4366;
  const cosLst = Math.cos(lstDeg * DEG2RAD);
  const sinLst = Math.sin(lstDeg * DEG2RAD);
  const cosLat = Math.cos(latDeg * DEG2RAD);
  const sinLat = Math.sin(latDeg * DEG2RAD);
  const cosEps = Math.cos(obliqDeg * DEG2RAD);
  const sinEps = Math.sin(obliqDeg * DEG2RAD);

  const clippedPolylines = [];

  // Intermediate 5° & 10° RA hour circles (skipping multiples of 15° already in primary graticule)
  for (let ra = 0; ra < 360; ra += 5) {
    if (ra % 15 === 0) continue;
    const raR = ra * DEG2RAD;
    const cosRa = Math.cos(raR), sinRa = Math.sin(raR);
    const poly = [];
    for (let dec = -75; dec <= 75; dec += 5) {
      const dR = dec * DEG2RAD;
      const [e, n, up] = eqUnitToEnu(
        Math.cos(dR) * cosRa, Math.cos(dR) * sinRa, Math.sin(dR),
        cosLst, sinLst, cosLat, sinLat,
      );
      if (up > -0.15) {
        poly.push(enuToUv(e, n, up));
      } else if (poly.length >= 2) {
        clippedPolylines.push(...clipPolylineUvToDisc(poly, clipR));
        poly.length = 0;
      } else {
        poly.length = 0;
      }
    }
    if (poly.length >= 2) clippedPolylines.push(...clipPolylineUvToDisc(poly, clipR));
  }

  // Intermediate 5° & 10° Declination parallels (skipping multiples of 15° and 0° equator)
  for (let dec = -75; dec <= 75; dec += 5) {
    if (dec % 15 === 0) continue;
    const dR = dec * DEG2RAD;
    const cosD = Math.cos(dR), sinD = Math.sin(dR);
    const poly = [];
    for (let ra = 0; ra <= 360; ra += 5) {
      const raR = ra * DEG2RAD;
      const [e, n, up] = eqUnitToEnu(
        cosD * Math.cos(raR), cosD * Math.sin(raR), sinD,
        cosLst, sinLst, cosLat, sinLat,
      );
      if (up > -0.15) {
        poly.push(enuToUv(e, n, up));
      } else if (poly.length >= 2) {
        clippedPolylines.push(...clipPolylineUvToDisc(poly, clipR));
        poly.length = 0;
      } else {
        poly.length = 0;
      }
    }
    if (poly.length >= 2) clippedPolylines.push(...clipPolylineUvToDisc(poly, clipR));
  }

  const baseSegs = polylinesUvToSegmentData(clippedPolylines, ENTITY_SLOTS.GRATICULE, null);

  // Subtle 5° ecliptic graduation micro-ticks (at 5° and 10° offsets between 15° major ticks)
  // Sits at `graticule` Z layer below `gc_ecliptic_ko` so ticks emerge cleanly outside both rails!
  const tickPos = [];
  const tickEnt = [];
  const tickHalfLenM = 0.00132;
  const maxTickR = Math.max(0.1, clipR - 0.008);
  for (let lam = 0; lam < 360; lam += 5) {
    if (lam % 15 === 0) continue;
    const lR = lam * DEG2RAD;
    const [e, n, up] = eqUnitToEnu(
      Math.cos(lR), Math.sin(lR) * cosEps, Math.sin(lR) * sinEps,
      cosLst, sinLst, cosLat, sinLat,
    );
    if (up <= 0.01) continue;
    const [u, v] = enuToUv(e, n, up);
    if (Math.hypot(u, v) > maxTickR) continue;
    const lR2 = (lam + 0.5) * DEG2RAD;
    const [e2, n2, up2] = eqUnitToEnu(
      Math.cos(lR2), Math.sin(lR2) * cosEps, Math.sin(lR2) * sinEps,
      cosLst, sinLst, cosLat, sinLat,
    );
    const [u2, v2] = enuToUv(e2, n2, Math.max(0.0, up2));
    const tx = u2 - u;
    const ty = v2 - v;
    const tl = Math.hypot(tx, ty);
    if (tl < 1e-8) continue;
    const nx = -ty / tl;
    const ny = tx / tl;
    const [cxM, cyM] = uvToMeters(u, v);
    const x0 = cxM - nx * tickHalfLenM;
    const y0 = cyM - ny * tickHalfLenM;
    const x1 = cxM + nx * tickHalfLenM;
    const y1 = cyM + ny * tickHalfLenM;
    tickPos.push(x0, y0, 0, x1, y1, 0);
    tickEnt.push(ENTITY_SLOTS.ECLIPTIC, ENTITY_SLOTS.ECLIPTIC);
  }

  const totalPosLen = baseSegs.positions.length + tickPos.length;
  const totalEntLen = baseSegs.entityIndices.length + tickEnt.length;
  const positions = new Float32Array(totalPosLen);
  positions.set(baseSegs.positions, 0);
  if (tickPos.length > 0) positions.set(tickPos, baseSegs.positions.length);

  const entityIndices = new Float32Array(totalEntLen);
  entityIndices.set(baseSegs.entityIndices, 0);
  if (tickEnt.length > 0) entityIndices.set(tickEnt, baseSegs.entityIndices.length);

  return {
    entityIndex: ENTITY_SLOTS.GRATICULE,
    layerKey: "graticule",
    positions,
    entityIndices,
    segmentCount: positions.length / 6,
    eclipticTickCount: tickPos.length / 6,
  };
}

/**
 * Build dashed IAU Delporte constellation boundaries clipped to `r <= 0.996` (`ENTITY_SLOTS.BOUNDARIES`).
 * Accepts either pre-projected `skyState.boundaries` / `skyState.constellation_boundaries`
 * OR J2000 unit-sphere segments in `catalogs.meta.boundaries` (`{ points: [[ex,ey,ez],...] }`) /
 * `catalogs.boundariesJ2000` rotated by column-major `skyState.skyMatrix` (Three.js/GLSL convention)!
 */
export function buildBoundariesData(skyState, catalogs = null, clipR = SHEET.starClipR) {
  const clippedPolylines = [];
  const rawBounds = skyState.boundaries || skyState.constellation_boundaries || null;

  if (rawBounds && rawBounds.length > 0) {
    for (const entry of rawBounds) {
      const segs = Array.isArray(entry) ? [entry] : (entry.segments || []);
      for (const seg of segs) {
        clippedPolylines.push(...clipPolylineUvToDisc(seg, clipR));
      }
    }
  } else {
    const j2000Bounds = catalogs?.meta?.boundaries || catalogs?.skyMeta?.boundaries || catalogs?.boundariesJ2000 || null;
    const M = skyState.skyMatrix; // Column-major 3x3: J2000 -> (East, North, Up)
    if (j2000Bounds && M) {
      for (const entry of j2000Bounds) {
        const segs = entry.points ? [entry.points] : (entry.segments || (Array.isArray(entry) ? [entry] : []));
        for (const seg of segs) {
          const poly = [];
          for (let i = 0; i < seg.length; i++) {
            const [ex, ey, ez] = seg[i];
            const e = M[0] * ex + M[3] * ey + M[6] * ez;
            const n = M[1] * ex + M[4] * ey + M[7] * ez;
            const up = M[2] * ex + M[5] * ey + M[8] * ez;
            if (up > -0.15) {
              poly.push([-e / (1.0 + up), n / (1.0 + up)]);
            } else if (poly.length >= 2) {
              clippedPolylines.push(...clipPolylineUvToDisc(poly, clipR));
              poly.length = 0;
            } else {
              poly.length = 0;
            }
          }
          if (poly.length >= 2) clippedPolylines.push(...clipPolylineUvToDisc(poly, clipR));
        }
      }
    }
  }

  return {
    entityIndex: ENTITY_SLOTS.BOUNDARIES,
    layerKey: "boundaries",
    clippedPolylines,
    ...polylinesUvToSegmentData(clippedPolylines, ENTITY_SLOTS.BOUNDARIES, {
      dashM: 0.0022,
      gapM: 0.0016,
    }),
  };
}
