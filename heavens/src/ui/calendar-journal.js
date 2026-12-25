/**
 * Map of the Heavens — Minimal Astronomical Calendar & Personal Journal
 * =====================================================================
 * Pure ES module (Node/SSR-safe — zero top-level `window` or `document` access).
 *
 * Design Language (Zero AI Slop):
 *   - Clean columns, rows, and delicate 1px hairline work.
 *   - Zero rounded card containers, zero pill badges, zero cluttered witchcraft tropes.
 *   - Major lunar phases + observer sunrise/sunset computed deterministically from
 *     real analytical ephemeris (`solar-lunar-calendar.js`, Laws 1–4).
 *   - 100% private on-device storage (`CALENDAR_JOURNAL_STORAGE_KEY`).
 */

import {
  computeMonthMajorMoonPhases,
  computeMoonSnapshotForDate,
  computeSolarTimesForDate,
  formatDateInZone,
  formatDateStr,
  parseDateStrParts,
} from "../ephemeris/solar-lunar-calendar.js";
import { toFiniteNumberOrNull } from "../ephemeris/compass-engine.js";

export const CALENDAR_JOURNAL_STORAGE_KEY = "pathfindr.heavens.calendarJournal.v1";
export const SAVED_MOMENTS_STORAGE_KEY = "pathfindr.heavens.savedMoments.v1";
export const SAVED_MOMENTS_LEGACY_KEY = "pathfindr_heavens_saved_moments_v1";
export const DOUBLE_TAP_WINDOW_MS = 320;

/**
 * Curated theme-harmonious mark color palette.
 * Each swatch provides both its luminous dark-chalkboard hex and a WCAG-AA
 * high-contrast archival mineral ink hex for `body.is-sun` light paper.
 */
export const CALENDAR_MARK_COLORS = Object.freeze([
  Object.freeze({ id: "gold",    label: "Gold",    hex: "#e8c77a", sunHex: "#8a5a08" }),
  Object.freeze({ id: "cyan",    label: "Cyan",    hex: "#6fd8e6", sunHex: "#0c6278" }),
  Object.freeze({ id: "rose",    label: "Rose",    hex: "#e49bb6", sunHex: "#963458" }),
  Object.freeze({ id: "emerald", label: "Emerald", hex: "#6fd1a4", sunHex: "#176b48" }),
  Object.freeze({ id: "violet",  label: "Violet",  hex: "#b39ddb", sunHex: "#553887" }),
  Object.freeze({ id: "ember",   label: "Ember",   hex: "#e59872", sunHex: "#9e481e" }),
  Object.freeze({ id: "ivory",   label: "Ivory",   hex: "#f2e6cc", sunHex: "#3b2c15" }),
]);

const MARK_COLOR_BY_HEX = new Map(CALENDAR_MARK_COLORS.map((c) => [c.hex.toLowerCase(), c]));
const MARK_COLOR_BY_ID = new Map(CALENDAR_MARK_COLORS.map((c) => [c.id.toLowerCase(), c]));

export function normalizeMarkColor(rawColor) {
  if (typeof rawColor !== "string") return null;
  const cleaned = rawColor.trim().toLowerCase();
  if (!cleaned) return null;
  const byId = MARK_COLOR_BY_ID.get(cleaned);
  if (byId) return byId.hex;
  const byHex = MARK_COLOR_BY_HEX.get(cleaned);
  if (byHex) return byHex.hex;
  if (/^#[0-9a-f]{6}$/.test(cleaned)) return cleaned;
  return null;
}

function darkenHexForLightPaper(hex) {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return "#3b2c15";
  const r = parseInt(m[1], 16);
  const g = parseInt(m[2], 16);
  const b = parseInt(m[3], 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  if (lum <= 0.42) return hex;
  const factor = 0.48;
  const dr = Math.max(0, Math.round(r * factor));
  const dg = Math.max(0, Math.round(g * factor));
  const db = Math.max(0, Math.round(b * factor));
  return `#${dr.toString(16).padStart(2, "0")}${dg.toString(16).padStart(2, "0")}${db.toString(16).padStart(2, "0")}`;
}

export function resolveMarkColorTokens(rawColor) {
  const hex = normalizeMarkColor(rawColor);
  if (!hex) return null;
  const preset = MARK_COLOR_BY_HEX.get(hex.toLowerCase());
  if (preset) return preset;
  return {
    id: hex,
    label: hex,
    hex,
    sunHex: darkenHexForLightPaper(hex),
  };
}

function buildMarkColorStyleAttr(rawColor) {
  const tokens = resolveMarkColorTokens(rawColor);
  if (!tokens) return "";
  return ` style="--cj-mark-dark:${tokens.hex};--cj-mark-sun:${tokens.sunHex};"`;
}

function extractMomentDateStr(moment) {
  if (!moment || typeof moment !== "object") return null;
  if (typeof moment.dateStr === "string") {
    const d = moment.dateStr.trim().slice(0, 10);
    if (parseDateStrParts(d)) return d;
  }
  const tz = typeof moment.ianaTz === "string" && moment.ianaTz.trim() ? moment.ianaTz.trim() : null;
  const tzOffMin = toFiniteNumberOrNull(moment.tzOffsetMin);
  const tzOffStr = tzOffMin !== null
    ? `${tzOffMin < 0 ? "-" : "+"}${String(Math.floor(Math.abs(Math.round(tzOffMin)) / 60)).padStart(2, "0")}:${String(Math.abs(Math.round(tzOffMin)) % 60).padStart(2, "0")}`
    : null;
  if (typeof moment.timestampIso === "string" && moment.timestampIso.trim()) {
    const ms = Date.parse(moment.timestampIso.trim());
    if (Number.isFinite(ms)) {
      const localD = formatDateInZone(ms, tz, tzOffStr);
      if (localD && parseDateStrParts(localD)) return localD;
    }
    const d = moment.timestampIso.trim().slice(0, 10);
    if (parseDateStrParts(d)) return d;
  }
  if (typeof moment.savedAtIso === "string" && moment.savedAtIso.trim()) {
    const ms = Date.parse(moment.savedAtIso.trim());
    if (Number.isFinite(ms)) {
      const localD = formatDateInZone(ms, tz, tzOffStr);
      if (localD && parseDateStrParts(localD)) return localD;
    }
    const d = moment.savedAtIso.trim().slice(0, 10);
    if (parseDateStrParts(d)) return d;
  }
  return null;
}

function formatMomentTimeLabel(moment) {
  if (!moment || typeof moment !== "object") return "";
  if (typeof moment.timeLabel === "string" && moment.timeLabel.trim()) {
    return moment.timeLabel.trim().slice(0, 24);
  }
  if (typeof moment.timeStr === "string" && /^\d{2}:\d{2}/.test(moment.timeStr.trim())) {
    const parts = moment.timeStr.trim().split(":");
    const hh = Number(parts[0]);
    const mm = Number(parts[1]);
    if (Number.isInteger(hh) && Number.isInteger(mm) && hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
      const suffix = hh >= 12 ? "PM" : "AM";
      const h12 = hh % 12 || 12;
      return `${h12}:${String(mm).padStart(2, "0")} ${suffix}`;
    }
    return moment.timeStr.trim().slice(0, 5);
  }
  const iso = typeof moment.timestampIso === "string" && moment.timestampIso.trim()
    ? moment.timestampIso.trim()
    : (typeof moment.savedAtIso === "string" ? moment.savedAtIso.trim() : "");
  if (iso) {
    const parsed = new Date(iso);
    if (Number.isFinite(parsed.getTime())) {
      try {
        const opts = { hour: "numeric", minute: "2-digit" };
        if (typeof moment.ianaTz === "string" && moment.ianaTz.trim()) {
          opts.timeZone = moment.ianaTz.trim();
        }
        return new Intl.DateTimeFormat("en-US", opts).format(parsed);
      } catch {
        return iso.slice(11, 16);
      }
    }
  }
  return "";
}

function resolveMomentZoom(moment) {
  if (!moment || typeof moment !== "object") return null;
  const candidates = [moment.zoom, moment.cameraZoom, moment.viewZoom, moment.scale];
  for (const raw of candidates) {
    const n = toFiniteNumberOrNull(raw);
    if (n !== null && n > 0) return n;
  }
  return null;
}

export function getAllSavedMomentsFromStorage(storage = resolveDefaultStorage()) {
  if (!storage || typeof storage.getItem !== "function") return [];
  const keys = [SAVED_MOMENTS_STORAGE_KEY, SAVED_MOMENTS_LEGACY_KEY];
  const seenIds = new Set();
  const matches = [];
  for (const key of keys) {
    try {
      const rawText = storage.getItem(key);
      if (!rawText) continue;
      const parsed = JSON.parse(rawText);
      if (!Array.isArray(parsed)) continue;
      for (const item of parsed) {
        if (!item || typeof item !== "object") continue;
        const itemDate = extractMomentDateStr(item);
        if (!itemDate) continue;
        const dedupeKey = typeof item.id === "string" && item.id.trim()
          ? item.id.trim()
          : `${itemDate}|${item.title || item.label || ""}|${item.timeStr || item.timestampIso || item.savedAtIso || ""}`;
        if (seenIds.has(dedupeKey)) continue;
        seenIds.add(dedupeKey);
        matches.push({ item, itemDate });
      }
    } catch {
      // Ignore malformed storage entries safely
    }
  }
  return matches;
}

export function getSavedMomentsForDateFromStorage(dateStr, storage = resolveDefaultStorage()) {
  if (!parseDateStrParts(dateStr)) return [];
  return getAllSavedMomentsFromStorage(storage)
    .filter((entry) => entry.itemDate === dateStr)
    .map((entry) => entry.item)
    .sort((a, b) =>
      String(b.savedAtIso || b.timestampIso || "").localeCompare(String(a.savedAtIso || a.timestampIso || ""))
    );
}

/**
 * Clean, grounded geometric & astronomical default legend symbols.
 * Every glyph is strictly monochrome text-presentation across iOS WebKit,
 * Android Chrome, macOS, and Windows (zero color-emoji leaks, zero collision
 * with the 4 major lunar phase SVGs or the journal note diamond).
 */
export const DEFAULT_CALENDAR_LEGEND = Object.freeze([
  Object.freeze({ id: "clear", glyph: "\u2727", label: "Clear Sky", custom: false }),
  Object.freeze({ id: "notable", glyph: "\u2726", label: "Notable", custom: false }),
  Object.freeze({ id: "milestone", glyph: "\u25C8", label: "Milestone", custom: false }),
  Object.freeze({ id: "shift", glyph: "\u25B3", label: "Turning Point", custom: false }),
  Object.freeze({ id: "rest", glyph: "\u263E", label: "Quiet / Rest", custom: false }),
  Object.freeze({ id: "clarity", glyph: "\u2609", label: "Clarity", custom: false }),
  Object.freeze({ id: "done", glyph: "\u2713", label: "Completed", custom: false }),
  Object.freeze({ id: "reflect", glyph: "\u2248", label: "Reflective", custom: false }),
]);

const QUICK_CUSTOM_GLYPHS = Object.freeze([
  "\u2605", "\u25CE", "\u2756", "\u2295", "\u263D", "\u221E", "\u2736", "\u2020",
]);

const WEEKDAY_HEADERS = Object.freeze(["S", "M", "T", "W", "T", "F", "S"]);
const MONTH_NAMES = Object.freeze([
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
]);

// Single module-level controller registry (prevents duplicate global listener leaks)
let activeDesktopController = null;
let activeMobileController = null;
let globalListenersBound = false;

function bindGlobalListenersOnce() {
  if (typeof document === "undefined" || globalListenersBound) return;
  globalListenersBound = true;
  // Note: Desktop Escape key is handled cleanly in `app.js`'s canonical Escape priority chain
  // (so higher modals & sky shortcuts share ONE single source of truth).
  if (typeof window !== "undefined") {
    window.addEventListener?.("pagehide", () => {
      activeDesktopController?.flushPendingSave?.();
      activeMobileController?.flushPendingSave?.();
    });
  }
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      activeDesktopController?.flushPendingSave?.();
      activeMobileController?.flushPendingSave?.();
    }
  });
}

function isEditableTarget(el) {
  if (!el || typeof el !== "object") return false;
  const tag = String(el.tagName || "").toUpperCase();
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || Boolean(el.isContentEditable);
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function resolveDefaultStorage() {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Private browsing / sandbox
  }
  return null;
}

function sanitizeGlyph(raw) {
  const cleaned = String(raw || "").trim();
  if (!cleaned) return "";
  if (typeof Intl !== "undefined" && typeof Intl.Segmenter === "function") {
    try {
      const seg = new Intl.Segmenter("en", { granularity: "grapheme" });
      const graphemes = [];
      for (const part of seg.segment(cleaned)) {
        graphemes.push(part.segment);
        if (graphemes.length >= 2) break;
      }
      return graphemes.join("");
    } catch {
      // Fall back below
    }
  }
  return Array.from(cleaned).slice(0, 2).join("");
}

function sanitizeLabel(raw, maxLen = 28) {
  return String(raw || "").replace(/\s+/g, " ").trim().slice(0, maxLen);
}

function buildEmptyStore() {
  return {
    version: 1,
    legend: DEFAULT_CALENDAR_LEGEND.map((item) => ({ ...item })),
    days: {},
  };
}

