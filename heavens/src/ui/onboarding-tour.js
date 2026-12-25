/**
 * Map of the Heavens — First-User Welcome, Birth Inscription & Live Interactive App Tour
 * ======================================================================================
 * Self-contained, zero-external-dependency ES module implementing:
 *   1. Local-only birth profile & onboarding state persistence (strictly on-device;
 *      zero database writes for personal birth details).
 *   2. Phase A — Engraved Copperplate/Vellum Welcome Overview ("Your Living Celestial
 *      Instrument") + "Inscribe Your Birth Sky" form with offline worldwide city
 *      autocomplete (`attachWorldLocationPicker`), unknown birth-time noon fallback,
 *      inline validation (zero browser alerts), crystal-clear On-Device Privacy Shield,
 *      and graceful Sample Chart / Tour escape hatches.
 *   3. Phase B — 7-stop LIVE interactive spotlight app tour across both Desktop and
 *      Mobile viewports, celebrating the user's real live-computed Sun · Moon · Rising
 *      triad and letting them interactively try Tonight vs. Birth Sky, Daily Reading &
 *      Live Aspect Beams, 30-Day Time Travel & Motion, Brass Compass & Precision
 *      Astronomy, 10 Engraved Plate Themes / Sky Veils / 3D Relief, Sky Sight &
 *      Archival Print Studio, and Leda's Personalized Voiced Sky Guide.
 */

import {
  attachWorldLocationPicker,
  resolveTimezoneForDate,
  searchWorldwideLocations,
} from "./world-location-picker.js";
import {
  attachCelestialDatePicker,
  attachCelestialTimePicker,
} from "./celestial-date-picker.js";
import { toFiniteNumberOrNull } from "../ephemeris/compass-engine.js";
import {
  svgLuminousMoon,
  svgRadiantSun,
  svgUiGlyph,
} from "./esoteric-glyphs.js";
import {
  TAROT_CARD_THEME_PRESETS,
  initSharedTarotCardSync,
  renderTarotCardFrameSvg,
} from "./tarot-card-view.js";
import {
  isWebKitAudioUnlocked,
  unlockWebKitAudioSync,
} from "./sound-engine.js";
import { isNativeIOS } from "./entitlements.js";

// ===========================================================================
// 1. STORAGE KEYS & PURE LOCAL-ONLY HELPERS (Node-testable without DOM)
// ===========================================================================

export const BIRTH_PROFILE_STORAGE_KEY = "pathfindr_heavens_birth_profile_v1";
export const SAVED_CLIENTS_STORAGE_KEY = "pathfindr.heavens.savedClients.v1";
export const ONBOARDING_STATE_STORAGE_KEY = "pathfindr_heavens_onboarding_v1";
export const ONBOARDING_STATE_VERSION = 2;
const MAX_SAVED_BIRTH_CHARTS_CEILING = 10;

const FALLBACK_DEFAULT_LOCATION = Object.freeze({
  label: "Maui, Hawai\u02BBi",
  locationName: "MAUI, HAWAI\u02BBI",
  titleLocation: "MAUI",
  latDeg: 20.8893,
  lonDeg: -156.4729,
  ianaTz: "Pacific/Honolulu",
  tzOffsetStr: "-10:00",
  tzLabel: "HST",
});

const TOUR_THEME_SWATCH_OVERRIDES = Object.freeze({
  ASA_SMITH_1850: { label: "Archival" },
  AHSOKA_HOLO: { label: "Indigo Holo" },
  GILDED_OBSIDIAN: { label: "Gilded" },
  ROSE_AMETHYST: { label: "Rose" },
  DUNE_TAROT: { label: "Dune" },
  CELESTIAL_EMERALD: { label: "Emerald" },
  CELESTIAL_SKY: { label: "Sky" },
  ARCHIVAL_SUN: { label: "Sun" },
  COSMIC_ROSE: { label: "Orchid", title: "Cosmic Rose", seal: "cosmic-rose" },
  COSMIC_EMERALD: { label: "Jade", title: "Cosmic Emerald", seal: "cosmic-emerald" },
});

const TOUR_THEME_SWATCHES = Object.freeze(
  TAROT_CARD_THEME_PRESETS.map((preset) => {
    const override = TOUR_THEME_SWATCH_OVERRIDES[preset.presetId];
    return Object.freeze({
      ...preset,
      ...(override || {}),
    });
  })
);

function resolveStorage(explicitStorage) {
  if (
    explicitStorage &&
    typeof explicitStorage.getItem === "function" &&
    typeof explicitStorage.setItem === "function" &&
    typeof explicitStorage.removeItem === "function"
  ) {
    return explicitStorage;
  }
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Private browsing or blocked storage
  }
  return null;
}

/**
 * Validate a YYYY-MM-DD birth date string (checks real calendar day & year bounds).
 */
export function isValidBirthDateStr(dateStr) {
  const s = String(dateStr || "").trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 1800 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

/**
 * Normalize HH:MM or HH:MM:SS into strict HH:MM:SS (defaults to 12:00:00 when unknown/blank).
 */
export function normalizeBirthTimeStr(timeStr, timeUnknown = false) {
  if (timeUnknown) return "12:00:00";
  const m = String(timeStr || "").trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!m) return "12:00:00";
  const hh = Math.min(23, Math.max(0, Number(m[1])));
  const mm = Math.min(59, Math.max(0, Number(m[2])));
  const ss = m[3] != null ? Math.min(59, Math.max(0, Number(m[3]))) : 0;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
}

/**
 * Normalize and validate a raw birth profile object into the canonical local schema.
 */
