/**
 * Map of the Heavens — 5-Tier Faceted 3D Star Jewelry & Paper Knockouts
 * =====================================================================
 * Exact port of `_add_faceted_star_to_bm` and `_star_radius_m` from
 * `scripts/build_celestial_heavens_blend.py`:
 *   - Tier 1: 8-pt broad-rayed sunburst (outer 3.25mm ref, diag 0.73, inner 0.31, faceted crown)
 *   - Tier 2: 6-pt starburst (outer 2.45mm ref, inner 0.29, faceted crown)
 *   - Tier 3: 4-pt concave cross-star (outer 1.70mm ref, faceted crown)
 *   - Tier 4: 4-pt diamond (outer 1.05mm ref, inner 0.34, faceted crown)
 *   - Tier 5: crisp beveled 8-sided pinpoint (outer 0.30mm ref — ZERO polka dots!)
 *
 * Each tier renders in 1 GPU-projected `InstancedMesh` draw call directly from
 * `stars.bin` (J2000 unit sphere -> stereographic disc via `uSkyMatrix`), tagged
 * with each star's parent constellation `aEntityIdx` for multi-target isolation!
 *
 * Strictly isolated under `heavens/src/render/`.
 */

import * as THREE from "../../../vendor/three.module.js";
import { CATALOG_FORMATS, SHEET, STAR_TIERS, starTierForMag } from "../contracts.js";
import { normalizeSkyDetailMode } from "../layout/label-solver.js";
import { createFoilInkMaterial } from "./shaders/foil-ink.glsl.js";
import { createPaperKnockoutMaterial } from "./shaders/paper.glsl.js";

export const TIER_CROWN_H_M = Object.freeze({
  1: 0.000145,
  2: 0.000125,
  3: 0.000100,
  4: 0.000080,
  5: 0.000055,
  6: 0.000045,
});

export const TIER_HALO_SCALE = Object.freeze({
  1: 0.78,
  2: 0.76,
  3: 0.74,
  4: 0.76,
});

/**
 * Exact calibrated 1850 Asa Smith / Muir Way star radius in sheet meters.
 */
export function starRadiusM(tier, mag) {
  if (tier === 1) {
    const t = Math.max(0, Math.min(1, (1.5 - mag) / 3.0));
    return 0.0038 + 0.0017 * Math.pow(t, 0.85);
  }
  if (tier === 2) {
    const t = Math.max(0, Math.min(1, 2.5 - mag));
    return 0.00255 + 0.00070 * t;
  }
  if (tier === 3) {
    const t = Math.max(0, Math.min(1, 3.5 - mag));
    return 0.00162 + 0.00038 * t;
  }
  if (tier === 4) {
    const t = Math.max(0, Math.min(1, 4.5 - mag));
    return 0.00095 + 0.00024 * t;
  }
  if (tier === 5) {
    const t = Math.max(0, Math.min(1, 5.5 - mag));
    return 0.00022 + 0.00008 * t;
  }
  return 0.00018;
}

/**
 * Build non-indexed flat-faceted 3D star jewelry BufferGeometry centered at (0, 0, 0)
 * with base at Z = 0 and pyramid crown apex at Z = crownHM.
 * Non-indexed triangles ensure razor-sharp flat facet normals that catch 22k gold
 * raking light just like `render_drip_gold_macro.png`.
 */
