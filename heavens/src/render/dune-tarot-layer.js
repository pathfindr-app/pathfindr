/**
 * Map of the Heavens — Bespoke Dune Tarot 3D Embossed Astrolabe & Arrakis/Canopus Layer
 * ======================================================================================
 * Original sacred-geometry Arrakis / Dune Tarot vector filigree rendered in
 * physical sheet meters with the shared PBR foil-ink shader so it embosses
 * natively in 3/4 Oblique Relief, responds to raking gallery light, and exports
 * razor-sharp in Clean Print Studio.
 *
 * Includes:
 *   1. Clean Horizon-Ring Arrakis Astrolabe filigree sized strictly inside the
 *      classic double-stroke neatline (zero cluttered corner arrows/brackets)
 *      with generous breathing room above Ephemeris.
 *   2. Engraved Arrakis Planet + Twin Moons (Krelln & Arvon / Muad'Dib) orbital
 *      symbols at the 12 o'clock Zenith Crest, 6 o'clock South Crest, East/West
 *      cardinals, and Top-Center Horizon Crest.
 *   3. Live real-galaxy Canopus (Alpha Carinae, HIP 30438 — Arrakis's home star)
 *      sky marker projected dynamically through `skyMatrix` (orbital reticle when
 *      above horizon, directional horizon-rim beacon when below horizon).
 */

import * as THREE from "../../../vendor/three.module.js";
import { ENTITY_SLOTS, SHEET, uvToMeters } from "../contracts.js";
import { CANOPUS_ARRAKIS_LORE } from "../ui/dune-showing.js";

const DEG2RAD = Math.PI / 180.0;