function sanitizeStore(raw) {
  const base = buildEmptyStore();
  if (!raw || typeof raw !== "object") return base;

  const seenIds = new Set();
  const nextLegend = [];
  const rawLegend = Array.isArray(raw.legend) ? raw.legend : [];
  const rawById = new Map();
  for (const item of rawLegend) {
    if (item && typeof item.id === "string" && item.id.trim()) {
      rawById.set(item.id.trim().slice(0, 40), item);
    }
  }

  for (const def of DEFAULT_CALENDAR_LEGEND) {
    const override = rawById.get(def.id);
    const label = sanitizeLabel(override?.label, 28) || def.label;
    const glyph = sanitizeGlyph(override?.glyph) || def.glyph;
    const color = normalizeMarkColor(override?.color);
    nextLegend.push({
      id: def.id,
      glyph,
      label,
      custom: false,
      ...(color ? { color } : {}),
    });
    seenIds.add(def.id);
  }

  const FORBIDDEN_IDS = new Set(["__proto__", "constructor", "prototype", "toString", "valueOf"]);
  for (const item of rawLegend) {
    if (!item || typeof item !== "object") continue;
    const rawId = typeof item.id === "string" ? item.id.trim() : "";
    const cleanId = rawId.slice(0, 40);
    if (!cleanId || FORBIDDEN_IDS.has(cleanId) || seenIds.has(cleanId)) continue;
    const glyph = sanitizeGlyph(item.glyph);
    const label = sanitizeLabel(item.label, 28);
    if (!glyph || !label) continue;
    const color = normalizeMarkColor(item.color);
    nextLegend.push({
      id: cleanId,
      glyph,
      label,
      custom: true,
      ...(color ? { color } : {}),
    });
    seenIds.add(cleanId);
    if (nextLegend.length >= 24) break;
  }

  const nextDays = {};
  if (raw.days && typeof raw.days === "object" && !Array.isArray(raw.days)) {
    for (const [dateKey, entry] of Object.entries(raw.days)) {
      if (!parseDateStrParts(dateKey) || !entry || typeof entry !== "object") continue;
      const marks = Array.isArray(entry.marks)
        ? Array.from(
            new Set(
              entry.marks
                .map((id) => String(id || "").trim().slice(0, 40))
                .filter((id) => seenIds.has(id))
            )
          ).slice(0, 8)
        : [];
      const title = String(entry.title || "").trim().slice(0, 120);
      const body = String(entry.body || "").slice(0, 12000);
      if (marks.length === 0 && !title && !body.trim()) continue;
      nextDays[dateKey] = {
        marks,
        title,
        body,
        updatedAt: typeof entry.updatedAt === "string" ? entry.updatedAt : new Date().toISOString(),
      };
    }
  }

  return {
    version: 1,
    legend: nextLegend,
    days: nextDays,
  };
}

export function loadCalendarJournalStore(storage = resolveDefaultStorage()) {
  if (!storage || typeof storage.getItem !== "function") {
    return buildEmptyStore();
  }
  try {
    const rawText = storage.getItem(CALENDAR_JOURNAL_STORAGE_KEY);
    if (!rawText) return buildEmptyStore();
    return sanitizeStore(JSON.parse(rawText));
  } catch {
    return buildEmptyStore();
  }
}

export function saveCalendarJournalStore(store, storage = resolveDefaultStorage(), metaOut = null) {
  const clean = sanitizeStore(store);
  let persisted = false;
  if (storage && typeof storage.setItem === "function") {
    try {
      storage.setItem(CALENDAR_JOURNAL_STORAGE_KEY, JSON.stringify(clean));
      persisted = true;
    } catch {
      persisted = false;
    }
  }
  if (metaOut && typeof metaOut === "object") {
    metaOut.persisted = persisted;
  }
  return clean;
}

export function toggleDayLegendMark(store, dateStr, symbolId) {
  if (!parseDateStrParts(dateStr)) return sanitizeStore(store);
  const clean = sanitizeStore(store);
  const cleanId = String(symbolId || "").trim().slice(0, 40);
  const validSymbol = clean.legend.some((item) => item.id === cleanId);
  if (!validSymbol) return clean;

  const existing = clean.days[dateStr] || { marks: [], title: "", body: "", updatedAt: new Date().toISOString() };
  const has = existing.marks.includes(cleanId);
  const marks = has
    ? existing.marks.filter((id) => id !== cleanId)
    : [...existing.marks, cleanId].slice(0, 8);

  if (marks.length === 0 && !existing.title && !existing.body.trim()) {
    delete clean.days[dateStr];
  } else {
    clean.days[dateStr] = {
      ...existing,
      marks,
      updatedAt: new Date().toISOString(),
    };
  }
  return clean;
}

export function saveDayJournalEntry(store, dateStr, { title = "", body = "" } = {}) {
  if (!parseDateStrParts(dateStr)) return sanitizeStore(store);
  const clean = sanitizeStore(store);
  const existing = clean.days[dateStr] || { marks: [], title: "", body: "", updatedAt: new Date().toISOString() };
  const nextTitle = String(title || "").trim().slice(0, 120);
  const nextBody = String(body || "").slice(0, 12000);

  if (existing.marks.length === 0 && !nextTitle && !nextBody.trim()) {
    delete clean.days[dateStr];
  } else {
    clean.days[dateStr] = {
      ...existing,
      title: nextTitle,
      body: nextBody,
      updatedAt: new Date().toISOString(),
    };
  }
  return clean;
}

export function deleteDayJournalNote(store, dateStr) {
  if (!parseDateStrParts(dateStr)) return sanitizeStore(store);
  const clean = sanitizeStore(store);
  const existing = clean.days[dateStr];
  if (!existing) return clean;
  if (existing.marks.length === 0) {
    delete clean.days[dateStr];
  } else {
    clean.days[dateStr] = {
      ...existing,
      title: "",
      body: "",
      updatedAt: new Date().toISOString(),
    };
  }
  return clean;
}

export function addCustomLegendSymbol(store, { glyph, label, color = null } = {}) {
  const clean = sanitizeStore(store);
  const g = sanitizeGlyph(glyph);
  const lbl = sanitizeLabel(label, 28);
  if (!g || !lbl) {
    return { ok: false, error: "Enter a symbol and a short label.", store: clean, item: null };
  }
  if (clean.legend.length >= 24) {
    return { ok: false, error: "Legend limit reached (24 symbols). Remove one to add another.", store: clean, item: null };
  }
  const cleanColor = normalizeMarkColor(color);
  const id = `custom_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`.slice(0, 40);
  const item = { id, glyph: g, label: lbl, custom: true, ...(cleanColor ? { color: cleanColor } : {}) };
  clean.legend.push(item);
  return { ok: true, error: null, store: clean, item };
}

export function setLegendSymbolColor(store, symbolId, color) {
  const clean = sanitizeStore(store);
  const cleanId = String(symbolId || "").trim().slice(0, 40);
  const item = clean.legend.find((entry) => entry.id === cleanId);
  if (!item) return clean;
  const cleanColor = normalizeMarkColor(color);
  if (cleanColor) {
    item.color = cleanColor;
  } else {
    delete item.color;
  }
  return clean;
}

export function removeCustomLegendSymbol(store, symbolId) {
  const clean = sanitizeStore(store);
  const cleanId = String(symbolId || "").trim().slice(0, 40);
  const target = clean.legend.find((item) => item.id === cleanId);
  if (!target || !target.custom) return clean;
  clean.legend = clean.legend.filter((item) => item.id !== cleanId);
  for (const [dateKey, entry] of Object.entries(clean.days)) {
    const marks = entry.marks.filter((id) => id !== cleanId);
    if (marks.length === 0 && !entry.title && !entry.body.trim()) {
      delete clean.days[dateKey];
    } else {
      clean.days[dateKey] = { ...entry, marks };
    }
  }
  return clean;
}

export function renameLegendSymbol(store, symbolId, newLabel, newGlyph = null) {
  const clean = sanitizeStore(store);
  const cleanId = String(symbolId || "").trim().slice(0, 40);
  const lbl = sanitizeLabel(newLabel, 28);
  if (!lbl) return clean;
  const item = clean.legend.find((entry) => entry.id === cleanId);
  if (item) {
    item.label = lbl;
    if (newGlyph !== null && newGlyph !== undefined) {
      const g = sanitizeGlyph(newGlyph);
      if (g) item.glyph = g;
    }
  }
  return clean;
}

/**
 * Pure monochrome SVG glyphs for the 4 major astronomical lunar phases.
 */
export function renderMajorPhaseSvg(phaseKey, size = 11) {
  const s = Math.max(9, Math.min(20, Math.round(Number(size) || 11)));
  if (phaseKey === "new") {
    return `<svg class="cj-phase-svg cj-phase-svg--new" viewBox="0 0 14 14" width="${s}" height="${s}" aria-hidden="true"><circle cx="7" cy="7" r="4.6" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>`;
  }
  if (phaseKey === "full") {
    return `<svg class="cj-phase-svg cj-phase-svg--full" viewBox="0 0 14 14" width="${s}" height="${s}" aria-hidden="true"><circle cx="7" cy="7" r="4.8" fill="currentColor"/></svg>`;
  }
  if (phaseKey === "first_quarter") {
    return `<svg class="cj-phase-svg cj-phase-svg--fq" viewBox="0 0 14 14" width="${s}" height="${s}" aria-hidden="true"><circle cx="7" cy="7" r="4.6" fill="none" stroke="currentColor" stroke-width="1.05"/><path d="M7 2.4 A4.6 4.6 0 0 1 7 11.6 Z" fill="currentColor"/></svg>`;
  }
  if (phaseKey === "last_quarter") {
    return `<svg class="cj-phase-svg cj-phase-svg--lq" viewBox="0 0 14 14" width="${s}" height="${s}" aria-hidden="true"><circle cx="7" cy="7" r="4.6" fill="none" stroke="currentColor" stroke-width="1.05"/><path d="M7 2.4 A4.6 4.6 0 0 0 7 11.6 Z" fill="currentColor"/></svg>`;
  }
  return "";
}

function formatReadableDate(dateStr) {
  const p = parseDateStrParts(dateStr);
  if (!p) return String(dateStr || "");
  const dt = new Date(0);
  dt.setUTCFullYear(p.year, p.month - 1, p.day);
  dt.setUTCHours(12, 0, 0, 0);
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(dt);
}

function shiftDateStr(dateStr, deltaDays) {
  const p = parseDateStrParts(dateStr);
  if (!p) return dateStr;
  const dt = new Date(0);
  dt.setUTCFullYear(p.year, p.month - 1, p.day + deltaDays);
  dt.setUTCHours(12, 0, 0, 0);
  const y = dt.getUTCFullYear();
  if (y < 1850) return "1850-01-01";
  if (y > 2050) return "2050-12-31";
  return formatDateStr(y, dt.getUTCMonth() + 1, dt.getUTCDate());
}

/**
 * Create the shared Calendar & Journal controller.
 * Mounts cleanly into BOTH:
 *   - Desktop right-side drawer (`#desktop-calendar-journal-drawer`)
 *   - Mobile bottom-sheet view (`#mobile-calendar-journal-pane`)
 */
