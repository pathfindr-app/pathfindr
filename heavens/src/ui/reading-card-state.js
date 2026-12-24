/**
 * Map of the Heavens — Deterministic Reading / Chart Card State Helpers
 * =====================================================================
 * Pure, DOM-free ES module shared by `stearns-margins.js` and unit tests.
 * Keeps key normalization, active-highlight domain isolation (Law 3),
 * `?` drawer persistence, global-aspect provenance matching, and
 * human-readable provenance method labels in one single source of truth
 * across Mobile Web, Desktop Web, and iOS.
 */

import { toFiniteNumberOrNull } from "../ephemeris/compass-engine.js";

const CANONICAL_READING_KEY_ALIASES = Object.freeze({
  rising: "ascendant",
  asc: "ascendant",
  dsc: "descendant",
  desc: "descendant",
  mc: "midheaven",
  mediumcoeli: "midheaven",
  ic: "imumcoeli",
  truenode: "northnode",
  rahu: "northnode",
  ketu: "southnode",
});

export const PROVENANCE_METHOD_LABELS = Object.freeze({
  meeus_ch47_elp_regula_falsi: "ELP-2000/82 lunar ephemeris and exact phase crossing",
  standish_solar_longitude_bisection: "JPL Standish solar orbital elements and exact root-finding",
  solar_longitude_catalog_window: "solar ecliptic longitude window against the catalog",
  meeus_ch47_sign_boundary_regula_falsi: "ELP-2000/82 lunar ephemeris and sign-boundary crossing",
  standish_sign_boundary_bisection: "JPL Standish planetary elements and sign-boundary crossing",
  standish_velocity_sign_check: "JPL Standish daily ecliptic velocity sign check",
  standish_velocity_root_bisection: "JPL Standish orbital velocity zero-crossing",
  meeus_ch47_transit_regula_falsi: "ELP-2000/82 lunar ephemeris and exact transit crossing",
  standish_transit_bisection: "JPL Standish planetary orbital elements and exact transit crossing",
  meeus_ch47_global_aspect_regula_falsi: "ELP-2000/82 lunar ephemeris and exact aspect crossing",
  standish_global_aspect_bisection: "JPL Standish planetary elements and exact aspect crossing",
  deterministic_ephemeris: "analytical ephemeris calculations",
  deterministic_ephemeris_rule_synthesis: "analytical ephemeris positions and classical rule synthesis",
});

/**
 * Convert an internal solver method ID into clean human-readable English
 * without exposing snake_case identifiers in the `?` provenance drawer.
 */
export function describeProvenanceMethod(methodId) {
  const key = String(methodId || "").trim().toLowerCase();
  if (!key) return "analytical ephemeris calculations";
  if (PROVENANCE_METHOD_LABELS[key]) return PROVENANCE_METHOD_LABELS[key];
  return key.replace(/_/g, " ");
}

/**
 * Normalize a planet / chart-angle name into a stable comparison token.
 * Strips `"Natal "`, `"Your "`, `"Live "` prefixes, whitespace, `_`, `-`,
 * and maps classical aliases (`Rising`/`Asc` -> `ascendant`, `MC` -> `midheaven`, etc.).
 */
export function normalizeReadingKeyToken(raw) {
  const cleaned = String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/^(?:natal|your|live)\s+/i, "")
    .replace(/[\s_-]+/g, "");
  return CANONICAL_READING_KEY_ALIASES[cleaned] || cleaned;
}

function getAspectPassageTag(h) {
  if (!h || typeof h !== "object") return "";
  const jdVal = toFiniteNumberOrNull(h.peakJdUtc) ?? toFiniteNumberOrNull(h.exactJdUtc);
  if (h.isExactPeakInWindow && jdVal !== null) {
    return `:p${Math.round(jdVal * 100)}`;
  }
  if (jdVal !== null && String(h.id || "").includes("peak")) {
    return `:p${Math.round(jdVal * 100)}`;
  }
  if (h.id) {
    // Only treat genuine scaled JD suffixes (e.g. 246140012 -> JD ~2461400.12) as passage buckets
    const m = String(h.id).match(/_(\d{9})$/);
    if (m) return `:p${m[1]}`;
  }
  return "";
}

/**
 * Build a deterministic context key shared by Reading, Aspects, Chart, and Sky Weather rows.
 * - Sorts `[actor, target]` on both `global_aspect` and `natal_aspect` so `(A, B)` and `(B, A)` match.
 * - Unifies `station` and `natal_retrograde` (including `bodyA` fallback) onto `rx:<planet>`.
 * - Distinguishes multi-passage hits in `7d`/`30d` windows via `peakJdUtc ?? exactJdUtc` (Law 2).
 * - Isolates `live_placement:<bodyName>` from `placement:<bodyName>`.
 */
