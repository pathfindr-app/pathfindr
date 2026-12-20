/**
 * Map of the Heavens — Shared Cross-Platform Text-Size Scaling Engine
 * ===================================================================
 * Pure, Node/SSR-safe ES module shared across Desktop (`>= 1040px`) and Mobile (`<= 1039px`).
 * Drives CSS custom property `--heavens-text-scale` on `<html>` (`rootEl`) and
 * `data-text-scale="compact|default|large|xl|max"` on `<body>` (`bodyEl`).
 *
 * Strictly obeys `heavens/AGENTS.md` Law 2:
 *   - Uses `toFiniteNumberOrNull` from `../ephemeris/compass-engine.js` so
 *     `null`, `undefined`, `""`, booleans, objects, arrays, and `NaN` NEVER coerce to `0`.
 */

import { toFiniteNumberOrNull } from "../ephemeris/compass-engine.js";

export const TEXT_SCALE_STORAGE_KEY = "pathfindr.heavens.textScale.v1";
export const TEXT_SCALE_MIN = 0.85;
export const TEXT_SCALE_MAX = 1.60;
export const TEXT_SCALE_DEFAULT = 1.00;

export const TEXT_SCALE_PRESETS = Object.freeze([
  Object.freeze({ id: "compact", label: "Compact", value: 0.90 }),
  Object.freeze({ id: "default", label: "Standard", value: 1.00 }),
  Object.freeze({ id: "large", label: "Large", value: 1.15 }),
  Object.freeze({ id: "xl", label: "XL", value: 1.32 }),
  Object.freeze({ id: "max", label: "Max", value: 1.50 }),
]);

/**
 * Validate and clamp a candidate text scale into `[0.85, 1.60]` rounded to 2 decimal places.
 * Returns `null` when `val` is not a valid finite numeric input (Law 2).
 *
 * @param {unknown} val
 * @returns {number|null}
 */
export function clampTextScale(val) {
  const num = toFiniteNumberOrNull(val);
  if (num === null) return null;
  const clamped = Math.max(TEXT_SCALE_MIN, Math.min(TEXT_SCALE_MAX, num));
  const rounded = Math.round(clamped * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Resolve the nearest canonical preset for a scale value (defaults to `Standard` / `1.00`).
 *
 * @param {unknown} scale
 * @returns {{ id: string, label: string, value: number }}
 */
export function resolveTextScalePreset(scale) {
  const safe = clampTextScale(scale);
  const target = safe === null ? TEXT_SCALE_DEFAULT : safe;
  let best = TEXT_SCALE_PRESETS[1]; // default (1.00)
  let bestDist = Infinity;
  for (let i = 0; i < TEXT_SCALE_PRESETS.length; i++) {
    const preset = TEXT_SCALE_PRESETS[i];
    const dist = Math.abs(preset.value - target);
    if (dist < bestDist) {
      bestDist = dist;
      best = preset;
    }
  }
  return best;
}

function resolveDefaultStorage() {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Private browsing or sandboxed environment
  }
  return null;
}

function resolveDefaultRootEl() {
  try {
    if (typeof document !== "undefined" && document.documentElement) {
      return document.documentElement;
    }
  } catch {
    // Non-DOM environment
  }
  return null;
}

function resolveDefaultBodyEl() {
  try {
    if (typeof document !== "undefined" && document.body) {
      return document.body;
    }
  } catch {
    // Non-DOM environment
  }
  return null;
}

/**
 * Create a reactive cross-platform text-scale controller.
 *
 * @param {{ storage?: Storage|null, rootEl?: HTMLElement|null, bodyEl?: HTMLElement|null }} [options]
 */
export function createTextScaleController({ storage, rootEl, bodyEl } = {}) {
  const resolvedStorage = storage === undefined ? resolveDefaultStorage() : storage;
  const resolvedRootEl = rootEl === undefined ? resolveDefaultRootEl() : rootEl;
  const resolvedBodyEl = bodyEl === undefined ? resolveDefaultBodyEl() : bodyEl;

  let currentScale = TEXT_SCALE_DEFAULT;
  if (resolvedStorage && typeof resolvedStorage.getItem === "function") {
    try {
      const storedRaw = resolvedStorage.getItem(TEXT_SCALE_STORAGE_KEY);
      const parsed = clampTextScale(storedRaw);
      if (parsed !== null) {
        currentScale = parsed;
      }
    } catch {
      // Ignore storage read failures gracefully
    }
  }

  const listeners = new Set();

  function getScale() {
    return currentScale;
  }

  function getPreset() {
    return resolveTextScalePreset(currentScale);
  }

  function applyToDom() {
    const preset = getPreset();
    const rootTarget = resolvedRootEl || (rootEl === undefined ? resolveDefaultRootEl() : null);
    const bodyTarget = resolvedBodyEl || (bodyEl === undefined ? resolveDefaultBodyEl() : null);

    if (rootTarget?.style && typeof rootTarget.style.setProperty === "function") {
      rootTarget.style.setProperty("--heavens-text-scale", String(currentScale));
    }
    if (bodyTarget && typeof bodyTarget.setAttribute === "function") {
      bodyTarget.setAttribute("data-text-scale", preset.id);
    }
    return { scale: currentScale, preset };
  }

  function notify() {
    const preset = getPreset();
    for (const fn of listeners) {
      try {
        fn(currentScale, preset);
      } catch {
        // Isolate subscriber errors
      }
    }
  }

  function persist(val) {
    if (!resolvedStorage || typeof resolvedStorage.setItem !== "function") return;
    try {
      resolvedStorage.setItem(TEXT_SCALE_STORAGE_KEY, String(val));
    } catch {
      // Ignore storage quota/permission errors
    }
  }

  function setScale(val) {
    const next = clampTextScale(val);
    if (next === null) return currentScale;
    const changed = next !== currentScale;
    currentScale = next;
    persist(currentScale);
    applyToDom();
    if (changed) {
      notify();
    }
    return currentScale;
  }

  function stepUp() {
    const eps = 0.005;
    for (let i = 0; i < TEXT_SCALE_PRESETS.length; i++) {
      if (TEXT_SCALE_PRESETS[i].value > currentScale + eps) {
        return setScale(TEXT_SCALE_PRESETS[i].value);
      }
    }
    return setScale(TEXT_SCALE_PRESETS[TEXT_SCALE_PRESETS.length - 1].value);
  }

  function stepDown() {
    const eps = 0.005;
    for (let i = TEXT_SCALE_PRESETS.length - 1; i >= 0; i--) {
      if (TEXT_SCALE_PRESETS[i].value < currentScale - eps) {
        return setScale(TEXT_SCALE_PRESETS[i].value);
      }
    }
    return setScale(TEXT_SCALE_PRESETS[0].value);
  }

  function reset() {
    return setScale(TEXT_SCALE_DEFAULT);
  }

  function subscribe(fn) {
    if (typeof fn !== "function") return () => {};
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }

  // Synchronize initial CSS custom property & body attribute immediately if DOM is available
  applyToDom();

  return {
    getScale,
    getPreset,
    setScale,
    stepUp,
    stepDown,
    reset,
    applyToDom,
    subscribe,
  };
}
