const zlib = require('zlib');
const { db, pro } = require('../server/game/database.cjs');

const USER_AGENT = 'Pathfindr/1.0 (https://www.pathfindr.world; help@pathfindr.world)';
const OVERPASS_MIRRORS = [
  'https://overpass.private.coffee/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass-api.de/api/interpreter',
];
const GEOCODE_CACHE_MS = 86400000 * 30;
const MAP_CACHE_MS = 86400000 * 7;
const MAP_CACHE_MAX_BYTES = 4000000;
const MAP_RAW_MAX_CHARS = 18000000;
const MAP_GZIP_MAX_BYTES = 4000000;

async function readCache(key, maxAgeMs) {
  try {
    const since = new Date(Date.now() - maxAgeMs).toISOString();
    const { data, error } = await db()
      .from('custom_place_cache')
      .select('result')
      .eq('key', key)
      .gte('created_at', since)
      .maybeSingle();
    if (error || !data) return null;
    return data.result || null;
  } catch {
    return null;
  }
}

async function writeCache(key, result) {
  try {
    await db()
      .from('custom_place_cache')
      .upsert({ key, result, created_at: new Date().toISOString() });
  } catch {
    // Cache write failures must never break live fetches.
  }
}

function sendGzipJson(res, obj) {
  const payload = zlib.gzipSync(JSON.stringify(obj));
  if (payload.length > MAP_GZIP_MAX_BYTES) {
    return res.status(422).json({
      error: 'This live map is too large. Choose a smaller place or a prepared map.',
    });
  }
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Encoding', 'gzip');
  return res.send(payload);
}

async function raceOverpassMirrors(query, timeoutMs = 20000) {
  const controllers = OVERPASS_MIRRORS.map(() => new AbortController());
  const flags = { busy: false, incomplete: false };

  const tasks = OVERPASS_MIRRORS.map((mirror, idx) =>
    (async () => {
      const timer = setTimeout(() => controllers[idx].abort(), timeoutMs);
      try {
        const r = await fetch(mirror, {
          method: 'POST',
          headers: { 'User-Agent': USER_AGENT },
          body: new URLSearchParams({ data: query }),
          signal: controllers[idx].signal,
        });
        if (!r.ok) {
          if ([429, 502, 503, 504].includes(r.status) || r.status >= 500) {
            flags.busy = true;
          }
          throw Error(`HTTP ${r.status}`);
        }
        const text = await r.text();
        if (text.length > MAP_RAW_MAX_CHARS) {
          throw Object.assign(
            Error('This live map is too large. Try a smaller nearby place.'),
            { status: 422 }
          );
        }
        let raw;
        try {
          raw = JSON.parse(text);
        } catch {
          flags.busy = true;
          throw Error('Invalid JSON');
        }
        if (!raw || raw.remark) {
          flags.busy = true;
          throw Error('Overpass busy remark');
        }
        if (!Array.isArray(raw.elements) || !raw.elements.some((e) => e.tags?.highway)) {
          flags.incomplete = true;
          throw Error('No highway elements');
        }
        // Abort remaining slower mirrors immediately
        controllers.forEach((c, i) => {
          if (i !== idx) {
            try { c.abort(); } catch {}
          }
        });
        return { raw, text, mirror };
      } catch (err) {
        if (err && err.name === 'AbortError') flags.busy = true;
        throw err;
      } finally {
        clearTimeout(timer);
      }
    })()
  );

  try {
    return await Promise.any(tasks);
  } catch {
    return { raw: null, text: null, busy: flags.busy, incomplete: flags.incomplete };
  }
}

function buildOverpassQuery(lat, lng, { radiusKm = 1.55, includeScenery = true } = {}) {
  const cosLat = Math.max(0.15, Math.cos((lat * Math.PI) / 180));
  const dLat = radiusKm / 111.32;
  const dLng = dLat / cosLat;
  const bbox = `${(lat - dLat).toFixed(5)},${(lng - dLng).toFixed(5)},${(lat + dLat).toFixed(5)},${(lng + dLng).toFixed(5)}`;
  const highways =
    'way["highway"~"^(motorway|motorway_link|trunk|trunk_link|primary|primary_link|secondary|secondary_link|tertiary|tertiary_link|residential|unclassified|living_street|pedestrian)$"]["access"!="private"]';
  const parts = [`${highways}(${bbox});`];
  if (includeScenery) {
    parts.push(
      `way["natural"="water"](${bbox});`,
      `way["leisure"~"^(park|garden)$"](${bbox});`,
      `node["place"](${bbox});`
    );
  }
  return `[out:json][timeout:16];(${parts.join('')});out geom;`;
}