export function buildFacetedStarGeometry(tier, rOuterM = null, crownHM = null) {
  const spec = STAR_TIERS[Math.max(0, Math.min(4, tier - 1))];
  const rOuter = rOuterM ?? spec.outerRadiusMm * 0.001;
  const crownH = crownHM ?? (TIER_CROWN_H_M[tier] || 0.000055);
  const positions = [];

  function pushTri(a, b, c) {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  }

  if (tier >= 5) {
    // Tier 5 (or 6): crisp beveled pinpoint disc
    const nSeg = tier === 5 ? 8 : 6;
    const base = [];
    const top = [];
    for (let i = 0; i < nSeg; i++) {
      const ang = (2 * Math.PI * i) / nSeg;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      base.push([rOuter * ca, rOuter * sa, 0]);
      top.push([rOuter * 0.72 * ca, rOuter * 0.72 * sa, crownH]);
    }
    const center = [0, 0, crownH];
    for (let i = 0; i < nSeg; i++) {
      const j = (i + 1) % nSeg;
      // Top cap fan
      pushTri(top[i], top[j], center);
      // Beveled side wall
      pushTri(base[i], base[j], top[j]);
      pushTri(base[i], top[j], top[i]);
    }
  } else {
    const ringPts = [];
    if (tier === 1) {
      const nRays = 8;
      for (let i = 0; i < nRays * 2; i++) {
        const ang = Math.PI * 0.5 + (i * Math.PI) / nRays;
        let r;
        if (i % 2 === 0) {
          const rayIdx = i >> 1;
          r = rayIdx % 2 === 0 ? rOuter : rOuter * 0.73;
        } else {
          r = rOuter * 0.31;
        }
        ringPts.push([r * Math.cos(ang), r * Math.sin(ang)]);
      }
    } else if (tier === 2) {
      const nRays = 6;
      for (let i = 0; i < nRays * 2; i++) {
        const ang = Math.PI * 0.5 + (i * Math.PI) / nRays;
        const r = i % 2 === 0 ? rOuter : rOuter * 0.29;
        ringPts.push([r * Math.cos(ang), r * Math.sin(ang)]);
      }
    } else if (tier === 3) {
      const nRays = 4;
      for (let ray = 0; ray < nRays; ray++) {
        const a0 = Math.PI * 0.5 + ray * (Math.PI * 0.5);
        const aNext = a0 + Math.PI * 0.5;
        const aMid = 0.5 * (a0 + aNext);
        const aQ1 = a0 + 0.18 * (Math.PI * 0.5);
        const aQ3 = aNext - 0.18 * (Math.PI * 0.5);
        ringPts.push([rOuter * Math.cos(a0), rOuter * Math.sin(a0)]);
        ringPts.push([rOuter * 0.38 * Math.cos(aQ1), rOuter * 0.38 * Math.sin(aQ1)]);
        ringPts.push([rOuter * 0.26 * Math.cos(aMid), rOuter * 0.26 * Math.sin(aMid)]);
        ringPts.push([rOuter * 0.38 * Math.cos(aQ3), rOuter * 0.38 * Math.sin(aQ3)]);
      }
    } else {
      // Tier 4: 4-pt diamond
      const nRays = 4;
      for (let i = 0; i < nRays * 2; i++) {
        const ang = Math.PI * 0.5 + (i * Math.PI) / nRays;
        const r = i % 2 === 0 ? rOuter : rOuter * 0.34;
        ringPts.push([r * Math.cos(ang), r * Math.sin(ang)]);
      }
    }

    const m = ringPts.length;
    const baseV = ringPts.map(([px, py]) => [px, py, 0]);
    const shoulderV = ringPts.map(([px, py]) => [px * 0.88, py * 0.88, crownH * 0.42]);
    const apexV = [0, 0, crownH];

    for (let i = 0; i < m; i++) {
      const j = (i + 1) % m;
      // Shoulder bevel quad
      pushTri(baseV[i], baseV[j], shoulderV[j]);
      pushTri(baseV[i], shoulderV[j], shoulderV[i]);
      // Pyramid crown facet
      pushTri(shoulderV[i], shoulderV[j], apexV);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Build flat circular paper-knockout disc template of radius 1.0 (scaled per instance by `aScaleM`).
 */
function buildKnockoutDiscGeometry(nSeg = 20) {
  const positions = [];
  const center = [0, 0, 0];
  for (let i = 0; i < nSeg; i++) {
    const a0 = (2 * Math.PI * i) / nSeg;
    const a1 = (2 * Math.PI * ((i + 1) % nSeg)) / nSeg;
    positions.push(
      center[0], center[1], center[2],
      Math.cos(a0), Math.sin(a0), 0,
      Math.cos(a1), Math.sin(a1), 0
    );
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Normalize star catalog input — accepts raw `stars.bin` ArrayBuffer/Uint8Array OR
 * pre-parsed typed arrays / star array from `catalog-loader.js`.
 */
export function parseStarsInput(starsInput) {
  if (!starsInput) {
    return {
      count: 0,
      positions: new Float32Array(0),
      mags: new Float32Array(0),
      bvs: new Float32Array(0),
      conEntityIndices: new Uint16Array(0),
      tiers: new Uint8Array(0),
      flags: new Uint16Array(0),
    };
  }

  // Case 1: Raw binary ArrayBuffer or TypedArray view of `stars.bin`
  if (starsInput instanceof ArrayBuffer || ArrayBuffer.isView(starsInput)) {
    const view =
      starsInput instanceof ArrayBuffer
        ? new DataView(starsInput)
        : new DataView(starsInput.buffer, starsInput.byteOffset, starsInput.byteLength);
    const magic =
      String.fromCharCode(
        view.getUint8(0),
        view.getUint8(1),
        view.getUint8(2),
        view.getUint8(3)
      );
    if (magic !== CATALOG_FORMATS.STARS_MAGIC) {
      throw new Error(`Invalid stars.bin magic "${magic}" (expected "${CATALOG_FORMATS.STARS_MAGIC}")`);
    }
    const count = view.getUint32(6, true);
    const positions = new Float32Array(count * 3);
    const mags = new Float32Array(count);
    const bvs = new Float32Array(count);
    const conEntityIndices = new Uint16Array(count);
    const tiers = new Uint8Array(count);
    const flags = new Uint16Array(count);

    let off = 16;
    for (let i = 0; i < count; i++) {
      positions[i * 3 + 0] = view.getFloat32(off + 0, true);
      positions[i * 3 + 1] = view.getFloat32(off + 4, true);
      positions[i * 3 + 2] = view.getFloat32(off + 8, true);
      const mag = view.getInt16(off + 12, true) * 0.001;
      const bv = view.getInt16(off + 14, true) * 0.001;
      const conIdx = view.getUint16(off + 16, true);
      const flg = view.getUint16(off + 18, true);
      mags[i] = mag;
      bvs[i] = bv;
      conEntityIndices[i] = conIdx;
      flags[i] = flg;
      const tBits = flg & 0x07;
      tiers[i] = tBits >= 1 && tBits <= 6 ? tBits : starTierForMag(mag);
      off += CATALOG_FORMATS.STARS_STRIDE;
    }
    return { count, positions, mags, bvs, conEntityIndices, tiers, flags };
  }

  // Case 2: Already-parsed typed-array struct from `catalog-loader.js`
  if (starsInput.positions && starsInput.mags) {
    const count = starsInput.count ?? Math.floor(starsInput.positions.length / 3);
    const conEntityIndices =
      starsInput.conEntityIndices ||
      starsInput.conEntityIdx ||
      starsInput.entityIndices ||
      new Uint16Array(count);
    const tiers =
      starsInput.tiers ||
      Uint8Array.from({ length: count }, (_, i) => {
        const f = starsInput.flags ? starsInput.flags[i] & 0x07 : 0;
        return f >= 1 && f <= 6 ? f : starTierForMag(starsInput.mags[i]);
      });
    return {
      count,
      positions: starsInput.positions,
      mags: starsInput.mags,
      bvs: starsInput.bvs || new Float32Array(count),
      conEntityIndices,
      tiers,
      flags: starsInput.flags || new Uint16Array(count),
    };
  }

  // Case 3: Array of star objects (fallback for tests/mocks)
  const list = Array.isArray(starsInput) ? starsInput : starsInput.stars || [];
  const count = list.length;
  const positions = new Float32Array(count * 3);
  const mags = new Float32Array(count);
  const bvs = new Float32Array(count);
  const conEntityIndices = new Uint16Array(count);
  const tiers = new Uint8Array(count);
  const flags = new Uint16Array(count);
  for (let i = 0; i < count; i++) {
    const s = list[i];
    positions[i * 3 + 0] = s.ex ?? s.x ?? 0;
    positions[i * 3 + 1] = s.ey ?? s.y ?? 0;
    positions[i * 3 + 2] = s.ez ?? s.z ?? 1;
    mags[i] = s.mag ?? 5.0;
    bvs[i] = s.bv ?? 0.0;
    conEntityIndices[i] = s.conEntityIdx ?? s.entityIndex ?? 0;
    tiers[i] = s.tier ?? starTierForMag(mags[i]);
    flags[i] = s.flags ?? tiers[i];
  }
  return { count, positions, mags, bvs, conEntityIndices, tiers, flags };
}

/**
 * Create the 5-tier GPU-instanced faceted star layer + Mag 1–4 paper knockouts.
 */
export function createStarLayer({
  starsCatalog,
  sharedUniforms,
  presetState,
  includeMag6 = false,
}) {
  const parsed = parseStarsInput(starsCatalog);

  // Bucket stars by tier (1..5, optional 6)
  const tierBuckets = { 1: [], 2: [], 3: [], 4: [], 5: [] };
  const knockoutIndices = [];

  for (let i = 0; i < parsed.count; i++) {
    const tier = parsed.tiers[i];
    if (tier < 1 || tier > (includeMag6 ? 6 : 5)) continue;
    if (tier <= 5) {
      tierBuckets[tier].push(i);
      if (tier <= 4) knockoutIndices.push(i);
    }
  }

  const starGroup = new THREE.Group();
  starGroup.name = "Stars_Faceted_5Tier";

  const tierMeshes = {};
  const tierMaterials = {};
  const dummyMatrix = new THREE.Matrix4();

  const tierNames = {
    1: "Stars_Mag1_Sunburst",
    2: "Stars_Mag2_Starburst",
    3: "Stars_Mag3_CrossStar",
    4: "Stars_Mag4_Diamond",
    5: "Stars_Mag5_Pinpoint",
  };

  for (let tier = 1; tier <= 5; tier++) {
    const indices = tierBuckets[tier];
    const n = indices.length;
    if (n === 0) continue;

    const rRef = STAR_TIERS[tier - 1].outerRadiusMm * 0.001;
    const geo = buildFacetedStarGeometry(tier, rRef, TIER_CROWN_H_M[tier]);

    const spherePos = new Float32Array(n * 3);
    const scaleM = new Float32Array(n);
    const entityIdx = new Float32Array(n);
    const magArr = new Float32Array(n);
    const bvArr = new Float32Array(n);

    for (let k = 0; k < n; k++) {
      const idx = indices[k];
      spherePos[k * 3 + 0] = parsed.positions[idx * 3 + 0];
      spherePos[k * 3 + 1] = parsed.positions[idx * 3 + 1];
      spherePos[k * 3 + 2] = parsed.positions[idx * 3 + 2];
      const mag = parsed.mags[idx];
      const rad = starRadiusM(tier, mag);
      scaleM[k] = rad / rRef;
      entityIdx[k] = parsed.conEntityIndices[idx];
      magArr[k] = mag;
      bvArr[k] = parsed.bvs[idx] ?? 0.0;
    }

    geo.setAttribute("aSpherePos", new THREE.InstancedBufferAttribute(spherePos, 3));
    geo.setAttribute("aScaleM", new THREE.InstancedBufferAttribute(scaleM, 1));
    geo.setAttribute("aEntityIdx", new THREE.InstancedBufferAttribute(entityIdx, 1));
    geo.setAttribute("aMag", new THREE.InstancedBufferAttribute(magArr, 1));
    geo.setAttribute("aBv", new THREE.InstancedBufferAttribute(bvArr, 1));

    const hdrBoost =
      tier === 1
        ? presetState.bloom.starTier1HdrBoost
        : tier === 2
          ? presetState.bloom.starTier2HdrBoost
          : tier === 3
            ? presetState.bloom.starTier3HdrBoost
            : 1.0;

    const mat = createFoilInkMaterial(sharedUniforms, {
      name: `Mat_${tierNames[tier]}`,
      projectionMode: "sphere",
      baseRgb: presetState.ink.primaryRgb,
      opacity: 1.0,
      hdrBoost,
      clipR: SHEET.starClipR,
      depthWrite: tier <= 4,
      refRadiusM: rRef,
      starTier: tier,
      useStarPhotometry: true,
      spectralMix: presetState.starSpectralMix ?? 0.45,
    });

    const mesh = new THREE.InstancedMesh(geo, mat, n);
    mesh.name = tierNames[tier];
    mesh.frustumCulled = false;
    for (let k = 0; k < n; k++) {
      mesh.setMatrixAt(k, dummyMatrix);
    }
    mesh.instanceMatrix.needsUpdate = true;

    tierMeshes[tier] = mesh;
    tierMaterials[tier] = mat;
    starGroup.add(mesh);
  }

  // Dedicated Star_Knockouts (Mag 1–4) placed strictly at `star_knockouts` Z layer
  let knockoutMesh = null;
  let knockoutMaterial = null;
  if (knockoutIndices.length > 0) {
    const nKo = knockoutIndices.length;
    const koGeo = buildKnockoutDiscGeometry(20);
    const koSpherePos = new Float32Array(nKo * 3);
    const koScaleM = new Float32Array(nKo);
    const koEntityIdx = new Float32Array(nKo);

    for (let k = 0; k < nKo; k++) {
      const idx = knockoutIndices[k];
      const tier = parsed.tiers[idx];
      koSpherePos[k * 3 + 0] = parsed.positions[idx * 3 + 0];
      koSpherePos[k * 3 + 1] = parsed.positions[idx * 3 + 1];
      koSpherePos[k * 3 + 2] = parsed.positions[idx * 3 + 2];
      koScaleM[k] = starRadiusM(tier, parsed.mags[idx]) * (TIER_HALO_SCALE[tier] || 0.75);
      koEntityIdx[k] = parsed.conEntityIndices[idx];
    }

    koGeo.setAttribute("aSpherePos", new THREE.InstancedBufferAttribute(koSpherePos, 3));
    koGeo.setAttribute("aScaleM", new THREE.InstancedBufferAttribute(koScaleM, 1));
    koGeo.setAttribute("aEntityIdx", new THREE.InstancedBufferAttribute(koEntityIdx, 1));

    knockoutMaterial = createPaperKnockoutMaterial(sharedUniforms, {
      name: "Mat_Star_Knockouts",
      projectionMode: "sphere-instance",
      clipR: SHEET.starClipR,
      useFocus: true,
      depthWrite: false,
    });

    knockoutMesh = new THREE.InstancedMesh(koGeo, knockoutMaterial, nKo);
    knockoutMesh.name = "Star_Knockout_Halos";
    knockoutMesh.frustumCulled = false;
    for (let k = 0; k < nKo; k++) {
      knockoutMesh.setMatrixAt(k, dummyMatrix);
    }
    knockoutMesh.instanceMatrix.needsUpdate = true;
  }

  let skyDetailMode = "full";
  let lastPresetState = presetState;

  function syncStarDetailModeVisuals() {
    const st = lastPresetState || presetState;
    const isStarsMode = skyDetailMode === "stars";
    const isDeepMode = skyDetailMode === "deep";
    for (let tier = 1; tier <= 5; tier++) {
      const mat = tierMaterials[tier];
      if (!mat) continue;
      const baseHdr =
        tier === 1
          ? st.bloom.starTier1HdrBoost
          : tier === 2
            ? st.bloom.starTier2HdrBoost
            : tier === 3
              ? st.bloom.starTier3HdrBoost
              : 1.0;
      const hdrMult = isStarsMode && tier <= 3 ? 1.08 : 1.0;
      if (mat.uniforms.uHdrBoost) {
        mat.uniforms.uHdrBoost.value = baseHdr * hdrMult;
      }
      if (mat.uniforms.uOpacity) {
        mat.uniforms.uOpacity.value = (isDeepMode && tier === 5) ? 0.78 : 1.0;
      }
    }
  }

  function setSkyDetailMode(mode) {
    const norm = normalizeSkyDetailMode(mode);
    if (norm === skyDetailMode) return skyDetailMode;
    skyDetailMode = norm;
    syncStarDetailModeVisuals();
    return skyDetailMode;
  }

  function getSkyDetailMode() {
    return skyDetailMode;
  }

  function applyPresetState(state, zStack) {
    lastPresetState = state;
    const starsZ = zStack.stars;
    const koZ = zStack.star_knockouts;

    for (let tier = 1; tier <= 5; tier++) {
      const mat = tierMaterials[tier];
      const mesh = tierMeshes[tier];
      if (!mat || !mesh) continue;
      mat.uniforms.uBaseColor.value.setRGB(
        state.ink.primaryRgb[0],
        state.ink.primaryRgb[1],
        state.ink.primaryRgb[2],
        THREE.LinearSRGBColorSpace
      );
      mat.uniforms.uLayerZ.value = starsZ.zBot;
      mat.uniforms.uLayerZScale.value = starsZ.zScale;
      if (mat.uniforms.uStarSpectralMix) {
        mat.uniforms.uStarSpectralMix.value = state.starSpectralMix ?? 0.45;
      }
      mesh.renderOrder = starsZ.renderOrder;
    }
    syncStarDetailModeVisuals();

    if (knockoutMesh && knockoutMaterial) {
      knockoutMaterial.uniforms.uLayerZ.value = koZ.zBot;
      knockoutMesh.renderOrder = koZ.renderOrder;
    }
  }

  function dispose() {
    for (const tier of Object.keys(tierMeshes)) {
      tierMeshes[tier].geometry.dispose();
      tierMaterials[tier].dispose();
    }
    if (knockoutMesh) {
      knockoutMesh.geometry.dispose();
      knockoutMaterial.dispose();
    }
  }

  return {
    starGroup,
    knockoutMesh,
    tierMeshes,
    tierMaterials,
    parsed,
    applyPresetState,
    setSkyDetailMode,
    getSkyDetailMode,
    dispose,
  };
}