function createStripBuilder() {
  const positions = [];
  const normals = [];
  const entityIndices = [];
  const indices = [];
  let vertCount = 0;

  function addQuad(x0, y0, x1, y1, x2, y2, x3, y3, zTop = 0.00008, entityIdx = ENTITY_SLOTS.BACKGROUND) {
    const base = vertCount;
    positions.push(
      x0, y0, zTop,
      x1, y1, zTop,
      x2, y2, zTop,
      x3, y3, zTop
    );
    for (let i = 0; i < 4; i++) {
      normals.push(0, 0, 1);
      entityIndices.push(entityIdx);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    vertCount += 4;
  }

  function addSegment(x0, y0, x1, y1, widthMm = 0.35, zTop = 0.00008) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    if (len < 1e-7) return;
    const hw = widthMm * 0.0005;
    const nx = (-dy / len) * hw;
    const ny = (dx / len) * hw;
    addQuad(
      x0 - nx, y0 - ny,
      x1 - nx, y1 - ny,
      x1 + nx, y1 + ny,
      x0 + nx, y0 + ny,
      zTop
    );
  }

  function addPolyline(pts, widthMm = 0.35, closed = false, zTop = 0.00008) {
    const n = pts.length;
    if (n < 2) return;
    const segs = closed ? n : n - 1;
    for (let i = 0; i < segs; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % n];
      addSegment(a[0], a[1], b[0], b[1], widthMm, zTop);
    }
  }

  function addArc(cx, cy, r, startDeg, endDeg, widthMm = 0.32, steps = 48, zTop = 0.00008) {
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const rad = (startDeg + (endDeg - startDeg) * t) * DEG2RAD;
      pts.push([cx + Math.cos(rad) * r, cy + Math.sin(rad) * r]);
    }
    addPolyline(pts, widthMm, false, zTop);
  }

  function addCircle(cx, cy, r, widthMm = 0.30, steps = 40, zTop = 0.00008) {
    const pts = [];
    for (let i = 0; i < steps; i++) {
      const rad = (i / steps) * Math.PI * 2;
      pts.push([cx + Math.cos(rad) * r, cy + Math.sin(rad) * r]);
    }
    addPolyline(pts, widthMm, true, zTop);
  }

  function addFilledDisc(cx, cy, r, steps = 20, zTop = 0.00009) {
    const base = vertCount;
    positions.push(cx, cy, zTop);
    normals.push(0, 0, 1);
    entityIndices.push(ENTITY_SLOTS.BACKGROUND);
    vertCount += 1;
    for (let i = 0; i < steps; i++) {
      const rad = (i / steps) * Math.PI * 2;
      positions.push(cx + Math.cos(rad) * r, cy + Math.sin(rad) * r, zTop);
      normals.push(0, 0, 1);
      entityIndices.push(ENTITY_SLOTS.BACKGROUND);
      vertCount += 1;
    }
    for (let i = 0; i < steps; i++) {
      const next = (i + 1) % steps;
      indices.push(base, base + 1 + i, base + 1 + next);
    }
  }

  function addFilledDiamond(cx, cy, rx, ry, rotRad = 0, zTop = 0.00009) {
    const c = Math.cos(rotRad);
    const s = Math.sin(rotRad);
    const pt = (lx, ly) => [cx + lx * c - ly * s, cy + lx * s + ly * c];
    const p0 = pt(0, ry);
    const p1 = pt(rx, 0);
    const p2 = pt(0, -ry);
    const p3 = pt(-rx, 0);
    addQuad(p0[0], p0[1], p1[0], p1[1], p2[0], p2[1], p3[0], p3[1], zTop);
  }

  function addOutlineDiamond(cx, cy, rx, ry, widthMm = 0.32, rotRad = 0, zTop = 0.00008) {
    const c = Math.cos(rotRad);
    const s = Math.sin(rotRad);
    const pt = (lx, ly) => [cx + lx * c - ly * s, cy + lx * s + ly * c];
    addPolyline([pt(0, ry), pt(rx, 0), pt(0, -ry), pt(-rx, 0)], widthMm, true, zTop);
  }

  function addCrescent(cx, cy, rOuter, offsetX, widthMm = 0.28, steps = 24, zTop = 0.00008) {
    const startDeg = offsetX >= 0 ? 52 : 128;
    const endDeg = offsetX >= 0 ? 308 : 232;
    addArc(cx, cy, rOuter, startDeg, endDeg, widthMm, steps, zTop);
    const innerR = rOuter * 0.84;
    addArc(cx + offsetX, cy, innerR, startDeg + 14, endDeg - 14, widthMm * 0.85, steps, zTop);
  }

  /**
   * Engraved Arrakis Planet + Twin Moons (Krelln & Arvon / Muad'Dib) emblem.
   */
  function addArrakisSystemEmblem(cx, cy, scale = 1.0, rotRad = 0, zTop = 0.000085) {
    const c = Math.cos(rotRad);
    const s = Math.sin(rotRad);
    const xf = (lx, ly) => [cx + lx * c - ly * s, cy + lx * s + ly * c];

    const rPlanet = 0.0030 * scale;
    // Central desert planet Arrakis with subtle tilted orbital ellipse & dune meridian
    addCircle(cx, cy, rPlanet, 0.30 * Math.max(0.75, scale), 28, zTop);
    const eqPts = [];
    for (let i = 0; i <= 14; i++) {
      const u = (i / 14) * 2 - 1;
      const lx = u * rPlanet * 0.94;
      const ly = Math.sin(u * Math.PI) * rPlanet * 0.28;
      eqPts.push(xf(lx, ly));
    }
    addPolyline(eqPts, 0.20 * Math.max(0.75, scale), false, zTop);

    // Sweeping twin-moon orbital ring around Arrakis
    const orbPts = [];
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const lx = Math.cos(a) * rPlanet * 2.15;
      const ly = Math.sin(a) * rPlanet * 0.68;
      orbPts.push(xf(lx, ly));
    }
    addPolyline(orbPts, 0.18 * Math.max(0.75, scale), true, zTop);

    // First Moon: Krelln (larger waxing crescent at upper-left)
    const [m1x, m1y] = xf(-rPlanet * 1.92, rPlanet * 0.42);
    addCircle(m1x, m1y, rPlanet * 0.42, 0.24 * Math.max(0.75, scale), 18, zTop);
    addFilledDisc(m1x - rPlanet * 0.12 * c, m1y - rPlanet * 0.12 * s, rPlanet * 0.20, 12, zTop);

    // Second Moon: Arvon / Muad'Dib (smaller gleaming moon at lower-right)
    const [m2x, m2y] = xf(rPlanet * 1.82, -rPlanet * 0.40);
    addFilledDisc(m2x, m2y, rPlanet * 0.28, 14, zTop);
    addCircle(m2x, m2y, rPlanet * 0.48, 0.18 * Math.max(0.75, scale), 16, zTop);
  }

  function toBufferGeometry() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute("aEntityIndex", new THREE.Float32BufferAttribute(entityIndices, 1));
    geo.setIndex(indices);
    geo.computeBoundingSphere();
    return geo;
  }

  return {
    addSegment,
    addPolyline,
    addArc,
    addCircle,
    addFilledDisc,
    addFilledDiamond,
    addOutlineDiamond,
    addCrescent,
    addArrakisSystemEmblem,
    toBufferGeometry,
  };
}

