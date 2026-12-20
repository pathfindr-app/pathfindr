/**
 * Map of the Heavens — Soft-Feathered Paper Micro-Knockout Layer (`text_knockouts`)
 * =================================================================================
 * Browser WebGL / Three.js module (imports Three.js from `../../../vendor/three.module.js`).
 *
 * Builds tight, gently feathered chamfered octagon micro-knockouts strictly at the
 * `text_knockouts` Z layer immediately below `typography` in the 19-layer Z-stack.
 * Prefers Track 2's soft-feathered `sharedMaterials.textKnockout` (falling back to
 * `sharedMaterials.paperKnockout` or a matching world-space cotton-rag shader with
 * `uFocusActive` + `uFocusTex`) so constellation art breathes cleanly behind labels
 * with zero harsh rectangular cutouts!
 */

import * as THREE from "../../../vendor/three.module.js";
import { ENTITY_SLOTS } from "../contracts.js";

const DEG2RAD = Math.PI / 180.0;

/**
 * Fallback world-space cotton-rag paper knockout material (matches Track 2's world-space
 * paper grain UV convention + `uFocusActive` & `uFocusTex` fade).
 */
export function createFallbackPaperKnockoutMaterial({
  paperColor = 0x181817,
  focusTex = null,
  focusActive = null,
  grainStrength = 0.035,
} = {}) {
  const fallbackFocus = focusTex || (() => {
    const data = new Float32Array(256).fill(1.0);
    const tex = new THREE.DataTexture(data, 256, 1, THREE.RedFormat, THREE.FloatType);
    tex.needsUpdate = true;
    return tex;
  })();

  const focusActiveUniform = (focusActive && typeof focusActive === "object" && "value" in focusActive)
    ? focusActive
    : { value: Number(focusActive) || 0.0 };

  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    uniforms: {
      uPaperColor: { value: new THREE.Color(paperColor) },
      uGrainStrength: { value: grainStrength },
      uFocusTex: { value: fallbackFocus },
      uFocusActive: focusActiveUniform,
    },
    vertexShader: /* glsl */ `
      attribute float aEntityIndex;
      attribute float aOpacity;
      attribute float aEdgeSoft;

      varying vec3 vWorldPos;
      varying float vEntityIndex;
      varying float vOpacity;
      varying float vEdgeSoft;

      void main() {
        vEntityIndex = aEntityIndex;
        vOpacity = aOpacity;
        vEdgeSoft = aEdgeSoft;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uPaperColor;
      uniform float uGrainStrength;
      uniform sampler2D uFocusTex;
      uniform float uFocusActive;

      varying vec3 vWorldPos;
      varying float vEntityIndex;
      varying float vOpacity;
      varying float vEdgeSoft;

      float hash21(vec2 p) {
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      float valueNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      void main() {
        float uIdx = (clamp(floor(vEntityIndex + 0.5), 0.0, 255.0) + 0.5) / 256.0;
        float rawFocus = texture2D(uFocusTex, vec2(uIdx, 0.5)).r;
        float focusW = clamp(mix(1.0, rawFocus, clamp(uFocusActive, 0.0, 1.0)), 0.0, 1.0);

        vec2 wp = vWorldPos.xy * 180.0;
        float n1 = valueNoise(wp);
        float n2 = valueNoise(wp * 3.1 + 17.3);
        float grain = (0.65 * n1 + 0.35 * n2 - 0.5) * uGrainStrength;
        vec3 col = max(vec3(0.0), uPaperColor + vec3(grain, grain * 0.96, grain * 0.88));

        // Softly feathered micro-knockout edge so constellation engraving breathes cleanly!
        float alpha = clamp(smoothstep(0.0, 1.0, vEdgeSoft) * vOpacity * focusW, 0.0, 0.96);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

/**
 * Dynamic tight chamfered-pill micro-knockout batch for all sky labels.
 * Uses tightened padding (`padX = 0.85 mm`, `padY = 0.65 mm`) and soft radial feathering
 * (`1.0` core -> `0.42` outer chamfer edge) so art linework behind text is softened rather
 * than harshly amputated!
 */
export function createKnockoutLayer({
  sharedMaterials = null,
  focusTex = null,
  focusActive = null,
  maxPills = 256,
} = {}) {
  const VERTS_PER_PILL = 9; // 1 center + 8 chamfered octagon vertices
  const TRIS_PER_PILL = 8;

  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(maxPills * VERTS_PER_PILL * 3);
  const normals = new Float32Array(maxPills * VERTS_PER_PILL * 3);
  const uvs = new Float32Array(maxPills * VERTS_PER_PILL * 2);
  const entityIndices = new Float32Array(maxPills * VERTS_PER_PILL);
  const opacities = new Float32Array(maxPills * VERTS_PER_PILL);
  const edgeSoft = new Float32Array(maxPills * VERTS_PER_PILL);
  const indices = new Uint32Array(maxPills * TRIS_PER_PILL * 3);

  for (let p = 0; p < maxPills; p++) {
    const cIdx = p * VERTS_PER_PILL;
    const iBase = p * TRIS_PER_PILL * 3;
    for (let k = 0; k < 8; k++) {
      const kNext = (k + 1) % 8;
      indices[iBase + k * 3] = cIdx;
      indices[iBase + k * 3 + 1] = cIdx + 1 + k;
      indices[iBase + k * 3 + 2] = cIdx + 1 + kNext;
    }
    for (let v = 0; v < VERTS_PER_PILL; v++) {
      normals[(cIdx + v) * 3 + 2] = 1.0;
    }
  }

  const posAttr = new THREE.BufferAttribute(positions, 3);
  const uvAttr = new THREE.BufferAttribute(uvs, 2);
  const entAttr = new THREE.BufferAttribute(entityIndices, 1);
  const opAttr = new THREE.BufferAttribute(opacities, 1);
  const softAttr = new THREE.BufferAttribute(edgeSoft, 1);

  posAttr.setUsage(THREE.DynamicDrawUsage);
  uvAttr.setUsage(THREE.DynamicDrawUsage);
  entAttr.setUsage(THREE.DynamicDrawUsage);
  opAttr.setUsage(THREE.DynamicDrawUsage);
  softAttr.setUsage(THREE.DynamicDrawUsage);

  geometry.setAttribute("position", posAttr);
  geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute("uv", uvAttr);
  geometry.setAttribute("aEntityIndex", entAttr);
  geometry.setAttribute("aOpacity", opAttr);
  geometry.setAttribute("aEdgeSoft", softAttr);
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.setDrawRange(0, 0);

  // Prefer Track 2's dedicated soft-feathered `textKnockout` material (with aOpacity/aEdgeSoft & depthWrite=false)
  const sharedKoMat = sharedMaterials?.textKnockout || sharedMaterials?.paperKnockout || null;
  const ownsMaterial = !sharedKoMat;
  const material = sharedKoMat || createFallbackPaperKnockoutMaterial({ focusTex, focusActive });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "heavens_text_knockouts";
  mesh.frustumCulled = false;

  function update(skyLabels) {
    let pCount = 0;
    for (let i = 0; i < skyLabels.length && pCount < maxPills; i++) {
      const lbl = skyLabels[i];
      if (!lbl || lbl.isFrameLabel) continue;
      const op = lbl.opacity ?? lbl.opacityTarget ?? 1.0;
      if (op <= 0.02) continue;

      const wM = (lbl.boxWMm || 12.0) * 0.001;
      const hM = (lbl.boxHMm || 3.0) * 0.001;
      // Tight micro-knockout collar so constellation engraving breathes cleanly around letters
      const padX = 0.00085;
      const padY = 0.00065;
      const hw = wM * 0.5 + padX;
      const hh = hM * 0.5 + padY;
      const ch = Math.min(hw * 0.38, hh * 0.56);

      const rad = (lbl.angleDeg || 0.0) * DEG2RAD;
      const ca = Math.cos(rad);
      const sa = Math.sin(rad);
      const eIdx = lbl.entityIndex !== undefined ? lbl.entityIndex : ENTITY_SLOTS.BACKGROUND;

      const ring = [
        [+hw - ch, -hh],
        [+hw, -hh + ch],
        [+hw, +hh - ch],
        [+hw - ch, +hh],
        [-hw + ch, +hh],
        [-hw, +hh - ch],
        [-hw, -hh + ch],
        [-hw + ch, -hh],
      ];

      const vBase = pCount * VERTS_PER_PILL;
      positions[vBase * 3] = lbl.xM;
      positions[vBase * 3 + 1] = lbl.yM;
      positions[vBase * 3 + 2] = 0.0;
      uvs[vBase * 2] = 0.5;
      uvs[vBase * 2 + 1] = 0.5;
      entityIndices[vBase] = eIdx;
      opacities[vBase] = op;
      edgeSoft[vBase] = 0.96;

      for (let k = 0; k < 8; k++) {
        const lx = ring[k][0];
        const ly = ring[k][1];
        const wx = lbl.xM + lx * ca - ly * sa;
        const wy = lbl.yM + lx * sa + ly * ca;
        const vi = vBase + 1 + k;
        positions[vi * 3] = wx;
        positions[vi * 3 + 1] = wy;
        positions[vi * 3 + 2] = 0.0;
        uvs[vi * 2] = (lx / hw) * 0.5 + 0.5;
        uvs[vi * 2 + 1] = (ly / hh) * 0.5 + 0.5;
        entityIndices[vi] = eIdx;
        opacities[vi] = op;
        edgeSoft[vi] = 0.35; // Soft feathering at outer chamfer perimeter
      }

      pCount++;
    }

    posAttr.needsUpdate = true;
    uvAttr.needsUpdate = true;
    entAttr.needsUpdate = true;
    opAttr.needsUpdate = true;
    softAttr.needsUpdate = true;
    geometry.setDrawRange(0, pCount * TRIS_PER_PILL * 3);
    geometry.computeBoundingSphere();
    return pCount;
  }

  function applyPreset(preset) {
    if (!ownsMaterial || !preset) return;
    if (preset.paperColor !== undefined && material.uniforms?.uPaperColor) {
      material.uniforms.uPaperColor.value.set(preset.paperColor);
    }
    if (preset.grainStrength !== undefined && material.uniforms?.uGrainStrength) {
      material.uniforms.uGrainStrength.value = preset.grainStrength;
    }
  }

  function setFocusActive(val) {
    if (!ownsMaterial) return;
    if (material.uniforms?.uFocusActive) {
      material.uniforms.uFocusActive.value = Number(val) || 0.0;
    }
  }

  return {
    mesh,
    material,
    update,
    applyPreset,
    setFocusActive,
    dispose() {
      geometry.dispose();
      if (ownsMaterial) material.dispose();
    },
  };
}
