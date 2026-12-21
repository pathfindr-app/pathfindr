'use strict';
const crypto = require('node:crypto');

const LEGACY_EVENTS = new Set([
  'click',
  'open',
  'page_view',
  'engagement',
  'scroll_depth',
  'start_custom_map',
  'started_personalization_guide',
  'completed_personalization_guide',
  'reached_checkout',
  'coupon_seen',
  'coupon_applied'
]);

const FUNNEL_STEPS = new Set([
  'site_landed',
  'site_engaged',
  'link_hub_viewed',
  'link_hub_clicked',
  'heavens_landed',
  'heavens_entered_sky',
  'heavens_birth_sky_opened',
  'heavens_theme_changed',
  'heavens_shop_clicked',
  'heavens_signin_started',
  'heavens_checkout_started',
  'viewed_product',
  'interacted_product',
  'configured_product',
  'viewed_quote',
  'started_checkout',
  'initiated_checkout',
  'embedded_stripe',
  'redirected_stripe',
  'checkout_cancelled',
  'waitlist_signup',
  'purchased'
]);

const SENSITIVE_PARAMS = new Set([
  'token',
  'access_token',
  'refresh_token',
  'key',
  'secret',
  'password',
  'auth',
  'signature',
  'email',
  'phone',
  'fbclid',
  'gclid',
  'ttclid',
  'msclkid',
  'rdt_cid'
]);

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const LONG_TOKEN_RE = /\b[a-f0-9]{32,}\b/gi;

function text(value, max = 100) {
  if (typeof value !== 'string') return null;
  const clean = value.trim();
  if (!clean || clean.length > max || !/^[a-zA-Z0-9_ .:@/+?=&%-]+$/.test(clean)) return null;
  return clean;
}

function safeId(value, max = 96) {
  if (typeof value !== 'string') return null;
  const clean = value.trim();
  if (!clean || clean.length > max || !/^[a-zA-Z0-9_.:-]+$/.test(clean)) return null;
  return clean;
}

function safeEventName(value) {
  if (typeof value !== 'string') return null;
  const clean = value.trim().toLowerCase();
  if (!/^[a-z][a-z0-9_]{1,63}$/.test(clean)) return null;
  return clean;
}

function safeString(value, max = 180) {
  if (typeof value !== 'string') return null;
  const clean = value
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(EMAIL_RE, '[redacted]')
    .replace(LONG_TOKEN_RE, '[redacted]')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return null;
  return clean.slice(0, max);
}

function sanitizePath(raw, max = 300) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed, 'https://www.pathfindr.world');
    const cleanParams = new URLSearchParams();
    for (const [k, v] of parsed.searchParams.entries()) {
      const lower = k.toLowerCase();
      if (SENSITIVE_PARAMS.has(lower)) continue;
      if (lower === 'code' && /auth-callback/i.test(parsed.pathname)) continue;
      const cleanVal = safeString(v, 80);
      if (cleanVal) cleanParams.set(k.slice(0, 40), cleanVal);
    }
    const qs = cleanParams.toString();
    return (parsed.pathname + (qs ? '?' + qs : '')).slice(0, max);
  } catch {
    return safeString(trimmed, max);
  }
}

function sanitizeData(input, depth = 0) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || depth > 2) return {};
  const out = {};
  let keys = 0;
  for (const [rawKey, val] of Object.entries(input)) {
    if (keys >= 32) break;
    const key = String(rawKey).trim().slice(0, 48);
    if (!/^[a-zA-Z0-9_.-]+$/.test(key)) continue;
    if (SENSITIVE_PARAMS.has(key.toLowerCase())) continue;
    if (val === null || val === undefined) continue;
    if (typeof val === 'boolean') {
      out[key] = val;
      keys++;
    } else if (typeof val === 'number' && Number.isFinite(val)) {
      out[key] = Math.round(val * 1000) / 1000;
      keys++;
    } else if (typeof val === 'string') {
      const cleaned = key === 'path' || key === 'href' || key === 'from_path' || key === 'landing_path'
        ? sanitizePath(val, 240)
        : safeString(val, 180);
      if (cleaned !== null) {
        out[key] = cleaned;
        keys++;
      }
    } else if (Array.isArray(val) && depth < 2) {
      const arr = val.slice(0, 12).map((item) => {
        if (typeof item === 'string') return safeString(item, 80);
        if (typeof item === 'number' && Number.isFinite(item)) return Math.round(item * 1000) / 1000;
        if (typeof item === 'boolean') return item;
        return null;
      }).filter((item) => item !== null);
      if (arr.length) {
        out[key] = arr;
        keys++;
      }
    } else if (typeof val === 'object' && depth < 2) {
      const nested = sanitizeData(val, depth + 1);
      if (Object.keys(nested).length) {
        out[key] = nested;
        keys++;
      }
    }
  }
  return out;
}

