'use strict';

/**
 * Map of the Heavens — Worldwide City Search & Reverse Geocoder
 * ==============================================================
 * Commercial-safe worldwide geocoder returning exact latitude, longitude,
 * administrative region, country, and IANA timezone for cities, towns, and
 * tiny communities worldwide (Open-Meteo primary + Photon/OSM fallback).
 *
 * Endpoints:
 *   - Forward search:  GET /api/heavens-geocode?q=Central+City,+South+Dakota
 *   - Reverse lookup:  GET /api/heavens-geocode?lat=44.3658&lon=-103.7724
 */

const CACHE_MAX_ENTRIES = 300;
const FETCH_TIMEOUT_MS = 4500;
const lruCache = new Map();

const US_STATE_ABBR = Object.freeze({
  al: 'alabama', ak: 'alaska', az: 'arizona', ar: 'arkansas', ca: 'california',
  co: 'colorado', ct: 'connecticut', de: 'delaware', dc: 'district of columbia',
  fl: 'florida', ga: 'georgia', hi: 'hawaii', id: 'idaho', il: 'illinois',
  in: 'indiana', ia: 'iowa', ks: 'kansas', ky: 'kentucky', la: 'louisiana',
  me: 'maine', md: 'maryland', ma: 'massachusetts', mi: 'michigan', mn: 'minnesota',
  ms: 'mississippi', mo: 'missouri', mt: 'montana', ne: 'nebraska', nv: 'nevada',
  nh: 'new hampshire', nj: 'new jersey', nm: 'new mexico', ny: 'new york',
  nc: 'north carolina', nd: 'north dakota', oh: 'ohio', ok: 'oklahoma', or: 'oregon',
  pa: 'pennsylvania', ri: 'rhode island', sc: 'south carolina', sd: 'south dakota',
  tn: 'tennessee', tx: 'texas', ut: 'utah', vt: 'vermont', va: 'virginia',
  wa: 'washington', wv: 'west virginia', wi: 'wisconsin', wy: 'wyoming',
  pr: 'puerto rico',
});

const CA_PROVINCE_ABBR = Object.freeze({
  ab: 'alberta', bc: 'british columbia', mb: 'manitoba', nb: 'new brunswick',
  nl: 'newfoundland and labrador', ns: 'nova scotia', nt: 'northwest territories',
  nu: 'nunavut', on: 'ontario', pe: 'prince edward island', qc: 'quebec',
  sk: 'saskatchewan', yt: 'yukon',
});

const AU_STATE_ABBR = Object.freeze({
  nsw: 'new south wales', vic: 'victoria', qld: 'queensland', wa: 'western australia',
  sa: 'south australia', tas: 'tasmania', act: 'australian capital territory',
  nt: 'northern territory',
});

// Full multi-word and single-word region/country tails that users type without commas
// (e.g. "Central City South Dakota", "Hana Hawaii", "St Johns Newfoundland", "Oaxaca Mexico")
const US_STATE_FULL_NAMES = Object.freeze(
  Array.from(new Set(Object.values(US_STATE_ABBR))).sort((a, b) => b.length - a.length)
);

const CA_PROVINCE_FULL_NAMES = Object.freeze(
  Array.from(new Set([
    ...Object.values(CA_PROVINCE_ABBR),
    'newfoundland',
  ])).sort((a, b) => b.length - a.length)
);

