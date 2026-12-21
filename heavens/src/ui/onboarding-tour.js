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
  AHSOKA_HOLO: { label: "Ahsoka" },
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
    title: "10 Plate Themes & 3D Relief",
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
    body: "Hey, I\u2019m Leda \u2014 I\u2019ll walk you through the sky instrument. Feel free to click around as we go. Switch between Today\u2019s Sky and Birth Sky anytime, or tap any star, planet, or constellation right on the map for its astronomical stats and lore.",
    desktopBody: "Hey, I\u2019m Leda \u2014 I\u2019ll walk you through the sky instrument. Feel free to click around as we go. Toggle between Today\u2019s Sky and your Birth Sky anytime, or click any star, planet, or constellation directly on the live map.",
    mobileBody: "Hey, I\u2019m Leda \u2014 your natal chart is inscribed on the live folio. Switch between Today and Birth anytime, tap Chart in the dock for your full placements, or tap any star or constellation on the map.",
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
    body: "Open the Brass Compass to measure exact separations between any two targets \u2014 astrological aspects between planets and natal points, or true astronomical arcs and live altitudes across all 88 IAU constellations.",
    desktopBody: "Click the Brass Compass orb anytime to measure exact separations between any two targets \u2014 astrological aspects between planets and natal points, or true astronomical arcs, altitudes, and traversed regions across all 88 IAU constellations.",
    mobileBody: "Tap the Brass Compass icon up top to measure exact separations between any two targets \u2014 planetary aspects for chart bodies, or true astronomical arcs across all 88 IAU constellations.",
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
    kicker: "05 \u00b7 ENGRAVED PLATES & 3D",
    title: "10 Plate Themes, Sky Veils & 3D",
    body: "Reshape the entire folio in one tap: try all 10 antique & cosmic plate themes, switch between 5 Sky Veils (All \u00b7 Veiled \u00b7 Stars \u00b7 Planets \u00b7 Focus), or flip into Tarot Poster and 3D Gold-Foil Relief.",
    desktopBody: "Open the Orbital View dial to reshape the entire sky in one click: move effortlessly across 10 archival & cosmic plate themes, switch between 5 Sky Veils (All \u00b7 Veiled \u00b7 Stars \u00b7 Planets \u00b7 Focus), or enter Tarot Poster and 3D Gold-Foil Relief.",
    mobileBody: "Tap the Mini-Globe Orbital View dial up top to glide across Archival, Rose, Gilded, Ahsoka, and all 10 antique & cosmic plates, or orbit through sky layers, Tarot Card, and 3D Relief.",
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
    body: "Use Sky Sight to aim at the real sky overhead and identify stars, planets, and constellations live. Open Print Studio anytime to turn your exact birth sky or today\u2019s folio into a framed fine-art print or tee.",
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
    mobileKicker: "07 \u00b7 KEEPSAKES & VOICE GUIDE",
    title: "Meet Leda, Your Voiced Sky Guide",
    mobileTitle: "Saved Moments & Leda\u2019s Guide",
    body: "Tap Guide anytime for Leda\u2019s full-screen narrated walkthrough compiled live for your own birth sky \u2014 complete with orbital camera flights, glowing brass dials, and personalized Daily & Monthly briefings.",
    desktopBody: "Click Guide anytime for my full-screen narrated walkthrough compiled live for your birth sky \u2014 complete with orbital camera flights, glowing brass dials, and personalized Daily & Monthly briefings.",
    mobileBody: "Tap the Keepsakes orb up top anytime to save meaningful skies and dates, or open Leda\u2019s full-screen narrated walkthrough compiled live for your birth sky.",
    desktopSelectors: ['#fs-tools-dock [data-fs-panel="guide"]', "#btn-top-guide", "#fs-tools-dock", "#top-bar"],
    desktopSecondarySelectors: ["#saved-moments-trigger"],
    mobileSelectors: ["#btn-mobile-moments-orb", "#mobile-glyph-dock"],
    desktopPreferSide: "right",
    mobileOpensPanel: null,
    mobileCardAnchor: "bottom",
    showBigThree: false,
    interactiveKind: "keepsakes-guide",
    isFinal: true,
  },
]);

/**
 * Crisp 30-45s Platform-Specific Basic App Intros (Module M6)
 * Separate Desktop (4 stops, 38s) and Mobile (4 stops, 38s) tours spotlighting
 * 100% live visible controls on each viewport and ending with an explicit invite
 * into Leda's deeper interactive First Sky guide (`first_sky_interactive`).
 */
export const DESKTOP_BASIC_INTRO_STEPS = Object.freeze([
  Object.freeze({
    id: "your-sky",
    platform: "desktop",
    audioUrl: null,
    estSec: 10,
    kicker: "01 \u00b7 YOUR LIVING SKY",
    title: "Welcome to Your Living Sky",
    body: "Here is today\u2019s live sky wheel. Switch between Today\u2019s Sky and your Birth Sky up top, or click any star, planet, or constellation right on the map to inspect it.",
    desktopSelectors: ["#fs-control-bar"],
    desktopSecondarySelectors: ["#desktop-veil-toolbar"],
    desktopPreferSide: "left",
    showBigThree: true,
    interactiveKind: "sky-mode",
    tip: "Tip: Click any star, planet, or constellation directly on the live wheel anytime.",
  }),
  Object.freeze({
    id: "daily-reading",
    platform: "desktop",
    audioUrl: null,
    estSec: 10,
    kicker: "02 \u00b7 READING & CHART",
    title: "Calm Readings & Top-Left Tools",
    body: "Use the top-left dock to open Reading, Chart, or Sky Key. Your Reading opens with a calm glance at today\u2019s top three signals, with full dates and sources tucked in drawers below.",
    desktopSelectors: ["#fs-floating-panel", "#btn-fs-reading", "#fs-tools-dock"],
    desktopSecondarySelectors: ["#fs-tools-dock"],
    desktopPreferSide: "right",
    showBigThree: false,
    interactiveKind: "daily-aspect",
    tip: "Click any signal in your Reading to trace its live angle directly on the sky.",
  }),
  Object.freeze({
    id: "instruments-time",
    platform: "desktop",
    audioUrl: null,
    estSec: 9,
    kicker: "03 \u00b7 TIME, COMPASS & STYLES",
    title: "Scrub Time, Measure & Restyle",
    body: "Glide along the bottom chronometer across 24 hours, 7 days, or 30 days. Up right, toggle Sky Veils, open the Brass Compass, save Keepsakes, or switch between 10 engraved plate themes.",
    desktopSelectors: ["#studio-rail"],
    desktopSecondarySelectors: ["#desktop-compass-orb", "#view-orb-instrument"],
    desktopSecondaryUnion: true,
    desktopPreferSide: "left",
    showBigThree: false,
    interactiveKind: "timeline",
    tip: "Press Play to watch planets move, or open the Orbital dial up right for 3D Relief and 10 themes.",
  }),
  Object.freeze({
    id: "leda-guide",
    platform: "desktop",
    audioUrl: null,
    estSec: 9,
    kicker: "04 \u00b7 LEDA\u2019S DEEP TOUR",
    title: "Ready for Leda\u2019s Deep Interactive Tour?",
    body: "That\u2019s the quick tour of your workspace. Click Guide up top anytime for Leda\u2019s deeper voiced walkthrough of your own sky \u2014 complete with camera flights and live astronomy.",
    desktopSelectors: ["#btn-fs-guide", "#fs-tools-dock"],
    desktopSecondarySelectors: ["#saved-moments-trigger"],
    desktopPreferSide: "right",
    showBigThree: false,
    interactiveKind: null,
    tip: "Launch Leda\u2019s interactive First Sky guide now, or dive straight into exploring.",
    isFinal: true,
  }),
]);