function hashIp(req) {
  const ip = String(req?.headers?.['x-forwarded-for'] || req?.socket?.remoteAddress || '').split(',')[0].trim();
  if (!ip || !process.env.PRINTS_STRIPE_WEBHOOK_SECRET) return null;
  return crypto.createHmac('sha256', process.env.PRINTS_STRIPE_WEBHOOK_SECRET).update(ip).digest('hex');
}

function requestContext(req, event) {
  // A total page-view counter does not need visitor-level identifiers.
  if (event === 'page_view') return { user_agent: null, referrer: null, ip_hash: null };
  return {
    user_agent: text(req?.headers?.['user-agent'], 500),
    referrer: text(req?.headers?.referer || req?.headers?.referrer, 500),
    ip_hash: hashIp(req)
  };
}

function sanitizeEvent(input = {}) {
  const event = text(input.event, 64);
  if (!LEGACY_EVENTS.has(event)) return null;
  const duration = Number(input.duration_ms);
  const scroll = Number(input.scroll_depth);
  return {
    event,
    campaign: text(input.campaign, 100),
    link: text(input.link, 100),
    cid: text(input.cid, 128),
    path: text(input.path, 300),
    coupon: text(input.coupon, 64)?.toUpperCase() || null,
    duration_ms: Number.isFinite(duration) && duration >= 0 && duration <= 1000 * 60 * 60 * 6 ? Math.round(duration) : null,
    scroll_depth: Number.isFinite(scroll) && scroll >= 0 && scroll <= 100 ? Math.round(scroll) : null,
    params: input.params && typeof input.params === 'object' ? sanitizeData(input.params) : {}
  };
}

function sanitizeTelemetryEvent(input = {}, fallbackSessionId = null, fallbackPlatform = 'web') {
  const event_name = safeEventName(input.event_name || input.event);
  if (!event_name) return null;
  const session_id = safeId(input.session_id || fallbackSessionId, 96);
  if (!session_id) return null;
  const platform = safeId(input.platform || fallbackPlatform, 32) || 'web';
  const app_version = safeId(input.app_version, 32) || 'telemetry-v1';
  const rawData = input.event_data && typeof input.event_data === 'object' ? input.event_data : {};
  const event_data = sanitizeData(rawData);
  const path = sanitizePath(input.path || rawData.path, 240);
  if (path && !event_data.path) event_data.path = path;
  const ts = typeof input.created_at === 'string' && !Number.isNaN(Date.parse(input.created_at))
    ? new Date(Math.min(Date.now() + 60000, Math.max(Date.now() - 86400000, Date.parse(input.created_at)))).toISOString()
    : new Date().toISOString();
  return {
    session_id,
    event_name,
    event_data,
    platform,
    app_version,
    created_at: ts
  };
}

function sanitizeSession(input = {}, req = null) {
  const id = safeId(input.session_id || input.id, 96);
  if (!id) return null;
  const duration = Number(input.total_duration_ms);
  const platform = safeId(input.platform, 32) || 'web';
  const app_version = safeId(input.app_version, 32) || 'telemetry-v1';
  const device_info = sanitizeData(input.device_info || {});
  if (req?.headers?.['x-vercel-ip-country'] && !device_info.country) {
    device_info.country = safeString(String(req.headers['x-vercel-ip-country']), 8);
  }
  if (req?.headers?.['x-vercel-ip-country-region'] && !device_info.region) {
    device_info.region = safeString(String(req.headers['x-vercel-ip-country-region']), 16);
  }
  const now = new Date().toISOString();
  const row = {
    id,
    platform,
    app_version,
    device_info,
    last_active_at: now
  };
  if (Number.isFinite(duration) && duration >= 0 && duration <= 1000 * 60 * 60 * 12) {
    row.total_duration_ms = Math.round(duration);
  }
  if (input.ended === true) {
    row.ended_at = now;
  }
  return row;
}

