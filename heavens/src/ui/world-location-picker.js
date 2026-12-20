/**
 * Map of the Heavens — Commercial-Safe Worldwide Geocoder, Timezone Resolver & Engraved Vector Map Picker
 * =======================================================================================================
 *   1. Instant offline search over the bundled commercial-safe worldwide cities gazetteer
 *      (700+ global birth & observation cities across all 50 US states & all continents),
 *      with diacritic-insensitive matching, US state abbreviation expansion, and multi-token search.
 *   2. Automatic worldwide fallback via `/api/heavens-geocode` (Open-Meteo commercial-safe geocoder)
 *      whenever offline matches are sparse (< 3), with AbortSignal cancellation & client-side caching.
 *   3. Direct `lat, lon` coordinate input parser (e.g. `20.89, -156.47` or `35.68N 139.65E`)
 *      so literally ANY point on Earth is supported even for tiny villages.
 *   4. Theme-matched interactive engraved SVG world map picker (`createWorldMapCue`) using
 *      pure Heavens CSS custom properties so it harmonizes automatically across all 10 themes.
 *   5. Date-aware UTC offset & timezone abbreviation resolver using native `Intl.DateTimeFormat`
 *      so historical birth dates get the exact historical offset.
 */

import {
  US_STATE_ABBR,
  WORLD_CITIES,
  normalizeLocationSearchText,
} from "../data/world-cities.js";
import { toFiniteNumberOrNull } from "../ephemeris/compass-engine.js";

const ONLINE_CACHE_MAX = 120;
const onlineGeocodeCache = new Map();

// Minimalist geographically accurate equirectangular continent paths (x = lon + 180, y = 90 - lat)
const WORLD_LAND_PATHS = Object.freeze([
  // North & Central America
  "M14 30 L24 19 L46 21 L68 23 L86 27 L88 33 L100 38 L102 28 L116 30 L125 38 L120 44 L113 45 L106 49 L105 55 L100 65 L98 61 L90 61 L83 64 L84 71 L93 69 L92 74 L96 75 L101 81 L97 82 L95 80 L80 73 L70 67 L65 61 L63 57 L57 52 L56 42 L50 36 L42 31 L30 29 L18 35 Z",
  // Greenland
  "M136 30 L128 22 L108 13 L135 7 L162 9 L158 20 L144 25 Z",
  // Cuba / Greater Antilles
  "M95 68 L105 70 L104 69 L96 67 Z",
  // South America
  "M102 81 L108 78 L118 80 L128 85 L131 90 L145 96 L142 103 L137 113 L127 124 L118 129 L113 140 L112 145 L105 142 L108 123 L110 108 L103 102 L99 94 L102 86 Z",
  // Iceland
  "M156 26 L166 26 L165 24 L157 24 Z",
  // Great Britain & Ireland
  "M175 40 L182 39 L179 35 L177 31 L174 32 L175 37 Z",
  "M170 38 L174 38 L174 35 L170 36 Z",
  // Eurasia (Europe + Asia)
  "M171 53 L171 47 L178 47 L176 42 L185 37 L189 33 L185 31 L199 20 L213 21 L221 24 L248 18 L284 13 L310 18 L358 24 L342 31 L337 39 L321 36 L315 46 L309 55 L306 52 L300 50 L302 59 L294 68 L289 78 L281 77 L284 88 L280 84 L275 74 L270 68 L260 77 L257 82 L252 70 L246 65 L236 64 L229 60 L239 68 L224 77 L215 61 L216 54 L207 53 L203 52 L195 45 L196 52 L192 48 L189 46 L183 47 L175 54 Z",
  // Africa
  "M174 54 L190 53 L195 58 L212 59 L218 70 L223 78 L231 78 L221 92 L220 105 L215 114 L208 123 L198 124 L194 112 L192 96 L189 86 L178 85 L169 84 L163 75 L164 69 L170 59 Z",
  // Madagascar
  "M229 102 L230 108 L227 115 L224 115 L224 108 Z",
  // Japan
  "M310 59 L316 56 L321 54 L325 47 L321 45 L319 51 L312 56 Z",
  // Maritime Southeast Asia (Sumatra, Java, Borneo, Philippines, New Guinea)
  "M276 85 L285 96 L283 96 L275 87 Z",
  "M286 97 L295 98 L294 99 L286 98 Z",
  "M289 88 L298 84 L298 93 L291 93 Z",
  "M300 72 L306 82 L302 83 L300 76 Z",
  "M311 92 L321 93 L330 100 L321 99 L312 94 Z",
  // Australia & Tasmania
  "M294 112 L303 106 L311 102 L316 105 L322 101 L326 109 L333 118 L330 127 L321 128 L312 122 L302 124 L295 124 L293 116 Z",
  "M325 131 L328 131 L327 134 L325 133 Z",
  // New Zealand
  "M353 125 L358 128 L355 131 L351 134 L347 136 L349 132 L354 128 Z",
  // Antarctica subtle polar rim
  "M0 172 L58 166 L112 161 L160 164 L220 160 L290 163 L360 170 L360 180 L0 180 Z",
]);

