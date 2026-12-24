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

  const fxaaPass = new ShaderPass(FXAAShader);
  fxaaPass.material.uniforms.resolution.value.set(
    1 / Math.max(1, safeW * pixelRatio),
    1 / Math.max(1, safeH * pixelRatio)
  );
  // Bypass FXAA whenever WebGL2 MSAA or high-DPI (>=1.5x) is active to prevent serif smear!
  fxaaPass.enabled = !(msaaSamples > 0 || pixelRatio >= 1.5);
  composer.addPass(fxaaPass);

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

        // 3. Prewarm final screen FXAA pass
        renderer.setRenderTarget(null);
        const screenScene = new THREE.Scene();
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
    fxaaPass,
    hdrEnabled,
    resize,
    applyBloomConfig,
    setCamera,
    warmShaders,
    render,
    dispose,
    getStatus,
  };
}