/**
 * Build the Horizon-Ring Arrakis Astrolabe filigree (sized dynamically from SHEET.discOuterRimRM
 * so the whole greater circle fits cleanly inside the double-stroke rectangle with breathing room!).
 */
function buildAstrolabeRingGeometry() {
  const b = createStripBuilder();
  const cx = SHEET.discCxM;
  const cy = SHEET.discCyM;
  const rOuterRim = SHEET.discOuterRimRM;          // 0.1638 m
  const rAstrolabe = rOuterRim + 0.0074;           // 0.1712 m — >11 mm inside 0.1825 m inner neatline!

  // 1. Segmented outer sacred-geometry astrolabe arcs (cleanly open around arched titles & cardinals)
  b.addArc(cx, cy, rAstrolabe, 8.0, 35.0, 0.28, 28);
  b.addArc(cx, cy, rAstrolabe, 145.0, 172.0, 0.28, 28);
  b.addArc(cx, cy, rAstrolabe, 188.0, 218.0, 0.28, 32);
  b.addArc(cx, cy, rAstrolabe, 232.0, 260.0, 0.28, 30);
  b.addArc(cx, cy, rAstrolabe, 280.0, 308.0, 0.28, 30);
  b.addArc(cx, cy, rAstrolabe, 322.0, 352.0, 0.28, 32);

  // Delicate companion inner desert hairline hugging the outer horizon rim
  b.addArc(cx, cy, rOuterRim + 0.0014, 11.0, 36.0, 0.18, 24);
  b.addArc(cx, cy, rOuterRim + 0.0014, 144.0, 169.0, 0.18, 24);
  b.addArc(cx, cy, rOuterRim + 0.0014, 191.0, 259.0, 0.18, 38);
  b.addArc(cx, cy, rOuterRim + 0.0014, 281.0, 349.0, 0.18, 38);

  // 2. 12 o'clock Zenith Crest (90°): Arrakis Planet + Twin Moons (Krelln & Arvon)
  const nY = cy + rOuterRim + 0.0148;
  b.addArrakisSystemEmblem(cx, nY, 0.92, 0.0);
  b.addSegment(cx, cy + rOuterRim + 0.0005, cx, nY - 0.0044, 0.22);

  // 3. 6 o'clock South Crest (270°): Compact Arrakis Planet + Twin Moons (strictly clear above Ephemeris!)
  const sY = cy - rAstrolabe;
  b.addArrakisSystemEmblem(cx, sY, 0.72, 0.0);
  for (const angDeg of [262.0, 278.0]) {
    const rad = angDeg * DEG2RAD;
    b.addSegment(
      cx + Math.cos(rad) * (rAstrolabe - 0.0016),
      cy + Math.sin(rad) * (rAstrolabe - 0.0016),
      cx + Math.cos(rad) * (rAstrolabe + 0.0024),
      cy + Math.sin(rad) * (rAstrolabe + 0.0024),
      0.22
    );
  }

  // 4. East (180°) & West (0°) compact Arrakis twin-moon horizontal seals (safely inside ±0.1825 m neatline!)
  for (const dir of [-1, 1]) {
    const px = cx + dir * (rOuterRim + 0.0068);
    b.addCircle(px, cy, 0.0021, 0.24, 20);
    b.addFilledDisc(px, cy + 0.0042, 0.00085, 12);
    b.addFilledDisc(px, cy - 0.0042, 0.00065, 12);
  }

  // 5. Lower intercardinal Tarot Diamonds (SW 225° & SE 315°)
  for (const deg of [225.0, 315.0]) {
    const rad = deg * DEG2RAD;
    const px = cx + Math.cos(rad) * rAstrolabe;
    const py = cy + Math.sin(rad) * rAstrolabe;
    b.addOutlineDiamond(px, py, 0.0024, 0.0046, 0.26, rad - Math.PI * 0.5);
    b.addFilledDiamond(px, py, 0.0009, 0.0018, rad - Math.PI * 0.5);
  }

  // 6. Stepped desert-chevron micro-ticks every 15° along the lower astrolabe arc
  for (let deg = 195; deg <= 345; deg += 15) {
    if (deg === 225 || deg === 270 || deg === 315) continue;
    const rad = deg * DEG2RAD;
    b.addSegment(
      cx + Math.cos(rad) * (rAstrolabe - 0.0013),
      cy + Math.sin(rad) * (rAstrolabe - 0.0013),
      cx + Math.cos(rad) * (rAstrolabe + 0.0017),
      cy + Math.sin(rad) * (rAstrolabe + 0.0017),
      0.20
    );
  }

  return b.toBufferGeometry();
}