function pad2(n) {
  return String(Math.abs(Math.trunc(n))).padStart(2, "0");
}

function formatOffsetStr(offsetMinutes) {
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const abs = Math.abs(Math.round(offsetMinutes));
  const hh = Math.floor(abs / 60);
  const mm = abs % 60;
  return `${sign}${pad2(hh)}:${pad2(mm)}`;
}

function formatCoordPair(latDeg, lonDeg) {
  const lat = toFiniteNumberOrNull(latDeg);
  const lon = toFiniteNumberOrNull(lonDeg);
  if (lat === null || lon === null) return "";
  const latS = `${Math.abs(lat).toFixed(2)}\u00b0${lat >= 0 ? "N" : "S"}`;
  const lonS = `${Math.abs(lon).toFixed(2)}\u00b0${lon >= 0 ? "E" : "W"}`;
  return `${latS}, ${lonS}`;
}

/**
 * Resolve exact UTC offset string (`-04:00`) and short timezone label (`EDT`, `HST`, `JST`)
 * for any IANA timezone on a given date (`YYYY-MM-DD`).
 */
export function resolveTimezoneForDate(ianaTz, dateStr = "2026-12-13", lonDeg = 0, timeStr = "12:00:00") {
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || ""))
    ? dateStr
    : "2026-12-13";
  const [y, m, d] = safeDate.split("-").map(Number);
  const tMatch = String(timeStr || "12:00:00").trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  const hh = tMatch ? Math.min(23, Math.max(0, Number(tMatch[1]))) : 12;
  const mm = tMatch ? Math.min(59, Math.max(0, Number(tMatch[2]))) : 0;
  const ss = tMatch && tMatch[3] != null ? Math.min(59, Math.max(0, Number(tMatch[3]))) : 0;

  // Approximate local-to-UTC probe using longitude first, then iterate once via Intl for exact DST boundary accuracy
  const localAsUtcMs = Date.UTC(y || 2026, (m || 12) - 1, d || 13, hh, mm, ss);
  const lonVal = toFiniteNumberOrNull(lonDeg);
  const approxOffMin = lonVal !== null
    ? Math.max(-720, Math.min(840, Math.round(lonVal / 15) * 60))
    : 0;

  if (ianaTz && typeof Intl !== "undefined" && typeof Intl.DateTimeFormat === "function") {
    try {
      const offsetFmt = new Intl.DateTimeFormat("en-US", {
        timeZone: ianaTz,
        timeZoneName: "shortOffset",
      });
      const parseOffsetMins = (dt) => {
        const offsetPart = offsetFmt.formatToParts(dt).find((p) => p.type === "timeZoneName")?.value || "";
        const mOff = offsetPart.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
        if (!mOff) return 0;
        const sign = mOff[1] === "-" ? -1 : 1;
        return sign * (Number(mOff[2]) * 60 + Number(mOff[3] || 0));
      };
      const pass1Date = new Date(localAsUtcMs - approxOffMin * 60000);
      const pass1Mins = parseOffsetMins(pass1Date);
      const probeDate = new Date(localAsUtcMs - pass1Mins * 60000);
      const exactMins = parseOffsetMins(probeDate);
      const tzOffsetStr = formatOffsetStr(exactMins);

      const shortFmt = new Intl.DateTimeFormat("en-US", {
        timeZone: ianaTz,
        timeZoneName: "short",
      });
      let tzLabel = shortFmt.formatToParts(probeDate).find((p) => p.type === "timeZoneName")?.value || "";
      if (!tzLabel || tzLabel.startsWith("GMT")) {
        tzLabel = tzOffsetStr === "+00:00" ? "UTC" : `UTC${tzOffsetStr.replace(":00", "")}`;
      }
      return { tzOffsetStr, tzLabel };
    } catch {
      // Fall through to longitude estimate
    }
  }

  if (lonVal === null) {
    return { tzOffsetStr: "+00:00", tzLabel: "UTC" };
  }
  const approxHours = Math.max(-12, Math.min(14, Math.round(lonVal / 15)));
  const tzOffsetStr = formatOffsetStr(approxHours * 60);
  const tzLabel = approxHours === 0 ? "UTC" : `UTC${approxHours > 0 ? "+" : ""}${approxHours}`;
  return { tzOffsetStr, tzLabel };
}

