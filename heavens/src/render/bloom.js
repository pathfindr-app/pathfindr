/**
 * Map of the Heavens — Pathfindr HalfFloat HDR & 2.75-Sigma Circular Bloom Pipeline
 * ==================================================================================
 * Exact port of Pathfindr's cinema HDR composer (`engine/cinema-game.js:812-1120`):
 *   - `EXT_color_buffer_float` capability check -> `THREE.HalfFloatType` target (`samples: 0`)
 *     with safe `UnsignedByteType` fallback on legacy GPUs (explicitly `samples: 0` because
 *     Three.js r160 `UnrealBloomPass` re-binds `readBuffer` after `gl.invalidateFramebuffer`
 *     which corrupts/tears tiles black on Apple Silicon ANGLE Metal TBDR when `samples > 0`!)
 *   - `RenderPass` -> `UnrealBloomPass` (`smoothWidth = 0.28`, `depthBuffer = false` on all
 *     ping-pong mip targets, **2.75-sigma circular Gaussian coefficients** replacing
 *     Three.js's square-halo 1-sigma truncated kernel)
 *   - `OutputPass` (`ACESFilmicToneMapping` + sRGB transfer)
 *   - `ShaderPass(FXAAShader)`
 *   - Mobile-aware `pixelRatio` and `bloomScale = 0.5` for crisp, fast post-processing
 *   - `warmShaders()` using `renderer.compileAsync`
 *
 * Strictly isolated under `heavens/src/render/`.
 */

import * as THREE from "../../../vendor/three.module.js";
import { EffectComposer } from "../../../vendor/three-addons/postprocessing/EffectComposer.js";
import { RenderPass } from "../../../vendor/three-addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "../../../vendor/three-addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "../../../vendor/three-addons/postprocessing/OutputPass.js";
import { ShaderPass } from "../../../vendor/three-addons/postprocessing/ShaderPass.js";
import { FXAAShader } from "../../../vendor/three-addons/shaders/FXAAShader.js";

/**
 * Pure WebGL 2-Pass Separable 2-Zone Progressive Top-Edge Atmospheric Blur Shader:
 *   - Shared by Pass 1 (`topBlurPassH`, `uDirection = (1, 0)`, `uApplyWash = 0.0`) and
 *     Pass 2 (`topBlurPassV`, `uDirection = (0, 1)`, `uApplyWash = 1.0`).
 *   - Early-exits in 1 tap below `uTimelineBottomUvY - featherUv` (0 blur cost for sky window & drawer).
 *   - Zone 1 (entering timeline): soft progressive blur (`0 -> 8.5px` CSS) + subtle `14%` paper wash.
 *   - Zone 2 (under Today/Birth crown + Dynamic Island): deep optical Gaussian blur (`8.5 -> 26px` CSS)
 *     + `34%` wash via 41 bilinear-paired taps (81 consecutive texels per axis = 6,561 effective 2D
 *     optical samples, ZERO star-dot rings & ZERO meridian ghost stripes!).
 */
