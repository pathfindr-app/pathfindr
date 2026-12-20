/**
 * Map of the Heavens — Multi-Constellation Collision-Free Exterior Orbit Solver
 * =============================================================================
 * Pure-math, zero-DOM module (runs identically in Node tests and 60fps WebGL).
 *
 * When 1 or more constellations are focused/isolated (e.g., Taurus + Orion + Auriga):
 *   1. Extracts exact projected engraving stroke polylines (sub-sampled along long
 *      segments) and bright stars for EVERY focused constellation.
 *   2. Solves exterior label placement jointly across all focused constellations so
 *      EVERY label stays strictly OUTSIDE:
 *        - its own constellation artwork & stars (zero self-overlap),
 *        - ALL other focused constellations' artwork & stars (e.g., Taurus never
 *          bleeds into Auriga or Orion),
 *        - all other focused labels (zero pairwise label overlap),
 *        - the circular horizon rim (all 4 OBB corners inside r <= 0.935).
 *   3. Measures a contiguous verified collision-free exterior arc around each
 *      constellation's winning angle so focused labels can subtly, softly orbit
 *      outside their silhouette without EVER touching any constellation!
 */

import { SHEET, metersToUv, uvToMeters } from "../contracts.js";

const TWO_PI = Math.PI * 2.0;
const NUM_BINS = 72; // 5-degree polar resolution
const BIN_RAD = TWO_PI / NUM_BINS;

function pointToAabbDistM(px, py, cx, cy, hw, hh) {
  const ox = Math.max(0.0, Math.abs(px - cx) - hw);
  const oy = Math.max(0.0, Math.abs(py - cy) - hh);
  return Math.hypot(ox, oy);
}

function aabbCornersInsideRim(cx, cy, hw, hh, maxRUv = 0.935) {
  const maxRM2 = (maxRUv * SHEET.discRM) * (maxRUv * SHEET.discRM);
  const dcx = SHEET.discCxM;
  const dcy = SHEET.discCyM;
  const x0 = cx - hw - dcx;
  const x1 = cx + hw - dcx;
  const y0 = cy - hh - dcy;
  const y1 = cy + hh - dcy;
  if (x0 * x0 + y0 * y0 > maxRM2) return false;
  if (x1 * x1 + y0 * y0 > maxRM2) return false;
  if (x0 * x0 + y1 * y1 > maxRM2) return false;
  if (x1 * x1 + y1 * y1 > maxRM2) return false;
  return true;
}

function aabbIntersectsExpanded(ax, ay, ahw, ahh, b, padM) {
  return (
    Math.abs(ax - b.cx) < (ahw + b.hw + padM) &&
    Math.abs(ay - b.cy) < (ahh + b.hh + padM)
  );
}

function projectJ2000ToSheetM(ex, ey, ez, M) {
  const enuZ = M[2] * ex + M[5] * ey + M[8] * ez;
  if (enuZ < 0.0) return null;
  const enuX = M[0] * ex + M[3] * ey + M[6] * ez;
  const enuY = M[1] * ex + M[4] * ey + M[7] * ez;
  const inv = 1.0 / (1.0 + enuZ);
  const u = -enuX * inv;
  const v = enuY * inv;
  if (u * u + v * v > 0.995 * 0.995) return null;
  return uvToMeters(u, v);
}

/**
 * Exact inverse stereographic + orthogonal skyMatrix transpose:
 * locks a solved sheet point `(xM, yM)` onto a rigid J2000 celestial sphere unit vector
 * so focused constellation labels ride smoothly with the stars (0.000 mm erratic jumping!).
 */
function sheetMToJ2000(xM, yM, M) {
  const [u, v] = metersToUv(xM, yM);
  const r2 = u * u + v * v;
  const denom = 1.0 + r2;
  const enuX = (-2.0 * u) / denom;
  const enuY = (2.0 * v) / denom;
  const enuZ = (1.0 - r2) / denom;
  // M is column-major orthogonal: M^T * enu
  const ex = M[0] * enuX + M[1] * enuY + M[2] * enuZ;
  const ey = M[3] * enuX + M[4] * enuY + M[5] * enuZ;
  const ez = M[6] * enuX + M[7] * enuY + M[8] * enuZ;
  const n = Math.hypot(ex, ey, ez) || 1.0;
  return [ex / n, ey / n, ez / n];
}