const COUNTRY_ALIASES = Object.freeze({
  usa: { name: 'united states', code: 'US' },
  us: { name: 'united states', code: 'US' },
  'united states': { name: 'united states', code: 'US' },
  'united states of america': { name: 'united states', code: 'US' },
  uk: { name: 'united kingdom', code: 'GB' },
  'united kingdom': { name: 'united kingdom', code: 'GB' },
  england: { name: 'england', code: 'GB' },
  scotland: { name: 'scotland', code: 'GB' },
  wales: { name: 'wales', code: 'GB' },
  canada: { name: 'canada', code: 'CA' },
  australia: { name: 'australia', code: 'AU' },
  mexico: { name: 'mexico', code: 'MX' },
  japan: { name: 'japan', code: 'JP' },
  france: { name: 'france', code: 'FR' },
  germany: { name: 'germany', code: 'DE' },
  italy: { name: 'italy', code: 'IT' },
  spain: { name: 'spain', code: 'ES' },
  brazil: { name: 'brazil', code: 'BR' },
  india: { name: 'india', code: 'IN' },
  china: { name: 'china', code: 'CN' },
  ireland: { name: 'ireland', code: 'IE' },
  'new zealand': { name: 'new zealand', code: 'NZ' },
  switzerland: { name: 'switzerland', code: 'CH' },
  netherlands: { name: 'netherlands', code: 'NL' },
  sweden: { name: 'sweden', code: 'SE' },
  norway: { name: 'norway', code: 'NO' },
  portugal: { name: 'portugal', code: 'PT' },
  greece: { name: 'greece', code: 'GR' },
  'south africa': { name: 'south africa', code: 'ZA' },
  'south korea': { name: 'south korea', code: 'KR' },
  philippines: { name: 'philippines', code: 'PH' },
  argentina: { name: 'argentina', code: 'AR' },
  colombia: { name: 'colombia', code: 'CO' },
  peru: { name: 'peru', code: 'PE' },
  chile: { name: 'chile', code: 'CL' },
  poland: { name: 'poland', code: 'PL' },
  austria: { name: 'austria', code: 'AT' },
  belgium: { name: 'belgium', code: 'BE' },
  denmark: { name: 'denmark', code: 'DK' },
  finland: { name: 'finland', code: 'FI' },
  iceland: { name: 'iceland', code: 'IS' },
  thailand: { name: 'thailand', code: 'TH' },
  indonesia: { name: 'indonesia', code: 'ID' },
  vietnam: { name: 'vietnam', code: 'VN' },
  taiwan: { name: 'taiwan', code: 'TW' },
  singapore: { name: 'singapore', code: 'SG' },
  turkey: { name: 'turkey', code: 'TR' },
  egypt: { name: 'egypt', code: 'EG' },
  morocco: { name: 'morocco', code: 'MA' },
});

const COUNTRY_NAMES_SORTED = Object.freeze(
  Object.keys(COUNTRY_ALIASES).sort((a, b) => b.length - a.length)
);

const SETTLEMENT_OSM_TYPES = new Set([
  'city', 'town', 'village', 'hamlet', 'locality', 'municipality',
  'suburb', 'borough', 'district', 'quarter', 'neighbourhood', 'county',
  'island', 'isolated_dwelling',
]);

function toFiniteCoordOrNull(value, maxAbs) {
  if (value === null || value === undefined || typeof value === 'boolean') return null;
  if (typeof value === 'object') return null;
  const raw = typeof value === 'string' ? value.trim() : value;
  if (raw === '') return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || Math.abs(n) > maxAbs) return null;
  return Object.is(n, -0) ? 0 : n;
}

function normalizeToken(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u02BB\u2018\u2019'`.,]/g, '')
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function cacheGet(key) {
  if (!lruCache.has(key)) return null;
  const val = lruCache.get(key);
  lruCache.delete(key);
  lruCache.set(key, val);
  return val;
}

function cacheSet(key, val) {
  // Never poison cache with empty/null results
  if (!val || (Array.isArray(val) && val.length === 0)) return;
  if (lruCache.has(key)) {
    lruCache.delete(key);
  } else if (lruCache.size >= CACHE_MAX_ENTRIES) {
    const oldestKey = lruCache.keys().next().value;
    if (oldestKey !== undefined) lruCache.delete(oldestKey);
  }
  lruCache.set(key, val);
}

function normalizeResults(rawList, limit = 8) {
  if (!Array.isArray(rawList)) return [];
  const out = [];
  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const latDeg = toFiniteCoordOrNull(item.latDeg ?? item.latitude, 90);
    const lonDeg = toFiniteCoordOrNull(item.lonDeg ?? item.longitude, 180);
    const name = String(item.name || '').trim();
    if (!name || latDeg === null || lonDeg === null) continue;
    const admin1 = String(item.admin1 || '').trim();
    const country = String(item.country || '').trim();
    const ianaTz = typeof (item.ianaTz || item.timezone) === 'string' && String(item.ianaTz || item.timezone).trim()
      ? String(item.ianaTz || item.timezone).trim()
      : null;

    const normName = normalizeToken(name);
    const normAdmin = normalizeToken(admin1);
    const isDuplicate = out.some((prev) => {
      const sameNameAdmin = normalizeToken(prev.name) === normName && normalizeToken(prev.admin1) === normAdmin;
      const closeCoords = Math.abs(prev.latDeg - latDeg) < 0.35 && Math.abs(prev.lonDeg - lonDeg) < 0.35;
      return (sameNameAdmin && closeCoords) || (Math.abs(prev.latDeg - latDeg) < 0.02 && Math.abs(prev.lonDeg - lonDeg) < 0.02);
    });
    if (isDuplicate) continue;

    out.push({
      name,
      admin1,
      country,
      latDeg,
      lonDeg,
      ianaTz,
    });
    if (out.length >= limit) break;
  }
  return out;
}

