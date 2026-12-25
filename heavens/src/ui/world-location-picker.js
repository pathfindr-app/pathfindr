/**
 * Map of the Heavens — Worldwide Geocoder, Timezone Resolver & Zoomable Engraved World Atlas Picker
 * =================================================================================================
 *   1. Instant offline search over the bundled commercial-safe worldwide cities gazetteer
 *      (700+ global birth & observation cities across all 50 US states & all continents),
 *      with diacritic-insensitive matching, US state abbreviation expansion, and multi-token search.
 *   2. Automatic worldwide search via `/api/heavens-geocode` (Open-Meteo + Photon OSM fallback)
 *      with AbortSignal cancellation, non-empty caching, and live searching feedback.
 *   3. Reverse geocoding (`/api/heavens-geocode?lat=...&lon=...`) when tapping anywhere on the
 *      zoomable engraved world atlas so tiny towns resolve to real names & exact IANA timezones.
 *   4. Direct `lat, lon` coordinate input parser (e.g. `44.37, -103.77` or `35.68N 139.65E`).
 *   5. Interactive zoomable & pannable engraved vector world map (`createWorldMapCue`) using
 *      Natural Earth 110m TopoJSON (`../data/countries-110m.json`), mouse-wheel zoom, 1-finger
 *      drag pan, 2-finger mobile pinch-to-zoom, `+ / − / 1×` engraved controls, progressive
 *      city reference markers, dynamic graticule, and full 10-theme Heavens ink parity.
 *   6. Date-aware UTC offset & timezone abbreviation resolver using native `Intl.DateTimeFormat`.
 */

import {
  US_STATE_ABBR,
  WORLD_CITIES,
  normalizeLocationSearchText,
} from "../data/world-cities.js";
import { toFiniteNumberOrNull } from "../ephemeris/compass-engine.js";
import { resolveHeavensApiUrl } from "./personal-guide-client.js";

const ONLINE_CACHE_MAX = 160;
const onlineGeocodeCache = new Map();
const reverseGeocodeCache = new Map();

export const MAP_ZOOM_MIN = 1;
export const MAP_ZOOM_MAX = 36;

function getLiveUtcIsoDateStr() {
  return new Date().toISOString().slice(0, 10);
}

// Fallback simplified continent paths used only while Natural Earth TopoJSON loads (or in SSR/Node)
const FALLBACK_WORLD_LAND_PATHS = Object.freeze([
  "M14 30 L24 19 L46 21 L68 23 L86 27 L88 33 L100 38 L102 28 L116 30 L125 38 L120 44 L113 45 L106 49 L105 55 L100 65 L98 61 L90 61 L83 64 L84 71 L93 69 L92 74 L96 75 L101 81 L97 82 L95 80 L80 73 L70 67 L65 61 L63 57 L57 52 L56 42 L50 36 L42 31 L30 29 L18 35 Z",
  "M136 30 L128 22 L108 13 L135 7 L162 9 L158 20 L144 25 Z",
  "M102 81 L108 78 L118 80 L128 85 L131 90 L145 96 L142 103 L137 113 L127 124 L118 129 L113 140 L112 145 L105 142 L108 123 L110 108 L103 102 L99 94 L102 86 Z",
  "M171 53 L171 47 L178 47 L176 42 L185 37 L189 33 L185 31 L199 20 L213 21 L221 24 L248 18 L284 13 L310 18 L358 24 L342 31 L337 39 L321 36 L315 46 L309 55 L306 52 L300 50 L302 59 L294 68 L289 78 L281 77 L284 88 L280 84 L275 74 L270 68 L260 77 L257 82 L252 70 L246 65 L236 64 L229 60 L239 68 L224 77 L215 61 L216 54 L207 53 L203 52 L195 45 L196 52 L192 48 L189 46 L183 47 L175 54 Z",
  "M174 54 L190 53 L195 58 L212 59 L218 70 L223 78 L231 78 L221 92 L220 105 L215 114 L208 123 L198 124 L194 112 L192 96 L189 86 L178 85 L169 84 L163 75 L164 69 L170 59 Z",
  "M294 112 L303 106 L311 102 L316 105 L322 101 L326 109 L333 118 L330 127 L321 128 L312 122 L302 124 L295 124 L293 116 Z",
  "M353 125 L358 128 L355 131 L351 134 L347 136 L349 132 L354 128 Z",
]);

// Subtle US interior state meridian/parallel guide segments (in equirectangular x = lon + 180, y = 90 - lat)
// so zooming into North America immediately orients users across the Great Plains, Mountain West, Midwest & Coasts.
const US_STATE_GUIDE_LINES = Object.freeze([
  // Northern Plains / Mountain West parallels & meridians (MT/WY/ND/SD/NE/KS/CO/UT/NV/ID/OR/WA/AZ/NM)
  "M55.5 44.0 L63.0 44.0 L63.0 48.0 L56.0 48.0", // WA/OR/ID/CA 42N & 46N
  "M55.8 48.0 L76.0 48.0", // 42N (OR/CA, ID/NV/UT, WY/CO, SD/NE)
  "M60.0 48.0 L60.0 51.0 L65.5 55.0", // CA/NV
  "M65.8 48.0 L65.8 57.5", // NV/UT & AZ/CA
  "M69.0 41.0 L69.0 58.7", // ID/WY, UT/CO, AZ/NM (111W..109W)
  "M75.95 41.0 L75.95 58.0", // MT/ND, WY/SD, WY/NE, CO/NE (104.05W)
  "M77.95 49.0 L77.95 53.0", // CO/KS (102.05W)
  "M75.95 44.06 L83.4 44.06", // ND/SD border (45.94N)
  "M75.95 47.0 L83.6 47.0", // SD/NE border (43N)
  "M75.95 50.0 L84.7 50.0", // NE/KS border (40N)
  "M71.0 53.0 L85.4 53.0", // UT/AZ, CO/NM, KS/OK (37N)
  "M83.5 41.0 L83.5 46.5 L84.5 49.5 L85.4 53.5 L85.6 56.5", // MN/IA/MO/AR west edge
  "M88.5 43.0 L89.5 47.5 L90.8 51.0 L89.9 55.0 L88.9 59.0", // Mississippi River guide
  "M77.0 53.0 L77.0 58.0 L80.0 58.0 L80.0 55.5 L85.5 56.5", // TX panhandle / OK / NM
]);

let cachedTopoPathsPromise = null;

/**
 * Pure minimal TopoJSON 1.x arc decoder -> array of SVG `d` strings in equirectangular
 * `[0..360] x [0..180]` coordinates (`x = lon + 180`, `y = 90 - lat`).
 */
export function decodeTopoJsonToSvgPaths(topology, objectName = "countries") {
  if (!topology || topology.type !== "Topology" || !Array.isArray(topology.arcs)) return [];
  const obj = topology.objects?.[objectName] || topology.objects?.land;
  if (!obj) return [];

  const scale = topology.transform?.scale || [1, 1];
  const translate = topology.transform?.translate || [0, 0];

  const decodedArcs = topology.arcs.map((arc) => {
    let x = 0;
    let y = 0;
    const pts = [];
    for (let i = 0; i < arc.length; i++) {
      x += arc[i][0];
      y += arc[i][1];
      const lon = x * scale[0] + translate[0];
      const lat = y * scale[1] + translate[1];
      pts.push([lon + 180, 90 - lat]);
    }
    return pts;
  });

  const ringToPath = (arcIndices) => {
    const pts = [];
    for (const rawIdx of arcIndices) {
      const rev = rawIdx < 0;
      const idx = rev ? ~rawIdx : rawIdx;
      const arcPts = decodedArcs[idx];
      if (!arcPts || !arcPts.length) continue;
      const seg = rev ? [...arcPts].reverse() : arcPts;
      const start = pts.length > 0 ? 1 : 0;
      for (let i = start; i < seg.length; i++) {
        pts.push(seg[i]);
      }
    }
    if (pts.length < 3) return "";
    let d = "";
    let prevX = null;
    for (let i = 0; i < pts.length; i++) {
      const [px, py] = pts[i];
      // Avoid antimeridian horizontal wrap-around streaks
      const cmd = i === 0 || (prevX !== null && Math.abs(px - prevX) > 180) ? "M" : "L";
      d += `${cmd}${px.toFixed(2)} ${py.toFixed(2)}`;
      prevX = px;
    }
    return d;
  };

  const paths = [];
  const collectGeometry = (geom) => {
    if (!geom) return;
    if (geom.type === "GeometryCollection" && Array.isArray(geom.geometries)) {
      for (const g of geom.geometries) collectGeometry(g);
    } else if (geom.type === "Polygon" && Array.isArray(geom.arcs)) {
      let d = "";
      for (const ring of geom.arcs) {
        const seg = ringToPath(ring);
        if (seg) d += (d ? " " : "") + seg + "Z";
      }
      if (d) paths.push(d);
    } else if (geom.type === "MultiPolygon" && Array.isArray(geom.arcs)) {
      let d = "";
      for (const poly of geom.arcs) {
        for (const ring of poly) {
          const seg = ringToPath(ring);
          if (seg) d += (d ? " " : "") + seg + "Z";
        }
      }
      if (d) paths.push(d);
    }
  };
  collectGeometry(obj);
  return paths;
}