/**
 * Find the nearest city in WORLD_CITIES within `maxDeg` angular distance (cosLat-scaled).
 */
function findNearestKnownCity(latDeg, lonDeg, maxDeg = 2.3) {
  const lat = toFiniteNumberOrNull(latDeg);
  const lon = toFiniteNumberOrNull(lonDeg);
  if (lat === null || lon === null) return null;
  let best = null;
  let bestD2 = Infinity;
  const cosLat = Math.max(0.15, Math.cos((lat * Math.PI) / 180));
  for (const c of WORLD_CITIES) {
    const dLat = c.latDeg - lat;
    let dLonRaw = c.lonDeg - lon;
    if (dLonRaw > 180) dLonRaw -= 360;
    if (dLonRaw < -180) dLonRaw += 360;
    const dLon = dLonRaw * cosLat;
    const d2 = dLat * dLat + dLon * dLon;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = c;
    }
  }
  return best && bestD2 <= maxDeg * maxDeg ? best : null;
}

/**
 * Estimate nearest city's IANA timezone if direct coordinates fall within ~255 km of a known city.
 */
function inferNearestIanaTz(latDeg, lonDeg) {
  const nearest = findNearestKnownCity(latDeg, lonDeg, 2.3);
  return nearest ? nearest.ianaTz : null;
}

/**
 * Normalize a geocoded city or coordinate entry into a complete Pathfindr Sky/Birth location profile.
 */
export function buildLocationProfile(raw, dateStr = "2026-12-13") {
  const latDeg = toFiniteNumberOrNull(raw?.latDeg ?? raw?.latitude);
  const lonDeg = toFiniteNumberOrNull(raw?.lonDeg ?? raw?.longitude);
  const name = String(raw?.name || "Custom Location").trim();
  const admin = String(raw?.admin1 || "").trim();
  const country = String(raw?.country || "").trim();
  const ianaTz = raw?.ianaTz || raw?.timezone || null;

  const shortRegion = country === "United States" && admin ? admin : (admin && admin !== name ? admin : country);
  const label = shortRegion ? `${name}, ${shortRegion}` : name;
  const locationName = label.toUpperCase();
  const titleLocation = String(raw?.titleLocation || name).toUpperCase().slice(0, 26);

  const tz = raw?.tzOffsetStr && raw?.tzLabel && !ianaTz
    ? { tzOffsetStr: raw.tzOffsetStr, tzLabel: raw.tzLabel }
    : resolveTimezoneForDate(ianaTz, dateStr, lonDeg);

  return {
    label,
    locationName,
    titleLocation,
    latDeg,
    lonDeg,
    ianaTz,
    tzOffsetStr: tz.tzOffsetStr,
    tzLabel: tz.tzLabel,
    subtitle: [admin, country].filter((v, idx, arr) => v && v !== name && arr.indexOf(v) === idx).join(", "),
  };
}

/**
 * Parse direct numeric coordinates like `20.89, -156.47` or `35.68N 139.65E`.
 */
export function parseDirectCoordinates(query) {
  const q = String(query || "").trim();
  const m = q.match(/^([+-]?\d{1,2}(?:\.\d+)?)\s*([NSns])?[\s,;]+([+-]?\d{1,3}(?:\.\d+)?)\s*([EWew])?$/);
  if (!m) return null;
  let lat = toFiniteNumberOrNull(m[1]);
  let lon = toFiniteNumberOrNull(m[3]);
  if (lat === null || lon === null) return null;
  if (m[2] && m[2].toUpperCase() === "S") lat = -Math.abs(lat);
  if (m[4] && m[4].toUpperCase() === "W") lon = -Math.abs(lon);
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return null;
  }
  const latStr = `${Math.abs(lat).toFixed(2)}\u00b0${lat >= 0 ? "N" : "S"}`;
  const lonStr = `${Math.abs(lon).toFixed(2)}\u00b0${lon >= 0 ? "E" : "W"}`;
  return {
    name: `${latStr}, ${lonStr}`,
    admin1: "",
    country: "Direct Coordinates",
    latDeg: lat,
    lonDeg: lon,
    ianaTz: inferNearestIanaTz(lat, lon),
    titleLocation: `${latStr} ${lonStr}`,
  };
}