export const MOBILE_BASIC_INTRO_STEPS = Object.freeze([
  Object.freeze({
    id: "your-sky",
    platform: "mobile",
    audioUrl: null,
    estSec: 10,
    kicker: "01 \u00b7 YOUR LIVING SKY",
    title: "Welcome to Your Living Sky",
    body: "Pinch to zoom, drag to explore, or tap any star, planet, or constellation on the wheel. Use the stage bar above the sky to toggle Today vs Birth, Views, and Overhead or Natal planets.",
    mobileSelectors: ["#mobile-chalk-stage-bar", "#mobile-crown"],
    mobileSecondarySelectors: ["#mobile-crown"],
    mobileOpensPanel: null,
    mobileCardAnchor: "bottom",
    showBigThree: true,
    interactiveKind: "sky-mode",
    tip: "Tap any planet or constellation directly on the wheel for its live sky readout.",
  }),
  Object.freeze({
    id: "daily-reading",
    platform: "mobile",
    audioUrl: null,
    estSec: 10,
    kicker: "02 \u00b7 READING & BOTTOM MENU",
    title: "Calm Readings & Bottom Drawers",
    body: "Tap the bottom glyph anytime for Reading, Aspects, Chart, or Sky Key. Your Reading opens with a calm glance at today\u2019s top three signals, with full dates and sources tucked neatly below.",
    mobileSelectors: ["#mobile-sheet", "#btn-mobile-dock-glyph"],
    mobileSecondarySelectors: ["#btn-mobile-dock-glyph"],
    mobileOpensPanel: "reading",
    mobileCardAnchor: "top",
    showBigThree: false,
    interactiveKind: "daily-aspect",
    tip: "Tap any reading signal below to trace its live beam on the sky.",
  }),
  Object.freeze({
    id: "instruments-time",
    platform: "mobile",
    audioUrl: null,
    estSec: 9,
    kicker: "03 \u00b7 TIME RAIL & TOP ORBS",
    title: "Scrub Time & Top Instruments",
    body: "Drag the vertical Time rail along the right edge to glide forward or back. Along the top crown, open 10 Plate Themes, Brass Compass, live Sky Sight finder, and Saved Keepsakes.",
    mobileSelectors: ["#mobile-edge-timeline", "#mobile-crown"],
    mobileSecondarySelectors: ["#mobile-crown"],
    mobileOpensPanel: null,
    mobileCardAnchor: "bottom",
    showBigThree: false,
    interactiveKind: "timeline",
    tip: "Swipe the right-edge Time rail directly, or tap Sky Sight up top to point at the night sky.",
  }),
  Object.freeze({
    id: "leda-guide",
    platform: "mobile",
    audioUrl: null,
    estSec: 9,
    kicker: "04 \u00b7 LEDA\u2019S DEEP TOUR",
    title: "Ready for Leda\u2019s Deep Interactive Tour?",
    body: "You know your way around the sky now. Tap the bottom glyph and choose Guide anytime for Leda\u2019s deeper voiced walkthrough of your own sky \u2014 or start it right now.",
    mobileSelectors: ["#btn-mobile-dock-glyph", "#mobile-crown"],
    mobileSecondarySelectors: ["#btn-mobile-moments-orb"],
    mobileOpensPanel: null,
    mobileCardAnchor: "top",
    showBigThree: false,
    interactiveKind: null,
    tip: "Launch Leda\u2019s interactive First Sky guide now, or start exploring on your own.",
    isFinal: true,
  }),
]);