async function fetchJsonWithTimeout(url, timeoutMs = FETCH_TIMEOUT_MS) {
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const resp = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'Pathfindr-MapOfTheHeavens/1.0 (https://www.pathfindr.world)',
      },
      signal: controller ? controller.signal : undefined,
    });
    if (!resp.ok) return { ok: false, data: null };
    const data = await resp.json();
    return { ok: true, data };
  } catch (_) {
    return { ok: false, data: null };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function fetchOpenMeteo(nameQuery, { count = 50, countryCode = null } = {}) {
  const ccParam = countryCode ? `&countryCode=${encodeURIComponent(countryCode)}` : '';
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(nameQuery)}&count=${count}&language=en&format=json${ccParam}`;
  const res = await fetchJsonWithTimeout(url);
  if (!res.ok) return { ok: false, results: [] };
  return {
    ok: true,
    results: Array.isArray(res.data?.results) ? res.data.results : [],
  };
}

function photonFeatureToCandidate(feature) {
  if (!feature || typeof feature !== 'object') return null;
  const coords = feature?.geometry?.coordinates;
  if (!Array.isArray(coords) || coords.length < 2) return null;
  const lonDeg = toFiniteCoordOrNull(coords[0], 180);
  const latDeg = toFiniteCoordOrNull(coords[1], 90);
  if (latDeg === null || lonDeg === null) return null;

  const p = feature.properties || {};
  const osmType = String(p.type || p.osm_value || '').toLowerCase();
  const isSettlement = SETTLEMENT_OSM_TYPES.has(osmType) || String(p.osm_key || '').toLowerCase() === 'place';

  // For reverse-geocoded streets/houses, prefer p.city / p.town / p.village / p.locality / p.county
  const settlementName = String(
    p.city || p.town || p.village || p.locality || p.municipality || p.district || ''
  ).trim();
  const rawName = String(p.name || '').trim();
  const name = isSettlement
    ? (rawName || settlementName)
    : (settlementName || rawName || String(p.county || '').trim());
  if (!name) return null;

  const admin1 = String(p.state || p.county || '').trim();
  const country = String(p.country || '').trim();
  const country_code = String(p.countrycode || '').trim().toUpperCase();

  return {
    name,
    admin1,
    admin2: String(p.county || '').trim(),
    country,
    country_code,
    latDeg,
    lonDeg,
    ianaTz: null,
    _isSettlement: isSettlement,
    _osmType: osmType,
  };
}

async function fetchPhotonSearch(query, limit = 12) {
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=${limit}&lang=en`;
  const res = await fetchJsonWithTimeout(url);
  if (!res.ok) return { ok: false, results: [] };
  const features = Array.isArray(res.data?.features) ? res.data.features : [];
  const all = features.map(photonFeatureToCandidate).filter(Boolean);
  // Sort actual settlements (city/town/village/hamlet) ahead of roads/POIs
  const settlements = all.filter((c) => c._isSettlement);
  const others = all.filter((c) => !c._isSettlement);
  return { ok: true, results: [...settlements, ...others] };
}