function searchOfflineCities(normQ, dateStr) {
  const rawTokens = normQ.split(" ").filter(Boolean);
  const expandedTokens = rawTokens.map((tok, idx) => {
    if (tok === "usa" || (idx > 0 && tok === "us")) return "united states";
    if (idx > 0 && tok === "uk") return "united kingdom";
    // Expand 2-letter US state abbreviations when used as a trailing qualifier (e.g. "iowa city ia", "austin tx")
    if (idx > 0 && tok.length === 2 && Object.hasOwn(US_STATE_ABBR, tok)) {
      return normalizeLocationSearchText(US_STATE_ABBR[tok]);
    }
    return tok;
  });

  const scored = [];
  for (const city of WORLD_CITIES) {
    const matchesAll = expandedTokens.every((tok) => city._searchHaystack.includes(tok));
    if (!matchesAll) continue;

    let score = 100;
    if (city._normName === normQ) {
      score = 0;
    } else if (normQ.startsWith(`${city._normName} `)) {
      score = 3;
    } else if (city._normName === expandedTokens[0] && expandedTokens.length > 1) {
      score = 5;
    } else if (city._normName.startsWith(normQ)) {
      score = 10;
    } else if (city._normName.startsWith(expandedTokens[0])) {
      score = 20;
    } else if (city._normName.includes(expandedTokens[0])) {
      score = 40;
    } else {
      score = 60;
    }
    scored.push({ city, score });
  }

  scored.sort((a, b) => a.score - b.score || a.city.name.localeCompare(b.city.name));
  return scored.slice(0, 8).map(({ city }) => buildLocationProfile(city, dateStr));
}

function mergeAndDedupeProfiles(primary, secondary) {
  const out = [];
  const seenCoords = new Set();
  const seenLabels = new Set();

  for (const loc of [...primary, ...secondary]) {
    if (!loc) continue;
    const lat = toFiniteNumberOrNull(loc.latDeg);
    const lon = toFiniteNumberOrNull(loc.lonDeg);
    if (lat === null || lon === null) continue;
    const coordKey = `${lat.toFixed(2)},${lon.toFixed(2)}`;
    const labelKey = normalizeLocationSearchText(loc.label);
    if (seenCoords.has(coordKey) || (labelKey && seenLabels.has(labelKey))) continue;
    seenCoords.add(coordKey);
    if (labelKey) seenLabels.add(labelKey);
    out.push(loc);
    if (out.length >= 8) break;
  }
  return out;
}

async function fetchOnlineGeocode(query, normQ, { dateStr, signal }) {
  if (onlineGeocodeCache.has(normQ)) {
    const cachedRaw = onlineGeocodeCache.get(normQ);
    return cachedRaw.map((item) => buildLocationProfile(item, dateStr));
  }
  if (typeof window !== "undefined" && /^(localhost|127\.0\.0\.1)$/i.test(window.location?.hostname || "")) {
    return [];
  }

  try {
    const resp = await fetch(`/api/heavens-geocode?q=${encodeURIComponent(query)}`, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal,
    });
    if (!resp.ok) return [];
    const data = await resp.json();
    if (data?.ok === false) return [];
    const rawList = Array.isArray(data?.results) ? data.results : [];
    const cleaned = [];
    for (const item of rawList) {
      const lat = toFiniteNumberOrNull(item?.latDeg ?? item?.latitude);
      const lon = toFiniteNumberOrNull(item?.lonDeg ?? item?.longitude);
      if (lat === null || lon === null) continue;
      cleaned.push({
        name: String(item.name || "").trim(),
        admin1: String(item.admin1 || "").trim(),
        country: String(item.country || "").trim(),
        latDeg: lat,
        lonDeg: lon,
        ianaTz: item.ianaTz || item.timezone || inferNearestIanaTz(lat, lon),
      });
    }
    if (onlineGeocodeCache.size >= ONLINE_CACHE_MAX) {
      const oldest = onlineGeocodeCache.keys().next().value;
      if (oldest !== undefined) onlineGeocodeCache.delete(oldest);
    }
    onlineGeocodeCache.set(normQ, cleaned);
    return cleaned.map((item) => buildLocationProfile(item, dateStr));
  } catch {
    return [];
  }
}

/**
 * Commercial-safe worldwide location search:
 *   - Supports direct `lat, lon` coordinates for any point on Earth.
 *   - Instant offline search over bundled `WORLD_CITIES` (700+ cities).
 *   - Automatic `/api/heavens-geocode` fallback when offline returns < 3 matches in browser.
 */