export function makeReadingContextKey(ctx, { isGlobalAspect = false } = {}) {
  if (!ctx) return null;
  if (ctx.kind === "natal_placement") {
    return `${ctx.isLive ? "live_placement" : "placement"}:${normalizeReadingKeyToken(ctx.bodyName)}`;
  }
  if (ctx.kind === "retrograde_guide") {
    return `rx:${normalizeReadingKeyToken(ctx.planetName || "all")}`;
  }
  if (ctx.kind === "natal_aspect") {
    const h = ctx.hit || {};
    const rawKind = String(h.kind || "transit").trim().toLowerCase();
    const rawType = String(h.type || "").trim().toLowerCase();
    if (
      rawKind === "station"
      || rawKind === "natal_retrograde"
      || rawType === "retrograde_active"
      || rawType === "station_retrograde"
      || rawType === "station_direct"
    ) {
      const rxPlanet = h.transitBodyName || h.transitPlanet || h.planet || h.bodyA || "";
      if (rxPlanet) return `rx:${normalizeReadingKeyToken(rxPlanet)}`;
    }
    const effectiveGlobal = Boolean(isGlobalAspect || ctx.isGlobalAspect || h.isGlobalAspect || rawKind === "global_aspect");
    const normKind = effectiveGlobal
      ? "global_aspect"
      : (rawKind === "natal_aspect" && h.isTransit !== true ? "natal_aspect" : "transit");
    let actor = normalizeReadingKeyToken(h.transitBodyName || h.transitPlanet || h.bodyA || "");
    let target = normalizeReadingKeyToken(h.natalBodyName || h.natalLabel || h.bodyB || "");
    if ((effectiveGlobal || normKind === "natal_aspect") && actor && target && actor > target) {
      const tmp = actor;
      actor = target;
      target = tmp;
    }
    const aspect = String(h.aspectName || h.headline || h.title || "").trim().toLowerCase();
    const passageTag = getAspectPassageTag(h);
    return `aspect:${normKind}:${actor}:${target}:${aspect}${passageTag}`;
  }
  return null;
}

/**
 * Derive the row key for any Reading / Aspects / Chart / Outlook item.
 * Handles `station`, `natal_retrograde` (including `bodyA`), `global_aspect`,
 * `natal_aspect`, `transit`, and explicit `lunation`/`ingress` keys (`toSign`/`fromSign`).
 */
export function getItemReadingKey(it, { isGlobalAspect = false } = {}) {
  if (!it) return null;
  const rawKind = String(it.kind || "").trim().toLowerCase();
  const rawType = String(it.type || "").trim().toLowerCase();
  if (
    rawKind === "station"
    || rawKind === "natal_retrograde"
    || rawType === "retrograde_active"
    || rawType === "station_retrograde"
    || rawType === "station_direct"
  ) {
    const rxPlanet = it.transitPlanet || it.transitBodyName || it.planet || it.bodyA || "";
    if (rxPlanet) {
      return makeReadingContextKey({
        kind: "retrograde_guide",
        planetName: rxPlanet,
      });
    }
  }
  if (isGlobalAspect || it.isGlobalAspect || rawKind === "global_aspect") {
    return makeReadingContextKey({ kind: "natal_aspect", hit: it, isGlobalAspect: true }, { isGlobalAspect: true });
  }
  if (rawKind === "lunation" || rawKind === "ingress") {
    const signToken = it.toSign || it.sign || it.signA || it.fromSign || "";
    const bodyToken = it.transitPlanet || it.transitBodyName || it.planet || it.bodyA || "";
    const idPart = String(it.id || `${bodyToken}:${signToken}:${it.phaseName || it.headline || it.title || ""}`).trim().toLowerCase();
    return `${rawKind}:${idPart}`;
  }
  if (
    rawKind === "natal_aspect"
    || (it.aspectName && (it.transitPlanet || it.transitBodyName || it.bodyA) && (it.natalLabel || it.natalBodyName || it.bodyB))
  ) {
    return makeReadingContextKey({ kind: "natal_aspect", hit: it });
  }
  return null;
}

/**
 * Resolve the single canonical click/expand action for any Reading, Aspects, Chart, or Outlook item.
 * Keeping `resolveReadingRowAction()` as the SSOT prevents render (`aria-expanded` / chevron)
 * and click dispatch from ever drifting out of sync.
 *
 * Returns:
 *   - `{ type: "retrograde", planet }` for `station` / `natal_retrograde` (including `bodyA` fallback)
 *   - `{ type: "aspect", actor, target, isGlobalAspect }` for expandable aspect hits
 *   - `null` for non-expandable rows (`lunation`, `ingress`, incomplete items)
 */
