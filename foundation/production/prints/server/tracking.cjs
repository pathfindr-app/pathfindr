'use strict';
const crypto = require('node:crypto');
const { createClient } = require('@supabase/supabase-js');

const EVENTS = new Set([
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

function text(value, max = 100) {
  if (typeof value !== 'string') return null;
  const clean = value.trim();
  if (!clean || clean.length > max || !/^[a-zA-Z0-9_ .:@/+?=&%-]+$/.test(clean)) return null;
  return clean;
}

function hashIp(req) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();
  if (!ip || !process.env.PRINTS_STRIPE_WEBHOOK_SECRET) return null;
  return crypto.createHmac('sha256', process.env.PRINTS_STRIPE_WEBHOOK_SECRET).update(ip).digest('hex');
}

function requestContext(req, event) {
  // A total page-view counter does not need visitor-level identifiers.
  if (event === 'page_view') return { user_agent: null, referrer: null, ip_hash: null };
  return {
    user_agent: text(req.headers['user-agent'], 500),
    referrer: text(req.headers.referer || req.headers.referrer, 500),
    ip_hash: hashIp(req)
  };
}

function sanitizeEvent(input = {}) {
  const event = text(input.event, 64);
  if (!EVENTS.has(event)) return null;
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
    params: input.params && typeof input.params === 'object' ? input.params : {}
  };
}

async function record(input, req) {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return { skipped: true };
  const payload = sanitizeEvent(input);
  if (!payload) return { skipped: true };
  const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await db.from('print_campaign_events').insert({ ...payload, ...requestContext(req, payload.event) });
  if (error) throw error;
  return { recorded: true };
}

module.exports = { record, sanitizeEvent };