/**
 * Great-circle spherical angular distance in degrees (exact Haversine with
 * cos(lat) foreshortening and ±180° antimeridian wrap).
 */
function sphericalDistanceDeg(lat1, lon1, lat2, lon2) {
  const D2R = Math.PI / 180;
  const dLat = (lat2 - lat1) * D2R;
  let dLonDeg = lon2 - lon1;
  if (dLonDeg > 180) dLonDeg -= 360;
  if (dLonDeg < -180) dLonDeg += 360;
  const dLon = dLonDeg * D2R;
  const sinHalfLat = Math.sin(dLat * 0.5);
  const sinHalfLon = Math.sin(dLon * 0.5);
  const a =
    sinHalfLat * sinHalfLat +
    Math.cos(lat1 * D2R) * Math.cos(lat2 * D2R) * sinHalfLon * sinHalfLon;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  return c * (180 / Math.PI);
}

let cachedWorldCitiesPromise = null;
async function loadWorldCities() {
  if (!cachedWorldCitiesPromise) {
    cachedWorldCitiesPromise = import('../heavens/src/data/world-cities.js')
      .then((mod) => (Array.isArray(mod?.WORLD_CITIES) ? mod.WORLD_CITIES : []))
      .catch(() => []);
  }
  return cachedWorldCitiesPromise;
}

async function findNearestWorldCityTz(latDeg, lonDeg, { maxDistDeg = 2.5, country = '', admin1 = '' } = {}) {
  const cities = await loadWorldCities();
  if (!cities.length) return null;
  const normCountry = normalizeToken(country);
  const normAdmin = normalizeToken(admin1);

  let bestAny = null;
  let bestAnyDist = Infinity;
  let bestSameRegion = null;
  let bestSameRegionDist = Infinity;

  for (const city of cities) {
    if (!city || !city.ianaTz) continue;
    const cLat = toFiniteCoordOrNull(city.latDeg, 90);
    const cLon = toFiniteCoordOrNull(city.lonDeg, 180);
    if (cLat === null || cLon === null) continue;
    const d = sphericalDistanceDeg(latDeg, lonDeg, cLat, cLon);
    if (d < bestAnyDist) {
      bestAnyDist = d;
      bestAny = city.ianaTz;
    }
    const countryMatches = normCountry && normalizeToken(city.country) === normCountry;
    const adminMatches = normAdmin && normalizeToken(city.admin1).includes(normAdmin);
    if ((countryMatches || adminMatches) && d < bestSameRegionDist) {
      bestSameRegionDist = d;
      bestSameRegion = city.ianaTz;
    }
  }

  if (bestSameRegion && bestSameRegionDist <= Math.max(maxDistDeg, 3.5)) {
    return bestSameRegion;
  }
  return bestAnyDist <= maxDistDeg ? bestAny : null;
}