export async function searchWorldwideLocations(
  query,
  { dateStr = "2026-12-13", allowOnline = true, signal } = {}
) {
  const q = String(query || "").trim();
  if (!q) {
    return WORLD_CITIES.slice(0, 8).map((c) => buildLocationProfile(c, dateStr));
  }

  const direct = parseDirectCoordinates(q);
  if (direct) {
    return [buildLocationProfile(direct, dateStr)];
  }

  const normQ = normalizeLocationSearchText(q);
  if (!normQ) {
    return WORLD_CITIES.slice(0, 8).map((c) => buildLocationProfile(c, dateStr));
  }

  const offlineMatches = searchOfflineCities(normQ, dateStr);

  if (
    offlineMatches.length < 3 &&
    allowOnline &&
    q.length >= 2 &&
    typeof fetch === "function" &&
    typeof window !== "undefined"
  ) {
    const onlineMatches = await fetchOnlineGeocode(q, normQ, { dateStr, signal });
    if (onlineMatches.length > 0) {
      return mergeAndDedupeProfiles(offlineMatches, onlineMatches);
    }
  }

  return offlineMatches;
}

function ensureWorldMapCueStyles() {
  if (typeof document === "undefined" || document.getElementById("wlp-map-cue-styles")) return;
  const style = document.createElement("style");
  style.id = "wlp-map-cue-styles";
  style.textContent = `
    .wlp-map-cue {
      margin-top: 8px;
      border: 1px solid var(--line-mid, rgba(232, 196, 104, 0.36));
      border-radius: 5px;
      background: var(--bg-plate-inset, var(--bg-elevated, rgba(8, 17, 26, 0.84)));
      overflow: hidden;
      user-select: none;
    }
    .wlp-map-svg {
      display: block;
      width: 100%;
      height: auto;
      aspect-ratio: 2 / 1;
      cursor: crosshair;
      touch-action: manipulation;
    }
    .wlp-map-grat {
      stroke: var(--line-hair, rgba(232, 196, 104, 0.20));
      stroke-width: 0.45;
      fill: none;
    }
    .wlp-map-grat--eq {
      stroke: var(--line-mid, rgba(232, 196, 104, 0.42));
      stroke-width: 0.65;
      stroke-dasharray: 2.2 2.2;
    }
    .wlp-map-grat--tropic {
      stroke: var(--line-hair, rgba(232, 196, 104, 0.24));
      stroke-width: 0.4;
      stroke-dasharray: 1.5 2.5;
    }
    .wlp-map-land {
      fill: var(--ink-gold, #e8c468);
      fill-opacity: 0.16;
      stroke: var(--ink-gold, #e8c468);
      stroke-opacity: 0.62;
      stroke-width: 0.65;
      stroke-linejoin: round;
    }
    .wlp-map-pin-cross {
      stroke: var(--ink-cyan, #7ceeff);
      stroke-width: 0.75;
      stroke-opacity: 0.85;
    }
    .wlp-map-pin-ring {
      fill: none;
      stroke: var(--ink-cyan, #7ceeff);
      stroke-width: 1.1;
      stroke-opacity: 0.92;
    }
    .wlp-map-pin-core {
      fill: var(--ink-gold-bright, var(--ink-gold, #e8c468));
      stroke: var(--ink-cyan, #7ceeff);
      stroke-width: 0.85;
    }
    .wlp-map-caption {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 4px 8px;
      border-top: 1px solid var(--line-hair, rgba(232, 196, 104, 0.20));
      font-size: 11px;
      line-height: 1.3;
      color: var(--ink-muted, #d2c29d);
      font-family: system-ui, -apple-system, sans-serif;
    }
    .wlp-map-caption-place {
      color: var(--ink-cream, #f4e6c4);
      font-weight: 500;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .wlp-map-caption-hint {
      flex: 0 0 auto;
      opacity: 0.78;
      font-size: 10px;
      letter-spacing: 0.04em;
    }
  `;
  document.head.appendChild(style);
}

/**
 * Create a theme-matched interactive engraved vector world map picker (`viewBox="0 0 360 180"`).
 * Automatically adapts to every Heavens theme via CSS custom properties.
 */