export function normalizeBirthProfile(raw) {
  if (!raw || typeof raw !== "object") return null;
  const isSample = Boolean(raw.isSample);
  const dateStr = String(raw.dateStr || "").trim();
  if (!isValidBirthDateStr(dateStr)) return null;

  const timeUnknown = Boolean(raw.timeUnknown);
  const timeStr = normalizeBirthTimeStr(raw.timeStr, timeUnknown);

  const latDeg = toFiniteNumberOrNull(raw.latDeg);
  const lonDeg = toFiniteNumberOrNull(raw.lonDeg);
  const safeLat = latDeg !== null && Math.abs(latDeg) <= 90 ? latDeg : FALLBACK_DEFAULT_LOCATION.latDeg;
  const safeLon = lonDeg !== null && Math.abs(lonDeg) <= 180 ? lonDeg : FALLBACK_DEFAULT_LOCATION.lonDeg;

  const label = String(raw.label || raw.locationName || FALLBACK_DEFAULT_LOCATION.label).trim();
  const locationName = String(raw.locationName || label).trim().toUpperCase();
  const titleLocation = String(raw.titleLocation || label.split(",")[0] || locationName)
    .trim()
    .toUpperCase()
    .slice(0, 26);

  const ianaTz = typeof raw.ianaTz === "string" && raw.ianaTz.trim() ? raw.ianaTz.trim() : null;

  let tzOffsetStr = typeof raw.tzOffsetStr === "string" && /^[+-]\d{2}:\d{2}$/.test(raw.tzOffsetStr.trim())
    ? raw.tzOffsetStr.trim()
    : "";
  let tzLabel = typeof raw.tzLabel === "string" && raw.tzLabel.trim() ? raw.tzLabel.trim() : "";

  if (!tzOffsetStr || !tzLabel) {
    const resolved = resolveTimezoneForDate(ianaTz, dateStr, safeLon, timeStr);
    if (!tzOffsetStr) tzOffsetStr = resolved.tzOffsetStr;
    if (!tzLabel) tzLabel = resolved.tzLabel;
  }

  const firstName = String(raw.firstName || "")
    .replace(/[\u0000-\u001F\u007F<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40);

  const chartId = typeof raw.chartId === "string"
    ? raw.chartId.replace(/[\u0000-\u001F\u007F<>]/g, "").trim().slice(0, 64)
    : "";

  return {
    ...(chartId ? { chartId } : {}),
    firstName,
    dateStr,
    timeStr,
    timeUnknown,
    label,
    locationName,
    titleLocation,
    latDeg: safeLat,
    lonDeg: safeLon,
    ianaTz,
    tzOffsetStr,
    tzLabel,
    isSample,
  };
}

/**
 * Load the locally saved user birth profile, or `null` if none saved/invalid.
 */
export function loadLocalBirthProfile(storage) {
  const store = resolveStorage(storage);
  if (!store) return null;
  try {
    const raw = store.getItem(BIRTH_PROFILE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return normalizeBirthProfile(parsed);
  } catch {
    return null;
  }
}

/**
 * Persist a birth profile strictly to on-device localStorage (never sent to any DB).
 */
export function saveLocalBirthProfile(profile, storage) {
  const normalized = normalizeBirthProfile(profile);
  if (!normalized) return null;
  const store = resolveStorage(storage);
  if (!store) return normalized;
  try {
    store.setItem(BIRTH_PROFILE_STORAGE_KEY, JSON.stringify(normalized));
    return normalized;
  } catch {
    return null;
  }
}

function isStorageLike(candidate) {
  return Boolean(
    candidate &&
    typeof candidate.getItem === "function" &&
    typeof candidate.setItem === "function" &&
    typeof candidate.removeItem === "function"
  );
}

function fnv1aHex(input) {
  let h = 0x811c9dc5;
  const s = String(input || "");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

function legacyBirthChartKey(chart) {
  if (!chart || !chart.dateStr) return "";
  const name = String(chart.firstName || "").trim().toLowerCase();
  const date = String(chart.dateStr || "").trim();
  const time = String(chart.timeStr || "12:00:00").slice(0, 5);
  return `${name}|${date}|${time}`;
}

function buildStableChartId(chart, usedIds = null) {
  const existingId = typeof chart?.chartId === "string" ? chart.chartId.trim() : "";
  if (existingId && (!usedIds || !usedIds.has(existingId))) {
    return existingId;
  }
  const latNum = toFiniteNumberOrNull(chart?.latDeg);
  const lonNum = toFiniteNumberOrNull(chart?.lonDeg);
  const seed = [
    String(chart?.firstName || "").trim().toLowerCase(),
    String(chart?.dateStr || "").trim(),
    String(chart?.timeStr || "12:00:00").slice(0, 8),
    latNum !== null ? latNum.toFixed(3) : "",
    lonNum !== null ? lonNum.toFixed(3) : "",
    String(chart?.label || "").trim().toLowerCase(),
  ].join("|");
  const base = `chart_${fnv1aHex(seed)}`;
  if (!usedIds || !usedIds.has(base)) return base;
  let suffix = 2;
  while (usedIds.has(`${base}_${suffix}`)) suffix += 1;
  return `${base}_${suffix}`;
}

function writeSavedBirthChartsList(list, store) {
  if (!store) return;
  try {
    if (Array.isArray(list) && list.length > 0) {
      store.setItem(SAVED_CLIENTS_STORAGE_KEY, JSON.stringify(list));
    } else {
      store.removeItem(SAVED_CLIENTS_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Load all saved on-device birth charts, auto-migrating & deduplicating
 * `BIRTH_PROFILE_STORAGE_KEY` + `SAVED_CLIENTS_STORAGE_KEY`, assigning stable
 * `chartId`s, ensuring the active personal local chart is included, and capping cleanly.
 */
export function loadSavedBirthCharts(storageOrOptions, maybeOptions = {}) {
  const explicitStorage = isStorageLike(storageOrOptions)
    ? storageOrOptions
    : (storageOrOptions && typeof storageOrOptions === "object" ? storageOrOptions.storage : undefined);
  const opts = isStorageLike(storageOrOptions)
    ? (maybeOptions || {})
    : (storageOrOptions && typeof storageOrOptions === "object" ? storageOrOptions : {});
  const cap = Math.max(1, Number(opts.maxCharts) || MAX_SAVED_BIRTH_CHARTS_CEILING);
  const store = resolveStorage(explicitStorage);
  if (!store) return [];

  let rawList = [];
  let rawSerialized = null;
  try {
    rawSerialized = store.getItem(SAVED_CLIENTS_STORAGE_KEY);
    const parsed = rawSerialized ? JSON.parse(rawSerialized) : [];
    if (Array.isArray(parsed)) rawList = parsed;
  } catch {
    rawList = [];
  }

  const activeLocal = loadLocalBirthProfile(store);
  const hasPersonalLocal = Boolean(activeLocal && !activeLocal.isSample);

  const deduped = [];
  const usedIds = new Set();
  const seenLegacyKeys = new Set();
  let needsPersistList = false;

  const pushEntry = (rawEntry, { prepend = false } = {}) => {
    const norm = normalizeBirthProfile(rawEntry);
    if (!norm || norm.isSample) {
      needsPersistList = true;
      return null;
    }
    const legKey = legacyBirthChartKey(norm);
    const existingById = norm.chartId ? deduped.find((c) => c.chartId === norm.chartId) : null;
    if (existingById) {
      needsPersistList = true;
      return existingById;
    }
    if (legKey && seenLegacyKeys.has(legKey)) {
      needsPersistList = true;
      return deduped.find((c) => legacyBirthChartKey(c) === legKey) || null;
    }
    const stableId = buildStableChartId(norm, usedIds);
    if (norm.chartId !== stableId) {
      needsPersistList = true;
    }
    const canonical = {
      ...norm,
      chartId: stableId,
      isSample: false,
    };
    usedIds.add(stableId);
    if (legKey) seenLegacyKeys.add(legKey);
    if (prepend) deduped.unshift(canonical);
    else deduped.push(canonical);
    return canonical;
  };

  for (const item of rawList) {
    pushEntry(item);
  }

  if (hasPersonalLocal) {
    const activeLegKey = legacyBirthChartKey(activeLocal);
    const matched = deduped.find(
      (c) => (activeLocal.chartId && c.chartId === activeLocal.chartId)
        || (activeLegKey && legacyBirthChartKey(c) === activeLegKey)
    );
    if (matched) {
      if (activeLocal.chartId !== matched.chartId) {
        saveLocalBirthProfile({ ...activeLocal, chartId: matched.chartId, isSample: false }, store);
      }
    } else {
      const migrated = pushEntry(activeLocal, { prepend: true });
      needsPersistList = true;
      if (migrated && activeLocal.chartId !== migrated.chartId) {
        saveLocalBirthProfile(migrated, store);
      }
    }
  }

  if (deduped.length > cap) {
    deduped.length = cap;
    needsPersistList = true;
  }

  const nextSerialized = deduped.length > 0 ? JSON.stringify(deduped) : null;
  if (needsPersistList || (nextSerialized !== rawSerialized && (deduped.length > 0 || rawSerialized != null))) {
    writeSavedBirthChartsList(deduped, store);
  }

  return deduped;
}

/**
 * Create or edit a saved birth chart in-place without duplicates, enforcing `maxCharts`.
 * Returns `{ ok, reason, chart, charts }`.
 */
export function upsertSavedBirthChart(
  chart,
  { maxCharts = MAX_SAVED_BIRTH_CHARTS_CEILING, activeChartId = null, storage = undefined } = {}
) {
  const store = resolveStorage(storage);
  const cap = Math.max(1, Number(maxCharts) || MAX_SAVED_BIRTH_CHARTS_CEILING);
  const existing = loadSavedBirthCharts(store);
  const normalized = normalizeBirthProfile(chart ? { ...chart, isSample: false } : null);
  if (!normalized) {
    return { ok: false, reason: "invalid_chart", chart: null, charts: existing };
  }

  const matchId = (typeof activeChartId === "string" && activeChartId.trim())
    ? activeChartId.trim()
    : (normalized.chartId || null);

  let idx = -1;
  if (matchId) {
    idx = existing.findIndex((c) => c.chartId === matchId);
  }
  if (idx === -1 && !activeChartId) {
    const legKey = legacyBirthChartKey(normalized);
    if (legKey) {
      idx = existing.findIndex((c) => legacyBirthChartKey(c) === legKey);
    }
  }

  if (idx >= 0) {
    const preservedId = existing[idx].chartId || buildStableChartId(normalized);
    const updated = {
      ...normalized,
      chartId: preservedId,
      isSample: false,
    };
    const nextList = [];
    const seenKeys = new Set();
    for (let i = 0; i < existing.length; i++) {
      const entry = i === idx ? updated : existing[i];
      const legKey = legacyBirthChartKey(entry);
      if (i !== idx && legKey && legKey === legacyBirthChartKey(updated)) {
        continue;
      }
      if (legKey && seenKeys.has(legKey)) continue;
      if (legKey) seenKeys.add(legKey);
      nextList.push(entry);
    }
    writeSavedBirthChartsList(nextList, store);
    saveLocalBirthProfile(updated, store);
    return { ok: true, reason: "updated", chart: updated, charts: nextList };
  }

  if (existing.length >= cap) {
    return { ok: false, reason: "limit_reached", chart: null, charts: existing };
  }

  const usedIds = new Set(existing.map((c) => c.chartId).filter(Boolean));
  const created = {
    ...normalized,
    chartId: buildStableChartId(normalized, usedIds),
    isSample: false,
  };
  const nextList = [...existing, created];
  writeSavedBirthChartsList(nextList, store);
  saveLocalBirthProfile(created, store);
  return { ok: true, reason: "created", chart: created, charts: nextList };
}

/**
 * Remove a saved birth chart by `chartId` or legacy key/object.
 * If the currently active local chart was deleted, falls back cleanly to the next remaining chart or `null`.
 */
export function deleteSavedBirthChart(chartIdOrChart, storage) {
  const store = resolveStorage(storage);
  const existing = loadSavedBirthCharts(store);
  if (!chartIdOrChart) {
    const active = loadLocalBirthProfile(store);
    return { removed: false, charts: existing, nextActive: active && !active.isSample ? active : (existing[0] || null) };
  }

  const isMatch = (entry) => {
    if (!entry) return false;
    if (typeof chartIdOrChart === "string") {
      const target = chartIdOrChart.trim();
      return entry.chartId === target || legacyBirthChartKey(entry) === target;
    }
    if (typeof chartIdOrChart === "object") {
      if (chartIdOrChart.chartId && entry.chartId) {
        return entry.chartId === chartIdOrChart.chartId;
      }
      return legacyBirthChartKey(entry) === legacyBirthChartKey(chartIdOrChart);
    }
    return false;
  };

  const remaining = existing.filter((c) => !isMatch(c));
  const removed = remaining.length !== existing.length;
  writeSavedBirthChartsList(remaining, store);

  const activeLocal = loadLocalBirthProfile(store);
  const activeStillExists = activeLocal && !activeLocal.isSample
    ? remaining.find(
        (c) => (activeLocal.chartId && c.chartId === activeLocal.chartId)
          || legacyBirthChartKey(c) === legacyBirthChartKey(activeLocal)
      )
    : null;

  let nextActive = null;
  if (activeStillExists && !isMatch(activeLocal)) {
    nextActive = activeStillExists;
  } else if (remaining.length > 0) {
    nextActive = remaining[0];
    saveLocalBirthProfile(nextActive, store);
  } else {
    nextActive = null;
    try { store?.removeItem?.(BIRTH_PROFILE_STORAGE_KEY); } catch {}
  }

  return { removed, charts: remaining, nextActive };
}

/**
 * Clear BOTH `BIRTH_PROFILE_STORAGE_KEY` and `SAVED_CLIENTS_STORAGE_KEY` from local storage.
 */
export function clearAllSavedBirthCharts(storage) {
  const store = resolveStorage(storage);
  if (!store) return false;
  try {
    store.removeItem(BIRTH_PROFILE_STORAGE_KEY);
    store.removeItem(SAVED_CLIENTS_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

/**
 * Cleanly erase local birth profiles, saved charts, and onboarding state from device storage.
 */
export function clearLocalBirthProfile(storage) {
  const store = resolveStorage(storage);
  if (!store) return false;
  try {
    store.removeItem(BIRTH_PROFILE_STORAGE_KEY);
    store.removeItem(SAVED_CLIENTS_STORAGE_KEY);
    store.removeItem(ONBOARDING_STATE_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

/**
 * Load onboarding completion/skip state from on-device localStorage.
 */
export function loadOnboardingState(storage) {
  const store = resolveStorage(storage);
  if (!store) return null;
  try {
    const raw = store.getItem(ONBOARDING_STATE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return {
      completed: Boolean(parsed.completed),
      skipped: Boolean(parsed.skipped),
      mode: parsed.mode === "sample" ? "sample" : "personal",
      completedAt: typeof parsed.completedAt === "string" ? parsed.completedAt : null,
      version: Number(parsed.version) || ONBOARDING_STATE_VERSION,
    };
  } catch {
    return null;
  }
}

/**
 * Save onboarding completion/skip state to on-device localStorage.
 */
export function saveOnboardingState(state, storage) {
  const normalized = {
    completed: Boolean(state?.completed),
    skipped: Boolean(state?.skipped),
    mode: state?.mode === "sample" ? "sample" : "personal",
    completedAt: typeof state?.completedAt === "string" && state.completedAt
      ? state.completedAt
      : new Date().toISOString(),
    version: ONBOARDING_STATE_VERSION,
  };
  const store = resolveStorage(storage);
  if (!store) return normalized;
  try {
    store.setItem(ONBOARDING_STATE_STORAGE_KEY, JSON.stringify(normalized));
    return normalized;
  } catch {
    return null;
  }
}

function readSearchParam(searchParams, key) {
  if (!searchParams) return null;
  if (typeof searchParams === "string") {
    try {
      return new URLSearchParams(searchParams).get(key);
    } catch {
      return null;
    }
  }
  if (typeof searchParams.get === "function") {
    return searchParams.get(key);
  }
  if (typeof searchParams === "object" && Object.hasOwn(searchParams, key)) {
    const v = searchParams[key];
    return v == null ? null : String(v);
  }
  return null;
}

/**
 * Decide whether the first-user onboarding flow should auto-launch on startup.
 * Pure & deterministic — accepts injected `searchParams`, `storage`, and `isBenchmarkMode`.
 */
export function shouldAutoLaunchOnboarding({
  searchParams,
  storage,
  isBenchmarkMode = false,
} = {}) {
  const params = searchParams !== undefined
    ? searchParams
    : (typeof window !== "undefined" && window.location ? window.location.search : "");

  const isTruthyFlag = (val) => val === "1" || val === "true" || val === "yes";
  const isFalsyFlag = (val) => val === "0" || val === "false" || val === "skip" || val === "off";

  if (isBenchmarkMode) return false;

  const benchmarkVal = String(readSearchParam(params, "benchmark") || "").trim().toLowerCase();
  const qaVal = String(readSearchParam(params, "qa") || "").trim().toLowerCase();
  const tourVal = String(readSearchParam(params, "tour") || "").trim().toLowerCase();
  const onboardingVal = String(readSearchParam(params, "onboarding") || "").trim().toLowerCase();

  // Explicit suppressors always win so automated QA, benchmarks & skip links never stall
  if (
    isTruthyFlag(benchmarkVal) ||
    isTruthyFlag(qaVal) ||
    isFalsyFlag(tourVal) ||
    isFalsyFlag(onboardingVal)
  ) {
    return false;
  }

  // Explicit launch triggers override persisted completion state for testing & deep links
  if (isTruthyFlag(onboardingVal) || isTruthyFlag(tourVal)) {
    return true;
  }

  // Respect persisted onboarding completion/skip state
  const state = loadOnboardingState(storage);
  if (state && (state.completed || state.skipped)) {
    return false;
  }

  // Returning users who already have a personal on-device birth profile do not get re-prompted
  const savedProfile = loadLocalBirthProfile(storage);
  if (savedProfile && !savedProfile.isSample) {
    return false;
  }

  return true;
}

// ===========================================================================
// 2. WELCOME FEATURE PILLARS & 7-STOP INTERACTIVE TOUR DEFINITIONS
// ===========================================================================

export const WELCOME_FEATURE_PILLARS = Object.freeze([
  {
    id: "birth-sky",
    icon: "birth",
    title: "Your Live Birth Sky",
    desc: "Sun, Moon, Rising & Houses cast locally on-device with zero DB storage.",
  },
  {
    id: "daily-reading",
    icon: "reading",
    title: "Daily Reading & Aspects",
    desc: "Plain-English transits overhead with live aspect beams & animated dials.",
  },
  {
    id: "time-travel",
    icon: "timeline",
    title: "Time Travel & 30-Day Outlook",
    desc: "Scrub hours, weeks, or a month to watch orbits and retrogrades unfold.",
  },
  {
    id: "compass-sight",
    icon: "compass",
    title: "Sky Sight & Brass Compass",
    desc: "Point at the real night sky or measure exact angles across 88 constellations.",
  },
  {
    id: "themes-3d",
    icon: "plates",
    title: "10 Themes & 3D Relief",
    desc: "Switch archival & cosmic palettes, Sky Veils, Tarot Cards, and 3D foil.",
  },
  {
    id: "leda-guide",
    icon: "guide",
    title: "Leda, Your Voiced Guide",
    desc: "A full-screen narrated walkthrough compiled live for your own chart.",
  },
]);

export const APP_TOUR_STEPS = Object.freeze([
  {
    id: "your-sky",
    audioUrl: "./assets/audio/onboarding/step_1_your_sky.mp3",
    kicker: "01 \u00b7 YOUR BIRTH SKY",
    title: "Your Natal Chart & Living Sky",
    body: "Hey, I\u2019m Leda. I\u2019ll walk you through the sky instrument. Feel free to click around as we go. Switch between Today\u2019s Sky and Birth Sky anytime, or tap any star, planet, or constellation right on the map for its astronomical stats and lore.",
    desktopBody: "Hey, I\u2019m Leda. I\u2019ll walk you through the sky instrument. Feel free to click around as we go. Toggle between Today\u2019s Sky and your Birth Sky anytime, or click any star, planet, or constellation directly on the live map.",
    mobileBody: "Hey, I\u2019m Leda. Your natal chart is inscribed on the live sky chart. Switch between Today and Birth anytime, tap Chart in the dock for your full placements, or tap any star or constellation on the map.",
    desktopSelectors: ["#fs-control-bar", "#st-natal-plate", "#top-mode-nav"],
    desktopSecondarySelectors: ["#fs-control-bar", "#top-mode-nav"],
    mobileSelectors: ['#mobile-glyph-dock [data-dock-panel="chart"]', "#mobile-glyph-dock"],
    mobileSecondarySelectors: [".mobile-mode-nav"],
    desktopPreferSide: "left",
    mobileOpensPanel: null,
    mobileCardAnchor: "top",
    showBigThree: true,
    interactiveKind: "sky-mode",
  },
  {
    id: "daily-reading",
    audioUrl: "./assets/audio/onboarding/step_2_daily_reading.mp3",
    kicker: "02 \u00b7 TODAY OVERHEAD",
    title: "Daily Reading & Live Aspects",
    body: "Right Now For You translates today\u2019s overhead planets activating your chart into plain English. Tap any active aspect or retrograde to trace its beam across the sky and watch its live geometry dial move.",
    desktopBody: "Your Daily Reading translates today\u2019s live planets activating your chart into calm, plain English. Watch how selecting an active aspect illuminates its glowing beam across the sky and moves the live geometry dial.",
    mobileBody: "Your Daily Reading translates today\u2019s overhead planets into plain English. Tap any aspect or retrograde below to trace its glowing beam and animated geometry dial on the live sky.",
    desktopSelectors: ["#fs-floating-panel", '#fs-tools-dock [data-fs-panel="reading"]', "#st-reading-plate", "#btn-menu"],
    desktopSecondarySelectors: ['#fs-tools-dock [data-fs-panel="reading"]', "#fs-tools-dock"],
    mobileSelectors: ["#mobile-sheet", '#mobile-glyph-dock [data-dock-panel="reading"]', "#mobile-glyph-dock"],
    mobileSecondarySelectors: ['#mobile-glyph-dock [data-dock-panel="reading"]'],
    desktopPreferSide: "right",
    mobileOpensPanel: "reading",
    mobileCardAnchor: "top",
    showBigThree: false,
    interactiveKind: "daily-aspect",
  },
  {
    id: "monthly-outlook",
    audioUrl: "./assets/audio/onboarding/step_3_monthly_outlook.mp3",
    kicker: "03 \u00b7 TIME TRAVEL & OUTLOOK",
    title: "Scrub Time & 30-Day Passages",
    body: "Glide across 6 Hours, 24 Hours, 7 Days, or 30 Days along the bottom chronometer rail to watch the sky spin, retrogrades turn, and your upcoming peak transit dates unfold.",
    desktopBody: "Glide across 6 Hours, 24 Hours, 7 Days, or 30 Days along the bottom chronometer rail. Watch the heavens turn in real time as planets move, retrogrades station, and your 30-day peak transits come into focus.",
    mobileBody: "Scrub the Time panel across 6 Hours, 24 Hours, 7 Days, or 30 Days to watch planets glide forward and inspect your upcoming peak transits and retrogrades.",
    desktopSelectors: ["#studio-rail", "#st-transits-plate"],
    desktopSecondarySelectors: ["#st-transits-plate"],
    mobileSelectors: [
      "#mobile-sheet",
      '#mobile-glyph-dock [data-dock-panel="time"]',
      "#mobile-glyph-dock",
    ],
    mobileSecondarySelectors: ['#mobile-glyph-dock [data-dock-panel="time"]'],
    desktopPreferSide: "left",
    mobileOpensPanel: "time",
    mobileCardAnchor: "top",
    selectOutlookRange: "monthly",
    showBigThree: false,
    interactiveKind: "timeline",
  },
  {
    id: "compass-astronomy",
    audioUrl: "./assets/audio/onboarding/step_4_compass_astronomy.mp3",
    kicker: "04 \u00b7 CELESTIAL INSTRUMENTS",
    title: "Brass Compass & Live Ephemeris",
    body: "Open the Brass Compass to measure exact separations between any two targets: astrological aspects between planets and natal points, or true astronomical arcs and live altitudes across all 88 IAU constellations.",
    desktopBody: "Click the Brass Compass orb anytime to measure exact separations between any two targets: astrological aspects between planets and natal points, or true astronomical arcs, altitudes, and traversed regions across all 88 IAU constellations.",
    mobileBody: "Tap the Brass Compass icon up top to measure exact separations between any two targets: planetary aspects for chart bodies, or true astronomical arcs across all 88 IAU constellations.",
    desktopSelectors: ["#compass-drawer", "#desktop-compass-orb", "#btn-fs-compass", "#btn-top-compass", "#st-ephemeris-plate"],
    desktopSecondarySelectors: ["#compass-drawer", "#btn-fs-compass"],
    mobileSelectors: ["#btn-mobile-compass-orb", "#btn-mobile-compass", "#mobile-crown"],
    mobileSecondarySelectors: ['#mobile-glyph-dock [data-dock-panel="skykey"]'],
    desktopPreferSide: "left",
    mobileOpensPanel: null,
    mobileCardAnchor: "bottom",
    showBigThree: false,
    interactiveKind: "compass",
  },
  {
    id: "themes-veils",
    audioUrl: "./assets/audio/onboarding/step_5_themes_veils.mp3",
    kicker: "05 \u00b7 SKY THEMES & 3D",
    title: "10 Themes, Sky Veils & 3D",
    body: "Reshape the entire sky in one tap: try all 10 archival & cosmic themes, switch between 5 Sky Veils (All \u00b7 Veiled \u00b7 Stars \u00b7 Planets \u00b7 Focus), or flip into Tarot Poster and 3D Gold-Foil Relief.",
    desktopBody: "Open the Orbital View dial to reshape the entire sky in one click: move across 10 archival & cosmic themes, switch between 5 Sky Veils (All \u00b7 Veiled \u00b7 Stars \u00b7 Planets \u00b7 Focus), or enter Tarot Poster and 3D Gold-Foil Relief.",
    mobileBody: "Tap the Orbital View dial up top to explore all 10 themes, switch sky veils and layers, or flip into Tarot Card and 3D Relief.",
    desktopSelectors: ["#view-orb-instrument", "#fs-control-bar", "#top-theme-strip", "#top-bar"],
    desktopSecondarySelectors: ["#top-veil-strip", "#top-view-nav"],
    desktopSecondaryUnion: true,
    mobileSelectors: ["#mobile-view-orb", "#mobile-crown"],
    mobileSecondarySelectors: ["#mobile-veil-strip"],
    desktopPreferSide: "left",
    mobileOpensPanel: null,
    mobileCardAnchor: "bottom",
    showBigThree: false,
    interactiveKind: "themes-veils",
  },
  {
    id: "skysight-print",
    audioUrl: "./assets/audio/onboarding/step_6_skysight_print.mp3",
    kicker: "06 \u00b7 FIELD & KEEPSAKE",
    desktopKicker: "06 \u00b7 KEEPSAKE DRAWER",
    mobileKicker: "06 \u00b7 LIVE SKY SIGHT",
    title: "Sky Sight Finder & Archival Prints",
    desktopTitle: "Save Moments & Keepsake Drawer",
    mobileTitle: "Sky Sight Live Finder",
    body: "Use Sky Sight to aim at the real sky overhead and identify stars, planets, and constellations live. Open Print Studio anytime to turn your exact birth sky or today\u2019s sky into a framed fine-art print or tee.",
    desktopBody: "Whenever you pause on a meaningful date, alignment, or sky you\u2019ve styled, save it into your minimal Keepsake Drawer. Revisit any saved sky in one click, or turn it into a framed fine-art print whenever you\u2019re ready.",
    desktopTryLabel: "Open Keepsake Drawer",
    mobileBody: "Tap the Sky Sight reticle up top to hold your phone toward the real night sky and identify stars, planets, and constellations live. Use Calibrate inside Sky Sight to lock South (or any cardinal) at the top of the circle.",
    desktopSelectors: ["#saved-moments-trigger", "#saved-moments-drawer", "#btn-print-plate", "#studio-rail"],
    desktopSecondarySelectors: ["#saved-moments-drawer", "#btn-print-plate"],
    mobileSelectors: ["#btn-mobile-skysight-orb", "#btn-msheet-skysight", "#mobile-glyph-dock"],
    mobileSecondarySelectors: [],
    desktopPreferSide: "left",
    mobileOpensPanel: null,
    mobileCardAnchor: "bottom",
    showBigThree: false,
    interactiveKind: "skysight-print",
  },
  {
    id: "leda-guide",
    audioUrl: "./assets/audio/onboarding/step_7_leda_guide.mp3",
    kicker: "07 \u00b7 VOICED SKY GUIDE",
    mobileKicker: "07 \u00b7 JOURNAL & VOICE GUIDE",
    title: "Meet Leda, Your Voiced Sky Guide",
    mobileTitle: "Calendar Journal & Leda\u2019s Guide",
    body: "Tap Guide anytime for Leda\u2019s narrated walkthrough compiled live for your own birth sky, complete with orbital camera flights, brass dials, and personalized Daily & Monthly briefings.",
    desktopBody: "Click Guide anytime for my narrated walkthrough compiled live for your birth sky, complete with orbital camera flights, brass dials, and personalized Daily & Monthly briefings.",
    mobileBody: "Tap Journal in the bottom bar to mark days, track moon phases, sunrise & sunset, and keep dated notes. Open Menu anytime for Leda\u2019s narrated sky walkthrough.",
    desktopSelectors: ['#fs-tools-dock [data-fs-panel="guide"]', "#btn-top-guide", "#fs-tools-dock", "#top-bar"],
    desktopSecondarySelectors: ["#saved-moments-trigger"],
    mobileSelectors: ['#mobile-glyph-dock [data-dock-panel="journal"]', "#mobile-glyph-dock"],
    desktopPreferSide: "right",
    mobileOpensPanel: null,
    mobileCardAnchor: "bottom",
    showBigThree: false,
    interactiveKind: "keepsakes-guide",
    isFinal: true,
  },
]);

export const WELCOME_INTRO_AUDIO_URL = "./assets/audio/onboarding/intro_welcome.mp3";

/**
 * Crisp Platform-Specific Instrument Walkthrough (Desktop & Mobile Web / iOS)
 * Two-phase choreography: brief intro caption dissolves into a slim live rail
 * while glowing borders, leader lines, and gesture callouts guide each real control.
 */
export const DESKTOP_BASIC_INTRO_STEPS = Object.freeze([
  Object.freeze({
    id: "your-sky",
    platform: "desktop",
    audioUrl: "./assets/audio/onboarding/intro_1_living_sky.mp3",
    estSec: 13,
    introHoldMs: 2800,
    navLabel: "Reading",
    navGlyph: "reading",
    kicker: "01 \u00b7 LIVING SKY",
    title: "Today\u2019s Sky & Birth Sky",
    body: "Switch between Today and Birth up top. Open View to toggle cyan live planets and gold birth planets. Zoom in, spin the sky around, and tap North to snap right back.",
    desktopSelectors: ["#fs-control-bar .fs-pill-group", "#fs-control-bar"],
    desktopSecondarySelectors: ["#desktop-veil-toolbar"],
    desktopPreferSide: "left",
    showBigThree: false,
    interactiveKind: "sky-mode",
  }),
  Object.freeze({
    id: "reading-aspects",
    platform: "desktop",
    audioUrl: "./assets/audio/onboarding/intro_2_reading_desktop.mp3",
    estSec: 13,
    introHoldMs: 2600,
    navLabel: "Chart",
    navGlyph: "chart",
    kicker: "02 \u00b7 READING & ASPECTS",
    title: "Daily Reading & Aspects",
    body: "Open Reading for Personal transits and Sky Weather. Scroll categories, tap any aspect to expand its map beam and diagram, and tap again to collapse it.",
    desktopSelectors: ["#fs-floating-panel", "#btn-fs-reading"],
    desktopSecondarySelectors: ["#btn-fs-reading"],
    desktopOpensPanel: "reading",
    desktopPreferSide: "right",
    showBigThree: false,
    interactiveKind: "daily-aspect",
  }),
  Object.freeze({
    id: "birth-chart",
    platform: "desktop",
    audioUrl: "./assets/audio/onboarding/intro_3_chart_desktop.mp3",
    estSec: 10,
    introHoldMs: 2500,
    navLabel: "Sky Key",
    navGlyph: "ephemeris",
    kicker: "03 \u00b7 BIRTH CHART",
    title: "Your Birth Chart",
    body: "Chart maps where every planet stood at your birth. You\u2019re viewing a sample chart now. Cast your own here, calculated privately on your device.",
    desktopSelectors: ["#fs-floating-panel", "#btn-fs-chart"],
    desktopSecondarySelectors: ["#btn-fs-chart"],
    desktopOpensPanel: "chart",
    desktopPreferSide: "right",
    showBigThree: false,
    interactiveKind: "birth-chart",
  }),
  Object.freeze({
    id: "sky-key",
    platform: "desktop",
    audioUrl: "./assets/audio/onboarding/intro_4_sky_key.mp3",
    estSec: 9,
    introHoldMs: 2400,
    navLabel: "Time",
    navGlyph: "time",
    kicker: "04 \u00b7 SKY KEY",
    title: "Sky Key",
    body: "Sky Key jumps straight to any planet or constellation on the wheel. A glowing dot beside a planet means it is above your horizon.",
    desktopSelectors: ["#fs-floating-panel", "#btn-fs-ephemeris"],
    desktopSecondarySelectors: ["#btn-fs-ephemeris"],
    desktopOpensPanel: "ephemeris",
    desktopPreferSide: "right",
    showBigThree: false,
    interactiveKind: null,
  }),
  Object.freeze({
    id: "timeline-speed",
    platform: "desktop",
    audioUrl: "./assets/audio/onboarding/intro_5_timeline_desktop.mp3",
    estSec: 11,
    introHoldMs: 2400,
    navLabel: "Compass",
    navGlyph: "compass",
    kicker: "05 \u00b7 TIMELINE",
    title: "Move Through Time",
    body: "Press Play or drag the bottom rail across hours, days, or a month to watch planets shift live. Click Now to reset.",
    desktopSelectors: ["#studio-rail"],
    desktopSecondarySelectors: [],
    desktopPreferSide: "left",
    showBigThree: false,
    interactiveKind: "timeline",
  }),
  Object.freeze({
    id: "compass-explore",
    platform: "desktop",
    audioUrl: "./assets/audio/onboarding/intro_6_compass_desktop.mp3",
    estSec: 12,
    introHoldMs: 2600,
    navLabel: "Journal",
    navGlyph: "journal",
    kicker: "06 \u00b7 COMPASS & THEMES",
    title: "Compass, Themes & View",
    body: "Tap Compass to measure any two targets live. Open View for Stars, Veiled, Deep Sky, Map Text Size, and themes, with more coming soon. Switch into Natal Wheel or 3D Tarot, and take any design into our merch store for wall art, tees, and tarot cards.",
    iosBody: "Tap Compass to measure any two targets live. Open View for Stars, Veiled, Deep Sky, Map Text Size, and ten sky themes included. Switch into Natal Wheel or 3D Tarot, and take any design into our merch store for wall art, tees, and tarot cards.",
    desktopSelectors: ["#compass-drawer", "#desktop-compass-orb"],
    desktopSecondarySelectors: ["#desktop-theme-dropdown", "#view-orb-instrument"],
    desktopSecondaryUnion: true,
    desktopPreferSide: "left",
    showBigThree: false,
    interactiveKind: "compass",
  }),
  Object.freeze({
    id: "calendar-journal",
    platform: "desktop",
    audioUrl: "./assets/audio/onboarding/intro_7_journal_desktop.mp3",
    estSec: 12,
    introHoldMs: 2600,
    navLabel: null,
    navGlyph: null,
    kicker: "07 \u00b7 CALENDAR & JOURNAL",
    title: "Calendar & Journal",
    body: "Open Calendar & Journal for moon phases, sunrise, and sunset. Any sky you save, including your exact zoom and view, lives on that day in your Journal. Double-tap any day to jump right in, with private notes saved on your device.",
    desktopSelectors: ["#desktop-calendar-journal-drawer", "#desktop-calendar-trigger"],
    desktopSecondarySelectors: [],
    desktopPreferSide: "left",
    showBigThree: false,
    interactiveKind: "calendar-journal",
    isFinal: true,
  }),
]);

export const MOBILE_BASIC_INTRO_STEPS = Object.freeze([
  Object.freeze({
    id: "your-sky",
    platform: "mobile",
    audioUrl: "./assets/audio/onboarding/intro_1_living_sky_mobile.mp3",
    estSec: 13,
    introHoldMs: 2800,
    navLabel: "Reading",
    navGlyph: "reading",
    kicker: "01 \u00b7 LIVING SKY",
    title: "Today\u2019s Sky & Birth Sky",
    body: "Switch between Today and Birth up top. Open View to toggle cyan live planets and gold birth planets. Zoom in, spin the sky around, and tap North to snap right back.",
    mobileSelectors: ["#mobile-crown .mobile-mode-nav", "#mobile-crown"],
    mobileSecondarySelectors: [],
    mobileOpensPanel: null,
    mobileCardAnchor: "bottom",
    showBigThree: false,
    interactiveKind: "sky-mode",
  }),
  Object.freeze({
    id: "reading-aspects",
    platform: "mobile",
    audioUrl: "./assets/audio/onboarding/intro_2_reading_mobile.mp3",
    estSec: 14,
    introHoldMs: 2500,
    navLabel: "Chart",
    navGlyph: "chart",
    kicker: "02 \u00b7 READING & ASPECTS",
    title: "Daily Reading & Aspects",
    body: "Open Reading for Personal transits and Aspects. Pull the drawer up or down, scroll categories, tap any aspect to expand its map beam and diagram, and tap again to collapse.",
    mobileSelectors: ["#mobile-sheet", "#mobile-glyph-dock"],
    mobileSecondarySelectors: [],
    mobileOpensPanel: "reading",
    mobileCardAnchor: "top",
    showBigThree: false,
    interactiveKind: "daily-aspect",
  }),
  Object.freeze({
    id: "birth-chart",
    platform: "mobile",
    audioUrl: "./assets/audio/onboarding/intro_3_chart_mobile.mp3",
    estSec: 11,
    introHoldMs: 2400,
    navLabel: "Sky Key",
    navGlyph: "ephemeris",
    kicker: "03 \u00b7 BIRTH CHART",
    title: "Your Birth Chart",
    body: "Chart maps where every planet stood at your birth. You\u2019re viewing a sample chart now. Cast your own here, calculated privately on your device.",
    mobileSelectors: ["#mobile-sheet", "#mobile-glyph-dock"],
    mobileSecondarySelectors: [],
    mobileOpensPanel: "chart",
    mobileCardAnchor: "top",
    showBigThree: false,
    interactiveKind: "birth-chart",
  }),
  Object.freeze({
    id: "sky-key",
    platform: "mobile",
    audioUrl: "./assets/audio/onboarding/intro_4_sky_key.mp3",
    estSec: 9,
    introHoldMs: 2400,
    navLabel: "Time",
    navGlyph: "time",
    kicker: "04 \u00b7 SKY KEY",
    title: "Sky Key",
    body: "Sky Key jumps straight to any planet or constellation on the wheel. A glowing dot beside a planet means it is above your horizon.",
    mobileSelectors: ["#mobile-sheet", "#mobile-glyph-dock"],
    mobileSecondarySelectors: [],
    mobileOpensPanel: "skykey",
    mobileCardAnchor: "top",
    showBigThree: false,
    interactiveKind: null,
  }),
  Object.freeze({
    id: "timeline-speed",
    platform: "mobile",
    audioUrl: "./assets/audio/onboarding/intro_5_timeline_mobile.mp3",
    estSec: 11,
    introHoldMs: 2400,
    navLabel: "Compass",
    navGlyph: "compass",
    kicker: "05 \u00b7 TOP TIMELINE",
    title: "Move Through Time",
    body: "Press Play or drag the top timeline to watch planets and beams shift live. Tap the range button on the right to switch spans or reset.",
    mobileSelectors: ["#mobile-edge-timeline"],
    mobileSecondarySelectors: [],
    mobileOpensPanel: null,
    mobileCardAnchor: "bottom",
    showBigThree: false,
    interactiveKind: "timeline",
  }),
  Object.freeze({
    id: "compass-explore",
    platform: "mobile",
    audioUrl: "./assets/audio/onboarding/intro_6_compass_mobile.mp3",
    estSec: 12,
    introHoldMs: 2500,
    navLabel: "Journal",
    navGlyph: "journal",
    kicker: "06 \u00b7 COMPASS & SIGHT",
    title: "Compass, View & Sky Sight",
    body: "Tap Compass to measure any two targets live. Open View for Stars, Veiled, Deep Sky, Map Text Size, and themes, with more coming soon. Switch into Natal Wheel or 3D Tarot, and take any design into our merch store for wall art, tees, and tarot cards.",
    iosBody: "Tap Compass to measure any two targets live. Open View for Stars, Veiled, Deep Sky, Map Text Size, and ten sky themes included. Switch into Natal Wheel or 3D Tarot, and take any design into our merch store for wall art, tees, and tarot cards.",
    mobileSelectors: ["#btn-mobile-compass-orb", "#mobile-view-orb", "#btn-mobile-skysight-orb"],
    mobilePrimaryUnion: false,
    mobileSecondarySelectors: [],
    mobileOpensPanel: null,
    mobileCardAnchor: "top",
    showBigThree: false,
    interactiveKind: "compass",
  }),
  Object.freeze({
    id: "calendar-journal",
    platform: "mobile",
    audioUrl: "./assets/audio/onboarding/intro_7_journal_mobile.mp3",
    estSec: 12,
    introHoldMs: 2600,
    navLabel: null,
    navGlyph: null,
    kicker: "07 \u00b7 CALENDAR & JOURNAL",
    title: "Calendar & Journal",
    body: "Tap Journal for the Calendar, moon phases, sunrise, and sunset. Any sky you save, including your exact zoom and view, lives on that day in your Journal. Double-tap any day to jump right in, with private notes saved on your device.",
    mobileSelectors: ["#mobile-sheet", '#mobile-glyph-dock [data-dock-panel="journal"]', "#mobile-glyph-dock"],
    mobileSecondarySelectors: [],
    mobileOpensPanel: "journal",
    mobileCardAnchor: "top",
    showBigThree: false,
    interactiveKind: "calendar-journal",
    isFinal: true,
  }),
]);

export function getBasicIntroSteps(isMobile = false) {
  return isMobile ? MOBILE_BASIC_INTRO_STEPS : DESKTOP_BASIC_INTRO_STEPS;
}

/**
 * Pure Apple Guideline 2.1/2.2 helper for tour themes cue copy.
 * Native iOS never surfaces "coming soon" copy.
 */
export function formatTourThemesCue({ nativeIOS = isNativeIOS() } = {}) {
  return nativeIOS
    ? "Tap through ten sky themes here"
    : "Tap through themes here, more coming soon";
}

/**
 * Pure step body resolver honoring platform + native iOS Guideline 2.1/2.2 gating.
 */
export function resolveTourStepBody(step, { mobile = false, nativeIOS = isNativeIOS() } = {}) {
  if (!step) return "";
  if (nativeIOS) {
    if (mobile && step.iosMobileBody) return step.iosMobileBody;
    if (!mobile && step.iosDesktopBody) return step.iosDesktopBody;
    if (step.iosBody) return step.iosBody;
  }
  return mobile
    ? (step.mobileBody || step.body || "")
    : (step.desktopBody || step.body || "");
}

/**
 * Pure mobile circular sky map dynamic frame calculator during the guided tour.
 * Computes the exact unobstructed vertical window `{ topSafePx, bottomEdgePx }`
 * above a bottom-anchored tour card or below a top-anchored tour card, or `null`
 * when desktop or when an open mobile bottom sheet is already driving the frame.
 */
export function computeTourMobileMapFrame({
  isMobile = false,
  anchor = "top",
  cardRect = null,
  topSafePx = 54,
  dockTop = 780,
  sheetOpen = false,
  isRightDockedSheet = false,
  compassStageOpen = false,
  compassStageRect = null,
} = {}) {
  if (!isMobile || !cardRect) return null;
  const cardTop = toFiniteNumberOrNull(cardRect.top);
  const cardBottom = toFiniteNumberOrNull(cardRect.bottom);
  if (cardTop === null || cardBottom === null || cardBottom <= cardTop) {
    return null;
  }

  if (anchor === "bottom") {
    const safeTop = Math.max(54, Math.ceil(toFiniteNumberOrNull(topSafePx) ?? 54));
    const bottomEdgePx = Math.max(safeTop + 124, Math.floor(cardTop - 8));
    return { topSafePx: safeTop, bottomEdgePx };
  }

  // Top-anchored card: yield to open portrait bottom sheet so sheet dynamic framing stays authoritative
  if (sheetOpen && !isRightDockedSheet) {
    return null;
  }

  const nextTopSafe = Math.ceil(cardBottom + 8);
  const safeDockTop = toFiniteNumberOrNull(dockTop) ?? 780;
  const compassTop = compassStageOpen ? toFiniteNumberOrNull(compassStageRect?.top) : null;
  if (compassTop !== null && compassTop > nextTopSafe + 80) {
    const lowerLimit = Math.min(safeDockTop, compassTop);
    const bottomEdgePx = Math.max(nextTopSafe + 124, Math.floor(lowerLimit - 8));
    return { topSafePx: nextTopSafe, bottomEdgePx };
  }

  const bottomEdgePx = Math.max(Math.ceil(cardBottom + 140), Math.floor(safeDockTop - 8));
  return { topSafePx: nextTopSafe, bottomEdgePx };
}

/**
 * Pure detector for WebKit / iOS Safari / WKWebView autoplay restriction errors
 * (`NotAllowedError` or user-gesture requirement messages).
 */
export function isWebKitAutoplayBlockedError(err) {
  if (!err) return false;
  const name = String(err.name || "").trim();
  if (name === "NotAllowedError") return true;
  const msg = String(err.message || "").toLowerCase();
  return (
    msg.includes("not allowed") ||
    msg.includes("user agent") ||
    msg.includes("user didn't interact") ||
    msg.includes("user gesture") ||
    msg.includes("autoplay")
  );
}

/**
 * Pure planner deciding whether starting the guided tour should begin with the
 * intentional "Welcome to Pathfindr" Pre-Flight sound-unlock beat (default for
 * Step 0 across auto-start, ?tour=1, Take the Tour, and Replay) or jump straight
 * to a specific step (e.g., resuming Step 3+ after casting a birth chart).
 */
export function resolveTourStartPlan({
  startStep = 0,
  skipPreflight = false,
  audioUnlocked = false,
} = {}) {
  const parsedStep = toFiniteNumberOrNull(startStep);
  const safeStep = parsedStep !== null ? Math.max(0, Math.floor(parsedStep)) : 0;
  if (safeStep > 0) {
    return {
      initialStage: "step",
      stepIndex: safeStep,
      requiresVoiceUnlock: false,
    };
  }
  if (skipPreflight && audioUnlocked) {
    return {
      initialStage: "step",
      stepIndex: 0,
      requiresVoiceUnlock: false,
    };
  }
  return {
    initialStage: "preflight",
    stepIndex: 0,
    requiresVoiceUnlock: true,
  };
}

// ===========================================================================
// 3. BESPOKE INLINE COPPERPLATE SVG EMBELLISHMENTS (Zero OS Emojis)
// ===========================================================================

function svgPrivacyShieldCrest() {
  return `<svg class="ob-shield-svg" viewBox="0 0 24 26" width="20" height="22" aria-hidden="true" focusable="false">
    <path d="M12 1.6 L21 5.1 L21 12.2 C21 18.1 17.1 22.3 12 24.4 C6.9 22.3 3 18.1 3 12.2 L3 5.1 Z" fill="currentColor" fill-opacity="0.10" stroke="currentColor" stroke-width="1.18" stroke-linejoin="round"/>
    <path d="M12 4.1 L18.5 6.7 L18.5 12.1 C18.5 16.5 15.6 19.7 12 21.4 C8.4 19.7 5.5 16.5 5.5 12.1 L5.5 6.7 Z" fill="none" stroke="currentColor" stroke-width="0.65" opacity="0.52"/>
    <rect x="9.1" y="11.8" width="5.8" height="4.8" rx="0.8" fill="none" stroke="currentColor" stroke-width="1.1"/>
    <path d="M10.2 11.8 V9.9 A1.8 1.8 0 0 1 13.8 9.9 V11.8" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round"/>
    <circle cx="12" cy="14.1" r="0.85" fill="currentColor"/>
  </svg>`;
}

function svgRisingHorizonCrest() {
  return `<svg class="ob-triad-svg ob-triad-svg--rising" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
    <line x1="2.6" y1="16.4" x2="21.4" y2="16.4" stroke="currentColor" stroke-width="1.15" stroke-linecap="round"/>
    <path d="M6.4 16.4 A5.6 5.6 0 0 1 17.6 16.4" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="1.15"/>
    <line x1="12" y1="12.2" x2="12" y2="4.2" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
    <polyline points="8.6,7.4 12,3.8 15.4,7.4" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="12" cy="16.4" r="1.15" fill="currentColor"/>
  </svg>`;
}

function svgAstrolabeMedallion() {
  return `<svg class="ob-crest-svg" viewBox="0 0 36 36" width="32" height="32" aria-hidden="true" focusable="false">
    <circle cx="18" cy="18" r="15.2" fill="none" stroke="currentColor" stroke-width="0.9" opacity="0.62"/>
    <circle cx="18" cy="18" r="11.6" fill="none" stroke="currentColor" stroke-width="1.1" opacity="0.92"/>
    <circle cx="18" cy="18" r="5.4" fill="currentColor" fill-opacity="0.10" stroke="currentColor" stroke-width="0.85" opacity="0.72"/>
    <line x1="18" y1="1.2" x2="18" y2="6.6" stroke="currentColor" stroke-width="1.05" stroke-linecap="round"/>
    <line x1="18" y1="29.4" x2="18" y2="34.8" stroke="currentColor" stroke-width="1.05" stroke-linecap="round"/>
    <line x1="1.2" y1="18" x2="6.6" y2="18" stroke="currentColor" stroke-width="1.05" stroke-linecap="round"/>
    <line x1="29.4" y1="18" x2="34.8" y2="18" stroke="currentColor" stroke-width="1.05" stroke-linecap="round"/>
    <path d="M18 11.4 Q18.65 17.35 24.6 18 Q18.65 18.65 18 24.6 Q17.35 18.65 11.4 18 Q17.35 17.35 18 11.4 Z" fill="currentColor"/>
  </svg>`;
}

function svgPillarGlyph(kind) {
  switch (kind) {
    case "birth":
      return `<svg viewBox="0 0 22 22" width="18" height="18" aria-hidden="true" focusable="false">
        <circle cx="11" cy="11" r="8.4" fill="none" stroke="currentColor" stroke-width="1.1" opacity="0.78"/>
        <circle cx="11" cy="11" r="4.6" fill="none" stroke="currentColor" stroke-width="0.85" opacity="0.62"/>
        <line x1="11" y1="1.5" x2="11" y2="5.2" stroke="currentColor" stroke-width="1.1" stroke-linecap="round"/>
        <line x1="11" y1="16.8" x2="11" y2="20.5" stroke="currentColor" stroke-width="1.1" stroke-linecap="round"/>
        <line x1="1.5" y1="11" x2="5.2" y2="11" stroke="currentColor" stroke-width="1.1" stroke-linecap="round"/>
        <line x1="16.8" y1="11" x2="20.5" y2="11" stroke="currentColor" stroke-width="1.1" stroke-linecap="round"/>
        <circle cx="11" cy="11" r="1.5" fill="currentColor"/>
      </svg>`;
    case "reading":
      return `<svg viewBox="0 0 22 22" width="18" height="18" aria-hidden="true" focusable="false">
        <polygon points="11,2.6 18.6,15.8 3.4,15.8" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linejoin="round"/>
        <circle cx="11" cy="11.6" r="2.2" fill="currentColor" fill-opacity="0.24" stroke="currentColor" stroke-width="1"/>
        <line x1="11" y1="2.6" x2="11" y2="9.4" stroke="currentColor" stroke-width="0.85" opacity="0.72"/>
      </svg>`;
    case "timeline":
      return `<svg viewBox="0 0 22 22" width="18" height="18" aria-hidden="true" focusable="false">
        <line x1="5" y1="3" x2="17" y2="3" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
        <line x1="5" y1="19" x2="17" y2="19" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
        <path d="M6.5 3 C6.5 8 11 9.5 11 11 C11 12.5 6.5 14 6.5 19" fill="none" stroke="currentColor" stroke-width="1.05"/>
        <path d="M15.5 3 C15.5 8 11 9.5 11 11 C11 12.5 15.5 14 15.5 19" fill="none" stroke="currentColor" stroke-width="1.05"/>
        <circle cx="11" cy="11" r="1.15" fill="currentColor"/>
      </svg>`;
    case "compass":
      return `<svg viewBox="0 0 22 22" width="18" height="18" aria-hidden="true" focusable="false">
        <circle cx="11" cy="4.2" r="1.9" fill="none" stroke="currentColor" stroke-width="1.15"/>
        <line x1="9.9" y1="5.9" x2="4.8" y2="18.6" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
        <line x1="12.1" y1="5.9" x2="17.2" y2="18.6" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
        <path d="M6.4 13.2 A6.6 6.6 0 0 0 15.6 13.2" fill="none" stroke="currentColor" stroke-width="1.05" stroke-linecap="round"/>
      </svg>`;
    case "plates":
      return `<svg viewBox="0 0 22 22" width="18" height="18" aria-hidden="true" focusable="false">
        <rect x="4" y="2.5" width="14" height="17" fill="none" stroke="currentColor" stroke-width="1.15"/>
        <rect x="6.5" y="5" width="9" height="12" fill="none" stroke="currentColor" stroke-width="0.7" opacity="0.68"/>
        <circle cx="11" cy="10.2" r="2.8" fill="none" stroke="currentColor" stroke-width="0.95"/>
        <path d="M11 8.1 L11.6 9.6 L13.1 10.2 L11.6 10.8 L11 12.3 L10.4 10.8 L8.9 10.2 L10.4 9.6 Z" fill="currentColor"/>
      </svg>`;
    case "guide":
    default:
      return svgUiGlyph("guide", { size: 17 });
  }
}

function svgCloseCross() {
  return `<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
    <line x1="3.2" y1="3.2" x2="12.8" y2="12.8" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>
    <line x1="12.8" y1="3.2" x2="3.2" y2="12.8" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>
  </svg>`;
}

function svgSkySightReticle() {
  return `<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" focusable="false">
    <circle cx="8" cy="8" r="5.0" fill="none" stroke="currentColor" stroke-width="1.15"/>
    <circle cx="8" cy="8" r="1.4" fill="currentColor"/>
    <line x1="8" y1="1.2" x2="8" y2="3.6" stroke="currentColor" stroke-width="1.1"/>
    <line x1="8" y1="12.4" x2="8" y2="14.8" stroke="currentColor" stroke-width="1.1"/>
    <line x1="1.2" y1="8" x2="3.6" y2="8" stroke="currentColor" stroke-width="1.1"/>
    <line x1="12.4" y1="8" x2="14.8" y2="8" stroke="currentColor" stroke-width="1.1"/>
  </svg>`;
}

function svgPrintFrameIcon() {
  return `<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" focusable="false">
    <rect x="2.2" y="1.6" width="11.6" height="12.8" fill="none" stroke="currentColor" stroke-width="1.05"/>
    <rect x="4.2" y="3.6" width="7.6" height="8.8" fill="none" stroke="currentColor" stroke-width="0.65" opacity="0.75"/>
    <circle cx="8" cy="7.4" r="2.1" fill="none" stroke="currentColor" stroke-width="0.85"/>
  </svg>`;
}

function svgKeepsakeDrawerIcon() {
  return `<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" focusable="false">
    <path d="M3.2 2.4 H12.8 V13.8 L8 10.6 L3.2 13.8 Z" fill="none" stroke="currentColor" stroke-width="1.15" stroke-linejoin="round"/>
    <circle cx="8" cy="6.4" r="1.2" fill="currentColor"/>
  </svg>`;
}

function svgWelcomeConstellationCue() {
  return `<svg class="ob-welcome-constellation-svg" viewBox="0 0 160 32" width="144" height="28" aria-hidden="true" focusable="false">
    <g fill="none" stroke="currentColor" stroke-width="0.9" stroke-linecap="round" opacity="0.44">
      <path d="M16 20 L48 11 L82 18 L116 9 L144 17"/>
      <line x1="48" y1="11" x2="66" y2="25" opacity="0.55"/>
      <line x1="116" y1="9" x2="104" y2="24" opacity="0.55"/>
    </g>
    <g class="ob-constellation-stars" fill="currentColor">
      <circle class="ob-constellation-star ob-constellation-star--1" cx="16" cy="20" r="1.6"/>
      <circle class="ob-constellation-star ob-constellation-star--2" cx="48" cy="11" r="2.2"/>
      <circle class="ob-constellation-star ob-constellation-star--3" cx="66" cy="25" r="1.3"/>
      <circle class="ob-constellation-star ob-constellation-star--4" cx="82" cy="18" r="2.5"/>
      <circle class="ob-constellation-star ob-constellation-star--5" cx="104" cy="24" r="1.3"/>
      <circle class="ob-constellation-star ob-constellation-star--6" cx="116" cy="9" r="2.0"/>
      <circle class="ob-constellation-star ob-constellation-star--7" cx="144" cy="17" r="1.5"/>
    </g>
  </svg>`;
}

function svgTourPauseIcon() {
  return `<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" focusable="false">
    <rect x="4" y="2.8" width="2.7" height="10.4" rx="0.6" fill="currentColor"/>
    <rect x="9.3" y="2.8" width="2.7" height="10.4" rx="0.6" fill="currentColor"/>
  </svg>`;
}

function svgTourPlayIcon() {
  return `<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" focusable="false">
    <polygon points="4.2,2.6 13,8 4.2,13.4" fill="currentColor"/>
  </svg>`;
}

function svgTourAudioIcon(muted = false) {
  if (muted) {
    return `<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
      <path d="M2.6 6 H5.2 L8.8 3 V13 L5.2 10 H2.6 Z" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/>
      <line x1="11.1" y1="5.7" x2="14.3" y2="10.3" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
      <line x1="14.3" y1="5.7" x2="11.1" y2="10.3" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
    </svg>`;
  }
  return `<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
    <path d="M2.6 6 H5.2 L8.8 3 V13 L5.2 10 H2.6 Z" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M11.1 5.6 A3.3 3.3 0 0 1 11.1 10.4" fill="none" stroke="currentColor" stroke-width="1.15" stroke-linecap="round"/>
    <path d="M12.9 3.8 A5.8 5.8 0 0 1 12.9 12.2" fill="none" stroke="currentColor" stroke-width="1.05" stroke-linecap="round" opacity="0.72"/>
  </svg>`;
}

function svgTourCaptionIcon(expanded = false) {
  if (expanded) {
    return `<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" focusable="false">
      <polyline points="3.5,10 8,5.5 12.5,10" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`;
  }
  return `<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" focusable="false">
    <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.15"/>
    <circle cx="8" cy="5.2" r="0.85" fill="currentColor"/>
    <line x1="8" y1="7.4" x2="8" y2="11.2" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
  </svg>`;
}

function svgDestGlyph(glyph) {
  switch (glyph) {
    case "reading":
      return `<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" focusable="false">
        <path d="M4.2 2.4 H12.4 A1.2 1.2 0 0 1 13.6 3.6 V11.4 A1.8 1.8 0 0 1 11.8 13.2 H3.8 A1.4 1.4 0 0 1 2.4 11.8 V4.2 A1.8 1.8 0 0 1 4.2 2.4 Z" fill="none" stroke="currentColor" stroke-width="1.15"/>
        <line x1="5.4" y1="6.1" x2="10.6" y2="6.1" stroke="currentColor" stroke-width="1.05" stroke-linecap="round"/>
        <line x1="5.4" y1="9.1" x2="9.4" y2="9.1" stroke="currentColor" stroke-width="1.05" stroke-linecap="round"/>
      </svg>`;
    case "chart":
      return `<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" focusable="false">
        <circle cx="8" cy="8" r="5.8" fill="none" stroke="currentColor" stroke-width="1.15"/>
        <circle cx="8" cy="8" r="2.6" fill="none" stroke="currentColor" stroke-width="0.9"/>
        <line x1="8" y1="2.2" x2="8" y2="5.4" stroke="currentColor" stroke-width="1"/>
        <line x1="8" y1="10.6" x2="8" y2="13.8" stroke="currentColor" stroke-width="1"/>
      </svg>`;
    case "ephemeris":
      return `<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" focusable="false">
        <rect x="2.2" y="2.8" width="11.6" height="10.4" rx="0.8" fill="none" stroke="currentColor" stroke-width="1.15"/>
        <line x1="2.2" y1="6.2" x2="13.8" y2="6.2" stroke="currentColor" stroke-width="0.95"/>
        <line x1="6.2" y1="6.2" x2="6.2" y2="13.2" stroke="currentColor" stroke-width="0.95"/>
      </svg>`;
    case "time":
      return `<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" focusable="false">
        <circle cx="8" cy="8" r="5.8" fill="none" stroke="currentColor" stroke-width="1.15"/>
        <polyline points="8,4.6 8,8.2 10.6,9.8" fill="none" stroke="currentColor" stroke-width="1.15" stroke-linecap="round"/>
      </svg>`;
    case "compass":
      return `<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" focusable="false">
        <circle cx="8" cy="3.1" r="1.5" fill="none" stroke="currentColor" stroke-width="1.15"/>
        <line x1="7.2" y1="4.5" x2="3.5" y2="13.6" stroke="currentColor" stroke-width="1.15" stroke-linecap="round"/>
        <line x1="8.8" y1="4.5" x2="12.5" y2="13.6" stroke="currentColor" stroke-width="1.15" stroke-linecap="round"/>
        <path d="M4.8 9.6 A4.6 4.6 0 0 0 11.2 9.6" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round"/>
      </svg>`;
    case "journal":
      return `<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" focusable="false">
        <rect x="2.4" y="3.2" width="11.2" height="10.4" rx="0.9" fill="none" stroke="currentColor" stroke-width="1.15"/>
        <line x1="2.4" y1="6.4" x2="13.6" y2="6.4" stroke="currentColor" stroke-width="1"/>
        <line x1="5.4" y1="1.8" x2="5.4" y2="4.2" stroke="currentColor" stroke-width="1.1" stroke-linecap="round"/>
        <line x1="10.6" y1="1.8" x2="10.6" y2="4.2" stroke="currentColor" stroke-width="1.1" stroke-linecap="round"/>
      </svg>`;
    default:
      return "";
  }
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatCoordsLabel(loc) {
  const lat = toFiniteNumberOrNull(loc?.latDeg);
  const lon = toFiniteNumberOrNull(loc?.lonDeg);
  if (lat === null || lon === null) return "";
  const latS = `${Math.abs(lat).toFixed(2)}\u00b0${lat >= 0 ? "N" : "S"}`;
  const lonS = `${Math.abs(lon).toFixed(2)}\u00b0${lon >= 0 ? "E" : "W"}`;
  return `${latS} ${lonS}${loc.tzLabel ? ` \u00b7 ${loc.tzLabel}` : ""}`;
}

// ===========================================================================
// 4. MAIN CONTROLLER: `createOnboardingTourController(options)`
// ===========================================================================

export function createOnboardingTourController(options = {}) {
  const {
    onApplyBirthProfile = null,
    onClearLocalBirthProfile = null,
    getActiveBirthProfile = null,
    getSavedCharts = null,
    getMaxSavedCharts = null,
    onRequestAddChart = null,
    onSaveNewChart = null,
    onSelectSavedChart = null,
    onDeleteSavedChart = null,
    isUserSignedIn = null,
    onModalClosedCleanly = null,
    getNatalSummary = null,
    getDefaultLocation = null,
    getHostUiState = null,
    onEnterExplorer = null,
    onSelectDesktopView = null,
    onOpenMobileDock = null,
    onCloseMobileDock = null,
    onSelectOutlookRange = null,
    onSetSkyMode = null,
    onSelectPreset = null,
    onSetSkyVeil = null,
    onSetAppView = null,
    onTogglePlay = null,
    onToggleCompass = null,
    onDemoTopAspect = null,
    onLaunchSkySight = null,
    onOpenPrintStudio = null,
    onLaunchLedaGuide = null,
    onLaunchSampleGuide = null,
    onOpenPersonalizedLedaPreview = null,
    onSnapTourScript = null,
    onOpenDesktopPanel = null,
    onSetMobileDockExpanded = null,
    onOpenReadingPanel = null,
    onDemoCompass = null,
    getCompassDemoTargets = null,
    onOpenOrbitalView = null,
    onOpenViewMenu = null,
    onCloseViewMenu = null,
    onToggleViewLayer = null,
    onPreviewThemes = null,
    onRestoreTheme = null,
    onDemoTarotCamera = null,
    onRestoreSkyView = null,
    onDemoZoomSpinReset = null,
    onTourMapFrame = null,
    onOpenSavedMoments = null,
    onOpenCalendarJournal = null,
    onCleanupTourDemos = null,
    onTourClose = null,
    soundEngine = null,
    isNativeIOSFn = isNativeIOS,
    isMobileViewport = () =>
      typeof window !== "undefined" && typeof window.matchMedia === "function"
        ? window.matchMedia("(max-width: 1039px)").matches
        : false,
    storage = undefined,
    rootEl = null,
  } = options;

  let mounted = false;
  let destroyed = false;
  let activePhase = null; // null | "welcome" | "birth" | "sample-choice" | "tour"

  // Bind shared Front-Page <-> In-App Tarot Card parity sync once per page lifecycle
  if (typeof document !== "undefined") {
    initSharedTarotCardSync(document.getElementById("tarot-intro-overlay"));
  }
  let currentStepIndex = 0;
  let replayTourAfterBirth = true;
  let resumeTourAtStepIndex = null;
  let launchPersonalGuideAfterBirth = false;
  let birthModalMode = "first"; // "first" | "edit" | "add"
  let editingChartId = null;
  let openedFromWelcome = false;
  let samplePillDismissedSession = false;
  let selectedLocation = null;
  let locationPicker = null;
  let eraseConfirmPending = false;
  let isSubmittingBirth = false;
  let lastFocusedBeforeOpen = null;
  let settleTimers = [];
  let demoTimers = [];
  let stepDemoToken = 0;
  let tourAutoStartedPlay = false;
  let tourOpenedViewMenu = false;
  let tourPreviewedThemes = false;
  let tourPreDemoPresetId = null;
  let tourPreDemoVeil = null;
  let tourActivatedViewDemo = false;
  let lastTourMapFrame = null;
  let rafRepositionId = 0;

  // Dissolving 2-phase choreography state ("preflight" | "welcome-playing" | "intro" | "choreo")
  let tourStage = "intro"; // "preflight" | "welcome-playing" | "intro" | "choreo"
  let tourPreflightState = "idle"; // "idle" | "prompt" | "playing" | "done"
  let tourPreflightReason = "initial"; // "initial" | "autoplay-blocked" | "network-error"
  let welcomeAudioCompleted = false;
  let tourUserPinnedCaption = false;
  let tourChoreoDone = false;
  let tourAudioEnded = false;
  let tourPointerDownInside = false;
  const clearTourPointerDown = () => {
    if (!tourPointerDownInside) return;
    tourPointerDownInside = false;
  };
  const handleTourVisibilityPause = () => {
    if (typeof document !== "undefined" && (document.hidden || document.visibilityState === "hidden")) {
      if (activePhase === "tour" && tourStage !== "preflight" && !tourPaused) {
        tourPaused = true;
        pauseChoreoQueue();
        pauseTourAudio({ keepPosition: true });
        syncTourVoiceUi();
      } else if (activePhase === "welcome" && (tourAudioPlaying || tourAudioLoading)) {
        pauseTourAudio({ keepPosition: true });
        syncTourVoiceUi();
      }
    }
  };
  let activeSpotTarget = null; // { kind: "el", el, isOrb } | { kind: "point", clientX, clientY, radius } | null
  let activeSecondaryTarget = null; // { kind: "el", el } | { kind: "point", clientX, clientY, radius } | null
  let activeGestureCue = null; // { kind: "tap"|"drag-vertical"|"drag-horizontal"|"scroll-vertical", label, target } | null

  // Pausable choreography queue (freezes exact remaining ms on Pause, resumes seamlessly!)
  let choreoRunToken = 0;
  let choreoPaused = false;
  let choreoQueue = [];
  let choreoTimerId = null;
  let choreoNextDeadline = 0;
  let choreoNextRemainingMs = 0;
  let choreoPendingBeat = null;

  // Leda voiced onboarding audio + auto-advance state
  let tourAudioEl = null;
  let tourAudioPrimed = false;
  let tourAudioPriming = false;
  let tourVoiceEnabled = true;
  let tourAudioPlaying = false;
  let tourAudioLoading = false;
  let tourAudioBlocked = false;
  let pendingAudioHref = "";
  let tourPaused = false;
  let tourAutoAdvanceTimer = null;
  let tourUserInteractedStep = false;
  let tourAudioToken = 0;
  const prefetchedAudioUrls = new Set();
  const SILENT_WAV_DATA_URI = "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

  function resolveAudioHref(url) {
    if (!url) return "";
    const baseHref = typeof document !== "undefined" && document.baseURI
      ? document.baseURI
      : (typeof window !== "undefined" && window.location ? window.location.href : "");
    try {
      return baseHref ? new URL(url, baseHref).href : String(url);
    } catch {
      return String(url);
    }
  }

  function safeResetAudioTime(audioEl) {
    if (!audioEl) return;
    // On iOS WKWebView, assigning currentTime = 0 before loadedmetadata (readyState === 0) throws InvalidStateError!
    if ((Number(audioEl.readyState) || 0) >= 1) {
      try {
        audioEl.currentTime = 0;
      } catch {
        // Ignore transient seek refusal on mobile WebKit
      }
    }
  }

  function safeSetAudioVolume(audioEl, vol) {
    if (!audioEl) return;
    try {
      audioEl.volume = vol;
    } catch {
      // iOS WebKit exposes volume as read-only (1.0); ignore silently.
    }
  }

  // DOM handles
  let samplePillEl = null;
  let modalBackdropEl = null;
  let modalCardEl = null;
  let welcomeViewEl = null;
  let welcomeLocationEl = null;
  let welcomeVoiceBarEl = null;
  let welcomeVoiceStatusEl = null;
  let welcomeVoiceToggleBtnEl = null;
  let birthViewEl = null;
  let birthBackWelcomeBtnEl = null;
  let birthHeadingEl = null;
  let birthKickerEl = null;
  let birthChartsStripEl = null;
  let sampleChoiceViewEl = null;
  let birthFormEl = null;
  let firstNameInputEl = null;
  let dateInputEl = null;
  let timeInputEl = null;
  let timeUnknownInputEl = null;
  let timeUnknownNoteEl = null;
  let placeInputEl = null;
  let placeResultsEl = null;
  let placeMetaEl = null;
  let formErrorEl = null;
  let eraseDataBtnEl = null;
  let submitBtnEl = null;

  let tourRootEl = null;
  let tourMaskCutoutEl = null;
  let tourChoreoLayerEl = null;
  let tourLeaderSvgEl = null;
  let tourLeaderPathEl = null;
  let tourLeaderPipEl = null;
  let tourSpotlightRingEl = null;
  let tourSecondaryRingEl = null;
  let tourGestureCueEl = null;
  let tourCardEl = null;
  let tourPreflightEl = null;
  let tourPreflightVoiceRowEl = null;
  let tourPreflightVoiceStatusEl = null;
  let tourPreflightBodyEl = null;
  let tourPreflightHintEl = null;
  let tourPreflightPromptActionsEl = null;
  let tourPreflightPlayingActionsEl = null;
  let tourPreflightVoiceBtnEl = null;
  let tourPreflightQuietBtnEl = null;
  let tourPreflightPauseBtnEl = null;
  let tourPreflightSkipWelcomeBtnEl = null;
  let tourPreflightExitBtnEl = null;
  let tourUnlockBannerEl = null;
  let tourIntroBodyEl = null;
  let tourStepCounterEl = null;
  let tourDotsEl = null;
  let tourVoiceBarEl = null;
  let tourVoiceStatusEl = null;
  let tourVoicePauseBtnEl = null;
  let tourVoiceReplayBtnEl = null;
  let tourVoiceToggleBtnEl = null;
  let tourCaptionToggleBtnEl = null;
  let tourCloseBtnEl = null;
  let tourAutoBarEl = null;
  let tourKickerEl = null;
  let tourTitleEl = null;
  let tourTriadEl = null;
  let tourBodyEl = null;
  let tourInteractiveEl = null;
  let tourMetaTipEl = null;
  let tourLedaPreviewBtnEl = null;
  let tourBackBtnEl = null;
  let tourNextBtnEl = null;
  let tourLedaLaunchBtnEl = null;
  let tourRailStepEl = null;
  let tourRailPauseBtnEl = null;
  let tourRailAudioBtnEl = null;
  let tourRailCaptionBtnEl = null;
  let tourRailNextBtnEl = null;
  let tourRailCloseBtnEl = null;

  const maskUid = `ob-tour-mask-${Math.random().toString(36).slice(2, 9)}`;

  function getHostEl() {
    if (rootEl) return rootEl;
    if (typeof document !== "undefined" && document.body) return document.body;
    return null;
  }

  function clearSettleTimers() {
    for (const id of settleTimers) clearTimeout(id);
    settleTimers = [];
    if (rafRepositionId && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(rafRepositionId);
      rafRepositionId = 0;
    }
  }

  function clearDemoTimers() {
    stepDemoToken++;
    choreoRunToken++;
    if (choreoTimerId) {
      clearTimeout(choreoTimerId);
      choreoTimerId = null;
    }
    choreoQueue = [];
    choreoPendingBeat = null;
    choreoNextDeadline = 0;
    choreoNextRemainingMs = 0;
    choreoPaused = false;
    for (const id of demoTimers) clearTimeout(id);
    demoTimers = [];
  }

  function pumpChoreoQueue(token) {
    if (token !== choreoRunToken || choreoPaused || activePhase !== "tour") return;
    if (!choreoQueue.length) {
      tourChoreoDone = true;
      if (tourAudioEnded && !tourPaused && tourVoiceEnabled && !tourUserInteractedStep) {
        scheduleVoiceAutoAdvance();
      }
      return;
    }
    const next = choreoQueue.shift();
    choreoPendingBeat = next;
    const waitMs = Math.max(0, Number(next.waitMs) || 0);
    choreoNextRemainingMs = waitMs;
    choreoNextDeadline = Date.now() + waitMs;
    choreoTimerId = setTimeout(() => {
      choreoTimerId = null;
      choreoPendingBeat = null;
      choreoNextDeadline = 0;
      choreoNextRemainingMs = 0;
      if (token !== choreoRunToken || choreoPaused || activePhase !== "tour") return;
      try {
        next.run?.();
      } catch {
        // Non-fatal beat guard
      }
      pumpChoreoQueue(token);
    }, waitMs);
  }

  function runChoreoBeats(beats) {
    clearDemoTimers();
    tourChoreoDone = false;
    const token = choreoRunToken;
    choreoPaused = Boolean(tourPaused);
    choreoQueue = Array.isArray(beats) ? beats.map((b) => ({ waitMs: Math.max(0, Number(b.waitMs) || 0), run: b.run })) : [];
    if (!choreoPaused) {
      pumpChoreoQueue(token);
    }
  }

  function pauseChoreoQueue() {
    if (choreoPaused) return;
    choreoPaused = true;
    if (choreoTimerId) {
      clearTimeout(choreoTimerId);
      choreoTimerId = null;
    }
    if (choreoPendingBeat) {
      choreoNextRemainingMs = Math.max(40, choreoNextDeadline - Date.now());
      choreoQueue.unshift({ waitMs: choreoNextRemainingMs, run: choreoPendingBeat.run });
      choreoPendingBeat = null;
    }
  }

  function resumeChoreoQueue() {
    if (!choreoPaused) return;
    choreoPaused = false;
    if (activePhase !== "tour") return;
    pumpChoreoQueue(choreoRunToken);
  }

  // -------------------------------------------------------------------------
  // Leda Studio Voice Player for Onboarding Stops (Autoplay-Safe + Zero Leak)
  // -------------------------------------------------------------------------

  function clearAutoAdvanceTimer() {
    if (tourAutoAdvanceTimer) {
      clearTimeout(tourAutoAdvanceTimer);
      tourAutoAdvanceTimer = null;
    }
    if (tourAutoBarEl) {
      tourAutoBarEl.classList.remove("is-running");
    }
  }

  function scheduleVoiceAutoAdvance() {
    clearAutoAdvanceTimer();
    if (activePhase !== "tour" || tourPaused || !tourVoiceEnabled || tourUserInteractedStep) return;
    if (!tourChoreoDone) return;
    const steps = getActiveTourSteps();
    const step = steps[currentStepIndex];
    if (!step || step.isFinal || currentStepIndex >= steps.length - 1) return;
    if (typeof document !== "undefined" && (document.hidden || document.visibilityState === "hidden")) return;

    const advanceToken = tourAudioToken;
    const stepSnapshot = currentStepIndex;
    if (tourAutoBarEl) {
      tourAutoBarEl.classList.remove("is-running");
      void tourAutoBarEl.offsetWidth;
      tourAutoBarEl.classList.add("is-running");
    }
    tourAutoAdvanceTimer = setTimeout(() => {
      tourAutoAdvanceTimer = null;
      if (tourAutoBarEl) tourAutoBarEl.classList.remove("is-running");
      if (
        activePhase === "tour" &&
        !tourPaused &&
        !tourUserInteractedStep &&
        tourChoreoDone &&
        tourAudioToken === advanceToken &&
        currentStepIndex === stepSnapshot &&
        currentStepIndex < getActiveTourSteps().length - 1
      ) {
        goToTourStep(currentStepIndex + 1);
      }
    }, 2200);
  }

  function ensureTourAudio() {
    if (tourAudioEl || typeof Audio === "undefined") return tourAudioEl;
    tourAudioEl = new Audio();
    tourAudioEl.preload = "auto";
    tourAudioEl.playsInline = true;
    try {
      tourAudioEl.setAttribute?.("playsinline", "");
      tourAudioEl.setAttribute?.("webkit-playsinline", "");
    } catch {
      // Non-fatal
    }
    let audioLoadWatchdog = null;
    const clearAudioLoadWatchdog = () => {
      if (audioLoadWatchdog) {
        clearTimeout(audioLoadWatchdog);
        audioLoadWatchdog = null;
      }
    };
    const armAudioLoadWatchdog = () => {
      clearAudioLoadWatchdog();
      audioLoadWatchdog = setTimeout(() => {
        audioLoadWatchdog = null;
        if (tourAudioLoading && !tourAudioPlaying) {
          tourAudioLoading = false;
          pendingAudioHref = "";
          syncTourVoiceUi();
        }
      }, 10000);
    };
    tourAudioEl.addEventListener("loadstart", () => {
      if (
        tourAudioEl &&
        !tourAudioEl.paused &&
        !tourPaused &&
        tourVoiceEnabled &&
        tourAudioEl.src !== SILENT_WAV_DATA_URI &&
        (!pendingAudioHref || tourAudioEl.currentSrc === pendingAudioHref || tourAudioEl.src === pendingAudioHref)
      ) {
        tourAudioLoading = true;
        armAudioLoadWatchdog();
        syncTourVoiceUi();
      }
    });
    tourAudioEl.addEventListener("waiting", () => {
      if (
        tourAudioEl &&
        !tourPaused &&
        tourVoiceEnabled &&
        tourAudioEl.src !== SILENT_WAV_DATA_URI &&
        (!pendingAudioHref || tourAudioEl.currentSrc === pendingAudioHref || tourAudioEl.src === pendingAudioHref)
      ) {
        tourAudioLoading = true;
        armAudioLoadWatchdog();
        syncTourVoiceUi();
      }
    });
    tourAudioEl.addEventListener("canplay", () => {
      if (tourAudioLoading && tourAudioEl && !tourAudioEl.paused) {
        clearAudioLoadWatchdog();
        tourAudioLoading = false;
        syncTourVoiceUi();
      }
    });
    tourAudioEl.addEventListener("playing", () => {
      clearAudioLoadWatchdog();
      tourAudioLoading = false;
      tourAudioPlaying = true;
      tourAudioBlocked = false;
      syncTourVoiceUi();
    });
    tourAudioEl.addEventListener("pause", () => {
      // Ignore queued `pause` events when element already resumed or when playAudioClipUrl swaps clips
      if (!tourAudioEl || !tourAudioEl.paused) return;
      if (tourAudioLoading && pendingAudioHref) return;
      clearAudioLoadWatchdog();
      tourAudioPlaying = false;
      tourAudioLoading = false;
      syncTourVoiceUi();
    });
    for (const ev of ["suspend", "abort", "emptied"]) {
      tourAudioEl.addEventListener(ev, () => {
        if (!tourAudioLoading || !tourAudioEl) return;
        const curSrc = tourAudioEl.currentSrc || tourAudioEl.src || "";
        // Ignore transient `emptied` during clip swap and `suspend` while initial cold fetch is still buffering
        if (ev === "emptied" && pendingAudioHref && (!curSrc || curSrc === pendingAudioHref)) return;
        if (ev === "suspend" && pendingAudioHref && tourAudioEl.readyState === 0) return;
        if (tourAudioEl.paused || tourAudioEl.readyState >= 3) {
          clearAudioLoadWatchdog();
          tourAudioLoading = false;
          if (tourAudioEl.paused && tourAudioEl.readyState < 3) {
            pendingAudioHref = "";
          }
          syncTourVoiceUi();
        }
      });
    }
    tourAudioEl.addEventListener("ended", () => {
      clearAudioLoadWatchdog();
      tourAudioLoading = false;
      tourAudioPlaying = false;
      pendingAudioHref = "";
      if (activePhase === "tour" && tourStage === "welcome-playing") {
        welcomeAudioCompleted = true;
        tourPreflightState = "done";
        syncTourVoiceUi();
        if (!tourPaused && tourVoiceEnabled) {
          goToTourStep(0);
        }
        return;
      }
      tourAudioEnded = true;
      syncTourVoiceUi();
      if (activePhase === "tour" && (tourStage === "intro" || tourStage === "choreo")) {
        scheduleVoiceAutoAdvance();
      }
    });
    tourAudioEl.addEventListener("error", () => {
      // Ignore silent WKWebView priming WAV or late error events from a superseded clip
      const curSrc = tourAudioEl?.currentSrc || tourAudioEl?.src || "";
      if (curSrc === SILENT_WAV_DATA_URI) return;
      if (pendingAudioHref && curSrc && curSrc !== pendingAudioHref) return;
      clearAudioLoadWatchdog();
      tourAudioLoading = false;
      tourAudioPlaying = false;
      tourAudioBlocked = true;
      pendingAudioHref = "";
      clearAutoAdvanceTimer();
      if (activePhase === "tour" && tourStage === "welcome-playing") {
        tourPreflightReason = "network-error";
        if (tourPreflightHintEl) {
          tourPreflightHintEl.textContent = "Leda\u2019s intro audio couldn\u2019t load right now. Tap Next to begin Step 1, or Continue Quietly.";
          tourPreflightHintEl.hidden = false;
        }
      }
      syncTourVoiceUi();
    });
    tourAudioEl.addEventListener("stalled", () => {
      if (tourAudioEl && !tourAudioEl.paused && tourAudioEl.readyState < 3 && tourAudioEl.src !== SILENT_WAV_DATA_URI) {
        tourAudioLoading = true;
        armAudioLoadWatchdog();
        syncTourVoiceUi();
      }
    });
    return tourAudioEl;
  }

  function getActiveTourSteps() {
    return getBasicIntroSteps(Boolean(isMobileViewport()));
  }

  function getActiveTourTotalSec(steps) {
    return (Array.isArray(steps) ? steps : []).reduce((sum, s) => sum + (Number(s?.estSec) || 10), 0);
  }

  /**
   * Synchronously primes WebKit Web Audio + speechSynthesis (and optionally the
   * shared `<audio>` element ONLY when not about to start a real clip directly)
   * inside a direct user tap/click gesture.
   */
  function unlockTourAudio({ primeElement = true } = {}) {
    unlockWebKitAudioSync({ soundEngine, primeSpeech: true });
    if (!primeElement) return;
    const a = ensureTourAudio();
    if (!a) return;
    // Never clobber a real narration clip or double-prime in the same tap gesture!
    if (tourAudioPrimed || tourAudioPriming || tourAudioPlaying || tourAudioLoading || pendingAudioHref) return;
    tourAudioPriming = true;
    const primeToken = ++tourAudioToken;
    try {
      a.muted = true;
      safeSetAudioVolume(a, 0);
      a.src = SILENT_WAV_DATA_URI;
      const p = a.play();
      if (p && typeof p.then === "function") {
        p.then(() => {
          tourAudioPriming = false;
          tourAudioPrimed = true;
          if (primeToken !== tourAudioToken) return;
          a.pause();
          safeResetAudioTime(a);
          a.muted = false;
          safeSetAudioVolume(a, 1.0);
        }).catch(() => {
          tourAudioPriming = false;
          if (primeToken !== tourAudioToken) return;
          a.muted = false;
          safeSetAudioVolume(a, 1.0);
        });
      } else {
        tourAudioPriming = false;
        tourAudioPrimed = true;
        a.pause();
        a.muted = false;
        safeSetAudioVolume(a, 1.0);
      }
    } catch {
      tourAudioPriming = false;
      a.muted = false;
      safeSetAudioVolume(a, 1.0);
    }
  }

  function pauseTourAudio({ keepPosition = true } = {}) {
    clearAutoAdvanceTimer();
    tourAudioToken++;
    tourAudioLoading = false;
    tourAudioPlaying = false;
    pendingAudioHref = "";
    if (tourAudioEl) {
      try {
        tourAudioEl.pause();
        if (!keepPosition) safeResetAudioTime(tourAudioEl);
      } catch {
        // Non-fatal
      }
    }
    syncTourVoiceUi();
  }

  function stopTourAudio() {
    clearAutoAdvanceTimer();
    tourAudioToken++;
    tourAudioLoading = false;
    tourAudioPlaying = false;
    tourAudioBlocked = false;
    pendingAudioHref = "";
    if (tourAudioEl) {
      try {
        tourAudioEl.pause();
        safeResetAudioTime(tourAudioEl);
      } catch {
        // Non-fatal
      }
    }
    syncTourVoiceUi();
  }

  function toggleWelcomeBeatPause() {
    if (activePhase !== "tour" || tourStage !== "welcome-playing") return;
    if (tourPaused) {
      tourPaused = false;
      unlockWebKitAudioSync({ soundEngine, primeSpeech: true });
      const a = ensureTourAudio();
      const targetHref = resolveAudioHref(WELCOME_INTRO_AUDIO_URL);
      const curSrc = a?.currentSrc || a?.src || "";
      const sameClip = Boolean(a && targetHref && curSrc === targetHref);
      const hasMore =
        sameClip &&
        (Number(a.readyState) || 0) >= 1 &&
        Number.isFinite(a.duration) &&
        a.duration > 0 &&
        a.currentTime > 0.15 &&
        a.currentTime < a.duration - 0.25;
      if (hasMore) {
        const token = ++tourAudioToken;
        tourAudioLoading = true;
        tourAudioBlocked = false;
        pendingAudioHref = targetHref;
        a.muted = false;
        safeSetAudioVolume(a, 1.0);
        syncTourVoiceUi();
        const p = a.play();
        if (p && typeof p.then === "function") {
          p.then(() => {
            if (token !== tourAudioToken) return;
            if (activePhase !== "tour" || tourStage !== "welcome-playing" || tourPaused) {
              a.pause();
              tourAudioLoading = false;
              tourAudioPlaying = false;
              pendingAudioHref = "";
              syncTourVoiceUi();
              return;
            }
            tourAudioPrimed = true;
            tourAudioLoading = false;
            tourAudioPlaying = true;
            tourAudioBlocked = false;
            pendingAudioHref = "";
            syncTourVoiceUi();
          }).catch((err) => {
            if (token !== tourAudioToken) return;
            tourAudioLoading = false;
            tourAudioPlaying = false;
            tourAudioBlocked = true;
            pendingAudioHref = "";
            if (isWebKitAutoplayBlockedError(err)) {
              enterTourPreflight({ reason: "autoplay-blocked" });
            } else {
              syncTourVoiceUi();
            }
          });
        } else {
          tourAudioLoading = false;
          tourAudioPlaying = !a.paused;
          syncTourVoiceUi();
        }
      } else {
        playWelcomeBeatAudio({ force: true });
      }
      syncTourVoiceUi();
      return;
    }

    tourPaused = true;
    pauseTourAudio({ keepPosition: true });
    syncTourVoiceUi();
  }

  function toggleTourPause() {
    if (activePhase === "tour" && tourStage === "welcome-playing") {
      toggleWelcomeBeatPause();
      return;
    }
    const step = getActiveTourSteps()[currentStepIndex];
    if (!step) return;
    if (tourPaused) {
      tourPaused = false;
      tourUserInteractedStep = false;
      resumeChoreoQueue();
      if (tourVoiceEnabled && step.audioUrl && !tourAudioEnded) {
        const a = ensureTourAudio();
        const targetHref = resolveAudioHref(step.audioUrl);
        const curSrc = a?.currentSrc || a?.src || "";
        const sameClip = Boolean(a && targetHref && curSrc === targetHref);
        const hasMore = sameClip && (Number(a.readyState) || 0) >= 1 && Number.isFinite(a.duration) && a.duration > 0 && a.currentTime > 0.2 && a.currentTime < a.duration - 0.35;
        if (hasMore) {
          const token = ++tourAudioToken;
          tourAudioLoading = true;
          tourAudioBlocked = false;
          pendingAudioHref = targetHref;
          a.muted = false;
          safeSetAudioVolume(a, 1.0);
          syncTourVoiceUi();
          const p = a.play();
          if (p && typeof p.then === "function") {
            p.then(() => {
              // If a newer step/action superseded this token, DO NOT call a.pause() on the shared <audio> element!
              if (token !== tourAudioToken) return;
              if (activePhase !== "tour" || tourPaused) {
                a.pause();
                tourAudioLoading = false;
                tourAudioPlaying = false;
                pendingAudioHref = "";
                syncTourVoiceUi();
                return;
              }
              tourAudioLoading = false;
              tourAudioPlaying = true;
              tourAudioBlocked = false;
              syncTourVoiceUi();
            }).catch(() => {
              if (token !== tourAudioToken) return;
              tourAudioLoading = false;
              tourAudioPlaying = false;
              tourAudioBlocked = true;
              pendingAudioHref = "";
              syncTourVoiceUi();
            });
          } else {
            tourAudioLoading = false;
            tourAudioPlaying = !a.paused;
            syncTourVoiceUi();
          }
        } else {
          playTourStepAudio(step, { force: true });
        }
      } else if (tourChoreoDone && tourAudioEnded && tourVoiceEnabled) {
        scheduleVoiceAutoAdvance();
      }
      syncTourVoiceUi();
      return;
    }

    tourPaused = true;
    pauseChoreoQueue();
    pauseTourAudio({ keepPosition: true });
    syncTourVoiceUi();
  }

  function prefetchNextTourAudio(stepIdx) {
    const nextStep = getActiveTourSteps()[stepIdx + 1];
    const url = nextStep?.audioUrl;
    if (!url || prefetchedAudioUrls.has(url) || typeof fetch !== "function") return;
    prefetchedAudioUrls.add(url);
    try {
      fetch(url, { cache: "force-cache" }).catch(() => {});
    } catch {
      // Ignore offline prefetch
    }
  }

  function syncTourVoiceUi() {
    if (welcomeVoiceBarEl && welcomeVoiceStatusEl && welcomeVoiceToggleBtnEl) {
      const welcomeActive = activePhase === "welcome";
      welcomeVoiceBarEl.classList.toggle("is-speaking", Boolean(welcomeActive && tourAudioPlaying && tourVoiceEnabled));
      welcomeVoiceBarEl.classList.toggle("is-loading", Boolean(welcomeActive && tourAudioLoading && tourVoiceEnabled));
      welcomeVoiceBarEl.classList.toggle("is-muted", !tourVoiceEnabled);
      welcomeVoiceBarEl.classList.toggle("is-blocked", Boolean(welcomeActive && tourAudioBlocked && tourVoiceEnabled));
      welcomeVoiceToggleBtnEl.setAttribute("aria-busy", String(Boolean(welcomeActive && tourAudioLoading && tourVoiceEnabled)));
      if (!tourVoiceEnabled) {
        welcomeVoiceStatusEl.textContent = "Leda \u00b7 Muted";
        welcomeVoiceToggleBtnEl.textContent = "Listen";
        welcomeVoiceToggleBtnEl.setAttribute("aria-pressed", "false");
      } else if (welcomeActive && tourAudioLoading) {
        welcomeVoiceStatusEl.textContent = "Leda \u00b7 Loading\u2026";
        welcomeVoiceToggleBtnEl.textContent = "Mute";
        welcomeVoiceToggleBtnEl.setAttribute("aria-pressed", "true");
      } else if (welcomeActive && tourAudioBlocked) {
        welcomeVoiceStatusEl.textContent = "Leda";
        welcomeVoiceToggleBtnEl.textContent = "Tap to Listen";
        welcomeVoiceToggleBtnEl.setAttribute("aria-pressed", "false");
      } else if (welcomeActive && tourAudioPlaying) {
        welcomeVoiceStatusEl.textContent = "Leda \u00b7 Speaking";
        welcomeVoiceToggleBtnEl.textContent = "Mute";
        welcomeVoiceToggleBtnEl.setAttribute("aria-pressed", "true");
      } else {
        welcomeVoiceStatusEl.textContent = "Leda";
        welcomeVoiceToggleBtnEl.textContent = "Replay";
        welcomeVoiceToggleBtnEl.setAttribute("aria-pressed", "true");
      }
    }

    if (tourPreflightEl && tourPreflightVoiceRowEl && tourPreflightVoiceStatusEl) {
      const isPreflight = activePhase === "tour" && tourStage === "preflight";
      const isWelcomePlaying = activePhase === "tour" && tourStage === "welcome-playing";
      tourPreflightVoiceRowEl.hidden = !isWelcomePlaying;
      tourPreflightVoiceRowEl.classList.toggle("is-speaking", Boolean(isWelcomePlaying && tourAudioPlaying && tourVoiceEnabled && !tourPaused));
      tourPreflightVoiceRowEl.classList.toggle("is-loading", Boolean(isWelcomePlaying && tourAudioLoading && tourVoiceEnabled && !tourPaused));
      tourPreflightVoiceRowEl.classList.toggle("is-paused", Boolean(isWelcomePlaying && tourPaused));
      if (isWelcomePlaying) {
        if (tourPaused) {
          tourPreflightVoiceStatusEl.textContent = "Leda \u00b7 Paused";
        } else if (tourAudioLoading) {
          tourPreflightVoiceStatusEl.textContent = "Leda \u00b7 Starting\u2026";
        } else if (tourAudioPlaying) {
          tourPreflightVoiceStatusEl.textContent = "Leda \u00b7 Speaking";
        } else {
          tourPreflightVoiceStatusEl.textContent = "Leda";
        }
      }
      if (tourPreflightPromptActionsEl) {
        tourPreflightPromptActionsEl.hidden = !isPreflight;
      }
      if (tourPreflightPlayingActionsEl) {
        tourPreflightPlayingActionsEl.hidden = !isWelcomePlaying;
      }
      if (tourPreflightPauseBtnEl) {
        tourPreflightPauseBtnEl.innerHTML = `${tourPaused ? svgTourPlayIcon() : svgTourPauseIcon()}<span>${tourPaused ? "Resume" : "Pause"}</span>`;
        tourPreflightPauseBtnEl.setAttribute("aria-pressed", String(Boolean(tourPaused)));
      }
    }

    if (tourUnlockBannerEl) {
      const showInlineUnlock = Boolean(
        activePhase === "tour" &&
        (tourStage === "intro" || tourStage === "choreo") &&
        tourVoiceEnabled &&
        tourAudioBlocked
      );
      tourUnlockBannerEl.hidden = !showInlineUnlock;
    }

    if (!tourVoiceBarEl || !tourVoiceStatusEl || !tourVoiceToggleBtnEl) return;
    if (tourRootEl) {
      tourRootEl.classList.toggle("is-choreo-paused", Boolean(activePhase === "tour" && tourPaused));
    }
    if (typeof document !== "undefined" && document.body) {
      document.body.classList.toggle("is-onboarding-tour-paused", Boolean(activePhase === "tour" && tourPaused));
    }
    tourVoiceBarEl.classList.toggle("is-speaking", Boolean(activePhase === "tour" && tourAudioPlaying && tourVoiceEnabled && !tourPaused));
    tourVoiceBarEl.classList.toggle("is-loading", Boolean(activePhase === "tour" && tourAudioLoading && tourVoiceEnabled && !tourPaused));
    tourVoiceBarEl.classList.toggle("is-muted", !tourVoiceEnabled);
    tourVoiceBarEl.classList.toggle("is-paused", Boolean(tourPaused));
    tourVoiceBarEl.classList.toggle("is-blocked", Boolean(activePhase === "tour" && tourAudioBlocked && tourVoiceEnabled));
    tourVoiceToggleBtnEl.setAttribute("aria-busy", String(Boolean(activePhase === "tour" && tourAudioLoading && tourVoiceEnabled && !tourPaused)));

    if (tourVoicePauseBtnEl) {
      tourVoicePauseBtnEl.innerHTML = `${tourPaused ? svgTourPlayIcon() : svgTourPauseIcon()}<span>${tourPaused ? "Resume" : "Pause"}</span>`;
      tourVoicePauseBtnEl.setAttribute("aria-pressed", String(Boolean(tourPaused)));
      tourVoicePauseBtnEl.hidden = false;
    }
    if (tourRailPauseBtnEl) {
      tourRailPauseBtnEl.innerHTML = `${tourPaused ? svgTourPlayIcon() : svgTourPauseIcon()}<span class="ob-rail-micro">${tourPaused ? "Play" : "Pause"}</span>`;
      tourRailPauseBtnEl.setAttribute("aria-pressed", String(Boolean(tourPaused)));
      tourRailPauseBtnEl.setAttribute("aria-label", tourPaused ? "Resume walkthrough" : "Pause walkthrough");
    }

    const audioBtnLabel = !tourVoiceEnabled
      ? "Unmute"
      : (tourAudioBlocked ? "Listen" : "Mute");
    const audioMutedVisual = !tourVoiceEnabled || tourAudioBlocked;

    if (tourRailAudioBtnEl) {
      tourRailAudioBtnEl.innerHTML = `${svgTourAudioIcon(audioMutedVisual)}<span class="ob-rail-micro">${audioBtnLabel}</span>`;
      tourRailAudioBtnEl.setAttribute("aria-pressed", String(Boolean(tourVoiceEnabled && !tourAudioBlocked)));
      tourRailAudioBtnEl.setAttribute("aria-label", audioBtnLabel === "Listen" ? "Tap to listen to Leda" : `${audioBtnLabel} Leda voice`);
      tourRailAudioBtnEl.classList.toggle("is-attention", Boolean(tourAudioBlocked && tourVoiceEnabled));
      tourRailAudioBtnEl.setAttribute("aria-busy", String(Boolean(activePhase === "tour" && tourAudioLoading && tourVoiceEnabled && !tourPaused)));
    }

    if (tourCaptionToggleBtnEl) {
      const isExpanded = tourStage === "intro";
      tourCaptionToggleBtnEl.innerHTML = `${svgTourCaptionIcon(isExpanded)}<span>${isExpanded ? "Hide" : "Read"}</span>`;
      tourCaptionToggleBtnEl.setAttribute("aria-expanded", String(isExpanded));
    }
    if (tourRailCaptionBtnEl) {
      const isExpanded = tourStage === "intro";
      tourRailCaptionBtnEl.innerHTML = `${svgTourCaptionIcon(isExpanded)}<span class="ob-rail-micro">${isExpanded ? "Hide" : "Read"}</span>`;
      tourRailCaptionBtnEl.setAttribute("aria-expanded", String(isExpanded));
      tourRailCaptionBtnEl.setAttribute("aria-label", isExpanded ? "Hide step note" : "Read step note");
    }

    if (!tourVoiceEnabled) {
      tourVoiceStatusEl.textContent = "Leda \u00b7 Muted";
      tourVoiceToggleBtnEl.textContent = "Unmute";
      tourVoiceToggleBtnEl.setAttribute("aria-pressed", "false");
    } else if (tourPaused) {
      tourVoiceStatusEl.textContent = "Leda \u00b7 Paused";
      tourVoiceToggleBtnEl.textContent = "Mute";
      tourVoiceToggleBtnEl.setAttribute("aria-pressed", "true");
    } else if (tourAudioLoading) {
      tourVoiceStatusEl.textContent = "Leda \u00b7 Loading\u2026";
      tourVoiceToggleBtnEl.textContent = "Mute";
      tourVoiceToggleBtnEl.setAttribute("aria-pressed", "true");
    } else if (tourAudioBlocked) {
      tourVoiceStatusEl.textContent = "Leda";
      tourVoiceToggleBtnEl.textContent = "Listen";
      tourVoiceToggleBtnEl.setAttribute("aria-pressed", "false");
    } else if (tourAudioPlaying) {
      tourVoiceStatusEl.textContent = "Leda \u00b7 Speaking";
      tourVoiceToggleBtnEl.textContent = "Mute";
      tourVoiceToggleBtnEl.setAttribute("aria-pressed", "true");
    } else {
      tourVoiceStatusEl.textContent = "Leda";
      tourVoiceToggleBtnEl.textContent = "Mute";
      tourVoiceToggleBtnEl.setAttribute("aria-pressed", "true");
    }
  }

  function playAudioClipUrl(url, { expectedPhase = "tour", force = false, restart = false, onSuccess = null } = {}) {
    if (!url) {
      stopTourAudio();
      return;
    }
    if (!tourVoiceEnabled && !force) {
      stopTourAudio();
      return;
    }
    if (typeof document !== "undefined" && (document.hidden || document.visibilityState === "hidden")) {
      pauseTourAudio({ keepPosition: true });
      return;
    }
    if (force) {
      tourVoiceEnabled = true;
      tourPaused = false;
    }

    const a = ensureTourAudio();
    if (!a) return;
    const targetHref = resolveAudioHref(url);

    // Prevent duplicate rapid taps on the same loading clip from canceling the active WKWebView request!
    if (!restart && tourAudioLoading && pendingAudioHref === targetHref && activePhase === expectedPhase && !tourPaused) {
      return;
    }

    clearAutoAdvanceTimer();
    const token = ++tourAudioToken;
    tourAudioBlocked = false;
    tourAudioPlaying = false;
    tourAudioLoading = true;
    pendingAudioHref = targetHref;

    try {
      const sameSrc = (a.currentSrc || a.src) === targetHref;
      if (!sameSrc) {
        a.pause();
        a.src = targetHref;
      } else {
        a.pause();
        safeResetAudioTime(a);
      }
      a.muted = false;
      safeSetAudioVolume(a, 1.0);
      syncTourVoiceUi();
      const playPromise = a.play();
      if (playPromise && typeof playPromise.then === "function") {
        playPromise
          .then(() => {
            // If a newer step/action superseded this token, DO NOT call a.pause() on the shared <audio> element!
            if (token !== tourAudioToken) return;
            if (
              activePhase !== expectedPhase ||
              tourPaused ||
              (typeof document !== "undefined" && (document.hidden || document.visibilityState === "hidden"))
            ) {
              a.pause();
              tourAudioLoading = false;
              tourAudioPlaying = false;
              pendingAudioHref = "";
              syncTourVoiceUi();
              return;
            }
            tourAudioPrimed = true;
            tourAudioLoading = false;
            tourAudioPlaying = true;
            tourAudioBlocked = false;
            pendingAudioHref = "";
            syncTourVoiceUi();
            onSuccess?.();
          })
          .catch((err) => {
            if (token !== tourAudioToken) return;
            tourAudioLoading = false;
            tourAudioPlaying = false;
            tourAudioBlocked = true;
            pendingAudioHref = "";
            clearAutoAdvanceTimer();
            const blockedByWebKit = isWebKitAutoplayBlockedError(err);
            if (activePhase === "tour" && expectedPhase === "tour") {
              if (tourStage === "welcome-playing") {
                if (blockedByWebKit) {
                  // Never silently skip the opening if WebKit rejected playback!
                  enterTourPreflight({ reason: "autoplay-blocked" });
                  return;
                }
                tourPreflightReason = "network-error";
                if (tourPreflightHintEl) {
                  tourPreflightHintEl.textContent = "Leda\u2019s intro audio couldn\u2019t load right now. Tap Next to begin Step 1, or Continue Quietly.";
                  tourPreflightHintEl.hidden = false;
                }
              } else if (blockedByWebKit && currentStepIndex === 0 && !tourAudioPrimed) {
                // Zero step skipping: halt Step 1 choreography and present the clean tap-to-unlock Welcome prompt
                clearDemoTimers();
                clearChoreoVisuals();
                enterTourPreflight({ reason: "autoplay-blocked" });
                return;
              } else if (blockedByWebKit) {
                // Mid-tour audio interruption on iOS: pause choreography and keep caption visible with 1-tap unlock
                pauseChoreoQueue();
                tourUserPinnedCaption = true;
                if (tourStage === "choreo") {
                  setTourStage("intro");
                }
              }
            }
            syncTourVoiceUi();
          });
      } else {
        tourAudioLoading = false;
        tourAudioPlaying = !a.paused;
        syncTourVoiceUi();
      }
    } catch {
      tourAudioLoading = false;
      tourAudioPlaying = false;
      tourAudioBlocked = true;
      pendingAudioHref = "";
      syncTourVoiceUi();
    }
    syncTourVoiceUi();
  }

  function playWelcomeAudio({ force = false } = {}) {
    playAudioClipUrl(WELCOME_INTRO_AUDIO_URL, {
      expectedPhase: "welcome",
      force,
      onSuccess: () => {
        prefetchNextTourAudio(-1);
      },
    });
  }

  /**
   * Synchronously starts Leda's "Welcome to Pathfindr" narration inside the
   * user's direct click/tap gesture on "Begin with Leda's Voice", then advances
   * cleanly to Step 1 ONLY once the welcome clip completes (never skipping).
   */
  function playWelcomeBeatAudio({ force = true } = {}) {
    tourPreflightState = "playing";
    tourPreflightReason = "initial";
    tourPaused = false;
    tourVoiceEnabled = true;
    tourAudioBlocked = false;
    tourAudioEnded = false;
    if (tourPreflightBodyEl) {
      tourPreflightBodyEl.textContent = "Leda is introducing Pathfindr\u2026 Step 1 begins as soon as she finishes, or tap Next anytime.";
    }
    if (tourPreflightHintEl) {
      tourPreflightHintEl.textContent = "";
      tourPreflightHintEl.hidden = true;
    }
    setTourStage("welcome-playing");
    playAudioClipUrl(WELCOME_INTRO_AUDIO_URL, {
      expectedPhase: "tour",
      force,
      restart: true,
      onSuccess: () => {
        prefetchNextTourAudio(-1);
      },
    });
  }

  function enterTourPreflight({ reason = "initial" } = {}) {
    clearSettleTimers();
    clearAutoAdvanceTimer();
    clearDemoTimers();
    clearChoreoVisuals();
    stopTourAudio();
    currentStepIndex = 0;
    tourPaused = false;
    tourUserInteractedStep = false;
    tourUserPinnedCaption = false;
    tourAudioEnded = false;
    tourChoreoDone = false;
    tourPreflightState = "prompt";
    tourPreflightReason = reason;
    if (tourPreflightBodyEl) {
      tourPreflightBodyEl.textContent =
        "Hear Leda\u2019s quick 7-step sky guide with live voice narration, or follow along quietly at your own pace.";
    }
    if (tourPreflightHintEl) {
      if (reason === "autoplay-blocked") {
        tourPreflightHintEl.textContent =
          "Tap \u201CBegin with Leda\u2019s Voice\u201D so your browser unlocks audio for the opening welcome.";
        tourPreflightHintEl.hidden = false;
      } else {
        tourPreflightHintEl.textContent = "";
        tourPreflightHintEl.hidden = true;
      }
    }
    setTourStage("preflight");
    applySpotlightAndPosition();
    settleTimers.push(setTimeout(() => applySpotlightAndPosition(), 120));
  }

  function playTourStepAudio(step, { force = false } = {}) {
    if (!step?.audioUrl) {
      if (tourVoiceBarEl) tourVoiceBarEl.hidden = true;
      stopTourAudio();
      return;
    }
    if (tourVoiceBarEl) tourVoiceBarEl.hidden = false;
    if (tourPaused && !force) {
      syncTourVoiceUi();
      return;
    }
    playAudioClipUrl(step.audioUrl, {
      expectedPhase: "tour",
      force,
      onSuccess: () => {
        prefetchNextTourAudio(currentStepIndex);
      },
    });
  }

  function readHostUiState() {
    if (typeof getHostUiState === "function") {
      try {
        return getHostUiState() || {};
      } catch {
        return {};
      }
    }
    return {};
  }

  function isUsingSampleProfile() {
    const saved = loadLocalBirthProfile(storage);
    if (saved && !saved.isSample) return false;
    const summary = typeof getNatalSummary === "function" ? getNatalSummary() : null;
    if (summary && summary.isSample === false) return false;
    const state = loadOnboardingState(storage);
    if (state && state.mode === "sample") return true;
    return !saved || Boolean(saved.isSample);
  }

  function getFallbackLocationProfile(dateStr = "1995-06-15", timeStr = "12:00:00") {
    const hostLoc = typeof getDefaultLocation === "function" ? getDefaultLocation() : null;
    const hostLat = toFiniteNumberOrNull(hostLoc?.latDeg);
    const hostLon = toFiniteNumberOrNull(hostLoc?.lonDeg);
    const useHost = Boolean(hostLoc && typeof hostLoc === "object" && hostLat !== null && hostLon !== null);
    const base = useHost ? hostLoc : FALLBACK_DEFAULT_LOCATION;
    const latDeg = useHost ? hostLat : FALLBACK_DEFAULT_LOCATION.latDeg;
    const lonDeg = useHost ? hostLon : FALLBACK_DEFAULT_LOCATION.lonDeg;
    const ianaTz = base.ianaTz || null;
    const tz = resolveTimezoneForDate(ianaTz, dateStr, lonDeg, timeStr);
    const label = String(base.label || base.locationName || FALLBACK_DEFAULT_LOCATION.label).trim();
    return {
      label,
      locationName: String(base.locationName || label).trim().toUpperCase(),
      titleLocation: String(base.titleLocation || label.split(",")[0] || "SKY").trim().toUpperCase().slice(0, 26),
      latDeg,
      lonDeg,
      ianaTz,
      tzOffsetStr: tz.tzOffsetStr,
      tzLabel: tz.tzLabel,
    };
  }

  function getLiveObserverLocationLabel() {
    const loc = getFallbackLocationProfile();
    const raw = String(loc.label || loc.locationName || FALLBACK_DEFAULT_LOCATION.label).trim();
    if (!raw) return FALLBACK_DEFAULT_LOCATION.label;
    if (raw === raw.toUpperCase() && raw.length > 3) {
      return raw
        .toLowerCase()
        .replace(/(^|[\s,/-])([a-z])/g, (m, sep, ch) => `${sep}${ch.toUpperCase()}`);
    }
    return raw;
  }

  function syncWelcomeLocationCopy() {
    if (!welcomeLocationEl) return;
    welcomeLocationEl.textContent = getLiveObserverLocationLabel();
  }

  // -------------------------------------------------------------------------
  // DOM Creation (Lazy Mount + Idempotent)
  // -------------------------------------------------------------------------

  function renderWelcomePillarsHtml() {
    return WELCOME_FEATURE_PILLARS.map(
      (p) => `
      <div class="ob-feature-tile" data-pillar="${escapeHtml(p.id)}">
        <div class="ob-feature-icon" aria-hidden="true">${svgPillarGlyph(p.icon)}</div>
        <div class="ob-feature-text">
          <div class="ob-feature-name">${escapeHtml(p.title)}</div>
          <p class="ob-feature-desc">${escapeHtml(p.desc)}</p>
        </div>
      </div>`
    ).join("");
  }

  function ensureMounted() {
    if (mounted || destroyed) return;
    const host = getHostEl();
    if (!host || typeof document === "undefined") return;

    // 1. Subtle Sample Chart Reminder Pill
    samplePillEl = document.createElement("div");
    samplePillEl.id = "ob-sample-pill";
    samplePillEl.className = "ob-sample-pill";
    samplePillEl.hidden = true;
    samplePillEl.setAttribute("role", "status");
    samplePillEl.setAttribute("aria-live", "polite");
    samplePillEl.innerHTML = `
      <button type="button" class="ob-sample-pill-trigger">
        <span class="ob-sample-pill-star" aria-hidden="true">&#x2726;</span>
        <span class="ob-sample-pill-text">Sample Chart &middot; Enter Your Birthdate</span>
      </button>
      <button type="button" class="ob-sample-pill-dismiss" aria-label="Dismiss sample chart reminder" title="Dismiss reminder">
        ${svgCloseCross()}
      </button>
    `;

    samplePillEl.querySelector(".ob-sample-pill-trigger").addEventListener("click", () => {
      openBirthSetup({ replayTour: true, prefillSaved: true, startAtWelcome: false });
    });
    samplePillEl.querySelector(".ob-sample-pill-dismiss").addEventListener("click", () => {
      samplePillDismissedSession = true;
      syncSampleBanner();
    });

    // 2. Phase A — Conversational Welcome + Calm Editorial Birth Entry Modal
    modalBackdropEl = document.createElement("div");
    modalBackdropEl.id = "ob-birth-modal";
    modalBackdropEl.className = "ob-modal-backdrop";
    modalBackdropEl.hidden = true;
    modalBackdropEl.innerHTML = `
      <section class="ob-modal-card ob-modal-card--archival" role="dialog" aria-modal="true" aria-labelledby="ob-modal-heading">
        ${renderTarotCardFrameSvg({ width: 520, height: 680, strokeOpacity: 0.14, inset: 8, className: "ob-archival-frame-svg" })}
        <button type="button" class="ob-modal-close" aria-label="Close onboarding" title="Close">
          ${svgCloseCross()}
        </button>

        <div class="ob-modal-scroll">
        <!-- View 0: Box-Free Floating Leda Welcome Cut-In -->
        <div class="ob-modal-view ob-modal-view--welcome" data-ob-view="welcome" hidden>
          <header class="ob-modal-head ob-modal-head--welcome">
            <div class="ob-welcome-constellation-cue" aria-hidden="true">${svgWelcomeConstellationCue()}</div>
            <div class="ob-welcome-voice-bar" aria-live="polite">
              <span class="ob-tour-voice-left">
                <span class="ob-leda-waves" aria-hidden="true"><i></i><i></i><i></i></span>
                <span class="ob-welcome-voice-status">Leda</span>
              </span>
              <button type="button" class="ob-tour-voice-btn ob-welcome-voice-toggle" aria-pressed="true">Mute</button>
            </div>
            <h2 id="ob-welcome-heading" class="ob-modal-title ob-modal-title--welcome">Welcome to Pathfindr.</h2>
            <p class="ob-modal-sub ob-modal-sub--welcome">This is the live sky above <strong id="ob-welcome-location" class="ob-welcome-location">${escapeHtml(getLiveObserverLocationLabel())}</strong>. Take a quick 7-step tour, or jump straight in.</p>
          </header>

          <div class="ob-welcome-actions">
            <button type="button" id="ob-welcome-sample-tour" class="ob-btn ob-btn--primary">
              <span>Take the tour</span>
              <span class="ob-btn-arrow" aria-hidden="true">&rarr;</span>
            </button>
            <button type="button" id="ob-welcome-skip" class="ob-btn ob-btn--secondary ob-btn--skip-prominent">
              <span>Explore now</span>
              <span class="ob-btn-arrow" aria-hidden="true">&rarr;</span>
            </button>
            <div class="ob-secondary-links">
              <button type="button" id="ob-welcome-inscribe" class="ob-link-btn">
                Cast my birth sky
              </button>
              <details class="ob-mobile-perm-note">
                <summary class="ob-mobile-perm-summary">Permissions</summary>
                <p class="ob-mobile-perm-body">Location pins your local horizon; motion sensors guide live Sky Sight.</p>
              </details>
            </div>
          </div>
        </div>

        <!-- View 1: Compact Engraved Birth Inscription & Chart Manager -->
        <div class="ob-modal-view ob-modal-view--birth" data-ob-view="birth">
          <header class="ob-modal-head ob-modal-head--birth">
            <span id="ob-birth-kicker" class="ob-kicker">ON-DEVICE &middot; PRIVATE</span>
            <h2 id="ob-modal-heading" class="ob-modal-title">Cast Your Birth Sky</h2>
          </header>

          <div id="ob-charts-strip" class="ob-charts-strip" hidden role="group" aria-label="Saved birth charts"></div>

          <hr class="archival-hairline archival-hairline--modal" aria-hidden="true" />

          <form class="ob-birth-form" novalidate>
            <div class="ob-field">
              <label class="ob-label" for="ob-first-name">Name <span class="ob-label-opt">(optional)</span></label>
              <input
                id="ob-first-name"
                class="ob-input"
                type="text"
                maxlength="40"
                autocomplete="given-name"
                placeholder="Your name or chart label (e.g. Maya)"
              />
            </div>

            <div class="ob-datetime-grid">
              <div class="ob-field">
                <label class="ob-label" for="ob-birth-date">Date of Birth</label>
                <input
                  id="ob-birth-date"
                  class="ob-input"
                  type="date"
                  min="1800-01-01"
                  max="2100-12-31"
                  autocomplete="bday"
                  required
                />
              </div>
              <div class="ob-field">
                <div class="ob-label-row">
                  <label class="ob-label" for="ob-birth-time">Birth Time <span class="ob-label-opt">(local)</span></label>
                  <label class="ob-checkbox-inline" for="ob-time-unknown">
                    <input id="ob-time-unknown" class="ob-checkbox-input" type="checkbox" />
                    <span class="ob-checkbox-box" aria-hidden="true"></span>
                    <span class="ob-checkbox-label">Unknown</span>
                  </label>
                </div>
                <input
                  id="ob-birth-time"
                  class="ob-input"
                  type="time"
                  step="60"
                  placeholder="12:00"
                />
              </div>
            </div>

            <p id="ob-time-unknown-note" class="ob-time-note" hidden>
              Cast at local noon. Rising Sign requires an exact birth minute.
            </p>

            <div class="ob-field ob-loc-field">
              <label class="ob-label" for="ob-birth-place">Birthplace <span class="ob-label-opt">(city, town, or lat, lon)</span></label>
              <div class="ob-loc-input-wrap">
                <input
                  id="ob-birth-place"
                  class="ob-input ob-input--place"
                  type="text"
                  inputmode="text"
                  autocomplete="off"
                  autocorrect="off"
                  spellcheck="false"
                  placeholder="Search city or town..."
                />
                <div id="ob-birth-place-results" class="ob-loc-results" hidden role="listbox" aria-label="Matching birthplaces"></div>
              </div>
              <div id="ob-birth-place-map" class="ob-loc-map-slot"></div>
              <div id="ob-birth-place-meta" class="ob-field-meta" aria-live="polite"></div>
            </div>

            <p id="ob-form-error" class="ob-form-error" role="alert" hidden></p>

            <div class="ob-form-actions">
              <button type="submit" id="ob-submit-birth" class="ob-btn ob-btn--primary">
                <span>Cast My Birth Sky</span>
                <span class="ob-btn-arrow" aria-hidden="true">&rarr;</span>
              </button>
              <div class="ob-secondary-links">
                <button type="button" id="ob-birth-back-welcome" class="ob-link-btn" hidden>
                  &larr; Back
                </button>
                <button type="button" id="ob-sample-escape" class="ob-link-btn">
                  Explore sample chart
                </button>
              </div>
              <p class="ob-privacy-line" role="note">Calculated 100% on this device &middot; never stored in a database.</p>
            </div>
          </form>
        </div>

        <!-- View 2: Sample Chart Tour Choice -->
        <div class="ob-modal-view ob-modal-view--sample" data-ob-view="sample-choice" hidden>
          <header class="ob-modal-head">
            <div class="ob-welcome-constellation-cue" aria-hidden="true">${svgWelcomeConstellationCue()}</div>
            <span class="ob-kicker">SAMPLE CHART PREVIEW</span>
            <h2 class="ob-modal-title">Would You Like a Quick Walkthrough?</h2>
            <p class="ob-modal-sub">We&#x2019;ll open the live sky with a sample chart so you can explore every instrument live and add your own birthdate whenever you like.</p>
          </header>

          <hr class="archival-hairline archival-hairline--modal" aria-hidden="true" />

          <div class="ob-sample-choice-actions">
            <button type="button" id="ob-sample-take-tour" class="ob-btn ob-btn--primary">
              <span>Show Me Around</span>
              <span class="ob-btn-arrow" aria-hidden="true">&rarr;</span>
            </button>
            <button type="button" id="ob-sample-jump-sky" class="ob-btn ob-btn--secondary">
              Just Explore Today&#x2019;s Sky
            </button>
            <button type="button" id="ob-sample-back-birth" class="ob-link-btn">
              &larr; Enter My Birth Details Instead
            </button>
          </div>
        </div>
        </div>
      </section>
    `;

    // 3. Phase B — Two-Phase Dissolving Leda Choreography Tour (Mobile Web, iOS & Desktop)
    tourRootEl = document.createElement("div");
    tourRootEl.id = "ob-app-tour";
    tourRootEl.className = "ob-tour-root";
    tourRootEl.hidden = true;
    tourRootEl.innerHTML = `
      <svg class="ob-tour-scrim-svg" aria-hidden="true" focusable="false">
        <defs>
          <mask id="${maskUid}">
            <rect x="0" y="0" width="100%" height="100%" fill="white"></rect>
            <rect class="ob-tour-mask-cutout" x="0" y="0" width="0" height="0" rx="10" ry="10" fill="black"></rect>
          </mask>
        </defs>
        <rect class="ob-tour-scrim-fill" x="0" y="0" width="100%" height="100%" mask="url(#${maskUid})"></rect>
      </svg>

      <div class="ob-choreo-layer" aria-hidden="true">
        <svg class="ob-leader-svg" aria-hidden="true" focusable="false">
          <path class="ob-leader-path" d=""></path>
          <circle class="ob-leader-pip" cx="0" cy="0" r="3.5"></circle>
        </svg>
        <div class="ob-spotlight-secondary" hidden></div>
        <div class="ob-spotlight-ring" hidden>
          <span class="ob-spot-tick ob-spot-tick--tl"></span>
          <span class="ob-spot-tick ob-spot-tick--tr"></span>
          <span class="ob-spot-tick ob-spot-tick--bl"></span>
          <span class="ob-spot-tick ob-spot-tick--br"></span>
        </div>
        <div class="ob-gesture-cue" hidden></div>
      </div>

      <aside class="ob-tour-card ob-tour-bar" data-tour-stage="intro" role="dialog" aria-modal="false" aria-labelledby="ob-tour-title" aria-live="polite">
        <!-- Slim Single-Row Always-Responsive Instrument Rail (stays visible when caption dissolves!) -->
        <div class="ob-tour-rail">
          <div class="ob-rail-lead">
            <span class="ob-leda-waves" aria-hidden="true"><i></i><i></i><i></i></span>
            <span class="ob-rail-step">1/7</span>
          </div>
          <div class="ob-rail-controls">
            <button type="button" class="ob-rail-btn ob-rail-pause" aria-pressed="false" aria-label="Pause walkthrough">${svgTourPauseIcon()}<span class="ob-rail-micro">Pause</span></button>
            <button type="button" class="ob-rail-btn ob-rail-audio" aria-pressed="true" aria-label="Mute Leda voice">${svgTourAudioIcon(false)}<span class="ob-rail-micro">Mute</span></button>
            <button type="button" class="ob-rail-btn ob-rail-caption" aria-expanded="true" aria-label="Hide step note">${svgTourCaptionIcon(true)}<span class="ob-rail-micro">Hide</span></button>
            <button type="button" class="ob-rail-btn ob-rail-next" aria-label="Next step"><span>Next</span></button>
            <button type="button" class="ob-rail-btn ob-rail-close" aria-label="Close tour">${svgCloseCross()}</button>
          </div>
        </div>

        <!-- Intentional Pre-Flight Welcome & WebKit Sound Unlock Beat -->
        <div class="ob-tour-preflight" data-tour-preflight-panel="true" hidden>
          <div class="ob-preflight-top">
            <span class="ob-preflight-kicker">LEDA &middot; GUIDED WALKTHROUGH</span>
            <button type="button" class="ob-preflight-exit" data-tour-preflight="exit" aria-label="Exit tour" title="Exit tour">
              <span>Exit</span>
              ${svgCloseCross()}
            </button>
          </div>
          <div class="ob-preflight-voice-row" hidden aria-live="polite">
            <span class="ob-leda-waves" aria-hidden="true"><i></i><i></i><i></i></span>
            <span class="ob-preflight-voice-status">Leda</span>
          </div>
          <h3 id="ob-preflight-title" class="ob-preflight-title">Welcome to Pathfindr</h3>
          <p class="ob-preflight-body">Hear Leda&#x2019;s quick 7-step sky guide with live voice narration, or follow along quietly at your own pace.</p>
          <p class="ob-preflight-hint" hidden role="status" aria-live="polite"></p>
          <div class="ob-preflight-actions ob-preflight-actions--prompt">
            <button type="button" class="ob-preflight-btn ob-preflight-btn--primary" data-tour-preflight="voice">
              ${svgTourAudioIcon(false)}
              <span>Begin with Leda&#x2019;s Voice</span>
            </button>
            <button type="button" class="ob-preflight-btn ob-preflight-btn--secondary" data-tour-preflight="quiet">
              <span>Continue Quietly</span>
            </button>
          </div>
          <div class="ob-preflight-actions ob-preflight-actions--playing" hidden>
            <button type="button" class="ob-preflight-btn ob-preflight-btn--secondary ob-preflight-pause" data-tour-preflight="pause" aria-pressed="false">
              ${svgTourPauseIcon()}
              <span>Pause</span>
            </button>
            <button type="button" class="ob-preflight-btn ob-preflight-btn--secondary" data-tour-preflight="quiet">
              <span>Continue Quietly</span>
            </button>
            <button type="button" class="ob-preflight-btn ob-preflight-btn--primary" data-tour-preflight="skip-welcome">
              <span>Next &rarr; Living Sky</span>
            </button>
          </div>
        </div>

        <!-- Dissolvable Intro Caption Sheet (dissolves smoothly into live choreography!) -->
        <div class="ob-tour-intro-body">
          <div class="ob-tour-unlock-banner" hidden role="status" aria-live="polite">
            <span class="ob-tour-unlock-copy">Audio paused by browser</span>
            <div class="ob-tour-unlock-actions">
              <button type="button" class="ob-tour-unlock-btn ob-tour-unlock-btn--primary" data-tour-unlock-voice="true">Enable Leda&#x2019;s Voice</button>
              <button type="button" class="ob-tour-unlock-btn" data-tour-unlock-quiet="true">Continue Quietly</button>
            </div>
          </div>
          <div class="ob-tour-top">
            <span class="ob-tour-step-counter">STEP 1 OF 7</span>
            <div class="ob-tour-dots ob-tour-segments" role="tablist" aria-label="Tour steps"></div>
            <button type="button" class="ob-tour-close" aria-label="Close walkthrough" title="Close tour">${svgCloseCross()}</button>
          </div>

          <div class="ob-tour-voice-bar" aria-live="polite">
            <div class="ob-tour-voice-left">
              <span class="ob-leda-waves" aria-hidden="true">
                <i></i><i></i><i></i>
              </span>
              <span class="ob-tour-voice-status">Leda</span>
            </div>
            <div class="ob-tour-voice-controls">
              <button type="button" class="ob-tour-voice-btn ob-tour-voice-pause" aria-pressed="false" title="Pause or resume Leda walkthrough">${svgTourPauseIcon()}<span>Pause</span></button>
              <button type="button" class="ob-tour-voice-btn ob-tour-voice-replay" title="Replay Leda narration for this step">Replay</button>
              <button type="button" class="ob-tour-voice-btn ob-tour-voice-toggle" aria-pressed="true" title="Mute or unmute Leda voice narration">Mute</button>
              <button type="button" class="ob-tour-voice-btn ob-tour-caption-toggle" aria-expanded="true" title="Hide text to watch live demo">${svgTourCaptionIcon(true)}<span>Hide</span></button>
            </div>
          </div>

          <span class="ob-tour-kicker" hidden></span>
          <h3 id="ob-tour-title" class="ob-tour-title">Today&#x2019;s Sky &amp; Birth Sky</h3>

          <div class="ob-tour-triad" hidden></div>

          <p class="ob-tour-body"></p>

          <div class="ob-tour-try-wrap" hidden></div>

          <p class="ob-tour-tip" hidden></p>

          <button type="button" class="ob-tour-leda-preview-link" hidden>
            ${svgUiGlyph("guide", { size: 13 })}
            <span>Preview Personalized Daily &amp; Monthly Briefings</span>
          </button>

          <div class="ob-tour-actions">
            <button type="button" class="ob-tour-btn ob-tour-btn--back">&larr; Back</button>
            <div class="ob-tour-actions-right">
              <button type="button" class="ob-tour-btn ob-tour-btn--secondary ob-tour-btn--leda" hidden>
                ${svgUiGlyph("guide", { size: 14 })}
                <span>Open Guide</span>
              </button>
              <button type="button" class="ob-tour-btn ob-tour-btn--primary ob-tour-btn--next">Next &rarr;</button>
            </div>
          </div>
        </div>

        <div class="ob-tour-auto-track" aria-hidden="true"><span class="ob-tour-auto-bar"></span></div>
      </aside>
    `;

    host.appendChild(samplePillEl);
    host.appendChild(modalBackdropEl);
    host.appendChild(tourRootEl);

    // Cache DOM refs
    modalCardEl = modalBackdropEl.querySelector(".ob-modal-card");
    welcomeViewEl = modalBackdropEl.querySelector('[data-ob-view="welcome"]');
    welcomeLocationEl = modalBackdropEl.querySelector("#ob-welcome-location");
    welcomeVoiceBarEl = modalBackdropEl.querySelector(".ob-welcome-voice-bar");
    welcomeVoiceStatusEl = modalBackdropEl.querySelector(".ob-welcome-voice-status");
    welcomeVoiceToggleBtnEl = modalBackdropEl.querySelector(".ob-welcome-voice-toggle");
    birthViewEl = modalBackdropEl.querySelector('[data-ob-view="birth"]');
    birthBackWelcomeBtnEl = modalBackdropEl.querySelector("#ob-birth-back-welcome");
    birthHeadingEl = modalBackdropEl.querySelector("#ob-modal-heading");
    birthKickerEl = modalBackdropEl.querySelector("#ob-birth-kicker");
    birthChartsStripEl = modalBackdropEl.querySelector("#ob-charts-strip");
    sampleChoiceViewEl = modalBackdropEl.querySelector('[data-ob-view="sample-choice"]');
    birthFormEl = modalBackdropEl.querySelector(".ob-birth-form");
    firstNameInputEl = modalBackdropEl.querySelector("#ob-first-name");
    dateInputEl = modalBackdropEl.querySelector("#ob-birth-date");
    timeInputEl = modalBackdropEl.querySelector("#ob-birth-time");
    attachCelestialDatePicker(dateInputEl, {
      minYear: 1920,
      maxYear: Math.max(2026, new Date().getUTCFullYear()),
      defaultDate: "1995-06-15",
      ariaLabel: "Date of birth sliders and direct selectors",
    });
    attachCelestialTimePicker(timeInputEl, {
      defaultTime: "12:00",
      compact: true,
      ariaLabel: "Birth time sliders and direct selectors",
    });
    timeUnknownInputEl = modalBackdropEl.querySelector("#ob-time-unknown");
    timeUnknownNoteEl = modalBackdropEl.querySelector("#ob-time-unknown-note");
    placeInputEl = modalBackdropEl.querySelector("#ob-birth-place");
    placeResultsEl = modalBackdropEl.querySelector("#ob-birth-place-results");
    placeMetaEl = modalBackdropEl.querySelector("#ob-birth-place-meta");
    formErrorEl = modalBackdropEl.querySelector("#ob-form-error");
    eraseDataBtnEl = modalBackdropEl.querySelector("#ob-erase-local");
    submitBtnEl = modalBackdropEl.querySelector("#ob-submit-birth");

    tourMaskCutoutEl = tourRootEl.querySelector(".ob-tour-mask-cutout");
    tourChoreoLayerEl = tourRootEl.querySelector(".ob-choreo-layer");
    tourLeaderSvgEl = tourRootEl.querySelector(".ob-leader-svg");
    tourLeaderPathEl = tourRootEl.querySelector(".ob-leader-path");
    tourLeaderPipEl = tourRootEl.querySelector(".ob-leader-pip");
    tourSpotlightRingEl = tourRootEl.querySelector(".ob-spotlight-ring");
    tourSecondaryRingEl = tourRootEl.querySelector(".ob-spotlight-secondary");
    tourGestureCueEl = tourRootEl.querySelector(".ob-gesture-cue");
    tourCardEl = tourRootEl.querySelector(".ob-tour-card");
    tourPreflightEl = tourRootEl.querySelector(".ob-tour-preflight");
    tourPreflightVoiceRowEl = tourRootEl.querySelector(".ob-preflight-voice-row");
    tourPreflightVoiceStatusEl = tourRootEl.querySelector(".ob-preflight-voice-status");
    tourPreflightBodyEl = tourRootEl.querySelector(".ob-preflight-body");
    tourPreflightHintEl = tourRootEl.querySelector(".ob-preflight-hint");
    tourPreflightPromptActionsEl = tourRootEl.querySelector(".ob-preflight-actions--prompt");
    tourPreflightPlayingActionsEl = tourRootEl.querySelector(".ob-preflight-actions--playing");
    tourPreflightVoiceBtnEl = tourRootEl.querySelector('[data-tour-preflight="voice"]');
    tourPreflightQuietBtnEl = tourRootEl.querySelector('.ob-preflight-actions--prompt [data-tour-preflight="quiet"]');
    tourPreflightPauseBtnEl = tourRootEl.querySelector('[data-tour-preflight="pause"]');
    tourPreflightSkipWelcomeBtnEl = tourRootEl.querySelector('[data-tour-preflight="skip-welcome"]');
    tourPreflightExitBtnEl = tourRootEl.querySelector('[data-tour-preflight="exit"]');
    tourUnlockBannerEl = tourRootEl.querySelector(".ob-tour-unlock-banner");
    tourIntroBodyEl = tourRootEl.querySelector(".ob-tour-intro-body");
    tourStepCounterEl = tourRootEl.querySelector(".ob-tour-step-counter");
    tourDotsEl = tourRootEl.querySelector(".ob-tour-dots");
    tourVoiceBarEl = tourRootEl.querySelector(".ob-tour-voice-bar");
    tourVoiceStatusEl = tourRootEl.querySelector(".ob-tour-voice-status");
    tourVoicePauseBtnEl = tourRootEl.querySelector(".ob-tour-voice-pause");
    tourVoiceReplayBtnEl = tourRootEl.querySelector(".ob-tour-voice-replay");
    tourVoiceToggleBtnEl = tourRootEl.querySelector(".ob-tour-voice-toggle");
    tourCaptionToggleBtnEl = tourRootEl.querySelector(".ob-tour-caption-toggle");
    tourCloseBtnEl = tourRootEl.querySelector(".ob-tour-close");
    tourAutoBarEl = tourRootEl.querySelector(".ob-tour-auto-bar");
    tourKickerEl = tourRootEl.querySelector(".ob-tour-kicker");
    tourTitleEl = tourRootEl.querySelector(".ob-tour-title");
    tourTriadEl = tourRootEl.querySelector(".ob-tour-triad");
    tourBodyEl = tourRootEl.querySelector(".ob-tour-body");
    tourInteractiveEl = tourRootEl.querySelector(".ob-tour-try-wrap");
    tourMetaTipEl = tourRootEl.querySelector(".ob-tour-tip");
    tourLedaPreviewBtnEl = tourRootEl.querySelector(".ob-tour-leda-preview-link");
    tourBackBtnEl = tourRootEl.querySelector(".ob-tour-btn--back");
    tourNextBtnEl = tourRootEl.querySelector(".ob-tour-btn--next");
    tourLedaLaunchBtnEl = tourRootEl.querySelector(".ob-tour-btn--leda");
    tourRailStepEl = tourRootEl.querySelector(".ob-rail-step");
    tourRailPauseBtnEl = tourRootEl.querySelector(".ob-rail-pause");
    tourRailAudioBtnEl = tourRootEl.querySelector(".ob-rail-audio");
    tourRailCaptionBtnEl = tourRootEl.querySelector(".ob-rail-caption");
    tourRailNextBtnEl = tourRootEl.querySelector(".ob-rail-next");
    tourRailCloseBtnEl = tourRootEl.querySelector(".ob-rail-close");

    // Wire worldwide location picker (with theme-matched vector world map pin cue)
    const placeMapSlotEl = modalBackdropEl.querySelector("#ob-birth-place-map");
    locationPicker = attachWorldLocationPicker({
      inputEl: placeInputEl,
      resultsEl: placeResultsEl,
      mapContainerEl: placeMapSlotEl,
      showMapCue: true,
      getDateStr: () => {
        const d = String(
          dateInputEl?.value ||
          dateInputEl?._cdpController?.getEffectiveIsoDate?.() ||
          dateInputEl?._cdpController?.getIsoDate?.() ||
          ""
        ).trim();
        return isValidBirthDateStr(d) ? d : "1995-06-15";
      },
      onSelect: (loc) => {
        selectedLocation = loc;
        updateSelectedLocationMeta();
        clearFormError();
      },
    });

    // Wire Welcome View events
    welcomeVoiceToggleBtnEl?.addEventListener("click", () => {
      if (tourVoiceEnabled && !tourAudioBlocked && tourAudioPlaying) {
        tourVoiceEnabled = false;
        stopTourAudio();
      } else {
        tourVoiceEnabled = true;
        playWelcomeAudio({ force: true });
      }
    });

    modalBackdropEl.querySelector("#ob-welcome-inscribe").addEventListener("click", () => {
      stopTourAudio();
      openedFromWelcome = true;
      setModalView("birth");
      settleTimers.push(setTimeout(() => {
        if (activePhase === "birth") {
          if (firstNameInputEl) firstNameInputEl.focus();
          else if (typeof dateInputEl?._cdpController?.focus === "function") dateInputEl._cdpController.focus();
        }
      }, 40));
    });

    modalBackdropEl.querySelector("#ob-welcome-sample-tour").addEventListener("click", () => {
      // Unlock Web Audio synchronously without clobbering tourAudioEl.src before the Welcome pre-flight tap
      unlockWebKitAudioSync({ soundEngine, primeSpeech: true });
      activateSampleModeAndProceed({ startTour: true });
    });

    modalBackdropEl.querySelector("#ob-welcome-skip").addEventListener("click", () => {
      stopTourAudio();
      activateSampleModeAndProceed({ startTour: false });
    });

    birthBackWelcomeBtnEl.addEventListener("click", () => {
      setModalView("welcome");
    });

    // Wire Birth Form events
    modalBackdropEl.querySelector(".ob-modal-close").addEventListener("click", () => {
      handleDismissWithoutPersonalProfile();
    });

    timeUnknownInputEl.addEventListener("change", () => {
      syncUnknownTimeUI();
      updateSelectedLocationMeta();
    });

    firstNameInputEl?.addEventListener("input", () => {
      clearFormError();
    });

    dateInputEl.addEventListener("input", () => {
      clearFormError();
      updateSelectedLocationMeta();
    });

    timeInputEl.addEventListener("input", () => {
      updateSelectedLocationMeta();
    });

    placeInputEl.addEventListener("input", () => {
      clearFormError();
      const val = placeInputEl.value.trim();
      if (!val || (selectedLocation && val !== String(selectedLocation.label || "").trim())) {
        selectedLocation = null;
        updateSelectedLocationMeta();
      }
    });

    birthFormEl.addEventListener("submit", handleBirthFormSubmit);

    modalBackdropEl.querySelector("#ob-sample-escape").addEventListener("click", () => {
      if (launchPersonalGuideAfterBirth) {
        launchPersonalGuideAfterBirth = false;
        hideModalOnly();
        activePhase = null;
        if (typeof onEnterExplorer === "function") onEnterExplorer();
        if (typeof onLaunchSampleGuide === "function") {
          onLaunchSampleGuide();
        } else if (typeof onLaunchLedaGuide === "function") {
          onLaunchLedaGuide({ isSample: true });
        }
        return;
      }
      setModalView("sample-choice");
    });

    modalBackdropEl.querySelector("#ob-sample-take-tour").addEventListener("click", () => {
      unlockWebKitAudioSync({ soundEngine, primeSpeech: true });
      activateSampleModeAndProceed({ startTour: true });
    });

    modalBackdropEl.querySelector("#ob-sample-jump-sky").addEventListener("click", () => {
      activateSampleModeAndProceed({ startTour: false, returnToTonight: true });
    });

    modalBackdropEl.querySelector("#ob-sample-back-birth").addEventListener("click", () => {
      setModalView("birth");
      if (firstNameInputEl) {
        firstNameInputEl.focus();
      } else if (typeof dateInputEl?._cdpController?.focus === "function") {
        dateInputEl._cdpController.focus();
      } else {
        dateInputEl?.focus?.();
      }
    });

    eraseDataBtnEl?.addEventListener("click", handleEraseLocalDataClick);

    // Prevent scroll repositioning from shifting buttons out from under an active finger tap on iOS/mobile
    tourCardEl?.addEventListener("pointerdown", () => {
      tourPointerDownInside = true;
    }, { passive: true });
    window.addEventListener("pointerup", clearTourPointerDown, { capture: true, passive: true });
    window.addEventListener("pointercancel", clearTourPointerDown, { capture: true, passive: true });
    window.addEventListener("touchend", clearTourPointerDown, { capture: true, passive: true });
    window.addEventListener("touchcancel", clearTourPointerDown, { capture: true, passive: true });
    window.addEventListener("blur", clearTourPointerDown);

    const handleAudioToggle = () => {
      const step = getActiveTourSteps()[currentStepIndex];
      if (tourVoiceEnabled && !tourAudioBlocked) {
        tourVoiceEnabled = false;
        stopTourAudio();
      } else {
        const wasBlocked = tourAudioBlocked;
        tourVoiceEnabled = true;
        tourAudioEnded = false;
        if (wasBlocked) {
          // User explicitly tapped "Listen" to unlock playback — resume choreography & play!
          tourPaused = false;
          resumeChoreoQueue();
          if (step) playTourStepAudio(step, { force: true });
        } else if (!tourPaused) {
          if (step) playTourStepAudio(step, { force: true });
        }
      }
      syncTourVoiceUi();
    };

    const handleCaptionToggle = () => {
      if (tourStage === "intro") {
        tourUserPinnedCaption = false;
        setTourStage("choreo");
      } else {
        tourUserPinnedCaption = true;
        setTourStage("intro");
      }
    };

    const handleAdvanceNext = () => {
      const steps = getActiveTourSteps();
      if (currentStepIndex < steps.length - 1) {
        goToTourStep(currentStepIndex + 1);
      } else {
        completeOrSkipTour({ completed: true, skipped: false });
      }
    };

    const handleCloseTour = () => {
      completeOrSkipTour({ completed: false, skipped: true });
    };

    // Wire Pre-Flight Welcome / WebKit Sound Unlock actions (strictly synchronous inside click!)
    tourPreflightVoiceBtnEl?.addEventListener("click", (e) => {
      e.stopPropagation();
      // Synchronously unlock Web Audio + speechSynthesis AND start Leda's "Welcome to Pathfindr" MP3 in one gesture stack!
      unlockWebKitAudioSync({ soundEngine, primeSpeech: true });
      playWelcomeBeatAudio({ force: true });
    });

    tourPreflightEl?.querySelectorAll('[data-tour-preflight="quiet"]').forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        stopTourAudio();
        tourVoiceEnabled = false;
        tourPaused = false;
        tourPreflightState = "done";
        goToTourStep(0);
      });
    });

    tourPreflightPauseBtnEl?.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleWelcomeBeatPause();
    });

    tourPreflightSkipWelcomeBtnEl?.addEventListener("click", (e) => {
      e.stopPropagation();
      unlockWebKitAudioSync({ soundEngine, primeSpeech: true });
      tourPreflightState = "done";
      welcomeAudioCompleted = true;
      tourPaused = false;
      goToTourStep(0);
    });

    tourPreflightExitBtnEl?.addEventListener("click", (e) => {
      e.stopPropagation();
      handleCloseTour();
    });

    tourUnlockBannerEl?.querySelector('[data-tour-unlock-voice="true"]')?.addEventListener("click", (e) => {
      e.stopPropagation();
      unlockWebKitAudioSync({ soundEngine, primeSpeech: true });
      const step = getActiveTourSteps()[currentStepIndex];
      tourVoiceEnabled = true;
      tourAudioBlocked = false;
      tourPaused = false;
      tourUserPinnedCaption = false;
      resumeChoreoQueue();
      if (step) playTourStepAudio(step, { force: true });
      syncTourVoiceUi();
    });

    tourUnlockBannerEl?.querySelector('[data-tour-unlock-quiet="true"]')?.addEventListener("click", (e) => {
      e.stopPropagation();
      tourVoiceEnabled = false;
      tourAudioBlocked = false;
      tourPaused = false;
      tourUserPinnedCaption = false;
      stopTourAudio();
      resumeChoreoQueue();
      syncTourVoiceUi();
    });

    // Wire Tour voice & rail controls (instant first-tap response, zero overlay capture!)
    tourVoicePauseBtnEl?.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleTourPause();
    });
    tourRailPauseBtnEl?.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleTourPause();
    });

    tourVoiceReplayBtnEl?.addEventListener("click", (e) => {
      e.stopPropagation();
      const step = getActiveTourSteps()[currentStepIndex];
      tourPaused = false;
      tourUserInteractedStep = false;
      tourAudioEnded = false;
      resumeChoreoQueue();
      if (step?.audioUrl) {
        playAudioClipUrl(step.audioUrl, {
          expectedPhase: "tour",
          force: true,
          restart: true,
          onSuccess: () => prefetchNextTourAudio(currentStepIndex),
        });
      }
      syncTourVoiceUi();
    });

    tourVoiceToggleBtnEl?.addEventListener("click", (e) => {
      e.stopPropagation();
      handleAudioToggle();
    });
    tourRailAudioBtnEl?.addEventListener("click", (e) => {
      e.stopPropagation();
      handleAudioToggle();
    });

    tourCaptionToggleBtnEl?.addEventListener("click", (e) => {
      e.stopPropagation();
      handleCaptionToggle();
    });
    tourRailCaptionBtnEl?.addEventListener("click", (e) => {
      e.stopPropagation();
      handleCaptionToggle();
    });

    // Wire Tour navigation & subtle close
    tourCloseBtnEl?.addEventListener("click", (e) => {
      e.stopPropagation();
      handleCloseTour();
    });
    tourRailCloseBtnEl?.addEventListener("click", (e) => {
      e.stopPropagation();
      handleCloseTour();
    });

    tourBackBtnEl?.addEventListener("click", (e) => {
      e.stopPropagation();
      if (currentStepIndex > 0) {
        goToTourStep(currentStepIndex - 1);
      }
    });

    tourNextBtnEl?.addEventListener("click", (e) => {
      e.stopPropagation();
      handleAdvanceNext();
    });
    tourRailNextBtnEl?.addEventListener("click", (e) => {
      e.stopPropagation();
      handleAdvanceNext();
    });

    tourLedaLaunchBtnEl?.addEventListener("click", () => {
      completeOrSkipTour({ completed: true, skipped: false, launchLeda: true });
    });

    tourLedaPreviewBtnEl?.addEventListener("click", () => {
      completeOrSkipTour({ completed: true, skipped: false, launchLeda: false });
      if (typeof onOpenPersonalizedLedaPreview === "function") {
        onOpenPersonalizedLedaPreview();
      }
    });

    // Global keyboard, visibility & resize/scroll listeners
    document.addEventListener("keydown", handleGlobalKeydown);
    document.addEventListener("visibilitychange", handleTourVisibilityPause);
    window.addEventListener("pagehide", handleTourVisibilityPause);
    window.addEventListener("resize", scheduleReposition, { passive: true });
    window.addEventListener("orientationchange", scheduleReposition, { passive: true });
    window.addEventListener("scroll", scheduleReposition, { passive: true, capture: true });
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", scheduleReposition, { passive: true });
      window.visualViewport.addEventListener("scroll", scheduleReposition, { passive: true });
    }

    mounted = true;
  }

  // -------------------------------------------------------------------------
  // Phase A Helpers (Welcome, Form State, Validation, Submission, Erase)
  // -------------------------------------------------------------------------

  function showFormError(msg, { isNotice = false } = {}) {
    if (!formErrorEl) return;
    formErrorEl.classList.toggle("is-notice", Boolean(isNotice));
    formErrorEl.setAttribute("role", isNotice ? "status" : "alert");
    formErrorEl.textContent = msg;
    formErrorEl.hidden = false;
  }

  function clearFormError() {
    if (!formErrorEl) return;
    formErrorEl.classList.remove("is-notice");
    formErrorEl.setAttribute("role", "alert");
    formErrorEl.textContent = "";
    formErrorEl.hidden = true;
  }

  function syncUnknownTimeUI() {
    if (!timeUnknownInputEl || !timeInputEl || !timeUnknownNoteEl) return;
    const unknown = Boolean(timeUnknownInputEl.checked);
    if (unknown) {
      timeInputEl.value = "12:00";
      timeInputEl.disabled = true;
      timeInputEl._cdpController?.setDisabled?.(true);
      timeUnknownNoteEl.hidden = false;
    } else {
      timeInputEl.disabled = false;
      timeInputEl._cdpController?.setDisabled?.(false);
      timeUnknownNoteEl.hidden = true;
    }
  }

  function updateSelectedLocationMeta() {
    if (!placeMetaEl) return;
    const rawDate = String(
      dateInputEl?.value ||
      dateInputEl?._cdpController?.getIsoDate?.() ||
      ""
    ).trim();
    const safeDate = isValidBirthDateStr(rawDate) ? rawDate : "1995-06-15";
    const safeTime = normalizeBirthTimeStr(timeInputEl?.value, timeUnknownInputEl?.checked);
    if (!selectedLocation) {
      const fallback = getFallbackLocationProfile(safeDate, safeTime);
      placeMetaEl.textContent = `Leave blank to use current sky location (${fallback.label})`;
      placeMetaEl.classList.remove("is-resolved");
      return;
    }
    const tz = resolveTimezoneForDate(selectedLocation.ianaTz, safeDate, selectedLocation.lonDeg, safeTime);
    const previewLoc = { ...selectedLocation, tzOffsetStr: tz.tzOffsetStr, tzLabel: tz.tzLabel };
    placeMetaEl.textContent = `Resolved locally: ${formatCoordsLabel(previewLoc)}`;
    placeMetaEl.classList.add("is-resolved");
  }

  function ensureSavedChartsStripStyles() {
    if (typeof document === "undefined" || !document.head) return;
    if (document.getElementById("ob-saved-charts-styles")) return;
    const style = document.createElement("style");
    style.id = "ob-saved-charts-styles";
    style.textContent = `
      .ob-charts-counter {
        font-family: "EB Garamond", Georgia, serif;
        font-size: 11px;
        letter-spacing: 0.12em;
        text-transform: uppercase;
        color: var(--ink-muted, rgba(226, 212, 180, 0.72));
        padding-right: 8px;
        margin-right: 2px;
        border-right: 1px solid var(--line-hair, rgba(232, 196, 104, 0.22));
        white-space: nowrap;
      }
      .ob-chart-add-btn:disabled {
        opacity: 0.45;
        cursor: not-allowed;
      }
      .ob-charts-limit-note {
        flex-basis: 100%;
        font-family: "EB Garamond", Georgia, serif;
        font-size: 12px;
        font-style: normal;
        color: var(--ink-muted, rgba(226, 212, 180, 0.78));
        margin-top: 2px;
      }
    `;
    document.head.appendChild(style);
  }

  function renderSavedChartsStrip() {
    if (!birthChartsStripEl) return;
    ensureSavedChartsStripStyles();
    const savedCharts = typeof getSavedCharts === "function"
      ? (getSavedCharts() || [])
      : loadSavedBirthCharts(storage);
    const maxCharts = Math.max(
      1,
      typeof getMaxSavedCharts === "function" ? Number(getMaxSavedCharts()) || MAX_SAVED_BIRTH_CHARTS_CEILING : MAX_SAVED_BIRTH_CHARTS_CEILING
    );
    const active = typeof getActiveBirthProfile === "function" ? getActiveBirthProfile() : loadLocalBirthProfile(storage);
    const hasPersonal = Boolean(active && !active.isSample);
    const showStrip = birthModalMode === "edit" || birthModalMode === "add" || savedCharts.length > 0 || hasPersonal;
    birthChartsStripEl.hidden = !showStrip;
    if (!showStrip) return;

    birthChartsStripEl.innerHTML = "";
    const seenKeys = new Set();
    const chartIdentity = (c) => (c?.chartId ? `id:${c.chartId}` : `leg:${legacyBirthChartKey(c)}`);

    // Build deduplicated display list (canonical savedCharts first, then active local if not yet listed)
    const displayCharts = [];
    const registerChart = (c) => {
      if (!c || !c.dateStr || c.isSample) return;
      const idKey = chartIdentity(c);
      const legKey = legacyBirthChartKey(c);
      if (seenKeys.has(idKey) || (legKey && seenKeys.has(`leg:${legKey}`))) return;
      seenKeys.add(idKey);
      if (legKey) seenKeys.add(`leg:${legKey}`);
      displayCharts.push(c);
    };
    for (const c of savedCharts) registerChart(c);
    const localSaved = loadLocalBirthProfile(storage);
    if (localSaved && !localSaved.isSample) registerChart(localSaved);

    const savedCount = displayCharts.length;
    const counterEl = document.createElement("span");
    counterEl.className = "ob-charts-counter";
    counterEl.textContent = maxCharts > 1
      ? `${savedCount} / ${maxCharts} saved`
      : `${Math.min(savedCount, 1)} / 1 saved`;
    birthChartsStripEl.appendChild(counterEl);

    const isChartSelected = (chart) => {
      if (birthModalMode === "add") return false;
      if (editingChartId && chart.chartId) return chart.chartId === editingChartId;
      if (!active || active.isSample) return false;
      if (active.chartId && chart.chartId) return active.chartId === chart.chartId;
      return legacyBirthChartKey(active) === legacyBirthChartKey(chart);
    };

    for (const chart of displayCharts) {
      const isActive = isChartSelected(chart);
      const itemWrap = document.createElement("span");
      itemWrap.className = `ob-chart-chip${isActive ? " is-active" : ""}`;

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ob-chart-chip-btn";
      btn.textContent = String(chart.firstName || chart.titleLocation || chart.dateStr).trim();
      btn.title = `${chart.firstName || "Chart"} \u00b7 ${chart.dateStr} \u00b7 ${chart.label || ""}`;
      btn.setAttribute("aria-pressed", String(isActive));
      btn.addEventListener("click", () => {
        birthModalMode = "edit";
        editingChartId = chart.chartId || null;
        if (typeof onSelectSavedChart === "function") {
          onSelectSavedChart(chart);
        }
        syncBirthModalModeChrome();
        populateBirthForm({ prefillSaved: true, profileOverride: chart });
      });
      itemWrap.appendChild(btn);
      // Chart deletion lives strictly in Account Menu -> Manage Saved Charts (2-step confirmation)
      // to prevent accidental 1-tap removal inside the birth setup modal.
      birthChartsStripEl.appendChild(itemWrap);
    }

    const atTenCap = maxCharts === MAX_SAVED_BIRTH_CHARTS_CEILING && savedCount >= maxCharts;
    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = `ob-chart-add-btn${birthModalMode === "add" ? " is-active" : ""}`;
    addBtn.textContent = "+ Add Chart";
    addBtn.disabled = atTenCap;
    addBtn.title = atTenCap
      ? "10 / 10 saved. Remove a chart to add another."
      : "Enter a new person\u2019s birth details";
    addBtn.addEventListener("click", () => {
      if (atTenCap) {
        showFormError("10 / 10 saved. Remove a chart to add another.", { isNotice: true });
        return;
      }
      if (typeof onRequestAddChart === "function") {
        const allowed = onRequestAddChart({ count: savedCount, maxCharts });
        if (allowed === false) return;
      } else if (savedCount >= maxCharts) {
        showFormError(
          maxCharts === MAX_SAVED_BIRTH_CHARTS_CEILING
            ? "10 / 10 saved. Remove a chart to add another."
            : `${savedCount} / ${maxCharts} saved. Remove a chart or upgrade to add another.`,
          { isNotice: true }
        );
        return;
      }
      birthModalMode = "add";
      editingChartId = null;
      syncBirthModalModeChrome();
      populateBirthForm({ prefillSaved: false });
      firstNameInputEl?.focus();
    });
    birthChartsStripEl.appendChild(addBtn);

    if (atTenCap) {
      const limitNote = document.createElement("span");
      limitNote.className = "ob-charts-limit-note";
      limitNote.textContent = "10 / 10 saved. Remove a chart in Account settings to add another.";
      birthChartsStripEl.appendChild(limitNote);
    }
  }

  function syncBirthModalModeChrome() {
    if (birthKickerEl) {
      birthKickerEl.textContent = birthModalMode === "add"
        ? "ADD CHART \u00b7 ON-DEVICE"
        : (birthModalMode === "edit" ? "BIRTH CHART \u00b7 ON-DEVICE" : "ON-DEVICE \u00b7 PRIVATE");
    }
    if (birthHeadingEl) {
      birthHeadingEl.textContent = birthModalMode === "add"
        ? "Add a Birth Chart"
        : (birthModalMode === "edit" ? "Your Birth Chart" : "Cast Your Birth Sky");
    }
    if (submitBtnEl) {
      const labelSpan = submitBtnEl.querySelector("span:first-child");
      if (labelSpan) {
        if (launchPersonalGuideAfterBirth) {
          labelSpan.textContent = "Cast My Sky & Start My Guide";
        } else if (birthModalMode === "add") {
          labelSpan.textContent = "Save & View Chart";
        } else if (birthModalMode === "edit") {
          labelSpan.textContent = "Update Birth Chart";
        } else {
          labelSpan.textContent = "Cast My Birth Sky";
        }
      }
    }
    const escapeBtn = modalBackdropEl?.querySelector("#ob-sample-escape");
    if (escapeBtn) {
      if (launchPersonalGuideAfterBirth) {
        escapeBtn.hidden = false;
        escapeBtn.textContent = "Preview 101 Sample Course instead";
      } else if (birthModalMode === "add" || birthModalMode === "edit") {
        escapeBtn.hidden = true;
      } else {
        escapeBtn.hidden = false;
        escapeBtn.textContent = "Explore sample chart";
      }
    }
    renderSavedChartsStrip();
  }

  function populateBirthForm({ prefillSaved = true, profileOverride = null } = {}) {
    clearFormError();
    eraseConfirmPending = false;
    if (eraseDataBtnEl) {
      eraseDataBtnEl.textContent = "Erase Local Data";
      eraseDataBtnEl.classList.remove("is-confirm");
    }

    const activeProf = typeof getActiveBirthProfile === "function" ? getActiveBirthProfile() : null;
    const saved = profileOverride
      || (prefillSaved ? (activeProf && !activeProf.isSample ? activeProf : loadLocalBirthProfile(storage)) : null);
    const hasPersonal = Boolean(saved && !saved.isSample);

    if (hasPersonal && birthModalMode !== "add") {
      editingChartId = saved.chartId || null;
      if (firstNameInputEl) firstNameInputEl.value = String(saved.firstName || "");
      dateInputEl.value = saved.dateStr;
      dateInputEl._cdpController?.syncFromInput?.();
      timeUnknownInputEl.checked = Boolean(saved.timeUnknown);
      timeInputEl.value = saved.timeUnknown ? "12:00" : String(saved.timeStr || "12:00:00").slice(0, 5);
      timeInputEl._cdpController?.syncFromInput?.();
      selectedLocation = {
        label: saved.label,
        locationName: saved.locationName,
        titleLocation: saved.titleLocation,
        latDeg: saved.latDeg,
        lonDeg: saved.lonDeg,
        ianaTz: saved.ianaTz,
        tzOffsetStr: saved.tzOffsetStr,
        tzLabel: saved.tzLabel,
      };
      locationPicker?.setValue(saved.label, selectedLocation);
      locationPicker?.setLocation?.(selectedLocation, { autoZoom: true });
      if (eraseDataBtnEl) eraseDataBtnEl.hidden = false;
    } else {
      editingChartId = null;
      if (firstNameInputEl) firstNameInputEl.value = "";
      const defaultDate = "1995-06-15";
      dateInputEl.value = defaultDate;
      dateInputEl._cdpController?.syncFromInput?.();
      timeInputEl.value = "12:00";
      timeInputEl._cdpController?.syncFromInput?.();
      timeUnknownInputEl.checked = false;
      selectedLocation = null;
      locationPicker?.setValue("");
      locationPicker?.mapCue?.resetView?.();
      if (eraseDataBtnEl) eraseDataBtnEl.hidden = true;
    }

    syncUnknownTimeUI();
    updateSelectedLocationMeta();
  }

  function setModalView(viewName) {
    if (!birthViewEl || !sampleChoiceViewEl || !welcomeViewEl) return;
    const isWelcome = viewName === "welcome";
    const isSampleChoice = viewName === "sample-choice";
    const isBirth = !isWelcome && !isSampleChoice;

    if (isWelcome) {
      syncWelcomeLocationCopy();
    }

    welcomeViewEl.hidden = !isWelcome;
    birthViewEl.hidden = !isBirth;
    sampleChoiceViewEl.hidden = !isSampleChoice;
    modalBackdropEl?.classList.toggle("ob-modal-backdrop--welcome", isWelcome);
    modalCardEl?.classList.toggle("ob-modal-card--welcome", isWelcome);
    modalCardEl?.setAttribute("aria-modal", isWelcome ? "false" : "true");
    modalCardEl?.setAttribute("aria-labelledby", isWelcome ? "ob-welcome-heading" : "ob-modal-heading");

    if (typeof document !== "undefined" && document.body) {
      document.body.classList.toggle("is-onboarding-welcome-floating", isWelcome);
    }

    if (birthBackWelcomeBtnEl) {
      birthBackWelcomeBtnEl.hidden = !(openedFromWelcome && !launchPersonalGuideAfterBirth);
    }

    const scrollEl = modalCardEl?.querySelector(".ob-modal-scroll");
    if (scrollEl) scrollEl.scrollTop = 0;

    activePhase = isWelcome ? "welcome" : (isSampleChoice ? "sample-choice" : "birth");
    if (isWelcome) {
      if (tourAudioPrimed || isWebKitAudioUnlocked()) {
        playWelcomeAudio();
      } else {
        tourAudioBlocked = true;
        syncTourVoiceUi();
      }
    } else {
      stopTourAudio();
    }
  }

  async function handleBirthFormSubmit(e) {
    e.preventDefault();
    if (isSubmittingBirth) return;
    clearFormError();
    if (replayTourAfterBirth && !launchPersonalGuideAfterBirth) {
      unlockTourAudio();
    }

    const firstName = String(firstNameInputEl?.value || "")
      .replace(/[\u0000-\u001F\u007F<>]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 40);
    if (launchPersonalGuideAfterBirth && !firstName) {
      showFormError("Please enter your first name so Leda can personalize your guided tour.");
      firstNameInputEl?.focus();
      return;
    }

    const dateStr = String(
      dateInputEl?.value ||
      dateInputEl?._cdpController?.getEffectiveIsoDate?.() ||
      dateInputEl?._cdpController?.getIsoDate?.() ||
      "1995-06-15"
    ).trim();
    if (!isValidBirthDateStr(dateStr)) {
      showFormError("Please enter a valid birth date (between 1800 and 2100) to cast your sky.");
      if (typeof dateInputEl?._cdpController?.focus === "function") {
        dateInputEl._cdpController.focus();
      } else {
        dateInputEl?.focus?.();
      }
      return;
    }

    const timeUnknown = Boolean(timeUnknownInputEl?.checked);
    const rawTime = String(
      timeInputEl?.value ||
      timeInputEl?._cdpController?.getTime24?.() ||
      ""
    ).trim();
    const effectiveTimeUnknown = timeUnknown;
    const timeStr = normalizeBirthTimeStr(rawTime || "12:00", effectiveTimeUnknown);

    let resolvedLoc = selectedLocation;
    const typedPlace = String(placeInputEl?.value || "").trim();

    isSubmittingBirth = true;
    if (submitBtnEl) submitBtnEl.disabled = true;

    try {
      if (!resolvedLoc && typedPlace) {
        try {
          const matches = await searchWorldwideLocations(typedPlace, {
            dateStr,
            allowOnline: true,
          });
          const bestMatch = Array.isArray(matches)
            ? matches.find(
              (m) => m && toFiniteNumberOrNull(m.latDeg) !== null && toFiniteNumberOrNull(m.lonDeg) !== null
            )
            : null;
          if (bestMatch) {
            resolvedLoc = bestMatch;
            selectedLocation = resolvedLoc;
            locationPicker?.setValue(resolvedLoc.label, resolvedLoc);
            locationPicker?.setLocation?.(resolvedLoc);
            updateSelectedLocationMeta();
          } else {
            showFormError(
              "We couldn\u2019t match that city. Pick a nearby city from the list or enter coordinates like \"34.05, -118.24\"."
            );
            placeInputEl?.focus();
            return;
          }
        } catch {
          showFormError(
            "Could not look up that city. Pick from the list or enter coordinates like \"34.05, -118.24\"."
          );
          placeInputEl?.focus();
          return;
        }
      } else if (!resolvedLoc) {
        resolvedLoc = getFallbackLocationProfile(dateStr, timeStr);
      }

      const tz = resolveTimezoneForDate(resolvedLoc.ianaTz || null, dateStr, resolvedLoc.lonDeg, timeStr);

      let profile = normalizeBirthProfile({
        ...(birthModalMode === "edit" && editingChartId ? { chartId: editingChartId } : {}),
        firstName,
        dateStr,
        timeStr,
        timeUnknown: effectiveTimeUnknown,
        label: resolvedLoc.label,
        locationName: resolvedLoc.locationName,
        titleLocation: resolvedLoc.titleLocation,
        latDeg: resolvedLoc.latDeg,
        lonDeg: resolvedLoc.lonDeg,
        ianaTz: resolvedLoc.ianaTz || null,
        tzOffsetStr: tz.tzOffsetStr,
        tzLabel: tz.tzLabel,
        isSample: false,
      });

      if (!profile) {
        showFormError("Unable to validate birth details. Please check the date and try again.");
        return;
      }

      const maxCharts = Math.max(
        1,
        typeof getMaxSavedCharts === "function" ? Number(getMaxSavedCharts()) || MAX_SAVED_BIRTH_CHARTS_CEILING : MAX_SAVED_BIRTH_CHARTS_CEILING
      );

      if (birthModalMode === "add") {
        if (typeof onSaveNewChart === "function") {
          const saveRes = await onSaveNewChart(profile);
          if (saveRes && saveRes.ok === false) {
            if (saveRes.reason === "limit_reached") {
              showFormError(
                saveRes.message || "10 / 10 saved. Remove a chart to add another.",
                { isNotice: true }
              );
              renderSavedChartsStrip();
            }
            return;
          }
          if (saveRes && saveRes.chart) {
            profile = saveRes.chart;
            editingChartId = profile.chartId || null;
          }
        } else {
          const upRes = upsertSavedBirthChart(profile, { maxCharts, storage });
          if (!upRes.ok) {
            if (upRes.reason === "limit_reached") {
              showFormError("10 / 10 saved. Remove a chart to add another.", { isNotice: true });
              renderSavedChartsStrip();
            }
            return;
          }
          profile = upRes.chart;
          editingChartId = profile.chartId || null;
          if (typeof onApplyBirthProfile === "function") {
            try { await onApplyBirthProfile(profile); } catch {}
          }
        }
      } else {
        const signedInNow = typeof isUserSignedIn === "function" ? Boolean(isUserSignedIn()) : true;
        if (signedInNow) {
          const activeNow = typeof getActiveBirthProfile === "function"
            ? getActiveBirthProfile()
            : loadLocalBirthProfile(storage);
          const fallbackEditId = birthModalMode === "edit"
            ? (editingChartId || (activeNow && !activeNow.isSample ? activeNow.chartId : null))
            : (activeNow && !activeNow.isSample ? activeNow.chartId : null);
          let upRes = upsertSavedBirthChart(profile, {
            maxCharts,
            activeChartId: fallbackEditId,
            storage,
          });
          if (!upRes.ok && upRes.reason === "limit_reached" && upRes.charts.length > 0) {
            // Editing/casting personal chart when already at Free cap updates existing personal chart in-place
            upRes = upsertSavedBirthChart(profile, {
              maxCharts,
              activeChartId: upRes.charts[0].chartId,
              storage,
            });
          }
          if (upRes.ok && upRes.chart) {
            profile = upRes.chart;
            editingChartId = profile.chartId || null;
          } else {
            saveLocalBirthProfile(profile, storage);
          }
        } else {
          // Guest cast: compute & preview live without saving permanently until user clicks Save & signs in
          profile = {
            ...profile,
            chartId: null,
            isUnsavedGuestCast: true,
          };
          editingChartId = null;
        }
        saveOnboardingState(
          {
            completed: profile.isUnsavedGuestCast ? false : !replayTourAfterBirth,
            skipped: false,
            mode: profile.isUnsavedGuestCast ? "sample" : "personal",
          },
          storage
        );
        if (typeof onApplyBirthProfile === "function") {
          try {
            await onApplyBirthProfile(profile);
          } catch {
            // Non-fatal
          }
        }
      }

      samplePillDismissedSession = false;

      if (typeof onEnterExplorer === "function") {
        onEnterExplorer();
      }

      hideModalOnly();
      syncSampleBanner();

      const shouldLaunchGuide = launchPersonalGuideAfterBirth;
      launchPersonalGuideAfterBirth = false;
      const resumeIdx = Number.isInteger(resumeTourAtStepIndex) ? resumeTourAtStepIndex : null;
      resumeTourAtStepIndex = null;

      if (shouldLaunchGuide && typeof onLaunchLedaGuide === "function") {
        activePhase = null;
        onLaunchLedaGuide(profile);
      } else if (replayTourAfterBirth) {
        startAppTour({ startStep: resumeIdx !== null ? resumeIdx : 0 });
      } else {
        activePhase = null;
        onModalClosedCleanly?.({ returnToTonight: false });
        restoreFocusAfterClose();
      }
    } finally {
      isSubmittingBirth = false;
      if (submitBtnEl) submitBtnEl.disabled = false;
    }
  }

  function handleEraseLocalDataClick() {
    if (!eraseConfirmPending) {
      eraseConfirmPending = true;
      eraseDataBtnEl.textContent = "Confirm Erase On-Device Data";
      eraseDataBtnEl.classList.add("is-confirm");
      return;
    }

    clearLocalBirthProfile(storage);
    eraseConfirmPending = false;
    editingChartId = null;
    birthModalMode = "first";
    populateBirthForm({ prefillSaved: false });
    if (typeof onClearLocalBirthProfile === "function") {
      try {
        onClearLocalBirthProfile();
      } catch {
        // Non-fatal
      }
    }
    syncBirthModalModeChrome();
    syncSampleBanner();
    showFormError("All local birth data has been erased from this device.", { isNotice: true });
  }

  function activateSampleModeAndProceed({ startTour = false, returnToTonight = false } = {}) {
    const saved = loadLocalBirthProfile(storage);
    const mode = saved && !saved.isSample ? "personal" : "sample";

    saveOnboardingState(
      {
        completed: false,
        skipped: !startTour,
        mode,
      },
      storage
    );

    samplePillDismissedSession = false;

    if (typeof onEnterExplorer === "function") {
      onEnterExplorer();
    }

    hideModalOnly();
    syncSampleBanner();

    if (startTour) {
      startAppTour({ startStep: 0 });
    } else {
      activePhase = null;
      onModalClosedCleanly?.({ returnToTonight: Boolean(returnToTonight) });
      restoreFocusAfterClose();
    }
  }

  function handleDismissWithoutPersonalProfile() {
    const existingState = loadOnboardingState(storage);
    const saved = loadLocalBirthProfile(storage);
    const mode = saved && !saved.isSample ? "personal" : "sample";
    if (!existingState || (!existingState.completed && !existingState.skipped)) {
      saveOnboardingState({ completed: false, skipped: true, mode }, storage);
    }
    if (typeof onEnterExplorer === "function") {
      try {
        onEnterExplorer();
      } catch {
        // Non-fatal
      }
    }
    close();
    onModalClosedCleanly?.({ returnToTonight: false });
  }

  function hideModalOnly() {
    locationPicker?.close();
    if (modalBackdropEl) {
      modalBackdropEl.hidden = true;
      modalBackdropEl.classList.remove("ob-modal-backdrop--welcome");
    }
    if (typeof document !== "undefined" && document.body) {
      document.body.classList.remove("is-onboarding-modal-open", "is-onboarding-welcome-floating");
    }
  }

  // -------------------------------------------------------------------------
  // Phase B Helpers (7-Stop Live Interactive Spotlight Tour + Live Demos)
  // -------------------------------------------------------------------------

  function isElementVisuallyRendered(el) {
    if (!el || el.hidden) return false;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    if (typeof window !== "undefined" && typeof window.getComputedStyle === "function") {
      const cs = window.getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) <= 0.02) {
        return false;
      }
    }
    return true;
  }

  function findFirstVisibleTarget(selectors) {
    if (typeof document === "undefined" || !Array.isArray(selectors)) return null;
    for (const sel of selectors) {
      try {
        const el = document.querySelector(sel);
        if (isElementVisuallyRendered(el)) {
          return el;
        }
      } catch {
        // Invalid selector guard
      }
    }
    return null;
  }

  function findDesktopPrimaryTarget(step) {
    if (!step) return null;
    if (step.id === "leda-guide" && typeof document !== "undefined") {
      const fsGuide = document.getElementById("btn-fs-guide");
      if (isElementVisuallyRendered(fsGuide)) return fsGuide;
    }
    return findFirstVisibleTarget(step.desktopSelectors);
  }

  function findMobilePrimaryTarget(step) {
    if (!step) return null;
    return findFirstVisibleTarget(step.mobileSelectors);
  }

  function clearDemoPulseHighlights() {
    if (typeof document === "undefined") return;
    document.querySelectorAll(".ob-tour-demo-pulse, .ob-tour-toggle-glow").forEach((el) => {
      el.classList.remove("ob-tour-demo-pulse", "ob-tour-toggle-glow");
    });
  }

  function addToggleGlowHighlights(selectors) {
    if (typeof document === "undefined" || !Array.isArray(selectors)) return;
    for (const sel of selectors) {
      try {
        document.querySelectorAll(sel).forEach((el) => {
          if (isElementVisuallyRendered(el)) {
            el.classList.add("ob-tour-toggle-glow");
          }
        });
      } catch {
        // Ignore invalid selector
      }
    }
  }

  function emitTourMapFrame(nextFrame, { force = false } = {}) {
    const normalized = nextFrame
      && Number.isFinite(nextFrame.topSafePx)
      && Number.isFinite(nextFrame.bottomEdgePx)
      ? {
          topSafePx: Math.round(nextFrame.topSafePx),
          bottomEdgePx: Math.round(nextFrame.bottomEdgePx),
        }
      : null;
    const unchanged = !force && (
      (lastTourMapFrame === null && normalized === null) ||
      (lastTourMapFrame !== null &&
        normalized !== null &&
        lastTourMapFrame.topSafePx === normalized.topSafePx &&
        lastTourMapFrame.bottomEdgePx === normalized.bottomEdgePx)
    );
    if (unchanged) return;
    lastTourMapFrame = normalized;
    if (typeof onTourMapFrame === "function") {
      try {
        onTourMapFrame(normalized);
      } catch {
        // Non-fatal
      }
    }
  }

  function openTourViewMenu() {
    tourOpenedViewMenu = true;
    if (typeof onOpenViewMenu === "function") {
      try { onOpenViewMenu(); } catch { /* non-fatal */ }
    } else if (typeof onOpenOrbitalView === "function") {
      try { onOpenOrbitalView(true); } catch { /* non-fatal */ }
    }
  }

  function closeTourViewMenu() {
    if (!tourOpenedViewMenu && typeof onCloseViewMenu !== "function") {
      try { onOpenOrbitalView?.(false); } catch { /* non-fatal */ }
      return;
    }
    tourOpenedViewMenu = false;
    if (typeof onCloseViewMenu === "function") {
      try { onCloseViewMenu(); } catch { /* non-fatal */ }
    } else if (typeof onOpenOrbitalView === "function") {
      try { onOpenOrbitalView(false); } catch { /* non-fatal */ }
    }
  }

  function toggleTourViewLayer(layerKey, on = true) {
    if (typeof onToggleViewLayer === "function") {
      try { onToggleViewLayer(layerKey, Boolean(on)); } catch { /* non-fatal */ }
      return;
    }
    if (on && typeof onSetSkyVeil === "function") {
      const veilMap = { stars: "stars", veiled: "veiled", deepSky: "deep" };
      if (veilMap[layerKey]) {
        try { onSetSkyVeil(veilMap[layerKey]); } catch { /* non-fatal */ }
      }
    }
  }

  function previewTourThemes(presetIds) {
    if (!tourPreviewedThemes) {
      tourPreDemoPresetId = readHostUiState().activePresetId || null;
    }
    tourPreviewedThemes = true;
    if (typeof onPreviewThemes === "function") {
      try { onPreviewThemes(presetIds); } catch { /* non-fatal */ }
      return;
    }
    if (typeof onSelectPreset === "function" && Array.isArray(presetIds) && presetIds.length > 0) {
      try { onSelectPreset(presetIds[0]); } catch { /* non-fatal */ }
    }
  }

  function restoreTourTheme() {
    if (!tourPreviewedThemes) return;
    tourPreviewedThemes = false;
    if (typeof onRestoreTheme === "function") {
      try { onRestoreTheme(); } catch { /* non-fatal */ }
    } else if (tourPreDemoPresetId && typeof onSelectPreset === "function") {
      try { onSelectPreset(tourPreDemoPresetId); } catch { /* non-fatal */ }
    }
    tourPreDemoPresetId = null;
  }

  function demoTourTarotCamera() {
    tourActivatedViewDemo = true;
    if (typeof onDemoTarotCamera === "function") {
      try { onDemoTarotCamera(); } catch { /* non-fatal */ }
    } else if (typeof onSetAppView === "function") {
      try { onSetAppView("relief3d"); } catch { /* non-fatal */ }
    }
  }

  function restoreTourSkyView() {
    if (!tourActivatedViewDemo) return;
    tourActivatedViewDemo = false;
    if (typeof onRestoreSkyView === "function") {
      try { onRestoreSkyView(); } catch { /* non-fatal */ }
    } else if (typeof onSetAppView === "function") {
      try { onSetAppView("sky"); } catch { /* non-fatal */ }
    }
  }

  function demoTourZoomSpinReset() {
    if (typeof onDemoZoomSpinReset === "function") {
      try { onDemoZoomSpinReset(); } catch { /* non-fatal */ }
    }
  }

  function pulseElementsBriefly(selectors, durationMs = 1500) {
    if (typeof document === "undefined" || !Array.isArray(selectors)) return;
    const targets = [];
    for (const sel of selectors) {
      try {
        document.querySelectorAll(sel).forEach((el) => {
          if (isElementVisuallyRendered(el)) {
            el.classList.add("ob-tour-demo-pulse");
            targets.push(el);
          }
        });
      } catch {
        // Ignore invalid selector
      }
    }
    if (!targets.length) return;
    demoTimers.push(
      setTimeout(() => {
        for (const el of targets) {
          el.classList.remove("ob-tour-demo-pulse");
        }
      }, durationMs)
    );
  }

  function setTourMotionPlaying(shouldPlay) {
    if (typeof onTogglePlay !== "function") return;
    const playing = Boolean(readHostUiState().isPlaying);
    if (shouldPlay && !playing) {
      tourAutoStartedPlay = true;
      try {
        onTogglePlay(true);
      } catch {
        // Non-fatal
      }
    } else if (!shouldPlay && playing) {
      tourAutoStartedPlay = false;
      try {
        onTogglePlay(false);
      } catch {
        // Non-fatal
      }
    }
  }

  function setTourCompassOpen(shouldOpen) {
    if (typeof onDemoCompass === "function") {
      try {
        onDemoCompass(Boolean(shouldOpen));
      } catch {
        // Non-fatal
      }
      return;
    }
    if (typeof onToggleCompass === "function") {
      const active = Boolean(readHostUiState().compassActive);
      if (Boolean(shouldOpen) !== active) {
        try {
          onToggleCompass(Boolean(shouldOpen));
        } catch {
          // Non-fatal
        }
      }
    }
  }

  function setTourStage(nextStage) {
    const validStages = ["preflight", "welcome-playing", "intro", "choreo"];
    const stage = validStages.includes(nextStage) ? nextStage : "intro";
    const isPreflightPhase = stage === "preflight" || stage === "welcome-playing";
    tourStage = stage;
    if (tourCardEl) {
      tourCardEl.dataset.tourStage = stage;
      tourCardEl.classList.toggle("is-stage-preflight", stage === "preflight");
      tourCardEl.classList.toggle("is-stage-welcome-playing", stage === "welcome-playing");
      tourCardEl.classList.toggle("is-stage-choreo", stage === "choreo");
      tourCardEl.classList.toggle("is-stage-intro", stage === "intro");
      tourCardEl.setAttribute("aria-labelledby", isPreflightPhase ? "ob-preflight-title" : "ob-tour-title");
    }
    if (tourPreflightEl) {
      tourPreflightEl.hidden = !isPreflightPhase;
    }
    if (tourIntroBodyEl) {
      const collapsed = stage === "choreo" || isPreflightPhase;
      if (collapsed && typeof document !== "undefined" && tourIntroBodyEl.contains(document.activeElement)) {
        const focusTarget = isPreflightPhase
          ? (stage === "preflight" ? tourPreflightVoiceBtnEl : tourPreflightSkipWelcomeBtnEl)
          : (tourRailCaptionBtnEl || tourRailNextBtnEl);
        focusTarget?.focus?.({ preventScroll: true });
      }
      tourIntroBodyEl.setAttribute("aria-hidden", String(collapsed));
      try {
        if (collapsed) tourIntroBodyEl.setAttribute("inert", "");
        else tourIntroBodyEl.removeAttribute("inert");
      } catch {
        // Older WebViews rely on pointer-events + visibility: hidden
      }
    }
    syncTourVoiceUi();
    scheduleReposition();
    settleTimers.push(setTimeout(() => {
      if (activePhase === "tour") applySpotlightAndPosition();
    }, 240));
  }

  function resolveTargetDescriptor(elOrSelOrPoint, { isOrb = false } = {}) {
    if (!elOrSelOrPoint) return null;
    if (typeof elOrSelOrPoint === "object" && elOrSelOrPoint.kind === "point") {
      const cx = toFiniteNumberOrNull(elOrSelOrPoint.clientX);
      const cy = toFiniteNumberOrNull(elOrSelOrPoint.clientY);
      if (cx === null || cy === null) return null;
      return { kind: "point", clientX: cx, clientY: cy, radius: Number(elOrSelOrPoint.radius) || 26 };
    }
    const el = typeof elOrSelOrPoint === "string"
      ? findFirstVisibleTarget([elOrSelOrPoint])
      : elOrSelOrPoint;
    if (!el || !isElementVisuallyRendered(el)) return null;
    return { kind: "el", el, isOrb: Boolean(isOrb) };
  }

  function measureTargetRect(desc) {
    if (!desc) return null;
    if (desc.kind === "point") {
      const r = desc.radius || 26;
      return {
        left: desc.clientX - r,
        top: desc.clientY - r,
        right: desc.clientX + r,
        bottom: desc.clientY + r,
        width: r * 2,
        height: r * 2,
        isOrb: true,
        isPoint: true,
      };
    }
    if (desc.el && isElementVisuallyRendered(desc.el)) {
      const r = desc.el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        return {
          left: r.left,
          top: r.top,
          right: r.right,
          bottom: r.bottom,
          width: r.width,
          height: r.height,
          isOrb: Boolean(desc.isOrb || isCircularOrbTarget(desc.el, r)),
          isPoint: false,
          el: desc.el,
        };
      }
    }
    return null;
  }

  function setSpotTarget(target, opts = {}) {
    activeSpotTarget = resolveTargetDescriptor(target, opts);
    clearDemoPulseHighlights();
    if (activeSpotTarget?.kind === "el" && activeSpotTarget.el) {
      activeSpotTarget.el.classList.add("ob-tour-demo-pulse");
    }
    scheduleReposition();
  }

  function setSecondaryTarget(target, opts = {}) {
    activeSecondaryTarget = resolveTargetDescriptor(target, opts);
    scheduleReposition();
  }

  function setGestureCue(cue) {
    if (!cue || !cue.kind) {
      activeGestureCue = null;
      if (tourGestureCueEl) {
        tourGestureCueEl.hidden = true;
        tourGestureCueEl.innerHTML = "";
        delete tourGestureCueEl.dataset.cueKind;
        delete tourGestureCueEl.dataset.cueLabel;
      }
      return;
    }
    const target = cue.target ? resolveTargetDescriptor(cue.target, { isOrb: Boolean(cue.isOrb) }) : activeSpotTarget;
    activeGestureCue = {
      kind: cue.kind,
      label: String(cue.label || "").trim(),
      target,
      side: cue.side || "auto",
    };
    scheduleReposition();
  }

  function clearChoreoVisuals() {
    activeSpotTarget = null;
    activeSecondaryTarget = null;
    activeGestureCue = null;
    clearDemoPulseHighlights();
    if (tourSpotlightRingEl) {
      tourSpotlightRingEl.hidden = true;
      tourSpotlightRingEl.classList.remove("is-orb-spotlight", "is-point-beacon");
    }
    if (tourSecondaryRingEl) tourSecondaryRingEl.hidden = true;
    if (tourGestureCueEl) {
      tourGestureCueEl.hidden = true;
      tourGestureCueEl.innerHTML = "";
      delete tourGestureCueEl.dataset.cueKind;
      delete tourGestureCueEl.dataset.cueLabel;
    }
    if (tourLeaderPathEl) tourLeaderPathEl.setAttribute("d", "");
    if (tourLeaderPipEl) tourLeaderPipEl.style.opacity = "0";
    if (tourMaskCutoutEl) {
      tourMaskCutoutEl.setAttribute("width", "0");
      tourMaskCutoutEl.setAttribute("height", "0");
    }
  }

  function smoothScrollEl(container, topPx) {
    if (!container) return;
    try {
      container.scrollTo({ top: Math.max(0, topPx), behavior: "smooth" });
    } catch {
      container.scrollTop = Math.max(0, topPx);
    }
  }

  function findPreferredAspectRow() {
    if (typeof document === "undefined") return null;
    const rows = Array.from(
      document.querySelectorAll("#st-reading-body .st-transit-row, #mobile-sheet-body .st-transit-row")
    ).filter((el) => isElementVisuallyRendered(el));
    if (!rows.length) return null;
    // Prefer Venus conjunction Ascendant if genuinely present in the active chart's real rows
    const venusAsc = rows.find((r) => /venus/i.test(r.textContent || "") && /(asc|rising)/i.test(r.textContent || ""));
    if (venusAsc) return venusAsc;
    // Otherwise prefer any real two-body planetary aspect row over a retrograde row
    const twoBody = rows.find(
      (r) => r.dataset.transitKind !== "retrograde" && !/\bretrograde\b|\u211e/i.test(r.textContent || "")
    );
    return twoBody || rows[0];
  }

  function resolveCompassDemoPointTarget(slotKey) {
    if (typeof getCompassDemoTargets === "function") {
      try {
        const info = getCompassDemoTargets();
        const screen = slotKey === "B" ? info?.screenB : info?.screenA;
        const label = slotKey === "B" ? info?.labelB : info?.labelA;
        if (screen && screen.visible && toFiniteNumberOrNull(screen.clientX) !== null && toFiniteNumberOrNull(screen.clientY) !== null) {
          return {
            target: { kind: "point", clientX: screen.clientX, clientY: screen.clientY, radius: 26 },
            label: label || (slotKey === "B" ? "Target B" : "Target A"),
            onSky: true,
          };
        }
        return {
          target: findFirstVisibleTarget(["#mobile-compass-stage", "#compass-drawer", "#btn-mobile-compass-orb", "#desktop-compass-orb"]),
          label: label || (slotKey === "B" ? "Target B" : "Target A"),
          onSky: false,
        };
      } catch {
        // Fallback cleanly below
      }
    }
    return {
      target: findFirstVisibleTarget(["#mobile-compass-stage", "#compass-drawer", "#btn-mobile-compass-orb", "#desktop-compass-orb"]),
      label: slotKey === "B" ? "Target B" : "Target A",
      onSky: false,
    };
  }

  function cleanupTourDemos({ keepMapFrame = false } = {}) {
    clearDemoTimers();
    clearChoreoVisuals();
    if (tourAutoStartedPlay) {
      setTourMotionPlaying(false);
    }
    tourAutoStartedPlay = false;

    if (tourPreDemoVeil) {
      const restoreVeil = tourPreDemoVeil;
      tourPreDemoVeil = null;
      const layerMap = { stars: "stars", veiled: "veiled", deep: "deepSky" };
      if (layerMap[restoreVeil]) {
        toggleTourViewLayer(layerMap[restoreVeil], true);
      } else if (typeof onSetSkyVeil === "function") {
        try { onSetSkyVeil(restoreVeil); } catch { /* non-fatal */ }
      }
    }
    restoreTourTheme();
    restoreTourSkyView();
    closeTourViewMenu();
    if (!keepMapFrame) {
      emitTourMapFrame(null, { force: true });
    }

    try { onOpenSavedMoments?.(false); } catch { /* non-fatal */ }
    try { onOpenCalendarJournal?.(false); } catch { /* non-fatal */ }
    try { onOpenOrbitalView?.(false); } catch { /* non-fatal */ }
    try { onOpenReadingPanel?.(false); } catch { /* non-fatal */ }
    try { onOpenDesktopPanel?.(null); } catch { /* non-fatal */ }
    try { onSetMobileDockExpanded?.(false); } catch { /* non-fatal */ }
    if (typeof onDemoCompass === "function") {
      try { onDemoCompass(false); } catch { /* non-fatal */ }
    }
    if (typeof onCleanupTourDemos === "function") {
      try {
        onCleanupTourDemos();
      } catch {
        // Non-fatal
      }
    }
  }

  function renderGestureCueHtml(kind, label) {
    const safeLabel = escapeHtml(label || "");
    if (kind === "drag-vertical") {
      return `
        <span class="ob-cue-glyph ob-cue-glyph--drag-v" aria-hidden="true">
          <span class="ob-cue-arrow-up">&#x25B4;</span>
          <span class="ob-cue-track-v"><i class="ob-cue-bead-v"></i></span>
          <span class="ob-cue-arrow-dn">&#x25BE;</span>
        </span>
        ${safeLabel ? `<span class="ob-cue-label">${safeLabel}</span>` : ""}
      `;
    }
    if (kind === "drag-horizontal") {
      return `
        <span class="ob-cue-glyph ob-cue-glyph--drag-h" aria-hidden="true">
          <span class="ob-cue-arrow-lt">&#x25C2;</span>
          <span class="ob-cue-track-h"><i class="ob-cue-bead-h"></i></span>
          <span class="ob-cue-arrow-rt">&#x25B8;</span>
        </span>
        ${safeLabel ? `<span class="ob-cue-label">${safeLabel}</span>` : ""}
      `;
    }
    if (kind === "scroll-vertical") {
      return `
        <span class="ob-cue-glyph ob-cue-glyph--scroll" aria-hidden="true">
          <span class="ob-cue-track-v"><i class="ob-cue-bead-v ob-cue-bead-scroll"></i></span>
          <span class="ob-cue-chev-stack">&#x25BE;</span>
        </span>
        ${safeLabel ? `<span class="ob-cue-label">${safeLabel}</span>` : ""}
      `;
    }
    if (kind === "pinch-spin") {
      return `
        <span class="ob-cue-glyph ob-cue-glyph--pinch" aria-hidden="true">
          <span class="ob-cue-arrow-lt">&#x25C2;</span>
          <i class="ob-cue-dot"></i>
          <span class="ob-cue-arrow-rt">&#x25B8;</span>
        </span>
        ${safeLabel ? `<span class="ob-cue-label">${safeLabel}</span>` : ""}
      `;
    }
    if (kind === "merch") {
      return `
        <span class="ob-cue-glyph ob-cue-glyph--merch" aria-hidden="true">&#x2726;</span>
        ${safeLabel ? `<span class="ob-cue-label">${safeLabel}</span>` : ""}
      `;
    }
    return `
      <span class="ob-cue-glyph ob-cue-glyph--tap" aria-hidden="true">
        <i class="ob-cue-ring ob-cue-ring--1"></i>
        <i class="ob-cue-ring ob-cue-ring--2"></i>
        <i class="ob-cue-dot"></i>
      </span>
      ${safeLabel ? `<span class="ob-cue-label">${safeLabel}</span>` : ""}
    `;
  }

  function applyStepDemo(step, { isDesktop = false } = {}) {
    clearDemoTimers();
    clearChoreoVisuals();
    if (!step) return;

    // Cleanly restore any transient View / Theme / 3D Tarot state left from an interrupted step
    restoreTourTheme();
    restoreTourSkyView();
    if (tourPreDemoVeil) {
      const prevVeil = tourPreDemoVeil;
      tourPreDemoVeil = null;
      const layerMap = { stars: "stars", veiled: "veiled", deep: "deepSky" };
      if (layerMap[prevVeil]) toggleTourViewLayer(layerMap[prevVeil], true);
      else if (typeof onSetSkyVeil === "function") {
        try { onSetSkyVeil(prevVeil); } catch { /* non-fatal */ }
      }
    }
    closeTourViewMenu();

    const introHold = Number(step.introHoldMs) > 0 ? Number(step.introHoldMs) : 2500;
    const dissolveBeat = () => {
      if (!tourUserPinnedCaption) setTourStage("choreo");
    };

    // Snap cleanly back to scripted state on both desktop & mobile even if user tapped around during previous step
    if (typeof onSnapTourScript === "function") {
      try {
        onSnapTourScript(step.id);
      } catch {
        // Non-fatal
      }
    }

    if (step.id === "your-sky") {
      setTourMotionPlaying(false);
      try { onOpenDesktopPanel?.(null); } catch { /* non-fatal */ }
      try { onOpenReadingPanel?.(false); } catch { /* non-fatal */ }
      try { onOpenOrbitalView?.(false); } catch { /* non-fatal */ }
      try { onOpenSavedMoments?.(false); } catch { /* non-fatal */ }
      try { onOpenCalendarJournal?.(false); } catch { /* non-fatal */ }
      try { onSetMobileDockExpanded?.(false); } catch { /* non-fatal */ }
      if (typeof onDemoCompass === "function") {
        try { onDemoCompass(false); } catch { /* non-fatal */ }
      }
      const modeGroupSel = isDesktop ? "#fs-control-bar .fs-pill-group" : "#mobile-crown .mobile-mode-nav";
      const birthTabSel = isDesktop ? '#fs-control-bar [data-fs-mode="birth"]' : '#mobile-crown [data-mobile-mode="birth"]';
      const todayTabSel = isDesktop ? '#fs-control-bar [data-fs-mode="local"]' : '#mobile-crown [data-mobile-mode="local"]';
      const planetsToggleSel = isDesktop
        ? '#view-orb-instrument [data-orb-layer="tonight"]'
        : '#mobile-view-orb [data-m-orb-layer="tonight"]';
      const natalToggleSel = isDesktop
        ? '#view-orb-instrument [data-orb-layer="birth"]'
        : '#mobile-view-orb [data-m-orb-layer="birth"]';
      const viewOrbSel = isDesktop ? "#view-orb-instrument" : "#mobile-view-orb";
      setSpotTarget(modeGroupSel);

      runChoreoBeats([
        { waitMs: introHold, run: dissolveBeat },
        {
          waitMs: 450,
          run: () => {
            setSpotTarget(birthTabSel);
            setGestureCue({ kind: "tap", label: "Tap Birth Sky", target: birthTabSel });
          },
        },
        {
          waitMs: 1300,
          run: () => {
            try { onSetSkyMode?.("birth"); } catch { /* non-fatal */ }
            setGestureCue({ kind: "tap", label: "Gold = birth planets", target: birthTabSel });
            renderInteractiveTryControls(step);
          },
        },
        {
          waitMs: 1700,
          run: () => {
            try { onSetSkyMode?.("local"); } catch { /* non-fatal */ }
            setSpotTarget(todayTabSel);
            setGestureCue({ kind: "tap", label: "Cyan = live planets", target: todayTabSel });
            renderInteractiveTryControls(step);
          },
        },
        {
          waitMs: 1300,
          run: () => {
            openTourViewMenu();
            setSpotTarget(viewOrbSel, { isOrb: true });
            setGestureCue({ kind: "tap", label: "Open View for planet toggles", target: viewOrbSel, isOrb: true });
          },
        },
        {
          waitMs: 700,
          run: () => {
            toggleTourViewLayer("planets", true);
            toggleTourViewLayer("natal", true);
            const planetsEl = findFirstVisibleTarget([planetsToggleSel, viewOrbSel]);
            const natalEl = findFirstVisibleTarget([natalToggleSel]);
            setSpotTarget(planetsEl);
            if (natalEl) setSecondaryTarget(natalEl);
            addToggleGlowHighlights([planetsToggleSel, natalToggleSel]);
            setGestureCue({ kind: "tap", label: "Toggle live cyan & gold birth planets", target: planetsEl });
          },
        },
        {
          waitMs: 1700,
          run: () => {
            const natalEl = findFirstVisibleTarget([natalToggleSel, viewOrbSel]);
            const planetsEl = findFirstVisibleTarget([planetsToggleSel]);
            setSpotTarget(natalEl);
            if (planetsEl) setSecondaryTarget(planetsEl);
            addToggleGlowHighlights([planetsToggleSel, natalToggleSel]);
            setGestureCue({ kind: "tap", label: "Highlight or hide birth planets", target: natalEl });
          },
        },
        {
          waitMs: 1500,
          run: () => {
            closeTourViewMenu();
            clearDemoPulseHighlights();
            setSecondaryTarget(null);
            demoTourZoomSpinReset();
            const skyEl = findFirstVisibleTarget(["#heavens-canvas", "#poster-viewport-slot"]);
            setSpotTarget(null);
            setGestureCue({
              kind: "pinch-spin",
              label: "Zoom in, spin the sky around, and tap North to snap right back.",
              target: skyEl,
              side: "inside-bottom",
            });
          },
        },
        {
          waitMs: 2000,
          run: () => {
            const northBtn = findFirstVisibleTarget([".m-collar-north-reset", "#heavens-canvas"]);
            setSpotTarget(northBtn, { isOrb: Boolean(northBtn?.classList?.contains("m-collar-north-reset")) });
            setGestureCue({ kind: "tap", label: "Tap North to snap right back", target: northBtn });
          },
        },
        {
          waitMs: 1300,
          run: () => {
            setSpotTarget(modeGroupSel);
            setSecondaryTarget(null);
            setGestureCue(null);
            renderInteractiveTryControls(step);
          },
        },
      ]);
      return;
    }

    if (step.id === "reading-aspects" || step.id === "daily-reading") {
      setTourMotionPlaying(false);
      try { onOpenOrbitalView?.(false); } catch { /* non-fatal */ }
      try { onOpenSavedMoments?.(false); } catch { /* non-fatal */ }
      try { onOpenCalendarJournal?.(false); } catch { /* non-fatal */ }
      if (typeof onDemoCompass === "function") {
        try { onDemoCompass(false); } catch { /* non-fatal */ }
      }
      if (!isDesktop) {
        try { onCloseMobileDock?.(); } catch { /* non-fatal */ }
      }
      const triggerSel = isDesktop ? "#btn-fs-reading" : '#mobile-glyph-dock [data-dock-panel="reading"]';
      let demoAspectRow = null;
      let aspectOpened = false;
      setSpotTarget(triggerSel);

      runChoreoBeats([
        { waitMs: introHold, run: dissolveBeat },
        {
          waitMs: 450,
          run: () => {
            setSpotTarget(triggerSel);
            setGestureCue({ kind: "tap", label: isDesktop ? "Click Reading" : "Tap Reading", target: triggerSel });
          },
        },
        {
          waitMs: 1400,
          run: () => {
            if (isDesktop) {
              if (typeof onOpenDesktopPanel === "function") {
                try { onOpenDesktopPanel("reading"); } catch { /* non-fatal */ }
              } else {
                try { onOpenReadingPanel?.(true); } catch { /* non-fatal */ }
              }
            } else {
              try { onOpenMobileDock?.("reading"); } catch { /* non-fatal */ }
            }
            const nestedNav = document.getElementById("reading-nested-nav");
            const backBtn = document.getElementById("btn-reading-back");
            if (nestedNav && !nestedNav.hidden && backBtn) {
              try { backBtn.click(); } catch { /* non-fatal */ }
            }
            setGestureCue(null);
            scheduleReposition();
          },
        },
        {
          waitMs: 850,
          run: () => {
            if (!isDesktop) {
              const handleEl = findFirstVisibleTarget(["#mobile-sheet-handle", "#mobile-sheet-head"]);
              setSpotTarget(handleEl);
              setGestureCue({ kind: "drag-vertical", label: "Pull up & down here", target: handleEl });
            } else {
              const pTab = findFirstVisibleTarget(['[data-reading-mode="personal"]', "#fs-floating-panel"]);
              setSpotTarget(pTab);
              setGestureCue({ kind: "tap", label: "Personal transits", target: pTab });
            }
          },
        },
        {
          waitMs: isDesktop ? 1300 : 1700,
          run: () => {
            const personalTab = findFirstVisibleTarget(['[data-reading-mode="personal"]']);
            if (personalTab) {
              personalTab.click();
              setSpotTarget(personalTab);
              setGestureCue({ kind: "tap", label: "Personal", target: personalTab });
            } else {
              const globalTab = findFirstVisibleTarget(['[data-reading-mode="global"]']);
              if (globalTab) {
                globalTab.click();
                setSpotTarget(globalTab);
                setGestureCue({ kind: "tap", label: "Sky Weather", target: globalTab });
              }
            }
          },
        },
        {
          waitMs: 1100,
          run: () => {
            const scrollContainer = isDesktop
              ? (document.getElementById("fs-floating-body") || document.getElementById("st-reading-body"))
              : document.getElementById("mobile-sheet-body");
            demoAspectRow = findPreferredAspectRow();
            if (!demoAspectRow) {
              const globalTab = findFirstVisibleTarget(['[data-reading-mode="global"]']);
              if (globalTab) {
                globalTab.click();
                demoAspectRow = findPreferredAspectRow();
              }
            }
            if (scrollContainer && demoAspectRow) {
              const cRect = scrollContainer.getBoundingClientRect();
              const rRect = demoAspectRow.getBoundingClientRect();
              const targetTop = scrollContainer.scrollTop + (rRect.top - cRect.top) - Math.max(24, cRect.height * 0.25);
              smoothScrollEl(scrollContainer, targetTop);
              setSpotTarget(scrollContainer);
              setGestureCue({ kind: "scroll-vertical", label: "Scroll categories", target: demoAspectRow });
            } else if (scrollContainer) {
              setSpotTarget(scrollContainer);
              setGestureCue({ kind: "tap", label: "No active aspects today", target: scrollContainer, side: "inside-center" });
            }
          },
        },
        {
          waitMs: 1300,
          run: () => {
            demoAspectRow = findPreferredAspectRow();
            if (demoAspectRow) {
              setSpotTarget(demoAspectRow);
              setGestureCue({ kind: "tap", label: "Tap aspect to expand", target: demoAspectRow });
            }
          },
        },
        {
          waitMs: 1400,
          run: () => {
            demoAspectRow = demoAspectRow && isElementVisuallyRendered(demoAspectRow)
              ? demoAspectRow
              : findPreferredAspectRow();
            if (demoAspectRow) {
              aspectOpened = true;
              demoAspectRow.click();
              renderInteractiveTryControls(step);
            }
          },
        },
        {
          waitMs: 550,
          run: () => {
            const diagEl = findFirstVisibleTarget([".reading-wheel-wrap", ".reading-rx-diagram-wrap", "#sky-demo-stage", ".reading-formula-strip", "#st-reading-body"]);
            if (diagEl) {
              setSpotTarget(diagEl);
              setSecondaryTarget("#heavens-canvas");
              setGestureCue({ kind: "tap", label: "Live map & diagram", target: diagEl });
            }
          },
        },
        {
          waitMs: 2400,
          run: () => {
            if (!aspectOpened) return;
            const collapseTarget = findFirstVisibleTarget([
              ".reading-hero.is-collapsible",
              "#btn-reading-collapse",
              "#btn-reading-back",
            ]);
            if (collapseTarget) {
              setSpotTarget(collapseTarget);
              setSecondaryTarget(null);
              const isHero = collapseTarget.classList.contains("is-collapsible");
              setGestureCue({
                kind: "tap",
                label: isHero ? "Tap header to collapse" : "Back to list",
                target: collapseTarget,
                side: "below",
              });
            }
          },
        },
        {
          waitMs: 1600,
          run: () => {
            if (!aspectOpened) return;
            const collapseTarget = findFirstVisibleTarget([
              ".reading-hero.is-collapsible",
              "#btn-reading-collapse",
              "#btn-reading-back",
            ]);
            if (collapseTarget) {
              collapseTarget.click();
              aspectOpened = false;
              renderInteractiveTryControls(step);
            }
            const aspectsTab = !isDesktop ? findFirstVisibleTarget(['#mobile-glyph-dock [data-dock-panel="aspects"]']) : null;
            if (aspectsTab) {
              setSpotTarget(aspectsTab);
              setGestureCue({ kind: "tap", label: "All Aspects live here", target: aspectsTab });
            } else {
              setSpotTarget(isDesktop ? "#fs-floating-panel" : "#mobile-sheet");
              setGestureCue(null);
            }
          },
        },
      ]);
      return;
    }

    if (step.id === "birth-chart") {
      setTourMotionPlaying(false);
      try { onOpenOrbitalView?.(false); } catch { /* non-fatal */ }
      try { onOpenSavedMoments?.(false); } catch { /* non-fatal */ }
      try { onOpenCalendarJournal?.(false); } catch { /* non-fatal */ }
      if (typeof onDemoCompass === "function") {
        try { onDemoCompass(false); } catch { /* non-fatal */ }
      }
      if (!isDesktop) {
        try { onCloseMobileDock?.(); } catch { /* non-fatal */ }
      }
      const triggerSel = isDesktop ? "#btn-fs-chart" : '#mobile-glyph-dock [data-dock-panel="chart"]';
      setSpotTarget(triggerSel);

      runChoreoBeats([
        { waitMs: introHold, run: dissolveBeat },
        {
          waitMs: 450,
          run: () => {
            setSpotTarget(triggerSel);
            setGestureCue({ kind: "tap", label: isDesktop ? "Click Chart" : "Tap Chart", target: triggerSel });
          },
        },
        {
          waitMs: 1400,
          run: () => {
            if (isDesktop) {
              try { onOpenDesktopPanel?.("chart"); } catch { /* non-fatal */ }
            } else {
              try { onOpenMobileDock?.("chart"); } catch { /* non-fatal */ }
            }
            setGestureCue(null);
          },
        },
        {
          waitMs: 900,
          run: () => {
            if (!isDesktop) {
              const handleEl = findFirstVisibleTarget(["#mobile-sheet-handle", "#mobile-sheet-head"]);
              setSpotTarget(handleEl);
              setGestureCue({ kind: "drag-vertical", label: "Pull up & down here", target: handleEl });
            }
          },
        },
        {
          waitMs: isDesktop ? 300 : 1900,
          run: () => {
            const scroller = isDesktop
              ? (document.getElementById("fs-floating-body") || document.getElementById("st-natal-plate"))
              : document.getElementById("mobile-sheet-body");
            if (scroller) {
              smoothScrollEl(scroller, 220);
              setSpotTarget(scroller);
              setGestureCue({ kind: "scroll-vertical", label: "Scroll placements & houses", target: scroller });
            }
          },
        },
        {
          waitMs: 2400,
          run: () => {
            const scroller = isDesktop
              ? document.getElementById("fs-floating-body")
              : document.getElementById("mobile-sheet-body");
            if (scroller) smoothScrollEl(scroller, 0);
            const editBtn = findFirstVisibleTarget(["#btn-fs-edit-birth", ".natal-birth-stamp-btn", "#mobile-sheet"]);
            setSpotTarget(editBtn);
            setGestureCue({ kind: "tap", label: "Cast your own chart", target: editBtn });
            renderInteractiveTryControls(step);
          },
        },
      ]);
      return;
    }

    if (step.id === "sky-key") {
      setTourMotionPlaying(false);
      try { onOpenOrbitalView?.(false); } catch { /* non-fatal */ }
      try { onOpenSavedMoments?.(false); } catch { /* non-fatal */ }
      try { onOpenCalendarJournal?.(false); } catch { /* non-fatal */ }
      if (typeof onDemoCompass === "function") {
        try { onDemoCompass(false); } catch { /* non-fatal */ }
      }
      if (!isDesktop) {
        try { onCloseMobileDock?.(); } catch { /* non-fatal */ }
      }
      const triggerSel = isDesktop ? "#btn-fs-ephemeris" : '#mobile-glyph-dock [data-dock-panel="skykey"]';
      setSpotTarget(triggerSel);

      runChoreoBeats([
        { waitMs: introHold, run: dissolveBeat },
        {
          waitMs: 450,
          run: () => {
            setSpotTarget(triggerSel);
            setGestureCue({ kind: "tap", label: isDesktop ? "Click Sky Key" : "Tap Sky Key", target: triggerSel });
          },
        },
        {
          waitMs: 1400,
          run: () => {
            if (isDesktop) {
              try { onOpenDesktopPanel?.("ephemeris"); } catch { /* non-fatal */ }
            } else {
              try { onOpenMobileDock?.("skykey"); } catch { /* non-fatal */ }
            }
            setGestureCue(null);
          },
        },
        {
          waitMs: 800,
          run: () => {
            const scroller = isDesktop
              ? document.getElementById("fs-floating-body")
              : document.getElementById("mobile-sheet-body");
            if (scroller) {
              smoothScrollEl(scroller, 160);
              setSpotTarget(scroller);
              setGestureCue({ kind: "scroll-vertical", label: "Scroll planets & stars", target: scroller });
            }
          },
        },
        {
          waitMs: 2100,
          run: () => {
            const scroller = isDesktop
              ? document.getElementById("fs-floating-body")
              : document.getElementById("mobile-sheet-body");
            if (scroller) smoothScrollEl(scroller, 0);
            const livePip = findFirstVisibleTarget([".ephem-vis-pip--live-up", isDesktop ? "#fs-floating-panel" : "#mobile-sheet"]);
            setSpotTarget(livePip);
            setGestureCue({ kind: "tap", label: "Glowing dot = above horizon", target: livePip });
          },
        },
      ]);
      return;
    }

    if (step.id === "timeline-speed" || step.id === "instruments-time") {
      try { onOpenDesktopPanel?.(null); } catch { /* non-fatal */ }
      try { onOpenReadingPanel?.(false); } catch { /* non-fatal */ }
      try { onOpenOrbitalView?.(false); } catch { /* non-fatal */ }
      try { onOpenSavedMoments?.(false); } catch { /* non-fatal */ }
      try { onOpenCalendarJournal?.(false); } catch { /* non-fatal */ }
      try { onSetMobileDockExpanded?.(false); } catch { /* non-fatal */ }
      if (typeof onDemoCompass === "function") {
        try { onDemoCompass(false); } catch { /* non-fatal */ }
      }
      try { onSelectOutlookRange?.("daily"); } catch { /* non-fatal */ }
      const railSel = isDesktop ? "#studio-rail" : "#mobile-edge-timeline";
      const playSel = isDesktop ? "#btn-play" : "#mobile-edge-timeline .m-edge-inline-play, #mobile-edge-timeline .m-edge-play-btn";
      setSpotTarget(railSel);

      runChoreoBeats([
        { waitMs: introHold, run: dissolveBeat },
        {
          waitMs: 500,
          run: () => {
            setSpotTarget(railSel);
            setGestureCue({ kind: "drag-horizontal", label: "Drag across time", target: railSel });
          },
        },
        {
          waitMs: 2200,
          run: () => {
            setSpotTarget(playSel);
            setGestureCue({ kind: "tap", label: "Tap Play", target: playSel });
          },
        },
        {
          waitMs: 1200,
          run: () => {
            setTourMotionPlaying(true);
            setSpotTarget(railSel);
            setGestureCue({ kind: "drag-horizontal", label: "Planets shifting live", target: railSel });
            renderInteractiveTryControls(step);
          },
        },
      ]);
      return;
    }

    if (step.id === "compass-explore") {
      setTourMotionPlaying(false);
      try { onOpenDesktopPanel?.(null); } catch { /* non-fatal */ }
      try { onOpenReadingPanel?.(false); } catch { /* non-fatal */ }
      try { onOpenOrbitalView?.(false); } catch { /* non-fatal */ }
      try { onOpenSavedMoments?.(false); } catch { /* non-fatal */ }
      try { onOpenCalendarJournal?.(false); } catch { /* non-fatal */ }
      try { onSetMobileDockExpanded?.(false); } catch { /* non-fatal */ }
      if (typeof onDemoCompass === "function") {
        try { onDemoCompass(false); } catch { /* non-fatal */ }
      }
      const orbSel = isDesktop ? "#desktop-compass-orb" : "#btn-mobile-compass-orb";
      const viewOrbSel = isDesktop ? "#view-orb-instrument" : "#mobile-view-orb";
      const starsSel = isDesktop ? '#view-orb-instrument [data-orb-veil="stars"]' : '#mobile-view-orb [data-m-orb-veil="stars"]';
      const veiledSel = isDesktop ? '#view-orb-instrument [data-orb-veil="veiled"]' : '#mobile-view-orb [data-m-orb-veil="veiled"]';
      const deepSkySel = isDesktop ? '#view-orb-instrument [data-orb-veil="deep"]' : '#mobile-view-orb [data-m-orb-veil="deep"]';
      const mapTextSel = isDesktop
        ? "#view-orb-instrument .d-orb-row--text"
        : "#mobile-view-orb .m-orb-map-text-row, #mobile-view-orb .m-orb-text-row";
      const themeSwatchesSel = isDesktop
        ? "#desktop-theme-dropdown, #view-orb-instrument"
        : '#mobile-view-orb [data-m-orb-ring="primary"], #mobile-view-orb';
      const wheelViewSel = isDesktop
        ? '#view-orb-instrument [data-orb-view="wheel"], [data-app-view="wheel"], #natal-wheel-stage'
        : '#mobile-view-orb [data-m-orb-view="wheel"], #natal-wheel-stage, #heavens-canvas';
      const demoThemeIds = ["GILDED_OBSIDIAN", "ROSE_AMETHYST", "CELESTIAL_EMERALD"];
      setSpotTarget(orbSel, { isOrb: true });

      runChoreoBeats([
        { waitMs: introHold, run: dissolveBeat },
        {
          waitMs: 450,
          run: () => {
            setSpotTarget(orbSel, { isOrb: true });
            setGestureCue({ kind: "tap", label: isDesktop ? "Click Compass" : "Tap Compass", target: orbSel, isOrb: true });
          },
        },
        {
          waitMs: 1100,
          run: () => {
            if (typeof onDemoCompass === "function") {
              try { onDemoCompass(true, { stage: "open" }); } catch { /* non-fatal */ }
            } else {
              setTourCompassOpen(true);
            }
            setSpotTarget(isDesktop ? "#compass-drawer" : "#mobile-compass-stage");
            setGestureCue(null);
            renderInteractiveTryControls(step);
            scheduleReposition();
          },
        },
        {
          waitMs: 800,
          run: () => {
            const pA = resolveCompassDemoPointTarget("A");
            setSpotTarget(pA.target, { isOrb: pA.onSky });
            setSecondaryTarget(isDesktop ? "#compass-drawer" : "#mobile-compass-stage");
            setGestureCue({ kind: "tap", label: `1 \u00b7 Select ${pA.label}`, target: pA.target, isOrb: pA.onSky });
          },
        },
        {
          waitMs: 1200,
          run: () => {
            if (typeof onDemoCompass === "function") {
              try { onDemoCompass(true, { stage: "pickA" }); } catch { /* non-fatal */ }
            }
            setSpotTarget(isDesktop ? "#compass-drawer" : "#mobile-compass-stage");
            setGestureCue(null);
            renderInteractiveTryControls(step);
            scheduleReposition();
          },
        },
        {
          waitMs: 800,
          run: () => {
            const pB = resolveCompassDemoPointTarget("B");
            setSpotTarget(pB.target, { isOrb: pB.onSky });
            setSecondaryTarget(isDesktop ? "#compass-drawer" : "#mobile-compass-stage");
            setGestureCue({ kind: "tap", label: `2 \u00b7 Select ${pB.label}`, target: pB.target, isOrb: pB.onSky });
          },
        },
        {
          waitMs: 1200,
          run: () => {
            if (typeof onDemoCompass === "function") {
              try { onDemoCompass(true, { stage: "pickB" }); } catch { /* non-fatal */ }
            }
            const readoutEl = findFirstVisibleTarget([isDesktop ? "#compass-drawer" : "#mobile-compass-stage"]);
            setSpotTarget(readoutEl);
            setSecondaryTarget(null);
            setGestureCue({ kind: "tap", label: "Exact angle live on map", target: readoutEl, side: "above" });
            renderInteractiveTryControls(step);
          },
        },
        {
          waitMs: 1700,
          run: () => {
            setTourCompassOpen(false);
            tourPreDemoVeil = readHostUiState().skyVeilMode || "veiled";
            openTourViewMenu();
            const vTarget = findFirstVisibleTarget([viewOrbSel]);
            setSpotTarget(vTarget, { isOrb: true });
            setSecondaryTarget(null);
            setGestureCue({ kind: "tap", label: "View \u00b7 Layers, Text & Themes", target: vTarget, isOrb: true });
          },
        },
        {
          waitMs: 750,
          run: () => {
            toggleTourViewLayer("stars", true);
            const el = findFirstVisibleTarget([starsSel, viewOrbSel]);
            setSpotTarget(el);
            setGestureCue({ kind: "tap", label: "Stars \u00b7 pure starfield", target: el });
          },
        },
        {
          waitMs: 1100,
          run: () => {
            toggleTourViewLayer("veiled", true);
            const el = findFirstVisibleTarget([veiledSel, viewOrbSel]);
            setSpotTarget(el);
            setGestureCue({ kind: "tap", label: "Veiled \u00b7 constellations behind stars", target: el });
          },
        },
        {
          waitMs: 1100,
          run: () => {
            toggleTourViewLayer("deepSky", true);
            const el = findFirstVisibleTarget([deepSkySel, viewOrbSel]);
            setSpotTarget(el);
            setGestureCue({ kind: "tap", label: "Deep Sky \u00b7 full detailed view", target: el });
          },
        },
        {
          waitMs: 1550,
          run: () => {
            const restoreVeil = tourPreDemoVeil || "veiled";
            tourPreDemoVeil = null;
            const layerMap = { stars: "stars", veiled: "veiled", deep: "deepSky" };
            if (layerMap[restoreVeil]) toggleTourViewLayer(layerMap[restoreVeil], true);
            else if (typeof onSetSkyVeil === "function") {
              try { onSetSkyVeil(restoreVeil); } catch { /* non-fatal */ }
            }
            const textRowEl = findFirstVisibleTarget([mapTextSel, viewOrbSel]);
            setSpotTarget(textRowEl);
            setGestureCue({ kind: "drag-horizontal", label: "Slide here to increase map text size", target: textRowEl });
          },
        },
        {
          waitMs: 1500,
          run: () => {
            previewTourThemes(demoThemeIds);
            const swatchEl = findFirstVisibleTarget([themeSwatchesSel, viewOrbSel]);
            setSpotTarget(swatchEl);
            setGestureCue({
              kind: "tap",
              label: formatTourThemesCue({ nativeIOS: Boolean(isNativeIOSFn()) }),
              target: swatchEl,
            });
          },
        },
        {
          waitMs: 2100,
          run: () => {
            restoreTourTheme();
            closeTourViewMenu();
            tourActivatedViewDemo = true;
            try { onSetAppView?.("wheel"); } catch { /* non-fatal */ }
            const wheelEl = findFirstVisibleTarget([wheelViewSel, "#heavens-canvas"]);
            setSpotTarget(null);
            setSecondaryTarget(null);
            setGestureCue({ kind: "tap", label: "Natal Wheel \u00b7 classic chart view", target: wheelEl, side: "inside-bottom" });
          },
        },
        {
          waitMs: 1700,
          run: () => {
            demoTourTarotCamera();
            const skyEl = findFirstVisibleTarget(["#heavens-canvas", "#poster-viewport-slot"]);
            setSpotTarget(null);
            setSecondaryTarget(null);
            setGestureCue({
              kind: "merch",
              label: "Take any of these designs into our merch store: wall art, tees, and tarot cards.",
              target: skyEl,
              side: "inside-bottom",
            });
          },
        },
        {
          waitMs: 2600,
          run: () => {
            restoreTourSkyView();
            setSpotTarget(findFirstVisibleTarget([viewOrbSel]), { isOrb: true });
            setGestureCue(null);
            renderInteractiveTryControls(step);
          },
        },
      ]);
      return;
    }

    if (step.id === "calendar-journal") {
      setTourMotionPlaying(false);
      setTourCompassOpen(false);
      try { onOpenDesktopPanel?.(null); } catch { /* non-fatal */ }
      try { onOpenReadingPanel?.(false); } catch { /* non-fatal */ }
      try { onOpenOrbitalView?.(false); } catch { /* non-fatal */ }
      try { onOpenSavedMoments?.(false); } catch { /* non-fatal */ }
      if (!isDesktop) {
        try { onCloseMobileDock?.(); } catch { /* non-fatal */ }
      }
      const triggerSel = isDesktop ? "#desktop-calendar-trigger" : '#mobile-glyph-dock [data-dock-panel="journal"]';
      setSpotTarget(triggerSel);

      runChoreoBeats([
        { waitMs: introHold, run: dissolveBeat },
        {
          waitMs: 450,
          run: () => {
            setSpotTarget(triggerSel);
            setGestureCue({ kind: "tap", label: isDesktop ? "Click Calendar & Journal" : "Tap Journal", target: triggerSel });
          },
        },
        {
          waitMs: 1400,
          run: () => {
            try { onOpenCalendarJournal?.(true, { view: "calendar" }); } catch { /* non-fatal */ }
            renderInteractiveTryControls(step);
          },
        },
        {
          waitMs: 1000,
          run: () => {
            const calTabs = findFirstVisibleTarget([
              isDesktop ? "#desktop-calendar-journal-drawer .cj-grid" : "#mobile-calendar-journal-pane .cj-grid",
              isDesktop ? "#desktop-calendar-journal-drawer .cj-tabs" : "#mobile-calendar-journal-pane .cj-tabs",
              isDesktop ? "#desktop-calendar-journal-drawer" : "#mobile-calendar-journal-pane",
              "#mobile-sheet",
            ]);
            setSpotTarget(calTabs);
            setGestureCue({ kind: "tap", label: "Double-tap any day to jump right in", target: calTabs, side: "above" });
          },
        },
        {
          waitMs: 2500,
          run: () => {
            try { onOpenCalendarJournal?.(true, { view: "journal" }); } catch { /* non-fatal */ }
            const noteArea = findFirstVisibleTarget([
              isDesktop ? "#desktop-calendar-journal-drawer .cj-journal-textarea" : "#mobile-calendar-journal-pane .cj-journal-textarea",
              isDesktop ? "#desktop-calendar-journal-drawer" : "#mobile-calendar-journal-pane",
            ]);
            setSpotTarget(noteArea);
            setGestureCue({ kind: "tap", label: "Saved skies & private on-device notes", target: noteArea, side: "inside-bottom-right" });
            renderInteractiveTryControls(step);
          },
        },
      ]);
      return;
    }

    if (step.id === "monthly-outlook") {
      try { onOpenReadingPanel?.(false); } catch { /* non-fatal */ }
      try { onOpenOrbitalView?.(false); } catch { /* non-fatal */ }
      try { onOpenSavedMoments?.(false); } catch { /* non-fatal */ }
      if (typeof onDemoCompass === "function") {
        try { onDemoCompass(false); } catch { /* non-fatal */ }
      }
      try { onSelectOutlookRange?.("monthly"); } catch { /* non-fatal */ }
      demoTimers.push(
        setTimeout(() => {
          if (activePhase !== "tour") return;
          setTourMotionPlaying(true);
          renderInteractiveTryControls(step);
        }, 220)
      );
      return;
    }

    if (step.id === "compass-astronomy") {
      setTourMotionPlaying(false);
      try { onOpenReadingPanel?.(false); } catch { /* non-fatal */ }
      try { onOpenOrbitalView?.(false); } catch { /* non-fatal */ }
      try { onOpenSavedMoments?.(false); } catch { /* non-fatal */ }
      setTourCompassOpen(true);
      demoTimers.push(
        setTimeout(() => {
          if (activePhase !== "tour") return;
          renderInteractiveTryControls(step);
          applySpotlightAndPosition();
        }, 160)
      );
      return;
    }

    if (step.id === "themes-veils") {
      setTourMotionPlaying(false);
      setTourCompassOpen(false);
      try { onOpenReadingPanel?.(false); } catch { /* non-fatal */ }
      try { onOpenSavedMoments?.(false); } catch { /* non-fatal */ }
      try { onOpenOrbitalView?.(true); } catch { /* non-fatal */ }
      demoTimers.push(
        setTimeout(() => {
          if (activePhase !== "tour") return;
          applySpotlightAndPosition();
        }, 160)
      );
      return;
    }

    if (step.id === "skysight-print") {
      setTourMotionPlaying(false);
      setTourCompassOpen(false);
      try { onOpenReadingPanel?.(false); } catch { /* non-fatal */ }
      try { onOpenOrbitalView?.(false); } catch { /* non-fatal */ }
      if (isDesktop) {
        try { onOpenSavedMoments?.(true); } catch { /* non-fatal */ }
      } else {
        try { onOpenSavedMoments?.(false); } catch { /* non-fatal */ }
      }
      demoTimers.push(
        setTimeout(() => {
          if (activePhase !== "tour") return;
          applySpotlightAndPosition();
        }, 160)
      );
      return;
    }

    if (step.id === "leda-guide") {
      setTourMotionPlaying(false);
      setTourCompassOpen(false);
      try { onOpenReadingPanel?.(false); } catch { /* non-fatal */ }
      try { onOpenOrbitalView?.(false); } catch { /* non-fatal */ }
      try { onOpenSavedMoments?.(false); } catch { /* non-fatal */ }
    }
  }

  function renderTourDots() {
    if (!tourDotsEl) return;
    tourDotsEl.textContent = "";
    const isMobile = Boolean(isMobileViewport());
    const steps = getActiveTourSteps();
    steps.forEach((step, idx) => {
      const seg = document.createElement("button");
      seg.type = "button";
      seg.className = "ob-tour-seg" + (idx === currentStepIndex ? " is-active" : idx < currentStepIndex ? " is-done" : "");
      seg.setAttribute("role", "tab");
      seg.setAttribute("aria-selected", idx === currentStepIndex ? "true" : "false");
      const label = isMobile
        ? (step.mobileTitle || step.title)
        : (step.desktopTitle || step.title);
      seg.setAttribute("aria-label", `Step ${idx + 1}: ${label}`);
      seg.title = `Step ${idx + 1}: ${label}`;
      seg.addEventListener("click", (e) => {
        e.stopPropagation();
        goToTourStep(idx);
      });
      tourDotsEl.appendChild(seg);
    });
  }

  function renderBigThreeTriad() {
    if (!tourTriadEl) return;
    const summary = typeof getNatalSummary === "function" ? getNatalSummary() : null;
    const saved = loadLocalBirthProfile(storage);
    const isSample = summary?.isSample ?? (!saved || Boolean(saved.isSample));
    const timeUnknown = Boolean(summary?.timeUnknown ?? saved?.timeUnknown);

    const sunText = summary?.sunLabel || "Computing...";
    const moonText = summary?.moonLabel || "Computing...";
    const risingText = timeUnknown
      ? "Requires birth minute"
      : (summary?.risingLabel || "Computing...");

    const badgeText = isSample
      ? "Sample Chart Preview"
      : (summary?.birthStampText || (saved ? `${saved.dateStr} \u00b7 ${saved.label}` : "Your Natal Triad"));

    tourTriadEl.innerHTML = `
      <div class="ob-triad-badge ${isSample ? "is-sample" : ""}">
        <span class="ob-triad-badge-star" aria-hidden="true">&#x2726;</span>
        <span class="ob-triad-badge-text">${escapeHtml(badgeText)}</span>
        <button type="button" class="ob-triad-edit-link">${isSample ? "Enter Mine" : "Edit"}</button>
      </div>
      <div class="ob-triad-grid">
        <div class="ob-triad-cell">
          <span class="ob-triad-icon" aria-hidden="true">${svgRadiantSun({ size: 18, glowing: false })}</span>
          <span class="ob-triad-key">Sun</span>
          <span class="ob-triad-val">${escapeHtml(sunText)}</span>
        </div>
        <div class="ob-triad-cell">
          <span class="ob-triad-icon" aria-hidden="true">${svgLuminousMoon({ size: 18, glowing: false })}</span>
          <span class="ob-triad-key">Moon</span>
          <span class="ob-triad-val">${escapeHtml(moonText)}</span>
        </div>
        <div class="ob-triad-cell ${timeUnknown ? "is-muted" : ""}">
          <span class="ob-triad-icon" aria-hidden="true">${svgRisingHorizonCrest()}</span>
          <span class="ob-triad-key">Rising</span>
          <span class="ob-triad-val">${escapeHtml(risingText)}</span>
        </div>
      </div>
    `;
    tourTriadEl.querySelector(".ob-triad-edit-link")?.addEventListener("click", () => {
      openBirthSetup({ replayTour: true, prefillSaved: true, startAtWelcome: false });
    });
    tourTriadEl.hidden = false;
  }

  function renderInteractiveTryControls(step) {
    if (!tourInteractiveEl) return;
    tourInteractiveEl.textContent = "";
    tourInteractiveEl.hidden = true;

    const kind = step?.interactiveKind;
    if (!kind) return;

    const ui = readHostUiState();

    if (kind === "birth-chart") {
      const sample = isUsingSampleProfile();
      tourInteractiveEl.innerHTML = `
        <span class="ob-tour-try-label">${sample ? "Personalize anytime" : "Your birth chart is active"}</span>
        <div class="ob-tour-try-row">
          <button type="button" class="ob-try-chip ob-try-chip--accent" data-try-cast-birth="true">
            <span aria-hidden="true">&#x2726;</span>
            <span>${sample ? "Cast My Birth Sky" : "Edit Birth Details"}</span>
          </button>
        </div>
      `;
      tourInteractiveEl.querySelector("[data-try-cast-birth]")?.addEventListener("click", () => {
        tourUserInteractedStep = true;
        clearAutoAdvanceTimer();
        const steps = getActiveTourSteps();
        resumeTourAtStepIndex = Math.min(steps.length - 1, currentStepIndex + 1);
        openBirthSetup({
          replayTour: true,
          prefillSaved: !sample,
          startAtWelcome: false,
          mode: sample ? "first" : "edit",
        });
      });
      tourInteractiveEl.hidden = false;
      return;
    }

    if (kind === "sky-mode" && typeof onSetSkyMode === "function") {
      const mode = ui.activeMode === "birth" ? "birth" : "local";
      tourInteractiveEl.innerHTML = `
        <span class="ob-tour-try-label">Try live</span>
        <div class="ob-tour-try-row" role="group" aria-label="Switch sky mode">
          <button type="button" class="ob-try-chip ${mode === "local" ? "is-active" : ""}" data-try-mode="local" aria-pressed="${mode === "local"}">Today&#x2019;s Sky</button>
          <button type="button" class="ob-try-chip ${mode === "birth" ? "is-active" : ""}" data-try-mode="birth" aria-pressed="${mode === "birth"}">Birth Sky</button>
        </div>
      `;
      tourInteractiveEl.querySelectorAll("[data-try-mode]").forEach((btn) => {
        btn.addEventListener("click", () => {
          tourUserInteractedStep = true;
          clearAutoAdvanceTimer();
          onSetSkyMode(btn.dataset.tryMode);
          renderInteractiveTryControls(step);
          scheduleReposition();
        });
      });
      tourInteractiveEl.hidden = false;
      return;
    }

    if (kind === "daily-aspect" && typeof onDemoTopAspect === "function") {
      const lit = Boolean(ui.hasActiveAspectDemo);
      tourInteractiveEl.innerHTML = `
        <span class="ob-tour-try-label">Try live</span>
        <div class="ob-tour-try-row">
          <button type="button" class="ob-try-chip ob-try-chip--accent ${lit ? "is-active" : ""}" data-try-aspect="true" aria-pressed="${lit}">
            <span aria-hidden="true">&#x2726;</span>
            <span>${lit ? "Aspect Beam Lit \u00b7 Clear" : "Trace Top Aspect on Sky"}</span>
          </button>
        </div>
      `;
      tourInteractiveEl.querySelector("[data-try-aspect]")?.addEventListener("click", () => {
        tourUserInteractedStep = true;
        clearAutoAdvanceTimer();
        onDemoTopAspect();
        setTimeout(() => {
          if (activePhase === "tour" && getActiveTourSteps()[currentStepIndex]?.id === step.id) {
            renderInteractiveTryControls(step);
            scheduleReposition();
          }
        }, 80);
      });
      tourInteractiveEl.hidden = false;
      return;
    }

    if (kind === "timeline" && (typeof onTogglePlay === "function" || typeof onSelectOutlookRange === "function")) {
      const playing = Boolean(ui.isPlaying);
      tourInteractiveEl.innerHTML = `
        <span class="ob-tour-try-label">Try live</span>
        <div class="ob-tour-try-row">
          ${typeof onTogglePlay === "function" ? `<button type="button" class="ob-try-chip ob-try-chip--accent ${playing ? "is-active" : ""}" data-try-play="true" aria-pressed="${playing}">${playing ? "&#x275A;&#x275A; Pause Sky" : "&#x25B8; Play Sky Motion"}</button>` : ""}
        </div>
      `;
      tourInteractiveEl.querySelector("[data-try-play]")?.addEventListener("click", () => {
        tourUserInteractedStep = true;
        clearAutoAdvanceTimer();
        onTogglePlay();
        renderInteractiveTryControls(step);
      });
      tourInteractiveEl.hidden = false;
      return;
    }

    if (kind === "calendar-journal" && typeof onOpenCalendarJournal === "function") {
      const activeView = ui.calendarJournalView === "journal" ? "journal" : "calendar";
      tourInteractiveEl.innerHTML = `
        <span class="ob-tour-try-label">Try live</span>
        <div class="ob-tour-try-row" role="group" aria-label="Switch Calendar and Journal view">
          <button type="button" class="ob-try-chip ${activeView === "calendar" ? "is-active" : ""}" data-try-cj-view="calendar" aria-pressed="${activeView === "calendar"}">Calendar</button>
          <button type="button" class="ob-try-chip ${activeView === "journal" ? "is-active" : ""}" data-try-cj-view="journal" aria-pressed="${activeView === "journal"}">Journal</button>
        </div>
      `;
      tourInteractiveEl.querySelectorAll("[data-try-cj-view]").forEach((btn) => {
        btn.addEventListener("click", () => {
          tourUserInteractedStep = true;
          clearAutoAdvanceTimer();
          onOpenCalendarJournal(true, { view: btn.dataset.tryCjView });
          setTimeout(() => {
            if (activePhase === "tour" && getActiveTourSteps()[currentStepIndex]?.id === step.id) {
              renderInteractiveTryControls(step);
              scheduleReposition();
            }
          }, 80);
        });
      });
      tourInteractiveEl.hidden = false;
      return;
    }

    if (kind === "compass" && (typeof onToggleCompass === "function" || typeof onDemoCompass === "function")) {
      const active = Boolean(ui.compassActive);
      tourInteractiveEl.innerHTML = `
        <span class="ob-tour-try-label">Try live</span>
        <div class="ob-tour-try-row">
          <button type="button" class="ob-try-chip ob-try-chip--accent ${active ? "is-active" : ""}" data-try-compass="true" aria-pressed="${active}">
            <span aria-hidden="true">&#x2316;</span>
            <span>${active ? "Compass Active \u00b7 Clear" : "Try Brass Compass"}</span>
          </button>
        </div>
      `;
      tourInteractiveEl.querySelector("[data-try-compass]")?.addEventListener("click", () => {
        tourUserInteractedStep = true;
        clearAutoAdvanceTimer();
        if (typeof onDemoCompass === "function") {
          onDemoCompass(!active);
        } else {
          onToggleCompass?.();
        }
        setTimeout(() => {
          if (activePhase === "tour" && getActiveTourSteps()[currentStepIndex]?.id === step.id) {
            renderInteractiveTryControls(step);
            scheduleReposition();
          }
        }, 80);
      });
      tourInteractiveEl.hidden = false;
      return;
    }

    if (kind === "themes-veils" && typeof onSelectPreset === "function") {
      const activePreset = String(ui.activePresetId || "ASA_SMITH_1850");
      const activeVeil = String(ui.skyVeilMode || "figures");
      const is3d = ui.appView === "relief3d";
      const isMobile = Boolean(isMobileViewport());

      if (isMobile && step.id === "themes-veils") {
        const orbEl = typeof document !== "undefined" ? document.getElementById("mobile-view-orb") : null;
        const orbOpen = Boolean(orbEl?.classList.contains("is-open"));
        tourInteractiveEl.innerHTML = `
          <span class="ob-tour-try-label">Try live</span>
          <div class="ob-tour-try-row">
            ${typeof onOpenOrbitalView === "function" ? `
              <button type="button" class="ob-try-chip ${orbOpen ? "is-active" : ""}" data-try-orbital="true" aria-pressed="${orbOpen}">Toggle Orbital Dial</button>
            ` : ""}
            ${typeof onSetAppView === "function" ? `
              <button type="button" class="ob-try-chip ob-try-chip--accent ${is3d ? "is-active" : ""}" data-try-3d="true" aria-pressed="${is3d}">${is3d ? "Exit 3D Relief" : "3D Relief"}</button>
            ` : ""}
          </div>
        `;
        tourInteractiveEl.querySelector("[data-try-orbital]")?.addEventListener("click", () => {
          const curOpen = Boolean(document.getElementById("mobile-view-orb")?.classList.contains("is-open"));
          onOpenOrbitalView?.(!curOpen);
          setTimeout(() => {
            if (activePhase === "tour" && getActiveTourSteps()[currentStepIndex]?.id === step.id) {
              renderInteractiveTryControls(step);
              scheduleReposition();
            }
          }, 60);
        });
        tourInteractiveEl.querySelector("[data-try-3d]")?.addEventListener("click", () => {
          const cur = readHostUiState();
          onSetAppView?.(cur.appView === "relief3d" ? "sky" : "relief3d");
          renderInteractiveTryControls(step);
          scheduleReposition();
        });
        tourInteractiveEl.hidden = false;
        return;
      }

      const swatchesHtml = TOUR_THEME_SWATCHES.map(
        (t) => `
          <button type="button" class="ob-try-theme-btn ${activePreset === t.presetId ? "is-active" : ""}" data-try-preset="${t.presetId}" aria-pressed="${activePreset === t.presetId}" title="${t.title || `${t.label} theme`}">
            <span class="theme-seal theme-seal--${t.seal}" aria-hidden="true"></span>
            <span>${t.label}</span>
          </button>`
      ).join("");

      tourInteractiveEl.innerHTML = `
        <span class="ob-tour-try-label">Try a theme live (your pick stays active)</span>
        <div class="ob-try-theme-grid" role="group" aria-label="Try sky themes">
          ${swatchesHtml}
        </div>
        <div class="ob-tour-try-row ob-tour-try-row--spaced">
          ${typeof onSetSkyVeil === "function" ? `
            <button type="button" class="ob-try-chip ${activeVeil === "figures" ? "is-active" : ""}" data-try-veil="figures" aria-pressed="${activeVeil === "figures"}">All</button>
            <button type="button" class="ob-try-chip ${activeVeil === "veiled" ? "is-active" : ""}" data-try-veil="veiled" aria-pressed="${activeVeil === "veiled"}">Veiled</button>
            <button type="button" class="ob-try-chip ${activeVeil === "stars" ? "is-active" : ""}" data-try-veil="stars" aria-pressed="${activeVeil === "stars"}">Stars</button>
            <button type="button" class="ob-try-chip ${activeVeil === "planets" ? "is-active" : ""}" data-try-veil="planets" aria-pressed="${activeVeil === "planets"}">Planets</button>
            <button type="button" class="ob-try-chip ${activeVeil === "focus" ? "is-active" : ""}" data-try-veil="focus" aria-pressed="${activeVeil === "focus"}">Focus</button>
          ` : ""}
          ${typeof onSetAppView === "function" ? `
            <button type="button" class="ob-try-chip ob-try-chip--accent ${is3d ? "is-active" : ""}" data-try-3d="true" aria-pressed="${is3d}">${is3d ? "Exit 3D Relief" : "Preview 3D"}</button>
          ` : ""}
        </div>
      `;

      tourInteractiveEl.querySelectorAll("[data-try-preset]").forEach((btn) => {
        btn.addEventListener("click", () => {
          onSelectPreset(btn.dataset.tryPreset);
          renderInteractiveTryControls(step);
        });
      });
      tourInteractiveEl.querySelectorAll("[data-try-veil]").forEach((btn) => {
        btn.addEventListener("click", () => {
          onSetSkyVeil?.(btn.dataset.tryVeil);
          renderInteractiveTryControls(step);
        });
      });
      tourInteractiveEl.querySelector("[data-try-3d]")?.addEventListener("click", () => {
        const cur = readHostUiState();
        onSetAppView?.(cur.appView === "relief3d" ? "sky" : "relief3d");
        renderInteractiveTryControls(step);
        scheduleReposition();
      });
      tourInteractiveEl.hidden = false;
      return;
    }

    if (kind === "skysight-print") {
      const mobile = Boolean(isMobileViewport());
      if (!mobile) {
        if (typeof onOpenSavedMoments === "function" || typeof onOpenPrintStudio === "function") {
          const tryLabel = escapeHtml(step.desktopTryLabel || "Open Keepsake Drawer");
          tourInteractiveEl.innerHTML = `
            <span class="ob-tour-try-label">Try your keepsake studio</span>
            <div class="ob-tour-try-row">
              ${typeof onOpenSavedMoments === "function" ? `
                <button type="button" class="ob-try-chip ob-try-chip--accent" data-try-keepsake="true">
                  ${svgKeepsakeDrawerIcon()}
                  <span>${tryLabel}</span>
                </button>` : ""}
              ${typeof onOpenPrintStudio === "function" ? `
                <button type="button" class="ob-try-chip" data-try-print="true">
                  ${svgPrintFrameIcon()}
                  <span>Open Print Studio</span>
                </button>` : ""}
            </div>
          `;
          tourInteractiveEl.querySelector("[data-try-keepsake]")?.addEventListener("click", () => {
            onOpenSavedMoments(true);
            setTimeout(() => {
              if (activePhase === "tour" && getActiveTourSteps()[currentStepIndex]?.id === step.id) {
                scheduleReposition();
              }
            }, 90);
          });
          tourInteractiveEl.querySelector("[data-try-print]")?.addEventListener("click", () => {
            completeOrSkipTour({ completed: true, skipped: false });
            onOpenPrintStudio();
          });
          tourInteractiveEl.hidden = false;
        }
        return;
      }

      if (typeof onLaunchSkySight === "function" || typeof onOpenPrintStudio === "function") {
        tourInteractiveEl.innerHTML = `
          <span class="ob-tour-try-label">Jump directly after tour</span>
          <div class="ob-tour-try-row">
            ${typeof onLaunchSkySight === "function" ? `
              <button type="button" class="ob-try-chip ob-try-chip--accent" data-try-skysight="true">
                ${svgSkySightReticle()}
                <span>Try Sky Sight Now</span>
              </button>` : ""}
            ${typeof onOpenPrintStudio === "function" ? `
              <button type="button" class="ob-try-chip" data-try-print="true">
                ${svgPrintFrameIcon()}
                <span>Open Print Studio</span>
              </button>` : ""}
          </div>
        `;
        tourInteractiveEl.querySelector("[data-try-skysight]")?.addEventListener("click", () => {
          completeOrSkipTour({ completed: true, skipped: false });
          onLaunchSkySight();
        });
        tourInteractiveEl.querySelector("[data-try-print]")?.addEventListener("click", () => {
          completeOrSkipTour({ completed: true, skipped: false });
          onOpenPrintStudio();
        });
        tourInteractiveEl.hidden = false;
      }
    }
    if (kind === "keepsakes-guide") {
      const mobile = Boolean(isMobileViewport());
      if (mobile && typeof onOpenSavedMoments === "function") {
        tourInteractiveEl.innerHTML = `
          <span class="ob-tour-try-label">Try saved sky moments</span>
          <div class="ob-tour-try-row">
            <button type="button" class="ob-try-chip ob-try-chip--accent" data-try-keepsake="true">
              ${svgKeepsakeDrawerIcon()}
              <span>Open Saved Moments</span>
            </button>
          </div>
        `;
        tourInteractiveEl.querySelector("[data-try-keepsake]")?.addEventListener("click", () => {
          onOpenSavedMoments(true);
          setTimeout(() => {
            if (activePhase === "tour" && getActiveTourSteps()[currentStepIndex]?.id === step.id) {
              scheduleReposition();
            }
          }, 90);
        });
        tourInteractiveEl.hidden = false;
      }
    }
  }

  function renderTourStepContent(step) {
    const mobile = Boolean(isMobileViewport());
    const steps = getActiveTourSteps();
    const total = steps.length;

    tourStepCounterEl.textContent = `STEP ${currentStepIndex + 1} OF ${total}`;
    if (tourRailStepEl) {
      tourRailStepEl.textContent = `${currentStepIndex + 1}/${total}`;
    }
    if (tourVoiceBarEl) {
      tourVoiceBarEl.hidden = !step?.audioUrl;
    }
    renderTourDots();
    tourKickerEl.textContent = "";
    tourKickerEl.hidden = true;
    tourTitleEl.textContent = mobile
      ? (step.mobileTitle || step.title)
      : (step.desktopTitle || step.title);
    const bodyText = resolveTourStepBody(step, {
      mobile,
      nativeIOS: Boolean(isNativeIOSFn()),
    });
    if (step.id === "birth-chart" && !isUsingSampleProfile()) {
      tourBodyEl.textContent = "Chart maps where every planet stood at your birth. Your chart is active and calculated privately on-device. Edit or add charts anytime.";
    } else {
      tourBodyEl.textContent = bodyText;
    }

    if (step.showBigThree) {
      renderBigThreeTriad();
    } else {
      tourTriadEl.hidden = true;
      tourTriadEl.textContent = "";
    }

    renderInteractiveTryControls(step);

    tourMetaTipEl.hidden = true;
    tourMetaTipEl.textContent = "";
    tourLedaPreviewBtnEl.hidden = true;

    tourBackBtnEl.disabled = currentStepIndex === 0;
    tourBackBtnEl.hidden = currentStepIndex === 0;

    if (step.isFinal) {
      tourNextBtnEl.innerHTML = `<span>Start Exploring</span>`;
      tourNextBtnEl.setAttribute("aria-label", "Finish tour and start exploring");
      if (tourRailNextBtnEl) {
        tourRailNextBtnEl.innerHTML = `<span>Done</span>`;
        tourRailNextBtnEl.setAttribute("aria-label", "Finish tour and start exploring");
      }
      tourLedaLaunchBtnEl.hidden = true;
    } else {
      const destLabel = step.navLabel || "";
      const destIcon = step.navGlyph ? svgDestGlyph(step.navGlyph) : "";
      const destHtml = destLabel
        ? `<span>Next</span><span class="ob-next-arrow" aria-hidden="true">&rarr;</span>${destIcon}<span class="ob-next-dest">${escapeHtml(destLabel)}</span>`
        : `<span>Next</span><span class="ob-next-arrow" aria-hidden="true">&rarr;</span>`;
      tourNextBtnEl.innerHTML = destHtml;
      tourNextBtnEl.setAttribute("aria-label", destLabel ? `Next: ${destLabel}` : "Next step");
      if (tourRailNextBtnEl) {
        tourRailNextBtnEl.innerHTML = destHtml;
        tourRailNextBtnEl.setAttribute("aria-label", destLabel ? `Next: ${destLabel}` : "Next step");
      }
      tourLedaLaunchBtnEl.hidden = true;
    }
  }

  function activateStepHostState(step) {
    const mobile = Boolean(isMobileViewport());

    if (step.selectOutlookRange && typeof onSelectOutlookRange === "function") {
      try {
        onSelectOutlookRange(step.selectOutlookRange);
      } catch {
        // Non-fatal
      }
    }

    if (mobile) {
      if (step.mobileOpensPanel) {
        if (typeof onOpenMobileDock === "function") {
          try {
            onOpenMobileDock(step.mobileOpensPanel);
          } catch {
            // Non-fatal
          }
        }
      } else if (typeof onCloseMobileDock === "function") {
        try {
          onCloseMobileDock();
        } catch {
          // Non-fatal
        }
      }
    } else if (typeof onSelectDesktopView === "function") {
      try {
        onSelectDesktopView(step.id);
      } catch {
        // Non-fatal
      }
    }
  }

  function getDesktopSkySafeZone(vw, vh) {
    const canvasEl = typeof document !== "undefined"
      ? (document.getElementById("heavens-canvas") || document.getElementById("poster-viewport-slot"))
      : null;
    if (canvasEl && isElementVisuallyRendered(canvasEl)) {
      const r = canvasEl.getBoundingClientRect();
      const cx = r.left + r.width * 0.5;
      const cy = r.top + r.height * 0.5;
      const radius = Math.min(r.width, r.height) * 0.42;
      return {
        left: cx - radius,
        top: cy - radius,
        right: cx + radius,
        bottom: cy + radius,
      };
    }
    const cx = vw * 0.5;
    const cy = vh * 0.49;
    const radius = Math.min(vw, vh) * 0.41;
    return {
      left: cx - radius,
      top: cy - radius,
      right: cx + radius,
      bottom: cy + radius,
    };
  }

  function rectOverlapArea(a, b) {
    if (!a || !b) return 0;
    const ox = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
    const oy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
    return ox * oy;
  }

  function isCircularOrbTarget(el, rect) {
    if (!el || !rect) return false;
    if (
      el.id === "desktop-compass-orb" ||
      el.id === "view-orb-instrument" ||
      el.id === "mobile-view-orb" ||
      el.id === "btn-mobile-view-orb-hub" ||
      el.id === "btn-mobile-compass-orb" ||
      el.id === "btn-mobile-skysight-orb" ||
      el.id === "btn-mobile-moments-orb"
    ) {
      return true;
    }
    const aspect = rect.width / Math.max(1, rect.height);
    if (aspect < 0.78 || aspect > 1.28 || Math.max(rect.width, rect.height) > 96) return false;
    if (typeof window !== "undefined" && typeof window.getComputedStyle === "function") {
      const br = parseFloat(window.getComputedStyle(el).borderTopLeftRadius) || 0;
      if (br >= Math.min(rect.width, rect.height) * 0.4) return true;
    }
    return false;
  }

  function updateLeaderLine(cardRect, spotRect, vw, vh, { isPointBeacon = false } = {}) {
    if (!tourLeaderSvgEl || !tourLeaderPathEl || !tourLeaderPipEl) return;
    if (!cardRect || !spotRect || spotRect.width <= 0 || spotRect.height <= 0) {
      tourLeaderPathEl.setAttribute("d", "");
      tourLeaderPipEl.style.opacity = "0";
      return;
    }
    if (spotRect.width > vw * 0.88 && spotRect.height > vh * 0.68) {
      tourLeaderPathEl.setAttribute("d", "");
      tourLeaderPipEl.style.opacity = "0";
      return;
    }
    const cx = spotRect.left + spotRect.width * 0.5;
    const cy = spotRect.top + spotRect.height * 0.5;
    const distX = Math.max(0, Math.max(cardRect.left - spotRect.right, spotRect.left - cardRect.right));
    const distY = Math.max(0, Math.max(cardRect.top - spotRect.bottom, spotRect.top - cardRect.bottom));
    const edgeDist = Math.hypot(distX, distY);
    if (edgeDist < 18) {
      tourLeaderPathEl.setAttribute("d", "");
      tourLeaderPipEl.style.opacity = "0";
      return;
    }
    // Only draw curved leader lines for short unobstructed same-edge UI hops;
    // never slice a dashed line across the circular sky chart or status bars.
    const maxLeaderDist = vw < 1040 ? (isPointBeacon ? 120 : 160) : (isPointBeacon ? 200 : 280);
    if (edgeDist > maxLeaderDist) {
      tourLeaderPathEl.setAttribute("d", "");
      tourLeaderPipEl.style.opacity = "0";
      return;
    }

    let x1 = cardRect.left + cardRect.width * 0.5;
    let y1 = cardRect.bottom;
    let x2 = cx;
    let y2 = spotRect.top;

    if (cy < cardRect.top) {
      y1 = cardRect.top;
      y2 = spotRect.bottom;
    } else if (cy > cardRect.bottom) {
      y1 = cardRect.bottom;
      y2 = spotRect.top;
    } else if (cx > cardRect.right) {
      x1 = cardRect.right;
      y1 = cardRect.top + cardRect.height * 0.5;
      x2 = spotRect.left;
      y2 = cy;
    } else {
      x1 = cardRect.left;
      y1 = cardRect.top + cardRect.height * 0.5;
      x2 = spotRect.right;
      y2 = cy;
    }
    x1 = Math.max(6, Math.min(vw - 6, x1));
    y1 = Math.max(6, Math.min(vh - 6, y1));
    x2 = Math.max(6, Math.min(vw - 6, x2));
    y2 = Math.max(6, Math.min(vh - 6, y2));

    const mx = (x1 + x2) * 0.5;
    const my = (y1 + y2) * 0.5;
    const d = Math.abs(y2 - y1) > Math.abs(x2 - x1)
      ? `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${x1.toFixed(1)} ${my.toFixed(1)}, ${x2.toFixed(1)} ${my.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`
      : `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${mx.toFixed(1)} ${y1.toFixed(1)}, ${mx.toFixed(1)} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
    tourLeaderSvgEl.setAttribute("viewBox", `0 0 ${Math.round(vw)} ${Math.round(vh)}`);
    tourLeaderPathEl.setAttribute("d", d);
    tourLeaderPipEl.setAttribute("cx", x2.toFixed(1));
    tourLeaderPipEl.setAttribute("cy", y2.toFixed(1));
    tourLeaderPipEl.style.opacity = "1";
  }

  function positionGestureCue(cue, vw, vh, cardRect, safeBounds = null) {
    if (!tourGestureCueEl) return;
    if (!cue || !cue.target) {
      tourGestureCueEl.hidden = true;
      return;
    }
    const rect = measureTargetRect(cue.target);
    if (!rect) {
      tourGestureCueEl.hidden = true;
      return;
    }
    if (tourGestureCueEl.dataset.cueKind !== cue.kind || tourGestureCueEl.dataset.cueLabel !== cue.label) {
      tourGestureCueEl.dataset.cueKind = cue.kind;
      tourGestureCueEl.dataset.cueLabel = cue.label;
      tourGestureCueEl.innerHTML = renderGestureCueHtml(cue.kind, cue.label);
    }
    tourGestureCueEl.hidden = false;

    const cueRect = tourGestureCueEl.getBoundingClientRect();
    const cw = cueRect.width || 110;
    const ch = cueRect.height || 34;
    const safeLeft = Math.max(8, Math.round(safeBounds?.left || 8));
    const safeRight = Math.max(8, Math.round(safeBounds?.right || 8));
    const safeTop = Math.max(8, Math.round(safeBounds?.top || 8));
    const safeBottom = Math.max(8, Math.round(safeBounds?.bottom || 8));
    const centerX = rect.left + rect.width * 0.5;
    const centerY = rect.top + rect.height * 0.5;

    let left = Math.round(centerX - cw * 0.5);
    let top = Math.round(rect.bottom + 8);
    if (cue.side === "above") {
      top = Math.round(rect.top - ch - 10);
      if (cardRect && top < cardRect.bottom + 6) top = Math.round(rect.bottom + 8);
    } else if (cue.side === "below") {
      top = Math.round(rect.bottom + 8);
      if (top + ch > vh - Math.max(68, safeBottom)) top = Math.round(rect.top - ch - 10);
    } else if (cue.side === "inside-center") {
      left = Math.round(centerX - cw * 0.5);
      top = Math.round(centerY - ch * 0.5);
    } else if (cue.side === "inside-bottom-right") {
      left = Math.round(rect.right - cw - 8);
      top = Math.round(rect.bottom - ch - 8);
    } else if (cue.side === "right" && rect.right + 10 + cw <= vw - safeRight) {
      left = Math.round(rect.right + 10);
      top = Math.round(centerY - ch * 0.5);
    } else if (cue.side === "inside-top") {
      left = Math.round(Math.min(vw - cw - safeRight, rect.right - cw - 10));
      top = Math.round(Math.max(cardRect ? cardRect.bottom + 8 : safeTop + 48, rect.top + 8));
    } else if (cue.side === "inside-bottom") {
      left = Math.round(centerX - cw * 0.5);
      top = Math.round(Math.min(vh - ch - Math.max(76, safeBottom), rect.bottom - ch - 34));
    } else if (cue.kind === "drag-vertical" && rect.height <= 40) {
      top = Math.round(rect.top - ch - 6);
      if (top < (cardRect ? cardRect.bottom + 6 : safeTop + 44)) {
        top = Math.round(rect.bottom + 6);
      }
    } else if (cue.kind === "scroll-vertical") {
      left = Math.round(Math.min(vw - cw - safeRight, rect.right - cw - 10));
      top = Math.round(Math.max(cardRect ? cardRect.bottom + 10 : safeTop + 50, Math.min(vh - ch - Math.max(68, safeBottom), centerY - ch * 0.5)));
    } else if (cue.kind === "drag-horizontal") {
      top = Math.round(rect.bottom + 10);
      if (top + ch > vh - Math.max(70, safeBottom)) top = Math.round(rect.top - ch - 10);
    } else if (top + ch > vh - Math.max(68, safeBottom)) {
      top = Math.round(rect.top - ch - 10);
    }
    left = Math.max(safeLeft, Math.min(vw - cw - safeRight, left));
    top = Math.max(safeTop, Math.min(vh - ch - safeBottom, top));

    const obstacles = [];
    if (cardRect && cardRect.width > 0 && cardRect.height > 0) obstacles.push(cardRect);
    if (safeBounds?.avoidObstacles && typeof document !== "undefined") {
      for (const id of ["mobile-chalk-top-readout", "mobile-chalk-stage-bar", "mobile-edge-timeline", "mobile-focus-whisper", "mobile-glyph-dock"]) {
        const el = document.getElementById(id);
        if (el && isElementVisuallyRendered(el)) {
          const r = el.getBoundingClientRect();
          if (r && r.width > 8 && r.height > 8) obstacles.push(r);
        }
      }
    }
    const overlapsAny = (x, y) => obstacles.some((o) => x < o.right + 6 && x + cw > o.left - 6 && y < o.bottom + 4 && y + ch > o.top - 4);
    if (overlapsAny(left, top)) {
      let lowestBottom = top;
      for (const o of obstacles) {
        if (left < o.right + 6 && left + cw > o.left - 6 && top < o.bottom + 4 && top + ch > o.top - 4) {
          lowestBottom = Math.max(lowestBottom, Math.ceil(o.bottom + 8));
        }
      }
      if (lowestBottom + ch <= vh - safeBottom && !overlapsAny(left, lowestBottom)) {
        top = lowestBottom;
      } else {
        let highestTop = top;
        for (const o of obstacles) {
          if (left < o.right + 6 && left + cw > o.left - 6 && top < o.bottom + 4 && top + ch > o.top - 4) {
            highestTop = Math.min(highestTop, Math.floor(o.top - ch - 8));
          }
        }
        if (highestTop >= safeTop && !overlapsAny(left, highestTop)) {
          top = highestTop;
        } else {
          // Walk down past stacked mobile top bars until a clean sky band is found
          let scanY = Math.max(safeTop, rect.bottom + 8);
          for (let tries = 0; tries < 6; tries += 1) {
            const hit = obstacles.find((o) => left < o.right + 6 && left + cw > o.left - 6 && scanY < o.bottom + 4 && scanY + ch > o.top - 4);
            if (!hit) break;
            scanY = Math.ceil(hit.bottom + 8);
          }
          if (scanY + ch <= vh - safeBottom) {
            top = scanY;
          }
        }
      }
    }
    left = Math.max(safeLeft, Math.min(vw - cw - safeRight, left));
    top = Math.max(safeTop, Math.min(vh - ch - safeBottom, top));
    tourGestureCueEl.style.left = `${left}px`;
    tourGestureCueEl.style.top = `${top}px`;
  }

  function applySpotlightAndPosition() {
    if (activePhase !== "tour" || !tourRootEl || tourRootEl.hidden) return;

    const isPreflightPhase = tourStage === "preflight" || tourStage === "welcome-playing";
    const step = getActiveTourSteps()[currentStepIndex];
    if (!step && !isPreflightPhase) return;

    const mobile = Boolean(isMobileViewport());
    const vw = window.innerWidth || document.documentElement.clientWidth || 1024;
    const vh = window.innerHeight || document.documentElement.clientHeight || 768;

    let targetRect = null;
    const choreoPrimary = isPreflightPhase ? null : measureTargetRect(activeSpotTarget);
    let rawPrimary = choreoPrimary;
    let primaryEl = choreoPrimary?.el || null;

    if (!isPreflightPhase && !rawPrimary && step) {
      primaryEl = mobile ? findMobilePrimaryTarget(step) : findDesktopPrimaryTarget(step);
      if (mobile && step.mobilePrimaryUnion && Array.isArray(step.mobileSelectors)) {
        let minL = Infinity, minT = Infinity, maxR = -Infinity, maxB = -Infinity;
        for (const sel of step.mobileSelectors) {
          const el = findFirstVisibleTarget([sel]);
          if (el) {
            const r = el.getBoundingClientRect();
            minL = Math.min(minL, r.left);
            minT = Math.min(minT, r.top);
            maxR = Math.max(maxR, r.right);
            maxB = Math.max(maxB, r.bottom);
          }
        }
        if (Number.isFinite(minL) && maxR > minL) {
          rawPrimary = { left: minL, top: minT, right: maxR, bottom: maxB, width: maxR - minL, height: maxB - minT, isOrb: false };
          primaryEl = null;
        }
      }
      if (!rawPrimary && primaryEl) {
        const r = primaryEl.getBoundingClientRect();
        rawPrimary = { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height, isOrb: isCircularOrbTarget(primaryEl, r), el: primaryEl };
      }
    }

    let secondaryRect = isPreflightPhase ? null : measureTargetRect(activeSecondaryTarget);
    if (!isPreflightPhase && !secondaryRect && !activeSpotTarget && step) {
      const secSelectors = mobile ? step.mobileSecondarySelectors : step.desktopSecondarySelectors;
      if (Array.isArray(secSelectors) && secSelectors.length > 0) {
        if ((!mobile && step.desktopSecondaryUnion) || (mobile && step.mobileSecondaryUnion)) {
          let minL = Infinity, minT = Infinity, maxR = -Infinity, maxB = -Infinity;
          for (const sel of secSelectors) {
            const el = findFirstVisibleTarget([sel]);
            if (el && el !== primaryEl) {
              const r = el.getBoundingClientRect();
              minL = Math.min(minL, r.left);
              minT = Math.min(minT, r.top);
              maxR = Math.max(maxR, r.right);
              maxB = Math.max(maxB, r.bottom);
            }
          }
          if (Number.isFinite(minL) && maxR > minL) {
            secondaryRect = { left: minL, top: minT, right: maxR, bottom: maxB, width: maxR - minL, height: maxB - minT };
          }
        } else {
          const sEl = findFirstVisibleTarget(secSelectors);
          if (sEl && sEl !== primaryEl) {
            const r = sEl.getBoundingClientRect();
            secondaryRect = { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
          }
        }
      }
    }

    if (rawPrimary) {
      const isSheetTarget = Boolean(primaryEl && primaryEl.id === "mobile-sheet");
      const isPointBeacon = Boolean(rawPrimary.isPoint);
      const isTopBarTarget = rawPrimary.top < 56 && rawPrimary.height <= 56;
      const padX = isPointBeacon ? 0 : (mobile ? (isSheetTarget ? 0 : 4) : (isTopBarTarget ? 6 : 6));
      const padTop = isPointBeacon ? 0 : (mobile ? (isTopBarTarget ? 2 : 3) : (isTopBarTarget ? 3 : 6));
      const padBot = isPointBeacon ? 0 : (mobile ? (isSheetTarget ? 0 : (isTopBarTarget ? 2 : 3)) : (isTopBarTarget ? 3 : 6));
      const x = Math.max(3, rawPrimary.left - padX);
      const y = Math.max(3, rawPrimary.top - padTop);
      const w = Math.min(vw - x - 3, rawPrimary.width + padX * 2);
      const h = Math.min(vh - y - 3, rawPrimary.height + padTop + padBot);
      targetRect = { left: x, top: y, right: x + w, bottom: y + h, width: w, height: h };

      const isOrb = Boolean(rawPrimary.isOrb);
      const radiusPx = isOrb ? Math.round(Math.min(w, h) / 2) : (isSheetTarget ? 6 : 10);

      tourMaskCutoutEl.setAttribute("x", String(Math.round(x)));
      tourMaskCutoutEl.setAttribute("y", String(Math.round(y)));
      tourMaskCutoutEl.setAttribute("width", String(Math.max(0, Math.round(w))));
      tourMaskCutoutEl.setAttribute("height", String(Math.max(0, Math.round(h))));
      tourMaskCutoutEl.setAttribute("rx", String(radiusPx));
      tourMaskCutoutEl.setAttribute("ry", String(radiusPx));

      tourSpotlightRingEl.hidden = false;
      tourSpotlightRingEl.classList.toggle("is-orb-spotlight", isOrb);
      tourSpotlightRingEl.classList.toggle("is-point-beacon", isPointBeacon);
      tourSpotlightRingEl.style.left = `${Math.round(x)}px`;
      tourSpotlightRingEl.style.top = `${Math.round(y)}px`;
      tourSpotlightRingEl.style.width = `${Math.round(w)}px`;
      tourSpotlightRingEl.style.height = `${Math.round(h)}px`;
    } else {
      tourMaskCutoutEl.setAttribute("width", "0");
      tourMaskCutoutEl.setAttribute("height", "0");
      tourSpotlightRingEl.hidden = true;
      tourSpotlightRingEl.classList.remove("is-orb-spotlight", "is-point-beacon");
    }

    if (secondaryRect && activeSecondaryTarget?.el?.id !== "heavens-canvas") {
      const sPad = secondaryRect.top < 56 ? 3 : 4;
      tourSecondaryRingEl.hidden = false;
      tourSecondaryRingEl.style.left = `${Math.max(2, Math.round(secondaryRect.left - sPad))}px`;
      tourSecondaryRingEl.style.top = `${Math.max(2, Math.round(secondaryRect.top - sPad))}px`;
      tourSecondaryRingEl.style.width = `${Math.min(vw - 4, Math.round(secondaryRect.width + sPad * 2))}px`;
      tourSecondaryRingEl.style.height = `${Math.min(vh - 4, Math.round(secondaryRect.height + sPad * 2))}px`;
    } else {
      tourSecondaryRingEl.hidden = true;
    }

    tourCardEl.classList.toggle("is-mobile-card", mobile);

    const cardRect = tourCardEl.getBoundingClientRect();
    const cardW = cardRect.width || Math.min(368, vw - 20);
    const cardH = cardRect.height || (tourStage === "choreo" ? 54 : 160);
    const edgeMargin = 16;

    if (mobile) {
      const crownEl = document.getElementById("mobile-crown");
      const crownRect = crownEl && isElementVisuallyRendered(crownEl) ? crownEl.getBoundingClientRect() : null;
      const crownBottom = crownRect ? Math.ceil(crownRect.bottom) : 50;
      const dockEl = document.getElementById("mobile-glyph-dock");
      const dockRect = dockEl && isElementVisuallyRendered(dockEl) ? dockEl.getBoundingClientRect() : null;
      const bottomChromeTop = dockRect ? Math.floor(dockRect.top) : vh - 56;

      const compassStageEl = document.getElementById("mobile-compass-stage");
      const compassStageOpen = Boolean(compassStageEl && isElementVisuallyRendered(compassStageEl));
      const sheetEl = document.getElementById("mobile-sheet");
      const sheetOpen = Boolean(sheetEl && isElementVisuallyRendered(sheetEl));
      const anchor = (isPreflightPhase || compassStageOpen || sheetOpen || step?.mobileCardAnchor === "top")
        ? "top"
        : "bottom";

      const safeInsets = (() => {
        try {
          let probe = document.getElementById("ob-safe-area-probe");
          if (!probe) {
            probe = document.createElement("div");
            probe.id = "ob-safe-area-probe";
            probe.setAttribute("aria-hidden", "true");
            probe.style.cssText = "position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px);";
            document.body.appendChild(probe);
          }
          const cs = getComputedStyle(probe);
          return {
            top: parseFloat(cs.paddingTop) || 0,
            left: parseFloat(cs.paddingLeft) || 0,
            right: parseFloat(cs.paddingRight) || 0,
            bottom: parseFloat(cs.paddingBottom) || 0,
          };
        } catch {
          return { top: 0, left: 0, right: 0, bottom: 0 };
        }
      })();
      const rootSafeTop = (() => {
        try {
          const v = getComputedStyle(document.documentElement).getPropertyValue("--m-safe-top");
          return parseFloat(v) || 0;
        } catch {
          return 0;
        }
      })();
      const effectiveSafeTop = Math.max(safeInsets.top, rootSafeTop);
      const cornerInset = Math.min(24, Math.max(8, safeInsets.bottom * 0.68));
      const safeLeft = Math.max(cornerInset, safeInsets.left);
      const safeRight = Math.max(cornerInset, safeInsets.right);
      const sheetRect = sheetOpen ? sheetEl.getBoundingClientRect() : null;
      const isRightDockedSheet = Boolean(sheetRect && vw > vh && sheetRect.left > vw * 0.35);
      const maxRight = isRightDockedSheet ? Math.min(vw - safeRight, Math.floor(sheetRect.left) - 10) : (vw - safeRight);
      const availW = Math.max(220, maxRight - safeLeft);
      const clampedW = Math.min(cardW, availW);
      const left = isRightDockedSheet
        ? safeLeft
        : Math.max(safeLeft, Math.min(vw - safeRight - clampedW, Math.round((vw - clampedW) / 2)));
      tourCardEl.classList.toggle("is-mobile-anchor-top", anchor === "top");
      tourCardEl.classList.toggle("is-mobile-anchor-bottom", anchor === "bottom");
      if (typeof document !== "undefined" && document.body) {
        document.body.classList.toggle("is-onboarding-tour-rail-top", anchor === "top");
      }

      if (anchor === "top") {
        const topPx = Math.max(effectiveSafeTop + 48, crownBottom + 5);
        const availH = (!isRightDockedSheet && sheetRect && sheetRect.top > topPx + 100)
          ? Math.floor(sheetRect.top - topPx - 6)
          : Math.floor(bottomChromeTop - topPx - 10);
        tourCardEl.style.left = `${left}px`;
        tourCardEl.style.maxWidth = `${Math.round(availW)}px`;
        tourCardEl.style.top = `${Math.round(topPx)}px`;
        tourCardEl.style.bottom = "";
        const railH = Math.ceil(tourCardEl.querySelector(".ob-tour-rail")?.getBoundingClientRect?.().height || 50);
        const unclampedCardH = (tourIntroBodyEl?.scrollHeight || 0) + railH + 2;
        const bodyMaxH = Math.max(0, availH - railH - 4);
        if (availH > 0 && unclampedCardH > availH && tourStage === "intro") {
          tourCardEl.style.setProperty("--ob-mobile-max-h", `${bodyMaxH}px`);
          tourCardEl.classList.add("is-mobile-scrollable");
        } else {
          tourCardEl.style.removeProperty("--ob-mobile-max-h");
          tourCardEl.classList.remove("is-mobile-scrollable");
        }
      } else {
        const measuredClearance = Math.max(60, vh - bottomChromeTop + 8);
        const availH = Math.floor(vh - measuredClearance - crownBottom - 10);
        tourCardEl.style.left = `${left}px`;
        tourCardEl.style.maxWidth = `${Math.round(availW)}px`;
        tourCardEl.style.top = "";
        tourCardEl.style.bottom = `${Math.round(measuredClearance)}px`;
        const railH = Math.ceil(tourCardEl.querySelector(".ob-tour-rail")?.getBoundingClientRect?.().height || 50);
        const unclampedCardH = (tourIntroBodyEl?.scrollHeight || 0) + railH + 2;
        const bodyMaxH = Math.max(0, availH - railH - 4);
        if (availH > 0 && unclampedCardH > availH && tourStage === "intro") {
          tourCardEl.style.setProperty("--ob-mobile-max-h", `${bodyMaxH}px`);
          tourCardEl.classList.add("is-mobile-scrollable");
        } else {
          tourCardEl.style.removeProperty("--ob-mobile-max-h");
          tourCardEl.classList.remove("is-mobile-scrollable");
        }
      }

      tourCardEl.dataset.placement = anchor;
      const finalCardRect = tourCardEl.getBoundingClientRect();

      // Scale circular sky map cleanly into the clear vertical window above/below the tour card
      const edgeTimelineEl = document.getElementById("mobile-edge-timeline");
      const edgeTimelineRect = edgeTimelineEl && isElementVisuallyRendered(edgeTimelineEl)
        ? edgeTimelineEl.getBoundingClientRect()
        : null;
      const topReadoutEl = document.getElementById("mobile-chalk-top-readout");
      const topReadoutRect = topReadoutEl && isElementVisuallyRendered(topReadoutEl)
        ? topReadoutEl.getBoundingClientRect()
        : null;
      let topSafePx = Math.max(54, Math.ceil(effectiveSafeTop + 50), crownBottom + 6);
      if (edgeTimelineRect && edgeTimelineRect.bottom > 80) {
        topSafePx = Math.max(topSafePx, Math.ceil(edgeTimelineRect.bottom + 5));
      }
      if (topReadoutRect && topReadoutRect.height > 4) {
        topSafePx = Math.max(topSafePx, Math.ceil(topReadoutRect.bottom + 5));
      }
      const compassStageRect = compassStageOpen && compassStageEl
        ? compassStageEl.getBoundingClientRect()
        : null;
      const nextTourMapFrame = computeTourMobileMapFrame({
        isMobile: true,
        anchor,
        cardRect: finalCardRect,
        topSafePx,
        dockTop: bottomChromeTop,
        sheetOpen,
        isRightDockedSheet,
        compassStageOpen,
        compassStageRect,
      });
      emitTourMapFrame(nextTourMapFrame);

      updateLeaderLine(finalCardRect, targetRect, vw, vh, { isPointBeacon: Boolean(rawPrimary?.isPoint) });
      positionGestureCue(activeGestureCue, vw, vh, finalCardRect, {
        left: safeLeft,
        right: safeRight,
        top: Math.max(8, crownBottom + 4),
        bottom: Math.max(8, vh - bottomChromeTop + 6),
        avoidObstacles: true,
      });
      return;
    }

    // Desktop: restore full resting sky scale (never shrink desktop circle) & dock cleanly into open side margin
    emitTourMapFrame(null);
    tourCardEl.classList.remove("is-mobile-anchor-top", "is-mobile-anchor-bottom");
    if (typeof document !== "undefined" && document.body) {
      document.body.classList.remove("is-onboarding-tour-rail-top");
    }
    tourCardEl.style.bottom = "";
    tourCardEl.style.maxHeight = "";
    tourCardEl.style.maxWidth = "";
    let topSafe = 104;
    const bottomSafe = 86;
    let leftEdge = 16;
    let fsDockRect = null;
    if (vw >= 1040 && typeof document !== "undefined") {
      const fsDockEl = document.getElementById("fs-tools-dock");
      if (fsDockEl && isElementVisuallyRendered(fsDockEl)) {
        const dockRect = fsDockEl.getBoundingClientRect();
        if (dockRect && dockRect.width > 0 && dockRect.height > 0) {
          fsDockRect = dockRect;
          if (dockRect.height > dockRect.width) {
            leftEdge = Math.max(94, Math.ceil(dockRect.right) + 14);
          } else {
            topSafe = Math.max(104, Math.ceil(dockRect.bottom) + 16);
          }
        }
      }
    }
    const rightEdge = Math.max(leftEdge, vw - cardW - 16);
    const upperTop = Math.max(edgeMargin, Math.min(topSafe, vh - cardH - edgeMargin));
    const lowerTop = Math.max(edgeMargin, Math.min(vh - cardH - bottomSafe, vh - cardH - edgeMargin));
    const midTop = Math.max(upperTop, Math.min(lowerTop, Math.round((vh - cardH) * 0.56)));

    const skySafeZone = getDesktopSkySafeZone(vw, vh);
    const skyCx = (skySafeZone.left + skySafeZone.right) * 0.5;
    const skyCy = (skySafeZone.top + skySafeZone.bottom) * 0.5;
    const skyR = (skySafeZone.right - skySafeZone.left) * 0.5;
    const circleRectIntrusion = (b) => {
      const nearestX = Math.max(b.left, Math.min(skyCx, b.right));
      const nearestY = Math.max(b.top, Math.min(skyCy, b.bottom));
      const dist = Math.hypot(nearestX - skyCx, nearestY - skyCy);
      if (dist >= skyR) return 0;
      const pen = skyR - dist;
      return pen * Math.min(b.bottom - b.top, 2 * Math.sqrt(Math.max(0, skyR * skyR - dist * dist)));
    };

    const extraObstacles = [];
    if (typeof document !== "undefined") {
      for (const obsId of ["view-orb-instrument", "desktop-theme-dropdown", "compass-drawer", "fs-floating-panel", "desktop-calendar-journal-drawer", "saved-moments-drawer"]) {
        const el = document.getElementById(obsId);
        if (el && !el.hidden && isElementVisuallyRendered(el)) {
          const r = el.getBoundingClientRect();
          if (r && r.width > 0 && r.height > 0) {
            extraObstacles.push({ left: r.left - 10, top: r.top - 10, right: r.right + 10, bottom: r.bottom + 10 });
          }
        }
      }
    }

    const dockSlots = [
      { id: "lower-left", side: "left", left: leftEdge, top: lowerTop },
      { id: "mid-left", side: "left", left: leftEdge, top: midTop },
      { id: "upper-left", side: "left", left: leftEdge, top: upperTop },
      { id: "lower-right", side: "right", left: rightEdge, top: lowerTop },
      { id: "mid-right", side: "right", left: rightEdge, top: midTop },
      { id: "upper-right", side: "right", left: rightEdge, top: upperTop },
    ];

    const preferRight = !isPreflightPhase && step?.desktopPreferSide === "right";
    let bestSlot = dockSlots[0];
    let bestScore = Infinity;

    for (let i = 0; i < dockSlots.length; i++) {
      const slot = dockSlots[i];
      const minSlotLeft = slot.side === "left" && leftEdge + cardW + edgeMargin <= vw ? leftEdge : edgeMargin;
      const clampedLeft = Math.max(minSlotLeft, Math.min(vw - cardW - edgeMargin, slot.left));
      const clampedTop = Math.max(edgeMargin, Math.min(vh - cardH - edgeMargin, slot.top));
      const box = { left: clampedLeft, top: clampedTop, right: clampedLeft + cardW, bottom: clampedTop + cardH };

      const skyOverlap = circleRectIntrusion(box);
      const fsDockOverlap = fsDockRect
        ? rectOverlapArea(box, { left: fsDockRect.left - 8, top: fsDockRect.top - 8, right: fsDockRect.right + 14, bottom: fsDockRect.bottom + 8 })
        : 0;
      const obstacleOverlap = extraObstacles.reduce((sum, obs) => sum + rectOverlapArea(box, obs), 0);
      const expandedTargetBox = targetRect
        ? (step.id === "themes-veils"
          ? { left: targetRect.left - 290, top: targetRect.top - 12, right: targetRect.right + 16, bottom: targetRect.bottom + 290 }
          : { left: targetRect.left - 10, top: targetRect.top - 10, right: targetRect.right + 10, bottom: targetRect.bottom + 10 })
        : null;
      const targetOverlap = expandedTargetBox ? rectOverlapArea(box, expandedTargetBox) : 0;
      const secondaryOverlap = secondaryRect
        ? rectOverlapArea(box, { left: secondaryRect.left - 8, top: secondaryRect.top - 8, right: secondaryRect.right + 8, bottom: secondaryRect.bottom + 8 })
        : 0;

      const sidePenalty = (preferRight ? slot.side !== "right" : slot.side !== "left") ? 180000 : 0;
      const score =
        fsDockOverlap * 400 +
        targetOverlap * 360 +
        obstacleOverlap * 360 +
        skyOverlap * 28 +
        secondaryOverlap * 80 +
        sidePenalty +
        i * 120;

      if (score < bestScore) {
        bestScore = score;
        bestSlot = { ...slot, left: clampedLeft, top: clampedTop };
      }
    }

    tourCardEl.style.left = `${Math.round(bestSlot.left)}px`;
    tourCardEl.style.top = `${Math.round(bestSlot.top)}px`;
    tourCardEl.dataset.placement = bestSlot.id;
    const finalCardRect = tourCardEl.getBoundingClientRect();
    updateLeaderLine(finalCardRect, targetRect, vw, vh, { isPointBeacon: Boolean(rawPrimary?.isPoint) });
    positionGestureCue(activeGestureCue, vw, vh, finalCardRect);
  }

  function scheduleReposition() {
    if (activePhase !== "tour" || tourPointerDownInside) return;
    if (typeof requestAnimationFrame === "function") {
      if (rafRepositionId) cancelAnimationFrame(rafRepositionId);
      rafRepositionId = requestAnimationFrame(() => {
        rafRepositionId = 0;
        if (!tourPointerDownInside) applySpotlightAndPosition();
      });
    } else {
      applySpotlightAndPosition();
    }
  }

  function goToTourStep(index) {
    clearSettleTimers();
    clearAutoAdvanceTimer();
    tourPreflightState = "done";
    tourUserInteractedStep = false;
    tourUserPinnedCaption = false;
    tourAudioEnded = false;
    tourChoreoDone = false;
    const steps = getActiveTourSteps();
    currentStepIndex = Math.max(0, Math.min(steps.length - 1, index));
    const step = steps[currentStepIndex];
    const isDesktop = !isMobileViewport();
    setTourStage("intro");
    renderTourStepContent(step);
    if (!step.platform) {
      activateStepHostState(step);
    }
    applyStepDemo(step, { isDesktop });
    playTourStepAudio(step);
    applySpotlightAndPosition();
    if (tourCardEl) tourCardEl.scrollTop = 0;
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => {
        if (tourCardEl) tourCardEl.scrollTop = 0;
      });
    }

    settleTimers.push(setTimeout(() => {
      applySpotlightAndPosition();
      if (tourCardEl) tourCardEl.scrollTop = 0;
    }, 120));
    settleTimers.push(setTimeout(() => applySpotlightAndPosition(), 360));
  }

  function completeOrSkipTour({ completed = false, skipped = false, launchLeda = false } = {}) {
    const saved = loadLocalBirthProfile(storage);
    const mode = saved && !saved.isSample ? "personal" : "sample";

    saveOnboardingState(
      {
        completed: Boolean(completed),
        skipped: Boolean(skipped),
        mode,
      },
      storage
    );

    close();

    if (typeof onCloseMobileDock === "function") {
      try {
        onCloseMobileDock();
      } catch {
        // Non-fatal
      }
    }

    if (typeof onTourClose === "function") {
      try {
        onTourClose({ completed: Boolean(completed), skipped: Boolean(skipped), launchLeda: Boolean(launchLeda) });
      } catch {
        // Non-fatal
      }
    }

    if (launchLeda) {
      if (typeof onLaunchLedaGuide === "function") {
        onLaunchLedaGuide();
      } else if (typeof document !== "undefined") {
        const trigger = isMobileViewport()
          ? (document.querySelector('#mobile-log-popover [data-m-log-action="guide"]') || document.getElementById("btn-mobile-log-menu"))
          : (document.getElementById("btn-fs-guide") || document.getElementById("btn-top-guide"));
        trigger?.click();
      }
    }
  }

  // -------------------------------------------------------------------------
  // Keyboard Accessibility
  // -------------------------------------------------------------------------

  function handleGlobalKeydown(e) {
    if (!activePhase) return;

    if (e.key === "Escape") {
      if (placeResultsEl && !placeResultsEl.hidden) return;
      e.preventDefault();
      if (activePhase === "tour") {
        completeOrSkipTour({ completed: false, skipped: true });
      } else {
        handleDismissWithoutPersonalProfile();
      }
      return;
    }

    if (e.key === "Tab" && (activePhase === "birth" || activePhase === "sample-choice") && modalCardEl) {
      const focusables = Array.from(
        modalCardEl.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')
      ).filter((el) => isElementVisuallyRendered(el));
      if (focusables.length > 0) {
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && (document.activeElement === first || !modalCardEl.contains(document.activeElement))) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && (document.activeElement === last || !modalCardEl.contains(document.activeElement))) {
          e.preventDefault();
          first.focus();
        }
      }
      return;
    }

    if (activePhase === "tour") {
      const tag = String(e.target?.tagName || "").toUpperCase();
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (tourStage === "preflight") return;
      if (tourStage === "welcome-playing") {
        if (e.key === "ArrowRight") {
          e.preventDefault();
          tourPreflightState = "done";
          welcomeAudioCompleted = true;
          goToTourStep(0);
        }
        return;
      }
      if (e.key === "ArrowRight") {
        e.preventDefault();
        if (currentStepIndex < getActiveTourSteps().length - 1) {
          goToTourStep(currentStepIndex + 1);
        } else {
          completeOrSkipTour({ completed: true, skipped: false });
        }
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (currentStepIndex > 0) {
          goToTourStep(currentStepIndex - 1);
        }
      }
    }
  }

  function restoreFocusAfterClose() {
    if (lastFocusedBeforeOpen && typeof lastFocusedBeforeOpen.focus === "function") {
      try {
        lastFocusedBeforeOpen.focus();
      } catch {
        // Ignore detached node
      }
    }
    lastFocusedBeforeOpen = null;
  }

  // -------------------------------------------------------------------------
  // Public Controller Methods
  // -------------------------------------------------------------------------

  function syncSampleBanner() {
    ensureMounted();
    if (!samplePillEl) return;
    const shouldShow = !activePhase && !samplePillDismissedSession && isUsingSampleProfile();
    samplePillEl.hidden = !shouldShow;
  }

  function openBirthSetup({
    replayTour = true,
    prefillSaved = true,
    launchPersonalGuide = false,
    startAtWelcome = false,
    mode = null,
  } = {}) {
    if (destroyed) return;
    ensureMounted();
    if (!modalBackdropEl) return;

    if (typeof onEnterExplorer === "function") {
      onEnterExplorer();
    }

    stopTourAudio();
    clearSettleTimers();
    if (activePhase === "tour") {
      cleanupTourDemos();
    }
    tourPaused = false;
    if (tourRootEl) {
      tourRootEl.hidden = true;
      tourRootEl.classList.remove("is-choreo-paused");
    }
    if (typeof document !== "undefined" && document.body) {
      document.body.classList.remove("is-onboarding-tour-open", "is-onboarding-tour-paused", "is-onboarding-tour-rail-top");
      document.body.classList.add("is-onboarding-modal-open");
    }

    lastFocusedBeforeOpen = typeof document !== "undefined" ? document.activeElement : null;
    replayTourAfterBirth = Boolean(replayTour);
    launchPersonalGuideAfterBirth = Boolean(launchPersonalGuide);
    openedFromWelcome = Boolean(startAtWelcome && !launchPersonalGuideAfterBirth);

    const savedList = loadSavedBirthCharts(storage);
    const saved = loadLocalBirthProfile(storage) || savedList[0] || null;
    const hasPersonal = Boolean(saved && !saved.isSample);
    birthModalMode = mode || (prefillSaved && hasPersonal ? "edit" : "first");
    editingChartId = birthModalMode === "add" ? null : (hasPersonal ? (saved.chartId || null) : null);

    syncBirthModalModeChrome();
    populateBirthForm({ prefillSaved: birthModalMode !== "add" && (prefillSaved || birthModalMode === "edit") });
    setModalView(openedFromWelcome ? "welcome" : "birth");
    modalBackdropEl.hidden = false;
    syncSampleBanner();

    settleTimers.push(
      setTimeout(() => {
        if (activePhase === "welcome") {
          modalBackdropEl?.querySelector("#ob-welcome-sample-tour")?.focus();
        } else if (activePhase === "birth") {
          if (firstNameInputEl) firstNameInputEl.focus();
          else if (typeof dateInputEl?._cdpController?.focus === "function") dateInputEl._cdpController.focus();
        }
      }, 40)
    );
  }

  function openWelcome({ prefillSaved = true } = {}) {
    openBirthSetup({ replayTour: true, prefillSaved, launchPersonalGuide: false, startAtWelcome: true });
  }

  function startAppTour({ startStep = 0, skipPreflight = false } = {}) {
    if (destroyed) return;
    ensureMounted();
    if (!tourRootEl) return;

    if (typeof onEnterExplorer === "function") {
      onEnterExplorer();
    }

    hideModalOnly();
    tourPaused = false;
    tourUserInteractedStep = false;
    clearAutoAdvanceTimer();
    if (!lastFocusedBeforeOpen && typeof document !== "undefined") {
      lastFocusedBeforeOpen = document.activeElement;
    }

    activePhase = "tour";
    tourRootEl.hidden = false;
    if (typeof document !== "undefined" && document.body) {
      document.body.classList.add("is-onboarding-tour-open");
    }

    syncSampleBanner();

    const startPlan = resolveTourStartPlan({
      startStep,
      skipPreflight,
      audioUnlocked: Boolean(tourAudioPrimed || isWebKitAudioUnlocked()),
    });

    if (startPlan.initialStage === "preflight") {
      enterTourPreflight({ reason: "initial" });
      settleTimers.push(
        setTimeout(() => {
          if (activePhase === "tour" && tourStage === "preflight") {
            if (tourCardEl) tourCardEl.scrollTop = 0;
            tourPreflightVoiceBtnEl?.focus?.({ preventScroll: true });
          }
        }, 60)
      );
      return;
    }

    goToTourStep(startPlan.stepIndex);

    settleTimers.push(
      setTimeout(() => {
        if (activePhase === "tour") {
          if (tourCardEl) tourCardEl.scrollTop = 0;
          (tourRailNextBtnEl || tourNextBtnEl)?.focus({ preventScroll: true });
        }
      }, 60)
    );
  }

  function replayFullOnboarding() {
    startAppTour({ startStep: 0 });
  }

  function close() {
    const wasTour = activePhase === "tour";
    launchPersonalGuideAfterBirth = false;
    openedFromWelcome = false;
    resumeTourAtStepIndex = null;
    tourPaused = false;
    tourUserInteractedStep = false;
    tourPreflightState = "idle";
    tourPreflightReason = "initial";
    tourStage = "intro";
    stopTourAudio();
    clearSettleTimers();
    if (wasTour) {
      cleanupTourDemos();
    } else {
      clearDemoTimers();
      clearChoreoVisuals();
      emitTourMapFrame(null, { force: true });
    }
    hideModalOnly();
    if (tourRootEl) tourRootEl.hidden = true;
    if (tourSpotlightRingEl) tourSpotlightRingEl.hidden = true;
    if (tourSecondaryRingEl) tourSecondaryRingEl.hidden = true;
    if (tourRootEl) {
      tourRootEl.classList.remove("is-choreo-paused");
    }
    tourPointerDownInside = false;
    if (typeof document !== "undefined" && document.body) {
      document.body.classList.remove("is-onboarding-tour-open", "is-onboarding-tour-paused", "is-onboarding-tour-rail-top", "is-onboarding-modal-open", "is-onboarding-welcome-floating");
    }
    activePhase = null;
    syncSampleBanner();
    restoreFocusAfterClose();
  }

  function isOpen() {
    return activePhase !== null;
  }

  function destroy() {
    if (destroyed) return;
    close();
    destroyed = true;
    if (typeof document !== "undefined") {
      document.removeEventListener("keydown", handleGlobalKeydown);
      document.removeEventListener("visibilitychange", handleTourVisibilityPause);
    }
    if (typeof window !== "undefined") {
      window.removeEventListener("pagehide", handleTourVisibilityPause);
      window.removeEventListener("resize", scheduleReposition);
      window.removeEventListener("orientationchange", scheduleReposition);
      window.removeEventListener("scroll", scheduleReposition, true);
      window.removeEventListener("pointerup", clearTourPointerDown, true);
      window.removeEventListener("pointercancel", clearTourPointerDown, true);
      window.removeEventListener("touchend", clearTourPointerDown, true);
      window.removeEventListener("touchcancel", clearTourPointerDown, true);
      window.removeEventListener("blur", clearTourPointerDown);
      if (window.visualViewport) {
        window.visualViewport.removeEventListener("resize", scheduleReposition);
        window.visualViewport.removeEventListener("scroll", scheduleReposition);
      }
    }
    samplePillEl?.remove();
    modalBackdropEl?.remove();
    tourRootEl?.remove();
    samplePillEl = null;
    modalBackdropEl = null;
    tourRootEl = null;
    mounted = false;
  }

  function getState() {
    return {
      activePhase,
      tourStage,
      tourPreflightState,
      tourPreflightReason,
      welcomeAudioCompleted,
      currentStepIndex,
      tourVoiceEnabled,
      tourAudioPlaying,
      tourAudioLoading,
      tourAudioBlocked,
      tourAudioPrimed,
      tourPaused,
    };
  }

  return {
    openWelcome,
    openBirthSetup,
    startAppTour,
    replayFullOnboarding,
    primeAudioFromGesture: unlockTourAudio,
    pauseAudio: pauseTourAudio,
    getState,
    close,
    isOpen,
    isUsingSampleProfile,
    syncSampleBanner,
    syncLocation: syncWelcomeLocationCopy,
    syncSavedCharts: renderSavedChartsStrip,
    destroy,
  };
}