export function createCalendarJournalController(deps = {}) {
  const storage = deps.storage || resolveDefaultStorage();
  let store = loadCalendarJournalStore(storage);

  const getObserver = () => {
    const obs = typeof deps.getObserverContext === "function" ? (deps.getObserverContext() || {}) : {};
    const latDeg = toFiniteNumberOrNull(obs.latDeg);
    const lonDeg = toFiniteNumberOrNull(obs.lonDeg);
    const explicitTz = typeof obs.ianaTz === "string" && obs.ianaTz.trim() ? obs.ianaTz.trim() : null;
    const tzOffsetStr = typeof obs.tzOffsetStr === "string" && obs.tzOffsetStr.trim() ? obs.tzOffsetStr.trim() : null;
    // Only fall back to browser timezone when NEITHER explicit ianaTz NOR explicit tzOffsetStr/lonDeg is present
    const ianaTz = explicitTz || (!tzOffsetStr && lonDeg === null && typeof Intl !== "undefined"
      ? Intl.DateTimeFormat().resolvedOptions().timeZone
      : null);
    const locationLabel = typeof obs.locationLabel === "string" && obs.locationLabel.trim()
      ? obs.locationLabel.trim()
      : "Local Horizon";
    const activeSkyDateStr = typeof obs.activeSkyDateStr === "string" && parseDateStrParts(obs.activeSkyDateStr)
      ? obs.activeSkyDateStr
      : null;
    const activeSkyUtcMs = toFiniteNumberOrNull(obs.activeSkyUtcMs);
    const lonFallbackOffset = !ianaTz && !tzOffsetStr && lonDeg !== null
      ? (() => {
          const hrs = Math.round(lonDeg / 15);
          if (hrs === 0) return "+00:00";
          return `${hrs > 0 ? "+" : "-"}${String(Math.abs(hrs)).padStart(2, "0")}:00`;
        })()
      : tzOffsetStr;
    const todayDateStr = formatDateInZone(Date.now(), ianaTz, lonFallbackOffset) || new Date().toISOString().slice(0, 10);
    const activeMode = obs.activeMode === "birth" ? "birth" : "local";
    return { latDeg, lonDeg, ianaTz, tzOffsetStr: lonFallbackOffset, locationLabel, activeSkyDateStr, activeSkyUtcMs, activeMode, todayDateStr };
  };

  const initialObs = getObserver();
  const initParts = parseDateStrParts(initialObs.todayDateStr) || { year: 2026, month: 12, day: 23 };

  const ui = {
    view: "calendar", // "calendar" | "journal"
    year: initParts.year,
    month: initParts.month, // 1..12
    selectedDateStr: initialObs.todayDateStr,
    monthPickerOpen: false,
    monthPickerYear: initParts.year,
    marksOpen: false,
    editingMarksMode: false,
    stampBrushSymbolId: null,
    filterSymbolId: null,
    colorPickerForId: null,
    customFormOpen: false,
    customGlyphDraft: "",
    customLabelDraft: "",
    customColorDraft: CALENDAR_MARK_COLORS[0].hex,
    editingSymbolId: null,
    editingSymbolDraft: "",
    editingSymbolGlyphDraft: "",
    armedRemoveSymbolId: null,
    armedDeleteMomentId: null,
    deleteNoteArmedFor: null,
    logSearchQuery: "",
    logShowAll: false,
    marksFeedback: "",
    statusMessage: "",
    customFormError: "",
  };

  const getNowMs = () => {
    if (typeof deps.nowMs === "function") return Number(deps.nowMs()) || 0;
    if (typeof performance !== "undefined" && typeof performance.now === "function") {
      return performance.now();
    }
    return Date.now();
  };

  let lastDayTapDate = null;
  let lastDayTapAtMs = -Infinity;
  let pointerTrack = null;
  let renderedDayMoments = [];

  function resolveSavedMomentsForDate(dateStr) {
    if (!parseDateStrParts(dateStr)) return [];
    if (typeof deps.getSavedMomentsForDate === "function") {
      try {
        const list = deps.getSavedMomentsForDate(dateStr);
        return Array.isArray(list) ? list : [];
      } catch {
        return [];
      }
    }
    return getSavedMomentsForDateFromStorage(dateStr, storage);
  }

  function resolveActiveThemeId(explicitTheme = null) {
    if (typeof explicitTheme === "string" && explicitTheme.trim()) {
      return explicitTheme.trim();
    }
    if (typeof deps.getTheme === "function") {
      const fromDeps = deps.getTheme();
      if (typeof fromDeps === "string" && fromDeps.trim()) return fromDeps.trim();
    }
    if (typeof document !== "undefined" && document.body?.classList) {
      const cl = document.body.classList;
      if (cl.contains("is-sun")) return "ARCHIVAL_SUN";
      if (cl.contains("is-sky")) return "CELESTIAL_SKY";
      if (cl.contains("is-cosmic-rose")) return "COSMIC_ROSE";
      if (cl.contains("is-rose")) return "ROSE_AMETHYST";
      if (cl.contains("is-cosmic-emerald")) return "COSMIC_EMERALD";
      if (cl.contains("is-emerald")) return "CELESTIAL_EMERALD";
      if (cl.contains("is-dune")) return "DUNE_TAROT";
      if (cl.contains("is-ahsoka")) return "AHSOKA_HOLO";
      if (cl.contains("is-gilded")) return "GILDED_OBSIDIAN";
    }
    return "ASA_SMITH_1850";
  }

  let activeThemeId = resolveActiveThemeId(deps.initialTheme || null);
  let desktopDrawerEl = null;
  let desktopTriggerEl = null;
  let desktopOpen = false;
  let mobileContainerEl = null;
  let saveTimer = null;

  function clearSaveTimer() {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
  }

  function persist() {
    const meta = { persisted: false };
    store = saveCalendarJournalStore(store, storage, meta);
    return meta.persisted;
  }

  function isDesktopEffectivelyVisible() {
    if (!desktopDrawerEl || !desktopOpen || desktopDrawerEl.hidden) return false;
    if (typeof window !== "undefined" && window.innerWidth <= 1039) return false;
    if (typeof window !== "undefined" && typeof window.getComputedStyle === "function") {
      try {
        const cs = window.getComputedStyle(desktopDrawerEl);
        if (cs && (cs.display === "none" || cs.visibility === "hidden")) return false;
      } catch { /* ignore detached/non-DOM mocks */ }
    }
    return true;
  }

  function isMobileEffectivelyVisible() {
    if (!mobileContainerEl || mobileContainerEl.hidden) return false;
    const sheet = mobileContainerEl.closest?.("#mobile-sheet");
    if (sheet && sheet.hidden) return false;
    return true;
  }

  function getActiveEditableHost() {
    if (isDesktopEffectivelyVisible() && desktopDrawerEl.querySelector('[data-cj-field="body"]')) {
      return desktopDrawerEl;
    }
    if (isMobileEffectivelyVisible() && mobileContainerEl.querySelector('[data-cj-field="body"]')) {
      return mobileContainerEl;
    }
    return null;
  }

  function flushPendingEditorSave(rootEl = null) {
    clearSaveTimer();
    const host = rootEl || getActiveEditableHost();
    if (!host) return false;
    const titleEl = host.querySelector('[data-cj-field="title"]');
    const bodyEl = host.querySelector('[data-cj-field="body"]');
    if (!titleEl && !bodyEl) return false;
    store = saveDayJournalEntry(store, ui.selectedDateStr, {
      title: titleEl ? titleEl.value : "",
      body: bodyEl ? bodyEl.value : "",
    });
    const ok = persist();
    ui.statusMessage = ok ? "Saved privately on this device" : "Storage unavailable. Note kept for this session.";
    return ok;
  }

  function resolveSavedMomentDatesSet() {
    const dates = new Set();
    for (const entry of getAllSavedMomentsFromStorage(storage)) {
      if (entry.itemDate) dates.add(entry.itemDate);
    }
    return dates;
  }

  function buildHistoryHtml(selDate, legendById) {
    const rawEntries = Object.entries(store.days)
      .filter(([, e]) => Boolean(e && (e.title || (e.body && e.body.trim()) || (e.marks && e.marks.length > 0))))
      .sort(([a], [b]) => b.localeCompare(a));

    const totalCount = rawEntries.length;
    const query = String(ui.logSearchQuery || "").trim().toLowerCase();
    const activeFilterId = ui.filterSymbolId && legendById.has(ui.filterSymbolId) ? ui.filterSymbolId : null;

    const filteredEntries = rawEntries.filter(([dKey, e]) => {
      if (activeFilterId && !(e.marks || []).includes(activeFilterId)) return false;
      if (query) {
        const hay = `${dKey} ${e.title || ""} ${e.body || ""}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    const visibleLimit = ui.logShowAll ? filteredEntries.length : 24;
    const visibleEntries = filteredEntries.slice(0, visibleLimit);
    const hasMore = filteredEntries.length > visibleEntries.length;

    if (totalCount === 0) {
      return {
        count: 0,
        totalCount: 0,
        html: `<p class="cj-note-empty">Your dated notes and marked days appear here.</p>`,
      };
    }

    if (visibleEntries.length === 0) {
      return {
        count: 0,
        totalCount,
        html: `<p class="cj-note-empty">No entries match this filter.</p>`,
      };
    }

    return {
      count: filteredEntries.length,
      totalCount,
      html: `<ul class="cj-history-list">
        ${visibleEntries.map(([dKey, e]) => {
          const markSpans = (e.marks || [])
            .map((id) => legendById.get(id))
            .filter(Boolean)
            .map((item) => {
              const colorStyle = buildMarkColorStyleAttr(item.color);
              return `<span class="cj-history-glyph${colorStyle ? " cj-mark-colored" : ""}"${colorStyle}>${escapeHtml(item.glyph)}</span>`;
            })
            .join(" ");
          const label = (e.title || e.body || "").trim().slice(0, 64) || "Marked day";
          return `
            <li class="cj-history-row${dKey === selDate ? " is-active" : ""}">
              <button type="button" class="cj-history-btn" data-cj-jump-journal="${dKey}">
                <span class="cj-history-date">${escapeHtml(dKey)}</span>
                ${markSpans ? `<span class="cj-history-glyphs">${markSpans}</span>` : ""}
                <span class="cj-history-text">${escapeHtml(label)}</span>
              </button>
            </li>
          `;
        }).join("")}
      </ul>
      ${hasMore ? `<button type="button" class="cj-text-link cj-history-more-btn" data-cj-action="toggle-log-all">Show all ${filteredEntries.length} entries</button>` : ""}`,
    };
  }

  function renderHost(containerEl, { surface = "desktop", resetScroll = false } = {}) {
    if (!containerEl) return;
    const mobileSheetBody = surface === "mobile" ? containerEl.closest?.("#mobile-sheet-body") : null;
    const prevScrollEl = mobileSheetBody || containerEl.querySelector(".cj-scroll");
    const prevScrollTop = !resetScroll && prevScrollEl ? prevScrollEl.scrollTop : 0;

    const obs = getObserver();
    const selDate = parseDateStrParts(ui.selectedDateStr) ? ui.selectedDateStr : obs.todayDateStr;
    const monthPhases = computeMonthMajorMoonPhases({
      year: ui.year,
      month: ui.month,
      ianaTz: obs.ianaTz,
      tzOffsetStr: obs.tzOffsetStr,
      lonDeg: obs.lonDeg,
    });
    const phaseByDate = new Map();
    for (const ev of monthPhases) {
      if (!phaseByDate.has(ev.dateStr)) phaseByDate.set(ev.dateStr, ev);
    }

    const solar = computeSolarTimesForDate({
      dateStr: selDate,
      latDeg: obs.latDeg,
      lonDeg: obs.lonDeg,
      ianaTz: obs.ianaTz,
      tzOffsetStr: obs.tzOffsetStr,
    });
    const isSyncedToSky = obs.activeSkyDateStr === selDate;
    const moonSnap = computeMoonSnapshotForDate({
      dateStr: selDate,
      latDeg: obs.latDeg,
      lonDeg: obs.lonDeg,
      ianaTz: obs.ianaTz,
      tzOffsetStr: obs.tzOffsetStr,
      instantUtcMs: isSyncedToSky && obs.activeSkyUtcMs !== null ? obs.activeSkyUtcMs : null,
    });

    const legendById = new Map(store.legend.map((item) => [item.id, item]));
    if (ui.stampBrushSymbolId && !legendById.has(ui.stampBrushSymbolId)) ui.stampBrushSymbolId = null;
    if (ui.filterSymbolId && !legendById.has(ui.filterSymbolId)) ui.filterSymbolId = null;

    const dayEntry = store.days[selDate] || { marks: [], title: "", body: "" };
    const isTodaySelected = selDate === obs.todayDateStr;
    const isSkyOffLive = Boolean(
      obs.activeMode === "birth" || (obs.activeSkyDateStr && obs.activeSkyDateStr !== obs.todayDateStr)
    );
    const showReturnLive = isSkyOffLive;

    // Count monthly usage per symbol for at-a-glance pattern clarity
    const monthPrefix = `${String(ui.year).padStart(4, "0")}-${String(ui.month).padStart(2, "0")}-`;
    const monthCountsBySymbol = new Map();
    const usedSymbolsAllTime = new Set();
    for (const [dKey, entry] of Object.entries(store.days)) {
      const mList = Array.isArray(entry?.marks) ? entry.marks : [];
      for (const sid of mList) {
        usedSymbolsAllTime.add(sid);
        if (dKey.startsWith(monthPrefix)) {
          monthCountsBySymbol.set(sid, (monthCountsBySymbol.get(sid) || 0) + 1);
        }
      }
    }

    // Selected-day exact lunar phase (resolve even if selDate is in a different month)
    const selParts = parseDateStrParts(selDate);
    let selPhaseEv = phaseByDate.get(selDate) || null;
    if (!selPhaseEv && selParts && (selParts.year !== ui.year || selParts.month !== ui.month)) {
      const selMonthPhases = computeMonthMajorMoonPhases({
        year: selParts.year,
        month: selParts.month,
        ianaTz: obs.ianaTz,
        tzOffsetStr: obs.tzOffsetStr,
        lonDeg: obs.lonDeg,
      });
      selPhaseEv = selMonthPhases.find((ev) => ev.dateStr === selDate) || null;
    }

    const sunReadoutHtml = (() => {
      if (!solar.valid) {
        return `<span class="cj-astro-val">Set location for sunrise &amp; sunset</span>`;
      }
      if (solar.status === "polar_day") {
        return `<span class="cj-astro-val">Midnight Sun (24h daylight)</span>`;
      }
      if (solar.status === "polar_night") {
        return `<span class="cj-astro-val">Polar Night (no sunrise)</span>`;
      }
      return `
        <span class="cj-sun-pair"><span class="cj-astro-k">Rise</span> <strong>${escapeHtml(solar.sunriseLabel || "\u2014")}</strong></span>
        <span class="cj-dot" aria-hidden="true">&middot;</span>
        <span class="cj-sun-pair"><span class="cj-astro-k">Set</span> <strong>${escapeHtml(solar.sunsetLabel || "\u2014")}</strong></span>
        ${solar.daylightLabel ? `<span class="cj-dot" aria-hidden="true">&middot;</span><span class="cj-astro-sub">${escapeHtml(solar.daylightLabel)}</span>` : ""}
      `;
    })();

    const moonReadoutText = (() => {
      if (selPhaseEv) {
        const timePart = selPhaseEv.localTimeLabel ? ` \u00B7 ${selPhaseEv.localTimeLabel}` : "";
        const signPart = moonSnap?.moonSign ? ` \u00B7 Moon in ${moonSnap.moonSign}` : "";
        return `${selPhaseEv.label}${timePart}${signPart}`;
      }
      if (moonSnap) {
        return `${moonSnap.phaseLabel} \u00B7 ${moonSnap.illumPct}%${moonSnap.moonSign ? ` \u00B7 Moon in ${moonSnap.moonSign}` : ""}`;
      }
      return "";
    })();

    const compactJournalAstroHtml = (() => {
      const parts = [];
      if (solar.valid && solar.status === "normal" && solar.sunriseLabel && solar.sunsetLabel) {
        parts.push(`${escapeHtml(solar.sunriseLabel)}\u2013${escapeHtml(solar.sunsetLabel)}`);
      } else if (solar.valid && solar.status === "polar_day") {
        parts.push("Midnight Sun");
      } else if (solar.valid && solar.status === "polar_night") {
        parts.push("Polar Night");
      }
      if (moonReadoutText) {
        parts.push(escapeHtml(moonReadoutText));
      }
      return parts.join(' <span class="cj-dot" aria-hidden="true">&middot;</span> ');
    })();

    const headerBarHtml = surface === "desktop"
      ? `
        <header class="cj-head">
          <div class="cj-head-left">
            <span class="cj-icon-mask cj-head-icon" aria-hidden="true"></span>
            <span class="cj-head-title">CALENDAR &amp; JOURNAL</span>
          </div>
          <button type="button" class="cj-close-btn" data-cj-action="close-desktop" aria-label="Close Calendar and Journal">&times;</button>
        </header>
      `
      : "";

    const tabsHtml = `
      <nav class="cj-tabs" role="tablist" aria-label="Calendar and Journal views">
        <button type="button" class="cj-tab${ui.view === "calendar" ? " is-active" : ""}" role="tab" aria-selected="${ui.view === "calendar"}" data-cj-view="calendar">Calendar</button>
        <span class="cj-tab-sep" aria-hidden="true">/</span>
        <button type="button" class="cj-tab${ui.view === "journal" ? " is-active" : ""}" role="tab" aria-selected="${ui.view === "journal"}" data-cj-view="journal">Journal</button>
        <span class="cj-tab-spacer" aria-hidden="true"></span>
        <button type="button" class="cj-text-link${isTodaySelected ? " is-current" : ""}" data-cj-action="jump-today"${isTodaySelected ? ' aria-current="date"' : ""}>Today</button>
      </nav>
    `;

    // Legend stamp items: clean 2-column Stamp mode vs spacious 1-column Edit mode (zero truncation/mis-taps)
    const activeDayMarks = (dayEntry.marks || []).map((id) => legendById.get(id)).filter(Boolean);
    const isBrushActive = Boolean(ui.stampBrushSymbolId && ui.view === "calendar");

    const legendItemsHtml = store.legend.map((item) => {
      const active = dayEntry.marks.includes(item.id);
      const isBrushSelected = ui.stampBrushSymbolId === item.id;
      const isFiltered = ui.filterSymbolId === item.id;
      const isEditing = ui.editingSymbolId === item.id;
      const isRemoveArmed = ui.armedRemoveSymbolId === item.id;
      const isColorOpen = ui.colorPickerForId === item.id;
      const colorTokens = resolveMarkColorTokens(item.color);
      const colorStyle = buildMarkColorStyleAttr(item.color);
      const hasCustomColor = Boolean(colorTokens);
      const monthCount = monthCountsBySymbol.get(item.id) || 0;

      if (isEditing) {
        return `
          <form class="cj-legend-rename-form" data-cj-rename-form="${escapeHtml(item.id)}" novalidate>
            <input type="text" class="cj-input cj-input--glyph-edit" name="renameGlyph" maxlength="12" value="${escapeHtml(ui.editingSymbolGlyphDraft ?? item.glyph)}" aria-label="Symbol glyph for ${escapeHtml(item.label)}" />
            <input type="text" class="cj-input cj-input--rename" name="renameLabel" maxlength="28" value="${escapeHtml(ui.editingSymbolDraft ?? item.label)}" aria-label="Rename ${escapeHtml(item.label)}" />
            <button type="submit" class="cj-text-link cj-text-link--accent">Save</button>
            <button type="button" class="cj-text-link" data-cj-action="cancel-rename" aria-label="Cancel rename">&times;</button>
          </form>
        `;
      }

      const colorPickerRowHtml = isColorOpen
        ? `
          <div class="cj-color-row" role="group" aria-label="Choose color for ${escapeHtml(item.label)}" data-cj-color-row="${escapeHtml(item.id)}">
            <button type="button" class="cj-color-swatch cj-color-swatch--default${!hasCustomColor ? " is-selected" : ""}" data-cj-color-target="${escapeHtml(item.id)}" data-cj-set-color="" aria-label="Theme default color" aria-pressed="${!hasCustomColor}" title="Theme Default"></button>
            ${CALENDAR_MARK_COLORS.map((swatch) => {
              const isSelectedColor = (colorTokens?.hex || "").toLowerCase() === swatch.hex.toLowerCase();
              return `
                <button type="button" class="cj-color-swatch${isSelectedColor ? " is-selected" : ""}" data-cj-color-target="${escapeHtml(item.id)}" data-cj-set-color="${swatch.hex}" style="--cj-mark-dark:${swatch.hex};--cj-mark-sun:${swatch.sunHex};" aria-label="${escapeHtml(swatch.label)}" aria-pressed="${isSelectedColor}" title="${escapeHtml(swatch.label)}"></button>
              `;
            }).join("")}
          </div>
        `
        : "";

      if (ui.editingMarksMode) {
        return `
          <span class="cj-legend-slot cj-legend-slot--edit${active ? " is-active" : ""}${colorStyle ? " cj-mark-colored" : ""}"${colorStyle}>
            <button type="button" class="cj-legend-btn${active ? " is-active" : ""}" data-cj-mark="${escapeHtml(item.id)}" aria-pressed="${active}" title="${escapeHtml(item.label)}">
              <span class="cj-legend-glyph${colorStyle ? " cj-mark-colored" : ""}"${colorStyle} aria-hidden="true">${escapeHtml(item.glyph)}</span>
              <span class="cj-legend-label">${escapeHtml(item.label)}</span>
            </button>
            <button type="button" class="cj-legend-color-btn${isColorOpen ? " is-open" : ""}${!hasCustomColor ? " is-theme-default" : ""}" data-cj-pick-color-for="${escapeHtml(item.id)}"${hasCustomColor ? colorStyle : ""} aria-expanded="${isColorOpen}" aria-label="Color for ${escapeHtml(item.label)}" title="${hasCustomColor ? "Choose mark color" : "Theme default (tap to customize color)"}">
              <span class="cj-legend-color-chip" aria-hidden="true"></span>
            </button>
            <button type="button" class="cj-legend-edit" data-cj-rename-symbol="${escapeHtml(item.id)}" aria-label="Edit ${escapeHtml(item.label)}" title="Edit glyph or label">&#x270E;</button>
            ${item.custom ? `<button type="button" class="cj-legend-remove${isRemoveArmed ? " is-armed" : ""}" data-cj-remove-symbol="${escapeHtml(item.id)}" aria-label="${isRemoveArmed ? `Confirm remove ${escapeHtml(item.label)}` : `Remove custom symbol ${escapeHtml(item.label)}`}" title="${isRemoveArmed ? "Tap again to confirm removal" : "Remove custom symbol"}">${isRemoveArmed ? "Confirm" : "&times;"}</button>` : ""}
          </span>
          ${colorPickerRowHtml}
        `;
      }

      const highlightState = isBrushActive ? isBrushSelected : active;
      return `
        <span class="cj-legend-slot${highlightState ? " is-active" : ""}${isFiltered ? " is-filtered" : ""}${colorStyle ? " cj-mark-colored" : ""}"${colorStyle}>
          <button type="button" class="cj-legend-btn${highlightState ? " is-active" : ""}" data-cj-mark="${escapeHtml(item.id)}" aria-pressed="${highlightState}" title="${isBrushActive ? `Use ${escapeHtml(item.label)} stamp brush` : `Toggle ${escapeHtml(item.label)} on selected day`}">
            <span class="cj-legend-glyph${colorStyle ? " cj-mark-colored" : ""}"${colorStyle} aria-hidden="true">${escapeHtml(item.glyph)}</span>
            <span class="cj-legend-label">${escapeHtml(item.label)}</span>
            ${monthCount > 0 ? `<span class="cj-legend-count" aria-label="${monthCount} this month">${monthCount}</span>` : ""}
          </button>
          ${monthCount > 0 && ui.view === "calendar"
            ? `<button type="button" class="cj-legend-filter-btn${isFiltered ? " is-active" : ""}" data-cj-filter-symbol="${escapeHtml(item.id)}" aria-pressed="${isFiltered}" aria-label="${isFiltered ? `Clear ${escapeHtml(item.label)} highlight` : `Highlight ${escapeHtml(item.label)} days on calendar`}" title="${isFiltered ? "Clear highlight" : "Highlight on calendar"}">&#x25CE;</button>`
            : ""}
        </span>
        ${colorPickerRowHtml}
      `;
    }).join("");

    const customColorHex = normalizeMarkColor(ui.customColorDraft) || CALENDAR_MARK_COLORS[0].hex;
    const customSymbolFormHtml = ui.customFormOpen
      ? `
        <form class="cj-custom-form" data-cj-custom-form="true" novalidate>
          <div class="cj-quick-glyphs" role="group" aria-label="Quick symbol presets">
            ${QUICK_CUSTOM_GLYPHS.map((g) => `<button type="button" class="cj-quick-glyph-btn" data-cj-pick-glyph="${escapeHtml(g)}" title="Use ${escapeHtml(g)}">${escapeHtml(g)}</button>`).join("")}
          </div>
          <div class="cj-color-row cj-color-row--custom" role="group" aria-label="Custom symbol color">
            <span class="cj-color-row-label">Color</span>
            ${CALENDAR_MARK_COLORS.map((swatch) => {
              const isSelectedColor = customColorHex.toLowerCase() === swatch.hex.toLowerCase();
              return `
                <button type="button" class="cj-color-swatch${isSelectedColor ? " is-selected" : ""}" data-cj-pick-custom-color="${swatch.hex}" style="--cj-mark-dark:${swatch.hex};--cj-mark-sun:${swatch.sunHex};" aria-label="${escapeHtml(swatch.label)}" aria-pressed="${isSelectedColor}" title="${escapeHtml(swatch.label)}"></button>
              `;
            }).join("")}
          </div>
          <input type="text" class="cj-input cj-input--glyph" name="glyph" maxlength="12" value="${escapeHtml(ui.customGlyphDraft)}" placeholder="\u2727" aria-label="Custom symbol character" required />
          <input type="text" class="cj-input cj-input--label" name="label" maxlength="28" value="${escapeHtml(ui.customLabelDraft)}" placeholder="Symbol meaning\u2026" aria-label="Custom symbol label" required />
          <button type="submit" class="cj-action-link cj-action-link--accent">Add</button>
          <button type="button" class="cj-action-link" data-cj-action="cancel-custom">Cancel</button>
          ${ui.customFormError ? `<p class="cj-form-error" role="alert">${escapeHtml(ui.customFormError)}</p>` : ""}
        </form>
      `
      : "";

    const dayMarkBadgesHtml = activeDayMarks.length > 0
      ? `<div class="cj-day-mark-badges" aria-label="Marks stamped on this day">
          ${activeDayMarks.map((item) => {
            const colorStyle = buildMarkColorStyleAttr(item.color);
            return `<button type="button" class="cj-day-mark-badge${colorStyle ? " cj-mark-colored" : ""}" data-cj-mark="${escapeHtml(item.id)}" data-cj-day-badge="${escapeHtml(item.id)}"${colorStyle} title="Tap to remove ${escapeHtml(item.label)}" aria-label="Remove ${escapeHtml(item.label)} mark"><span class="cj-day-mark-badge-glyph" aria-hidden="true">${escapeHtml(item.glyph)}</span><span class="cj-day-mark-badge-label">${escapeHtml(item.label)}</span></button>`;
          }).join("")}
        </div>`
      : "";

    const marksPanelId = `cj-marks-panel-${surface}`;
    const marksDrawerBlockHtml = `
      <div class="cj-marks-section">
        <div class="cj-marks-bar">
          <button type="button" class="cj-marks-toggle-btn${ui.marksOpen ? " is-open" : ""}" data-cj-action="toggle-marks" aria-expanded="${ui.marksOpen}" aria-controls="${marksPanelId}">
            <span>Marks${activeDayMarks.length ? ` (${activeDayMarks.length})` : ""}</span>
            <span class="cj-marks-chevron" aria-hidden="true">${ui.marksOpen ? "\u25B4" : "\u25BE"}</span>
          </button>
          ${dayMarkBadgesHtml}
        </div>
        ${ui.marksOpen
          ? `
            <div id="${marksPanelId}" class="cj-legend-block cj-marks-panel" data-cj-marks-panel="true">
              <div class="cj-subhead cj-marks-subhead">
                <span>${ui.editingMarksMode ? "EDIT MARKS" : (isBrushActive ? "PICK STAMP BRUSH" : "DAY MARKS")}</span>
                <span class="cj-subhead-actions">
                  ${ui.view === "calendar" && !ui.editingMarksMode ? `<button type="button" class="cj-text-link${isBrushActive ? " cj-text-link--accent" : ""}" data-cj-action="toggle-brush" aria-pressed="${isBrushActive}" title="Pick an icon and tap multiple calendar days to stamp">${isBrushActive ? "Done Stamping" : "Multi-day"}</button>` : ""}
                  <button type="button" class="cj-text-link${ui.editingMarksMode ? " cj-text-link--accent" : ""}" data-cj-action="toggle-edit-marks" aria-pressed="${ui.editingMarksMode}">${ui.editingMarksMode ? "Done" : "Edit"}</button>
                  <button type="button" class="cj-text-link" data-cj-action="toggle-custom-form">${ui.customFormOpen ? "Close" : "+ New"}</button>
                </span>
              </div>
              <div class="cj-legend-grid${ui.editingMarksMode ? " cj-legend-grid--edit" : ""}" role="group" aria-label="Symbol legend">${legendItemsHtml}</div>
              ${ui.marksFeedback ? `<p class="cj-form-error" role="status">${escapeHtml(ui.marksFeedback)}</p>` : ""}
              ${customSymbolFormHtml}
            </div>
          `
          : ""}
      </div>
    `;

    const chartLinksHtml = `
      <div class="cj-chart-links">
        ${isSyncedToSky
          ? `<span class="cj-sky-synced-tag" aria-label="Sky is synced to this date">Sky Synced</span>`
          : `<button type="button" class="cj-action-link" data-cj-action="jump-sky-only">Jump Sky &rarr;</button>`}
        <button type="button" class="cj-action-link cj-action-link--accent" data-cj-action="open-sky-reading">
          ${isSyncedToSky ? "Daily Reading \u2192" : "Sky & Reading \u2192"}
        </button>
        ${showReturnLive ? `<button type="button" class="cj-action-link" data-cj-action="return-live">Live Sky</button>` : ""}
      </div>
    `;

    let bodyHtml = "";

    if (ui.view === "calendar") {
      const firstWeekday = new Date(Date.UTC(ui.year, ui.month - 1, 1)).getUTCDay();
      const daysInMonth = new Date(Date.UTC(ui.year, ui.month, 0)).getUTCDate();
      const totalCells = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;
      const savedMomentDates = resolveSavedMomentDatesSet();
      const activeFilterSym = ui.filterSymbolId ? legendById.get(ui.filterSymbolId) : null;
      const activeBrushSym = ui.stampBrushSymbolId ? legendById.get(ui.stampBrushSymbolId) : null;
      const cells = [];

      for (let i = 0; i < totalCells; i += 1) {
        const dayNum = i - firstWeekday + 1;
        if (dayNum < 1 || dayNum > daysInMonth) {
          cells.push(`<div class="cj-cell cj-cell--empty" aria-hidden="true"></div>`);
          continue;
        }
        const cellDateStr = formatDateStr(ui.year, ui.month, dayNum);
        const isToday = cellDateStr === obs.todayDateStr;
        const isSelected = cellDateStr === selDate;
        const isSkyDate = cellDateStr === obs.activeSkyDateStr;
        const phaseEv = phaseByDate.get(cellDateStr) || null;
        const cellEntry = store.days[cellDateStr] || null;
        const hasNote = Boolean(cellEntry && (cellEntry.title || (cellEntry.body && cellEntry.body.trim())));
        const hasSavedSky = savedMomentDates.has(cellDateStr);
        const validMarks = (cellEntry?.marks || []).map((id) => legendById.get(id)).filter(Boolean);
        const visibleMarkCap = validMarks.length > 3 ? 2 : 3;
        const extraMarkCount = Math.max(0, validMarks.length - visibleMarkCap);
        const markGlyphs = validMarks
          .slice(0, visibleMarkCap)
          .map((item) => {
            const colorStyle = buildMarkColorStyleAttr(item.color);
            return `<span class="cj-cell-mark${colorStyle ? " cj-mark-colored" : ""}"${colorStyle} title="${escapeHtml(item.label)}">${escapeHtml(item.glyph)}</span>`;
          })
          .join("");
        const overflowTag = extraMarkCount > 0 ? `<span class="cj-cell-more" title="${extraMarkCount} more marks">+${extraMarkCount}</span>` : "";

        const filterMatches = activeFilterSym
          ? validMarks.some((m) => m.id === activeFilterSym.id)
          : false;
        const filterClass = activeFilterSym
          ? (filterMatches ? " is-filter-match" : " is-filter-dim")
          : "";

        const ariaParts = [formatReadableDate(cellDateStr)];
        if (phaseEv) ariaParts.push(phaseEv.label);
        if (hasNote) ariaParts.push("has journal note");
        if (hasSavedSky) ariaParts.push("has saved sky");
        if (validMarks.length) ariaParts.push(`${validMarks.length} marks`);

        const topRightPips = `
          ${phaseEv ? `<span class="cj-cell-phase" title="${escapeHtml(phaseEv.label)}${phaseEv.localTimeLabel ? ` \u00B7 ${escapeHtml(phaseEv.localTimeLabel)}` : ""}">${renderMajorPhaseSvg(phaseEv.phaseKey, 10)}</span>` : ""}
          ${hasSavedSky ? `<span class="cj-cell-sky-dot" title="Saved sky" aria-hidden="true"></span>` : ""}
          ${hasNote ? `<span class="cj-cell-note-dot" title="Journal entry" aria-hidden="true"></span>` : ""}
        `;

        cells.push(`
          <button type="button" class="cj-cell${isToday ? " is-today" : ""}${isSelected ? " is-selected" : ""}${isSkyDate ? " is-sky-date" : ""}${hasNote ? " has-note" : ""}${hasSavedSky ? " has-saved-sky" : ""}${filterClass}" data-cj-date="${cellDateStr}" aria-pressed="${isSelected}" aria-label="${escapeHtml(ariaParts.join(", "))}" title="${activeBrushSym ? `Tap to stamp ${escapeHtml(activeBrushSym.label)}` : "Tap to preview \u00B7 Double-tap for journal"}">
            <span class="cj-cell-top">
              <span class="cj-cell-num">${dayNum}</span>
              <span class="cj-cell-indicators">${topRightPips}</span>
            </span>
            <span class="cj-cell-marks">${markGlyphs}${overflowTag}</span>
          </button>
        `);
      }

      const monthPhasesStripHtml = monthPhases.length > 0
        ? `
          <div class="cj-phases-strip" aria-label="Major moon phases this month">
            ${monthPhases.map((ev) => {
              const p = parseDateStrParts(ev.dateStr);
              const shortDate = p ? `${MONTH_NAMES[p.month - 1].slice(0, 3)} ${p.day}` : ev.dateStr;
              const isSelectedPhase = ev.dateStr === selDate;
              return `
                <button type="button" class="cj-phase-item${isSelectedPhase ? " is-active" : ""}" data-cj-date="${ev.dateStr}" title="${escapeHtml(ev.label)} \u00B7 ${escapeHtml(shortDate)}${ev.localTimeLabel ? ` at ${escapeHtml(ev.localTimeLabel)}` : ""}">
                  ${renderMajorPhaseSvg(ev.phaseKey, 10)}
                  <span>${escapeHtml(ev.shortLabel)}</span>
                  <span class="cj-phase-date">${escapeHtml(shortDate)}</span>
                </button>
              `;
            }).join("")}
          </div>
        `
        : "";

      const monthPickerHtml = ui.monthPickerOpen
        ? `
          <div class="cj-month-picker" role="dialog" aria-label="Jump to month and year">
            <div class="cj-month-picker-year-row">
              <button type="button" class="cj-nav-arrow" data-cj-picker-year-step="-1" aria-label="Previous year">&larr;</button>
              <span class="cj-month-picker-year">${ui.monthPickerYear}</span>
              <button type="button" class="cj-nav-arrow" data-cj-picker-year-step="1" aria-label="Next year">&rarr;</button>
            </div>
            <div class="cj-month-picker-grid">
              ${MONTH_NAMES.map((mName, idx) => {
                const mNum = idx + 1;
                const isCur = ui.monthPickerYear === ui.year && mNum === ui.month;
                return `<button type="button" class="cj-month-picker-btn${isCur ? " is-active" : ""}" data-cj-pick-month="${mNum}">${escapeHtml(mName.slice(0, 3))}</button>`;
              }).join("")}
            </div>
          </div>
        `
        : "";

      const modeBannerHtml = (() => {
        if (activeBrushSym) {
          const bColor = buildMarkColorStyleAttr(activeBrushSym.color);
          return `
            <div class="cj-mode-banner" role="status">
              <span class="cj-mode-banner-text">
                Stamping <span class="${bColor ? "cj-mark-colored" : ""}"${bColor}>${escapeHtml(activeBrushSym.glyph)}</span> <strong>${escapeHtml(activeBrushSym.label)}</strong> &middot; Tap days
              </span>
              <button type="button" class="cj-text-link cj-text-link--accent" data-cj-action="clear-brush">Done</button>
            </div>
          `;
        }
        if (activeFilterSym) {
          const fColor = buildMarkColorStyleAttr(activeFilterSym.color);
          const fCount = monthCountsBySymbol.get(activeFilterSym.id) || 0;
          return `
            <div class="cj-mode-banner" role="status">
              <span class="cj-mode-banner-text">
                <span class="${fColor ? "cj-mark-colored" : ""}"${fColor}>${escapeHtml(activeFilterSym.glyph)}</span> <strong>${escapeHtml(activeFilterSym.label)}</strong> &middot; ${fCount} ${fCount === 1 ? "day" : "days"} in ${escapeHtml(MONTH_NAMES[ui.month - 1].slice(0, 3))}
              </span>
              <button type="button" class="cj-text-link cj-text-link--accent" data-cj-action="clear-filter">Clear</button>
            </div>
          `;
        }
        return "";
      })();

      const noteSnippet = (dayEntry.title || dayEntry.body || "").trim();

      bodyHtml = `
        <div class="cj-month-nav">
          <button type="button" class="cj-nav-arrow" data-cj-month-step="-1" aria-label="Previous month">&larr;</button>
          <button type="button" class="cj-month-label-btn${ui.monthPickerOpen ? " is-open" : ""}" data-cj-action="toggle-month-picker" aria-expanded="${ui.monthPickerOpen}" title="Jump to any month or year">
            <span class="cj-month-label">${escapeHtml(MONTH_NAMES[ui.month - 1])} ${ui.year}</span>
            <span class="cj-marks-chevron" aria-hidden="true">${ui.monthPickerOpen ? "\u25B4" : "\u25BE"}</span>
          </button>
          <button type="button" class="cj-nav-arrow" data-cj-month-step="1" aria-label="Next month">&rarr;</button>
        </div>

        ${monthPickerHtml}

        <div class="cj-weekdays" aria-hidden="true">
          ${WEEKDAY_HEADERS.map((d) => `<span class="cj-weekday">${d}</span>`).join("")}
        </div>
        <div class="cj-grid${activeBrushSym ? " is-brush-mode" : ""}" role="region" aria-label="${escapeHtml(MONTH_NAMES[ui.month - 1])} ${ui.year} celestial calendar">
          ${cells.join("")}
        </div>

        ${modeBannerHtml}
        ${monthPhasesStripHtml}

        <section class="cj-day-detail" aria-label="Selected day solar, lunar, and journal summary">
          <div class="cj-day-head">
            <span class="cj-day-title">${escapeHtml(formatReadableDate(selDate))}</span>
            <span class="cj-day-loc">${escapeHtml(obs.locationLabel)}</span>
          </div>
          <div class="cj-astro-row">${sunReadoutHtml}</div>
          ${moonReadoutText ? `<div class="cj-astro-row cj-astro-row--moon">${escapeHtml(moonReadoutText)}</div>` : ""}

          ${chartLinksHtml}

          ${marksDrawerBlockHtml}

          <div class="cj-note-preview">
            <div class="cj-subhead">
              <span>JOURNAL</span>
              <button type="button" class="cj-text-link cj-text-link--accent" data-cj-action="open-journal-note">${noteSnippet ? "Edit Entry \u2192" : "Write Note \u2192"}</button>
            </div>
            ${noteSnippet
              ? `<button type="button" class="cj-note-excerpt" data-cj-action="open-journal-note">${escapeHtml(noteSnippet.slice(0, 140))}${noteSnippet.length > 140 ? "\u2026" : ""}</button>`
              : `<p class="cj-note-empty">No note for this day. Tap Write Note or double-tap any date.</p>`}
          </div>
        </section>
      `;
    } else {
      // Journal View — Compact 1-line astro header, writing editor IMMEDIATELY first, Marks, Saved Skies, filterable Log!
      const historyModel = buildHistoryHtml(selDate, legendById);
      const hasCurrentNote = Boolean(dayEntry.title || (dayEntry.body && dayEntry.body.trim()));
      const deleteArmed = ui.deleteNoteArmedFor === selDate;
      const dayMoments = resolveSavedMomentsForDate(selDate);
      renderedDayMoments = dayMoments;
      const canSaveCurrentSky = typeof deps.onSaveCurrentSky === "function";
      const canDeleteMoment = typeof deps.onDeleteSavedMoment === "function";

      const usedLegendItems = store.legend.filter((item) => usedSymbolsAllTime.has(item.id));
      const logFilterBarHtml = usedLegendItems.length > 0
        ? `
          <div class="cj-log-filters" role="group" aria-label="Filter journal log by mark">
            <button type="button" class="cj-log-filter-btn${!ui.filterSymbolId ? " is-active" : ""}" data-cj-filter-symbol="">All</button>
            ${usedLegendItems.map((item) => {
              const isAct = ui.filterSymbolId === item.id;
              const cStyle = buildMarkColorStyleAttr(item.color);
              return `<button type="button" class="cj-log-filter-btn${isAct ? " is-active" : ""}${cStyle ? " cj-mark-colored" : ""}"${cStyle} data-cj-filter-symbol="${escapeHtml(item.id)}" title="Filter by ${escapeHtml(item.label)}" aria-pressed="${isAct}">${escapeHtml(item.glyph)}</button>`;
            }).join("")}
          </div>
        `
        : "";

      const logSearchHtml = historyModel.totalCount >= 4
        ? `<input type="search" class="cj-input cj-log-search" data-cj-field="log-search" value="${escapeHtml(ui.logSearchQuery)}" placeholder="Search notes\u2026" aria-label="Search journal notes" />`
        : "";

      const savedSkiesHtml = (dayMoments.length > 0 || canSaveCurrentSky)
        ? `
          <section class="cj-saved-skies" data-cj-saved-skies="true" aria-label="Saved skies for this day">
            <div class="cj-subhead">
              <span>SAVED SKIES FOR THIS DAY</span>
              ${canSaveCurrentSky ? `<button type="button" class="cj-text-link cj-text-link--accent" data-cj-action="save-current-sky" title="${isSyncedToSky ? "Save this sky view to today's journal" : "Save the current sky view to its active sky date"}">${isSyncedToSky ? "Save Current Sky" : "Save Active Sky"}</button>` : ""}
            </div>
            ${dayMoments.length > 0
              ? `<ul class="cj-saved-skies-list">
                  ${dayMoments.map((moment, idx) => {
                    const mId = String(moment.id || "");
                    const mLabel = String(moment.label || moment.title || moment.locationLabel || "Saved Sky").trim().slice(0, 72);
                    const mTime = formatMomentTimeLabel(moment);
                    const zoomVal = resolveMomentZoom(moment);
                    const zoomBadge = zoomVal !== null && zoomVal > 1.05
                      ? `<span class="cj-saved-sky-zoom" data-cj-zoom-badge="true">${(Math.round(zoomVal * 10) / 10).toFixed(1)}&times;</span>`
                      : "";
                    const isDelArmed = Boolean(mId && ui.armedDeleteMomentId === mId);
                    return `
                      <li class="cj-saved-sky-row">
                        <button type="button" class="cj-saved-sky-btn" data-cj-restore-moment="${idx}">
                          <span class="cj-saved-sky-main">
                            <span class="cj-saved-sky-label">${escapeHtml(mLabel)}</span>
                            ${mTime ? `<span class="cj-saved-sky-time">${escapeHtml(mTime)}</span>` : ""}
                            ${zoomBadge}
                          </span>
                          <span class="cj-saved-sky-action" aria-hidden="true">Restore &rarr;</span>
                        </button>
                        ${canDeleteMoment && mId ? `<button type="button" class="cj-saved-sky-del${isDelArmed ? " is-armed" : ""}" data-cj-delete-moment="${escapeHtml(mId)}" aria-label="${isDelArmed ? `Confirm delete ${escapeHtml(mLabel)}` : `Delete ${escapeHtml(mLabel)}`}" title="${isDelArmed ? "Tap again to confirm delete" : "Remove saved sky"}">${isDelArmed ? "Confirm" : "&times;"}</button>` : ""}
                      </li>
                    `;
                  }).join("")}
                </ul>`
              : `<p class="cj-note-empty">No saved skies for this date yet.</p>`}
          </section>
        `
        : "";

      bodyHtml = `
        <div class="cj-month-nav cj-day-nav">
          <button type="button" class="cj-nav-arrow" data-cj-day-step="-1" aria-label="Previous day">&larr;</button>
          <span class="cj-month-label">${escapeHtml(formatReadableDate(selDate))}</span>
          <button type="button" class="cj-nav-arrow" data-cj-day-step="1" aria-label="Next day">&rarr;</button>
        </div>

        <div class="cj-journal-meta cj-journal-meta--compact">
          ${compactJournalAstroHtml ? `<div class="cj-astro-row cj-astro-row--compact">${compactJournalAstroHtml}</div>` : ""}
          <div class="cj-journal-quick-links">
            ${!isSyncedToSky ? `<button type="button" class="cj-text-link" data-cj-action="jump-sky-only">Jump Sky</button>` : ""}
            <button type="button" class="cj-text-link cj-text-link--accent" data-cj-action="open-sky-reading">Daily Reading &rarr;</button>
            ${showReturnLive ? `<button type="button" class="cj-text-link" data-cj-action="return-live">Live Sky</button>` : ""}
          </div>
        </div>

        <div class="cj-editor">
          <input type="text" class="cj-journal-title-input" data-cj-field="title" maxlength="120" value="${escapeHtml(dayEntry.title || "")}" placeholder="Heading (optional)\u2026" aria-label="Journal entry heading" />
          <textarea class="cj-journal-textarea" data-cj-field="body" rows="${surface === "mobile" ? 4 : 5}" placeholder="Observations, reflections, transit notes\u2026" aria-label="Journal entry text">${escapeHtml(dayEntry.body || "")}</textarea>
          <div class="cj-editor-foot">
            <span class="cj-save-status" data-cj-save-status="true">${escapeHtml(ui.statusMessage || "Saved privately on this device")}</span>
            <button type="button" class="cj-text-link cj-text-link--danger" data-cj-action="delete-note"${hasCurrentNote ? "" : " hidden"}>${deleteArmed ? "Confirm Clear Note" : "Clear Note"}</button>
          </div>
        </div>

        ${marksDrawerBlockHtml}

        ${savedSkiesHtml}

        <section class="cj-history" aria-label="Saved journal and marked dates">
          <div class="cj-subhead">
            <span>RECENT LOG <span class="cj-history-count-inline" data-cj-history-count="true">${historyModel.count}</span></span>
            ${historyModel.totalCount > 0 ? `<button type="button" class="cj-text-link" data-cj-action="export-journal" title="Download private JSON backup of your journal and marks">Export</button>` : ""}
          </div>
          ${logFilterBarHtml}
          ${logSearchHtml}
          <div data-cj-history-host="true">${historyModel.html}</div>
        </section>
      `;
    }

    if (containerEl.dataset) {
      containerEl.dataset.cjTheme = activeThemeId;
    }
    containerEl.innerHTML = `
      <div class="cj-root cj-root--${surface}" data-cj-surface="${surface}" data-cj-theme="${escapeHtml(activeThemeId)}">
        ${headerBarHtml}
        ${tabsHtml}
        <div class="cj-scroll">${bodyHtml}</div>
      </div>
    `;

    const nextScrollEl = mobileSheetBody || containerEl.querySelector(".cj-scroll");
    if (nextScrollEl && prevScrollTop > 0 && !resetScroll) {
      nextScrollEl.scrollTop = prevScrollTop;
    }
    if (surface === "mobile") {
      deps.onMobileLayoutChange?.({ resetScroll });
    }
    deps.onStateChange?.({
      view: ui.view,
      selectedDateStr: selDate,
      isTodaySelected,
    });
  }

  function renderAll({ resetScroll = false } = {}) {
    if (isDesktopEffectivelyVisible()) {
      renderHost(desktopDrawerEl, { surface: "desktop", resetScroll });
    }
    if (isMobileEffectivelyVisible()) {
      renderHost(mobileContainerEl, { surface: "mobile", resetScroll });
    }
  }

  function selectDate(dateStr, { syncMonth = true, syncSky = false } = {}) {
    const p = parseDateStrParts(dateStr);
    if (!p) return;
    flushPendingEditorSave();
    ui.selectedDateStr = dateStr;
    ui.deleteNoteArmedFor = null;
    ui.armedRemoveSymbolId = null;
    ui.armedDeleteMomentId = null;
    ui.editingSymbolId = null;
    ui.colorPickerForId = null;
    ui.marksFeedback = "";
    if (syncMonth) {
      ui.year = p.year;
      ui.month = p.month;
      ui.monthPickerYear = p.year;
      ui.monthPickerOpen = false;
    }
    renderAll({ resetScroll: false });
    if (syncSky) {
      deps.onSelectSkyDate?.(dateStr, { openReading: false });
    }
  }

  function jumpToYearMonth(year, month) {
    const clampedYear = Math.max(1850, Math.min(2050, Math.round(Number(year) || ui.year)));
    const clampedMonth = Math.max(1, Math.min(12, Math.round(Number(month) || ui.month)));
    ui.year = clampedYear;
    ui.month = clampedMonth;
    ui.monthPickerYear = clampedYear;
    ui.monthPickerOpen = false;
    // Keep selectedDateStr visibly inside the viewed month so marks & detail never point at an off-screen month
    const obs = getObserver();
    const todayParts = parseDateStrParts(obs.todayDateStr);
    const selParts = parseDateStrParts(ui.selectedDateStr);
    if (!selParts || selParts.year !== clampedYear || selParts.month !== clampedMonth) {
      if (todayParts && todayParts.year === clampedYear && todayParts.month === clampedMonth) {
        ui.selectedDateStr = obs.todayDateStr;
      } else {
        ui.selectedDateStr = formatDateStr(clampedYear, clampedMonth, 1);
      }
      ui.deleteNoteArmedFor = null;
      ui.armedDeleteMomentId = null;
      ui.marksFeedback = "";
    }
    renderAll({ resetScroll: false });
  }

  function stepMonth(delta) {
    let m = ui.month + delta;
    let y = ui.year;
    while (m < 1) { m += 12; y -= 1; }
    while (m > 12) { m -= 12; y += 1; }
    if (y < 1850) {
      y = 1850;
      m = 1;
    } else if (y > 2050) {
      y = 2050;
      m = 12;
    }
    jumpToYearMonth(y, m);
  }

  function openDayJournal(dateStr, { surface = null, focusBody = false } = {}) {
    const p = parseDateStrParts(dateStr);
    if (!p) return;
    flushPendingEditorSave();
    ui.selectedDateStr = dateStr;
    ui.year = p.year;
    ui.month = p.month;
    ui.monthPickerYear = p.year;
    ui.monthPickerOpen = false;
    ui.view = "journal";
    ui.marksOpen = false;
    ui.editingMarksMode = false;
    ui.stampBrushSymbolId = null;
    ui.colorPickerForId = null;
    ui.deleteNoteArmedFor = null;
    ui.armedRemoveSymbolId = null;
    ui.armedDeleteMomentId = null;
    ui.editingSymbolId = null;
    ui.marksFeedback = "";
    ui.statusMessage = "";
    renderAll({ resetScroll: true });
    if (focusBody) {
      const host = surface === "mobile"
        ? mobileContainerEl
        : (surface === "desktop" ? desktopDrawerEl : (isDesktopEffectivelyVisible() ? desktopDrawerEl : mobileContainerEl));
      host?.querySelector?.('[data-cj-field="body"]')?.focus?.();
    }
  }

  function setMarksOpen(open) {
    flushPendingEditorSave();
    ui.marksOpen = Boolean(open);
    ui.marksFeedback = "";
    if (!ui.marksOpen) {
      ui.editingMarksMode = false;
      ui.stampBrushSymbolId = null;
      ui.colorPickerForId = null;
      ui.customFormOpen = false;
      ui.editingSymbolId = null;
      ui.armedRemoveSymbolId = null;
    }
    renderAll({ resetScroll: false });
    return ui.marksOpen;
  }

  function toggleMarks() {
    return setMarksOpen(!ui.marksOpen);
  }

  function refreshSavedMoments() {
    renderAll({ resetScroll: false });
  }

  function exportJournalJson() {
    if (typeof document === "undefined" || typeof Blob === "undefined" || typeof URL === "undefined") {
      return false;
    }
    try {
      const obs = getObserver();
      const payload = {
        exportedAt: new Date().toISOString(),
        app: "Pathfindr",
        calendarJournal: store,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `pathfindr-journal-${obs.todayDateStr || "backup"}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => {
        try { URL.revokeObjectURL(url); } catch { /* ignore */ }
      }, 2000);
      ui.statusMessage = "Journal backup exported";
      return true;
    } catch {
      ui.statusMessage = "Export unavailable on this browser";
      return false;
    }
  }

  function applyMarkToggleWithLimitFeedback(dateStr, symbolId) {
    const existing = store.days[dateStr];
    const alreadyHas = Boolean(existing?.marks?.includes(symbolId));
    if (!alreadyHas && (existing?.marks?.length || 0) >= 8) {
      ui.marksFeedback = "Up to 8 marks per day. Tap an active mark to remove one.";
      return { changed: false, ok: true };
    }
    ui.marksFeedback = "";
    store = toggleDayLegendMark(store, dateStr, symbolId);
    const ok = persist();
    ui.statusMessage = ok ? "" : "Storage unavailable. Mark kept for this session.";
    return { changed: true, ok };
  }

  function bindHostEvents(containerEl, surface) {
    if (!containerEl || containerEl.dataset.cjBound === "1") return;
    containerEl.dataset.cjBound = "1";

    // Strictly track pointer drag strictly for double-tap guard (native click + touch-action: manipulation handles all taps cleanly on iOS WebKit, Android & Desktop!)
    containerEl.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && typeof e.button === "number" && e.button !== 0) {
        pointerTrack = null;
        return;
      }
      const dayBtn = e.target?.closest?.("[data-cj-date]");
      if (!dayBtn || !containerEl.contains(dayBtn)) {
        pointerTrack = null;
        return;
      }
      pointerTrack = {
        dateStr: dayBtn.dataset.cjDate,
        x: typeof e.clientX === "number" ? e.clientX : 0,
        y: typeof e.clientY === "number" ? e.clientY : 0,
        moved: false,
      };
    });

    containerEl.addEventListener("pointermove", (e) => {
      if (!pointerTrack || pointerTrack.moved) return;
      const x = typeof e.clientX === "number" ? e.clientX : pointerTrack.x;
      const y = typeof e.clientY === "number" ? e.clientY : pointerTrack.y;
      if (Math.hypot(x - pointerTrack.x, y - pointerTrack.y) > 10) {
        pointerTrack.moved = true;
      }
    });

    containerEl.addEventListener("pointercancel", () => {
      pointerTrack = null;
    });

    containerEl.addEventListener("click", (e) => {
      const target = e.target?.closest?.("button");
      if (!target || !containerEl.contains(target)) return;

      if (target.dataset.cjAction === "close-desktop") {
        closeDesktop();
        return;
      }
      if (target.dataset.cjView) {
        flushPendingEditorSave(containerEl);
        ui.view = target.dataset.cjView === "journal" ? "journal" : "calendar";
        ui.monthPickerOpen = false;
        ui.editingMarksMode = false;
        ui.stampBrushSymbolId = null;
        ui.deleteNoteArmedFor = null;
        ui.armedRemoveSymbolId = null;
        ui.armedDeleteMomentId = null;
        ui.editingSymbolId = null;
        ui.colorPickerForId = null;
        ui.marksFeedback = "";
        ui.statusMessage = "";
        lastDayTapDate = null;
        lastDayTapAtMs = -Infinity;
        renderAll({ resetScroll: true });
        return;
      }
      if (target.dataset.cjMonthStep) {
        lastDayTapDate = null;
        lastDayTapAtMs = -Infinity;
        stepMonth(target.dataset.cjMonthStep === "-1" ? -1 : 1);
        return;
      }
      if (target.dataset.cjPickerYearStep) {
        const delta = target.dataset.cjPickerYearStep === "-1" ? -1 : 1;
        ui.monthPickerYear = Math.max(1850, Math.min(2050, ui.monthPickerYear + delta));
        renderAll({ resetScroll: false });
        return;
      }
      if (target.dataset.cjPickMonth) {
        const nextM = parseInt(target.dataset.cjPickMonth, 10);
        if (nextM >= 1 && nextM <= 12) {
          jumpToYearMonth(ui.monthPickerYear, nextM);
        }
        return;
      }
      if (target.dataset.cjDayStep) {
        flushPendingEditorSave(containerEl);
        const nextDate = shiftDateStr(ui.selectedDateStr, target.dataset.cjDayStep === "-1" ? -1 : 1);
        selectDate(nextDate, { syncMonth: true });
        return;
      }
      if (target.dataset.cjDate) {
        const tappedDate = target.dataset.cjDate;
        const wasDragged = Boolean(pointerTrack && pointerTrack.moved);
        pointerTrack = null;
        const isDayCell = Boolean(target.classList?.contains?.("cj-cell"));

        // Multi-day Stamp Brush mode: 1 crisp tap stamps/unstamps directly on the calendar grid!
        if (isDayCell && ui.stampBrushSymbolId && ui.view === "calendar" && !wasDragged) {
          ui.selectedDateStr = tappedDate;
          applyMarkToggleWithLimitFeedback(tappedDate, ui.stampBrushSymbolId);
          renderAll({ resetScroll: false });
          return;
        }

        const now = getNowMs();
        const delta = now - lastDayTapAtMs;
        const isDoubleTap = !wasDragged
          && isDayCell
          && lastDayTapDate === tappedDate
          && delta >= 0
          && delta <= DOUBLE_TAP_WINDOW_MS;

        if (isDoubleTap) {
          lastDayTapDate = null;
          lastDayTapAtMs = -Infinity;
          openDayJournal(tappedDate, { surface, focusBody: surface === "desktop" });
          return;
        }
        lastDayTapDate = isDayCell ? tappedDate : null;
        lastDayTapAtMs = isDayCell ? now : -Infinity;
        selectDate(tappedDate, { syncMonth: true });
        return;
      }
      if (target.dataset.cjJumpJournal) {
        flushPendingEditorSave(containerEl);
        openDayJournal(target.dataset.cjJumpJournal, { surface, focusBody: false });
        return;
      }
      if (target.dataset.cjRestoreMoment !== undefined) {
        const idx = Number(target.dataset.cjRestoreMoment);
        const moment = Number.isInteger(idx) ? renderedDayMoments[idx] : null;
        if (moment) {
          flushPendingEditorSave(containerEl);
          deps.onRestoreSavedMoment?.(moment);
        }
        return;
      }
      if (target.dataset.cjDeleteMoment) {
        const mId = target.dataset.cjDeleteMoment;
        if (ui.armedDeleteMomentId !== mId) {
          ui.armedDeleteMomentId = mId;
          renderAll({ resetScroll: false });
          return;
        }
        ui.armedDeleteMomentId = null;
        flushPendingEditorSave(containerEl);
        deps.onDeleteSavedMoment?.(mId);
        renderAll({ resetScroll: false });
        return;
      }
      if (target.dataset.cjFilterSymbol !== undefined) {
        flushPendingEditorSave(containerEl);
        const symId = target.dataset.cjFilterSymbol;
        ui.filterSymbolId = !symId || ui.filterSymbolId === symId ? null : symId;
        renderAll({ resetScroll: false });
        return;
      }
      if (target.dataset.cjPickGlyph) {
        ui.customGlyphDraft = target.dataset.cjPickGlyph;
        const gInput = containerEl.querySelector('.cj-input--glyph');
        if (gInput) gInput.value = ui.customGlyphDraft;
        containerEl.querySelector('.cj-input--label')?.focus?.();
        return;
      }
      if (target.dataset.cjPickCustomColor) {
        const nextHex = normalizeMarkColor(target.dataset.cjPickCustomColor);
        if (nextHex) {
          ui.customColorDraft = nextHex;
          renderAll({ resetScroll: false });
        }
        return;
      }
      if (target.dataset.cjPickColorFor) {
        flushPendingEditorSave(containerEl);
        const symId = target.dataset.cjPickColorFor;
        ui.colorPickerForId = ui.colorPickerForId === symId ? null : symId;
        ui.armedRemoveSymbolId = null;
        renderAll({ resetScroll: false });
        return;
      }
      if (target.dataset.cjSetColor !== undefined && target.dataset.cjColorTarget) {
        flushPendingEditorSave(containerEl);
        const symId = target.dataset.cjColorTarget;
        const colorHex = target.dataset.cjSetColor || null;
        store = setLegendSymbolColor(store, symId, colorHex);
        const ok = persist();
        ui.colorPickerForId = null;
        ui.statusMessage = ok ? "" : "Storage unavailable. Color kept for this session.";
        renderAll({ resetScroll: false });
        return;
      }
      if (target.dataset.cjMark) {
        flushPendingEditorSave(containerEl);
        ui.armedRemoveSymbolId = null;
        const symId = target.dataset.cjMark;
        // If tapping a legend item while in multi-day brush mode (not the day badge chip), switch the brush icon!
        if (ui.stampBrushSymbolId && ui.view === "calendar" && !target.dataset.cjDayBadge) {
          ui.stampBrushSymbolId = symId;
          ui.marksFeedback = "";
          renderAll({ resetScroll: false });
          return;
        }
        applyMarkToggleWithLimitFeedback(ui.selectedDateStr, symId);
        renderAll({ resetScroll: false });
        return;
      }
      if (target.dataset.cjRenameSymbol) {
        flushPendingEditorSave(containerEl);
        const item = store.legend.find((x) => x.id === target.dataset.cjRenameSymbol);
        if (item) {
          ui.editingSymbolId = item.id;
          ui.editingSymbolDraft = item.label;
          ui.editingSymbolGlyphDraft = item.glyph;
          ui.armedRemoveSymbolId = null;
          ui.colorPickerForId = null;
          renderAll({ resetScroll: false });
          containerEl.querySelector('.cj-input--rename')?.focus?.();
        }
        return;
      }
      if (target.dataset.cjRemoveSymbol) {
        flushPendingEditorSave(containerEl);
        const symId = target.dataset.cjRemoveSymbol;
        if (ui.armedRemoveSymbolId !== symId) {
          ui.armedRemoveSymbolId = symId;
          renderAll({ resetScroll: false });
          return;
        }
        ui.armedRemoveSymbolId = null;
        if (ui.colorPickerForId === symId) ui.colorPickerForId = null;
        if (ui.filterSymbolId === symId) ui.filterSymbolId = null;
        if (ui.stampBrushSymbolId === symId) ui.stampBrushSymbolId = null;
        store = removeCustomLegendSymbol(store, symId);
        const ok = persist();
        ui.statusMessage = ok ? "" : "Storage unavailable. Change kept for this session.";
        renderAll({ resetScroll: false });
        return;
      }

      const action = target.dataset.cjAction;
      if (action === "jump-today") {
        const obs = getObserver();
        selectDate(obs.todayDateStr, { syncMonth: true });
      } else if (action === "toggle-month-picker") {
        ui.monthPickerOpen = !ui.monthPickerOpen;
        if (ui.monthPickerOpen) ui.monthPickerYear = ui.year;
        renderAll({ resetScroll: false });
      } else if (action === "toggle-marks") {
        setMarksOpen(!ui.marksOpen);
      } else if (action === "toggle-edit-marks") {
        flushPendingEditorSave(containerEl);
        ui.editingMarksMode = !ui.editingMarksMode;
        if (ui.editingMarksMode) {
          ui.stampBrushSymbolId = null;
        } else {
          ui.colorPickerForId = null;
          ui.editingSymbolId = null;
          ui.armedRemoveSymbolId = null;
        }
        renderAll({ resetScroll: false });
      } else if (action === "toggle-brush") {
        flushPendingEditorSave(containerEl);
        if (ui.stampBrushSymbolId) {
          ui.stampBrushSymbolId = null;
        } else {
          const fallbackId = ui.filterSymbolId || store.legend[1]?.id || store.legend[0]?.id || null;
          ui.stampBrushSymbolId = fallbackId;
          ui.editingMarksMode = false;
        }
        ui.marksFeedback = "";
        renderAll({ resetScroll: false });
      } else if (action === "clear-brush") {
        ui.stampBrushSymbolId = null;
        ui.marksFeedback = "";
        renderAll({ resetScroll: false });
      } else if (action === "clear-filter") {
        ui.filterSymbolId = null;
        renderAll({ resetScroll: false });
      } else if (action === "toggle-log-all") {
        ui.logShowAll = !ui.logShowAll;
        renderAll({ resetScroll: false });
      } else if (action === "export-journal") {
        flushPendingEditorSave(containerEl);
        exportJournalJson();
        renderAll({ resetScroll: false });
      } else if (action === "save-current-sky") {
        flushPendingEditorSave(containerEl);
        const res = deps.onSaveCurrentSky?.({ dateStr: ui.selectedDateStr, surface });
        if (res && typeof res.then === "function") {
          res.then(() => renderAll({ resetScroll: false })).catch(() => {});
        } else {
          renderAll({ resetScroll: false });
        }
      } else if (action === "toggle-custom-form") {
        flushPendingEditorSave(containerEl);
        ui.customFormOpen = !ui.customFormOpen;
        ui.customFormError = "";
        ui.armedRemoveSymbolId = null;
        ui.colorPickerForId = null;
        renderAll({ resetScroll: false });
        if (ui.customFormOpen) {
          containerEl.querySelector('.cj-input--glyph')?.focus?.();
        }
      } else if (action === "cancel-custom") {
        flushPendingEditorSave(containerEl);
        ui.customFormOpen = false;
        ui.customFormError = "";
        ui.customGlyphDraft = "";
        ui.customLabelDraft = "";
        renderAll({ resetScroll: false });
      } else if (action === "cancel-rename") {
        flushPendingEditorSave(containerEl);
        ui.editingSymbolId = null;
        ui.editingSymbolDraft = "";
        ui.editingSymbolGlyphDraft = "";
        renderAll({ resetScroll: false });
      } else if (action === "open-journal-note") {
        flushPendingEditorSave(containerEl);
        openDayJournal(ui.selectedDateStr, { surface, focusBody: surface === "desktop" });
      } else if (action === "jump-sky-only") {
        flushPendingEditorSave(containerEl);
        deps.onSelectSkyDate?.(ui.selectedDateStr, { openReading: false, surface });
      } else if (action === "open-sky-reading") {
        flushPendingEditorSave(containerEl);
        deps.onSelectSkyDate?.(ui.selectedDateStr, { openReading: true, surface });
      } else if (action === "return-live") {
        const obs = getObserver();
        selectDate(obs.todayDateStr, { syncMonth: true });
        deps.onReturnToLiveSky?.();
      } else if (action === "delete-note") {
        flushPendingEditorSave(containerEl);
        if (ui.deleteNoteArmedFor !== ui.selectedDateStr) {
          ui.deleteNoteArmedFor = ui.selectedDateStr;
          renderAll({ resetScroll: false });
          return;
        }
        clearSaveTimer();
        store = deleteDayJournalNote(store, ui.selectedDateStr);
        const ok = persist();
        ui.deleteNoteArmedFor = null;
        ui.statusMessage = ok ? "Note cleared" : "Storage unavailable. Cleared for this session.";
        renderAll({ resetScroll: false });
      }
    });

    containerEl.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (ui.monthPickerOpen) {
        e.preventDefault();
        e.stopPropagation();
        ui.monthPickerOpen = false;
        renderAll({ resetScroll: false });
        return;
      }
      if (ui.colorPickerForId) {
        e.preventDefault();
        e.stopPropagation();
        const targetId = ui.colorPickerForId;
        ui.colorPickerForId = null;
        renderAll({ resetScroll: false });
        containerEl.querySelector(`[data-cj-pick-color-for="${targetId}"]`)?.focus?.();
        return;
      }
      if (ui.editingSymbolId) {
        e.preventDefault();
        e.stopPropagation();
        const editedId = ui.editingSymbolId;
        flushPendingEditorSave(containerEl);
        ui.editingSymbolId = null;
        ui.editingSymbolDraft = "";
        ui.editingSymbolGlyphDraft = "";
        renderAll({ resetScroll: false });
        containerEl.querySelector(`[data-cj-rename-symbol="${editedId}"]`)?.focus?.();
        return;
      }
      if (ui.customFormOpen) {
        e.preventDefault();
        e.stopPropagation();
        flushPendingEditorSave(containerEl);
        ui.customFormOpen = false;
        ui.customFormError = "";
        renderAll({ resetScroll: false });
        containerEl.querySelector('[data-cj-action="toggle-custom-form"]')?.focus?.();
      }
    });

    containerEl.addEventListener("submit", (e) => {
      const renameForm = e.target?.closest?.('[data-cj-rename-form]');
      if (renameForm) {
        e.preventDefault();
        flushPendingEditorSave(containerEl);
        const symId = renameForm.dataset.cjRenameForm;
        const nextLabel = renameForm.querySelector('[name="renameLabel"]')?.value || "";
        const nextGlyph = renameForm.querySelector('[name="renameGlyph"]')?.value || "";
        if (nextLabel.trim()) {
          store = renameLegendSymbol(store, symId, nextLabel, nextGlyph || null);
          const ok = persist();
          ui.statusMessage = ok ? "" : "Storage unavailable. Rename kept for this session.";
        }
        ui.editingSymbolId = null;
        ui.editingSymbolDraft = "";
        ui.editingSymbolGlyphDraft = "";
        renderAll({ resetScroll: false });
        return;
      }

      const form = e.target?.closest?.('[data-cj-custom-form="true"]');
      if (!form) return;
      e.preventDefault();
      flushPendingEditorSave(containerEl);
      const glyphVal = form.querySelector('[name="glyph"]')?.value || "";
      const labelVal = form.querySelector('[name="label"]')?.value || "";
      ui.customGlyphDraft = glyphVal;
      ui.customLabelDraft = labelVal;
      const res = addCustomLegendSymbol(store, {
        glyph: glyphVal,
        label: labelVal,
        color: ui.customColorDraft,
      });
      if (!res.ok) {
        ui.customFormError = res.error || "Enter a symbol and label.";
        renderAll({ resetScroll: false });
        return;
      }
      store = res.store;
      if (res.item) {
        const stampRes = applyMarkToggleWithLimitFeedback(ui.selectedDateStr, res.item.id);
        if (!stampRes.changed) {
          persist();
        }
      } else {
        const ok = persist();
        ui.statusMessage = ok ? "" : "Storage unavailable. Symbol kept for this session.";
      }
      ui.customFormOpen = false;
      ui.customFormError = "";
      ui.customGlyphDraft = "";
      ui.customLabelDraft = "";
      renderAll({ resetScroll: false });
    });

    containerEl.addEventListener("input", (e) => {
      const target = e.target;
      if (target?.name === "glyph") { ui.customGlyphDraft = target.value; return; }
      if (target?.name === "label") { ui.customLabelDraft = target.value; return; }
      if (target?.name === "renameLabel") { ui.editingSymbolDraft = target.value; return; }
      if (target?.name === "renameGlyph") { ui.editingSymbolGlyphDraft = target.value; return; }

      const field = target?.dataset?.cjField;
      if (field === "log-search") {
        ui.logSearchQuery = String(target.value || "");
        const legendById = new Map(store.legend.map((item) => [item.id, item]));
        const hist = buildHistoryHtml(ui.selectedDateStr, legendById);
        const histCountEl = containerEl.querySelector('[data-cj-history-count="true"]');
        const histHostEl = containerEl.querySelector('[data-cj-history-host="true"]');
        if (histCountEl) histCountEl.textContent = String(hist.count);
        if (histHostEl) histHostEl.innerHTML = hist.html;
        return;
      }
      if (field !== "title" && field !== "body") return;
      const statusEl = containerEl.querySelector('[data-cj-save-status="true"]');
      if (statusEl) statusEl.textContent = "Saving\u2026";
      clearSaveTimer();
      saveTimer = setTimeout(() => {
        saveTimer = null;
        const ok = flushPendingEditorSave(containerEl);
        const liveStatus = containerEl.querySelector('[data-cj-save-status="true"]');
        if (liveStatus) {
          liveStatus.textContent = ok ? "Saved on device" : "Storage unavailable";
        }
        // Update Clear Note button & Recent Log inline without destroying active textarea focus
        const curEntry = store.days[ui.selectedDateStr];
        const hasNoteNow = Boolean(curEntry && (curEntry.title || (curEntry.body && curEntry.body.trim())));
        const delBtn = containerEl.querySelector('[data-cj-action="delete-note"]');
        if (delBtn) delBtn.hidden = !hasNoteNow;
        const legendById = new Map(store.legend.map((item) => [item.id, item]));
        const hist = buildHistoryHtml(ui.selectedDateStr, legendById);
        const histCountEl = containerEl.querySelector('[data-cj-history-count="true"]');
        const histHostEl = containerEl.querySelector('[data-cj-history-host="true"]');
        if (histCountEl) histCountEl.textContent = String(hist.count);
        if (histHostEl) histHostEl.innerHTML = hist.html;
      }, 280);
    });

    // Flush edits cleanly when leaving an input/textarea
    containerEl.addEventListener("focusout", (e) => {
      const field = e.target?.dataset?.cjField;
      if (field === "title" || field === "body") {
        flushPendingEditorSave(containerEl);
      }
    });
  }

  function openDesktop({ view = null } = {}) {
    if (typeof window !== "undefined" && window.innerWidth <= 1039) return;
    if (view === "calendar" || view === "journal") ui.view = view;
    desktopOpen = true;
    activeDesktopController = controllerApi;
    if (typeof document !== "undefined") {
      document.body.classList.add("has-desktop-calendar-open");
    }
    deps.onDesktopOpenChange?.(true);
    if (desktopDrawerEl) {
      desktopDrawerEl.hidden = false;
      desktopDrawerEl.classList.add("is-open");
      renderHost(desktopDrawerEl, { surface: "desktop", resetScroll: true });
    }
    if (desktopTriggerEl) {
      desktopTriggerEl.classList.add("is-active");
      desktopTriggerEl.setAttribute("aria-expanded", "true");
    }
  }

  function closeDesktop({ silent = false } = {}) {
    if (!desktopOpen) return;
    flushPendingEditorSave(desktopDrawerEl);
    desktopOpen = false;
    if (typeof document !== "undefined") {
      document.body.classList.remove("has-desktop-calendar-open");
    }
    if (activeDesktopController === controllerApi) {
      activeDesktopController = null;
    }
    if (desktopDrawerEl) {
      desktopDrawerEl.classList.remove("is-open");
      desktopDrawerEl.hidden = true;
    }
    if (desktopTriggerEl) {
      desktopTriggerEl.classList.remove("is-active");
      desktopTriggerEl.setAttribute("aria-expanded", "false");
    }
    if (!silent) {
      deps.onDesktopOpenChange?.(false);
    }
  }

  function toggleDesktop() {
    if (desktopOpen) closeDesktop();
    else openDesktop();
  }

  function mountDesktop({ triggerEl, drawerEl } = {}) {
    desktopTriggerEl = triggerEl || null;
    desktopDrawerEl = drawerEl || null;
    if (desktopTriggerEl && desktopTriggerEl.dataset.cjTriggerBound !== "1") {
      desktopTriggerEl.dataset.cjTriggerBound = "1";
      desktopTriggerEl.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleDesktop();
      });
    }
    if (desktopDrawerEl) {
      desktopDrawerEl.hidden = true;
      bindHostEvents(desktopDrawerEl, "desktop");
    }
    if (typeof window !== "undefined" && typeof window.matchMedia === "function" && !desktopDrawerEl?.dataset?.cjResizeBound) {
      if (desktopDrawerEl) desktopDrawerEl.dataset.cjResizeBound = "1";
      const mq = window.matchMedia("(max-width: 1039px)");
      const handleNarrow = (ev) => {
        if (ev.matches && desktopOpen) {
          closeDesktop({ silent: true });
        }
      };
      if (typeof mq.addEventListener === "function") mq.addEventListener("change", handleNarrow);
      else if (typeof mq.addListener === "function") mq.addListener(handleNarrow);
    }
    bindGlobalListenersOnce();
  }

  function mountMobile(containerEl) {
    mobileContainerEl = containerEl || null;
    activeMobileController = controllerApi;
    if (mobileContainerEl) {
      bindHostEvents(mobileContainerEl, "mobile");
    }
    bindGlobalListenersOnce();
  }

  function renderMobile({ view = null, resetScroll = true } = {}) {
    if (view === "calendar" || view === "journal") ui.view = view;
    if (mobileContainerEl) {
      renderHost(mobileContainerEl, { surface: "mobile", resetScroll });
    }
  }

  function syncObserverChange() {
    // Do NOT interrupt active typing inside Journal inputs/textarea when sky clock ticks
    if (typeof document !== "undefined") {
      const ae = document.activeElement;
      if (ae && (desktopDrawerEl?.contains(ae) || mobileContainerEl?.contains(ae)) && isEditableTarget(ae)) {
        return;
      }
    }
    renderAll({ resetScroll: false });
  }

  function applyThemeAttrToHost(hostEl) {
    if (!hostEl) return;
    if (hostEl.dataset) hostEl.dataset.cjTheme = activeThemeId;
    const rootNode = hostEl.querySelector?.(".cj-root");
    if (rootNode?.dataset) rootNode.dataset.cjTheme = activeThemeId;
  }

  function syncTheme(presetId = null) {
    const nextTheme = resolveActiveThemeId(presetId);
    activeThemeId = nextTheme;
    applyThemeAttrToHost(desktopDrawerEl);
    applyThemeAttrToHost(mobileContainerEl);

    // Preserve active typing, cursor selection, and unsaved draft when switching themes mid-entry!
    const isActivelyEditing = Boolean(
      typeof document !== "undefined"
      && document.activeElement
      && (desktopDrawerEl?.contains?.(document.activeElement) || mobileContainerEl?.contains?.(document.activeElement))
      && isEditableTarget(document.activeElement)
    );
    if (!isActivelyEditing) {
      renderAll({ resetScroll: false });
    }
    return activeThemeId;
  }

  let unsubThemeBus = null;
  if (deps.stateBus && typeof deps.stateBus.subscribe === "function") {
    unsubThemeBus = deps.stateBus.subscribe((busState) => {
      if (busState?.theme && busState.theme !== activeThemeId) {
        syncTheme(busState.theme);
      }
    });
  }

  function reloadFromStorage() {
    clearSaveTimer();
    store = loadCalendarJournalStore(storage);
    ui.deleteNoteArmedFor = null;
    ui.armedRemoveSymbolId = null;
    ui.editingSymbolId = null;
    ui.colorPickerForId = null;
    ui.statusMessage = "";
    renderAll({ resetScroll: false });
  }

  function setView(nextView, { resetScroll = true } = {}) {
    flushPendingEditorSave();
    ui.view = nextView === "journal" ? "journal" : "calendar";
    ui.deleteNoteArmedFor = null;
    ui.armedRemoveSymbolId = null;
    ui.editingSymbolId = null;
    ui.colorPickerForId = null;
    ui.statusMessage = "";
    renderAll({ resetScroll });
    const obs = getObserver();
    deps.onStateChange?.({
      view: ui.view,
      selectedDateStr: ui.selectedDateStr,
      isTodaySelected: ui.selectedDateStr === obs.todayDateStr,
    });
  }

  function jumpToday() {
    const obs = getObserver();
    selectDate(obs.todayDateStr, { syncMonth: true });
  }

  const controllerApi = {
    mountDesktop,
    mountMobile,
    openDesktop,
    closeDesktop,
    toggleDesktop,
    isDesktopOpen: () => isDesktopEffectivelyVisible(),
    renderMobile,
    selectDate,
    openDayJournal,
    setView,
    getView: () => ui.view,
    setMarksOpen,
    toggleMarks,
    refreshSavedMoments,
    jumpToday,
    syncObserverChange,
    syncTheme,
    refreshTheme: syncTheme,
    reloadFromStorage,
    flushPendingSave: () => flushPendingEditorSave(),
    destroy: () => {
      clearSaveTimer();
      if (typeof unsubThemeBus === "function") {
        unsubThemeBus();
        unsubThemeBus = null;
      }
    },
    getState: () => ({ ...ui, themeId: activeThemeId, store }),
  };

  return controllerApi;
}
