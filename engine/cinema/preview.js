import * as THREE from "three";
import { screenPath, roadVertex } from "./roads.js";

// Preview follows the native connected snap path. Two reusable draws; no Canvas gradients.
export function createPreview(scene, local, palette) {
  const lineMaterial = new THREE.ShaderMaterial({
    uniforms: {
      u_resolution: { value: new THREE.Vector2(1, 1) },
      u_color: { value: new THREE.Color(palette["map-player"]).multiplyScalar(2.4) },
      u_time: { value: 0 },
      u_length: { value: 1 },
      u_mpp: { value: 1 },
    },
    vertexShader: roadVertex,
    fragmentShader: `precision highp float;varying vec2 vUv;uniform vec3 u_color;uniform float u_time;uniform float u_length;uniform float u_mpp;void main(){float distancePx=vUv.x*u_length/max(.001,u_mpp);if(mod(distancePx-u_time*22.,15.)>8.)discard;float edge=1.-smoothstep(.62,1.,abs(vUv.y));gl_FragColor=vec4(u_color,edge*.65);}`,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    side: THREE.DoubleSide,
  });
  const line = new THREE.Mesh(new THREE.BufferGeometry(), lineMaterial);
  line.frustumCulled = false;
  line.renderOrder = 6;
  line.visible = false;
  scene.add(line);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.BufferAttribute(new Float32Array(3), 3),
  );
  const tipMaterial = new THREE.ShaderMaterial({
    uniforms: {
      u_ratio: { value: 1 },
      u_color: { value: new THREE.Color(palette["map-player"]).multiplyScalar(2.8) },
    },
    vertexShader: `uniform float u_ratio;void main(){gl_PointSize=17.*u_ratio;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `precision highp float;uniform vec3 u_color;void main(){float r=length(gl_PointCoord*2.-1.);float core=1.-smoothstep(.25,.45,r);float ring=1.-smoothstep(.06,.16,abs(r-.75));float a=max(core,ring*.65);if(a<.01)discard;gl_FragColor=vec4(u_color,a);}`,
    transparent: true,
    depthWrite: false,
    depthTest: false,
  });
  const tip = new THREE.Points(geometry, tipMaterial);
  tip.frustumCulled = false;
  tip.renderOrder = 7;
  tip.visible = false;
  scene.add(tip);
  let reference = null,
    builds = 0;
  return {
    update(preview, playing, time, mpp, ratio, width, height) {
      const visible = !!(playing && preview?.active && preview.point);
      tip.visible = visible;
      line.visible = visible && preview.pathCoords?.length > 1;
      if (!visible) return false;
      if (line.visible && reference !== preview.pathCoords) {
        reference = preview.pathCoords;
        const points = reference.map((p) => local([p.lng, p.lat]));
        let length = 0;
        for (let i = 1; i < points.length; i++)
          length +=
            Math.hypot(
              points[i][0] - points[i - 1][0],
              points[i][1] - points[i - 1][1],
            ) * 10;
        line.geometry.dispose();
        line.geometry = screenPath(points, 3.2, 0.85);
        lineMaterial.uniforms.u_length.value = length;
        builds++;
      }
      lineMaterial.uniforms.u_time.value = time;
      lineMaterial.uniforms.u_mpp.value = mpp;
      lineMaterial.uniforms.u_resolution.value.set(width, height);
      const p = local([preview.point.lng, preview.point.lat]);
      geometry.attributes.position.setXYZ(0, p[0], 0.95, p[1]);
      geometry.attributes.position.needsUpdate = true;
      tipMaterial.uniforms.u_ratio.value = ratio;
      return true;
    },
    recolor() {
      lineMaterial.uniforms.u_color.value.set(palette["map-player"]).multiplyScalar(2.4);
      tipMaterial.uniforms.u_color.value.set(palette["map-player"]).multiplyScalar(2.8);
    },
    state: () => ({ builds, visible: tip.visible }),
  };
}
