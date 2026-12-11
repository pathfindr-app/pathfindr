import * as THREE from 'three';

const edgeKey = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);

// Derive arterial subtree weight, heuristic proximity, true g-distance, and optimal-corridor
// membership from the existing A* output without touching the native search algorithm.
export function analyzeSearchTree(explored, cameFrom, optimalPath, startNode, endNode, nodePoint) {
  const weight = new Map();
  const heur = new Map();
  const gDist = new Map();
  const optimalEdges = new Set();
  if (!explored?.length) return { weight, heur, gDist, optimalEdges, maxG: 1 };

  const startPos = nodePoint(startNode ?? explored[0]);
  const endPos = nodePoint(endNode ?? optimalPath?.at(-1));
  const span = startPos && endPos ? Math.max(1e-4, Math.hypot(endPos[0] - startPos[0], endPos[1] - startPos[1])) : 1;

  // 1. Subtree descendant count (leaves -> root) for vascular arterial weighting.
  const subSize = new Map();
  for (let i = explored.length - 1; i >= 0; i--) {
    const id = explored[i];
    const count = (subSize.get(id) || 0) + 1;
    subSize.set(id, count);
    const parent = cameFrom?.get(id);
    if (parent !== undefined) subSize.set(parent, (subSize.get(parent) || 0) + count);
  }
  let maxSub = 1;
  for (const v of subSize.values()) if (v > maxSub) maxSub = v;
  const logMax = Math.log1p(maxSub) || 1;

  // 2. Cumulative travel distance from start (root -> leaves) + heuristic proximity to goal.
  const rawG = new Map();
  const rootId = startNode ?? explored[0];
  rawG.set(rootId, 0);
  let maxG = 1e-4;
  for (let i = 0; i < explored.length; i++) {
    const id = explored[i];
    const p = nodePoint(id);
    if (!p) continue;
    const parent = cameFrom?.get(id);
    if (parent !== undefined && !rawG.has(id)) {
      const pp = nodePoint(parent);
      const step = pp ? Math.hypot(p[0] - pp[0], p[1] - pp[1]) * 10 : 0;
      const gVal = (rawG.get(parent) ?? 0) + step;
      rawG.set(id, gVal);
      if (gVal > maxG) maxG = gVal;
    } else if (!rawG.has(id)) {
      rawG.set(id, 0);
    }
    const toEnd = endPos ? Math.hypot(p[0] - endPos[0], p[1] - endPos[1]) : span;
    const proximity = Math.max(0, Math.min(1, 1 - toEnd / span));
    heur.set(id, Math.pow(proximity, 1.55));
  }

  // Also cover frontier children that were discovered (in cameFrom) even if not yet popped into explored.
  if (cameFrom) {
    for (const [child, parent] of cameFrom) {
      if (!subSize.has(child)) subSize.set(child, 1);
      const cp = nodePoint(child);
      if (!cp) continue;
      if (!rawG.has(child)) {
        const pp = nodePoint(parent);
        const step = pp ? Math.hypot(cp[0] - pp[0], cp[1] - pp[1]) * 10 : 0;
        const gVal = (rawG.get(parent) ?? 0) + step;
        rawG.set(child, gVal);
        if (gVal > maxG) maxG = gVal;
      }
      if (!heur.has(child)) {
        const toEnd = endPos ? Math.hypot(cp[0] - endPos[0], cp[1] - endPos[1]) : span;
        const proximity = Math.max(0, Math.min(1, 1 - toEnd / span));
        heur.set(child, Math.pow(proximity, 1.55));
      }
      const w = Math.log1p(subSize.get(child) || 1) / logMax;
      weight.set(edgeKey(parent, child), Math.min(1, Math.max(0.06, w)));
    }
  }

  for (const [id, gVal] of rawG) gDist.set(id, Math.min(1, gVal / maxG));

  if (optimalPath?.length > 1) {
    for (let i = 1; i < optimalPath.length; i++) {
      const k = edgeKey(optimalPath[i - 1], optimalPath[i]);
      optimalEdges.add(k);
      // Ensure winning corridor reads with strong arterial continuity.
      weight.set(k, Math.max(weight.get(k) || 0, 0.85));
    }
  }

  return { weight, heur, gDist, optimalEdges, maxG };
}

