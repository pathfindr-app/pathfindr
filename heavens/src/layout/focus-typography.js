/**
 * Map of the Heavens — Smooth Focus Typography Easing (+15% Ease-In / Ease-Out)
 * ==============================================================================
 * Pure ES module (zero DOM / Three.js dependencies — runs identically in Browser & Node).
 *
 * Strictly obeys Law 2 (`toFiniteNumberOrNull` everywhere; zero null-to-zero coercion).
 * Drives zero-atlas-churn per-quad `renderScale` interpolation inside `layout-renderer.js`
 * so any spoken/focused celestial label smoothly eases from `1.00x -> 1.15x` and back.
 */

import { toFiniteNumberOrNull } from "../ephemeris/compass-engine.js";

export const FOCUS_FONT_MAX_BOOST = 0.15;
export const FOCUS_EASE_IN_SEC = 0.30;
export const FOCUS_EASE_OUT_SEC = 0.34;

export function clamp01(val) {
  const n = toFiniteNumberOrNull(val);
  if (n === null) return 0;
  return n < 0 ? 0 : n > 1 ? 1 : n;
}

/**
 * Symmetric cubic S-curve ease-in-out on [0, 1].
 */
export function easeInOutCubic(t) {
  const u = clamp01(t);
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
}

/**
 * Step a normalized focus parameter `curT` (0..1) smoothly toward `targetActive` (0 or 1).
 */
export function stepFocusProgress(curT, targetActive, dtSec, { easeInSec = FOCUS_EASE_IN_SEC, easeOutSec = FOCUS_EASE_OUT_SEC } = {}) {
  const c = clamp01(curT);
  const dt = Math.max(0, toFiniteNumberOrNull(dtSec) ?? 0);
  if (targetActive) {
    const dur = Math.max(0.05, toFiniteNumberOrNull(easeInSec) ?? FOCUS_EASE_IN_SEC);
    return Math.min(1, c + dt / dur);
  }
  const dur = Math.max(0.05, toFiniteNumberOrNull(easeOutSec) ?? FOCUS_EASE_OUT_SEC);
  return Math.max(0, c - dt / dur);
}

/**
 * Compute final multiplicative font scale (`1.00 .. 1.15`) from normalized focus progress `focusT`.
 */
export function computeFocusLabelScale(focusT, maxBoost = FOCUS_FONT_MAX_BOOST) {
  const boost = Math.max(0, toFiniteNumberOrNull(maxBoost) ?? FOCUS_FONT_MAX_BOOST);
  return Number((1.0 + boost * easeInOutCubic(focusT)).toFixed(6));
}

/**
 * Compose base aperture scale (`1 / sqrt(zoom)`) with smooth focus typography boost (`1.00..1.15`).
 */
export function composeLabelRenderScale(baseApertureScale, focusT, maxBoost = FOCUS_FONT_MAX_BOOST) {
  const base = toFiniteNumberOrNull(baseApertureScale);
  const safeBase = base !== null && base > 0 ? base : 1.0;
  return Number((safeBase * computeFocusLabelScale(focusT, maxBoost)).toFixed(6));
}