async function resolveTimezoneViaOpenMeteoCoords(latDeg, lonDeg) {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(latDeg.toFixed(4))}` +
    `&longitude=${encodeURIComponent(lonDeg.toFixed(4))}&timezone=auto&forecast_days=1`;
  const res = await fetchJsonWithTimeout(url, 3200);
  if (!res.ok || !res.data) return null;
  const tz = typeof res.data.timezone === 'string' ? res.data.timezone.trim() : '';
  if (!tz) return null;
  // Open-Meteo returns "GMT" over deep ocean; avoid returning GMT for non-prime-meridian land points
  if ((tz === 'GMT' || tz === 'UTC') && Math.abs(lonDeg) > 15) return null;
  return tz;
}

async function pickClosestOpenMeteoTz(queryName, latDeg, lonDeg, { countryCode = null, maxDistDeg = 1.5 } = {}) {
  if (!queryName) return null;
  const om = await fetchOpenMeteo(queryName, { count: 25, countryCode });
  if (!om.ok || !om.results.length) return null;
  let best = null;
  let bestDist = Infinity;
  for (const item of om.results) {
    const iLat = toFiniteCoordOrNull(item.latitude, 90);
    const iLon = toFiniteCoordOrNull(item.longitude, 180);
    const tz = typeof item.timezone === 'string' && item.timezone.trim() ? item.timezone.trim() : null;
    if (iLat === null || iLon === null || !tz) continue;
    const d = sphericalDistanceDeg(latDeg, lonDeg, iLat, iLon);
    if (d < bestDist) {
      bestDist = d;
      best = tz;
    }
  }
  return bestDist <= maxDistDeg ? best : null;
}

async function resolveTimezoneViaOpenMeteo(
  name,
  latDeg,
  lonDeg,
  countryCode = null,
  { admin1 = '', admin2 = '', country = '' } = {}
) {
  if (latDeg === null || lonDeg === null) return null;
  try {
    // 1. Primary: Open-Meteo place-name search using cos(lat)-corrected spherical distance across all hits
    if (name) {
      const byName = await pickClosestOpenMeteoTz(name, latDeg, lonDeg, { countryCode, maxDistDeg: 1.5 });
      if (byName) return byName;
    }
    // 2. Secondary: Open-Meteo lookup by county/admin2 or state/admin1 for tiny rural hamlets
    const regionFallback = (admin2 && normalizeToken(admin2) !== normalizeToken(name) ? admin2 : '') ||
      (admin1 && normalizeToken(admin1) !== normalizeToken(name) ? admin1 : '');
    if (regionFallback) {
      const byRegion = await pickClosestOpenMeteoTz(regionFallback, latDeg, lonDeg, {
        countryCode,
        maxDistDeg: 2.2,
      });
      if (byRegion) return byRegion;
    }
    // 3. Tertiary: Open-Meteo coordinate-based polygon timezone lookup
    const byCoords = await resolveTimezoneViaOpenMeteoCoords(latDeg, lonDeg);
    if (byCoords) return byCoords;
    // 4. Quaternary: Offline nearest-city fallback from world-cities gazetteer
    return await findNearestWorldCityTz(latDeg, lonDeg, { maxDistDeg: 2.5, country, admin1 });
  } catch (_) {
    try {
      return await findNearestWorldCityTz(latDeg, lonDeg, { maxDistDeg: 2.5, country, admin1 });
    } catch (__) {
      return null;
    }
  }
}

function expandQualifierToken(rawPart) {
  const norm = normalizeToken(rawPart);
  if (!norm) return { qual: '', countryCode: null };
  if (Object.prototype.hasOwnProperty.call(US_STATE_ABBR, norm)) {
    return { qual: US_STATE_ABBR[norm], countryCode: 'US' };
  }
  if (Object.prototype.hasOwnProperty.call(CA_PROVINCE_ABBR, norm)) {
    return { qual: CA_PROVINCE_ABBR[norm], countryCode: 'CA' };
  }
  if (Object.prototype.hasOwnProperty.call(AU_STATE_ABBR, norm)) {
    return { qual: AU_STATE_ABBR[norm], countryCode: 'AU' };
  }
  if (Object.prototype.hasOwnProperty.call(COUNTRY_ALIASES, norm)) {
    const c = COUNTRY_ALIASES[norm];
    return { qual: c.name, countryCode: c.code };
  }
  if (US_STATE_FULL_NAMES.includes(norm)) {
    return { qual: norm, countryCode: 'US' };
  }
  if (CA_PROVINCE_FULL_NAMES.includes(norm)) {
    return { qual: norm, countryCode: 'CA' };
  }
  return { qual: norm, countryCode: null };
}

function splitCityAndQualifier(q) {
  // 1. Comma-separated: "City, State" / "City, State, Country"
  const commaParts = q.split(',').map((p) => p.trim()).filter(Boolean);
  if (commaParts.length >= 2) {
    let countryCode = null;
    const qualifiers = [];
    for (const part of commaParts.slice(1)) {
      const exp = expandQualifierToken(part);
      if (exp.qual) qualifiers.push(exp.qual);
      if (exp.countryCode && !countryCode) countryCode = exp.countryCode;
    }
    return {
      cityToken: commaParts[0],
      qualifiers,
      countryCode,
    };
  }

  // 2. Space-separated without comma:
  //    - Trailing full US state name (e.g. "Central City South Dakota", "Hana Hawaii")
  //    - Trailing Canadian province name (e.g. "St Johns Newfoundland")
  //    - Trailing country name (e.g. "Oaxaca Mexico", "Zermatt Switzerland")
  //    - Trailing 2-3 letter US/CA/AU state abbreviation (e.g. "Central City SD", "Toronto ON")
  const normFull = normalizeToken(q);
  const spaceParts = normFull.split(' ').filter(Boolean);
  if (spaceParts.length < 2) return null;

  const tryTrailingPhraseList = (phrases, countryCode) => {
    for (const phrase of phrases) {
      if (normFull.endsWith(` ${phrase}`) && normFull.length > phrase.length + 2) {
        const cityToken = normFull.slice(0, normFull.length - phrase.length).trim();
        if (cityToken.length >= 2) {
          return { cityToken, qualifiers: [phrase], countryCode };
        }
      }
    }
    return null;
  };

  const usFullMatch = tryTrailingPhraseList(US_STATE_FULL_NAMES, 'US');
  if (usFullMatch) return usFullMatch;

  const caFullMatch = tryTrailingPhraseList(CA_PROVINCE_FULL_NAMES, 'CA');
  if (caFullMatch) return caFullMatch;

  // Check trailing country alias (only when city token remains >= 2 chars)
  for (const alias of COUNTRY_NAMES_SORTED) {
    if (normFull.endsWith(` ${alias}`) && normFull.length > alias.length + 2) {
      const cityToken = normFull.slice(0, normFull.length - alias.length).trim();
      if (cityToken.length >= 2) {
        const c = COUNTRY_ALIASES[alias];
        return { cityToken, qualifiers: [c.name], countryCode: c.code };
      }
    }
  }

  // Check trailing 2-3 letter state/province abbreviation
  const lastTok = spaceParts[spaceParts.length - 1];
  const prefix = spaceParts.slice(0, -1).join(' ');
  if (prefix.length >= 2) {
    if (Object.prototype.hasOwnProperty.call(US_STATE_ABBR, lastTok)) {
      return { cityToken: prefix, qualifiers: [US_STATE_ABBR[lastTok]], countryCode: 'US' };
    }
    if (Object.prototype.hasOwnProperty.call(CA_PROVINCE_ABBR, lastTok)) {
      return { cityToken: prefix, qualifiers: [CA_PROVINCE_ABBR[lastTok]], countryCode: 'CA' };
    }
    if (Object.prototype.hasOwnProperty.call(AU_STATE_ABBR, lastTok)) {
      return { cityToken: prefix, qualifiers: [AU_STATE_ABBR[lastTok]], countryCode: 'AU' };
    }
  }

  return null;
}

function filterByQualifiers(rawResults, qualifiers) {
  if (!qualifiers || !qualifiers.length) return rawResults;
  return rawResults.filter((item) => {
    const haystack = normalizeToken(
      `${item.admin1 || ''} ${item.admin2 || ''} ${item.country || ''} ${item.country_code || ''}`
    );
    return qualifiers.every((qual) => haystack.includes(qual));
  });
}

function isPopulatedPlaceCandidate(item) {
  if (item._isSettlement === true) return true;
  const fc = String(item.feature_code || '').toUpperCase();
  if (!fc) return true;
  return fc.startsWith('PPL') || fc === 'ADM2' || fc === 'ADM3' || fc === 'ADM4' || fc === 'ISL';
}

function rankCandidates(candidates, cityTokenNorm) {
  if (!cityTokenNorm) return candidates;
  return [...candidates].sort((a, b) => {
    const popPlaceA = isPopulatedPlaceCandidate(a) ? 0 : 1;
    const popPlaceB = isPopulatedPlaceCandidate(b) ? 0 : 1;
    if (popPlaceA !== popPlaceB) return popPlaceA - popPlaceB;
    const na = normalizeToken(a.name);
    const nb = normalizeToken(b.name);
    const sa = na === cityTokenNorm ? 0 : (na.startsWith(cityTokenNorm) ? 1 : 2);
    const sb = nb === cityTokenNorm ? 0 : (nb.startsWith(cityTokenNorm) ? 1 : 2);
    if (sa !== sb) return sa - sb;
    const pa = Number(a.population) || 0;
    const pb = Number(b.population) || 0;
    return pb - pa;
  });
}

function extractParams(req) {
  const out = { q: '', lat: '', lon: '' };
  if (req?.query && typeof req.query === 'object') {
    if (typeof req.query.q === 'string') out.q = req.query.q;
    if (req.query.lat !== undefined) out.lat = String(req.query.lat);
    if (req.query.lon !== undefined) out.lon = String(req.query.lon);
    if (out.q || (out.lat && out.lon)) return out;
  }
  try {
    const u = new URL(req?.url || '/', 'http://localhost');
    out.q = u.searchParams.get('q') || '';
    out.lat = u.searchParams.get('lat') || '';
    out.lon = u.searchParams.get('lon') || '';
  } catch (_) {
    // ignore
  }
  return out;
}

async function handleReverseGeocode(latDeg, lonDeg, res) {
  const cacheKey = `rev|${latDeg.toFixed(3)}|${lonDeg.toFixed(3)}`;
  const cached = cacheGet(cacheKey);
  if (cached) {
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.statusCode = 200;
    res.end(JSON.stringify({ ok: true, result: cached }));
    return;
  }

  const url = `https://photon.komoot.io/reverse?lat=${encodeURIComponent(latDeg)}&lon=${encodeURIComponent(lonDeg)}&lang=en`;
  const rev = await fetchJsonWithTimeout(url);
  if (!rev.ok) {
    res.setHeader('Cache-Control', 'no-store');
    res.statusCode = 200;
    res.end(JSON.stringify({ ok: false, result: null }));
    return;
  }

  const features = Array.isArray(rev.data?.features) ? rev.data.features : [];
  const candidate = features.map(photonFeatureToCandidate).find(Boolean) || null;
  if (!candidate) {
    res.setHeader('Cache-Control', 'no-store');
    res.statusCode = 200;
    res.end(JSON.stringify({ ok: true, result: null }));
    return;
  }

  const ianaTz = await resolveTimezoneViaOpenMeteo(
    candidate.name,
    latDeg,
    lonDeg,
    candidate.country_code || null,
    { admin1: candidate.admin1, admin2: candidate.admin2, country: candidate.country }
  );

  const result = {
    name: candidate.name,
    admin1: candidate.admin1,
    country: candidate.country,
    latDeg,
    lonDeg,
    ianaTz,
  };
  cacheSet(cacheKey, result);
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.statusCode = 200;
  res.end(JSON.stringify({ ok: true, result }));
}

