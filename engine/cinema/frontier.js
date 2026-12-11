import * as THREE from 'three';
// Luminous comet tips sit at advancing relaxation fronts; larger pool prevents dense-grid dropoffs.
export function frontierSamples(heatTimes, descriptors, time, limit = 720, pool = null) {
  const samples = pool ? pool.active : [];
  samples.length = 0;
  let count = 0;
  for (const [key, born] of heatTimes) {
    const d = descriptors.get(key);
    if (!d) continue;
    const age = time - born;
    const travel = Math.max(0.075, Math.min(0.46, d.meters / 340));
    if (age < 0 || age > travel + 0.38) continue;
    const progress = Math.min(1, age / travel);
    // Smooth attack + gentle ease-out tail — never harsh popping.
    const attack = Math.min(1, age / 0.04);
    const life = attack * Math.exp(-Math.max(0, age - travel) * 5.8);
    const artery = d.weight ?? 0.4;
    const heur = d.heur ?? 0;
    const scale = 0.85 + artery * 0.45;
    for (let j = 0; j < 3; j++) {
      const t = Math.max(0, progress - j * 0.11);
      const sample = pool ? pool.objects[count % limit] : {};
      sample.key = key;
      sample.t = t;
      sample.x = d.from[0] + (d.to[0] - d.from[0]) * t;
      sample.z = d.from[1] + (d.to[1] - d.from[1]) * t;
      sample.life = life * (j === 0 ? 0.85 : j === 1 ? 0.36 : 0.16);
      sample.size = (j === 0 ? 14 : j === 1 ? 8.5 : 5) * scale;
      sample.heur = heur;
      samples[count % limit] = sample;
      count++;
    }
  }
  return samples;
}

export function createFrontier(scene, limit = 720) {
  const positions = new Float32Array(limit * 3);
  const styles = new Float32Array(limit * 3); // x: life, y: size, z: heur
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('a_style', new THREE.BufferAttribute(styles, 3).setUsage(THREE.DynamicDrawUsage));
  const material = new THREE.ShaderMaterial({
    uniforms: {
      u_ratio: { value: 1 },
      u_color: { value: new THREE.Color(window.PathfindrPalette.colors.pink).multiplyScalar(2.6) },
      u_pull: { value: new THREE.Color(window.PathfindrPalette.colors['map-optimal']).multiplyScalar(2.6) },
      u_core: { value: new THREE.Color(window.PathfindrPalette.colors.text).multiplyScalar(2.8) },
    },
    vertexShader: `
      attribute vec3 a_style;
      uniform float u_ratio;
      varying float v_life;
      varying float v_heur;
      void main() {
        v_life = a_style.x;
        v_heur = a_style.z;
        gl_PointSize = a_style.y * u_ratio;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform vec3 u_color;
      uniform vec3 u_pull;
      uniform vec3 u_core;
      varying float v_life;
      varying float v_heur;
      void main() {
        vec2 p = gl_PointCoord * 2. - 1.;
        float r2 = dot(p, p);
        if (r2 > 1.) discard;
        float core = exp(-r2 * 18.);
        float halo = exp(-r2 * 4.5) * (1. - smoothstep(.15, 1., r2)) * .42;
        float star = (exp(-abs(p.x) * 18. - abs(p.y) * 4.5) + exp(-abs(p.y) * 18. - abs(p.x) * 4.5)) * (1. - smoothstep(.25, 1., r2)) * .16;
        vec3 tint = mix(u_color, u_pull, v_heur * .48);
        vec3 col = mix(tint, u_core, core * .72);
        float a = (core * .85 + halo + star) * v_life * .78;
        if (a < .004) discard;
        gl_FragColor = vec4(col, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geo, material);
  points.frustumCulled = false;
  points.renderOrder = 5;
  scene.add(points);
  let count = 0;
  const pool = { objects: Array.from({ length: limit }, () => ({})), active: [] };
  return {
    samples: (heat, segments, time) => frontierSamples(heat, segments, time, limit, pool),
    update(samples, ratio) {
      count = samples.length;
      for (let i = 0; i < count; i++) {
        const p = samples[i];
        const j = i * 3;
        positions[j] = p.x;
        positions[j + 1] = 0.9;
        positions[j + 2] = p.z;
        styles[j] = p.life;
        styles[j + 1] = p.size;
        styles[j + 2] = p.heur || 0;
      }
      geo.setDrawRange(0, count);
      geo.attributes.position.needsUpdate = true;
      geo.attributes.a_style.needsUpdate = true;
      material.uniforms.u_ratio.value = ratio;
      points.visible = count > 0;
    },
    snapshot: () => ({ particles: count }),
    material,
  };
}