export function getBasicIntroSteps(isMobile = false) {
  return isMobile ? MOBILE_BASIC_INTRO_STEPS : DESKTOP_BASIC_INTRO_STEPS;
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
    onOpenReadingPanel = null,
    onDemoCompass = null,
    onOpenOrbitalView = null,
    onOpenSavedMoments = null,
    onCleanupTourDemos = null,
    onTourClose = null,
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
  let rafRepositionId = 0;

  // Leda voiced onboarding audio state
  let tourAudioEl = null;
  let tourVoiceEnabled = true;
  let tourAudioPlaying = false;
  let tourAudioBlocked = false;
  let tourAudioToken = 0;
  const prefetchedAudioUrls = new Set();

  // DOM handles
  let samplePillEl = null;
  let modalBackdropEl = null;
  let modalCardEl = null;
  let welcomeViewEl = null;
  let welcomeLocationEl = null;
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
  let tourSpotlightRingEl = null;
  let tourSecondaryRingEl = null;
  let tourCardEl = null;
  let tourStepCounterEl = null;
  let tourDotsEl = null;
  let tourVoiceBarEl = null;
  let tourVoiceStatusEl = null;
  let tourVoiceReplayBtnEl = null;
  let tourVoiceToggleBtnEl = null;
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
    for (const id of demoTimers) clearTimeout(id);
    demoTimers = [];
  }

  // -------------------------------------------------------------------------
  // Leda Studio Voice Player for Onboarding Stops (Autoplay-Safe + Zero Leak)
  // -------------------------------------------------------------------------

  function ensureTourAudio() {
    if (tourAudioEl || typeof Audio === "undefined") return tourAudioEl;
    tourAudioEl = new Audio();
    tourAudioEl.preload = "auto";
    tourAudioEl.playsInline = true;
    tourAudioEl.addEventListener("playing", () => {
      tourAudioPlaying = true;
      tourAudioBlocked = false;
      syncTourVoiceUi();
    });
    tourAudioEl.addEventListener("pause", () => {
      tourAudioPlaying = false;
      syncTourVoiceUi();
    });
    tourAudioEl.addEventListener("ended", () => {
      tourAudioPlaying = false;
      syncTourVoiceUi();
    });
    tourAudioEl.addEventListener("error", () => {
      tourAudioPlaying = false;
      syncTourVoiceUi();
    });
    return tourAudioEl;
  }

  function getActiveTourSteps() {
    return getBasicIntroSteps(Boolean(isMobileViewport()));
  }

  function getActiveTourTotalSec(steps) {
    return (Array.isArray(steps) ? steps : []).reduce((sum, s) => sum + (Number(s?.estSec) || 10), 0);
  }

  function unlockTourAudio() {
    const a = ensureTourAudio();
    if (!a) return;
    try {
      // Prime audio element inside a user click gesture so iOS/Desktop Safari permits step playback
      if (!a.src) {
        const firstUrl = getActiveTourSteps()[0]?.audioUrl;
        if (firstUrl) a.src = firstUrl;
      }
      a.muted = true;
      const p = a.play();
      if (p && typeof p.then === "function") {
        p.then(() => {
          a.pause();
          a.currentTime = 0;
          a.muted = false;
        }).catch(() => {
          a.muted = false;
        });
      } else {
        a.pause();
        a.muted = false;
      }
    } catch {
      a.muted = false;
    }
  }

  function pauseTourAudio() {
    tourAudioToken++;
    tourAudioPlaying = false;
    if (tourAudioEl) {
      try {
        tourAudioEl.pause();
      } catch {
        // Non-fatal
      }
    }
    syncTourVoiceUi();
  }

  function stopTourAudio() {
    tourAudioToken++;
    tourAudioPlaying = false;
    tourAudioBlocked = false;
    if (tourAudioEl) {
      try {
        tourAudioEl.pause();
        tourAudioEl.currentTime = 0;
      } catch {
        // Non-fatal
      }
    }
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
    if (!tourVoiceBarEl || !tourVoiceStatusEl || !tourVoiceToggleBtnEl) return;
    tourVoiceBarEl.classList.toggle("is-speaking", Boolean(tourAudioPlaying && tourVoiceEnabled));
    tourVoiceBarEl.classList.toggle("is-muted", !tourVoiceEnabled);
    tourVoiceBarEl.classList.toggle("is-blocked", Boolean(tourAudioBlocked && tourVoiceEnabled));

    if (!tourVoiceEnabled) {
      tourVoiceStatusEl.textContent = "Leda \u00b7 Audio Off";
      tourVoiceToggleBtnEl.textContent = "Unmute";
      tourVoiceToggleBtnEl.setAttribute("aria-pressed", "false");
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

  function playTourStepAudio(step, { force = false } = {}) {
    if (!step?.audioUrl) {
      if (tourVoiceBarEl) tourVoiceBarEl.hidden = true;
      stopTourAudio();
      return;
    }
    if (tourVoiceBarEl) tourVoiceBarEl.hidden = false;
    if (!tourVoiceEnabled && !force) {
      stopTourAudio();
      return;
    }
    if (typeof document !== "undefined" && (document.hidden || document.visibilityState === "hidden")) {
      pauseTourAudio();
      return;
    }
    if (force) tourVoiceEnabled = true;

    const a = ensureTourAudio();
    if (!a) return;
    const token = ++tourAudioToken;
    tourAudioBlocked = false;
    tourAudioPlaying = false;

    try {
      a.pause();
      a.muted = false;
      a.volume = 1.0;
      const baseHref = typeof document !== "undefined" && document.baseURI
        ? document.baseURI
        : (typeof window !== "undefined" && window.location ? window.location.href : "");
      const targetHref = baseHref
        ? new URL(step.audioUrl, baseHref).href
        : step.audioUrl;
      if (a.src !== targetHref) {
        a.src = targetHref;
      }
      a.currentTime = 0;
      const playPromise = a.play();
      if (playPromise && typeof playPromise.then === "function") {
        playPromise
          .then(() => {
            if (
              token !== tourAudioToken ||
              activePhase !== "tour" ||
              (typeof document !== "undefined" && (document.hidden || document.visibilityState === "hidden"))
            ) {
              a.pause();
              return;
            }
            tourAudioPlaying = true;
            tourAudioBlocked = false;
            syncTourVoiceUi();
            prefetchNextTourAudio(currentStepIndex);
          })
          .catch(() => {
            if (token !== tourAudioToken) return;
            tourAudioPlaying = false;
            tourAudioBlocked = true;
            syncTourVoiceUi();
          });
      }
    } catch {
      tourAudioPlaying = false;
      tourAudioBlocked = true;
      syncTourVoiceUi();
    }
    syncTourVoiceUi();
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
        <!-- View 0: Conversational Floating Leda Welcome -->
        <div class="ob-modal-view ob-modal-view--welcome" data-ob-view="welcome" hidden>
          <header class="ob-modal-head ob-modal-head--welcome">
            <div class="ob-welcome-constellation-cue" aria-hidden="true">${svgWelcomeConstellationCue()}</div>
            <span class="ob-kicker ob-kicker--leda">LEDA &middot; SKY GUIDE</span>
            <h2 id="ob-welcome-heading" class="ob-modal-title ob-modal-title--welcome">Hey, I&#x2019;m Leda.</h2>
            <p class="ob-modal-sub ob-modal-sub--welcome">Welcome to Pathfindr &mdash; this is the live sky above <strong id="ob-welcome-location" class="ob-welcome-location">${escapeHtml(getLiveObserverLocationLabel())}</strong>. Would you like a personal daily reading?</p>
          </header>

          <div class="ob-welcome-actions">
            <button type="button" id="ob-welcome-inscribe" class="ob-btn ob-btn--primary">
              <span>Inscribe my birth sky</span>
              <span class="ob-btn-arrow" aria-hidden="true">&rarr;</span>
            </button>
            <button type="button" id="ob-welcome-sample-tour" class="ob-btn ob-btn--secondary">
              <span>Quick App Intro (~38s)</span>
            </button>
            <div class="ob-secondary-links">
              <button type="button" id="ob-welcome-skip" class="ob-link-btn">
                Skip straight into the sky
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
              Cast at local noon &mdash; Rising Sign requires an exact birth minute.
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
                <button type="button" id="ob-erase-local" class="ob-link-btn ob-link-btn--danger" hidden>
                  Erase Local Data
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

    // 3. Phase B — Interactive 7-Stop Live Spotlight App Tour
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

      <div class="ob-spotlight-secondary" hidden aria-hidden="true"></div>

      <div class="ob-spotlight-ring" hidden aria-hidden="true">
        <span class="ob-spot-tick ob-spot-tick--tl"></span>
        <span class="ob-spot-tick ob-spot-tick--tr"></span>
        <span class="ob-spot-tick ob-spot-tick--bl"></span>
        <span class="ob-spot-tick ob-spot-tick--br"></span>
      </div>

      <aside class="ob-tour-card ob-tour-card--archival" role="dialog" aria-modal="false" aria-labelledby="ob-tour-title" aria-live="polite">
        ${renderTarotCardFrameSvg({ width: 380, height: 320, strokeOpacity: 0.14, inset: 6, className: "ob-archival-frame-svg" })}
        <div class="ob-tour-top">
          <span class="ob-tour-step-counter">STEP 1 OF 4 &middot; ~38S INTRO</span>
          <div class="ob-tour-dots" role="tablist" aria-label="Tour steps"></div>
          <button type="button" class="ob-tour-skip">Skip Tour</button>
        </div>

        <div class="ob-tour-voice-bar" aria-live="polite">
          <div class="ob-tour-voice-left">
            <span class="ob-leda-waves" aria-hidden="true">
              <i></i><i></i><i></i>
            </span>
            <span class="ob-tour-voice-status">Leda</span>
          </div>
          <div class="ob-tour-voice-controls">
            <button type="button" class="ob-tour-voice-btn ob-tour-voice-replay" title="Replay Leda narration for this step">Replay</button>
            <button type="button" class="ob-tour-voice-btn ob-tour-voice-toggle" aria-pressed="true" title="Mute or unmute Leda voice narration">Mute</button>
          </div>
        </div>

        <span class="ob-tour-kicker">01 &middot; YOUR BIRTH SKY</span>
        <h3 id="ob-tour-title" class="ob-tour-title">Your Natal Chart &amp; Living Sky</h3>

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
              <span>Start Leda&#x2019;s Deep Tour</span>
            </button>
            <button type="button" class="ob-tour-btn ob-tour-btn--primary ob-tour-btn--next">Next &rarr;</button>
          </div>
        </div>
      </aside>
    `;

    host.appendChild(samplePillEl);
    host.appendChild(modalBackdropEl);
    host.appendChild(tourRootEl);

    // Cache DOM refs
    modalCardEl = modalBackdropEl.querySelector(".ob-modal-card");
    welcomeViewEl = modalBackdropEl.querySelector('[data-ob-view="welcome"]');
    welcomeLocationEl = modalBackdropEl.querySelector("#ob-welcome-location");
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
    tourSpotlightRingEl = tourRootEl.querySelector(".ob-spotlight-ring");
    tourSecondaryRingEl = tourRootEl.querySelector(".ob-spotlight-secondary");
    tourCardEl = tourRootEl.querySelector(".ob-tour-card");
    tourStepCounterEl = tourRootEl.querySelector(".ob-tour-step-counter");
    tourDotsEl = tourRootEl.querySelector(".ob-tour-dots");
    tourVoiceBarEl = tourRootEl.querySelector(".ob-tour-voice-bar");
    tourVoiceStatusEl = tourRootEl.querySelector(".ob-tour-voice-status");
    tourVoiceReplayBtnEl = tourRootEl.querySelector(".ob-tour-voice-replay");
    tourVoiceToggleBtnEl = tourRootEl.querySelector(".ob-tour-voice-toggle");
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
    modalBackdropEl.querySelector("#ob-welcome-inscribe").addEventListener("click", () => {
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
      unlockTourAudio();
      activateSampleModeAndProceed({ startTour: true });
    });

    modalBackdropEl.querySelector("#ob-welcome-skip").addEventListener("click", () => {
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
      unlockTourAudio();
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

    eraseDataBtnEl.addEventListener("click", handleEraseLocalDataClick);

    // Wire Tour voice controls
    tourVoiceReplayBtnEl.addEventListener("click", () => {
      const step = getActiveTourSteps()[currentStepIndex];
      if (step) playTourStepAudio(step, { force: true });
    });

    tourVoiceToggleBtnEl.addEventListener("click", () => {
      const step = getActiveTourSteps()[currentStepIndex];
      if (tourVoiceEnabled && !tourAudioBlocked) {
        tourVoiceEnabled = false;
        stopTourAudio();
      } else {
        tourVoiceEnabled = true;
        if (step) playTourStepAudio(step, { force: true });
      }
    });

    // Wire Tour events
    tourRootEl.querySelector(".ob-tour-skip").addEventListener("click", () => {
      completeOrSkipTour({ completed: false, skipped: true });
    });

    tourBackBtnEl.addEventListener("click", () => {
      if (currentStepIndex > 0) {
        goToTourStep(currentStepIndex - 1);
      }
    });

    tourNextBtnEl.addEventListener("click", () => {
      const steps = getActiveTourSteps();
      if (currentStepIndex < steps.length - 1) {
        goToTourStep(currentStepIndex + 1);
      } else {
        completeOrSkipTour({ completed: true, skipped: false });
      }
    });

    tourLedaLaunchBtnEl.addEventListener("click", () => {
      completeOrSkipTour({ completed: true, skipped: false, launchLeda: true });
    });

    tourLedaPreviewBtnEl.addEventListener("click", () => {
      completeOrSkipTour({ completed: true, skipped: false, launchLeda: false });
      if (typeof onOpenPersonalizedLedaPreview === "function") {
        onOpenPersonalizedLedaPreview();
      }
    });

    // Global keyboard & resize/scroll listeners
    document.addEventListener("keydown", handleGlobalKeydown);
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
        font-style: italic;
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

    // Build deduplicated display list (canonical savedCharts first, then active local if somehow missing)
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

      if (typeof onDeleteSavedChart === "function" || storage !== null) {
        const del = document.createElement("button");
        del.type = "button";
        del.className = "ob-chart-chip-del";
        del.setAttribute("aria-label", `Remove ${btn.textContent}`);
        del.title = `Remove ${btn.textContent}`;
        del.textContent = "\u00d7";
        del.addEventListener("click", (e) => {
          e.stopPropagation();
          const delRes = typeof onDeleteSavedChart === "function"
            ? onDeleteSavedChart(chart)
            : deleteSavedBirthChart(chart.chartId || chart, storage);
          const nextActive = delRes && typeof delRes === "object" ? delRes.nextActive : null;
          const remainingCount = Array.isArray(delRes?.charts)
            ? delRes.charts.length
            : (typeof getSavedCharts === "function" ? (getSavedCharts() || []).length : loadSavedBirthCharts(storage).length);

          if (isActive || (editingChartId && chart.chartId === editingChartId)) {
            if (nextActive && !nextActive.isSample) {
              birthModalMode = "edit";
              editingChartId = nextActive.chartId || null;
              populateBirthForm({ prefillSaved: true, profileOverride: nextActive });
            } else if (remainingCount === 0) {
              birthModalMode = "first";
              editingChartId = null;
              populateBirthForm({ prefillSaved: false });
            }
          }
          syncBirthModalModeChrome();
        });
        itemWrap.appendChild(del);
      }

      birthChartsStripEl.appendChild(itemWrap);
    }

    const atTenCap = maxCharts === MAX_SAVED_BIRTH_CHARTS_CEILING && savedCount >= maxCharts;
    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = `ob-chart-add-btn${birthModalMode === "add" ? " is-active" : ""}`;
    addBtn.textContent = "+ Add Chart";
    addBtn.disabled = atTenCap;
    addBtn.title = atTenCap
      ? "10 / 10 saved \u2014 remove a chart to add another"
      : "Enter a new person\u2019s birth details";
    addBtn.addEventListener("click", () => {
      if (atTenCap) {
        showFormError("10 / 10 saved \u2014 remove a chart to add another", { isNotice: true });
        return;
      }
      if (typeof onRequestAddChart === "function") {
        const allowed = onRequestAddChart({ count: savedCount, maxCharts });
        if (allowed === false) return;
      } else if (savedCount >= maxCharts) {
        showFormError(
          maxCharts === MAX_SAVED_BIRTH_CHARTS_CEILING
            ? "10 / 10 saved \u2014 remove a chart to add another"
            : `${savedCount} / ${maxCharts} saved \u2014 remove a chart or upgrade to add another.`,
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
      limitNote.textContent = "10 / 10 saved \u2014 remove a chart to add another";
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
        escapeBtn.textContent = "Preview Rowan\u2019s 101 Sample Course instead";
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
              "We couldn\u2019t match that city \u2014 pick a nearby city from the list or enter coordinates like \"34.05, -118.24\"."
            );
            placeInputEl?.focus();
            return;
          }
        } catch {
          showFormError(
            "Could not look up that city \u2014 please pick from the list or enter coordinates like \"34.05, -118.24\"."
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
                saveRes.message || "10 / 10 saved \u2014 remove a chart to add another",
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
              showFormError("10 / 10 saved \u2014 remove a chart to add another", { isNotice: true });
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
        saveOnboardingState(
          {
            completed: !replayTourAfterBirth,
            skipped: false,
            mode: "personal",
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

      if (shouldLaunchGuide && typeof onLaunchLedaGuide === "function") {
        activePhase = null;
        onLaunchLedaGuide(profile);
      } else if (replayTourAfterBirth) {
        startAppTour({ startStep: 0 });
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
    if (step.id === "themes-veils" && typeof document !== "undefined") {
      const hub = document.getElementById("btn-mobile-view-orb-hub");
      if (isElementVisuallyRendered(hub)) return hub;
    }
    return findFirstVisibleTarget(step.mobileSelectors);
  }

  function clearDemoPulseHighlights() {
    if (typeof document === "undefined") return;
    document.querySelectorAll(".ob-tour-demo-pulse").forEach((el) => {
      el.classList.remove("ob-tour-demo-pulse");
    });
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

  function cleanupTourDemos() {
    clearDemoTimers();
    clearDemoPulseHighlights();
    if (tourAutoStartedPlay) {
      setTourMotionPlaying(false);
    }
    tourAutoStartedPlay = false;

    try { onOpenSavedMoments?.(false); } catch { /* non-fatal */ }
    try { onOpenOrbitalView?.(false); } catch { /* non-fatal */ }
    try { onOpenReadingPanel?.(false); } catch { /* non-fatal */ }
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

  function applyStepDemo(step, { isDesktop = false } = {}) {
    clearDemoTimers();
    clearDemoPulseHighlights();
    if (!step) return;

    const token = stepDemoToken;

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
      try { onOpenReadingPanel?.(false); } catch { /* non-fatal */ }
      try { onOpenOrbitalView?.(false); } catch { /* non-fatal */ }
      try { onOpenSavedMoments?.(false); } catch { /* non-fatal */ }
      if (typeof onDemoCompass === "function") {
        try { onDemoCompass(false); } catch { /* non-fatal */ }
      }
      pulseElementsBriefly(
        isDesktop
          ? [
              "#desktop-sky-context-strip",
              "#desktop-veil-toolbar",
              '#fs-control-bar [data-fs-mode="local"]',
              '#fs-control-bar [data-fs-mode="birth"]',
            ]
          : [
              "#mobile-chalk-stage-bar",
              "#mobile-crown",
            ],
        1600
      );
      return;
    }

    if (step.id === "daily-reading") {
      setTourMotionPlaying(false);
      try { onOpenOrbitalView?.(false); } catch { /* non-fatal */ }
      try { onOpenSavedMoments?.(false); } catch { /* non-fatal */ }
      if (typeof onDemoCompass === "function") {
        try { onDemoCompass(false); } catch { /* non-fatal */ }
      }
      if (isDesktop) {
        try { onOpenReadingPanel?.(true); } catch { /* non-fatal */ }
      }
      demoTimers.push(
        setTimeout(() => {
          if (token !== stepDemoToken || activePhase !== "tour") return;
          renderInteractiveTryControls(step);
          applySpotlightAndPosition();
        }, 240)
      );
      return;
    }

    if (step.id === "instruments-time") {
      setTourMotionPlaying(false);
      try { onOpenReadingPanel?.(false); } catch { /* non-fatal */ }
      try { onOpenOrbitalView?.(false); } catch { /* non-fatal */ }
      try { onOpenSavedMoments?.(false); } catch { /* non-fatal */ }
      if (typeof onDemoCompass === "function") {
        try { onDemoCompass(false); } catch { /* non-fatal */ }
      }
      pulseElementsBriefly(
        isDesktop
          ? ["#studio-rail", "#desktop-compass-orb", "#view-orb-instrument"]
          : ["#mobile-edge-timeline", "#mobile-view-orb", "#btn-mobile-compass-orb", "#btn-mobile-skysight-orb"],
        1600
      );
      demoTimers.push(
        setTimeout(() => {
          if (token !== stepDemoToken || activePhase !== "tour") return;
          renderInteractiveTryControls(step);
          applySpotlightAndPosition();
        }, 160)
      );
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
          if (token !== stepDemoToken || activePhase !== "tour") return;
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
      if (!isDesktop) {
        pulseElementsBriefly(["#btn-mobile-compass-orb", "#btn-mobile-compass"], 1600);
      }
      demoTimers.push(
        setTimeout(() => {
          if (token !== stepDemoToken || activePhase !== "tour") return;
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
      if (!isDesktop) {
        pulseElementsBriefly(["#mobile-view-orb", "#btn-mobile-view-orb-hub"], 1600);
      }
      demoTimers.push(
        setTimeout(() => {
          if (token !== stepDemoToken || activePhase !== "tour") return;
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
        pulseElementsBriefly(["#btn-mobile-skysight-orb", "#btn-msheet-skysight"], 1600);
      }
      demoTimers.push(
        setTimeout(() => {
          if (token !== stepDemoToken || activePhase !== "tour") return;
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
      if (!isDesktop) {
        pulseElementsBriefly(["#btn-mobile-dock-glyph", "#btn-mobile-moments-orb"], 1600);
      } else {
        pulseElementsBriefly(["#btn-fs-guide", "#saved-moments-trigger"], 1600);
      }
    }
  }

  function renderTourDots() {
    if (!tourDotsEl) return;
    tourDotsEl.textContent = "";
    const isMobile = Boolean(isMobileViewport());
    const steps = getActiveTourSteps();
    steps.forEach((step, idx) => {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "ob-tour-dot" + (idx === currentStepIndex ? " is-active" : idx < currentStepIndex ? " is-done" : "");
      dot.setAttribute("role", "tab");
      dot.setAttribute("aria-selected", idx === currentStepIndex ? "true" : "false");
      const label = isMobile
        ? (step.mobileTitle || step.title)
        : (step.desktopTitle || step.title);
      dot.setAttribute("aria-label", `Step ${idx + 1}: ${label}`);
      dot.title = `Step ${idx + 1}: ${label}`;
      dot.addEventListener("click", () => goToTourStep(idx));
      tourDotsEl.appendChild(dot);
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

    if (kind === "sky-mode" && typeof onSetSkyMode === "function") {
      const mode = ui.activeMode === "birth" ? "birth" : "local";
      tourInteractiveEl.innerHTML = `
        <span class="ob-tour-try-label">Try live on the sky</span>
        <div class="ob-tour-try-row" role="group" aria-label="Switch sky mode">
          <button type="button" class="ob-try-chip ${mode === "local" ? "is-active" : ""}" data-try-mode="local" aria-pressed="${mode === "local"}">Today&#x2019;s Sky</button>
          <button type="button" class="ob-try-chip ${mode === "birth" ? "is-active" : ""}" data-try-mode="birth" aria-pressed="${mode === "birth"}">Birth Sky</button>
        </div>
      `;
      tourInteractiveEl.querySelectorAll("[data-try-mode]").forEach((btn) => {
        btn.addEventListener("click", () => {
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
        <span class="ob-tour-try-label">Try live on the sky</span>
        <div class="ob-tour-try-row">
          <button type="button" class="ob-try-chip ob-try-chip--accent ${lit ? "is-active" : ""}" data-try-aspect="true" aria-pressed="${lit}">
            <span aria-hidden="true">&#x2726;</span>
            <span>${lit ? "Aspect Beam Lit &middot; Clear" : "Trace Top Aspect on Sky"}</span>
          </button>
        </div>
      `;
      tourInteractiveEl.querySelector("[data-try-aspect]")?.addEventListener("click", () => {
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
      const span = String(ui.timelineSpan || "24h");
      tourInteractiveEl.innerHTML = `
        <span class="ob-tour-try-label">Try live time travel</span>
        <div class="ob-tour-try-row">
          ${typeof onTogglePlay === "function" ? `<button type="button" class="ob-try-chip ob-try-chip--accent ${playing ? "is-active" : ""}" data-try-play="true" aria-pressed="${playing}">${playing ? "&#x275A;&#x275A; Pause Sky" : "&#x25B8; Play Sky Motion"}</button>` : ""}
          <button type="button" class="ob-try-chip ${span === "24h" ? "is-active" : ""}" data-try-span="daily" aria-pressed="${span === "24h"}">24h</button>
          <button type="button" class="ob-try-chip ${span === "7d" ? "is-active" : ""}" data-try-span="weekly" aria-pressed="${span === "7d"}">7 Days</button>
          <button type="button" class="ob-try-chip ${span === "30d" ? "is-active" : ""}" data-try-span="monthly" aria-pressed="${span === "30d"}">30 Days</button>
        </div>
      `;
      tourInteractiveEl.querySelector("[data-try-play]")?.addEventListener("click", () => {
        onTogglePlay();
        renderInteractiveTryControls(step);
      });
      tourInteractiveEl.querySelectorAll("[data-try-span]").forEach((btn) => {
        btn.addEventListener("click", () => {
          onSelectOutlookRange?.(btn.dataset.trySpan);
          renderInteractiveTryControls(step);
        });
      });
      tourInteractiveEl.hidden = false;
      return;
    }

    if (kind === "compass" && (typeof onToggleCompass === "function" || typeof onDemoCompass === "function")) {
      const active = Boolean(ui.compassActive);
      tourInteractiveEl.innerHTML = `
        <span class="ob-tour-try-label">Try live instrument</span>
        <div class="ob-tour-try-row">
          <button type="button" class="ob-try-chip ob-try-chip--accent ${active ? "is-active" : ""}" data-try-compass="true" aria-pressed="${active}">
            <span aria-hidden="true">&#x2316;</span>
            <span>${active ? "Compass Active &middot; Close" : "Open Brass Compass"}</span>
          </button>
        </div>
      `;
      tourInteractiveEl.querySelector("[data-try-compass]")?.addEventListener("click", () => {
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
        <span class="ob-tour-try-label">Try a plate theme live (your pick stays active)</span>
        <div class="ob-try-theme-grid" role="group" aria-label="Try engraved plate themes">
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
          <span class="ob-tour-try-label">Try your keepsakes</span>
          <div class="ob-tour-try-row">
            <button type="button" class="ob-try-chip ob-try-chip--accent" data-try-keepsake="true">
              ${svgKeepsakeDrawerIcon()}
              <span>Open Keepsakes</span>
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
    const totalSec = getActiveTourTotalSec(steps);

    tourStepCounterEl.textContent = `STEP ${currentStepIndex + 1} OF ${total} \u00b7 ~${totalSec}S`;
    if (tourVoiceBarEl) {
      tourVoiceBarEl.hidden = !step?.audioUrl;
    }
    renderTourDots();
    tourKickerEl.textContent = mobile
      ? (step.mobileKicker || step.kicker)
      : (step.desktopKicker || step.kicker);
    tourTitleEl.textContent = mobile
      ? (step.mobileTitle || step.title)
      : (step.desktopTitle || step.title);
    tourBodyEl.textContent = mobile
      ? (step.mobileBody || step.body)
      : (step.desktopBody || step.body);

    if (step.showBigThree) {
      renderBigThreeTriad();
    } else {
      tourTriadEl.hidden = true;
      tourTriadEl.textContent = "";
    }

    renderInteractiveTryControls(step);

    if (step.tip) {
      tourMetaTipEl.textContent = step.tip;
      tourMetaTipEl.hidden = false;
    } else if (step.id === "your-sky") {
      tourMetaTipEl.textContent = mobile
        ? "Tap the bottom glyph anytime to view your full placements or update your on-device birthdate."
        : "Tip: Open Chart anytime to edit or erase your on-device birth details.";
      tourMetaTipEl.hidden = false;
    } else if (step.id === "themes-veils") {
      tourMetaTipEl.textContent = mobile
        ? "All 10 plate themes \u2014 including Cosmic Rose (Orchid) & Cosmic Emerald (Jade) \u2014 also live in the Folio drawer."
        : "All 10 plate themes \u2014 including Cosmic Rose (Orchid) & Cosmic Emerald (Jade) \u2014 also live inside the Orbital View dial.";
      tourMetaTipEl.hidden = false;
    } else {
      tourMetaTipEl.hidden = true;
      tourMetaTipEl.textContent = "";
    }

    if (step.isFinal && typeof onOpenPersonalizedLedaPreview === "function") {
      tourLedaPreviewBtnEl.hidden = false;
    } else {
      tourLedaPreviewBtnEl.hidden = true;
    }

    tourBackBtnEl.disabled = currentStepIndex === 0;
    tourBackBtnEl.hidden = currentStepIndex === 0;

    if (step.isFinal) {
      tourNextBtnEl.textContent = "Start Exploring";
      tourLedaLaunchBtnEl.hidden = false;
    } else {
      tourNextBtnEl.innerHTML = `<span>Next</span> <span aria-hidden="true">&rarr;</span>`;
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
      const radius = Math.min(r.width, r.height) * 0.36;
      return {
        left: cx - radius,
        top: cy - radius,
        right: cx + radius,
        bottom: cy + radius,
      };
    }
    const cx = vw * 0.5;
    const cy = vh * 0.49;
    const radius = Math.min(vw, vh) * 0.34;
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
      el.id === "btn-mobile-moments-orb" ||
      el.id === "btn-mobile-dock-glyph"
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

  function applySpotlightAndPosition() {
    if (activePhase !== "tour" || !tourRootEl || tourRootEl.hidden) return;

    const step = getActiveTourSteps()[currentStepIndex];
    if (!step) return;

    const mobile = Boolean(isMobileViewport());
    const vw = window.innerWidth || document.documentElement.clientWidth || 1024;
    const vh = window.innerHeight || document.documentElement.clientHeight || 768;

    const primaryEl = mobile
      ? findMobilePrimaryTarget(step)
      : findDesktopPrimaryTarget(step);
    const secSelectors = mobile ? step.mobileSecondarySelectors : step.desktopSecondarySelectors;
    let secondaryRect = null;
    if (Array.isArray(secSelectors) && secSelectors.length > 0) {
      if (!mobile && step.desktopSecondaryUnion) {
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

    let targetRect = null;
    if (primaryEl) {
      const raw = primaryEl.getBoundingClientRect();
      const pad = mobile ? 5 : 8;
      const x = Math.max(2, raw.left - pad);
      const y = Math.max(2, raw.top - pad);
      const w = Math.min(vw - x - 2, raw.width + pad * 2);
      const h = Math.min(vh - y - 2, raw.height + pad * 2);
      targetRect = { left: x, top: y, right: x + w, bottom: y + h, width: w, height: h };

      const isOrb = isCircularOrbTarget(primaryEl, raw);
      const radiusPx = isOrb ? Math.round(Math.min(w, h) / 2) : 10;

      tourMaskCutoutEl.setAttribute("x", String(Math.round(x)));
      tourMaskCutoutEl.setAttribute("y", String(Math.round(y)));
      tourMaskCutoutEl.setAttribute("width", String(Math.max(0, Math.round(w))));
      tourMaskCutoutEl.setAttribute("height", String(Math.max(0, Math.round(h))));
      tourMaskCutoutEl.setAttribute("rx", String(radiusPx));
      tourMaskCutoutEl.setAttribute("ry", String(radiusPx));

      tourSpotlightRingEl.hidden = false;
      tourSpotlightRingEl.classList.toggle("is-orb-spotlight", isOrb);
      tourSpotlightRingEl.style.left = `${Math.round(x)}px`;
      tourSpotlightRingEl.style.top = `${Math.round(y)}px`;
      tourSpotlightRingEl.style.width = `${Math.round(w)}px`;
      tourSpotlightRingEl.style.height = `${Math.round(h)}px`;
    } else {
      tourMaskCutoutEl.setAttribute("width", "0");
      tourMaskCutoutEl.setAttribute("height", "0");
      tourSpotlightRingEl.hidden = true;
      tourSpotlightRingEl.classList.remove("is-orb-spotlight");
    }

    if (secondaryRect) {
      const sPad = 5;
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
    const cardW = cardRect.width || Math.min(368, vw - 24);
    const cardH = cardRect.height || 260;
    const edgeMargin = 16;

    if (mobile) {
      const crownEl = document.getElementById("mobile-crown");
      const crownRect = crownEl && isElementVisuallyRendered(crownEl) ? crownEl.getBoundingClientRect() : null;
      const crownBottom = crownRect ? Math.min(82, Math.ceil(crownRect.bottom)) : 52;
      const dockEl = document.getElementById("mobile-glyph-dock");
      const dockRect = dockEl && isElementVisuallyRendered(dockEl) ? dockEl.getBoundingClientRect() : null;
      const dockTop = dockRect ? Math.floor(dockRect.top) : vh - 64;

      // Smart opposite-zone placement so the circular sky in the center is NEVER covered:
      // - Top-bar orb spotlight (Stops 4, 5, 6, 7) -> anchor card cleanly in bottom chalkboard
      // - Bottom dock / sheet spotlight (Stops 1, 2, 3) -> compact top strip right below top bar
      const targetInTopHalf = targetRect ? (targetRect.top + targetRect.bottom) * 0.5 < vh * 0.42 : false;
      const anchor = step.mobileCardAnchor === "top"
        ? "top"
        : (step.mobileCardAnchor === "bottom" || targetInTopHalf ? "bottom" : "top");

      const left = Math.max(10, Math.round((vw - cardW) / 2));
      tourCardEl.classList.toggle("is-mobile-anchor-top", anchor === "top");
      tourCardEl.classList.toggle("is-mobile-anchor-bottom", anchor === "bottom");

      if (anchor === "top") {
        const topPx = Math.max(52, crownBottom + 4);
        const maxTopBand = Math.min(246, Math.max(182, Math.round(vh * 0.30)));
        const availAboveTarget = targetRect && targetRect.top > topPx + 140
          ? Math.min(maxTopBand, Math.floor(targetRect.top - topPx - 10))
          : maxTopBand;
        tourCardEl.style.left = `${left}px`;
        tourCardEl.style.top = `${Math.round(topPx)}px`;
        tourCardEl.style.bottom = "";
        tourCardEl.style.maxHeight = `${Math.max(176, availAboveTarget)}px`;
      } else {
        const bottomClearance = Math.max(64, Math.min(96, vh - dockTop + 8));
        const maxBottomBand = Math.min(268, Math.max(198, Math.round(vh * 0.33)));
        tourCardEl.style.left = `${left}px`;
        tourCardEl.style.top = "";
        tourCardEl.style.bottom = `calc(${Math.round(bottomClearance)}px + env(safe-area-inset-bottom, 0px))`;
        tourCardEl.style.maxHeight = `${maxBottomBand}px`;
      }

      tourCardEl.dataset.placement = anchor;
      return;
    }

    // Desktop: NEVER center over the live circular sky disc!
    // Always dock cleanly into open side margins / lower-left or lower-right corners clear of the central sky circle.
    tourCardEl.classList.remove("is-mobile-anchor-top", "is-mobile-anchor-bottom");
    tourCardEl.style.bottom = "";
    tourCardEl.style.maxHeight = "";
    const topSafe = 74;
    const bottomSafe = 86;
    let leftEdge = 22;
    let fsDockRect = null;
    if (vw >= 1040 && typeof document !== "undefined") {
      const fsDockEl = document.getElementById("fs-tools-dock");
      if (fsDockEl && isElementVisuallyRendered(fsDockEl)) {
        const dockRect = fsDockEl.getBoundingClientRect();
        if (dockRect && dockRect.width > 0 && dockRect.right > 0) {
          fsDockRect = dockRect;
          leftEdge = Math.max(94, Math.ceil(dockRect.right) + 14);
        }
      }
    }
    const rightEdge = Math.max(leftEdge, vw - cardW - 22);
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
      // Approximate intrusion area proportional to chord penetration depth squared
      const pen = skyR - dist;
      return pen * Math.min(b.bottom - b.top, 2 * Math.sqrt(Math.max(0, skyR * skyR - dist * dist)));
    };

    const extraObstacles = [];
    if (typeof document !== "undefined") {
      for (const obsId of ["desktop-sky-context-strip", "view-orb-instrument"]) {
        const el = document.getElementById(obsId);
        if (el && isElementVisuallyRendered(el)) {
          const r = el.getBoundingClientRect();
          if (r && r.width > 0 && r.height > 0) {
            extraObstacles.push({
              left: r.left - 8,
              top: r.top - 8,
              right: r.right + 8,
              bottom: r.bottom + 8,
            });
          }
        }
      }
      const savedDrawerEl = document.getElementById("saved-moments-drawer");
      if (savedDrawerEl && !savedDrawerEl.hidden && isElementVisuallyRendered(savedDrawerEl)) {
        const r = savedDrawerEl.getBoundingClientRect();
        if (r && r.width > 0 && r.height > 0) {
          extraObstacles.push({ left: r.left - 10, top: r.top - 10, right: r.right + 10, bottom: r.bottom + 10 });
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

    const preferRight = step.desktopPreferSide === "right";

    let bestSlot = dockSlots[0];
    let bestScore = Infinity;

    for (let i = 0; i < dockSlots.length; i++) {
      const slot = dockSlots[i];
      const minSlotLeft = slot.side === "left" && leftEdge + cardW + edgeMargin <= vw ? leftEdge : edgeMargin;
      const clampedLeft = Math.max(minSlotLeft, Math.min(vw - cardW - edgeMargin, slot.left));
      const clampedTop = Math.max(edgeMargin, Math.min(vh - cardH - edgeMargin, slot.top));
      const box = {
        left: clampedLeft,
        top: clampedTop,
        right: clampedLeft + cardW,
        bottom: clampedTop + cardH,
      };

      const skyOverlap = circleRectIntrusion(box);
      const fsDockOverlap = fsDockRect
        ? rectOverlapArea(box, {
          left: fsDockRect.left - 8,
          top: fsDockRect.top - 8,
          right: fsDockRect.right + 14,
          bottom: fsDockRect.bottom + 8,
        })
        : 0;
      const obstacleOverlap = extraObstacles.reduce((sum, obs) => sum + rectOverlapArea(box, obs), 0);
      const expandedTargetBox = targetRect
        ? (step.id === "themes-veils"
          ? {
            left: targetRect.left - 290,
            top: targetRect.top - 12,
            right: targetRect.right + 16,
            bottom: targetRect.bottom + 290,
          }
          : {
            left: targetRect.left - 10,
            top: targetRect.top - 10,
            right: targetRect.right + 10,
            bottom: targetRect.bottom + 10,
          })
        : null;
      const targetOverlap = expandedTargetBox
        ? rectOverlapArea(box, expandedTargetBox)
        : 0;
      const secondaryOverlap = secondaryRect
        ? rectOverlapArea(box, {
          left: secondaryRect.left - 8,
          top: secondaryRect.top - 8,
          right: secondaryRect.right + 8,
          bottom: secondaryRect.bottom + 8,
        })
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
  }

  function scheduleReposition() {
    if (activePhase !== "tour") return;
    if (typeof requestAnimationFrame === "function") {
      if (rafRepositionId) cancelAnimationFrame(rafRepositionId);
      rafRepositionId = requestAnimationFrame(() => {
        rafRepositionId = 0;
        applySpotlightAndPosition();
      });
    } else {
      applySpotlightAndPosition();
    }
  }

  function goToTourStep(index) {
    clearSettleTimers();
    const steps = getActiveTourSteps();
    currentStepIndex = Math.max(0, Math.min(steps.length - 1, index));
    const step = steps[currentStepIndex];
    const isDesktop = !isMobileViewport();
    activateStepHostState(step);
    applyStepDemo(step, { isDesktop });
    renderTourStepContent(step);
    playTourStepAudio(step);
    applySpotlightAndPosition();
    if (tourCardEl) tourCardEl.scrollTop = 0;
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => {
        if (tourCardEl) tourCardEl.scrollTop = 0;
      });
    }

    // Reposition again after drawer/orb/panel CSS transitions settle
    settleTimers.push(setTimeout(() => {
      applySpotlightAndPosition();
      if (tourCardEl) tourCardEl.scrollTop = 0;
    }, 100));
    settleTimers.push(setTimeout(() => applySpotlightAndPosition(), 320));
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
          ? (document.querySelector('#mobile-glyph-dock [data-dock-panel="guide"]') || document.getElementById("btn-mobile-dock-glyph"))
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

    if (activePhase === "tour") {
      const tag = String(e.target?.tagName || "").toUpperCase();
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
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
    if (tourRootEl) tourRootEl.hidden = true;
    if (typeof document !== "undefined" && document.body) {
      document.body.classList.remove("is-onboarding-tour-open");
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
          modalBackdropEl?.querySelector("#ob-welcome-inscribe")?.focus();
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

  function startAppTour({ startStep = 0 } = {}) {
    if (destroyed) return;
    ensureMounted();
    if (!tourRootEl) return;

    if (typeof onEnterExplorer === "function") {
      onEnterExplorer();
    }

    hideModalOnly();
    if (!lastFocusedBeforeOpen && typeof document !== "undefined") {
      lastFocusedBeforeOpen = document.activeElement;
    }

    activePhase = "tour";
    tourRootEl.hidden = false;
    if (typeof document !== "undefined" && document.body) {
      document.body.classList.add("is-onboarding-tour-open");
    }

    syncSampleBanner();
    goToTourStep(startStep);

    settleTimers.push(
      setTimeout(() => {
        if (activePhase === "tour") {
          if (tourCardEl) tourCardEl.scrollTop = 0;
          tourNextBtnEl?.focus({ preventScroll: true });
        }
      }, 60)
    );
  }

  function replayFullOnboarding() {
    const saved = loadLocalBirthProfile(storage);
    if (saved && !saved.isSample) {
      // Returning personal user replaying the tour gets straight into the 7-stop interactive showcase!
      startAppTour({ startStep: 0 });
    } else {
      openWelcome({ prefillSaved: true });
    }
  }

  function close() {
    const wasTour = activePhase === "tour";
    launchPersonalGuideAfterBirth = false;
    openedFromWelcome = false;
    stopTourAudio();
    clearSettleTimers();
    if (wasTour) {
      cleanupTourDemos();
    } else {
      clearDemoTimers();
      clearDemoPulseHighlights();
    }
    hideModalOnly();
    if (tourRootEl) tourRootEl.hidden = true;
    if (tourSpotlightRingEl) tourSpotlightRingEl.hidden = true;
    if (tourSecondaryRingEl) tourSecondaryRingEl.hidden = true;
    if (typeof document !== "undefined" && document.body) {
      document.body.classList.remove("is-onboarding-tour-open", "is-onboarding-modal-open", "is-onboarding-welcome-floating");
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
    }
    if (typeof window !== "undefined") {
      window.removeEventListener("resize", scheduleReposition);
      window.removeEventListener("orientationchange", scheduleReposition);
      window.removeEventListener("scroll", scheduleReposition, true);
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

  return {
    openWelcome,
    openBirthSetup,
    startAppTour,
    replayFullOnboarding,
    pauseAudio: pauseTourAudio,
    close,
    isOpen,
    isUsingSampleProfile,
    syncSampleBanner,
    syncSavedCharts: renderSavedChartsStrip,
    destroy,
  };
}