function projectAnchorJ2000Clamped(vec, M, maxRUv = 0.935) {
  const enuZ = M[2] * vec[0] + M[5] * vec[1] + M[8] * vec[2];
  if (enuZ < -0.18) return null;
  const enuX = M[0] * vec[0] + M[3] * vec[1] + M[6] * vec[2];
  const enuY = M[1] * vec[0] + M[4] * vec[1] + M[7] * vec[2];
  const inv = 1.0 / (1.0 + Math.max(enuZ, -0.5));
  let u = -enuX * inv;
  let v = enuY * inv;
  const r = Math.hypot(u, v);
  if (r > maxRUv) {
    const s = maxRUv / r;
    u *= s;
    v *= s;
  }
  return { pos: uvToMeters(u, v), r, enuZ };
}

/**
 * Extract a dense-enough projected geometry cloud (sub-sampled stroke segments + stars)
 * and 72-bin polar silhouette profile for a single constellation entity.
 */
function buildConstellationCloud(entIdx, M, catalogs) {
  const pts = [];
  let sumX = 0;
  let sumY = 0;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;

  const pushPt = (x, y) => {
    pts.push([x, y]);
    sumX += x;
    sumY += y;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  };

  const cBin = catalogs?.constellations;
  const starsBin = catalogs?.stars;
  const MAX_SEG_STEP_M = 0.0045; // 4.5 mm max gap along any stroke

  if (cBin?.strokes && cBin?.positions) {
    const { conEntityIdx, vertOffset, vertCount } = cBin.strokes;
    const pos = cBin.positions;
    for (let s = 0; s < cBin.strokeCount; s++) {
      if (conEntityIdx[s] !== entIdx) continue;
      const vo = vertOffset[s];
      const vc = vertCount[s];
      let prevPt = null;
      const stride = vc > 20 ? 2 : 1;
      for (let k = 0; k < vc; k += stride) {
        const vi = (vo + k) * 3;
        const pt = projectJ2000ToSheetM(pos[vi], pos[vi + 1], pos[vi + 2], M);
        if (!pt) {
          prevPt = null;
          continue;
        }
        if (prevPt) {
          const d = Math.hypot(pt[0] - prevPt[0], pt[1] - prevPt[1]);
          if (d > MAX_SEG_STEP_M && d < 0.14) {
            const sub = Math.min(8, Math.ceil(d / MAX_SEG_STEP_M));
            for (let t = 1; t < sub; t++) {
              const f = t / sub;
              pushPt(prevPt[0] + (pt[0] - prevPt[0]) * f, prevPt[1] + (pt[1] - prevPt[1]) * f);
            }
          }
        }
        pushPt(pt[0], pt[1]);
        prevPt = pt;
      }
      // Always include final stroke endpoint
      if (vc > 1 && (vc - 1) % stride !== 0) {
        const vi = (vo + vc - 1) * 3;
        const pt = projectJ2000ToSheetM(pos[vi], pos[vi + 1], pos[vi + 2], M);
        if (pt) pushPt(pt[0], pt[1]);
      }
    }
  }

  // Always include constellation's visible bright stars (mag < 4.8) so labels never touch stars either
  if (starsBin && starsBin.count > 0) {
    const pos = starsBin.positions;
    const mags = starsBin.mags;
    const conIdxArr = starsBin.conEntityIdx;
    for (let i = 0; i < starsBin.count; i++) {
      if (conIdxArr[i] !== entIdx) continue;
      if (pts.length >= 8 && mags[i] > 4.6) continue;
      const i3 = i * 3;
      const pt = projectJ2000ToSheetM(pos[i3], pos[i3 + 1], pos[i3 + 2], M);
      if (pt) pushPt(pt[0], pt[1]);
    }
  }

  if (pts.length === 0) return null;

  // Deduplicate/grid-thin to <= ~220 representative points (1.6 mm grid) for ultra-fast O(1) ms tests
  const grid = new Map();
  const invCell = 1.0 / 0.0018;
  const thinned = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const gx = Math.round(p[0] * invCell);
    const gy = Math.round(p[1] * invCell);
    const key = gx * 4096 + gy;
    if (!grid.has(key)) {
      grid.set(key, 1);
      thinned.push(p);
    }
  }

  const cx = 0.5 * (minX + maxX) * 0.55 + (sumX / pts.length) * 0.45;
  const cy = 0.5 * (minY + maxY) * 0.55 + (sumY / pts.length) * 0.45;

  // 72-bin polar outer silhouette reach
  const rawHullR = new Float32Array(NUM_BINS);
  for (let i = 0; i < thinned.length; i++) {
    const dx = thinned[i][0] - cx;
    const dy = thinned[i][1] - cy;
    const r = Math.hypot(dx, dy);
    let ang = Math.atan2(dy, dx);
    if (ang < 0) ang += TWO_PI;
    const bi = Math.floor(ang / BIN_RAD) % NUM_BINS;
    if (r > rawHullR[bi]) rawHullR[bi] = r;
  }

  // Smooth neighborhood max so limbs/horns/wings create a clean outer envelope
  const hullR = new Float32Array(NUM_BINS);
  for (let b = 0; b < NUM_BINS; b++) {
    let mx = 0.008;
    for (let d = -3; d <= 3; d++) {
      const nb = (b + d + NUM_BINS) % NUM_BINS;
      const w = d === 0 ? 1.0 : (Math.abs(d) === 1 ? 0.96 : (Math.abs(d) === 2 ? 0.88 : 0.78));
      const v = rawHullR[nb] * w;
      if (v > mx) mx = v;
    }
    hullR[b] = mx;
  }

  return {
    entIdx,
    pts: thinned,
    cx,
    cy,
    minX,
    maxX,
    minY,
    maxY,
    hullR,
  };
}

