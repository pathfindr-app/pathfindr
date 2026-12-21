/**
 * Map of the Heavens — Guided Aperture Camera & Smooth LST Slew Controller
 * =========================================================================
 * Pure math + stateful 60fps S-curve motion engine for the Guided Walkthrough:
 *   1. Internal Aperture Lens Zoom & Pan (`zoom` in [1.0, 2.6], `panX`/`panY`
 *      in physical sheet meters) with smooth ease-in / ease-out transitions
 *      and circular pan clamping so the locked circular aperture NEVER exposes
 *      blank out-of-disc margin at any zoom level or mid-transition frame.
 *   2. Aperture Clip Helper (`applyApertureClip`) that locks `#poster-viewport-slot`
 *      to `clip-path: circle(Rpx at CXpx CYpx)` so the outer engraved bezel
 *      never changes size on screen while the interior starfield zooms smoothly.
 *   3. Smooth Ease-In / Ease-Out Sky LST Rotation Slew replacing abrupt
 *      exponential snaps, computing shortest modular delta in [-720, +720] min
 *      and seamlessly transitioning into gentle ambient sidereal drift.
 *   4. Clean pause freeze with `manualAnimActive` bypass so interactive
 *      click-to-retrigger animations play out smoothly even while audio is paused.
 */

import { SHEET, uvToMeters } from "../contracts.js";
import { toFiniteNumberOrNull } from "../ephemeris/compass-engine.js";

export const MIN_APERTURE_ZOOM = 1.0;
export const MAX_GUIDED_ZOOM = 2.1;
export const MAX_APERTURE_ZOOM = 2.6;
export const DEFAULT_APERTURE_DURATION_SEC = 1.35;
export const DEFAULT_SKY_SLEW_DURATION_SEC = 1.65;
export const DEFAULT_DRIFT_RATE_MIN_PER_SEC = 2.4;

function clamp(v, lo, hi) {
  const n = Number(v);
  if (!Number.isFinite(n)) return lo;
  return Math.max(lo, Math.min(hi, n));
}

function clamp01(t) {
  return clamp(t, 0, 1);
}

/**
 * Smooth cubic S-curve easing (zero start/end velocity, monotonic on [0, 1]).
 */
