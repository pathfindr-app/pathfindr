import {structures} from './cinema/structures.js?v=connectivity-20261105';
import {connectedTurns} from './cinema/connected-turns.js?v=connectivity-20261105';
let turnCues;
import {contextRoads} from './cinema/context-roads.js?v=connectivity-20261105';
import * as THREE from "three";
import { EffectComposer } from "../vendor/three-addons/postprocessing/EffectComposer.js";
import { RenderPass } from "../vendor/three-addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "../vendor/three-addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "../vendor/three-addons/postprocessing/ShaderPass.js";
import { FXAAShader } from "../vendor/three-addons/shaders/FXAAShader.js";
import { createHistory } from "./cinema/history.js?v=globe-trails-20261105";
import { createPreview } from "./cinema/preview.js?v=mobile-20261105";
import { OutputPass } from "../vendor/three-addons/postprocessing/OutputPass.js";
import {
  screenRibbon,
  screenRibbonsSteps,
  ribbonVertexCount,
  screenPath,
  roadVertex,
  heatRoadVertex,
  growingFrontFragment,
  backgroundRoadMaterial,
} from "./cinema/roads.js?v=astar-optics-20261130c";
import { createFrontier } from "./cinema/frontier.js?v=astar-optics-20261130e";
import {
  analyzeSearchTree,
  createSynapses,
  createGoalLockIn,
} from "./cinema/astar-fx.js?v=astar-optics-20261130c";
const host = window.PathfindrCinemaHost,
  palette = window.PathfindrPalette.colors;
const rgb = (name) => {
  const c = new THREE.Color(palette[name]);
  return [c.r, c.g, c.b];
};
const requestedBuildings = new URLSearchParams(location.search).get("buildings");
const buildingMode = ["flat","off"].includes(requestedBuildings) ? requestedBuildings : "3d";
const status = {
  buildingMode,
  active: false,
  error: null,
  worldRevision: 0,
  particles: 0,
  water: 0,
  parks: 0,
  draws: 0,
  renderer: "cinema",
  effects: {
    bloom: true,
    antialias: "FXAA",
    preview: "HDR",
    depthOfField: false,
  },
  zoomAtSearch: null,
  resizes: 0,
  triangles: 0,
  cpuMs: 0,
};
let routeHead, history, preview, fxaa;
let preparation, preparationTiming;
let buildingMeshes = [],
  processedCount = 0,
  pathDistances = [],
  sizeDirty = true,
  lastQuality = "",
  lastWidth = 0,
  lastHeight = 0,
  lastReadout = "",
  lastReadoutAt = 0;
const worldTransform = new THREE.Matrix4();
let map,
  renderer,
  composer,
  scene,
  camera,
  canvas,
  worldGroup,
  heatMesh,
  pathMesh,
  userMesh,
  heatMaterial,
  pathMaterial,
  userMaterial,
  baseRoads,
  frontier,
  synapses,
  goalLockIn,
  origin,
  scale,
  matrix,
  latest,
  cityKey,
  visualIdentity,
  searchMetrics = null,
  times = new Map(),
  ranges = new Map(),
  descriptors = new Map(),
  heatAttribute,
  reverseAttribute,
  metaAttribute,
  visualOrigin = 0,
  lastSequence = -1,
  lastPath = "",
  lastUser = "",
  lastDraw = 0;