export function createWorldMapCue({
  getDateStr = () => "2026-12-13",
  onSelect = null,
  initialLocation = null,
} = {}) {
  if (typeof document === "undefined") return null;
  ensureWorldMapCueStyles();

  const SVG_NS = "http://www.w3.org/2000/svg";
  const el = (tag, attrs = {}) => {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      node.setAttribute(k, String(v));
    }
    return node;
  };

  const wrap = document.createElement("div");
  wrap.className = "wlp-map-cue";

  const svg = el("svg", {
    class: "wlp-map-svg",
    viewBox: "0 0 360 180",
    role: "img",
    "aria-label": "Interactive world map — click anywhere to choose coordinates or snap to a nearby city",
  });

  // Graticule layer (30 deg grid + prime meridian + equator + tropics)
  const gratGroup = el("g", { class: "wlp-map-graticule" });
  for (let lon = -150; lon <= 150; lon += 30) {
    const x = lon + 180;
    gratGroup.appendChild(el("line", {
      x1: x, y1: 0, x2: x, y2: 180,
      class: lon === 0 ? "wlp-map-grat wlp-map-grat--eq" : "wlp-map-grat",
    }));
  }
  for (let lat = -60; lat <= 60; lat += 30) {
    const y = 90 - lat;
    gratGroup.appendChild(el("line", {
      x1: 0, y1: y, x2: 360, y2: y,
      class: lat === 0 ? "wlp-map-grat wlp-map-grat--eq" : "wlp-map-grat",
    }));
  }
  // Tropics of Cancer (+23.44) & Capricorn (-23.44)
  gratGroup.appendChild(el("line", { x1: 0, y1: 66.56, x2: 360, y2: 66.56, class: "wlp-map-grat--tropic" }));
  gratGroup.appendChild(el("line", { x1: 0, y1: 113.44, x2: 360, y2: 113.44, class: "wlp-map-grat--tropic" }));
  svg.appendChild(gratGroup);

  // Landmasses layer
  const landGroup = el("g", { class: "wlp-map-continents" });
  for (const d of WORLD_LAND_PATHS) {
    landGroup.appendChild(el("path", { d, class: "wlp-map-land" }));
  }
  // Hawaiʻi archipelago micro-points
  landGroup.appendChild(el("circle", { cx: 23.67, cy: 69.2, r: 1.05, class: "wlp-map-land" }));
  landGroup.appendChild(el("circle", { cx: 24.53, cy: 70.3, r: 1.15, class: "wlp-map-land" }));
  landGroup.appendChild(el("circle", { cx: 22.14, cy: 68.7, r: 0.9, class: "wlp-map-land" }));
  svg.appendChild(landGroup);

  // Glowing crosshair / pin marker
  const pinGroup = el("g", { class: "wlp-map-pin", visibility: "hidden" });
  const pinVLine = el("line", { x1: 0, y1: -9, x2: 0, y2: 9, class: "wlp-map-pin-cross" });
  const pinHLine = el("line", { x1: -9, y1: 0, x2: 9, y2: 0, class: "wlp-map-pin-cross" });
  const pinOuter = el("circle", { cx: 0, cy: 0, r: 5.4, class: "wlp-map-pin-ring" });
  const pinCore = el("circle", { cx: 0, cy: 0, r: 2.3, class: "wlp-map-pin-core" });
  pinGroup.appendChild(pinVLine);
  pinGroup.appendChild(pinHLine);
  pinGroup.appendChild(pinOuter);
  pinGroup.appendChild(pinCore);
  svg.appendChild(pinGroup);

  const caption = document.createElement("div");
  caption.className = "wlp-map-caption";
  const captionPlace = document.createElement("span");
  captionPlace.className = "wlp-map-caption-place";
  captionPlace.textContent = "Click map to pick a location";
  const captionHint = document.createElement("span");
  captionHint.className = "wlp-map-caption-hint";
  captionHint.textContent = "Click or tap map";
  caption.appendChild(captionPlace);
  caption.appendChild(captionHint);

  wrap.appendChild(svg);
  wrap.appendChild(caption);

  function setPin(loc) {
    const lat = toFiniteNumberOrNull(loc?.latDeg ?? loc?.latitude);
    const lon = toFiniteNumberOrNull(loc?.lonDeg ?? loc?.longitude);
    if (lat === null || lon === null) {
      pinGroup.setAttribute("visibility", "hidden");
      captionPlace.textContent = "Click map to pick a location";
      return;
    }
    const clampedLat = Math.max(-89.5, Math.min(89.5, lat));
    const clampedLon = Math.max(-180, Math.min(180, lon));
    const x = clampedLon + 180;
    const y = 90 - clampedLat;
    pinGroup.setAttribute("transform", `translate(${x.toFixed(2)}, ${y.toFixed(2)})`);
    pinGroup.setAttribute("visibility", "visible");
    const coordsText = formatCoordPair(clampedLat, clampedLon);
    const labelText = String(loc?.label || loc?.name || "").trim();
    captionPlace.textContent = labelText && !labelText.includes("\u00b0")
      ? `${labelText} \u00b7 ${coordsText}`
      : (labelText || coordsText);
  }

  svg.addEventListener("click", (e) => {
    let svgX = null;
    let svgY = null;
    const clientX = toFiniteNumberOrNull(e?.clientX);
    const clientY = toFiniteNumberOrNull(e?.clientY);
    if (clientX === null || clientY === null) return;

    if (typeof svg.createSVGPoint === "function" && typeof svg.getScreenCTM === "function") {
      try {
        const ctm = svg.getScreenCTM();
        if (ctm) {
          const pt = svg.createSVGPoint();
          pt.x = clientX;
          pt.y = clientY;
          const localPt = pt.matrixTransform(ctm.inverse());
          svgX = toFiniteNumberOrNull(localPt?.x);
          svgY = toFiniteNumberOrNull(localPt?.y);
        }
      } catch {
        svgX = null;
        svgY = null;
      }
    }

    if (svgX === null || svgY === null) {
      const rect = svg.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return;
      svgX = ((clientX - rect.left) / rect.width) * 360;
      svgY = ((clientY - rect.top) / rect.height) * 180;
    }

    svgX = Math.max(0, Math.min(360, svgX));
    svgY = Math.max(0, Math.min(180, svgY));
    const lonDeg = Number((svgX - 180).toFixed(4));
    const latDeg = Number(Math.max(-89.5, Math.min(89.5, 90 - svgY)).toFixed(4));
    const dateStr = typeof getDateStr === "function" ? getDateStr() : "2026-12-13";

    // Snap to nearest known city within ~1.2 deg; otherwise select exact clicked coordinates
    const snapped = findNearestKnownCity(latDeg, lonDeg, 1.2);
    let profile;
    if (snapped) {
      profile = buildLocationProfile(snapped, dateStr);
    } else {
      const coordsName = formatCoordPair(latDeg, lonDeg);
      profile = buildLocationProfile(
        {
          name: coordsName,
          admin1: "",
          country: "Selected Coordinates",
          latDeg,
          lonDeg,
          ianaTz: inferNearestIanaTz(latDeg, lonDeg),
          titleLocation: coordsName.replace(", ", " "),
        },
        dateStr
      );
    }

    setPin(profile);
    if (typeof onSelect === "function") onSelect(profile);
  });

  if (initialLocation) {
    setPin(initialLocation);
  }

  return {
    root: wrap,
    svg,
    setPin,
  };
}