export function easeInOutCubic(t) {
  const x = clamp01(t);
  return x < 0.5
    ? 4 * x * x * x
    : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/**
 * Smooth quintic S-curve easing (zero start/end velocity & acceleration,
 * museum-telescope feel, monotonic on [0, 1]).
 */
export function easeInOutQuint(t) {
  const x = clamp01(t);
  return x < 0.5
    ? 16 * x * x * x * x * x
    : 1 - Math.pow(-2 * x + 2, 5) / 2;
}

function sampleEasing(t, kind = "cubic") {
  return kind === "quint" ? easeInOutQuint(t) : easeInOutCubic(t);
}

/**
 * Compute shortest signed modular delta from `fromVal` to `toVal` within
 * `[-period / 2, +period / 2]`. For LST sky offset minutes, `period = 1440`
 * gives a delta in `[-720, +720]`.
 */
export function shortestModularDelta(fromVal, toVal, period = 1440) {
  const p = Number(period) > 0 ? Number(period) : 1440;
  const from = toFiniteNumberOrNull(fromVal) ?? 0;
  const to = toFiniteNumberOrNull(toVal) ?? 0;
  const half = p * 0.5;
  let d = (((to - from) % p) + p) % p;
  if (d > half) d -= p;
  return d;
}

/**
 * Maximum safe radial pan distance (in sheet meters) at a given aperture zoom
 * so the circular aperture stays 100% filled with starfield with zero blank
 * out-of-disc margin.
 */
export function computeMaxAperturePan(zoom, discRM = SHEET.discRM) {
  const z = clamp(zoom, MIN_APERTURE_ZOOM, MAX_APERTURE_ZOOM);
  if (z <= 1.0001) return 0;
  return Math.max(0, discRM * (1 - 1 / z) * 0.92);
}

/**
 * Radially clamp `(panX, panY)` in sheet meters to stay within the safe starfield
 * aperture for the given `zoom`.
 */
export function clampAperturePan(panX, panY, zoom, discRM = SHEET.discRM) {
  const maxPan = computeMaxAperturePan(zoom, discRM);
  const x = toFiniteNumberOrNull(panX) ?? 0;
  const y = toFiniteNumberOrNull(panY) ?? 0;
  if (maxPan <= 1e-7) {
    return { panX: 0, panY: 0, maxPan: 0 };
  }
  const dist = Math.hypot(x, y);
  if (dist <= maxPan || dist <= 1e-9) {
    return { panX: x, panY: y, maxPan };
  }
  const scale = maxPan / dist;
  return { panX: x * scale, panY: y * scale, maxPan };
}

/**
 * Convert a disc-space `(u, v)` coordinate into safe sheet-meter pan offsets
 * relative to the disc center `(SHEET.discCxM, SHEET.discCyM)`.
 */
export function uvToSafeAperturePan(u, v, zoom, discRM = SHEET.discRM) {
  const [xM, yM] = uvToMeters(Number(u) || 0, Number(v) || 0);
  return clampAperturePan(xM - SHEET.discCxM, yM - SHEET.discCyM, zoom, discRM);
}

function resolveBoundsCircle(bounds) {
  if (!bounds || typeof bounds !== "object") return null;
  const cx = toFiniteNumberOrNull(
    bounds.discCenterX !== undefined ? bounds.discCenterX
      : (bounds.cx !== undefined ? bounds.cx : (bounds.cxPx !== undefined ? bounds.cxPx : bounds.x))
  );
  const cy = toFiniteNumberOrNull(
    bounds.discCenterY !== undefined ? bounds.discCenterY
      : (bounds.cy !== undefined ? bounds.cy : (bounds.cyPx !== undefined ? bounds.cyPx : bounds.y))
  );
  const r = toFiniteNumberOrNull(
    bounds.discRadiusPx !== undefined ? bounds.discRadiusPx
      : (bounds.r !== undefined ? bounds.r : (bounds.rPx !== undefined ? bounds.rPx : bounds.radius))
  );
  if (cx !== null && cy !== null && r !== null && r > 0) {
    return { cx, cy, r };
  }
  const w = toFiniteNumberOrNull(bounds.width);
  const h = toFiniteNumberOrNull(bounds.height);
  if (w !== null && h !== null && w > 0 && h > 0) {
    return { cx: w * 0.5, cy: h * 0.5, r: Math.min(w, h) * 0.5 };
  }
  return null;
}

/**
 * Pure screen-space hit-test against the locked base circular viewport border
 * (`hypot(clientX - discCenterX, clientY - discCenterY) > discRadiusPx + marginPx`),
 * strictly independent of `zenithZoom`. Obeys Law 2 (`toFiniteNumberOrNull`).
 */
export function isClientPointOutsideAperture(clientX, clientY, bounds, marginPx = 0) {
  const x = toFiniteNumberOrNull(clientX);
  const y = toFiniteNumberOrNull(clientY);
  if (x === null || y === null) return false;
  const circle = resolveBoundsCircle(bounds);
  if (!circle) return false;
  const margin = toFiniteNumberOrNull(marginPx) ?? 0;
  return Math.hypot(x - circle.cx, y - circle.cy) > (circle.r + margin);
}

/**
 * Apply or clear `clip-path: circle(Rpx at CXpx CYpx)` on `#poster-viewport-slot`
 * so the locked outer sky circle NEVER changes size on screen while the interior
 * starfield zooms smoothly. Safe in headless/Node environments.
 */
export function applyApertureClip(viewportSlotEl, bounds, { enabled = true } = {}) {
  if (!viewportSlotEl || !viewportSlotEl.style) return "";
  const circle = enabled ? resolveBoundsCircle(bounds) : null;
  if (circle) {
    const clipVal = `circle(${circle.r.toFixed(2)}px at ${circle.cx.toFixed(2)}px ${circle.cy.toFixed(2)}px)`;
    if (viewportSlotEl.style.clipPath !== clipVal) {
      viewportSlotEl.style.clipPath = clipVal;
      viewportSlotEl.style.webkitClipPath = clipVal;
    }
    return clipVal;
  }
  if (viewportSlotEl.style.clipPath) {
    viewportSlotEl.style.clipPath = "";
  }
  if (viewportSlotEl.style.webkitClipPath) {
    viewportSlotEl.style.webkitClipPath = "";
  }
  return "";
}

/**
 * Create a stateful 60fps Guided Camera & Sky Slew controller.
 */
export function createGuidedCameraController(deps = {}) {
  const discRM = toFiniteNumberOrNull(deps.discRM) ?? SHEET.discRM;
  const maxDtSec = toFiniteNumberOrNull(deps.maxDtSec) ?? 0.1;

  // Aperture Lens state (zoom in [1.0, 2.6], pan in sheet meters)
  let zoom = MIN_APERTURE_ZOOM;
  let panX = 0;
  let panY = 0;

  let fromZoom = MIN_APERTURE_ZOOM;
  let fromPanX = 0;
  let fromPanY = 0;

  let targetZoom = MIN_APERTURE_ZOOM;
  let targetPanX = 0;
  let targetPanY = 0;

  let apertureElapsed = 0;
  let apertureDuration = DEFAULT_APERTURE_DURATION_SEC;
  let apertureActive = false;
  let apertureEasing = "quint";
  let apertureManual = false;

  // Retrigger zoom-pulse state (two-phase smooth S-curve surge & settle)
  const pulse = {
    active: false,
    manual: false,
    elapsed: 0,
    duration: 1.1,
    returnToBase: true,
    baseZoom: MIN_APERTURE_ZOOM,
    peakZoom: MIN_APERTURE_ZOOM,
    basePanX: 0,
    basePanY: 0,
    peakPanX: 0,
    peakPanY: 0,
  };

  // Sky LST Rotation Slew state (offset in sidereal minutes)
  let skyOffset = toFiniteNumberOrNull(deps.initialSkyOffset) ?? 0;
  let skyFromOffset = skyOffset;
  let skyTargetOffset = skyOffset;
  let skyDelta = 0;
  let skySlewElapsed = 0;
  let skySlewDuration = DEFAULT_SKY_SLEW_DURATION_SEC;
  let skySlewActive = false;
  let skyEasing = "cubic";
  let skyManual = false;
  let skyDriftRate = toFiniteNumberOrNull(deps.driftRateMinPerSec) ?? DEFAULT_DRIFT_RATE_MIN_PER_SEC;
  let timestampLocked = Boolean(deps.lockToTimestamp);

  let paused = false;

  function isManualAnimActive() {
    return Boolean(
      (apertureActive && apertureManual) ||
      (pulse.active && pulse.manual) ||
      (skySlewActive && skyManual)
    );
  }

  function isApertureTransitioning() {
    return Boolean(apertureActive || pulse.active);
  }

  function setApertureTarget(opts = {}) {
    const zoomCeiling = (opts.guided === true || opts.enforceGuidedCeiling === true)
      ? MAX_GUIDED_ZOOM
      : MAX_APERTURE_ZOOM;
    const nextZoom = clamp(
      opts.zoom !== undefined ? opts.zoom : targetZoom,
      MIN_APERTURE_ZOOM,
      zoomCeiling
    );

    let rawPanX = targetPanX;
    let rawPanY = targetPanY;
    if (opts.panX !== undefined || opts.panY !== undefined) {
      rawPanX = opts.panX !== undefined ? Number(opts.panX) : panX;
      rawPanY = opts.panY !== undefined ? Number(opts.panY) : panY;
    } else if (opts.u !== undefined || opts.v !== undefined) {
      const [xM, yM] = uvToMeters(Number(opts.u) || 0, Number(opts.v) || 0);
      rawPanX = xM - SHEET.discCxM;
      rawPanY = yM - SHEET.discCyM;
    }

    const clamped = clampAperturePan(rawPanX, rawPanY, nextZoom, discRM);
    const durationSec = opts.durationSec !== undefined
      ? Math.max(0, Number(opts.durationSec) || 0)
      : DEFAULT_APERTURE_DURATION_SEC;
    const immediate = Boolean(opts.immediate) || durationSec <= 1e-4;

    // Cancel any running pulse cleanly from the current instantaneous state
    pulse.active = false;
    pulse.manual = false;

    targetZoom = nextZoom;
    targetPanX = clamped.panX;
    targetPanY = clamped.panY;

    if (immediate) {
      zoom = targetZoom;
      panX = targetPanX;
      panY = targetPanY;
      fromZoom = targetZoom;
      fromPanX = targetPanX;
      fromPanY = targetPanY;
      apertureElapsed = 0;
      apertureDuration = DEFAULT_APERTURE_DURATION_SEC;
      apertureActive = false;
      apertureManual = false;
      return getState();
    }

    const noDelta =
      Math.abs(targetZoom - zoom) < 1e-5 &&
      Math.abs(targetPanX - panX) < 1e-6 &&
      Math.abs(targetPanY - panY) < 1e-6;

    if (noDelta) {
      apertureActive = false;
      apertureManual = false;
      return getState();
    }

    fromZoom = zoom;
    fromPanX = panX;
    fromPanY = panY;
    apertureElapsed = 0;
    apertureDuration = Math.max(0.05, durationSec);
    apertureEasing = opts.easing === "cubic" ? "cubic" : "quint";
    apertureActive = true;
    apertureManual = Boolean(opts.manual);
    return getState();
  }

  /**
   * Smoothly retrigger an interactive zoom emphasis pulse (e.g., when clicking
   * a legend item, mini-diagram, or formula line — runs smoothly even while paused).
   */
  function retriggerZoomPulse({
    zoomBoost = 0.2,
    panX: optPanX,
    panY: optPanY,
    durationSec = 1.05,
    returnToBase = true,
    manual = true,
  } = {}) {
    const boost = clamp(toFiniteNumberOrNull(zoomBoost) ?? 0.2, -0.5, 0.8);
    const baseZoom = clamp(targetZoom, MIN_APERTURE_ZOOM, MAX_APERTURE_ZOOM);
    let peakZoom = clamp(baseZoom + boost, MIN_APERTURE_ZOOM, MAX_APERTURE_ZOOM);
    // If already near max zoom and boost is positive, breathe slightly out then in so motion is unmistakable
    if (boost > 0 && Math.abs(peakZoom - baseZoom) < 0.04) {
      peakZoom = clamp(baseZoom - Math.min(0.18, boost), MIN_APERTURE_ZOOM, MAX_APERTURE_ZOOM);
    }

    const baseClamped = clampAperturePan(targetPanX, targetPanY, baseZoom, discRM);
    const desiredPeakX = optPanX !== undefined ? Number(optPanX) : baseClamped.panX;
    const desiredPeakY = optPanY !== undefined ? Number(optPanY) : baseClamped.panY;
    const peakClamped = clampAperturePan(desiredPeakX, desiredPeakY, peakZoom, discRM);

    // Pause standard aperture tween while pulse runs; start from current resting/live state
    apertureActive = false;
    apertureManual = false;

    pulse.active = true;
    pulse.manual = Boolean(manual);
    pulse.elapsed = 0;
    pulse.duration = Math.max(0.25, Number(durationSec) || 1.05);
    pulse.returnToBase = Boolean(returnToBase);
    pulse.baseZoom = zoom;
    pulse.peakZoom = peakZoom;
    pulse.basePanX = panX;
    pulse.basePanY = panY;
    pulse.peakPanX = peakClamped.panX;
    pulse.peakPanY = peakClamped.panY;

    if (!pulse.returnToBase) {
      targetZoom = peakZoom;
      targetPanX = peakClamped.panX;
      targetPanY = peakClamped.panY;
    }

    return getState();
  }

  /**
   * Schedule a smooth cubic ease-in / ease-out LST sky rotation slew across the
   * shortest modular path in [-720, +720] minutes, settling smoothly into gentle
   * ambient `driftRateMinPerSec`.
   */
  function setSkySlewTarget(
    fromOffsetMin,
    toOffsetMin,
    {
      durationSec = DEFAULT_SKY_SLEW_DURATION_SEC,
      driftRateMinPerSec = DEFAULT_DRIFT_RATE_MIN_PER_SEC,
      immediate = false,
      easing = "cubic",
      manual = false,
      lockToTimestamp = undefined,
    } = {}
  ) {
    const start = toFiniteNumberOrNull(fromOffsetMin) ?? skyOffset;
    const dest = toFiniteNumberOrNull(toOffsetMin) ?? start;
    const delta = shortestModularDelta(start, dest, 1440);

    if (lockToTimestamp !== undefined) {
      timestampLocked = Boolean(lockToTimestamp);
    }
    skyDriftRate = timestampLocked
      ? 0
      : (toFiniteNumberOrNull(driftRateMinPerSec) ?? DEFAULT_DRIFT_RATE_MIN_PER_SEC);
    skyFromOffset = start;
    skyDelta = delta;
    skyTargetOffset = start + delta;
    skyOffset = start;
    skySlewElapsed = 0;
    skyEasing = easing === "quint" ? "quint" : "cubic";

    const dur = Math.max(0, Number(durationSec) || 0);
    if (immediate || dur <= 1e-4 || Math.abs(delta) < 1e-6) {
      skyOffset = skyTargetOffset;
      skySlewActive = false;
      skyManual = false;
    } else {
      skySlewDuration = Math.max(0.05, dur);
      skySlewActive = true;
      skyManual = Boolean(manual);
    }

    return {
      skyOffset,
      skyTargetOffset,
      deltaMin: delta,
      isSkySlewing: skySlewActive,
    };
  }

  function setSkyOffset(offsetMin) {
    const val = toFiniteNumberOrNull(offsetMin);
    if (val === null) return;
    skyOffset = val;
    skyFromOffset = skyOffset;
    skyTargetOffset = skyOffset;
    skyDelta = 0;
    skySlewActive = false;
    skyManual = false;
  }

  function setSkyDriftRate(driftRateMinPerSec) {
    const val = toFiniteNumberOrNull(driftRateMinPerSec);
    if (val === null) return;
    skyDriftRate = val;
  }

  /**
   * Pause ambient sidereal LST drift while a beat displays static altitude/azimuth
   * telemetry so the sky dome stays locked to the narrated `observationIso`.
   */
  function setTimestampLock(locked) {
    timestampLocked = Boolean(locked);
  }

  function reset({ immediate = false, durationSec = 0.9 } = {}) {
    pulse.active = false;
    pulse.manual = false;
    skySlewActive = false;
    skyManual = false;
    return setApertureTarget({
      zoom: MIN_APERTURE_ZOOM,
      panX: 0,
      panY: 0,
      durationSec,
      immediate,
      easing: "quint",
      manual: false,
    });
  }

  function setPaused(nextPaused) {
    paused = Boolean(nextPaused);
  }

  function getState() {
    return {
      zoom,
      panX,
      panY,
      targetZoom,
      targetPanX,
      targetPanY,
      isTransitioning: isApertureTransitioning(),
      skyOffset,
      skyTargetOffset,
      isSkySlewing: skySlewActive,
      timestampLocked,
      paused,
      manualAnimActive: isManualAnimActive(),
    };
  }

  /**
   * Advance camera aperture & sky slew by `dtSec`.
   * Freezes cleanly when `playing === false` (or `paused === true`) UNLESS a
   * manual interactive click-to-retrigger animation is running.
   * When `lockToTimestamp` / `staticTelemetry` is active, ambient LST drift pauses
   * so static narrated altitude/azimuth telemetry remains exact.
   */
  function step(dtSec, { playing = true, paceRate = 1.0, lockToTimestamp = false, staticTelemetry = false } = {}) {
    const rawDt = clamp(Number(dtSec) || 0, 0, maxDtSec);
    const rate = clamp(Number(paceRate) || 1.0, 0.25, 4.0);
    const effDt = rawDt * rate;

    const isPlaying = Boolean(playing) && !paused;
    const manualRunning = isManualAnimActive();

    if (effDt <= 0 || (!isPlaying && !manualRunning)) {
      return {
        zoom,
        panX,
        panY,
        zoomChanged: false,
        skyOffset,
        skyChanged: false,
        isTransitioning: isApertureTransitioning(),
        isSkySlewing: skySlewActive,
        manualAnimActive: manualRunning,
      };
    }

    const prevZoom = zoom;
    const prevPanX = panX;
    const prevPanY = panY;
    const prevSkyOffset = skyOffset;

    // 1. Advance Aperture Zoom Pulse OR Aperture Lens S-Curve
    if (pulse.active && (isPlaying || pulse.manual)) {
      pulse.elapsed += effDt;
      const total = pulse.duration;
      if (pulse.returnToBase) {
        const riseFrac = 0.42;
        const riseSec = total * riseFrac;
        const settleSec = total * (1 - riseFrac);
        if (pulse.elapsed < riseSec) {
          const e = easeInOutCubic(pulse.elapsed / riseSec);
          const curZ = pulse.baseZoom + (pulse.peakZoom - pulse.baseZoom) * e;
          const rawX = pulse.basePanX + (pulse.peakPanX - pulse.basePanX) * e;
          const rawY = pulse.basePanY + (pulse.peakPanY - pulse.basePanY) * e;
          const safe = clampAperturePan(rawX, rawY, curZ, discRM);
          zoom = curZ;
          panX = safe.panX;
          panY = safe.panY;
        } else if (pulse.elapsed < total) {
          const e = easeInOutCubic((pulse.elapsed - riseSec) / settleSec);
          const curZ = pulse.peakZoom + (targetZoom - pulse.peakZoom) * e;
          const rawX = pulse.peakPanX + (targetPanX - pulse.peakPanX) * e;
          const rawY = pulse.peakPanY + (targetPanY - pulse.peakPanY) * e;
          const safe = clampAperturePan(rawX, rawY, curZ, discRM);
          zoom = curZ;
          panX = safe.panX;
          panY = safe.panY;
        } else {
          const safe = clampAperturePan(targetPanX, targetPanY, targetZoom, discRM);
          zoom = targetZoom;
          panX = safe.panX;
          panY = safe.panY;
          pulse.active = false;
          pulse.manual = false;
        }
      } else {
        const u = clamp01(pulse.elapsed / total);
        const e = easeInOutCubic(u);
        const curZ = pulse.baseZoom + (pulse.peakZoom - pulse.baseZoom) * e;
        const rawX = pulse.basePanX + (pulse.peakPanX - pulse.basePanX) * e;
        const rawY = pulse.basePanY + (pulse.peakPanY - pulse.basePanY) * e;
        const safe = clampAperturePan(rawX, rawY, curZ, discRM);
        zoom = curZ;
        panX = safe.panX;
        panY = safe.panY;
        if (u >= 1) {
          pulse.active = false;
          pulse.manual = false;
        }
      }
    } else if (apertureActive && (isPlaying || apertureManual)) {
      apertureElapsed += effDt;
      const u = clamp01(apertureElapsed / apertureDuration);
      const e = sampleEasing(u, apertureEasing);
      const curZ = fromZoom + (targetZoom - fromZoom) * e;
      const rawX = fromPanX + (targetPanX - fromPanX) * e;
      const rawY = fromPanY + (targetPanY - fromPanY) * e;
      // Re-clamp every intermediate frame so zooming out NEVER exposes blank out-of-disc margin
      const safe = clampAperturePan(rawX, rawY, curZ, discRM);
      zoom = curZ;
      panX = safe.panX;
      panY = safe.panY;
      if (u >= 1) {
        const endSafe = clampAperturePan(targetPanX, targetPanY, targetZoom, discRM);
        zoom = targetZoom;
        panX = endSafe.panX;
        panY = endSafe.panY;
        apertureActive = false;
        apertureManual = false;
      }
    }

    // 2. Advance Sky LST Rotation Slew -> Gentle Ambient Drift once settled
    if (skySlewActive && (isPlaying || skyManual)) {
      skySlewElapsed += effDt;
      const u = clamp01(skySlewElapsed / skySlewDuration);
      const e = sampleEasing(u, skyEasing);
      skyOffset = skyFromOffset + skyDelta * e;
      if (u >= 1) {
        skyOffset = skyTargetOffset;
        skySlewActive = false;
        skyManual = false;
      }
    } else if (!skySlewActive && isPlaying && !timestampLocked && !lockToTimestamp && !staticTelemetry && Math.abs(skyDriftRate) > 1e-6) {
      skyOffset += skyDriftRate * effDt;
    }

    const zoomChanged =
      Math.abs(zoom - prevZoom) > 1e-6 ||
      Math.abs(panX - prevPanX) > 1e-7 ||
      Math.abs(panY - prevPanY) > 1e-7;
    const skyChanged = Math.abs(skyOffset - prevSkyOffset) > 1e-6;

    return {
      zoom,
      panX,
      panY,
      zoomChanged,
      skyOffset,
      skyChanged,
      isTransitioning: isApertureTransitioning(),
      isSkySlewing: skySlewActive,
      manualAnimActive: isManualAnimActive(),
    };
  }

  function applyApertureClipBound(viewportSlotEl, bounds, opts = {}) {
    const enabled = opts.enabled !== undefined ? Boolean(opts.enabled) : zoom > 1.002;
    return applyApertureClip(viewportSlotEl, bounds, { enabled });
  }

  return {
    setApertureTarget,
    retriggerZoomPulse,
    setSkySlewTarget,
    setSkyOffset,
    setSkyDriftRate,
    setTimestampLock,
    reset,
    setPaused,
    getState,
    step,
    applyApertureClip: applyApertureClipBound,
    clampAperturePan: (x, y, z = zoom) => clampAperturePan(x, y, z, discRM),
    uvToSafeAperturePan: (u, v, z = zoom) => uvToSafeAperturePan(u, v, z, discRM),
  };
}