/**
 * Build the Plate-Only Subtle Dune Crest (top-center Arrakis & Twin-Moon Horizon Crest
 * strictly inside the clean double-stroke neatline — ZERO stepped corner arrows/brackets!).
 */
function buildTarotPlateFiligreeGeometry() {
  const b = createStripBuilder();

  // Top-Center Arrakis Planet & Twin-Moon Horizon Crest (at y = +0.2215 m,
  // cleanly between the arched title at +0.206 m and inner neatline at +0.2333 m)
  const topY = 0.2218;
  b.addArrakisSystemEmblem(0, topY, 0.85, 0.0);
  b.addSegment(-0.038, topY, -0.0115, topY, 0.20);
  b.addSegment(0.0115, topY, 0.038, topY, 0.20);
  b.addCrescent(-0.0245, topY, 0.0024, 0.0010, 0.20, 16);
  b.addCrescent(0.0245, topY, 0.0024, -0.0010, 0.20, 16);
  b.addFilledDiamond(-0.0398, topY, 0.0015, 0.0010);
  b.addFilledDiamond(0.0398, topY, 0.0015, 0.0010);

  return b.toBufferGeometry();
}

/**
 * Build the Canopus / Arrakis System Live Sky Reticle (centered at local origin 0,0
 * and positioned dynamically on Canopus's projected sheet position!).
 */
function buildCanopusVisibleReticleGeometry() {
  const b = createStripBuilder();
  // Outer Arrakis orbital ring around Canopus (r = 5.4 mm) + inner halo ring (r = 3.2 mm)
  b.addCircle(0, 0, 0.0054, 0.30, 40, 0.00011);
  b.addCircle(0, 0, 0.0032, 0.20, 32, 0.00011);
  // Tilted planetary orbit ellipse + Arrakis planet bead + twin moons Krelln & Arvon
  const orbPts = [];
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const lx = Math.cos(a) * 0.0082;
    const ly = Math.sin(a) * 0.0034;
    const ca = Math.cos(-0.42), sa = Math.sin(-0.42);
    orbPts.push([lx * ca - ly * sa, lx * sa + ly * ca]);
  }
  b.addPolyline(orbPts, 0.20, true, 0.00011);
  // Arrakis (3rd planet bead) + Twin Moons Krelln & Arvon
  b.addFilledDisc(0.0066, -0.0029, 0.00105, 16, 0.00012);
  b.addFilledDisc(-0.0062, 0.0026, 0.00068, 12, 0.00012);
  b.addFilledDisc(-0.0044, 0.0039, 0.00048, 12, 0.00012);
  // 4 cardinal compass crosshair ticks around Canopus
  for (const ang of [0, 90, 180, 270]) {
    const rad = ang * DEG2RAD;
    b.addSegment(
      Math.cos(rad) * 0.0056,
      Math.sin(rad) * 0.0056,
      Math.cos(rad) * 0.0076,
      Math.sin(rad) * 0.0076,
      0.24,
      0.00011
    );
  }
  return b.toBufferGeometry();
}

/**
 * Build the Canopus / Arrakis Below-Horizon Azimuth Beacon (centered at 0,0 pointing outward +X,
 * rotated dynamically to Canopus's true azimuth on the horizon rim!).
 */