function sanitizeBatch(body = {}, req = null) {
  const session = body.session ? sanitizeSession(body.session, req) : null;
  const fallbackSessionId = session?.id || safeId(body.session_id, 96);
  const fallbackPlatform = session?.platform || safeId(body.platform, 32) || 'web';
  const rawEvents = Array.isArray(body.events) ? body.events.slice(0, 50) : [];
  const events = [];
  for (const item of rawEvents) {
    const clean = sanitizeTelemetryEvent(item, fallbackSessionId, fallbackPlatform);
    if (clean) events.push(clean);
  }
  const rawFunnels = Array.isArray(body.funnels) ? body.funnels.slice(0, 12) : [];
  const seenSteps = new Set();
  const funnels = [];
  for (const stepRaw of rawFunnels) {
    const step = typeof stepRaw === 'string' ? stepRaw.trim().toLowerCase() : '';
    if (fallbackSessionId && FUNNEL_STEPS.has(step) && !seenSteps.has(step)) {
      seenSteps.add(step);
      funnels.push({ session_id: fallbackSessionId, step });
    }
  }
  return { session, events, funnels };
}

async function supabaseInsert(table, rows, { env = process.env, fetcher = fetch, upsert = false, onConflict = '' } = {}) {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) return { skipped: true };
  if (!rows || (Array.isArray(rows) && rows.length === 0)) return { skipped: true };
  const base = env.SUPABASE_URL.replace(/\/+$/, '');
  const qs = upsert && onConflict ? `?on_conflict=${encodeURIComponent(onConflict)}` : '';
  const headers = {
    'Content-Type': 'application/json',
    apikey: env.SUPABASE_SERVICE_ROLE_KEY,
    Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
    Prefer: upsert ? 'resolution=merge-duplicates,return=minimal' : 'return=minimal'
  };
  const res = await fetcher(`${base}/rest/v1/${table}${qs}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(rows)
  });
  if (!res.ok) {
    const msg = await res.text().catch(() => '');
    throw new Error(`Supabase ${table} write failed (${res.status}): ${msg.slice(0, 200)}`);
  }
  return { recorded: true };
}

async function record(input, req, opts = {}) {
  const env = opts.env || process.env;
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) return { skipped: true };
  const payload = sanitizeEvent(input);
  if (!payload) return { skipped: true };
  await supabaseInsert('print_campaign_events', { ...payload, ...requestContext(req, payload.event) }, opts);
  return { recorded: true };
}

async function recordBatch(body, req, opts = {}) {
  const env = opts.env || process.env;
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) return { skipped: true };
  const { session, events, funnels } = sanitizeBatch(body, req);
  if (!session && !events.length && !funnels.length) return { skipped: true };
  const writes = [];
  if (session) {
    writes.push(supabaseInsert('analytics_sessions', [session], { ...opts, upsert: true, onConflict: 'id' }));
  }
  if (events.length) {
    writes.push(supabaseInsert('events', events, opts));
  }
  if (funnels.length) {
    writes.push(supabaseInsert('funnels', funnels, opts));
  }
  const results = await Promise.allSettled(writes);
  const failures = results.filter((r) => r.status === 'rejected').map((r) => r.reason?.message || String(r.reason));
  if (failures.length) {
    console.error('Telemetry batch partial failure:', failures.join(' | '));
  }
  return {
    recorded: failures.length < writes.length,
    counts: { session: session ? 1 : 0, events: events.length, funnels: funnels.length },
    failures
  };
}

async function recordServerEvent({ sessionId, visitorId, eventName, eventData = {}, platform = 'server_prints', funnelStep = null }, opts = {}) {
  const env = opts.env || process.env;
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) return { skipped: true };
  const sid = safeId(sessionId, 96) || `srv_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
  const cleanEvent = sanitizeTelemetryEvent({
    session_id: sid,
    event_name: eventName,
    platform,
    app_version: 'telemetry-v1',
    event_data: { ...(visitorId ? { visitor_id: safeId(visitorId, 96) } : {}), ...eventData }
  }, sid, platform);
  if (!cleanEvent) return { skipped: true };
  const writes = [supabaseInsert('events', [cleanEvent], opts)];
  if (funnelStep && FUNNEL_STEPS.has(funnelStep)) {
    writes.push(supabaseInsert('funnels', [{ session_id: sid, step: funnelStep }], opts));
  }
  const results = await Promise.allSettled(writes);
  const failures = results.filter((r) => r.status === 'rejected').map((r) => r.reason?.message || String(r.reason));
  if (failures.length) console.error('Server telemetry write failed:', failures.join(' | '));
  return { recorded: failures.length < writes.length, failures };
}

module.exports = {
  record,
  recordBatch,
  recordServerEvent,
  sanitizeEvent,
  sanitizeTelemetryEvent,
  sanitizeSession,
  sanitizeBatch,
  sanitizePath,
  FUNNEL_STEPS
};