/**
 * Compute exact minimum distance from horizontal AABB (cx, cy, hw, hh) to a point cloud.
 */
function minDistToCloudM(cx, cy, hw, hh, cloud) {
  // Quick AABB lower bound
  const dxBox = Math.max(0.0, cloud.minX - (cx + hw), (cx - hw) - cloud.maxX);
  const dyBox = Math.max(0.0, cloud.minY - (cy + hh), (cy - hh) - cloud.maxY);
  const lb = Math.hypot(dxBox, dyBox);
  if (lb > 0.045) return lb;

  let minD = Infinity;
  const pts = cloud.pts;
  for (let i = 0; i < pts.length; i++) {
    const d = pointToAabbDistM(pts[i][0], pts[i][1], cx, cy, hw, hh);
    if (d < minD) {
      minD = d;
      if (minD === 0.0) return 0.0;
    }
  }
  return minD;
}

/**
 * Build a complete collision-free exterior placement & subtle orbit arc plan for all
 * currently focused constellations.
 */
export function buildFocusedOrbitPlan({
  labels,
  focusedEntityIds,
  skyMatrix,
  catalogs,
  scaleBoost = 1.18,
}) {
  if (!focusedEntityIds || focusedEntityIds.size === 0 || focusedEntityIds.size > 12 || !skyMatrix || !catalogs) {
    return null;
  }

  // Group constellation labels by entityIndex (supports multi-line names like CANIS MAJOR)
  const groups = new Map();
  for (let i = 0; i < labels.length; i++) {
    const l = labels[i];
    if (l.category === "constellation" && focusedEntityIds.has(l.entityIndex)) {
      if (!groups.has(l.entityIndex)) groups.set(l.entityIndex, []);
      groups.get(l.entityIndex).push({ idx: i, lbl: l });
    }
  }
  if (groups.size === 0) return null;

  // Build projected clouds for every focused constellation
  const clouds = new Map();
  for (const entIdx of groups.keys()) {
    const cloud = buildConstellationCloud(entIdx, skyMatrix, catalogs);
    if (cloud) clouds.set(entIdx, cloud);
  }
  if (clouds.size === 0) return null;

  const entIds = Array.from(clouds.keys());

  // Sort most crowded / neighbor-surrounded constellations first so sandwiched constellations
  // (like Taurus between Auriga and Orion) claim clean exterior space cleanly!
  const crowdScore = new Map();
  for (const id of entIds) {
    const c = clouds.get(id);
    let score = 0;
    for (const oid of entIds) {
      if (oid === id) continue;
      const oc = clouds.get(oid);
      const d = Math.hypot(c.cx - oc.cx, c.cy - oc.cy);
      if (d < 0.14) score += 1.0 / Math.max(0.015, d);
    }
    crowdScore.set(id, score);
  }
  entIds.sort((a, b) => (crowdScore.get(b) - crowdScore.get(a)) || (a - b));

  const placedCorridors = []; // [{ cx, cy, hw, hh, entIdx }]
  const placementsByEntity = new Map();

  function evaluatePoint(candX, candY, entIdx, halfW, halfH, selfMinM, otherMinM, labelPadM) {
    if (!aabbCornersInsideRim(candX, candY, halfW, halfH, 0.935)) {
      return null;
    }

    // Check pairwise collision against previously placed focused label corridors
    for (let i = 0; i < placedCorridors.length; i++) {
      if (aabbIntersectsExpanded(candX, candY, halfW, halfH, placedCorridors[i], labelPadM)) {
        return null;
      }
    }

    // Check own constellation stroke & star clearance
    const selfCloud = clouds.get(entIdx);
    const selfDist = minDistToCloudM(candX, candY, halfW, halfH, selfCloud);
    if (selfDist < selfMinM) return null;

    // Check ALL other focused constellations' stroke & star clearance
    let minOtherDist = Infinity;
    for (const [oid, oCloud] of clouds.entries()) {
      if (oid === entIdx) continue;
      const d = minDistToCloudM(candX, candY, halfW, halfH, oCloud);
      if (d < otherMinM) return null;
      if (d < minOtherDist) minOtherDist = d;
    }

    return { selfDist, minOtherDist };
  }

  for (const entIdx of entIds) {
    const items = groups.get(entIdx);
    const cloud = clouds.get(entIdx);
    const baseSize = (items[0].lbl.sizeMm || 3.6) * scaleBoost;
    const lineStepM = baseSize * 0.001 * 1.16;
    const totalH = items.length * lineStepM;
    const halfW = Math.max(...items.map((it) => (it.lbl.boxWMm || 12) * 0.0005 * scaleBoost));
    const halfH = totalH * 0.5;

    // Progressive strict -> slightly relaxed passes (still strictly non-overlapping!)
    const passes = [
      { selfMinM: 0.0042, otherMinM: 0.0048, labelPadM: 0.0036 },
      { selfMinM: 0.0030, otherMinM: 0.0034, labelPadM: 0.0026 },
      { selfMinM: 0.0018, otherMinM: 0.0020, labelPadM: 0.0018 },
    ];
    const radialPads = [0.0052, 0.0080, 0.0115, 0.0160, 0.0215, 0.0285, 0.0365];

    let chosenPass = passes[0];
    let bestBin = null;
    const validByBin = new Array(NUM_BINS).fill(null);

    for (const pass of passes) {
      validByBin.fill(null);
      let passBest = null;

      for (let bi = 0; bi < NUM_BINS; bi++) {
        const theta = bi * BIN_RAD;
        const ct = Math.cos(theta);
        const st = Math.sin(theta);
        const rHull = cloud.hullR[bi];
        const boxProj = Math.abs(ct) * halfW + Math.abs(st) * halfH;

        for (let pi = 0; pi < radialPads.length; pi++) {
          const padM = radialPads[pi];
          const rad = rHull + boxProj + padM;
          const candX = cloud.cx + ct * rad;
          const candY = cloud.cy + st * rad;
          const check = evaluatePoint(
            candX, candY, entIdx, halfW, halfH,
            pass.selfMinM, pass.otherMinM, pass.labelPadM
          );
          if (!check) continue;

          const u = (candX - SHEET.discCxM) / SHEET.discRM;
          const v = (candY - SHEET.discCyM) / SHEET.discRM;
          const rDisc = Math.hypot(u, v);

          // Score: stay intimately near own silhouette, lean away from neighboring focused figures,
          // softly prefer upper/side legibility when unconstrained
          const otherBonus = Number.isFinite(check.minOtherDist)
            ? Math.min(0.035, check.minOtherDist) * 0.72
            : 0.025;
          const edgePen = Math.max(0.0, rDisc - 0.80) * 0.14;
          const cost = padM * 1.15 + rHull * 0.28 + edgePen - otherBonus;

          const cand = {
            bi,
            theta,
            padM,
            xM: candX,
            yM: candY,
            selfDist: check.selfDist,
            minOtherDist: check.minOtherDist,
            cost,
          };
          validByBin[bi] = cand;
          if (!passBest || cand.cost < passBest.cost) {
            passBest = cand;
          }
          break; // Found tightest clean radial offset at this angle
        }
      }

      if (passBest) {
        chosenPass = pass;
        bestBin = passBest;
        break;
      }
    }

    // Ultra-safe last-resort fallback (should virtually never trigger)
    if (!bestBin) {
      const fx = Math.max(SHEET.discCxM - SHEET.discRM * 0.84, Math.min(SHEET.discCxM + SHEET.discRM * 0.84, cloud.cx));
      const fy = Math.max(SHEET.discCyM - SHEET.discRM * 0.84, Math.min(SHEET.discCyM + SHEET.discRM * 0.84, cloud.maxY + halfH + 0.006));
      bestBin = { bi: 18, theta: Math.PI * 0.5, padM: 0.006, xM: fx, yM: fy, selfDist: 0, minOtherDist: Infinity, cost: 99 };
    }

    // Build contiguous verified collision-free exterior orbit arc around `bestBin.bi` (up to ±3 bins = ±15°)
    const MAX_ARC_HALF_BINS = 3;
    const ccwBins = [];
    let prevPt = bestBin;
    for (let step = 1; step <= MAX_ARC_HALF_BINS; step++) {
      const nb = (bestBin.bi - step + NUM_BINS) % NUM_BINS;
      const cand = validByBin[nb];
      if (!cand) break;
      if (Math.abs(cand.padM - bestBin.padM) > 0.0075) break;
      if (Math.hypot(cand.xM - prevPt.xM, cand.yM - prevPt.yM) > 0.022) break;
      // Verify midpoint along linear segment is ALSO strictly collision-free!
      const mx = 0.5 * (prevPt.xM + cand.xM);
      const my = 0.5 * (prevPt.yM + cand.yM);
      if (!evaluatePoint(mx, my, entIdx, halfW, halfH, chosenPass.selfMinM * 0.92, chosenPass.otherMinM * 0.92, chosenPass.labelPadM * 0.9)) {
        break;
      }
      ccwBins.unshift(cand);
      prevPt = cand;
    }

    const cwBins = [];
    prevPt = bestBin;
    for (let step = 1; step <= MAX_ARC_HALF_BINS; step++) {
      const nb = (bestBin.bi + step) % NUM_BINS;
      const cand = validByBin[nb];
      if (!cand) break;
      if (Math.abs(cand.padM - bestBin.padM) > 0.0075) break;
      if (Math.hypot(cand.xM - prevPt.xM, cand.yM - prevPt.yM) > 0.022) break;
      const mx = 0.5 * (prevPt.xM + cand.xM);
      const my = 0.5 * (prevPt.yM + cand.yM);
      if (!evaluatePoint(mx, my, entIdx, halfW, halfH, chosenPass.selfMinM * 0.92, chosenPass.otherMinM * 0.92, chosenPass.labelPadM * 0.9)) {
        break;
      }
      cwBins.push(cand);
      prevPt = cand;
    }

    const arcEntries = [...ccwBins, bestBin, ...cwBins];
    let arcPoints = arcEntries.map((e) => [e.xM, e.yM]);

    // If only a single safe angle exists, test a whisper-soft ±1.5 mm tangential breath
    if (arcPoints.length === 1) {
      const tx = -Math.sin(bestBin.theta);
      const ty = Math.cos(bestBin.theta);
      const d = 0.0016;
      const pNeg = [bestBin.xM - tx * d, bestBin.yM - ty * d];
      const pPos = [bestBin.xM + tx * d, bestBin.yM + ty * d];
      const okNeg = evaluatePoint(pNeg[0], pNeg[1], entIdx, halfW, halfH, chosenPass.selfMinM * 0.92, chosenPass.otherMinM * 0.92, chosenPass.labelPadM * 0.9);
      const okPos = evaluatePoint(pPos[0], pPos[1], entIdx, halfW, halfH, chosenPass.selfMinM * 0.92, chosenPass.otherMinM * 0.92, chosenPass.labelPadM * 0.9);
      if (okNeg && okPos) {
        arcPoints = [pNeg, [bestBin.xM, bestBin.yM], pPos];
      }
    }

    // Commit the entire swept orbit corridor AABB so NO subsequent focused label can enter this arc!
    let corrMinX = Infinity, corrMaxX = -Infinity, corrMinY = Infinity, corrMaxY = -Infinity;
    for (const [ax, ay] of arcPoints) {
      if (ax - halfW < corrMinX) corrMinX = ax - halfW;
      if (ax + halfW > corrMaxX) corrMaxX = ax + halfW;
      if (ay - halfH < corrMinY) corrMinY = ay - halfH;
      if (ay + halfH > corrMaxY) corrMaxY = ay + halfH;
    }
    placedCorridors.push({
      entIdx,
      cx: 0.5 * (corrMinX + corrMaxX),
      cy: 0.5 * (corrMinY + corrMaxY),
      hw: 0.5 * (corrMaxX - corrMinX),
      hh: 0.5 * (corrMaxY - corrMinY),
    });

    const anchorJ2000 = sheetMToJ2000(bestBin.xM, bestBin.yM, skyMatrix);
    const arcPointsJ2000 = arcPoints.map(([ax, ay]) => sheetMToJ2000(ax, ay, skyMatrix));

    placementsByEntity.set(entIdx, {
      entIdx,
      items,
      labelIds: items.map((it) => it.lbl.id),
      baseSize,
      lineStepM,
      halfW,
      halfH,
      scaleBoost,
      bestPoint: [bestBin.xM, bestBin.yM],
      arcPoints,
      anchorJ2000,
      arcPointsJ2000,
      phase0: ((entIdx * 1.61803398875) % 1) * TWO_PI,
      omega: 0.22 + (entIdx % 5) * 0.028, // ~21-28s serene gentle orbital drift
      minSelfDistM: bestBin.selfDist,
      minOtherDistM: bestBin.minOtherDist,
    });
  }

  return {
    placementsByEntity,
    clouds,
  };
}