function buildCanopusHorizonBeaconGeometry() {
  const b = createStripBuilder();
  // Pointing outward chevron + miniature Arrakis planet + twin-moon triad
  b.addPolyline([
    [-0.0036, -0.0028],
    [0.0018, 0.0],
    [-0.0036, 0.0028],
  ], 0.30, false, 0.00011);
  b.addCircle(-0.0054, 0.0, 0.0018, 0.24, 18, 0.00011);
  b.addFilledDisc(-0.0054, 0.0031, 0.00062, 10, 0.00011);
  b.addFilledDisc(-0.0054, -0.0031, 0.00048, 10, 0.00011);
  return b.toBufferGeometry();
}

/**
 * Project Canopus (Alpha Carinae — Arrakis's home star) through column-major skyMatrix.
 */
export function projectCanopusArrakis(skyMatrix) {
  if (!skyMatrix || skyMatrix.length < 9) return null;
  const vec = CANOPUS_ARRAKIS_LORE.j2000Vec;
  const ex = skyMatrix[0] * vec[0] + skyMatrix[3] * vec[1] + skyMatrix[6] * vec[2];
  const ey = skyMatrix[1] * vec[0] + skyMatrix[4] * vec[1] + skyMatrix[7] * vec[2];
  const ez = skyMatrix[2] * vec[0] + skyMatrix[5] * vec[1] + skyMatrix[8] * vec[2];

  const altDeg = (Math.asin(Math.max(-1, Math.min(1, ez))) * 180) / Math.PI;
  const azDeg = ((Math.atan2(ex, ey) * 180) / Math.PI + 360) % 360;
  const horizLen = Math.hypot(ex, ey) || 1e-6;
  const rimU = (-ex / horizLen) * 0.985;
  const rimV = (ey / horizLen) * 0.985;
  const [rimXM, rimYM] = uvToMeters(rimU, rimV);

  if (ez < 0.0) {
    return {
      visible: false,
      altDeg,
      azDeg,
      u: rimU,
      v: rimV,
      xM: rimXM,
      yM: rimYM,
      rimAngleRad: Math.atan2(rimV, rimU),
    };
  }
  const inv = 1.0 / (1.0 + ez);
  const u = -ex * inv;
  const v = ey * inv;
  const r = Math.hypot(u, v);
  const clampedR = Math.min(r, 0.988);
  const s = r > 1e-6 ? clampedR / r : 1.0;
  const [xM, yM] = uvToMeters(u * s, v * s);
  return {
    visible: r <= 0.992,
    altDeg,
    azDeg,
    u: u * s,
    v: v * s,
    xM,
    yM,
    rimAngleRad: Math.atan2(v, u),
  };
}

/**
 * Create the Dune Tarot 3D embossed filigree + live Canopus/Arrakis layer for `engine.js`.
 */