function loadWorldCountryPaths() {
  if (cachedTopoPathsPromise) return cachedTopoPathsPromise;
  if (typeof fetch !== "function" || typeof window === "undefined") {
    return Promise.resolve([]);
  }
  const urls = ["../data/countries-110m.json", "/data/countries-110m.json"];
  cachedTopoPathsPromise = (async () => {
    for (const url of urls) {
      try {
        const resp = await fetch(url, { method: "GET", headers: { Accept: "application/json" } });
        if (!resp.ok) continue;
        const topo = await resp.json();
        const paths = decodeTopoJsonToSvgPaths(topo, "countries");
        if (paths.length > 0) return paths;
      } catch {
        // try next URL
      }
    }
    return [];
  })();
  return cachedTopoPathsPromise;
}

/**
 * Clamp and compute SVG viewBox geometry for the zoomable equirectangular world atlas.
 * Pure & testable (`x = lon + 180 ∈ [0, 360]`, `y = 90 - lat ∈ [0, 180]`).
 */
export function clampMapCamera(cx, cy, zoom) {
  const rawZ = toFiniteNumberOrNull(zoom);
  const z = rawZ === null ? 1 : Math.max(MAP_ZOOM_MIN, Math.min(MAP_ZOOM_MAX, rawZ));
  const vw = 360 / z;
  const vh = 180 / z;
  const halfW = vw / 2;
  const halfH = vh / 2;
  const rawCx = toFiniteNumberOrNull(cx);
  const rawCy = toFiniteNumberOrNull(cy);
  const clampedCx = Math.max(halfW, Math.min(360 - halfW, rawCx === null ? 180 : rawCx));
  const clampedCy = Math.max(halfH, Math.min(180 - halfH, rawCy === null ? 90 : rawCy));
  const vx = Math.max(0, Math.min(360 - vw, clampedCx - halfW));
  const vy = Math.max(0, Math.min(180 - vh, clampedCy - halfH));
  return {
    cx: clampedCx,
    cy: clampedCy,
    zoom: z,
    vx,
    vy,
    vw,
    vh,
  };
}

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

function makeUtcMs(year, month1To12, day, hh = 0, mm = 0, ss = 0) {
  const d = new Date(0);
  d.setUTCFullYear(year, month1To12 - 1, day);
  d.setUTCHours(hh, mm, ss, 0);
  return d.getTime();
}

/**
 * Exact IANA timezone UTC offset in minutes at a given UTC `Date`, computed via
 * numeric wall-clock parts minus UTC epoch. Handles non-GMT labels, pre-1883
 * LMT offsets (e.g. GMT-4:56:02), half/quarter-hour zones, and BCE/ancient dates
 * without ever silently snapping unknown offset labels to UTC+0.
 */
export function getIanaOffsetMinAtUtc(ianaTz, utcDate) {
  if (!ianaTz || !(utcDate instanceof Date) || !Number.isFinite(utcDate.getTime())) {
    return null;
  }
  if (typeof Intl === "undefined" || typeof Intl.DateTimeFormat !== "function") {
    return null;
  }
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: ianaTz,
      era: "short",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }).formatToParts(utcDate);
    const get = (type) => parts.find((p) => p.type === type)?.value || "";
    const rawYear = parseInt(get("year"), 10);
    const eraRaw = get("era").toUpperCase();
    const isBce = eraRaw === "BC" || eraRaw === "BCE";
    const astroYear = isBce ? 1 - Math.abs(rawYear) : rawYear;
    const mo = parseInt(get("month"), 10);
    const da = parseInt(get("day"), 10);
    const hrRaw = parseInt(get("hour"), 10);
    const hr = hrRaw === 24 ? 0 : hrRaw;
    const mi = parseInt(get("minute"), 10);
    const se = parseInt(get("second"), 10);
    if (
      !Number.isInteger(astroYear) ||
      !Number.isInteger(mo) ||
      !Number.isInteger(da) ||
      !Number.isInteger(hr) ||
      !Number.isInteger(mi) ||
      !Number.isInteger(se)
    ) {
      return null;
    }
    const wallAsUtcMs = makeUtcMs(astroYear, mo, da, hr, mi, se);
    const refUtcSecMs = Math.floor(utcDate.getTime() / 1000) * 1000;
    const diffMin = Math.round((wallAsUtcMs - refUtcSecMs) / 60000);
    return Number.isFinite(diffMin) ? diffMin : null;
  } catch {
    return null;
  }
}

/**
 * Resolve exact UTC offset string (`-04:00`) and short timezone label (`EDT`, `HST`, `JST`)
 * for any IANA timezone on a given date (`YYYY-MM-DD`, including ancient/BCE dates) and local time.
 */
export function resolveTimezoneForDate(ianaTz, dateStr = getLiveUtcIsoDateStr(), lonDeg = 0, timeStr = "12:00:00") {
  const nowUtc = new Date();
  const dMatch = /^([+-]?\d{1,6})-(\d{1,2})-(\d{1,2})$/.exec(String(dateStr || "").trim());
  const y = dMatch ? parseInt(dMatch[1], 10) : nowUtc.getUTCFullYear();
  const m = dMatch ? Math.max(1, Math.min(12, parseInt(dMatch[2], 10))) : (nowUtc.getUTCMonth() + 1);
  const d = dMatch ? Math.max(1, Math.min(31, parseInt(dMatch[3], 10))) : nowUtc.getUTCDate();
  const tMatch = String(timeStr || "12:00:00").trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  const hh = tMatch ? Math.min(23, Math.max(0, parseInt(tMatch[1], 10))) : 12;
  const mm = tMatch ? Math.min(59, Math.max(0, parseInt(tMatch[2], 10))) : 0;
  const ss = tMatch && tMatch[3] != null ? Math.min(59, Math.max(0, parseInt(tMatch[3], 10))) : 0;

  const localAsUtcMs = makeUtcMs(y, m, d, hh, mm, ss);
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
        const offsetPart = (offsetFmt.formatToParts(dt).find((p) => p.type === "timeZoneName")?.value || "")
          .replace(/\u2212/g, "-")
          .trim();
        const mOff = /^(?:GMT|UTC)([+-])(\d{1,2})(?::(\d{2}))?(?::(\d{2}))?$/.exec(offsetPart);
        if (mOff) {
          const sign = mOff[1] === "-" ? -1 : 1;
          const secs = mOff[4] ? parseInt(mOff[4], 10) : 0;
          return sign * (parseInt(mOff[2], 10) * 60 + parseInt(mOff[3] || "0", 10) + Math.round(secs / 60));
        }
        const numericFallback = getIanaOffsetMinAtUtc(ianaTz, dt);
        if (numericFallback !== null) return numericFallback;
        return null;
      };
      const pass1Date = new Date(localAsUtcMs - approxOffMin * 60000);
      const pass1Mins = parseOffsetMins(pass1Date);
      if (pass1Mins !== null) {
        const probeDate = new Date(localAsUtcMs - pass1Mins * 60000);
        const exactMins = parseOffsetMins(probeDate);
        if (exactMins !== null) {
          const tzOffsetStr = formatOffsetStr(exactMins);

          const shortFmt = new Intl.DateTimeFormat("en-US", {
            timeZone: ianaTz,
            timeZoneName: "short",
          });
          let tzLabel = shortFmt.formatToParts(probeDate).find((p) => p.type === "timeZoneName")?.value || "";
          if (!tzLabel || tzLabel.startsWith("GMT")) {
            tzLabel = tzOffsetStr === "+00:00" ? "UTC" : `UTC${tzOffsetStr.replace(":00", "")}`;
          }
          return { tzOffsetStr, tzLabel, isEstimatedTz: false };
        }
      }
    } catch {
      // Fall through to longitude estimate
    }
  }

  if (lonVal === null) {
    return { tzOffsetStr: "+00:00", tzLabel: "UTC", isEstimatedTz: true };
  }
  const approxHours = Math.max(-12, Math.min(14, Math.round(lonVal / 15)));
  const tzOffsetStr = formatOffsetStr(approxHours * 60);
  const tzLabel = approxHours === 0 ? "UTC" : `UTC${approxHours > 0 ? "+" : ""}${approxHours}`;
  return { tzOffsetStr, tzLabel, isEstimatedTz: true };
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