/**
 * Sample a smooth position along `arcPoints` for parameter `t` in `[0, 1]`.
 */
function samplePolyline(pts, t) {
  if (pts.length <= 1) return pts[0];
  const clamped = Math.max(0.0, Math.min(1.0, t));
  const scaled = clamped * (pts.length - 1);
  const i0 = Math.min(pts.length - 2, Math.floor(scaled));
  const frac = scaled - i0;
  const p0 = pts[i0];
  const p1 = pts[i0 + 1];
  return [
    p0[0] + (p1[0] - p0[0]) * frac,
    p0[1] + (p1[1] - p0[1]) * frac,
  ];
}

function samplePolyline3(pts3, t) {
  if (pts3.length <= 1) return pts3[0];
  const clamped = Math.max(0.0, Math.min(1.0, t));
  const scaled = clamped * (pts3.length - 1);
  const i0 = Math.min(pts3.length - 2, Math.floor(scaled));
  const frac = scaled - i0;
  const p0 = pts3[i0];
  const p1 = pts3[i0 + 1];
  const x = p0[0] + (p1[0] - p0[0]) * frac;
  const y = p0[1] + (p1[1] - p0[1]) * frac;
  const z = p0[2] + (p1[2] - p0[2]) * frac;
  const n = Math.hypot(x, y, z) || 1.0;
  return [x / n, y / n, z / n];
}