export function createDuneTarotLayer(sharedUniforms, createFoilInkMaterial) {
  const group = new THREE.Group();
  group.name = "Dune_Tarot_Linework";

  const mat = createFoilInkMaterial({
    name: "Mat_Dune_Tarot_Foil",
    projectionMode: "sheet",
    useFocus: false,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    hdrBoost: 1.08,
    baseColor: new THREE.Color(0.95, 0.76, 0.40),
    opacity: 0.0,
  });

  // Eyes-of-Ibad sapphire-gold accent material for the Canopus / Arrakis system marker
  const matCanopus = createFoilInkMaterial({
    name: "Mat_Dune_Canopus_Arrakis",
    projectionMode: "sheet",
    useFocus: false,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    hdrBoost: 1.28,
    baseColor: new THREE.Color(0.28, 0.78, 1.0),
    opacity: 0.0,
  });

  const astrolabeMesh = new THREE.Mesh(buildAstrolabeRingGeometry(), mat);
  astrolabeMesh.name = "Dune_Tarot_Astrolabe_Ring";
  group.add(astrolabeMesh);

  const plateFiligreeMesh = new THREE.Mesh(buildTarotPlateFiligreeGeometry(), mat);
  plateFiligreeMesh.name = "Dune_Tarot_Plate_Filigree";
  group.add(plateFiligreeMesh);

  const canopusVisibleMesh = new THREE.Mesh(buildCanopusVisibleReticleGeometry(), matCanopus);
  canopusVisibleMesh.name = "Dune_Canopus_Arrakis_Reticle";
  canopusVisibleMesh.visible = false;
  group.add(canopusVisibleMesh);

  const canopusRimMesh = new THREE.Mesh(buildCanopusHorizonBeaconGeometry(), matCanopus);
  canopusRimMesh.name = "Dune_Canopus_Arrakis_Horizon_Beacon";
  canopusRimMesh.visible = false;
  group.add(canopusRimMesh);

  let layoutMode = "plate";
  let currentOpacity = 0.0;
  let lastCanopusProj = null;

  function syncCanopusMeshes() {
    const show = currentOpacity > 0.008 && Boolean(lastCanopusProj);
    if (!show) {
      canopusVisibleMesh.visible = false;
      canopusRimMesh.visible = false;
      return;
    }
    if (lastCanopusProj.visible) {
      canopusVisibleMesh.position.set(lastCanopusProj.xM, lastCanopusProj.yM, 0);
      canopusVisibleMesh.visible = true;
      canopusRimMesh.visible = false;
    } else {
      canopusRimMesh.position.set(lastCanopusProj.xM, lastCanopusProj.yM, 0);
      canopusRimMesh.rotation.z = lastCanopusProj.rimAngleRad;
      canopusVisibleMesh.visible = false;
      canopusRimMesh.visible = true;
    }
  }

  function updateSky(skyMatrix) {
    lastCanopusProj = projectCanopusArrakis(skyMatrix);
    syncCanopusMeshes();
    return lastCanopusProj;
  }

  function applyPresetState(presetState, zStack) {
    const duneWeight = Math.max(0, Math.min(1, presetState?.duneOrnament ?? 0.0));
    currentOpacity = duneWeight * 0.88;
    group.visible = currentOpacity > 0.008;
    plateFiligreeMesh.visible = layoutMode === "plate" && group.visible;
    astrolabeMesh.visible = group.visible;

    if (mat.uniforms?.uOpacity) {
      mat.uniforms.uOpacity.value = currentOpacity;
    }
    if (mat.uniforms?.uBaseColor && presetState?.ink?.primaryRgb) {
      const rgb = presetState.ink.primaryRgb;
      mat.uniforms.uBaseColor.value.setRGB(rgb[0], rgb[1], rgb[2], THREE.LinearSRGBColorSpace);
    }
    if (matCanopus.uniforms?.uOpacity) {
      matCanopus.uniforms.uOpacity.value = duneWeight * 0.96;
    }
    if (matCanopus.uniforms?.uBaseColor && presetState?.holo?.cyanAccentRgb) {
      const cRgb = presetState.holo.cyanAccentRgb;
      matCanopus.uniforms.uBaseColor.value.setRGB(cRgb[0], cRgb[1], cRgb[2], THREE.LinearSRGBColorSpace);
    }
    if (zStack?.neatline) {
      const z = zStack.neatline;
      if (mat.uniforms?.uLayerZ) mat.uniforms.uLayerZ.value = z.zBot + 0.00001;
      if (mat.uniforms?.uLayerZScale) mat.uniforms.uLayerZScale.value = z.zScale;
      astrolabeMesh.renderOrder = z.renderOrder;
      plateFiligreeMesh.renderOrder = z.renderOrder;
    }
    if (zStack?.planets) {
      const zp = zStack.planets;
      if (matCanopus.uniforms?.uLayerZ) matCanopus.uniforms.uLayerZ.value = zp.zTop + 0.000012;
      if (matCanopus.uniforms?.uLayerZScale) matCanopus.uniforms.uLayerZScale.value = 1.0;
      canopusVisibleMesh.renderOrder = zp.renderOrder + 1;
      canopusRimMesh.renderOrder = zp.renderOrder + 1;
    }
    syncCanopusMeshes();
  }

  function setLayoutMode(mode) {
    layoutMode = mode === "plate" ? "plate" : "stage";
    plateFiligreeMesh.visible = layoutMode === "plate" && group.visible;
  }

  function dispose() {
    astrolabeMesh.geometry?.dispose?.();
    plateFiligreeMesh.geometry?.dispose?.();
    canopusVisibleMesh.geometry?.dispose?.();
    canopusRimMesh.geometry?.dispose?.();
    mat.dispose?.();
    matCanopus.dispose?.();
  }

  return {
    group,
    material: mat,
    updateSky,
    getCanopusProjection: () => lastCanopusProj,
    applyPresetState,
    setLayoutMode,
    dispose,
  };
}