const key = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);
function fail(error) {
  status.error = error.message;
  preparation?.cancel();
  status.active = false;
  document.body.classList.remove("cinema-game", "cinema-drawing");
  if (canvas) canvas.hidden = true;
  window.PathfindrRendererPolicy?.fallback(error);
  console.error("[Cinema game]", error);
}
function local(p) {
  const m = window.maplibregl.MercatorCoordinate.fromLngLat(p);
  return [(m.x - origin.x) / scale, (m.y - origin.y) / scale];
}
function nodePoint(id) {
  const p = host.state().nodes.get(id);
  return p ? local([p.lng, p.lat]) : null;
}
function disposeMesh(mesh) {
  if (!mesh) return;
  scene.remove(mesh);
  mesh.geometry.dispose();
  if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
  else mesh.material.dispose();
}
function material(fragment, extra = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      u_resolution: {
        value: new THREE.Vector2(map.getCanvas().clientWidth, map.getCanvas().clientHeight),
      },
      ...extra,
    },
    vertexShader: roadVertex,
    fragmentShader: fragment,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    side: THREE.DoubleSide,
  });
}
function routeGain(color, target = 1.25) {
  return Math.min(
    6,
    target /
      Math.max(0.05, 0.2126 * color[0] + 0.7152 * color[1] + 0.0722 * color[2]),
  );
}
function searchColors() {
  const pinkRgb = rgb("pink");
  const optRgb = rgb("map-optimal");
  const search = new THREE.Color(palette.pink).multiplyScalar(
    routeGain(pinkRgb, 1.18),
  );
  const tip = new THREE.Color(palette.pink)
    .lerp(new THREE.Color(palette.text), 0.72)
    .multiplyScalar(1.95);
  const hsl = {};
  new THREE.Color(palette.pink).getHSL(hsl);
  const ember = new THREE.Color()
    .setHSL(
      (hsl.h - 0.13 + 1) % 1,
      Math.min(1, hsl.s * 1.08),
      Math.min(0.42, Math.max(0.24, hsl.l * 0.56)),
    )
    .lerp(new THREE.Color(palette["map-water"]), 0.12)
    .multiplyScalar(0.95);
  const pull = new THREE.Color(palette["map-optimal"]).multiplyScalar(
    routeGain(optRgb, 1.45),
  );
  const frontierMain = new THREE.Color(palette.pink).multiplyScalar(
    routeGain(pinkRgb, 1.95),
  );
  const frontierPull = new THREE.Color(palette["map-optimal"]).multiplyScalar(
    routeGain(optRgb, 2.05),
  );
  const frontierCore = new THREE.Color(palette.text).multiplyScalar(2.15);
  return {
    search,
    tip,
    ember,
    pull,
    frontierMain,
    frontierPull,
    frontierCore,
  };
}
function stroke(ids, color, width, emission, optimal = false) {
  const pts = ids.map(nodePoint).filter(Boolean);
  if (pts.length < 2) return null;
  const mat = material(
    `precision highp float;uniform vec3 u_color;uniform vec3 u_core;uniform float u_reveal;uniform float u_time;uniform float u_length;uniform float u_mpp;uniform float u_owner;uniform float u_flow;uniform float u_motion;varying vec2 vUv;void main(){if(u_reveal<=0.)discard;float backFront=1.-u_reveal;if(u_owner>.5){if(vUv.x<backFront)discard;}else if(vUv.x>u_reveal)discard;float distancePx=vUv.x*u_length/max(.001,u_mpp);float dash=mod(distancePx-u_time*18.*u_flow,u_owner>.5?10.:24.);float dashMask=1.;if(u_owner>.5){if(u_flow>.5&&dash>6.)dashMask=0.;}else if(u_flow>.5&&dash>16.){dashMask=.48;}float y=abs(vUv.y);float core=1.-smoothstep(.26,.54,y);float halo=exp(-y*3.0)*(1.-smoothstep(.74,1.,y))*.48;float charge=pow(max(0.,1.-abs(fract(distancePx/145.-u_time*.22)-.5)*2.),10.)*u_motion;float backHead=0.;if(u_owner>.5){float span=clamp(55./max(u_length,35.),.05,.24);backHead=exp(-max(0.,vUv.x-backFront)/span)*smoothstep(0.,.06,u_reveal)*(1.-smoothstep(.88,1.,u_reveal));}vec3 col=u_color*(core*(1.08+.30*charge)+halo*.92)+u_core*core*(backHead*1.30+.24*charge);float a=clamp((core*.96+halo*.70)*dashMask,0.,1.);gl_FragColor=vec4(col,a);}`,
    {
      u_color: {
        value: new THREE.Vector3(...color).multiplyScalar(
          routeGain(color, optimal ? 1.45 : 1.25),
        ),
      },
      u_core: {
        value: new THREE.Color(palette.text).multiplyScalar(1.85),
      },
      u_reveal: { value: 0 },
      u_time: { value: 0 },
      u_length: { value: (host.distances(ids).at(-1) || 1) * 1000 },
      u_mpp: { value: 1 },
      u_owner: { value: optimal ? 1 : 0 },
      u_flow: { value: 0 },
      u_motion: { value: 1 },
    },
  );
  const mesh = new THREE.Mesh(screenPath(pts, width, 0.7), mat);
  mesh.frustumCulled = false;
  scene.add(mesh);
  return mesh;
}
function surfaceMaterial(color, water) {
  const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => {
    s.uniforms.u_time = { value: 0 };
    mat.userData.shader = s;
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vLand;")
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvLand=position.xz;",
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec2 vLand;uniform float u_time;",
      )
      .replace(
        "#include <color_fragment>",
        water
          ? `#include <color_fragment>
float w1=sin(vLand.x*.14-u_time*.28+cos(vLand.y*.09+u_time*.14));
float w2=sin(vLand.y*.22+u_time*.21-vLand.x*.07);
float glint=pow(max(0.,w1*w2),3.0);
diffuseColor.rgb=diffuseColor.rgb*(1.06+.065*w1+.04*w2)+vec3(.03,.11,.16)*glint;`
          : `#include <color_fragment>
float p1=sin(vLand.x*.28)*sin(vLand.y*.31);
float p2=sin(vLand.x*.85+vLand.y*.72);
float canopy=.5+.5*(p1*.65+p2*.35);
diffuseColor.rgb=diffuseColor.rgb*(1.04+.14*canopy)+vec3(.006,.024,.014)*canopy;`,
      );
  };
  return mat;
}
function disposeWorld(group) {
  if (!group) return;
  const materials = new Set();
  group.traverse(object => {object.geometry?.dispose();for (const material of [].concat(object.material || [])) materials.add(material);});
  for (const material of materials) material.dispose();
  scene?.remove(group);
}
function discardPrepared(payload) {
  disposeWorld(payload.group);
  if (worldGroup === payload.group) {
    worldGroup = scene ? payload.retired : null;
    if (worldGroup) worldGroup.visible = true;
  }
}
function* buildWorld(data, g) {
  const retired = worldGroup;
  if (retired) retired.visible = false;
  worldGroup = new THREE.Group();
  const group = worldGroup;
  let complete = false;
  scene.add(group);
  try {
  origin = window.maplibregl.MercatorCoordinate.fromLngLat([
    data.location.lng,
    data.location.lat,
  ]);
  scale = origin.meterInMercatorCoordinateUnits() * 10;
  status.water = 0;
  status.parks = 0;
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(4000, 4000),
    new THREE.MeshBasicMaterial({
      color: palette["map-ground"],
      side: THREE.DoubleSide,
    }),
  );
  ground.material.userData.paletteRole = "map-ground";
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.2;
  worldGroup.add(ground);
  for (const s of data.data.surfaces || []) {
    if (!s.rings?.[0]?.length) continue;
    const shape = new THREE.Shape(
      s.rings[0].map((p) => {
        const q = local(p);
        return new THREE.Vector2(q[0], -q[1]);
      }),
    );
    for (const ring of s.rings.slice(1))
      shape.holes.push(
        new THREE.Path(
          ring.map((p) => {
            const q = local(p);
            return new THREE.Vector2(q[0], -q[1]);
          }),
        ),
      );
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    const water = s.kind === "water";
    const mesh = new THREE.Mesh(
      geo,
      surfaceMaterial(
        water
          ? palette["map-water"]
          : s.kind === "park"
            ? palette["map-park"]
            : palette["map-forest"],
        water,
      ),
    );
    mesh.material.userData.paletteRole = water
      ? "map-water"
      : s.kind === "park"
        ? "map-park"
        : "map-forest";
    mesh.position.y = water ? 0.015 : 0.025;
    worldGroup.add(mesh);
    status[water ? "water" : "parks"]++;
    yield;
  }
  const buildingChunks = new Map();
  let rounded = 0;
  buildingMeshes = [];
  for (const feature of buildingMode === "off" ? [] : data.buildings?.features || []) {
    const rings = feature.geometry.coordinates;
    if (!rings[0]?.length) continue;
    const shape = new THREE.Shape(
      rings[0].map((p) => {
        const q = local(p);
        return new THREE.Vector2(q[0], -q[1]);
      }),
    );
    for (const ring of rings.slice(1))
      shape.holes.push(
        new THREE.Path(
          ring.map((p) => {
            const q = local(p);
            return new THREE.Vector2(q[0], -q[1]);
          }),
        ),
      );
    let soft = false;
    if (buildingMode === "3d" && rounded < 160) {
      let minX = Infinity,
        maxX = -Infinity,
        minY = Infinity,
        maxY = -Infinity;
      for (const p of shape.getPoints()) {
        minX = Math.min(minX, p.x);
        maxX = Math.max(maxX, p.x);
        minY = Math.min(minY, p.y);
        maxY = Math.max(maxY, p.y);
      }
      soft = maxX - minX > 1.4 && maxY - minY > 1.4;
      if (soft) rounded++;
    }
    const geo = buildingMode === "flat" ? new THREE.ShapeGeometry(shape).toNonIndexed() : new THREE.ExtrudeGeometry(shape, {
      depth: (feature.properties.height || 12) * 0.1,
      bevelEnabled: soft,
      bevelSize: 0.07,
      bevelThickness: 0.08,
      bevelSegments: 2,
      steps: 1,
    });
    geo.rotateX(-Math.PI / 2);
    const q = local(rings[0][0]),
      cellSize = buildingMode === "flat" ? 40 : 20,
      cell = `${Math.floor(q[0] / cellSize)}:${Math.floor(q[1] / cellSize)}`;
    if (!buildingChunks.has(cell)) buildingChunks.set(cell, []);
    buildingChunks.get(cell).push(geo);
    yield;
  }
  const buildingMaterial = new THREE.MeshStandardMaterial({
    color: palette["map-building"],
    roughness: 0.86,
    metalness: 0.12,
    side: THREE.DoubleSide,
  });
  buildingMaterial.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vBldPos;\nvarying vec3 vBldNorm;",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvBldPos=position;\nvBldNorm=normal;",
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vBldPos;\nvarying vec3 vBldNorm;",
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
float bHash=fract(sin(dot(floor(vBldPos.xz*.38),vec2(12.9898,78.233)))*43758.5453);
float isRoof=smoothstep(.65,.95,abs(vBldNorm.y));
float baseAo=mix(.78,1.10,smoothstep(0.,1.6,vBldPos.y));
float floorBand=(1.-isRoof)*smoothstep(.68,.92,sin(vBldPos.y*9.5))*smoothstep(.35,1.2,vBldPos.y);
float roofTone=mix(.93,1.12,bHash);
diffuseColor.rgb*=baseAo*mix(.94,roofTone,isRoof);
diffuseColor.rgb+=vec3(.028,.042,.064)*isRoof+vec3(.055,.046,.032)*floorBand*.32;`,
      );
  };
  buildingMaterial.userData.paletteRole = "map-building";
  for (const geos of buildingChunks.values()) {
    const geo = mergeGeometry(geos);
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, buildingMaterial);
    if (buildingMode === "flat") mesh.position.y = 0.04;
    buildingMeshes.push(mesh);
    worldGroup.add(mesh);
    geos.forEach((g) => g.dispose());
    yield;
  }
  worldTransform.set(
    scale,
    0,
    0,
    origin.x,
    0,
    0,
    scale,
    origin.y,
    0,
    scale,
    0,
    0,
    0,
    0,
    0,
    1,
  );
  const positions = [];
  let roadWork = 0;
  for (const e of g.edgeList) {
    const a = local([e.fromPos.lng, e.fromPos.lat]),
      b = local([e.toPos.lng, e.toPos.lat]);
    const hw = e.highway || '';
    const isHwy = /^(motorway|trunk)(?:_link)?$|_link$/.test(hw);
    const roadClass = isHwy
      ? 1.0
      : /^primary$/.test(hw)
        ? 0.65
        : /^(secondary|tertiary)$/.test(hw)
          ? 0.35
          : 0.0;
    const line=[a,b];line.highway=isHwy;line.roadClass=roadClass;line.playable=!g.debug?.largestComponentNodes||g.debug.largestComponentNodes.has(e.from);positions.push(line);
    if (++roadWork % 128 === 0) yield;
  }
  // One draw for all streets; source connectivity stays in the game's graph.
  const merge = yield* screenRibbonsSteps(positions, 2.8, 0.12);
  merge.setAttribute(
    "a_heat",
    new THREE.BufferAttribute(new Float32Array(merge.attributes.position.count).fill(-1), 1),
  );
  baseRoads = new THREE.Mesh(
    merge,
    backgroundRoadMaterial(map.getCanvas().clientWidth, map.getCanvas().clientHeight),
  );
  baseRoads.frustumCulled = false;
  worldGroup.add(baseRoads);
  worldGroup.add(structures(g.edgeList,local,mergeGeometry,map.getCanvas().clientWidth,map.getCanvas().clientHeight,g.debug?.largestComponentNodes));
  turnCues=connectedTurns(worldGroup,local,mergeGeometry,palette);
  const context=window.PathfindrCityPacks?.[data.location.packId]?.contextRoads;
  const surroundings=contextRoads(context,local,baseRoads.material,window.PathfindrHighwayClasses?.[data.location.packId]);worldGroup.add(surroundings);
  status.contextSegments=surroundings.userData.segmentCount;status.contextTiles=surroundings.children.length;
  history?.invalidate();

  visualIdentity = null;
  lastPath = lastUser = "";
  disposeMesh(pathMesh);
  disposeMesh(userMesh);
  pathMesh = userMesh = null;
  yield* buildHeat(g);
  complete = true;
  return {group, retired};
  } finally {
    if (!complete) discardPrepared({group, retired});
  }
}
function mergeGeometry(geos) {
  const out = new THREE.BufferGeometry();
  if (!geos.length) return out;
  for (const name of Object.keys(geos[0].attributes)) {
    const size = geos[0].attributes[name].itemSize;
    let n = 0;
    for (const geo of geos) n += geo.attributes[name].array.length;
    const array = new Float32Array(n);
    let at = 0;
    for (const geo of geos) {
      array.set(geo.attributes[name].array, at);
      at += geo.attributes[name].array.length;
    }
    out.setAttribute(name, new THREE.BufferAttribute(array, size));
  }
  return out;
}
function* buildHeat(g) {
  disposeMesh(heatMesh);
  times.clear();
  ranges.clear();
  descriptors.clear();
  processedCount = 0;
  const geos = [],
    seen = new Set();
  let offset = 0, heatWork = 0;
  for (const [a, edges] of g.edges)
    for (const { neighbor: b } of edges) {
      const k = key(a, b);
      if (seen.has(k)) continue;
      seen.add(k);
      const p = nodePoint(a),
        q = nodePoint(b);
      if (!p || !q) continue;
      const count = ribbonVertexCount(p,q);
      geos.push([p,q]);
      ranges.set(k, { offset, count, fromId: a, toId: b, p, q });
      descriptors.set(k, {
        from: p,
        to: q,
        meters: Math.hypot(p[0] - q[0], p[1] - q[1]) * 10,
      });
      offset += count;
      if (++heatWork % 128 === 0) yield;
    }
  const geo = yield* screenRibbonsSteps(geos, 9.6, 0.5);
  const vCount = geo.attributes.position.count;
  geo.setAttribute("a_heat", new THREE.BufferAttribute(new Float32Array(vCount).fill(-1), 1));
  geo.setAttribute("a_reverse", new THREE.BufferAttribute(new Float32Array(vCount), 1));
  geo.setAttribute("a_meta", new THREE.BufferAttribute(new Float32Array(vCount * 4), 4));
  heatAttribute = geo.attributes.a_heat;
  reverseAttribute = geo.attributes.a_reverse;
  metaAttribute = geo.attributes.a_meta;
  heatAttribute.setUsage(THREE.DynamicDrawUsage);
  reverseAttribute.setUsage(THREE.DynamicDrawUsage);
  metaAttribute.setUsage(THREE.DynamicDrawUsage);
  const sc = searchColors();
  heatMaterial = material(growingFrontFragment, {
    u_time: { value: 0 },
    u_afterglow: { value: 1 },
    u_reveal: { value: 0 },
    u_settle: { value: 0 },
    u_clock: { value: 0 },
    u_motion: { value: 1 },
    u_search: { value: sc.search },
    u_tip: { value: sc.tip },
    u_ember: { value: sc.ember },
    u_pull: { value: sc.pull },
  });
  heatMaterial.vertexShader = heatRoadVertex;
  heatMaterial.blending = THREE.AdditiveBlending;
  heatMesh = new THREE.Mesh(geo, heatMaterial);
  heatMesh.frustumCulled = false;
  heatMesh.renderOrder = 2;
  scene.add(heatMesh);
  status.heatBuilds = (status.heatBuilds || 0) + 1;
}
function resetHeat() {
  times.clear();
  processedCount = 0;
  searchMetrics = null;
  heatAttribute.array.fill(-1);
  reverseAttribute.array.fill(0);
  metaAttribute.array.fill(0);
  heatAttribute.needsUpdate =
    reverseAttribute.needsUpdate =
    metaAttribute.needsUpdate =
      true;
  synapses?.reset();
  goalLockIn?.reset();
}
function updateRoutes(g, now) {
  status.historyPaths = history.update(
    host.history(),
    g,
    host.phase(),
    lastWidth,
    lastHeight,
  );
  status.historySegments=history.segments;
  const v = g.vizState;
  const keepExplorer =
    g.gameMode === "explorer" &&
    Boolean(g.explorerState?.keepRouteVisible) &&
    v.exploredSet.size > 0;
  const active =
    (v.active || host.phase() === "results" || keepExplorer) &&
    v.exploredSet.size > 0;
  const reset =
    active &&
    (visualIdentity !== g.exploredNodes || v.sequenceMs < lastSequence);
  if (reset) {
    resetHeat();
    visualIdentity = g.exploredNodes;
    visualOrigin = now - (v.discoveryTime.values().next().value || 0);
    status.zoomAtSearch = map.getZoom();
    searchMetrics = analyzeSearchTree(
      g.exploredNodes,
      host.tree?.(),
      g.optimalPath,
      g.startNode,
      g.endNode,
      nodePoint,
    );
  }
  lastSequence = v.sequenceMs || 0;
  let dirty = false;
  const events = host.frontiers();
  if (active) {
    const mArr = metaAttribute.array;
    for (; processedCount < v.exploredSet.size; processedCount++) {
      const node = g.exploredNodes[processedCount];
      const born = (v.discoveryTime.get(node) || 0) / 1000;
      const discovered = events?.get(node) || [];
      const nodeHeur = searchMetrics?.heur.get(node) ?? 0;
      if (discovered.length >= 2) {
        const pt = nodePoint(node);
        if (pt) synapses?.emit(pt[0], pt[1], born, discovered.length, nodeHeur);
      }
      for (const neighbor of discovered) {
        const k = key(node, neighbor),
          r = ranges.get(k);
        if (r) {
          times.set(k, born);
          heatAttribute.array.fill(born, r.offset, r.offset + r.count);
          const reverse = node === r.toId;
          reverseAttribute.array.fill(
            reverse ? 1 : 0,
            r.offset,
            r.offset + r.count,
          );
          const edgeWeight = searchMetrics?.weight.get(k) ?? 0.35;
          const isOpt = searchMetrics?.optimalEdges.has(k) ? 1 : 0;
          const hA = searchMetrics?.heur.get(r.fromId) ?? nodeHeur;
          const hB = searchMetrics?.heur.get(r.toId) ?? nodeHeur;
          const gA = searchMetrics?.gDist.get(r.fromId) ?? 0;
          const gB = searchMetrics?.gDist.get(r.toId) ?? 0;
          for (let i = 0; i < r.count; i++) {
            const isB = i % 6 === 1 || i % 6 === 3 || i % 6 === 4;
            const base = (r.offset + i) * 4;
            mArr[base] = edgeWeight;
            mArr[base + 1] = isB ? hB : hA;
            mArr[base + 2] = isB ? gB : gA;
            mArr[base + 3] = isOpt;
          }
          const d = descriptors.get(k);
          d.from = reverse ? r.q : r.p;
          d.to = reverse ? r.p : r.q;
          d.weight = edgeWeight;
          d.heur = reverse ? hA : hB;
          dirty = true;
        }
      }
    }
  }
  if (dirty) {
    heatAttribute.needsUpdate = true;
    reverseAttribute.needsUpdate = true;
    metaAttribute.needsUpdate = true;
  }
  const metersPerPixel =
    (Math.cos((map.getCenter().lat * Math.PI) / 180) * 40075016.686) /
    (512 * 2 ** map.getZoom());
  const reduced = window.PathfindrMotion.reduced();
  const t = Math.max(0, (now - visualOrigin) / 1000);
  const pathKey = g.optimalPath?.join(",") || "";
  if (pathKey !== lastPath) {
    disposeMesh(pathMesh);
    pathMesh = stroke(g.optimalPath || [], rgb("map-optimal"), 8.2, 2.7, true);
    if (pathMesh) pathMesh.renderOrder = 4;
    lastPath = pathKey;
    pathDistances = host.distances(g.optimalPath || []);
  }
  let progress = 0;
  if (pathMesh) {
    const distances = pathDistances,
      i = Math.floor(v.pathProgress || 0),
      f = (v.pathProgress || 0) - i;
    const total = distances.at(-1) || 1;
    progress =
      keepExplorer && !v.active
        ? 1
        : ((distances[i] || 0) +
            ((distances[i + 1] ?? distances[i] ?? 0) - (distances[i] || 0)) *
              f) /
          total;
    if (active && progress > 0 && g.optimalPath?.length) {
      goalLockIn?.trigger(nodePoint(g.optimalPath.at(-1)), now / 1000);
    }
    pathMesh.visible = active;
    pathMesh.material.uniforms.u_mpp.value = metersPerPixel;
    pathMesh.material.uniforms.u_reveal.value = progress;
    pathMesh.material.uniforms.u_time.value = reduced ? 0 : now / 1000;
    pathMesh.material.uniforms.u_flow.value =
      host.phase() === "results" || keepExplorer ? 1 : 0;
    pathMesh.material.uniforms.u_motion.value = reduced ? 0 : 1;
  }
  const settle =
    host.phase() === "results"
      ? 1
      : keepExplorer && !v.active
        ? 0.52
        : v.phase === "settling"
          ? v.settleProgress || 0
          : 0;
  heatMaterial.uniforms.u_time.value = t;
  heatMaterial.uniforms.u_afterglow.value =
    host.phase() === "results"
      ? 0
      : keepExplorer && !v.active
        ? 0.65
        : v.phase === "settling"
          ? Math.max(0, 1 - (v.settleProgress || 0))
          : 1;
  heatMaterial.uniforms.u_reveal.value = progress;
  heatMaterial.uniforms.u_settle.value = settle;
  heatMaterial.uniforms.u_clock.value = reduced ? 0 : now / 1000;
  heatMaterial.uniforms.u_motion.value = reduced ? 0 : 1;
  heatMesh.visible = active;
  const userKey = g.userPathNodes.join(",");
  if (userKey !== lastUser) {
    disposeMesh(userMesh);
    userMesh = stroke(g.userPathNodes, rgb("map-player"), 7.8, 1.6);
    if (userMesh) {
      userMesh.renderOrder = 3;
      userMesh.material.uniforms.u_reveal.value = 1;
    }
    lastUser = userKey;
  }
  if (userMesh) {
    userMesh.material.uniforms.u_time.value = reduced ? 0 : now / 1000;
    userMesh.material.uniforms.u_mpp.value = metersPerPixel;
    userMesh.material.uniforms.u_flow.value =
      host.phase() === "results" ? 1 : 0;
    userMesh.material.uniforms.u_motion.value = reduced ? 0 : 1;
  }
  for (const [edge, born] of times) if (t - born > 0.95) times.delete(edge);
  const samples =
    active && !reduced ? frontier.samples(times, descriptors, t) : [];
  frontier.update(samples, renderer.getPixelRatio());
  synapses?.update(t, renderer.getPixelRatio(), active && !reduced);
  goalLockIn?.update(now / 1000, metersPerPixel, active && !reduced);
  status.particles = samples.length;
  status.preview = preview.update(
    g.snapPreview,
    host.phase() === "playing",
    window.PathfindrMotion.reduced() ? 0 : now / 1000,
    metersPerPixel,
    renderer.getPixelRatio(),
    lastWidth,
    lastHeight,
  );
  status.previewBuilds = preview.state().builds;
  const tip = g.userPathNodes.at(-1),
    head =
      host.phase() === "playing" &&
      g.userPathNodes.length > 1 &&
      tip !== g.endNode
        ? nodePoint(tip)
        : null;
  routeHead.visible = !!head;
  status.routeHead = !!head;
  if (head) {
    routeHead.geometry.attributes.position.setXYZ(0, head[0], 0.95, head[1]);
    routeHead.geometry.attributes.position.needsUpdate = true;
    routeHead.material.uniforms.u_ratio.value = renderer.getPixelRatio();
  }
}
function createRouteHead() {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.BufferAttribute(new Float32Array(3), 3).setUsage(
      THREE.DynamicDrawUsage,
    ),
  );
  const material = new THREE.ShaderMaterial({
    uniforms: {
      u_ratio: { value: 1 },
      u_color: { value: new THREE.Color(palette["map-player"]) },
      u_center: { value: new THREE.Color(palette.text) },
    },
    vertexShader: `uniform float u_ratio;void main(){gl_PointSize=22.*u_ratio;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `precision highp float;uniform vec3 u_color;uniform vec3 u_center;void main(){float r=length(gl_PointCoord*2.-1.);float ring=1.-smoothstep(.055,.12,abs(r-.72));float core=1.-smoothstep(.10,.20,r);float a=max(ring,core);if(a<.01)discard;gl_FragColor=vec4(mix(u_color,u_center,core),a);}`,
    transparent: true,
    depthWrite: false,
    depthTest: false,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 6;
  points.visible = false;
  scene.add(points);
  return points;
}
function mobilePixelRatio(quality) {
  if (document.documentElement.dataset.clipCapture) return Math.min(devicePixelRatio, 2);
  const phone = matchMedia('(pointer: coarse)').matches || innerWidth <= 700;
  return quality === 'balanced' ? 1 : Math.min(devicePixelRatio, phone ? 1.25 : 1.5);
}
function resize() {
  const quality = window.PathfindrWorldRenderer.state.quality;
  if (quality !== lastQuality) {
    lastQuality = quality;
    sizeDirty = true;
  }
  if (!sizeDirty) return;
  sizeDirty = false;
  const ratio = mobilePixelRatio(quality),
    w = map.getCanvas().clientWidth,
    h = map.getCanvas().clientHeight;
  if (
    w !== lastWidth ||
    h !== lastHeight ||
    renderer.getPixelRatio() !== ratio
  ) {
    renderer.setPixelRatio(ratio);
    composer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    // Keep bloom pyramid fine enough on narrow viewports so coarsest mip never shows blocky texels.
    const bloomScale = (matchMedia('(pointer: coarse)').matches || innerWidth <= 700) ? 0.75 : 1;
    composer.passes[1].setSize(w * ratio * bloomScale, h * ratio * bloomScale);
    status.pixelRatio = ratio; status.bloomScale = bloomScale;
    lastWidth = w;
    lastHeight = h;
    status.resizes++;
  }
  worldGroup?.traverse(o=>{if(o.material?.uniforms?.u_resolution)o.material.uniforms.u_resolution.value.set(w,h);});
  history?.resize(w, h);
  if (fxaa)
    fxaa.material.uniforms.resolution.value.set(
      1 / (w * ratio),
      1 / (h * ratio),
    );
  for (const m of [
    baseRoads?.material,
    heatMaterial,
    pathMesh?.material,
    userMesh?.material,
  ])
    m?.uniforms.u_resolution.value.set(w, h);
}
function draw(now, prewarm = false) {
  const frameBegan = performance.now();
  if (!matrix || !latest) return;
  lastDraw = now;
  const g = host.state(),
    phase = host.phase();
  document.body.classList.toggle(
    "cinema-drawing",
    phase === "playing" && g.gameMode !== "visualizer",
  );
  if (!prewarm && ["menu", "loading"].includes(phase)) {
    canvas.hidden = true;
    return;
  }
  canvas.hidden = prewarm;
  resize();
  if (!prewarm) {updateRoutes(g, now);turnCues?.update(g,phase,map,now); }
  document.body.classList.toggle(
    "cinema-drawing",
    phase === "playing" && g.gameMode !== "visualizer",
  );
  camera.projectionMatrix.fromArray(matrix).multiply(worldTransform);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  for (const mesh of buildingMeshes)
    mesh.scale.y = 0.16 + 0.84 * Math.min(1, map.getPitch() / 45);
  for (const mesh of worldGroup.children)
    if (mesh.material?.userData.shader)
      mesh.material.userData.shader.uniforms.u_time.value =
        window.PathfindrMotion.reduced() ? 0 : now / 1000;
  renderer.info.reset();
  const heatWasVisible = heatMesh.visible;
  if (prewarm) heatMesh.visible = true; // Upload its static buffers now; all birth values are -1 and discard.
  try {if(!window.PathfindrDestinationGlobe?.state().active)composer.render();} finally {heatMesh.visible = heatWasVisible;}
  if (prewarm) status.uploadWarmMs = performance.now() - frameBegan;
  else if (status.firstFrameMs === null) status.firstFrameMs = performance.now() - frameBegan;
  status.draws = renderer.info.render.calls;
  status.triangles = renderer.info.render.triangles;
  if (now - lastReadoutAt > 500) {
    lastReadoutAt = now;
    const text = `${status.water} water areas · ${status.parks} green areas · ${status.particles} frontier sparks · ${status.draws} scene draws`;
    if (text !== lastReadout) {
      const output = document.getElementById("graphics-readout");
      if (output) output.textContent = text;
      lastReadout = text;
    }
  }
  status.active = true;
  document.body.classList.add("cinema-game");
  window.PathfindrRendererPolicy?.ready();
}

function applyPalette() {
  if (!renderer) return;
  scene.background.set(palette["map-ground"]);
  for (const light of scene.children)
    if (light.isHemisphereLight) light.groundColor.set(palette["map-ground"]);
  worldGroup?.traverse((o) => {
    const m = o.material;
    if (m?.userData.paletteRole) m.color.set(palette[m.userData.paletteRole]);
  });
  baseRoads?.material.uniforms.u_color.value.set(palette["map-roads"]);
  const sc = searchColors();
  if (heatMaterial) {
    heatMaterial.uniforms.u_search.value.copy(sc.search);
    heatMaterial.uniforms.u_tip.value.copy(sc.tip);
    heatMaterial.uniforms.u_ember.value.copy(sc.ember);
    heatMaterial.uniforms.u_pull.value.copy(sc.pull);
  }
  for (const [mesh, role, target] of [
    [userMesh, "map-player", 1.25],
    [pathMesh, "map-optimal", 1.45],
  ])
    if (mesh) {
      const c = rgb(role);
      mesh.material.uniforms.u_color.value
        .set(...c)
        .multiplyScalar(routeGain(c, target));
      mesh.material.uniforms.u_core?.value
        .set(palette.text)
        .multiplyScalar(1.85);
    }
  if (frontier) {
    frontier.material.uniforms.u_color.value.copy(sc.frontierMain);
    frontier.material.uniforms.u_pull.value.copy(sc.frontierPull);
    frontier.material.uniforms.u_core.value.copy(sc.frontierCore);
  }
  synapses?.recolor(sc.search, sc.pull);
  goalLockIn?.recolor(sc.frontierPull, sc.search);
  preview?.recolor();
  history?.recolor();turnCues?.recolor();
  if (routeHead) {
    routeHead.material.uniforms.u_color.value.set(palette["map-player"]);
    routeHead.material.uniforms.u_center.value.set(palette.text);
  }
  status.palette = window.PathfindrPalette.current;
  status.paletteChanges = (status.paletteChanges || 0) + 1;
  map.triggerRepaint();
}
window.addEventListener("pathfindr:palettechange", applyPalette);
function init(instance) {
  map = instance;
  canvas = document.createElement("canvas");
  canvas.id = "cinema-game-canvas";
  canvas.setAttribute("aria-hidden", "true");
  document.getElementById("map-container").append(canvas);
  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    powerPreference: "high-performance",
  });
  if (!renderer.extensions.has("EXT_color_buffer_float")) {
    renderer.dispose();
    throw new Error(
      "HDR render targets unavailable; using the existing renderer.",
    );
  }
  renderer.setPixelRatio(mobilePixelRatio(window.PathfindrWorldRenderer.state.quality));
  renderer.setSize(
    map.getCanvas().clientWidth,
    map.getCanvas().clientHeight,
    false,
  );
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.info.autoReset = false;
  scene = new THREE.Scene();
  scene.background = new THREE.Color(palette["map-ground"]);
  scene.add(new THREE.HemisphereLight("#e9e1f5", palette["map-ground"], 1.2));
  const keyLight = new THREE.DirectionalLight("#f9edff", 1.1);
  keyLight.position.set(-100, 180, 50);
  scene.add(keyLight);
  camera = new THREE.Camera();
  composer = new EffectComposer(
    renderer,
    new THREE.WebGLRenderTarget(canvas.width, canvas.height, {
      type: THREE.HalfFloatType,
      samples: 0,
    }),
  );
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(
    new UnrealBloomPass(
      new THREE.Vector2(canvas.width, canvas.height),
      0.38,
      0.46,
      0.90,
    ),
  );
  // Fullscreen bloom never tests depth; avoid allocating/clearing unused depth attachments.
  const bloom = composer.passes[1];
  bloom.highPassUniforms.smoothWidth.value = 0.28;
  // Replace Three.js's 1-sigma truncated kernel (edge weight ~0.61 -> cliff to 0, causing square halos)
  // with a true ~2.7-sigma Gaussian falloff for smooth, circular optical bloom.
  for (const mat of bloom.separableBlurMaterials) {
    const kRadius = mat.defines.KERNEL_RADIUS;
    const sigma = Math.max(1, kRadius / 2.75);
    const coeff = [];
    for (let i = 0; i < kRadius; i++) {
      coeff.push(Math.exp((-0.5 * i * i) / (sigma * sigma)));
    }
    mat.uniforms.gaussianCoefficients.value = coeff;
  }
  for (const target of [bloom.renderTargetBright, ...bloom.renderTargetsHorizontal, ...bloom.renderTargetsVertical]) target.depthBuffer = false;
  composer.addPass(new OutputPass());
  fxaa = new ShaderPass(FXAAShader);
  composer.addPass(fxaa);
  frontier = createFrontier(scene);
  synapses = createSynapses(scene);
  goalLockIn = createGoalLockIn(scene);
  routeHead = createRouteHead();
  preview = createPreview(scene, local, palette);
  history = createHistory(scene, local, mergeGeometry, palette);
  applyPalette();
  map.addLayer({
    id: "cinema-game-projection",
    type: "custom",
    renderingMode: "3d",
    render(gl, m) {
      matrix = m;
    },
  });
  map.on("resize", () => {
    sizeDirty = true;
  });
  window.addEventListener("resize", () => {
    sizeDirty = true;
  });
  map.triggerRepaint();
}
window.addEventListener("pathfindr:rendererchange", () => {
  if (window.PathfindrRendererPolicy.mode !== "legacy") return;
  preparation?.cancel();
  status.active = false;
  document.body.classList.remove("cinema-game", "cinema-drawing");
  canvas?.remove();
  scene?.traverse((object) => {
    object.geometry?.dispose();
    for (const material of [].concat(object.material || [])) material.dispose();
  });
  for (const pass of composer?.passes || []) pass.dispose?.();
  composer?.dispose();
  renderer?.dispose();
  renderer =
    composer =
    scene =
    worldGroup =
    routeHead =
    preview =
    history =
    frontier =
    synapses =
    goalLockIn =
    heatMesh =
    pathMesh =
    userMesh =
      null;
});
function prepareWorld(data = host.world()) {
  const g = host.state();
  if (!data || window.PathfindrCity.state.loading || !g.map?.isStyleLoaded() || !g.edgeList.length ||
      Math.abs(data.location.lat - g.currentCity?.lat) > 1e-6 || Math.abs(data.location.lng - g.currentCity?.lng) > 1e-6) return false;
  if (!map) init(g.map);
  if (!preparation) preparation = window.PathfindrScenePreparation.create({
    run(iterator, valid) {
      preparationTiming = {began: performance.now(), cpuMs: 0, maxSliceMs: 0, slices: 0};
      status.preparing = true; status.active = false; canvas.hidden = true;
      window.PathfindrRendererPolicy.pending();
      return window.PathfindrWorkQueue.run(iterator, {valid, budgetMs: 2, minIntervalMs: 8,
        onSlice(slice) {preparationTiming.cpuMs += slice.durationMs;preparationTiming.maxSliceMs = Math.max(preparationTiming.maxSliceMs, slice.durationMs);preparationTiming.slices++;}});
    },
    build(target) {const current = host.state();return buildWorld(target, {nodes: current.nodes, edges: current.edges, edgeList: current.edgeList, debug: current.debug});},
    async warm() {
      const began = performance.now(), previous = renderer.getRenderTarget();
      const compilations = [], geometry = new THREE.PlaneGeometry(2,2);
      try {
        // Custom water/park patches compile in their normal draw order.
        const warmRoot = new THREE.Group(), warmedMaterials = new Set();
        scene.traverse(object => {
          const role = object.material?.userData.paletteRole;
          if (object.material && !warmedMaterials.has(object.material) && !['map-water','map-park','map-forest'].includes(role)) {warmedMaterials.add(object.material);warmRoot.add(object.clone(false));}
        });
        renderer.setRenderTarget(composer.readBuffer);
        compilations.push(renderer.compileAsync(warmRoot,camera,scene));
        const bloom = composer.passes[1], output = composer.passes[2];
        // Match OutputPass's fixed ACES/sRGB pipeline before its first render.
        if (!('ACES_FILMIC_TONE_MAPPING' in output.material.defines)) {
          output.material.defines={SRGB_TRANSFER:'',ACES_FILMIC_TONE_MAPPING:''};output.material.needsUpdate=true;
        }
        const post = new THREE.Scene(), ortho = new THREE.OrthographicCamera(-1,1,1,-1,0,1);
        for (const material of [bloom.materialHighPassFilter,...bloom.separableBlurMaterials,bloom.compositeMaterial,bloom.blendMaterial,output.material]) post.add(new THREE.Mesh(geometry,material));
        compilations.push(renderer.compileAsync(post,ortho));
        renderer.setRenderTarget(null);
        const screen = new THREE.Scene();screen.add(new THREE.Mesh(geometry,fxaa.material));
        compilations.push(renderer.compileAsync(screen,ortho));
      } finally {renderer.setRenderTarget(previous);}
      try {await Promise.all(compilations);} finally {geometry.dispose();}
      status.shaderWarmMs = performance.now() - began;
    },
    publish(payload, target) {
      disposeWorld(payload.retired);
      latest = target;cityKey = host.state().currentCity?.name;
      status.worldRevision++;status.firstFrameMs = null;status.uploadWarmMs = null;status.preparing = false;
      status.scenePreparation = {...preparationTiming, wallMs: performance.now() - preparationTiming.began};
      sizeDirty = true;map.triggerRepaint();
    },
    discard: discardPrepared,
    failed: fail,
  });
  const graph = g.roadGraphVersion, city = g.currentCity, session = host.session();
  return preparation.request(data, () => window.PathfindrRendererPolicy.cinematic && host.world() === data &&
    host.state().roadGraphVersion === graph && host.state().currentCity === city && host.session() === session);
}
function safePrepareWorld(data) {
  try {return prepareWorld(data);} catch (error) {fail(error);return false;}
}
window.PathfindrCinemaGame = {
  get active() {
    return status.active;
  },
  status,
  prepare: safePrepareWorld,
  get preparation() {return preparation?.stats;},
  async whenPrepared(data = host.world()) {
    const initial = host.state(), graphBefore = initial.roadGraphVersion, cityBefore = initial.currentCity, sessionBefore = host.session();
    if (!initial.map.isStyleLoaded()) await new Promise(resolve => {initial.map.once('idle',resolve);initial.map.triggerRepaint();});
    if (host.state().roadGraphVersion !== graphBefore || host.state().currentCity !== cityBefore || host.session() !== sessionBefore) return false;
    safePrepareWorld(data);
    if (!window.PathfindrRendererPolicy.cinematic || !preparation) return false;
    const g = host.state(), graph = g.roadGraphVersion, city = g.currentCity, session = host.session();
    const valid = () => window.PathfindrRendererPolicy.cinematic && host.world() === data &&
      host.state().roadGraphVersion === graph && host.state().currentCity === city && host.session() === session;
    if (!valid() || !await preparation.whenReady(data, valid)) return false;
    if (valid()) draw(performance.now(), true);
    return valid();
  },
  tick(delta) {
    if (
      !window.PathfindrRendererPolicy?.cinematic ||
      status.error ||
      document.hidden ||
      ["menu", "loading"].includes(host.phase())
    ) {
      if (canvas) canvas.hidden = true;
      return;
    }
    const began = performance.now();
    try {
      const g = host.state(),
        data = host.world();
      // Never paint a prior city or provisional environment while the new data is pending.
      if (
        !data ||
        window.PathfindrCity.state.loading ||
        Math.abs(data.location.lat - g.currentCity?.lat) > 1e-6 ||
        Math.abs(data.location.lng - g.currentCity?.lng) > 1e-6
      ) {
        status.active = false;
        if (canvas) canvas.hidden = true;
        return;
      }
      if (!map) {
        if (!g.map?.isStyleLoaded() || !g.edgeList.length) return;
        init(g.map);
      }
      if (!prepareWorld(data)) {canvas.hidden = true; return;}
      if (latest) draw(performance.now());
      status.cpuMs = performance.now() - began;
    } catch (e) {
      fail(e);
    }
  },
};