function applyGeocodeCors(req, res) {
  const origin = String(req?.headers?.origin || '').trim();
  res.setHeader('Vary', 'Origin');
  if (!origin) return;
  const allowed =
    origin === 'https://www.pathfindr.world' ||
    origin === 'https://pathfindr.world' ||
    origin === 'capacitor://localhost' ||
    origin === 'https://localhost' ||
    origin === 'http://localhost' ||
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin) ||
    /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin);
  if (allowed) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
  }
}

module.exports = async function handler(req, res) {
  applyGeocodeCors(req, res);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  const method = String(req?.method || 'GET').toUpperCase();
  if (method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }
  if (method !== 'GET' && method !== 'HEAD') {
    res.setHeader('Cache-Control', 'no-store');
    res.statusCode = 405;
    res.end(JSON.stringify({ ok: false, results: [], error: 'Method not allowed' }));
    return;
  }

  const params = extractParams(req);

  // Reverse geocoding mode: ?lat=...&lon=...
  if (params.lat !== '' && params.lon !== '') {
    const latDeg = toFiniteCoordOrNull(params.lat, 90);
    const lonDeg = toFiniteCoordOrNull(params.lon, 180);
    if (latDeg === null || lonDeg === null) {
      res.setHeader('Cache-Control', 'no-store');
      res.statusCode = 200;
      res.end(JSON.stringify({ ok: false, result: null }));
      return;
    }
    try {
      await handleReverseGeocode(latDeg, lonDeg, res);
    } catch (_) {
      res.setHeader('Cache-Control', 'no-store');
      res.statusCode = 200;
      res.end(JSON.stringify({ ok: false, result: null }));
    }
    return;
  }

  // Forward search mode: ?q=...
  const rawQuery = String(params.q || '').replace(/\s+/g, ' ').trim();
  if (rawQuery.length < 2 || rawQuery.length > 100) {
    res.setHeader('Cache-Control', 'no-store');
    res.statusCode = 200;
    res.end(JSON.stringify({ ok: false, results: [] }));
    return;
  }

  const cacheKey = `fwd|${normalizeToken(rawQuery)}`;
  const cached = cacheGet(cacheKey);
  if (cached && cached.length > 0) {
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.statusCode = 200;
    res.end(JSON.stringify({ ok: true, results: cached }));
    return;
  }

  try {
    const split = splitCityAndQualifier(rawQuery);
    let combined = [];

    // 1. If we parsed a city + region/country qualifier, query Open-Meteo directly with cityToken + high count (50)
    if (split && split.cityToken.length >= 2) {
      const omCity = await fetchOpenMeteo(split.cityToken, {
        count: 50,
        countryCode: split.countryCode,
      });
      if (omCity.ok && omCity.results.length > 0) {
        combined = filterByQualifiers(omCity.results, split.qualifiers);
      }
      // Also try exact rawQuery if qualifier filtering came up empty (e.g. "New York, New York" or multi-word locality)
      if (combined.length === 0) {
        const omRaw = await fetchOpenMeteo(rawQuery, { count: 25, countryCode: split.countryCode });
        if (omRaw.ok && omRaw.results.length > 0) {
          const filt = filterByQualifiers(omRaw.results, split.qualifiers);
          combined = filt.length > 0 ? filt : omRaw.results;
        }
      }
    } else {
      const omPrimary = await fetchOpenMeteo(rawQuery, { count: 30 });
      if (omPrimary.ok) {
        combined = omPrimary.results;
      }
    }

    // 2. Photon (OSM) fallback whenever Open-Meteo returns 0 matches (handles tiny hamlets, unincorporated places, alternate spellings)
    if (combined.length === 0) {
      const photon = await fetchPhotonSearch(rawQuery, 12);
      if (photon.ok && photon.results.length > 0) {
        let pList = photon.results;
        if (split && split.qualifiers.length > 0) {
          const filt = filterByQualifiers(pList, split.qualifiers);
          if (filt.length > 0) pList = filt;
        }
        // Enrich ALL returned Photon hits (up to 8) with exact IANA timezone via Open-Meteo + world-cities fallback
        const topHits = pList.slice(0, 8);
        await Promise.all(
          topHits.map(async (item) => {
            const tz = await resolveTimezoneViaOpenMeteo(
              item.name,
              item.latDeg,
              item.lonDeg,
              item.country_code || split?.countryCode || null,
              { admin1: item.admin1, admin2: item.admin2, country: item.country }
            );
            if (tz) item.ianaTz = tz;
          })
        );
        combined = topHits;
      }
    }

    const cityNorm = split ? normalizeToken(split.cityToken) : normalizeToken(rawQuery);
    const ranked = rankCandidates(combined, cityNorm);
    const results = normalizeResults(ranked, 8);

    if (results.length > 0) {
      cacheSet(cacheKey, results);
      res.setHeader('Cache-Control', 'public, max-age=86400');
    } else {
      res.setHeader('Cache-Control', 'no-store');
    }

    res.statusCode = 200;
    res.end(JSON.stringify({ ok: true, results }));
  } catch (_) {
    res.setHeader('Cache-Control', 'no-store');
    res.statusCode = 200;
    res.end(JSON.stringify({ ok: false, results: [] }));
  }
};

module.exports.sphericalDistanceDeg = sphericalDistanceDeg;
module.exports.resolveTimezoneViaOpenMeteo = resolveTimezoneViaOpenMeteo;
module.exports.findNearestWorldCityTz = findNearestWorldCityTz;
