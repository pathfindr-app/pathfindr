'use strict';
const { hash } = require('../prints/server/commerce.cjs');
const CatalogSSOT = require('../prints/catalog-ssot.js');
const StudioEditions = require('../prints/studio-editions.js');
const Tracking = require('../prints/server/tracking.cjs');
const TikTokRouter = require('../prints/server/tiktok-fulfillment-router.cjs');

const { getAllowedOrigins: getCanonicalAllowedOrigins, isOriginAllowed, normalizeOrigin } = require('./_cors.cjs');

// Lightweight per-process rate-limit fallback when Supabase RPC is unavailable (e.g. local/unit waitlist)
const waitlistFallbackRate = new Map();
function checkFallbackRate(key, limit = 10, windowMs = 60000) {
  const now = Date.now();
  const hits = (waitlistFallbackRate.get(key) || []).filter((t) => now - t < windowMs);
  if (hits.length >= limit) {
    waitlistFallbackRate.set(key, hits);
    return false;
  }
  hits.push(now);
  waitlistFallbackRate.set(key, hits);
  return true;
}

function getAllowedOrigins(settingsOrigin) {
  const set = getCanonicalAllowedOrigins(process.env);
  const norm = normalizeOrigin(settingsOrigin);
  if (norm) set.add(norm);
  return set;
}

function isAllowedOrigin(origin, allowedOrigins) {
  if (!origin) return true;
  const norm = normalizeOrigin(origin);
  if (norm && allowedOrigins && allowedOrigins.has(norm)) return true;
  return isOriginAllowed(origin, process.env);
}