export function resolveReadingRowAction(it, { isGlobalAspect = false } = {}) {
  if (!it || typeof it !== "object") return null;
  const rawKind = String(it.kind || "").trim().toLowerCase();
  const rawType = String(it.type || "").trim().toLowerCase();
  if (rawKind === "lunation" || rawKind === "ingress") return null;
  if (
    rawKind === "station"
    || rawKind === "natal_retrograde"
    || rawType === "retrograde_active"
    || rawType === "station_retrograde"
    || rawType === "station_direct"
  ) {
    const planet = String(it.transitPlanet || it.transitBodyName || it.planet || it.bodyA || "").trim();
    return planet ? { type: "retrograde", planet } : null;
  }
  const effectiveGlobal = Boolean(isGlobalAspect || it.isGlobalAspect || rawKind === "global_aspect");
  if (effectiveGlobal || rawKind === "natal_aspect" || it.aspectName) {
    const actor = String(it.transitPlanet || it.transitBodyName || it.bodyA || "").trim();
    const target = String(it.natalLabel || it.natalBodyName || it.bodyB || "").trim();
    if (actor && target) {
      return { type: "aspect", actor, target, isGlobalAspect: effectiveGlobal };
    }
  }
  return null;
}

/**
 * Return TRUE only when tapping this row opens/collapses a focused Reading detail context
 * (not pure map-highlight rows like `lunation` or `ingress` which delegate to `onSymbolClick`).
 */
export function isExpandableReadingItem(it) {
  return Boolean(resolveReadingRowAction(it));
}

/**
 * Match a live `computeGlobalSkyWeather` alignment against the rich `readings-engine.js`
 * global items pool so both the list card and the focused hero share identical provenance
 * AND identical `?` open-state persistence keys.
 *
 * When multiple passages share the same `(aspectName, pair)` inside `7d`/`30d` windows,
 * disambiguates by JD proximity (when `alignment` carries `peakJdUtc`/`exactJdUtc`) or
 * orb proximity (`currentOrbDeg` / `orbDeg`), returning `null` rather than binding an
 * unrelated future peak's provenance to today's live alignment.
 */
export function matchGlobalAspectItem(alignment, globalItemsPool) {
  if (!alignment || !Array.isArray(globalItemsPool) || globalItemsPool.length === 0) return null;
  const aspectLower = String(alignment.aspectName || "").trim().toLowerCase();
  if (!aspectLower) return null;
  const pairTarget = [
    normalizeReadingKeyToken(alignment.bodyA || alignment.transitBodyName || alignment.transitPlanet),
    normalizeReadingKeyToken(alignment.bodyB || alignment.natalBodyName || alignment.natalLabel),
  ].filter(Boolean).sort().join("|");
  if (!pairTarget) return null;

  const candidates = globalItemsPool.filter((gi) => {
    if (!gi) return false;
    if (String(gi.aspectName || "").trim().toLowerCase() !== aspectLower) return false;
    const pairCand = [
      normalizeReadingKeyToken(gi.bodyA || gi.transitBodyName || gi.transitBody || gi.transitPlanet),
      normalizeReadingKeyToken(gi.bodyB || gi.natalBodyName || gi.natalBody || gi.natalLabel),
    ].filter(Boolean).sort().join("|");
    return pairCand && pairCand === pairTarget;
  });
  if (candidates.length === 0) return null;

  const alignJd = toFiniteNumberOrNull(alignment.peakJdUtc) ?? toFiniteNumberOrNull(alignment.exactJdUtc);
  if (alignJd !== null) {
    let best = null;
    let bestDelta = Infinity;
    for (const c of candidates) {
      const cJd = toFiniteNumberOrNull(c.peakJdUtc) ?? toFiniteNumberOrNull(c.exactJdUtc);
      if (cJd === null) continue;
      const d = Math.abs(cJd - alignJd);
      if (d < bestDelta) {
        bestDelta = d;
        best = c;
      }
    }
    return best && bestDelta <= 1.5 ? best : null;
  }

  const alignOrb = toFiniteNumberOrNull(alignment.orbDeg) ?? toFiniteNumberOrNull(alignment.currentOrbDeg);
  if (alignOrb !== null) {
    let best = null;
    let bestScore = Infinity;
    let bestDelta = Infinity;
    for (const c of candidates) {
      // Never compare a live alignment's orbDeg against a future peak's exact-crossing orbDeg when currentOrbDeg is null
      const cOrb = toFiniteNumberOrNull(c.currentOrbDeg) ?? (c.isExactPeakInWindow ? null : toFiniteNumberOrNull(c.orbDeg));
      if (cOrb === null) continue;
      const d = Math.abs(cOrb - alignOrb);
      // Slight preference for live/non-window-peak rows on exact orb ties
      const score = d + (c.isExactPeakInWindow ? 0.05 : 0);
      if (score < bestScore) {
        bestScore = score;
        bestDelta = d;
        best = c;
      }
    }
    if (best) return bestDelta <= 1.5 ? best : null;
  }

  // If alignment has no JD and no orb, avoid guessing between distinct window peaks
  if (candidates.length > 1) return null;
  return candidates[0].isExactPeakInWindow ? null : candidates[0];
}