export function inferNearestIanaTz(latDeg, lonDeg) {
  const nearest = findNearestKnownCity(latDeg, lonDeg, 3.0);
  return nearest ? nearest.ianaTz : null;
}

/**
 * Normalize a geocoded city or coordinate entry into a complete Pathfindr Sky/Birth location profile.
 */
export function buildLocationProfile(raw, dateStr = getLiveUtcIsoDateStr(), timeStr = "12:00:00") {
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
    ? { tzOffsetStr: raw.tzOffsetStr, tzLabel: raw.tzLabel, isEstimatedTz: Boolean(raw.isEstimatedTz) }
    : resolveTimezoneForDate(ianaTz, dateStr, lonDeg, timeStr);

  return {
    label,
    locationName,
    titleLocation,
    latDeg,
    lonDeg,
    ianaTz,
    tzOffsetStr: tz.tzOffsetStr,
    tzLabel: tz.tzLabel,
    isEstimatedTz: Boolean(tz.isEstimatedTz),
    subtitle: [admin, country].filter((v, idx, arr) => v && v !== name && arr.indexOf(v) === idx).join(", "),
  };
}

/**
 * Parse direct numeric coordinates like `44.37, -103.77` or `35.68N 139.65E`.
 */
export function parseDirectCoordinates(query) {
  const q = String(query || "").trim();
  const m = q.match(/^([+-]?\d{1,2}(?:\.\d+)?)\s*([NSns])?[\s,;]+([+-]?\d{1,3}(?:\.\d+)?)\s*([EWew])?$/);
  if (!m) return null;
  let lat = toFiniteNumberOrNull(m[1]);
  let lon = toFiniteNumberOrNull(m[3]);
  if (lat === null || lon === null) return null;
  if (m[2]) {
    lat = m[2].toUpperCase() === "S" ? -Math.abs(lat) : Math.abs(lat);
  }
  if (m[4]) {
    lon = m[4].toUpperCase() === "W" ? -Math.abs(lon) : Math.abs(lon);
  }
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

function searchOfflineCities(normQ, dateStr, timeStr = "12:00:00") {
  const rawTokens = normQ.split(" ").filter(Boolean);
  const expandedTokens = rawTokens.map((tok, idx) => {
    if (tok === "usa" || (idx > 0 && tok === "us")) return "united states";
    if (idx > 0 && tok === "uk") return "united kingdom";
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
  return scored.slice(0, 8).map(({ city }) => buildLocationProfile(city, dateStr, timeStr));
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

async function fetchOnlineGeocode(query, normQ, { dateStr, timeStr = "12:00:00", signal }) {
  if (onlineGeocodeCache.has(normQ)) {
    const cachedRaw = onlineGeocodeCache.get(normQ);
    if (Array.isArray(cachedRaw) && cachedRaw.length > 0) {
      return cachedRaw.map((item) => buildLocationProfile(item, dateStr, timeStr));
    }
  }

  try {
    const geocodeUrl = resolveHeavensApiUrl(`/api/heavens-geocode?q=${encodeURIComponent(query)}`);
    const resp = await fetch(geocodeUrl, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal,
    });
    if (!resp.ok) return [];
    const ct = String(resp.headers?.get?.("content-type") || "");
    if (ct && !ct.includes("json")) return [];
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
    // Never cache empty arrays so transient failures or partial typing never poison cache
    if (cleaned.length > 0) {
      if (onlineGeocodeCache.size >= ONLINE_CACHE_MAX) {
        const oldest = onlineGeocodeCache.keys().next().value;
        if (oldest !== undefined) onlineGeocodeCache.delete(oldest);
      }
      onlineGeocodeCache.set(normQ, cleaned);
    }
    return cleaned.map((item) => buildLocationProfile(item, dateStr, timeStr));
  } catch {
    return [];
  }
}

/**
 * Offline nearest-city resolver using the bundled `WORLD_CITIES` gazetteer.
 * Used on native iOS for live GPS so precise coordinates stay 100% on-device.
 */
export function findOfflineNearestCityProfile(latDeg, lonDeg, { dateStr = getLiveUtcIsoDateStr(), timeStr = "12:00:00", maxKm = 250 } = {}) {
  const lat = toFiniteNumberOrNull(latDeg);
  const lon = toFiniteNumberOrNull(lonDeg);
  if (lat === null || lon === null || !Array.isArray(WORLD_CITIES) || WORLD_CITIES.length === 0) return null;
  const toRad = Math.PI / 180;
  const lat1 = lat * toRad;
  let best = null;
  let bestKm = Infinity;
  for (const c of WORLD_CITIES) {
    const cLat = toFiniteNumberOrNull(c.latDeg ?? c.lat);
    const cLon = toFiniteNumberOrNull(c.lonDeg ?? c.lon);
    if (cLat === null || cLon === null) continue;
    const dLat = (cLat - lat) * toRad;
    const dLon = (cLon - lon) * toRad;
    const a =
      Math.sin(dLat * 0.5) ** 2 +
      Math.cos(lat1) * Math.cos(cLat * toRad) * Math.sin(dLon * 0.5) ** 2;
    const km = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
    if (km < bestKm) {
      bestKm = km;
      best = c;
    }
  }
  if (!best || bestKm > maxKm) return null;
  return buildLocationProfile(
    {
      name: best.name,
      admin1: best.admin1 || best.region || "",
      country: best.country || "",
      latDeg: lat,
      lonDeg: lon,
      ianaTz: best.ianaTz || best.tz || inferNearestIanaTz(lat, lon),
    },
    dateStr,
    timeStr
  );
}

/**
 * Reverse geocode a clicked map point via `/api/heavens-geocode?lat=...&lon=...`.
 * Returns a normalized location profile or `null` if unavailable.
 */
export async function reverseGeocodeLocation(latDeg, lonDeg, { dateStr = getLiveUtcIsoDateStr(), timeStr = "12:00:00", signal } = {}) {
  const lat = toFiniteNumberOrNull(latDeg);
  const lon = toFiniteNumberOrNull(lonDeg);
  if (lat === null || lon === null) return null;
  const isIosNative = Boolean(
    typeof window !== "undefined" &&
    (window.Capacitor?.getPlatform?.() === "ios" || window.location?.protocol === "capacitor:")
  );
  const queryDecimals = isIosNative ? 2 : 5;
  const key = `${lat.toFixed(3)},${lon.toFixed(3)}`;
  if (reverseGeocodeCache.has(key)) {
    const cached = reverseGeocodeCache.get(key);
    return cached ? buildLocationProfile(cached, dateStr, timeStr) : null;
  }
  if (typeof fetch !== "function" || typeof window === "undefined") return null;

  try {
    const reverseUrl = resolveHeavensApiUrl(
      `/api/heavens-geocode?lat=${encodeURIComponent(lat.toFixed(queryDecimals))}&lon=${encodeURIComponent(lon.toFixed(queryDecimals))}`
    );
    const resp = await fetch(reverseUrl, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal,
    });
    if (!resp.ok) return null;
    const ct = String(resp.headers?.get?.("content-type") || "");
    if (ct && !ct.includes("json")) return null;
    const data = await resp.json();
    const item = data?.result;
    if (!item || !item.name) return null;
    const cleaned = {
      name: String(item.name).trim(),
      admin1: String(item.admin1 || "").trim(),
      country: String(item.country || "").trim(),
      latDeg: lat,
      lonDeg: lon,
      ianaTz: item.ianaTz || item.timezone || inferNearestIanaTz(lat, lon),
    };
    if (reverseGeocodeCache.size >= 120) {
      const oldest = reverseGeocodeCache.keys().next().value;
      if (oldest !== undefined) reverseGeocodeCache.delete(oldest);
    }
    reverseGeocodeCache.set(key, cleaned);
    return buildLocationProfile(cleaned, dateStr, timeStr);
  } catch {
    return null;
  }
}

/**
 * Commercial-safe worldwide location search:
 *   - Supports direct `lat, lon` coordinates for any point on Earth.
 *   - Instant offline search over bundled `WORLD_CITIES` (700+ cities).
 *   - Automatic `/api/heavens-geocode` worldwide search whenever offline matches are sparse (< 5)
 *     or the query includes a region/state qualifier, returning real towns & small cities worldwide.
 */
export async function searchWorldwideLocations(
  query,
  { dateStr = getLiveUtcIsoDateStr(), timeStr = "12:00:00", allowOnline = true, signal } = {}
) {
  const q = String(query || "").trim();
  if (!q) {
    return WORLD_CITIES.slice(0, 8).map((c) => buildLocationProfile(c, dateStr, timeStr));
  }

  const direct = parseDirectCoordinates(q);
  if (direct) {
    return [buildLocationProfile(direct, dateStr, timeStr)];
  }

  const normQ = normalizeLocationSearchText(q);
  if (!normQ) {
    return WORLD_CITIES.slice(0, 8).map((c) => buildLocationProfile(c, dateStr, timeStr));
  }

  const offlineMatches = searchOfflineCities(normQ, dateStr, timeStr);
  const hasRegionQualifier = q.includes(",") || normQ.split(" ").length >= 2;
  const shouldFetchOnline =
    allowOnline &&
    q.length >= 2 &&
    typeof fetch === "function" &&
    typeof window !== "undefined" &&
    (offlineMatches.length < 5 || hasRegionQualifier);

  if (shouldFetchOnline) {
    const onlineMatches = await fetchOnlineGeocode(q, normQ, { dateStr, timeStr, signal });
    if (onlineMatches.length > 0) {
      // When offline found 0 matches or query had a region qualifier, prioritize online exact hits
      return offlineMatches.length === 0
        ? onlineMatches
        : mergeAndDedupeProfiles(offlineMatches, onlineMatches);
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
      position: relative;
      margin-top: 6px;
      border-top: 1px solid var(--cmp-line-faint, var(--line-hair, rgba(232, 196, 104, 0.28)));
      border-bottom: 1px solid var(--cmp-line-faint, var(--line-hair, rgba(232, 196, 104, 0.28)));
      border-left: 1px solid var(--cmp-line-faint, var(--line-hair, rgba(232, 196, 104, 0.22)));
      border-right: 1px solid var(--cmp-line-faint, var(--line-hair, rgba(232, 196, 104, 0.22)));
      border-radius: 0;
      background: color-mix(in srgb, var(--bg-plate-inset, rgba(10, 14, 20, 0.52)) 62%, transparent);
      overflow: hidden;
      user-select: none;
      -webkit-user-select: none;
      font-family: "EB Garamond", Georgia, serif;
    }
    .wlp-map-viewport {
      position: relative;
      width: 100%;
      overflow: hidden;
    }
    .wlp-map-svg {
      display: block;
      width: 100% !important;
      max-width: 100% !important;
      height: auto;
      aspect-ratio: 2 / 1;
      cursor: grab;
      touch-action: none;
      -webkit-touch-callout: none;
    }
    .wlp-map-svg.is-panning {
      cursor: grabbing;
    }
    .wlp-map-grat {
      stroke: var(--cmp-line-faint, var(--line-hair, rgba(232, 196, 104, 0.22)));
      stroke-width: 0.7;
      fill: none;
      vector-effect: non-scaling-stroke;
    }
    .wlp-map-grat--eq {
      stroke: var(--cmp-line, var(--line-mid, rgba(232, 196, 104, 0.44)));
      stroke-width: 0.9;
      stroke-dasharray: 3 3;
      vector-effect: non-scaling-stroke;
    }
    .wlp-map-grat--sub {
      stroke: var(--cmp-line-faint, var(--line-hair, rgba(232, 196, 104, 0.14)));
      stroke-width: 0.5;
      fill: none;
      vector-effect: non-scaling-stroke;
    }
    .wlp-map-land {
      fill: var(--cmp-a, var(--ink-gold, #e8c468));
      fill-opacity: 0.14;
      stroke: var(--cmp-line, var(--ink-gold, #e8c468));
      stroke-opacity: 0.72;
      stroke-width: 0.85;
      stroke-linejoin: round;
      vector-effect: non-scaling-stroke;
    }
    .wlp-map-state-guide {
      fill: none;
      stroke: var(--cmp-line-faint, var(--ink-gold, #e8c468));
      stroke-opacity: 0.44;
      stroke-width: 0.65;
      stroke-dasharray: 2 2.4;
      vector-effect: non-scaling-stroke;
    }
    .wlp-map-city-dot {
      fill: var(--cmp-ink-soft, var(--ink-cream, #f4e6c4));
      fill-opacity: 0.56;
    }
    .wlp-map-city-label {
      fill: var(--cmp-ink-soft, var(--ink-cream, #f4e6c4));
      fill-opacity: 0.82;
      font-family: "EB Garamond", Georgia, serif;
      pointer-events: none;
    }
    .wlp-map-pin-cross {
      stroke: var(--cmp-b, var(--ink-cyan, #7ceeff));
      stroke-width: 1.15;
      stroke-opacity: 0.92;
      vector-effect: non-scaling-stroke;
    }
    .wlp-map-pin-ring {
      fill: none;
      stroke: var(--cmp-b, var(--ink-cyan, #7ceeff));
      stroke-width: 1.35;
      stroke-opacity: 0.96;
      vector-effect: non-scaling-stroke;
    }
    .wlp-map-pin-core {
      fill: var(--cmp-a, var(--ink-gold-bright, #e8c468));
      stroke: var(--cmp-b, var(--ink-cyan, #7ceeff));
      stroke-width: 1.1;
      vector-effect: non-scaling-stroke;
    }
    .wlp-map-controls {
      flex: 0 0 auto;
      display: inline-flex;
      align-items: center;
      gap: 2px;
      padding: 0;
      background: transparent;
      border: none;
    }
    .wlp-map-ctrl-btn {
      appearance: none;
      border: none;
      border-bottom: 1px solid transparent;
      border-radius: 0;
      background: transparent;
      color: var(--cmp-ink, var(--ink-cream, #f4e6c4));
      font-family: "EB Garamond", Georgia, serif;
      font-size: 15px;
      font-weight: 500;
      font-variant-numeric: tabular-nums;
      line-height: 1;
      min-width: 28px;
      min-height: 28px;
      padding: 2px 5px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      transition: color 140ms ease, border-color 140ms ease, opacity 140ms ease;
    }
    .wlp-map-ctrl-btn:hover,
    .wlp-map-ctrl-btn:focus-visible {
      color: var(--cmp-a, var(--ink-gold-bright, #f8d474));
      border-bottom-color: var(--cmp-a, var(--ink-gold-bright, #f8d474));
      outline: none;
    }
    .wlp-map-ctrl-btn:disabled {
      opacity: 0.34;
      cursor: default;
    }
    .wlp-map-ctrl-btn--reset {
      font-size: 11.5px;
      letter-spacing: 0.05em;
      padding: 2px 6px;
      color: var(--cmp-ink-soft, var(--ink-muted, #d2c29d));
    }
    .wlp-map-ctrl-sep {
      color: var(--cmp-line-faint, var(--line-hair, rgba(232, 196, 104, 0.32)));
      font-size: 10px;
      pointer-events: none;
    }
    .wlp-map-caption {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 2px 6px;
      border-top: 1px solid var(--cmp-line-faint, var(--line-hair, rgba(232, 196, 104, 0.22)));
      font-size: 12px;
      line-height: 1.25;
      color: var(--cmp-ink-soft, var(--ink-muted, #d2c29d));
      font-family: "EB Garamond", Georgia, serif;
      font-variant-numeric: tabular-nums;
    }
    .wlp-map-caption-place {
      color: var(--cmp-ink, var(--ink-cream, #f4e6c4));
      font-weight: 500;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      min-width: 0;
    }
    @media (max-width: 1039px) {
      .wlp-map-ctrl-btn {
        min-width: 34px;
        min-height: 34px;
        font-size: 16px;
      }
      .wlp-map-ctrl-btn--reset {
        min-width: 36px;
        font-size: 12px;
      }
    }
  `;
  document.head.appendChild(style);
}

/**
 * Create a theme-matched, zoomable & pannable engraved vector world map picker (`viewBox` dynamically scaled).
 * Supports wheel zoom, click-drag pan, 2-finger mobile pinch-to-zoom, double-tap zoom, `+ / − / 1×`
 * engraved controls, progressive city dots, and reverse-geocoding on tap.
 */
export function createWorldMapCue({
  getDateStr = () => getLiveUtcIsoDateStr(),
  getTimeStr = () => "12:00:00",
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

  const viewport = document.createElement("div");
  viewport.className = "wlp-map-viewport";

  const svg = el("svg", {
    class: "wlp-map-svg",
    viewBox: "0 0 360 180",
    preserveAspectRatio: "xMidYMid meet",
    role: "img",
    "aria-label": "Zoomable world map — pinch, scroll, or use plus and minus to zoom, drag to pan, and tap to pick any location",
  });

  // Layers
  const gratGroup = el("g", { class: "wlp-map-graticule" });
  const landGroup = el("g", { class: "wlp-map-continents" });
  const stateGuideGroup = el("g", { class: "wlp-map-state-guides", visibility: "hidden" });
  const citiesGroup = el("g", { class: "wlp-map-cities" });
  const pinGroup = el("g", { class: "wlp-map-pin", visibility: "hidden" });

  // Initial fallback landmasses (replaced seamlessly once Natural Earth 110m TopoJSON finishes loading)
  for (const d of FALLBACK_WORLD_LAND_PATHS) {
    landGroup.appendChild(el("path", { d, class: "wlp-map-land" }));
  }
  // Hawaiʻi archipelago subtle islands
  landGroup.appendChild(el("circle", { cx: 22.14, cy: 68.7, r: 0.75, class: "wlp-map-land" }));
  landGroup.appendChild(el("circle", { cx: 23.67, cy: 69.2, r: 0.9, class: "wlp-map-land" }));
  landGroup.appendChild(el("circle", { cx: 24.53, cy: 70.3, r: 1.05, class: "wlp-map-land" }));

  for (const d of US_STATE_GUIDE_LINES) {
    stateGuideGroup.appendChild(el("path", { d, class: "wlp-map-state-guide" }));
  }

  // Upgrade land paths to full Natural Earth 110m countries asynchronously
  loadWorldCountryPaths().then((countryPaths) => {
    if (!countryPaths || !countryPaths.length) return;
    landGroup.textContent = "";
    for (const d of countryPaths) {
      landGroup.appendChild(el("path", { d, class: "wlp-map-land" }));
    }
    // Keep Hawaiʻi islands crisp even at 110m scale
    landGroup.appendChild(el("circle", { cx: 22.14, cy: 68.7, r: 0.45, class: "wlp-map-land" }));
    landGroup.appendChild(el("circle", { cx: 23.67, cy: 69.2, r: 0.55, class: "wlp-map-land" }));
    landGroup.appendChild(el("circle", { cx: 24.53, cy: 70.3, r: 0.7, class: "wlp-map-land" }));
  });

  // Glowing crosshair / pin marker (scaled dynamically in sync with zoom)
  pinGroup.appendChild(el("line", { x1: 0, y1: -8.5, x2: 0, y2: 8.5, class: "wlp-map-pin-cross" }));
  pinGroup.appendChild(el("line", { x1: -8.5, y1: 0, x2: 8.5, y2: 0, class: "wlp-map-pin-cross" }));
  pinGroup.appendChild(el("circle", { cx: 0, cy: 0, r: 5.0, class: "wlp-map-pin-ring" }));
  pinGroup.appendChild(el("circle", { cx: 0, cy: 0, r: 2.1, class: "wlp-map-pin-core" }));

  svg.appendChild(gratGroup);
  svg.appendChild(landGroup);
  svg.appendChild(stateGuideGroup);
  svg.appendChild(citiesGroup);
  svg.appendChild(pinGroup);

  // Engraved zoom controls (+ / - / 1×)
  const controls = document.createElement("div");
  controls.className = "wlp-map-controls";
  controls.setAttribute("role", "group");
  controls.setAttribute("aria-label", "Map zoom controls");

  const zoomOutBtn = document.createElement("button");
  zoomOutBtn.type = "button";
  zoomOutBtn.className = "wlp-map-ctrl-btn";
  zoomOutBtn.dataset.wlpZoom = "out";
  zoomOutBtn.setAttribute("aria-label", "Zoom out map");
  zoomOutBtn.title = "Zoom out";
  zoomOutBtn.textContent = "\u2212";

  const sep1 = document.createElement("span");
  sep1.className = "wlp-map-ctrl-sep";
  sep1.setAttribute("aria-hidden", "true");
  sep1.textContent = "\u00b7";

  const zoomResetBtn = document.createElement("button");
  zoomResetBtn.type = "button";
  zoomResetBtn.className = "wlp-map-ctrl-btn wlp-map-ctrl-btn--reset";
  zoomResetBtn.dataset.wlpZoom = "reset";
  zoomResetBtn.setAttribute("aria-label", "Reset map zoom to full world");
  zoomResetBtn.title = "Reset to full world";
  zoomResetBtn.textContent = "1\u00d7";

  const sep2 = document.createElement("span");
  sep2.className = "wlp-map-ctrl-sep";
  sep2.setAttribute("aria-hidden", "true");
  sep2.textContent = "\u00b7";

  const zoomInBtn = document.createElement("button");
  zoomInBtn.type = "button";
  zoomInBtn.className = "wlp-map-ctrl-btn";
  zoomInBtn.dataset.wlpZoom = "in";
  zoomInBtn.setAttribute("aria-label", "Zoom in map");
  zoomInBtn.title = "Zoom in";
  zoomInBtn.textContent = "+";

  controls.appendChild(zoomOutBtn);
  controls.appendChild(sep1);
  controls.appendChild(zoomResetBtn);
  controls.appendChild(sep2);
  controls.appendChild(zoomInBtn);

  viewport.appendChild(svg);

  const caption = document.createElement("div");
  caption.className = "wlp-map-caption";
  const captionPlace = document.createElement("span");
  captionPlace.className = "wlp-map-caption-place";
  captionPlace.textContent = "Pinch or zoom, then tap to pin";
  caption.appendChild(captionPlace);
  caption.appendChild(controls);

  wrap.appendChild(viewport);
  wrap.appendChild(caption);

  let camera = clampMapCamera(180, 90, 1);
  let pinCoords = null; // { x, y }
  let lastGratStep = null;
  let lastCityRenderKey = "";
  let activeReverseAbort = null;

  function renderGraticule() {
    const step = camera.zoom >= 18 ? 1 : (camera.zoom >= 7 ? 5 : (camera.zoom >= 2.5 ? 10 : 30));
    const subKey = `${step}|${Math.floor(camera.vx / step)}|${Math.floor(camera.vy / step)}|${Math.ceil(camera.vw / step)}`;
    if (lastGratStep === subKey) return;
    lastGratStep = subKey;
    gratGroup.textContent = "";

    const minLon = Math.max(-180, Math.floor((camera.vx - 180) / step) * step);
    const maxLon = Math.min(180, Math.ceil((camera.vx + camera.vw - 180) / step) * step);
    for (let lon = minLon; lon <= maxLon; lon += step) {
      const x = lon + 180;
      const cls = lon === 0 ? "wlp-map-grat wlp-map-grat--eq" : (lon % 30 === 0 ? "wlp-map-grat" : "wlp-map-grat--sub");
      gratGroup.appendChild(el("line", { x1: x, y1: Math.max(0, camera.vy - 2), x2: x, y2: Math.min(180, camera.vy + camera.vh + 2), class: cls }));
    }

    const minLat = Math.max(-90, Math.floor((90 - (camera.vy + camera.vh)) / step) * step);
    const maxLat = Math.min(90, Math.ceil((90 - camera.vy) / step) * step);
    for (let lat = minLat; lat <= maxLat; lat += step) {
      const y = 90 - lat;
      const cls = lat === 0 ? "wlp-map-grat wlp-map-grat--eq" : (lat % 30 === 0 ? "wlp-map-grat" : "wlp-map-grat--sub");
      gratGroup.appendChild(el("line", { x1: Math.max(0, camera.vx - 2), y1: y, x2: Math.min(360, camera.vx + camera.vw + 2), y2: y, class: cls }));
    }
  }

  function renderCityReferenceMarkers() {
    if (camera.zoom < 2.2) {
      if (lastCityRenderKey !== "none") {
        citiesGroup.textContent = "";
        lastCityRenderKey = "none";
      }
      return;
    }

    const padX = camera.vw * 0.08;
    const padY = camera.vh * 0.08;
    const minX = camera.vx - padX;
    const maxX = camera.vx + camera.vw + padX;
    const minY = camera.vy - padY;
    const maxY = camera.vy + camera.vh + padY;
    const key = `${camera.zoom.toFixed(1)}|${Math.round(minX)}|${Math.round(minY)}|${Math.round(maxX)}|${Math.round(maxY)}`;
    if (key === lastCityRenderKey) return;
    lastCityRenderKey = key;

    citiesGroup.textContent = "";
    const invZ = 1 / camera.zoom;
    const dotR = Math.max(0.08, Math.min(1.1, 1.35 * invZ));
    const fontSize = Math.max(0.32, Math.min(3.8, 5.2 * invZ));
    const minSep = Math.max(0.5, 18 * invZ);
    const placed = [];

    for (const c of WORLD_CITIES) {
      const x = c.lonDeg + 180;
      const y = 90 - c.latDeg;
      if (x < minX || x > maxX || y < minY || y > maxY) continue;
      const tooClose = placed.some((p) => Math.hypot(p.x - x, p.y - y) < minSep);
      if (tooClose) continue;
      placed.push({ x, y });

      citiesGroup.appendChild(el("circle", {
        cx: x.toFixed(3),
        cy: y.toFixed(3),
        r: dotR.toFixed(3),
        class: "wlp-map-city-dot",
      }));
      const txt = el("text", {
        x: (x + dotR * 1.9).toFixed(3),
        y: (y + fontSize * 0.32).toFixed(3),
        "font-size": fontSize.toFixed(3),
        class: "wlp-map-city-label",
      });
      txt.textContent = c.name;
      citiesGroup.appendChild(txt);
      if (placed.length >= 26) break;
    }
  }

  function updatePinTransform() {
    if (!pinCoords) return;
    const pinScale = Math.max(0.04, Math.min(1, 1 / camera.zoom));
    pinGroup.setAttribute(
      "transform",
      `translate(${pinCoords.x.toFixed(4)}, ${pinCoords.y.toFixed(4)}) scale(${pinScale.toFixed(4)})`
    );
  }

  function applyCamera(nextCam) {
    camera = clampMapCamera(nextCam.cx, nextCam.cy, nextCam.zoom);
    svg.setAttribute(
      "viewBox",
      `${camera.vx.toFixed(4)} ${camera.vy.toFixed(4)} ${camera.vw.toFixed(4)} ${camera.vh.toFixed(4)}`
    );
    stateGuideGroup.setAttribute("visibility", camera.zoom >= 2.0 ? "visible" : "hidden");
    renderGraticule();
    renderCityReferenceMarkers();
    updatePinTransform();

    const zLabel = camera.zoom >= 9.95
      ? `${Math.round(camera.zoom)}\u00d7`
      : (camera.zoom > 1.05 ? `${camera.zoom.toFixed(1)}\u00d7` : "1\u00d7");
    zoomResetBtn.textContent = zLabel;
    zoomOutBtn.disabled = camera.zoom <= MAP_ZOOM_MIN + 0.01;
    zoomInBtn.disabled = camera.zoom >= MAP_ZOOM_MAX - 0.01;
  }

  function clientToSvgPoint(clientX, clientY) {
    const cx = toFiniteNumberOrNull(clientX);
    const cy = toFiniteNumberOrNull(clientY);
    if (cx === null || cy === null) return null;

    if (typeof svg.createSVGPoint === "function" && typeof svg.getScreenCTM === "function") {
      try {
        const ctm = svg.getScreenCTM();
        if (ctm) {
          const pt = svg.createSVGPoint();
          pt.x = cx;
          pt.y = cy;
          const localPt = pt.matrixTransform(ctm.inverse());
          const sx = toFiniteNumberOrNull(localPt?.x);
          const sy = toFiniteNumberOrNull(localPt?.y);
          if (sx !== null && sy !== null) {
            return {
              x: Math.max(0, Math.min(360, sx)),
              y: Math.max(0, Math.min(180, sy)),
              fx: camera.vw > 0 ? (sx - camera.vx) / camera.vw : 0.5,
              fy: camera.vh > 0 ? (sy - camera.vy) / camera.vh : 0.5,
            };
          }
        }
      } catch {
        // Fall through to getBoundingClientRect
      }
    }

    const rect = svg.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    const fx = (cx - rect.left) / rect.width;
    const fy = (cy - rect.top) / rect.height;
    return {
      x: Math.max(0, Math.min(360, camera.vx + fx * camera.vw)),
      y: Math.max(0, Math.min(180, camera.vy + fy * camera.vh)),
      fx,
      fy,
    };
  }

  function zoomAroundPoint(targetZoom, anchorSvgX = camera.cx, anchorSvgY = camera.cy) {
    const nextZ = Math.max(MAP_ZOOM_MIN, Math.min(MAP_ZOOM_MAX, targetZoom));
    const ratio = camera.zoom / nextZ;
    const nextCx = anchorSvgX + (camera.cx - anchorSvgX) * ratio;
    const nextCy = anchorSvgY + (camera.cy - anchorSvgY) * ratio;
    applyCamera({ cx: nextCx, cy: nextCy, zoom: nextZ });
  }

  function setPin(loc, { autoZoom = false } = {}) {
    const lat = toFiniteNumberOrNull(loc?.latDeg ?? loc?.latitude);
    const lon = toFiniteNumberOrNull(loc?.lonDeg ?? loc?.longitude);
    if (lat === null || lon === null) {
      pinCoords = null;
      pinGroup.setAttribute("visibility", "hidden");
      captionPlace.textContent = "Pinch or zoom, then tap to pin";
      return;
    }
    const clampedLat = Math.max(-89.5, Math.min(89.5, lat));
    const clampedLon = Math.max(-180, Math.min(180, lon));
    const x = clampedLon + 180;
    const y = 90 - clampedLat;
    pinCoords = { x, y };
    pinGroup.setAttribute("visibility", "visible");
    if (autoZoom) {
      applyCamera({ cx: x, cy: y, zoom: Math.max(camera.zoom, 10) });
    } else {
      updatePinTransform();
    }
    const coordsText = formatCoordPair(clampedLat, clampedLon);
    const labelText = String(loc?.label || loc?.name || "").trim();
    captionPlace.textContent = labelText && !labelText.includes("\u00b0")
      ? `${labelText} \u00b7 ${coordsText}`
      : (labelText || coordsText);
  }

  function selectMapPoint(svgX, svgY, timeStrOverride = null) {
    const clampedX = Math.max(0, Math.min(360, svgX));
    const clampedY = Math.max(0, Math.min(180, svgY));
    const lonDeg = Number((clampedX - 180).toFixed(4));
    const latDeg = Number(Math.max(-89.5, Math.min(89.5, 90 - clampedY)).toFixed(4));
    const dateStr = typeof getDateStr === "function" ? getDateStr() : getLiveUtcIsoDateStr();
    const timeStr = timeStrOverride || (typeof getTimeStr === "function" ? getTimeStr() : "12:00:00") || "12:00:00";

    // When zoomed in, tighten snap radius so users can pinpoint exact small towns cleanly!
    const snapRadiusDeg = Math.max(0.08, 1.1 / camera.zoom);
    const snapped = findNearestKnownCity(latDeg, lonDeg, snapRadiusDeg);
    let profile;
    if (snapped) {
      profile = buildLocationProfile(snapped, dateStr, timeStr);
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
        dateStr,
        timeStr
      );
    }

    setPin(profile, { autoZoom: false });
    if (typeof onSelect === "function") onSelect(profile);

    // If not snapped to a known offline city, reverse-geocode asynchronously for the real town name!
    if (!snapped) {
      if (activeReverseAbort) {
        try { activeReverseAbort.abort(); } catch {}
      }
      activeReverseAbort = typeof AbortController === "function" ? new AbortController() : null;
      const signal = activeReverseAbort ? activeReverseAbort.signal : undefined;
      captionPlace.textContent = `${formatCoordPair(latDeg, lonDeg)} \u00b7 Finding town\u2026`;
      reverseGeocodeLocation(latDeg, lonDeg, { dateStr, timeStr, signal }).then((resolved) => {
        if (signal?.aborted) return;
        if (!resolved) {
          setPin(profile, { autoZoom: false });
          return;
        }
        setPin(resolved, { autoZoom: false });
        if (typeof onSelect === "function") onSelect(resolved);
      });
    }
  }

  // Zoom button controls
  zoomInBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const anchorX = pinCoords ? pinCoords.x : camera.cx;
    const anchorY = pinCoords ? pinCoords.y : camera.cy;
    zoomAroundPoint(camera.zoom * 1.8, anchorX, anchorY);
  });
  zoomOutBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    zoomAroundPoint(camera.zoom / 1.8, camera.cx, camera.cy);
  });
  zoomResetBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    applyCamera({ cx: 180, cy: 90, zoom: 1 });
  });

  // Mouse wheel zoom centered on cursor
  svg.addEventListener("wheel", (e) => {
    e.preventDefault();
    const pt = clientToSvgPoint(e.clientX, e.clientY);
    if (!pt) return;
    const factor = e.deltaY < 0 ? 1.32 : 1 / 1.32;
    zoomAroundPoint(camera.zoom * factor, pt.x, pt.y);
  }, { passive: false });

  // Double-click zoom in
  svg.addEventListener("dblclick", (e) => {
    e.preventDefault();
    const pt = clientToSvgPoint(e.clientX, e.clientY);
    if (!pt) return;
    zoomAroundPoint(camera.zoom * 2.2, pt.x, pt.y);
  });

  // Unified Pointer Events: 1-pointer drag pan + tap-to-pin + 2-finger pinch-to-zoom!
  const activePointers = new Map();
  let dragStartClient = null;
  let dragStartCamera = null;
  let pointerMoved = false;
  let pinchState = null;

  svg.addEventListener("pointerdown", (e) => {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === "mouse") return;
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { svg.setPointerCapture(e.pointerId); } catch {}

    if (activePointers.size === 1) {
      dragStartClient = { x: e.clientX, y: e.clientY };
      dragStartCamera = { ...camera };
      pointerMoved = false;
      pinchState = null;
      svg.classList.add("is-panning");
    } else if (activePointers.size === 2) {
      const pts = Array.from(activePointers.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      const svgMid = clientToSvgPoint(midX, midY);
      pinchState = {
        startDist: Math.max(12, dist),
        startZoom: camera.zoom,
        anchorSvgX: svgMid ? svgMid.x : camera.cx,
        anchorSvgY: svgMid ? svgMid.y : camera.cy,
        startMidX: midX,
        startMidY: midY,
      };
      pointerMoved = true;
    }
  });

  svg.addEventListener("pointermove", (e) => {
    if (!activePointers.has(e.pointerId)) return;
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointers.size === 2 && pinchState) {
      const pts = Array.from(activePointers.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      const nextZoom = Math.max(MAP_ZOOM_MIN, Math.min(MAP_ZOOM_MAX, pinchState.startZoom * (dist / pinchState.startDist)));
      const rect = svg.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const nextVw = 360 / nextZoom;
        const nextVh = 180 / nextZoom;
        const fx = (midX - rect.left) / rect.width;
        const fy = (midY - rect.top) / rect.height;
        const nextVx = pinchState.anchorSvgX - fx * nextVw;
        const nextVy = pinchState.anchorSvgY - fy * nextVh;
        applyCamera({ cx: nextVx + nextVw / 2, cy: nextVy + nextVh / 2, zoom: nextZoom });
      }
      pointerMoved = true;
      return;
    }

    if (activePointers.size === 1 && dragStartClient && dragStartCamera) {
      const dx = e.clientX - dragStartClient.x;
      const dy = e.clientY - dragStartClient.y;
      if (!pointerMoved && Math.hypot(dx, dy) >= 7) {
        pointerMoved = true;
      }
      if (pointerMoved) {
        const rect = svg.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const svgDx = (dx / rect.width) * dragStartCamera.vw;
          const svgDy = (dy / rect.height) * dragStartCamera.vh;
          applyCamera({
            cx: dragStartCamera.cx - svgDx,
            cy: dragStartCamera.cy - svgDy,
            zoom: dragStartCamera.zoom,
          });
        }
      }
    }
  });

  function handlePointerEnd(e, isCancel = false) {
    if (!activePointers.has(e.pointerId)) return;
    activePointers.delete(e.pointerId);
    try { svg.releasePointerCapture(e.pointerId); } catch {}

    if (activePointers.size === 0) {
      svg.classList.remove("is-panning");
      const wasTap = !isCancel && !pointerMoved && !pinchState;
      dragStartClient = null;
      dragStartCamera = null;
      pinchState = null;
      if (wasTap) {
        const pt = clientToSvgPoint(e.clientX, e.clientY);
        if (pt) selectMapPoint(pt.x, pt.y);
      }
    } else if (activePointers.size === 1) {
      // Transition smoothly from pinch back to 1-finger pan
      const remaining = Array.from(activePointers.values())[0];
      dragStartClient = { x: remaining.x, y: remaining.y };
      dragStartCamera = { ...camera };
      pinchState = null;
      pointerMoved = true;
    }
  }

  svg.addEventListener("pointerup", (e) => handlePointerEnd(e, false));
  svg.addEventListener("pointercancel", (e) => handlePointerEnd(e, true));

  applyCamera(camera);
  if (initialLocation) {
    setPin(initialLocation, { autoZoom: false });
  }

  return {
    root: wrap,
    svg,
    setPin,
    getCamera: () => ({ ...camera }),
    setZoom: (z, anchor) => {
      if (anchor && toFiniteNumberOrNull(anchor.latDeg) !== null && toFiniteNumberOrNull(anchor.lonDeg) !== null) {
        applyCamera({ cx: anchor.lonDeg + 180, cy: 90 - anchor.latDeg, zoom: z });
      } else {
        zoomAroundPoint(z);
      }
    },
    resetView: () => applyCamera({ cx: 180, cy: 90, zoom: 1 }),
  };
}

function resolveOfflineLocationFromLabel(label, dateStr, timeStr = "12:00:00") {
  const q = String(label || "").trim();
  if (!q) return null;
  const direct = parseDirectCoordinates(q);
  if (direct) return buildLocationProfile(direct, dateStr, timeStr);
  const normQ = normalizeLocationSearchText(q);
  if (!normQ) return null;
  const hits = searchOfflineCities(normQ, dateStr, timeStr);
  return hits.length > 0 ? hits[0] : null;
}

/**
 * Attach an interactive worldwide location autocomplete widget + zoomable engraved world atlas
 * to an `<input>` + results `<div>`.
 */
export function attachWorldLocationPicker({
  inputEl,
  resultsEl,
  getDateStr = () => getLiveUtcIsoDateStr(),
  getTimeStr = () => "12:00:00",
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
  let resultsPointerActive = false;
  let activeResultPointerId = null;
  let pointerDownTap = null;
  let pendingRenderArgs = null;
  let pendingFlushTimer = null;
  let lastPointerCommitAt = 0;

  let mapCue = null;

  function clearPendingRender() {
    pendingRenderArgs = null;
    if (pendingFlushTimer) {
      clearTimeout(pendingFlushTimer);
      pendingFlushTimer = null;
    }
  }

  function isSameResultList(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i += 1) {
      if (a[i]?.label !== b[i]?.label || a[i]?.latDeg !== b[i]?.latDeg || a[i]?.lonDeg !== b[i]?.lonDeg) {
        return false;
      }
    }
    return true;
  }

  function close() {
    clearPendingRender();
    resultsPointerActive = false;
    activeResultPointerId = null;
    pointerDownTap = null;
    resultsEl.hidden = true;
    resultsEl.textContent = "";
  }

  function commitLocation(loc, { autoZoomMap = true } = {}) {
    committedLabel = loc.label;
    inputEl.value = loc.label;
    mapCue?.setPin(loc, { autoZoom: autoZoomMap });
    close();
    if (typeof onSelect === "function") onSelect(loc);
  }

  if (showMapCue !== false && typeof document !== "undefined") {
    const startLoc = initialLocation || resolveOfflineLocationFromLabel(inputEl.value, getDateStr(), getTimeStr());
    mapCue = createWorldMapCue({
      getDateStr,
      getTimeStr,
      initialLocation: startLoc,
      onSelect: (loc) => {
        commitLocation(loc, { autoZoomMap: false });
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

  function renderSearching(queryText) {
    resultsEl.textContent = "";
    const row = document.createElement("div");
    row.className = "loc-result-empty";
    row.textContent = `Searching worldwide for \u201c${queryText}\u201d\u2026`;
    resultsEl.appendChild(row);
    resultsEl.hidden = false;
  }

  function flushPendingRender() {
    pendingFlushTimer = null;
    if (!pendingRenderArgs || resultsPointerActive || resultsEl.hidden) return;
    const [nextItems, nextQuery] = pendingRenderArgs;
    pendingRenderArgs = null;
    if (inputEl.value.trim() !== nextQuery) return;
    renderList(nextItems, nextQuery);
  }

  function renderList(items, queryForItems) {
    const nextItems = items || [];
    // Protect in-flight taps on `.loc-result-row`: never wipe DOM nodes while a pointer is active on the list!
    if (resultsPointerActive && !resultsEl.hidden) {
      pendingRenderArgs = [nextItems, queryForItems];
      return;
    }
    // Preserve matching rows in place when async online geocode returns the exact same list (zero flicker/tap-drop!)
    if (!resultsEl.hidden && lastQueryResolved === queryForItems && isSameResultList(lastResults, nextItems) && resultsEl.childElementCount > 0) {
      lastResults = nextItems;
      return;
    }
    clearPendingRender();
    lastResults = nextItems;
    lastQueryResolved = queryForItems;
    resultsEl.textContent = "";
    if (!lastResults.length) {
      const empty = document.createElement("div");
      empty.className = "loc-result-empty";
      empty.textContent = "No city match. Zoom & tap the map below or enter \"lat, lon\" (e.g. 44.37, -103.77).";
      resultsEl.appendChild(empty);
      resultsEl.hidden = false;
      return;
    }

    for (const loc of lastResults) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "loc-result-row";
      btn._wlpLoc = loc;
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

      // Use mousedown preventDefault (desktop blur guard) + touch-safe first-tap commit on pointerup/click!
      btn.addEventListener("mousedown", (e) => {
        e.preventDefault();
      });
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (typeof performance !== "undefined" && (performance.now() - lastPointerCommitAt) < 350) return;
        commitLocation(loc, { autoZoomMap: true });
      });
      resultsEl.appendChild(btn);
    }
    resultsEl.hidden = false;
  }

  resultsEl.addEventListener("pointerdown", (e) => {
    resultsPointerActive = true;
    activeResultPointerId = e.pointerId;
    const row = e.target?.closest?.(".loc-result-row");
    if (row && row._wlpLoc) {
      pointerDownTap = {
        loc: row._wlpLoc,
        x: e.clientX,
        y: e.clientY,
        pointerId: e.pointerId,
        pointerType: e.pointerType || "touch",
      };
    } else {
      pointerDownTap = null;
    }
  });

  if (typeof document !== "undefined") {
    const endResultsPointer = (e, cancelled) => {
      if (!resultsPointerActive) return;
      if (activeResultPointerId !== null && e.pointerId !== activeResultPointerId) return;
      resultsPointerActive = false;
      activeResultPointerId = null;
      const tap = pointerDownTap;
      pointerDownTap = null;

      if (!cancelled && tap && tap.pointerId === e.pointerId && tap.pointerType !== "mouse") {
        const dist = Math.hypot((e.clientX ?? tap.x) - tap.x, (e.clientY ?? tap.y) - tap.y);
        if (dist < 10) {
          lastPointerCommitAt = typeof performance !== "undefined" ? performance.now() : Date.now();
          commitLocation(tap.loc, { autoZoomMap: true });
          return;
        }
      }

      if (pendingRenderArgs && !pendingFlushTimer) {
        // Defer briefly so desktop `click` completes on the original button before any queued list refresh
        pendingFlushTimer = setTimeout(flushPendingRender, 90);
      }
    };
    document.addEventListener("pointerup", (e) => endResultsPointer(e, false));
    document.addEventListener("pointercancel", (e) => endResultsPointer(e, true));
  }

  async function runQuery(q) {
    if (activeAbort) {
      try { activeAbort.abort(); } catch {}
    }
    activeAbort = typeof AbortController === "function" ? new AbortController() : null;
    const signal = activeAbort ? activeAbort.signal : undefined;

    // Show immediate offline matches (or subtle searching indicator if 0 offline matches while online resolves)
    const normQ = normalizeLocationSearchText(q);
    const curDateStr = getDateStr();
    const curTimeStr = typeof getTimeStr === "function" ? (getTimeStr() || "12:00:00") : "12:00:00";
    const immediateOffline = normQ ? searchOfflineCities(normQ, curDateStr, curTimeStr) : [];
    if (immediateOffline.length > 0) {
      renderList(immediateOffline, q);
    } else if (q.length >= 2) {
      renderSearching(q);
    }

    const list = await searchWorldwideLocations(q, {
      dateStr: curDateStr,
      timeStr: curTimeStr,
      allowOnline: true,
      signal,
    });
    if (signal?.aborted) return [];
    if (inputEl.value.trim() !== q) return list;
    renderList(list, q);
    return list;
  }

  inputEl.addEventListener("focus", () => {
    if (inputEl.value.trim() && lastResults.length > 0 && lastQueryResolved === inputEl.value.trim()) {
      resultsEl.hidden = false;
    }
  });

  inputEl.addEventListener("input", () => {
    const val = inputEl.value.trim();
    clearTimeout(debounceTimer);
    if (activeAbort) {
      try { activeAbort.abort(); } catch {}
      activeAbort = null;
    }
    lastResults = [];
    lastQueryResolved = "";
    if (!val) {
      close();
      return;
    }
    debounceTimer = setTimeout(() => runQuery(val), 110);
  });

  inputEl.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      const q = inputEl.value.trim();
      if (!q) return;
      if (lastResults.length > 0 && lastQueryResolved === q) {
        commitLocation(lastResults[0], { autoZoomMap: true });
      } else {
        clearTimeout(debounceTimer);
        runQuery(q).then((list) => {
          if (list.length > 0) commitLocation(list[0], { autoZoomMap: true });
        });
      }
    } else if (e.key === "Escape") {
      inputEl.value = committedLabel;
      close();
      inputEl.blur();
    }
  });

  // Close results only on outside tap/click (NEVER wipe user's typed text on mobile scroll/blur!)
  if (typeof document !== "undefined") {
    document.addEventListener("pointerdown", (e) => {
      if (resultsEl.hidden) return;
      const target = e.target;
      if (target === inputEl || resultsEl.contains(target)) return;
      close();
    });
  }

  return {
    setValue(label, loc = null) {
      committedLabel = label || "";
      inputEl.value = committedLabel;
      if (mapCue) {
        const resolved = loc || resolveOfflineLocationFromLabel(committedLabel, getDateStr(), getTimeStr());
        mapCue.setPin(resolved, { autoZoom: false });
      }
    },
    setLocation(loc, opts = {}) {
      if (!loc) return;
      committedLabel = loc.label || "";
      inputEl.value = committedLabel;
      mapCue?.setPin(loc, opts);
    },
    close,
    mapCue,
  };
}