export const TopEdgeProgressiveBlurShader = {
  name: "TopEdgeProgressiveBlurShader",
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uTimelineBottomUvY: { value: 1.0 },
    uCrownBottomUvY: { value: 1.0 },
    uBlurStrength: { value: 0.0 },
    uPaperTintRgb: { value: new THREE.Vector3(0.11, 0.10, 0.08) },
    uMaxBlurRadiusPx: { value: 26.0 },
    uPixelRatio: { value: 1.0 },
    uDirection: { value: new THREE.Vector2(1.0, 0.0) },
    uApplyWash: { value: 1.0 },
    uFeatherPx: { value: 14.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    precision highp float;
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uTimelineBottomUvY;
    uniform float uCrownBottomUvY;
    uniform float uBlurStrength;
    uniform vec3 uPaperTintRgb;
    uniform float uMaxBlurRadiusPx;
    uniform float uPixelRatio;
    uniform vec2 uDirection;
    uniform float uApplyWash;
    uniform float uFeatherPx;
    varying vec2 vUv;

    void main() {
      float featherUv = (uFeatherPx * uPixelRatio) / max(1.0, uResolution.y);
      if (uBlurStrength <= 0.002 || vUv.y < (uTimelineBottomUvY - featherUv)) {
        gl_FragColor = texture2D(tDiffuse, vUv);
        return;
      }

      // Zone 1: entering timeline (uTimelineBottomUvY - 14px -> uCrownBottomUvY)
      float rampFeatherUv = (14.0 * uPixelRatio) / max(1.0, uResolution.y);
      float tTimeline = smoothstep(
        uTimelineBottomUvY - rampFeatherUv,
        max(uTimelineBottomUvY + 0.002, uCrownBottomUvY),
        vUv.y
      );

      // Zone 2: under Today · Birth crown + Dynamic Island (uCrownBottomUvY -> 1.0)
      float crownTopSpan = max(0.015, 1.0 - uCrownBottomUvY);
      float crownEdge0 = min(0.998, uCrownBottomUvY - rampFeatherUv * 0.35);
      float crownEdge1 = max(crownEdge0 + 0.002, min(1.0, uCrownBottomUvY + crownTopSpan * 0.58));
      float tCrown = smoothstep(crownEdge0, crownEdge1, vUv.y);

      float radiusCss = mix(0.0, 8.5, tTimeline) + mix(0.0, max(0.0, uMaxBlurRadiusPx - 8.5), tCrown);
      float radiusDev = radiusCss * uPixelRatio * uBlurStrength;

      vec4 blurred;
      if (radiusDev <= 0.25) {
        blurred = texture2D(tDiffuse, vUv);
      } else {
        // True separable 41-tap bilinear-paired 1D Gaussian (covers 81 consecutive texels
        // = 6,561 effective 2D optical samples with ZERO undersampling or star/meridian ghosting!)
        float stepScale = radiusDev / 40.0;
        float invTwoSigma2 = 0.5 / (16.0 * 16.0);
        vec2 dirTexel = uDirection / max(vec2(1.0), uResolution);
        vec4 sum = texture2D(tDiffuse, vUv);
        float wSum = 1.0;

        for (int i = 1; i <= 20; i++) {
          float k0 = float(i) * 2.0 - 1.0;
          float k1 = k0 + 1.0;
          float w0 = exp(-k0 * k0 * invTwoSigma2);
          float w1 = exp(-k1 * k1 * invTwoSigma2);
          float wPair = w0 + w1;
          float off = ((k0 * w0 + k1 * w1) / max(1e-6, wPair)) * stepScale;
          vec2 uvOff = dirTexel * off;
          sum += texture2D(tDiffuse, clamp(vUv + uvOff, 0.001, 0.999)) * wPair;
          sum += texture2D(tDiffuse, clamp(vUv - uvOff, 0.001, 0.999)) * wPair;
          wSum += 2.0 * wPair;
        }
        blurred = sum / wSum;
      }

      if (uApplyWash > 0.5) {
        float wash = (0.14 * tTimeline + 0.34 * tCrown) * uBlurStrength;
        vec3 finalRgb = mix(blurred.rgb, uPaperTintRgb, wash);
        gl_FragColor = vec4(finalRgb, blurred.a);
      } else {
        gl_FragColor = blurred;
      }
    }
  `,
};

/**
 * High-DPI pixelRatio cap:
 *   - 1.5x on 3x/coarse mobile phones & native iOS (exact 2:1 integer pixel mapping on 3x
 *     Super Retina iPhones, 44% fewer pixels shaded, FXAA stays bypassed for razor serifs!)
 *   - Up to 2.0x on desktop / clip capture
 *   - 1.0x fallback when `quality === "low"` or `"thermal"`
 *   - Paired with `bloomScale = 0.5` to keep GPU fill-rate fast and zero-flicker.
 */
export function computePixelRatio(quality = "high") {
  if (typeof window === "undefined") return 1;
  const dpr = window.devicePixelRatio || 1;
  if (typeof document !== "undefined" && document.documentElement?.dataset?.clipCapture) {
    return Math.max(1.0, Math.min(dpr, 2.0));
  }
  if (quality === "low" || quality === "thermal") {
    return 1.0;
  }
  const coarse = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  const cap = window.Capacitor;
  const isCapIos = Boolean(
    (cap && typeof cap.isNativePlatform === "function" && cap.isNativePlatform() && cap.getPlatform?.() === "ios") ||
    window.location?.protocol === "capacitor:"
  );
  const isNativeIos = isCapIos || (typeof document !== "undefined" && Boolean(document.body?.classList?.contains("is-ios-native")));
  const phone = coarse || isNativeIos || window.innerWidth <= 700;
  if (quality === "balanced") return Math.max(1.0, Math.min(dpr, 1.5));
  if (phone && dpr >= 2.0) {
    return Math.max(1.0, Math.min(dpr, 1.5));
  }
  return Math.max(1.0, Math.min(dpr, 2.0));
}

/**
 * Use 0.5x bloom pyramid scale across desktop & mobile: Gaussian bloom is inherently
 * low-frequency, and 0.5x cuts post-process fill-rate by 4x while staying silky smooth.
 */
export function computeBloomScale() {
  return 0.5;
}

/**
 * Patch UnrealBloomPass's separable Gaussian blur materials from Three.js's
 * 1-sigma truncated kernel (edge weight ~0.61 -> cliff to 0, square halos)
 * to Pathfindr's 2.75-sigma circular optical Gaussian falloff.
 */
export function applyCircularGaussianKernel(bloomPass) {
  for (const mat of bloomPass.separableBlurMaterials) {
    const kRadius = mat.defines.KERNEL_RADIUS;
    const sigma = Math.max(1, kRadius / 2.75);
    const coeff = [];
    for (let i = 0; i < kRadius; i++) {
      coeff.push(Math.exp((-0.5 * i * i) / (sigma * sigma)));
    }
    mat.uniforms.gaussianCoefficients.value = coeff;
  }
}

/**
 * Create the complete Pathfindr HDR bloom post-processing pipeline.
 */
export function createHdrBloomPipeline({
  renderer,
  scene,
  camera,
  width,
  height,
  bloomConfig = {},
  quality = "high",
}) {
  const safeW = Math.max(1, Math.floor(width || renderer.domElement.clientWidth || 1024));
  const safeH = Math.max(1, Math.floor(height || renderer.domElement.clientHeight || 1024));

  const hdrEnabled = Boolean(
    renderer.extensions.has("EXT_color_buffer_float") ||
    renderer.extensions.has("EXT_color_buffer_half_float")
  );
  const targetType = hdrEnabled ? THREE.HalfFloatType : THREE.UnsignedByteType;

  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const pixelRatio = computePixelRatio(quality);
  const bloomScale = computeBloomScale();
  // Keep EffectComposer targets non-multisampled (`samples: 0`, matching Pathfindr's cinema-game.js):
  // Three.js r160's UnrealBloomPass additively re-binds `readBuffer` AFTER `updateMultisampleRenderTarget`
  // calls `gl.invalidateFramebuffer`, causing Apple M1 Metal TBDR black tile tearing when `samples > 0`!
  const msaaSamples = 0;

  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(safeW, safeH, false);

  const renderTarget = new THREE.WebGLRenderTarget(
    Math.max(1, Math.round(safeW * pixelRatio)),
    Math.max(1, Math.round(safeH * pixelRatio)),
    {
      type: targetType,
      samples: msaaSamples,
    }
  );
  renderTarget.texture.name = "HeavensComposer.rt1";

  const composer = new EffectComposer(renderer, renderTarget);
  composer._width = safeW;
  composer._height = safeH;
  composer._pixelRatio = pixelRatio;

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const strength = bloomConfig.strength ?? 0.14;
  const radius = bloomConfig.radius ?? 0.38;
  const threshold = bloomConfig.threshold ?? 0.96;
  const smoothWidth = bloomConfig.smoothWidth ?? 0.28;

  const bloomW = Math.max(1, Math.round(safeW * pixelRatio * bloomScale));
  const bloomH = Math.max(1, Math.round(safeH * pixelRatio * bloomScale));
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(bloomW, bloomH),
    strength,
    radius,
    threshold
  );

  // Defense-in-depth finite/non-negative HDR sanitizer in high-pass filter so no NaN/Inf
  // can EVER enter the 5-level separable Gaussian blur pyramid and turn into black blocks!
  bloomPass.materialHighPassFilter.fragmentShader = /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec3 defaultColor;
    uniform float defaultOpacity;
    uniform float luminosityThreshold;
    uniform float smoothWidth;
    varying vec2 vUv;
    void main() {
      vec4 texel = texture2D( tDiffuse, vUv );
      // Portable NaN / Inf / negative guard for GLSL ES 1.00 & Metal
      vec3 c = texel.rgb;
      if (!(c.r == c.r) || c.r < 0.0 || c.r > 65000.0) c.r = 0.0;
      if (!(c.g == c.g) || c.g < 0.0 || c.g > 65000.0) c.g = 0.0;
      if (!(c.b == c.b) || c.b < 0.0 || c.b > 65000.0) c.b = 0.0;
      c = clamp(c, vec3(0.0), vec3(6.0));
      float v = dot( c, vec3( 0.299, 0.587, 0.114 ) );
      vec4 outputColor = vec4( defaultColor.rgb, defaultOpacity );
      float sw = max(smoothWidth, 1e-4);
      float alpha = smoothstep( luminosityThreshold, luminosityThreshold + sw, v );
      gl_FragColor = mix( outputColor, vec4(c, 1.0), alpha );
    }
  `;
  bloomPass.materialHighPassFilter.needsUpdate = true;

  // Port exact Pathfindr bloom optics
  bloomPass.highPassUniforms.smoothWidth.value = smoothWidth;
  applyCircularGaussianKernel(bloomPass);

  // Fullscreen bloom never tests depth; disable unused depth attachments on all ping-pong targets.
  for (const target of [
    bloomPass.renderTargetBright,
    ...bloomPass.renderTargetsHorizontal,
    ...bloomPass.renderTargetsVertical,
  ]) {
    target.depthBuffer = false;
  }
  composer.addPass(bloomPass);
  // EffectComposer.addPass() resets pass size to full 1.0x DPR — immediately re-apply bloomScale!
  bloomPass.setSize(bloomW, bloomH);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  const topBlurPassH = new ShaderPass(TopEdgeProgressiveBlurShader);
  topBlurPassH.material.uniforms.uResolution.value.set(
    Math.max(1, safeW * pixelRatio),
    Math.max(1, safeH * pixelRatio)
  );
  topBlurPassH.material.uniforms.uPixelRatio.value = pixelRatio;
  topBlurPassH.material.uniforms.uDirection.value.set(1.0, 0.0);
  topBlurPassH.material.uniforms.uApplyWash.value = 0.0;
  topBlurPassH.material.uniforms.uFeatherPx.value = 20.0;
  topBlurPassH.enabled = false;
  composer.addPass(topBlurPassH);

  const topBlurPass = new ShaderPass(TopEdgeProgressiveBlurShader);
  const topBlurPassV = topBlurPass;
  topBlurPass.material.uniforms.uResolution.value.set(
    Math.max(1, safeW * pixelRatio),
    Math.max(1, safeH * pixelRatio)
  );
  topBlurPass.material.uniforms.uPixelRatio.value = pixelRatio;
  topBlurPass.material.uniforms.uDirection.value.set(0.0, 1.0);
  topBlurPass.material.uniforms.uApplyWash.value = 1.0;
  topBlurPass.material.uniforms.uFeatherPx.value = 14.0;
  topBlurPass.enabled = false;
  composer.addPass(topBlurPass);

  const fxaaPass = new ShaderPass(FXAAShader);
  fxaaPass.material.uniforms.resolution.value.set(
    1 / Math.max(1, safeW * pixelRatio),
    1 / Math.max(1, safeH * pixelRatio)
  );
  // Bypass FXAA whenever WebGL2 MSAA or high-DPI (>=1.5x) is active to prevent serif smear!
  fxaaPass.enabled = !(msaaSamples > 0 || pixelRatio >= 1.5);
  composer.addPass(fxaaPass);

  const topBlurState = {
    enabled: false,
    timelineBottomPx: 0,
    crownBottomPx: 0,
    strength: 0,
    timelineBottomUvY: 1.0,
    crownBottomUvY: 1.0,
    maxBlurRadiusPx: 26.0,
    tintR: 0.11,
    tintG: 0.10,
    tintB: 0.08,
  };

  const status = {
    hdrEnabled,
    msaaSamples,
    fxaaEnabled: fxaaPass.enabled,
    pixelRatio,
    bloomScale,
    width: safeW,
    height: safeH,
    shaderWarmMs: null,
    resizes: 0,
  };

  function syncTopBlurUv() {
    const h = Math.max(1, status.height);
    const tlUv = Math.max(0.0, Math.min(1.0, 1.0 - topBlurState.timelineBottomPx / h));
    const crUv = Math.max(tlUv, Math.min(1.0, 1.0 - topBlurState.crownBottomPx / h));
    topBlurState.timelineBottomUvY = tlUv;
    topBlurState.crownBottomUvY = crUv;
    topBlurPassH.material.uniforms.uTimelineBottomUvY.value = tlUv;
    topBlurPassH.material.uniforms.uCrownBottomUvY.value = crUv;
    topBlurPassV.material.uniforms.uTimelineBottomUvY.value = tlUv;
    topBlurPassV.material.uniforms.uCrownBottomUvY.value = crUv;
  }

  function setTopChromeBlur(opts = {}) {
    const uH = topBlurPassH.material.uniforms;
    const uV = topBlurPassV.material.uniforms;
    if (opts.tintRgb && opts.tintRgb.length >= 3) {
      const r = typeof opts.tintRgb[0] === "number" && Number.isFinite(opts.tintRgb[0])
        ? Math.max(0, Math.min(1, opts.tintRgb[0]))
        : topBlurState.tintR;
      const g = typeof opts.tintRgb[1] === "number" && Number.isFinite(opts.tintRgb[1])
        ? Math.max(0, Math.min(1, opts.tintRgb[1]))
        : topBlurState.tintG;
      const b = typeof opts.tintRgb[2] === "number" && Number.isFinite(opts.tintRgb[2])
        ? Math.max(0, Math.min(1, opts.tintRgb[2]))
        : topBlurState.tintB;
      topBlurState.tintR = r;
      topBlurState.tintG = g;
      topBlurState.tintB = b;
      uH.uPaperTintRgb.value.set(r, g, b);
      uV.uPaperTintRgb.value.set(r, g, b);
    }
    if (typeof opts.maxBlurRadiusPx === "number" && Number.isFinite(opts.maxBlurRadiusPx)) {
      topBlurState.maxBlurRadiusPx = Math.max(4, Math.min(48, opts.maxBlurRadiusPx));
      uH.uMaxBlurRadiusPx.value = topBlurState.maxBlurRadiusPx;
      uV.uMaxBlurRadiusPx.value = topBlurState.maxBlurRadiusPx;
    }
    if (typeof opts.timelineBottomPx === "number" && Number.isFinite(opts.timelineBottomPx)) {
      topBlurState.timelineBottomPx = Math.max(0, Math.min(status.height, opts.timelineBottomPx));
    }
    if (typeof opts.crownBottomPx === "number" && Number.isFinite(opts.crownBottomPx)) {
      topBlurState.crownBottomPx = Math.max(0, Math.min(topBlurState.timelineBottomPx || status.height, opts.crownBottomPx));
    }
    const nextStrength = (typeof opts.strength === "number" && Number.isFinite(opts.strength))
      ? Math.max(0, Math.min(1, opts.strength))
      : (opts.enabled === false ? 0 : topBlurState.strength);
    const nextEnabled = Boolean(opts.enabled) && nextStrength > 0.002;
    topBlurState.strength = nextEnabled ? nextStrength : 0;
    topBlurState.enabled = nextEnabled;
    uH.uBlurStrength.value = topBlurState.strength;
    uV.uBlurStrength.value = topBlurState.strength;
    syncTopBlurUv();
    topBlurPassH.enabled = nextEnabled;
    topBlurPassV.enabled = nextEnabled;
  }

  function getTopChromeBlurState() {
    return {
      enabled: topBlurState.enabled,
      timelineBottomPx: topBlurState.timelineBottomPx,
      crownBottomPx: topBlurState.crownBottomPx,
      strength: topBlurState.strength,
      timelineBottomUvY: topBlurState.timelineBottomUvY,
      crownBottomUvY: topBlurState.crownBottomUvY,
      maxBlurRadiusPx: topBlurState.maxBlurRadiusPx,
      tintRgb: [topBlurState.tintR, topBlurState.tintG, topBlurState.tintB],
    };
  }

  function resize(newWidth, newHeight, nextQuality = quality) {
    const w = Math.max(1, Math.floor(newWidth || renderer.domElement.clientWidth || 1));
    const h = Math.max(1, Math.floor(newHeight || renderer.domElement.clientHeight || 1));
    const ratio = computePixelRatio(nextQuality);
    const bScale = computeBloomScale();

    if (
      w === status.width &&
      h === status.height &&
      ratio === status.pixelRatio &&
      bScale === status.bloomScale
    ) {
      return false;
    }

    renderer.setPixelRatio(ratio);
    composer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    bloomPass.setSize(
      Math.max(1, Math.round(w * ratio * bScale)),
      Math.max(1, Math.round(h * ratio * bScale))
    );
    topBlurPassH.material.uniforms.uResolution.value.set(
      Math.max(1, w * ratio),
      Math.max(1, h * ratio)
    );
    topBlurPassH.material.uniforms.uPixelRatio.value = ratio;
    topBlurPassV.material.uniforms.uResolution.value.set(
      Math.max(1, w * ratio),
      Math.max(1, h * ratio)
    );
    topBlurPassV.material.uniforms.uPixelRatio.value = ratio;
    fxaaPass.material.uniforms.resolution.value.set(
      1 / Math.max(1, w * ratio),
      1 / Math.max(1, h * ratio)
    );
    fxaaPass.enabled = !(msaaSamples > 0 || ratio >= 1.5);

    status.width = w;
    status.height = h;
    status.pixelRatio = ratio;
    status.bloomScale = bScale;
    status.fxaaEnabled = fxaaPass.enabled;
    status.resizes++;
    syncTopBlurUv();
    return true;
  }

  function applyBloomConfig(cfg) {
    if (!cfg) return;
    if (cfg.strength !== undefined) bloomPass.strength = cfg.strength;
    if (cfg.radius !== undefined) bloomPass.radius = cfg.radius;
    if (cfg.threshold !== undefined) bloomPass.threshold = cfg.threshold;
    if (cfg.smoothWidth !== undefined) {
      bloomPass.highPassUniforms.smoothWidth.value = cfg.smoothWidth;
    }
  }

  function setCamera(nextCamera) {
    renderPass.camera = nextCamera;
  }

  /**
   * Async GPU shader compilation prewarm matching `engine/cinema-game.js:1091-1117`.
   */
  async function warmShaders(targetScene = scene, targetCamera = renderPass.camera) {
    const began = typeof performance !== "undefined" ? performance.now() : Date.now();
    const previousTarget = renderer.getRenderTarget();
    const compilations = [];
    const quadGeo = new THREE.PlaneGeometry(2, 2);

    try {
      // 1. Prewarm scene materials into the composer's HDR readBuffer
      if (typeof renderer.compileAsync === "function") {
        renderer.setRenderTarget(composer.readBuffer);
        compilations.push(renderer.compileAsync(targetScene, targetCamera));

        // 2. Match OutputPass's fixed ACES/sRGB defines & internal cache state before first render
        if (!("ACES_FILMIC_TONE_MAPPING" in outputPass.material.defines)) {
          outputPass.material.defines = {
            SRGB_TRANSFER: "",
            ACES_FILMIC_TONE_MAPPING: "",
          };
          outputPass._outputColorSpace = renderer.outputColorSpace;
          outputPass._toneMapping = renderer.toneMapping;
          outputPass.material.needsUpdate = true;
        }

        const postScene = new THREE.Scene();
        const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
        for (const mat of [
          bloomPass.materialHighPassFilter,
          ...bloomPass.separableBlurMaterials,
          bloomPass.compositeMaterial,
          bloomPass.blendMaterial,
          outputPass.material,
        ]) {
          postScene.add(new THREE.Mesh(quadGeo, mat));
        }
        compilations.push(renderer.compileAsync(postScene, ortho));

        // 3. Prewarm final screen Top-Edge Separable Blur (H + V) & FXAA passes
        renderer.setRenderTarget(null);
        const screenScene = new THREE.Scene();
        screenScene.add(new THREE.Mesh(quadGeo, topBlurPassH.material));
        screenScene.add(new THREE.Mesh(quadGeo, topBlurPassV.material));
        screenScene.add(new THREE.Mesh(quadGeo, fxaaPass.material));
        compilations.push(renderer.compileAsync(screenScene, ortho));
      } else {
        renderer.compile(targetScene, targetCamera);
      }
    } finally {
      renderer.setRenderTarget(previousTarget);
    }

    try {
      await Promise.all(compilations);
    } finally {
      quadGeo.dispose();
    }

    const ended = typeof performance !== "undefined" ? performance.now() : Date.now();
    status.shaderWarmMs = ended - began;
    return status.shaderWarmMs;
  }

  function render() {
    composer.render();
  }

  function dispose() {
    for (const pass of composer.passes) {
      pass.dispose?.();
    }
    composer.dispose();
  }

  function getStatus() {
    return { ...status };
  }

  return {
    composer,
    renderPass,
    bloomPass,
    outputPass,
    topBlurPassH,
    topBlurPassV,
    topBlurPass,
    fxaaPass,
    hdrEnabled,
    resize,
    applyBloomConfig,
    setTopChromeBlur,
    getTopChromeBlurState,
    setCamera,
    warmShaders,
    render,
    dispose,
    getStatus,
  };
}