// Smooth, non-strobing intersection synapse rings emitted where A* branches (degree >= 2).
export function createSynapses(scene, limit = 160) {
  const positions = new Float32Array(limit * 3);
  const styles = new Float32Array(limit * 4); // x: progress (0..1), y: strength, z: sizePx, w: heur
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('a_style', new THREE.BufferAttribute(styles, 4).setUsage(THREE.DynamicDrawUsage));

  const material = new THREE.ShaderMaterial({
    uniforms: {
      u_ratio: { value: 1 },
      u_color: { value: new THREE.Color(window.PathfindrPalette.colors.pink).multiplyScalar(1.8) },
      u_pull: { value: new THREE.Color(window.PathfindrPalette.colors['map-optimal']).multiplyScalar(1.9) },
    },
    vertexShader: `
      attribute vec4 a_style;
      uniform float u_ratio;
      varying vec4 v_style;
      void main() {
        v_style = a_style;
        gl_PointSize = a_style.z * u_ratio;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform vec3 u_color;
      uniform vec3 u_pull;
      varying vec4 v_style;
      void main() {
        vec2 p = gl_PointCoord * 2. - 1.;
        float r = length(p);
        if (r > 1.) discard;
        float prog = v_style.x;
        float strength = v_style.y;
        float heur = v_style.w;
        // Gentle smooth attack and slow ease-out decay — never strobing.
        float env = smoothstep(0., .16, prog) * pow(max(0., 1. - prog), 1.65);
        float ringRadius = mix(.16, .84, 1. - pow(1. - prog, 2.2));
        float ring = exp(-pow((r - ringRadius) / .13, 2.)) * .58;
        float core = exp(-r * r * 14.) * (1. - prog * .75) * .62;
        vec3 col = mix(u_color, u_pull, heur * .42);
        float alpha = (ring + core) * env * strength * .44;
        if (alpha < .004) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
  });

  const points = new THREE.Points(geo, material);
  points.frustumCulled = false;
  points.renderOrder = 4;
  points.visible = false;
  scene.add(points);

  const ringBuffer = [];
  let cursor = 0;

  return {
    reset() {
      ringBuffer.length = 0;
      cursor = 0;
      points.visible = false;
    },
    emit(x, z, born, degree, heur = 0) {
      const strength = Math.min(1, 0.45 + Math.max(0, degree - 2) * 0.28);
      const item = { x, z, born, strength, heur };
      if (ringBuffer.length < limit) ringBuffer.push(item);
      else ringBuffer[cursor % limit] = item;
      cursor++;
    },
    update(time, ratio, enabled = true) {
      if (!enabled || !ringBuffer.length) {
        points.visible = false;
        return 0;
      }
      const duration = 0.68;
      let count = 0;
      for (let i = 0; i < ringBuffer.length; i++) {
        const s = ringBuffer[i];
        const age = time - s.born;
        if (age < 0 || age > duration) continue;
        const prog = age / duration;
        const j = count * 3;
        const k = count * 4;
        positions[j] = s.x;
        positions[j + 1] = 0.78;
        positions[j + 2] = s.z;
        styles[k] = prog;
        styles[k + 1] = s.strength;
        styles[k + 2] = 18 + s.strength * 12;
        styles[k + 3] = s.heur;
        count++;
      }
      geo.setDrawRange(0, count);
      geo.attributes.position.needsUpdate = true;
      geo.attributes.a_style.needsUpdate = true;
      material.uniforms.u_ratio.value = ratio;
      points.visible = count > 0;
      return count;
    },
    recolor(pinkHdr, pullHdr) {
      material.uniforms.u_color.value.copy(pinkHdr);
      material.uniforms.u_pull.value.copy(pullHdr);
    },
    material,
  };
}

// Graceful world-plane Goal Lock-In ripple at the destination when A* hits the end node.
export function createGoalLockIn(scene) {
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.rotateX(-Math.PI / 2);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      u_progress: { value: 1 },
      u_primary: { value: new THREE.Color(window.PathfindrPalette.colors['map-optimal']).multiplyScalar(2.4) },
      u_accent: { value: new THREE.Color(window.PathfindrPalette.colors.pink).multiplyScalar(1.8) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv * 2. - 1.;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform float u_progress;
      uniform vec3 u_primary;
      uniform vec3 u_accent;
      varying vec2 vUv;
      void main() {
        float r = length(vUv);
        if (r > 1. || u_progress <= 0. || u_progress >= 1.) discard;
        float ease = 1. - pow(1. - u_progress, 2.8);
        float fade = smoothstep(0., .10, u_progress) * pow(max(0., 1. - u_progress), 1.45);
        // Leading cyan lock-in ring + trailing pink echo ring + calm center bloom.
        float r1 = mix(.08, .92, ease);
        float r2 = mix(.04, .74, max(0., ease - .08));
        float ring1 = exp(-pow((r - r1) / .055, 2.));
        float ring2 = exp(-pow((r - r2) / .095, 2.)) * .45;
        float center = exp(-r * r * 24.) * pow(max(0., 1. - u_progress * 1.4), 2.) * .85;
        vec3 col = u_primary * (ring1 + center) + u_accent * ring2;
        float alpha = clamp((ring1 * .72 + ring2 * .42 + center * .65) * fade, 0., .85);
        if (alpha < .004) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });

  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  mesh.visible = false;
  scene.add(mesh);

  let triggeredAt = -1;
  let anchor = null;

  return {
    reset() {
      triggeredAt = -1;
      anchor = null;
      mesh.visible = false;
    },
    trigger(point, nowSec) {
      if (triggeredAt >= 0 || !point) return;
      triggeredAt = nowSec;
      anchor = point;
    },
    update(nowSec, metersPerPixel, enabled = true) {
      if (!enabled || triggeredAt < 0 || !anchor) {
        mesh.visible = false;
        return;
      }
      const duration = 1.25;
      const prog = (nowSec - triggeredAt) / duration;
      if (prog <= 0 || prog >= 1) {
        mesh.visible = false;
        return;
      }
      // Keep ripple comfortably sized in screen space (~145px radius) while living on the 3D map plane.
      const diameterWorld = Math.max(24, (metersPerPixel * 290) / 10);
      mesh.position.set(anchor[0], 0.82, anchor[1]);
      mesh.scale.set(diameterWorld, 1, diameterWorld);
      material.uniforms.u_progress.value = prog;
      mesh.visible = true;
    },
    recolor(primaryHdr, accentHdr) {
      material.uniforms.u_primary.value.copy(primaryHdr);
      material.uniforms.u_accent.value.copy(accentHdr);
    },
    material,
  };
}