/**
 * Shared persistence key for `?` provenance drawers across list cards AND focused hero views.
 * Scoped by profile and mode so switching birth charts or Birth <-> Today never leaks open state.
 */
export function makeWhyStorageKey(item, { profileScope = "default", mode = "local", isGlobalAspect = false } = {}) {
  if (!item) return null;
  const itemKey = getItemReadingKey(item, { isGlobalAspect });
  const base = itemKey
    || (item.id ? String(item.id) : "")
    || `${item.kind || "item"}:${item.headline || item.title || ""}`;
  if (!base) return null;
  return `${String(profileScope || "default")}:${String(mode || "local")}:${String(base).trim().toLowerCase()}`;
}

/**
 * Add a key to a Set while bounding total entries FIFO so date-scrubbing cannot grow unboundedly.
 */
export function addBoundedSetKey(set, key, maxSize = 60) {
  if (!set || !key) return;
  if (set.has(key)) set.delete(key);
  set.add(key);
  while (set.size > maxSize) {
    const oldest = set.values().next().value;
    if (oldest === undefined) break;
    set.delete(oldest);
  }
}

/**
 * Strict Domain-Separation highlight state for Natal Chart rows & planet medallions.
 * - `isDirectPlacement`: TRUE only when tapping this exact button collapses its focused reading (`aria-expanded`).
 * - `isLinkedHighlight`: TRUE when this natal point participates in a focused natal aspect (`aria-pressed`),
 *   NEVER for `global_aspect` overhead alignments, NEVER for `isLive: true` live sky placements,
 *   NEVER for `retrograde_guide` / `station` / `natal_retrograde` sky-motion guides,
 *   and NEVER for the live transiting actor of a transit aspect!
 */
export function computeNatalHighlightState(activeReadingContext, bodyName, { fallbackSelected = false } = {}) {
  const normBody = normalizeReadingKeyToken(bodyName);
  if (!normBody) return { isLit: false, isDirectPlacement: false, isLinkedHighlight: false };

  if (!activeReadingContext) {
    return {
      isLit: Boolean(fallbackSelected),
      isDirectPlacement: false,
      isLinkedHighlight: Boolean(fallbackSelected),
    };
  }

  if (activeReadingContext.kind === "natal_placement") {
    if (activeReadingContext.isLive) {
      return { isLit: false, isDirectPlacement: false, isLinkedHighlight: false };
    }
    const matches = normalizeReadingKeyToken(activeReadingContext.bodyName) === normBody;
    return { isLit: matches, isDirectPlacement: matches, isLinkedHighlight: false };
  }

  if (activeReadingContext.kind === "natal_aspect") {
    const hit = activeReadingContext.hit || {};
    const rawKind = String(hit.kind || "").trim().toLowerCase();
    const isGlobal = Boolean(activeReadingContext.isGlobalAspect || hit.isGlobalAspect || rawKind === "global_aspect");
    if (isGlobal || rawKind === "natal_retrograde" || rawKind === "station") {
      return { isLit: false, isDirectPlacement: false, isLinkedHighlight: false };
    }
    const isNatalToNatal = hit.isTransit !== true && (rawKind === "natal_aspect" || hit.isTransit === false);
    const targetKey = normalizeReadingKeyToken(hit.natalBodyName || hit.natalLabel || hit.bodyB || "");
    const actorKey = isNatalToNatal
      ? normalizeReadingKeyToken(hit.transitBodyName || hit.transitPlanet || hit.bodyA || "")
      : "";
    const linked = Boolean(normBody === targetKey || (actorKey && normBody === actorKey));
    return { isLit: linked, isDirectPlacement: false, isLinkedHighlight: linked };
  }

  if (activeReadingContext.kind === "retrograde_guide") {
    return { isLit: false, isDirectPlacement: false, isLinkedHighlight: false };
  }

  return { isLit: false, isDirectPlacement: false, isLinkedHighlight: false };
}