function applyCorsHeaders(req, res, allowedOrigins) {
  const origin = req.headers?.origin;
  res.setHeader('Vary', 'Origin');
  if (origin && isAllowedOrigin(origin, allowedOrigins)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    return true;
  }
  return !origin;
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const send = (status, body) => { res.statusCode = status; res.end(body === undefined ? '' : JSON.stringify(body)); };
  const baseAllowedOrigins = getAllowedOrigins(null);
  const originAllowedPre = applyCorsHeaders(req, res, baseAllowedOrigins);

  if (req.method === 'OPTIONS') {
    if (!originAllowedPre) return send(403, { error: 'Origin not allowed.' });
    res.statusCode = 204;
    return res.end();
  }

  const urlObj = new URL(req.url, 'https://www.pathfindr.world');
  const actionParam = urlObj.searchParams.get('action');

  if (actionParam === 'forbidden') return send(404, { error: 'Not found.' });

  if (req.method === 'GET' && actionParam === 'availability') {
    let configured = false;
    try { require('../prints/server/commerce.cjs').environment(); configured = true; } catch {}
    const live = process.env.PRINTS_MODE === 'live';
    const physicalLive = configured && live && process.env.PRINTS_ALLOW_LIVE_ORDERS === 'true';
    return send(200, {
      available: configured && live,
      cities: configured && live ? (process.env.PRINTS_LIVE_CITIES || 'maui').split(',').map(s => s.trim()).filter(Boolean) : [],
      digital: configured && live && process.env.PRINTS_ALLOW_DIGITAL_ORDERS === 'true',
      physical: physicalLive,
      canvas: physicalLive && process.env.PRINTS_ALLOW_CANVAS_ORDERS === 'true',
      heavens: physicalLive,
      products: ['heavens_tarot', 'heavens_poster', 'heavens_tee', 'studio_relief'],
    });
  }

  if (req.method === 'GET' && actionParam === 'tiktok_catalog') {
    return send(200, TikTokRouter.buildTikTokShopCatalog());
  }

  if (req.method === 'GET' && actionParam === 'catalog') {
    let configured = false;
    try { require('../prints/server/commerce.cjs').environment(); configured = true; } catch {}
    const live = process.env.PRINTS_MODE === 'live';
    const physicalLive = configured && live && process.env.PRINTS_ALLOW_LIVE_ORDERS === 'true';
    return send(200, {
      ...CatalogSSOT.getPublicCatalog(),
      tiktokShop: TikTokRouter.buildTikTokShopCatalog(),
      availability: {
        available: configured && live,
        physical: physicalLive,
        heavens: physicalLive,
        products: ['heavens_tarot', 'heavens_poster', 'heavens_tee', 'studio_relief'],
      },
    });
  }

  if (req.method !== 'POST') return send(405, { error: 'Use POST.' });

  const address = String(req.headers?.['x-vercel-forwarded-for'] || req.headers?.['x-real-ip'] || req.headers?.['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();

  if (actionParam === 'waitlist') {
    if (!originAllowedPre) return send(403, { error: 'Open signup from Map of the Heavens.' });
    const rawLen = Number(req.headers?.['content-length'] || 0);
    if (Number.isFinite(rawLen) && rawLen > 4096) return send(413, { error: 'Payload too large.' });
    try {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
      const email = String(body?.email || '').trim().toLowerCase();
      const platform = ['ios', 'android', 'both'].includes(body?.platform) ? body.platform : 'ios';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 160) {
        return send(400, { error: 'Enter a valid email address.' });
      }

      // Enforce rate limit BEFORE storing waitlist entry (Supabase RPC when available, in-memory fallback otherwise)
      let dbClient = null;
      let rateChecked = false;
      try {
        const rt = require('../prints/server/runtime.cjs').runtime();
        dbClient = rt.db;
        const rate = await dbClient.rpc('reserve_print_request', {
          p_key: hash(`${process.env.PRINTS_STRIPE_WEBHOOK_SECRET}:waitlist:${address}`),
          p_action: 'status',
        });
        if (rate.error) throw Error('Rate limit unavailable');
        if (!rate.data) return send(429, { error: 'Too many requests. Please wait a minute and try again.' });
        rateChecked = true;
      } catch {
        // Fallback when runtime env/Supabase is not configured locally
      }
      if (!rateChecked && !checkFallbackRate(`waitlist:${address}`, 10, 60000)) {
        return send(429, { error: 'Too many requests. Please wait a minute and try again.' });
      }

      // Persist waitlist signup durably (Supabase `print_waitlist` table -> private storage fallback -> telemetry)
      let persisted = false;
      const record = {
        email,
        email_hash: hash(email),
        platform,
        source: 'heavens_pwa',
        created_at: new Date().toISOString(),
      };
      if (dbClient) {
        try {
          const tableRef = dbClient.from('print_waitlist');
          const row = {
            email: record.email,
            email_hash: record.email_hash,
            platform: record.platform,
            source: record.source,
            created_at: record.created_at,
          };
          const ins = typeof tableRef.upsert === 'function'
            ? await tableRef.upsert(row, { onConflict: 'email_hash' })
            : await tableRef.insert(row);
          if (!ins?.error || ins?.error?.code === '23505') persisted = true;
        } catch {}
        if (!persisted && dbClient.storage?.from) {
          try {
            const pathKey = `waitlist/${record.email_hash}.json`;
            const up = await dbClient.storage.from('print-artwork').upload(
              pathKey,
              Buffer.from(JSON.stringify(record)),
              { contentType: 'application/json', upsert: true }
            );
            if (!up?.error) persisted = true;
          } catch {}
        }
      }
      try {
        await Tracking.recordServerEvent({
          eventName: 'heavens_native_waitlist',
          funnelStep: 'waitlist_signup',
          eventData: { platform, email_hash: record.email_hash.slice(0, 32), persisted, source: 'heavens_pwa' },
        });
      } catch {}
      if (!persisted) {
        return send(503, {
          ok: false,
          platform,
          persisted: false,
          error: 'Waitlist signup could not be saved right now. Please try again shortly.',
        });
      }
      return send(200, { ok: true, platform, persisted: true });
    } catch {
      return send(400, { error: 'Invalid waitlist request.' });
    }
  }

  try {
    const { settings, db, service } = require('../prints/server/runtime.cjs').runtime();
    const allowedOrigins = getAllowedOrigins(settings.origin);
    if (!applyCorsHeaders(req, res, allowedOrigins)) {
      return send(403, { error: 'Open checkout from Pathfindr Print Studio.' });
    }
    const action = new URL(req.url, settings.origin).searchParams.get('action');
    if (!['quote', 'checkout', 'status', 'download', 'session_status', 'verify_date_unlock'].includes(action)) return send(404, { error: 'Unknown print action.' });
    const maxBytes = action === 'checkout' ? 4500000 : 750000;
    if (Number(req.headers['content-length']) > maxBytes) return send(413, { error: 'Design file is too large.' });
    let body;
    try {
      body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    } catch {
      return send(400, { error: 'Invalid JSON request body.' });
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return send(400, { error: 'Invalid print request.' });
    }
    const bodyLen = JSON.stringify(body).length;
    const isHeavens = Boolean(body?.heavensProduct);
    const bodyLimit = isHeavens && action === 'checkout' ? 4500000 : 750000;
    if (bodyLen > bodyLimit) {
      return send(413, { error: 'Design file is too large.' });
    }
    const rateAction = ['download', 'session_status', 'verify_date_unlock'].includes(action) ? 'status' : action;
    const rate = await db.rpc('reserve_print_request', { p_key: hash(`${process.env.PRINTS_STRIPE_WEBHOOK_SECRET}:${address}`), p_action: rateAction });
    if (rate.error) throw Error('Print service is temporarily unavailable.');
    if (!rate.data) return send(429, { error: 'Too many requests. Please wait a minute and try again.' });
    const authContext = { authHeader: req.headers?.authorization || '' };
    if (action === 'quote') {
      if (isHeavens) {
        service.assertHeavensAvailable();
        return send(200, await service.heavensQuote(body, authContext));
      }
      if (!body.city && !body.studioEdition) {
        return send(400, { error: 'Specify a valid product, studio edition, or city.' });
      }
      service.assertAvailable(body.studioEdition ? (StudioEditions.get(body.studioEdition)?.city || body.city) : body.city, { studioEdition: Boolean(body.studioEdition) });
      return send(200, await service.quote(body.size, body.country, body.deliveryFormat, body.frameColor, body.coupon, body.paperType, body.edition, body.studioEdition, authContext));
    }
    if (action === 'session_status') {
      return send(200, await service.sessionStatus(body, authContext));
    }
    if (action === 'verify_date_unlock') {
      return send(200, await service.verifyCustomDateUnlock(body, authContext));
    }
    const result = action === 'checkout'
      ? await service.checkout(body, authContext)
      : action === 'status'
        ? await service.status(body, authContext)
        : await service[action](body);
    return send(200, result);
  } catch (e) {
    console.error('Print request failed:', e.message);
    return send(e.status || 502, { error: e.status ? e.message : 'The print service could not complete this request. Please try again. If you already paid, use your receipt to contact help@pathfindr.world.' });
  }
};