function resolveOfflineLocationFromLabel(label, dateStr) {
  const q = String(label || "").trim();
  if (!q) return null;
  const direct = parseDirectCoordinates(q);
  if (direct) return buildLocationProfile(direct, dateStr);
  const normQ = normalizeLocationSearchText(q);
  if (!normQ) return null;
  const hits = searchOfflineCities(normQ, dateStr);
  return hits.length > 0 ? hits[0] : null;
}

/**
 * Attach an interactive worldwide location autocomplete widget + theme-matched vector world map
 * to an `<input>` + results `<div>`.
 */
export function attachWorldLocationPicker({
  inputEl,
  resultsEl,
  getDateStr = () => "2026-12-13",
  onSelect = null,
  showMapCue = true,
  mapContainerEl = null,
  initialLocation = null,
}) {
  if (!inputEl || !resultsEl) {
    return { setValue() {}, setLocation() {}, close() {}, mapCue: null };
  }

  let debounceTimer = null;
  let activeAbort = null;
  let lastResults = [];
  let lastQueryResolved = "";
  let committedLabel = inputEl.value || "";

  let mapCue = null;

  function close() {
    resultsEl.hidden = true;
    resultsEl.textContent = "";
  }

  function commitLocation(loc) {
    committedLabel = loc.label;
    inputEl.value = loc.label;
    mapCue?.setPin(loc);
    close();
    if (typeof onSelect === "function") onSelect(loc);
  }

  if (showMapCue !== false && typeof document !== "undefined") {
    const startLoc = initialLocation || resolveOfflineLocationFromLabel(inputEl.value, getDateStr());
    mapCue = createWorldMapCue({
      getDateStr,
      initialLocation: startLoc,
      onSelect: (loc) => {
        commitLocation(loc);
      },
    });
    if (mapCue?.root) {
      if (mapContainerEl) {
        mapContainerEl.appendChild(mapCue.root);
      } else {
        resultsEl.insertAdjacentElement("afterend", mapCue.root);
      }
    }
  }

  function renderList(items, queryForItems) {
    lastResults = items || [];
    lastQueryResolved = queryForItems;
    resultsEl.textContent = "";
    if (!lastResults.length) {
      const empty = document.createElement("div");
      empty.className = "loc-result-empty";
      empty.textContent = "No city match. Click the map below or enter \"lat, lon\" (e.g. 34.05, -118.24).";
      resultsEl.appendChild(empty);
      resultsEl.hidden = false;
      return;
    }

    for (const loc of lastResults) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "loc-result-row";
      const lat = toFiniteNumberOrNull(loc.latDeg);
      const lon = toFiniteNumberOrNull(loc.lonDeg);
      const latS = lat !== null ? `${Math.abs(lat).toFixed(2)}\u00b0${lat >= 0 ? "N" : "S"}` : "";
      const lonS = lon !== null ? `${Math.abs(lon).toFixed(2)}\u00b0${lon >= 0 ? "E" : "W"}` : "";

      const mainSpan = document.createElement("span");
      mainSpan.className = "loc-result-main";
      mainSpan.textContent = loc.label;

      const coordsSpan = document.createElement("span");
      coordsSpan.className = "loc-result-coords";
      coordsSpan.textContent = latS && lonS ? `${latS} ${lonS} \u00b7 ${loc.tzLabel}` : loc.tzLabel;

      btn.appendChild(mainSpan);
      btn.appendChild(coordsSpan);

      btn.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        commitLocation(loc);
      });
      resultsEl.appendChild(btn);
    }
    resultsEl.hidden = false;
  }

  async function runQuery(q) {
    if (activeAbort) {
      try { activeAbort.abort(); } catch {}
    }
    activeAbort = typeof AbortController === "function" ? new AbortController() : null;
    const signal = activeAbort ? activeAbort.signal : undefined;

    const list = await searchWorldwideLocations(q, {
      dateStr: getDateStr(),
      allowOnline: true,
      signal,
    });
    if (signal?.aborted) return [];
    // Verify input still matches query before rendering async online results
    if (inputEl.value.trim() !== q) return list;
    renderList(list, q);
    return list;
  }

  inputEl.addEventListener("focus", () => {
    inputEl.select();
  });

  inputEl.addEventListener("input", () => {
    const val = inputEl.value.trim();
    clearTimeout(debounceTimer);
    if (activeAbort) {
      try { activeAbort.abort(); } catch {}
      activeAbort = null;
    }
    // Invalidate previous query results immediately so fast Enter NEVER commits a stale city!
    lastResults = [];
    lastQueryResolved = "";
    if (!val) {
      close();
      return;
    }
    debounceTimer = setTimeout(() => runQuery(val), 80);
  });

  inputEl.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      const q = inputEl.value.trim();
      if (!q) return;
      if (lastResults.length > 0 && lastQueryResolved === q) {
        commitLocation(lastResults[0]);
      } else {
        clearTimeout(debounceTimer);
        runQuery(q).then((list) => {
          if (list.length > 0) commitLocation(list[0]);
        });
      }
    } else if (e.key === "Escape") {
      inputEl.value = committedLabel;
      close();
      inputEl.blur();
    }
  });

  inputEl.addEventListener("blur", (e) => {
    const relatedTarget = e?.relatedTarget || null;
    const isSubmitTarget = (node) => Boolean(
      node &&
      typeof node.matches === "function" &&
      (node.matches('button[type="submit"], #ob-submit-birth') ||
        node.closest?.('button[type="submit"], #ob-submit-birth'))
    );
    const isInsideResults = (node) => Boolean(
      node && resultsEl && typeof resultsEl.contains === "function" && resultsEl.contains(node)
    );

    setTimeout(() => {
      const activeEl = typeof document !== "undefined" ? document.activeElement : null;
      const formSubmitting = Boolean(
        inputEl.form &&
        typeof inputEl.form.querySelector === "function" &&
        inputEl.form.querySelector('button[type="submit"]:disabled, #ob-submit-birth:disabled')
      );
      if (isInsideResults(relatedTarget) || isInsideResults(activeEl)) {
        return;
      }
      if (isSubmitTarget(relatedTarget) || isSubmitTarget(activeEl) || formSubmitting) {
        close();
        return;
      }
      close();
      // Revert uncommitted edits so the input never lies about the active map location!
      if (inputEl.value.trim() !== committedLabel) {
        inputEl.value = committedLabel;
      }
    }, 160);
  });

  return {
    setValue(label, loc = null) {
      committedLabel = label || "";
      inputEl.value = committedLabel;
      if (mapCue) {
        const resolved = loc || resolveOfflineLocationFromLabel(committedLabel, getDateStr());
        mapCue.setPin(resolved);
      }
    },
    setLocation(loc) {
      if (!loc) return;
      committedLabel = loc.label || "";
      inputEl.value = committedLabel;
      mapCue?.setPin(loc);
    },
    close,
    mapCue,
  };
}