module.exports = async (req, res) => {
  try {
    if (req.method === 'GET') {
      const q = String(req.query?.q || '')
        .replace(/[^\p{L}\p{N}\s'-]/gu, '')
        .trim()
        .slice(0, 80);
      if (q.length < 2) return res.json({ places: [] });
      const { data, error } = await db()
        .from('catalog_places')
        .select('id,name,country_code,lat,lng,kind,parent_id')
        .ilike('name', '%' + q + '%')
        .order('population', { ascending: false, nullsFirst: false })
        .limit(8);
      if (error) throw Error('Catalog search unavailable');
      res.setHeader('Cache-Control', 'public,s-maxage=300');
      return res.json({
        places: data.map((p) => ({ ...p, country: p.country_code, custom: true })),
      });
    }

    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
    const u = await pro(req);
    const body = req.body || {};
    const action = body.action;
    if (!['geocode', 'map'].includes(action)) {
      return res.status(400).json({ error: 'Unknown request' });
    }

    if (action === 'geocode') {
      const q = String(body.query || '').trim().slice(0, 100);
      if (q.length < 2) return res.status(400).json({ error: 'Enter a place name' });

      const cacheKey = 'geocode:' + q.toLowerCase();
      const cached = await readCache(cacheKey, GEOCODE_CACHE_MS);
      if (cached) return res.json(cached);

      const { data: permit, error: rateError } = await db().rpc('claim_custom_map_request', {
        p_user: u.id,
        p_geocode: true,
      });
      if (rateError || !permit) {
        return res.status(429).json({
          error: 'Custom map requests are busy. Try again shortly or choose a prepared map.',
          busy: true,
        });
      }

      const r = await fetch(
        (process.env.GAME_GEOCODER_URL || 'https://nominatim.openstreetmap.org/search') +
          '?format=jsonv2&limit=6&q=' +
          encodeURIComponent(q),
        { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(10000) }
      );
      if (!r.ok) {
        return res.status(503).json({
          busy: [429, 502, 503, 504].includes(r.status),
          error: 'The location search service is unavailable. Choose a prepared map or try again.',
        });
      }
      const rows = await r.json();
      const result = {
        places: rows.map((p) => ({
          name: p.display_name,
          lat: Number(p.lat),
          lng: Number(p.lon),
          id: 'osm:' + p.osm_type + ':' + p.osm_id,
          custom: true,
        })),
      };
      await writeCache(cacheKey, result);
      return res.json(result);
    }

    const lat = Number(body.lat);
    const lng = Number(body.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 85 || Math.abs(lng) > 180) {
      return res.status(400).json({ error: 'Invalid coordinates' });
    }

    const mapCacheKey = `map:${lat.toFixed(3)},${lng.toFixed(3)}`;
    const cachedMap = await readCache(mapCacheKey, MAP_CACHE_MS);
    if (cachedMap && cachedMap.raw) {
      return sendGzipJson(res, cachedMap);
    }

    const { data: permit, error: rateError } = await db().rpc('claim_custom_map_request', {
      p_user: u.id,
      p_geocode: false,
    });
    if (rateError || !permit) {
      return res.status(429).json({
        error: 'Custom map requests are busy. Try again shortly or choose a prepared map.',
        busy: true,
      });
    }

    // Primary fast query: roads + water + parks + place labels (no heavy building footprints so response stays ~400-700 KB)
    const qFast = buildOverpassQuery(lat, lng, { radiusKm: 1.55, includeScenery: true });
    let fetched = await raceOverpassMirrors(qFast, 18000);
    if (!fetched.raw) {
      // Ultra-fast roads-only fallback if Overpass is under heavy load
      const qRoadsOnly = buildOverpassQuery(lat, lng, { radiusKm: 1.25, includeScenery: false });
      fetched = await raceOverpassMirrors(qRoadsOnly, 15000);
    }
    if (!fetched.raw) {
      if (fetched.incomplete && !fetched.busy) {
        return res.status(503).json({
          busy: false,
          error: 'The live map response was incomplete. Choose a prepared map or try again.',
        });
      }
      return res.status(503).json({
        busy: !!fetched.busy,
        error:
          'OpenStreetMap’s Overpass service could not provide this map right now. Your current map is still available.',
      });
    }

    const wrapped = { raw: fetched.raw };
    if (Buffer.byteLength(fetched.text, 'utf8') <= MAP_CACHE_MAX_BYTES) {
      await writeCache(mapCacheKey, wrapped);
    }
    return sendGzipJson(res, wrapped);
  } catch (e) {
    res.status(e.status || 503).json({
      error: e.status
        ? e.message
        : 'Custom map loading is unavailable right now. Choose a prepared map or try again.',
      busy: e.name === 'TimeoutError',
    });
  }
};