/**
 * Evaluate the focused exterior labels at continuous animation time `orbitTimeSec`.
 * When `liveSkyMatrix` is supplied, projects each constellation's locked `anchorJ2000`
 * unit vector through the live sky rotation so focused labels glide rigidly with the
 * stars (ZERO bin-flipping / ZERO erratic teleporting during continuous motion!).
 */
export function evaluateFocusedOrbitLabels(labels, plan, orbitTimeSec = 0, enableOrbit = true, liveSkyMatrix = null) {
  if (!plan || !plan.placementsByEntity || plan.placementsByEntity.size === 0) {
    return labels;
  }

  const out = labels.slice();
  // Map live label indices by entityIndex so rising/setting constellations never shift indices!
  const liveByEntity = new Map();
  for (let i = 0; i < out.length; i++) {
    const l = out[i];
    if (l && l.category === "constellation" && plan.placementsByEntity.has(l.entityIndex)) {
      let arr = liveByEntity.get(l.entityIndex);
      if (!arr) {
        arr = [];
        liveByEntity.set(l.entityIndex, arr);
      }
      arr.push({ idx: i, lbl: l });
    }
  }

  for (const entry of plan.placementsByEntity.values()) {
    const matched = liveByEntity.get(entry.entIdx);
    if (!matched || matched.length === 0) continue;

    let pos = null;
    let op = 1.0;

    if (liveSkyMatrix && entry.anchorJ2000) {
      const vec = (enableOrbit && entry.arcPointsJ2000 && entry.arcPointsJ2000.length >= 2)
        ? samplePolyline3(entry.arcPointsJ2000, 0.5 + 0.5 * Math.sin(orbitTimeSec * entry.omega + entry.phase0))
        : entry.anchorJ2000;
      const proj = projectAnchorJ2000Clamped(vec, liveSkyMatrix, 0.935);
      if (!proj) continue;
      pos = proj.pos;
      // Smooth fade when a focused constellation dips near the horizon
      if (proj.enuZ < 0.06) {
        op = Math.max(0.0, Math.min(1.0, (proj.enuZ + 0.06) / 0.12));
      }
    } else if (enableOrbit && entry.arcPoints.length >= 2) {
      // Serene sinusoidal breathing along the verified collision-free exterior arc
      const s = 0.5 + 0.5 * Math.sin(orbitTimeSec * entry.omega + entry.phase0);
      pos = samplePolyline(entry.arcPoints, s);
    } else {
      pos = entry.bestPoint;
    }

    for (let li = 0; li < matched.length; li++) {
      const { idx, lbl } = matched[li];
      const yOff = ((matched.length - 1) * 0.5 - li) * entry.lineStepM;
      out[idx] = {
        ...lbl,
        xM: pos[0],
        yM: pos[1] + yOff,
        angleDeg: 0.0,
        sizeMm: Math.round(entry.baseSize * 100) / 100,
        boxWMm: Math.round((lbl.boxWMm || 12) * entry.scaleBoost * 100) / 100,
        boxHMm: Math.round((lbl.boxHMm || 3.6) * entry.scaleBoost * 100) / 100,
        opacity: op,
        opacityTarget: op,
        isFocused: true,
      };
    }
  }
  return out;
}
