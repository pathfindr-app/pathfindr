'use strict';

/**
 * Map of the Heavens — Worldwide City Search Fallback (Open-Meteo Geocoding)
 * ==========================================================================
 * Commercial-safe worldwide geocoder returning exact latitude, longitude,
 * administrative region, country, and IANA timezone for towns & cities not
 * present in the bundled offline gazetteer.
 */

const CACHE_MAX_ENTRIES = 200;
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
  // Refresh LRU recency
  lruCache.delete(key);
  lruCache.set(key, val);
  return val;
}

function cacheSet(key, val) {
  if (lruCache.has(key)) {
    lruCache.delete(key);
  } else if (lruCache.size >= CACHE_MAX_ENTRIES) {
    const oldestKey = lruCache.keys().next().value;
    if (oldestKey !== undefined) lruCache.delete(oldestKey);
  }
  lruCache.set(key, val);
}

function normalizeResults(rawList) {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set();
  const out = [];
  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const latDeg = toFiniteCoordOrNull(item.latitude, 90);
    const lonDeg = toFiniteCoordOrNull(item.longitude, 180);
    const name = String(item.name || '').trim();
    if (!name || latDeg === null || lonDeg === null) continue;
    const admin1 = String(item.admin1 || '').trim();
    const country = String(item.country || '').trim();
    const ianaTz = typeof item.timezone === 'string' && item.timezone.trim()
      ? item.timezone.trim()
      : null;

    const dedupeKey = `${normalizeToken(name)}|${latDeg.toFixed(2)}|${lonDeg.toFixed(2)}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    out.push({
      name,
      admin1,
      country,
      latDeg,
      lonDeg,
      ianaTz,
    });
    if (out.length >= 8) break;
  }
  return out;
}

async function fetchOpenMeteo(nameQuery, count = 8) {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(nameQuery)}&count=${count}&language=en&format=json`;
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS) : null;
  try {
    const resp = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller ? controller.signal : undefined,
    });
    if (!resp.ok) {
      return { ok: false, results: [] };
    }
    const data = await resp.json();
    return {
      ok: true,
      results: Array.isArray(data?.results) ? data.results : [],
    };
  } catch (_) {
    return { ok: false, results: [] };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function splitCityAndQualifier(q) {
  // Handle "City, State" / "City, State, Country"
  const commaParts = q.split(',').map((p) => p.trim()).filter(Boolean);
  if (commaParts.length >= 2) {
    return {
      cityToken: commaParts[0],
      qualifiers: commaParts.slice(1).map((p) => {
        const norm = normalizeToken(p);
        return US_STATE_ABBR[norm] || norm;
      }).filter(Boolean),
    };
  }
  // Handle trailing 2-letter US state abbreviation without comma (e.g. "Iowa City IA")
  const spaceParts = q.split(/\s+/).filter(Boolean);
  if (spaceParts.length >= 2) {
    const lastNorm = normalizeToken(spaceParts[spaceParts.length - 1]);
    if (lastNorm.length === 2 && Object.prototype.hasOwnProperty.call(US_STATE_ABBR, lastNorm)) {
      return {
        cityToken: spaceParts.slice(0, -1).join(' '),
        qualifiers: [US_STATE_ABBR[lastNorm]],
      };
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

function extractQueryParam(req) {
  if (req?.query && typeof req.query.q === 'string') {
    return req.query.q;
  }
  try {
    const u = new URL(req?.url || '/', 'http://localhost');
    return u.searchParams.get('q') || '';
  } catch (_) {
    return '';
  }
}

module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  const method = String(req?.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    res.setHeader('Cache-Control', 'no-store');
    res.statusCode = 405;
    res.end(JSON.stringify({ ok: false, results: [], error: 'Method not allowed' }));
    return;
  }

  const rawQuery = extractQueryParam(req).replace(/\s+/g, ' ').trim();
  if (rawQuery.length < 2 || rawQuery.length > 100) {
    res.setHeader('Cache-Control', 'no-store');
    res.statusCode = 200;
    res.end(JSON.stringify({ ok: false, results: [] }));
    return;
  }

  const cacheKey = normalizeToken(rawQuery);
  const cached = cacheGet(cacheKey);
  if (cached) {
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.statusCode = 200;
    res.end(JSON.stringify({ ok: true, results: cached }));
    return;
  }

  try {
    const primary = await fetchOpenMeteo(rawQuery, 8);
    if (!primary.ok) {
      res.setHeader('Cache-Control', 'no-store');
      res.statusCode = 200;
      res.end(JSON.stringify({ ok: false, results: [] }));
      return;
    }

    let rawResults = primary.results;
    const split = splitCityAndQualifier(rawQuery);

    if (rawResults.length === 0 && split && split.cityToken.length >= 2) {
      const retry = await fetchOpenMeteo(split.cityToken, 12);
      if (!retry.ok) {
        res.setHeader('Cache-Control', 'no-store');
        res.statusCode = 200;
        res.end(JSON.stringify({ ok: false, results: [] }));
        return;
      }
      rawResults = filterByQualifiers(retry.results, split.qualifiers);
    } else if (rawResults.length > 0 && split) {
      const filteredPrimary = filterByQualifiers(rawResults, split.qualifiers);
      if (filteredPrimary.length > 0) {
        rawResults = filteredPrimary;
      } else if (split.cityToken.length >= 2) {
        const retry = await fetchOpenMeteo(split.cityToken, 12);
        if (!retry.ok) {
          res.setHeader('Cache-Control', 'no-store');
          res.statusCode = 200;
          res.end(JSON.stringify({ ok: false, results: [] }));
          return;
        }
        rawResults = filterByQualifiers(retry.results, split.qualifiers);
      } else {
        rawResults = [];
      }
    }

    const results = normalizeResults(rawResults);
    cacheSet(cacheKey, results);

    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.statusCode = 200;
    res.end(JSON.stringify({ ok: true, results }));
  } catch (_) {
    res.setHeader('Cache-Control', 'no-store');
    res.statusCode = 200;
    res.end(JSON.stringify({ ok: false, results: [] }));
  }
};
