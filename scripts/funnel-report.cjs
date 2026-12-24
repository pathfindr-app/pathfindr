#!/usr/bin/env node
'use strict';
/**
 * Pathfindr Full-Funnel CRO & UX Diagnostics Report
 *
 * Usage:
 *   node scripts/funnel-report.cjs --days=7
 *   node scripts/funnel-report.cjs --days=14 --channel=meta_ads --html=/tmp/pathfindr-funnel.html
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/funnel-report.cjs
 */

const fs = require('node:fs');
const path = require('node:path');

const FUNNEL_ORDER = [
  ['site_landed', 'Landed on site'],
  ['site_engaged', 'Engaged (10s+ / 50% scroll / 2+ actions)'],
  ['viewed_product', 'Viewed Shop / Studio / Builder'],
  ['interacted_product', 'Interacted (tab / gallery / zoom / places)'],
  ['configured_product', 'Configured (sky / size / frame / paper)'],
  ['viewed_quote', 'Live price quote loaded'],
  ['started_checkout', 'Clicked Buy Now / Checkout'],
  ['redirected_stripe', 'Stripe Checkout opened / redirected'],
  ['purchased', 'Paid Purchase (Verified)']
];

const HEAVENS_FUNNEL_ORDER = [
  ['heavens_landed', 'Landed on / or /heavens/'],
  ['heavens_entered_sky', 'Entered Live Sky (direct or CTA)'],
  ['heavens_birth_sky_opened', 'Opened Birth Sky'],
  ['heavens_theme_changed', 'Changed Theme'],
  ['heavens_shop_clicked', 'Clicked Shop from Atlas'],
  ['heavens_signin_started', 'Started Sign-In'],
  ['heavens_checkout_started', 'Started Early Access Checkout ($3)'],
  ['purchased', 'Paid Purchase (Verified)']
];

function parseArgs(argv) {
  const args = { days: 7, channel: null, html: null, envFile: null, journeys: 12, includeQa: false };
  for (const raw of argv) {
    if (raw.startsWith('--days=')) args.days = Math.max(1, Math.min(90, Number(raw.slice(7)) || 7));
    else if (raw.startsWith('--channel=')) args.channel = raw.slice(10).trim();
    else if (raw.startsWith('--html=')) args.html = raw.slice(7).trim();
    else if (raw.startsWith('--env=')) args.envFile = raw.slice(6).trim();
    else if (raw.startsWith('--journeys=')) args.journeys = Math.max(0, Math.min(50, Number(raw.slice(11)) || 12));
    else if (raw === '--include-qa') args.includeQa = true;
  }
  return args;
}

function normalizeChannel(info = {}) {
  const raw = String(info.channel || '').toLowerCase();
  const src = String(info.utm_source || '').toLowerCase();
  const med = String(info.utm_medium || '').toLowerCase();
  const ref = String(info.referrer_host || '').toLowerCase();
  const iab = String(info.in_app_browser || '').toLowerCase();
  const isRedditSrc = src === 'reddit' || src === 'rdt' || /^r_[a-z0-9_]+$/i.test(src);
  const isRedditRef = /(^|\.)reddit\.com$|(^|\.)redd\.it$|com\.reddit\.frontpage|reddit\.app\.link/.test(ref);
  if (raw === 'reddit_ads' || raw === 'reddit_dm' || raw === 'reddit_organic') return raw;
  if (isRedditSrc && /cpc|ppc|paid/.test(med)) return 'reddit_ads';
  if (isRedditSrc && /^(dm|chat|pm|message|direct_message)$/.test(med)) return 'reddit_dm';
  if (isRedditSrc || isRedditRef || iab === 'reddit') return 'reddit_organic';
  return raw || 'direct';
}

function matchesChannelFilter(channel, channelFilter) {
  if (!channelFilter) return true;
  const f = channelFilter.toLowerCase();
  if (f === 'reddit') return channel.startsWith('reddit_');
  return channel === f;
}

const { isExcludedOwnerIdentity } = require('../prints/server/funnel-summary.cjs');

function isQaSession(id, info = {}) {
  if (String(id || '').startsWith('s_deploy_qa')) return true;
  if (info.internal_owner === true) return true;
  const src = String(info.utm_source || '').toLowerCase();
  const camp = String(info.utm_campaign || '').toLowerCase();
  return src === 'qa' || camp === 'live_verify';
}

function loadEnv(envFile) {
  const candidates = envFile
    ? [envFile]
    : [path.resolve('.env.production.local'), path.resolve('.env.local'), path.resolve('prints/server/.env')];
  for (const file of candidates) {
    if (!fs.existsSync(file)) continue;
    for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (!m) continue;
      const val = m[2].replace(/^["']|["']$/g, '').trim();
      if (val && !process.env[m[1]]) process.env[m[1]] = val;
    }
  }
}

async function fetchAllRows(baseUrl, key, table, query, maxRows = 15000) {
  const out = [];
  const pageSize = 1000;
  for (let offset = 0; offset < maxRows; offset += pageSize) {
    const res = await fetch(`${baseUrl}/rest/v1/${table}?${query}&limit=${pageSize}&offset=${offset}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` }
    });
    if (!res.ok) {
      throw new Error(`Supabase query failed on ${table} (${res.status}): ${(await res.text()).slice(0, 200)}`);
    }
    const batch = await res.json();
    out.push(...batch);
    if (batch.length < pageSize) break;
  }
  return out;
}

function pct(num, den) {
  if (!den) return '0.0%';
  return ((num / den) * 100).toFixed(1) + '%';
}

function percentile(values, p) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

function analyze({ events, sessions, funnels, channelFilter, includeQa = false }) {
  const sessionMap = new Map();
  for (const s of sessions) {
    const info = { ...(s.device_info || {}) };
    sessionMap.set(s.id, {
      id: s.id,
      user_id: s.user_id || null,
      started_at: s.started_at,
      total_duration_ms: s.total_duration_ms || 0,
      info,
      steps: new Set(),
      events: []
    });
  }

  for (const ev of events) {
    const d = ev.event_data || {};
    if (!sessionMap.has(ev.session_id)) {
      sessionMap.set(ev.session_id, {
        id: ev.session_id,
        user_id: ev.user_id || null,
        started_at: ev.created_at,
        total_duration_ms: 0,
        info: {},
        steps: new Set(),
        events: []
      });
    }
    const sess = sessionMap.get(ev.session_id);
    if (ev.user_id && !sess.user_id) sess.user_id = ev.user_id;
    if (Date.parse(ev.created_at) < Date.parse(sess.started_at)) sess.started_at = ev.created_at;
    const info = sess.info;
    if (d.visitor_id && !info.visitor_id) info.visitor_id = d.visitor_id;
    if (d.internal_owner === true) info.internal_owner = true;
    if (d.channel && (!info.channel || info.channel === 'direct' || info.channel === 'unknown')) info.channel = d.channel;
    if (d.device_type && (!info.device_type || info.device_type === 'unknown')) info.device_type = d.device_type;
    if (d.utm_source && !info.utm_source) info.utm_source = d.utm_source;
    if (d.utm_medium && !info.utm_medium) info.utm_medium = d.utm_medium;
    if (d.utm_campaign && !info.utm_campaign) info.utm_campaign = d.utm_campaign;
    if (d.utm_content && !info.utm_content) info.utm_content = d.utm_content;
    if (d.referrer_host && !info.referrer_host) info.referrer_host = d.referrer_host;
    if (d.in_app_browser && !info.in_app_browser) info.in_app_browser = d.in_app_browser;
    if (ev.event_name === 'page_view' && d.path && !info.landing_path) info.landing_path = d.path;
    sess.events.push(ev);
  }

  const excludedVisitorIds = new Set();
  if (!includeQa) {
    for (const s of sessionMap.values()) {
      const isOwner = s.info.internal_owner === true || isExcludedOwnerIdentity({ user_id: s.user_id });
      if (isOwner && s.info.visitor_id) excludedVisitorIds.add(String(s.info.visitor_id));
    }
  }

  for (const [sid, s] of [...sessionMap.entries()]) {
    s.info.channel = normalizeChannel(s.info);
    const excludedOwner =
      !includeQa &&
      (isExcludedOwnerIdentity({ user_id: s.user_id }) ||
        (s.info.visitor_id && excludedVisitorIds.has(String(s.info.visitor_id))));
    if ((!includeQa && isQaSession(sid, s.info)) || excludedOwner || !matchesChannelFilter(s.info.channel, channelFilter)) {
      sessionMap.delete(sid);
    }
  }

  for (const f of funnels) {
    const s = sessionMap.get(f.session_id);
    if (s) s.steps.add(f.step);
  }

  // Also backfill steps from event names in case funnels rows were missed
  for (const s of sessionMap.values()) {
    s.events.sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
    for (const ev of s.events) {
      if (ev.event_name === 'page_view') {
        s.steps.add('site_landed');
        if (['studio', 'builder', 'maui_guide', 'shop'].includes(ev.event_data?.page_type)) s.steps.add('viewed_product');
        if (ev.event_data?.app_surface === 'heavens' || ev.event_data?.page_type === 'heavens') s.steps.add('heavens_landed');
      }
      if (ev.event_name === 'link_hub_view') s.steps.add('link_hub_viewed');
      if (ev.event_name === 'link_hub_click') s.steps.add('link_hub_clicked');
      if (ev.event_name === 'heavens_landed') s.steps.add('heavens_landed');
      if (ev.event_name === 'heavens_entered_sky') s.steps.add('heavens_entered_sky');
      if (ev.event_name === 'heavens_birth_sky_opened') s.steps.add('heavens_birth_sky_opened');
      if (ev.event_name === 'heavens_theme_changed') s.steps.add('heavens_theme_changed');
      if (ev.event_name === 'heavens_shop_clicked') s.steps.add('heavens_shop_clicked');
      if (ev.event_name === 'heavens_signin_started') s.steps.add('heavens_signin_started');
      if (ev.event_name === 'heavens_checkout_started') s.steps.add('heavens_checkout_started');
      if (ev.event_name === 'engaged_10s') s.steps.add('site_engaged');
      if (ev.event_name === 'store_viewed') s.steps.add('viewed_product');
      if (['studio_gallery_step', 'studio_lightbox_open', 'studio_preview_mode', 'studio_edition_switch', 'builder_palette_change', 'builder_place_add', 'store_product_switched'].includes(ev.event_name)) s.steps.add('interacted_product');
      if (['studio_config_change', 'builder_config_change', 'builder_proof_approved', 'store_sky_configured'].includes(ev.event_name)) s.steps.add('configured_product');
      if (['studio_quote_loaded', 'builder_quote_loaded', 'store_quote_loaded'].includes(ev.event_name)) s.steps.add('viewed_quote');
      if (['studio_checkout_click', 'builder_checkout_click', 'store_checkout_click', 'heavens_initiate_checkout'].includes(ev.event_name)) s.steps.add('started_checkout');
      if (['studio_checkout_redirect', 'builder_checkout_redirect', 'store_checkout_opened', 'checkout_session_created'].includes(ev.event_name)) s.steps.add('redirected_stripe');
      if (ev.event_name === 'checkout_cancelled') s.steps.add('checkout_cancelled');
      if (['purchase_completed', 'receipt_purchase_verified', 'store_purchase_verified', 'heavens_purchase_verified'].includes(ev.event_name)) s.steps.add('purchased');
    }
    if (s.steps.has('embedded_stripe')) s.steps.add('redirected_stripe');
    if (s.steps.has('initiated_checkout')) s.steps.add('started_checkout');
  }

  const allSessions = [...sessionMap.values()];
  const totalSessions = allSessions.length;

  // 1. Funnel counts (Shop/Global + Map of the Heavens)
  const funnelStats = FUNNEL_ORDER.map(([step, label], idx) => {
    const count = allSessions.filter((s) => s.steps.has(step)).length;
    return { step, label, count, idx };
  });
  for (let i = 0; i < funnelStats.length; i++) {
    funnelStats[i].ofTop = pct(funnelStats[i].count, funnelStats[0].count || totalSessions);
    funnelStats[i].ofPrev = i === 0 ? '100.0%' : pct(funnelStats[i].count, funnelStats[i - 1].count);
  }
  const heavensFunnelStats = HEAVENS_FUNNEL_ORDER.map(([step, label], idx) => {
    const count = allSessions.filter((s) => s.steps.has(step)).length;
    return { step, label, count, idx };
  });
  for (let i = 0; i < heavensFunnelStats.length; i++) {
    heavensFunnelStats[i].ofTop = pct(heavensFunnelStats[i].count, heavensFunnelStats[0].count);
    heavensFunnelStats[i].ofPrev = i === 0 ? '100.0%' : pct(heavensFunnelStats[i].count, heavensFunnelStats[i - 1].count);
  }
  const cancelledCount = allSessions.filter((s) => s.steps.has('checkout_cancelled')).length;

  // 1b. Social Platform & Link Hub CTR
  const socialMap = new Map();
  const hubViewsBySrc = new Map();
  const hubClicksBySrcLink = new Map();
  for (const s of allSessions) {
    const src = String(s.info.utm_source || s.info.channel || 'direct').toLowerCase();
    if (!socialMap.has(src)) {
      socialMap.set(src, { source: src, sessions: 0, hub_views: 0, hub_clicks: 0, heavens_landed: 0, entered_sky: 0, shop_clicked: 0, shop_viewed: 0, checkouts: 0, purchased: 0 });
    }
    const row = socialMap.get(src);
    row.sessions++;
    if (s.steps.has('link_hub_viewed')) { row.hub_views++; hubViewsBySrc.set(src, (hubViewsBySrc.get(src) || 0) + 1); }
    if (s.steps.has('link_hub_clicked')) row.hub_clicks++;
    if (s.steps.has('heavens_landed')) row.heavens_landed++;
    if (s.steps.has('heavens_entered_sky')) row.entered_sky++;
    if (s.steps.has('heavens_shop_clicked')) row.shop_clicked++;
    if (s.steps.has('viewed_product')) row.shop_viewed++;
    if (s.steps.has('started_checkout') || s.steps.has('heavens_checkout_started')) row.checkouts++;
    if (s.steps.has('purchased')) row.purchased++;

    const clickedLinksThisSession = new Set();
    for (const ev of s.events) {
      if (ev.event_name === 'link_hub_click') {
        const lSrc = String(ev.event_data?.utm_source || src).toLowerCase();
        const linkId = String(ev.event_data?.link_id || ev.event_data?.utm_content || 'unknown');
        const k = `${lSrc}::${linkId}`;
        if (!hubClicksBySrcLink.has(k)) hubClicksBySrcLink.set(k, { utm_source: lSrc, link_id: linkId, clicks: 0, sessions: 0 });
        const item = hubClicksBySrcLink.get(k);
        item.clicks++;
        if (!clickedLinksThisSession.has(k)) {
          clickedLinksThisSession.add(k);
          item.sessions++;
        }
      }
    }
  }
  const bySocialSource = [...socialMap.values()].sort((a, b) => b.sessions - a.sessions);
  const linkHubRows = [...hubClicksBySrcLink.values()].map((r) => ({
    ...r,
    hub_views: hubViewsBySrc.get(r.utm_source) || 0,
    ctr: pct(r.sessions, hubViewsBySrc.get(r.utm_source) || 0)
  })).sort((a, b) => b.clicks - a.clicks);

  // 2. Breakdown helper
  const groupBy = (keyFn) => {
    const groups = new Map();
    for (const s of allSessions) {
      const k = keyFn(s) || 'unknown';
      if (!groups.has(k)) groups.set(k, { key: k, sessions: 0, engaged: 0, product: 0, interacted: 0, checkout: 0, purchased: 0 });
      const g = groups.get(k);
      g.sessions++;
      if (s.steps.has('site_engaged')) g.engaged++;
      if (s.steps.has('viewed_product')) g.product++;
      if (s.steps.has('interacted_product')) g.interacted++;
      if (s.steps.has('started_checkout')) g.checkout++;
      if (s.steps.has('purchased')) g.purchased++;
    }
    return [...groups.values()].sort((a, b) => b.sessions - a.sessions);
  };

  const byChannel = groupBy((s) => s.info.channel || 'direct');
  const byCampaign = groupBy((s) => [s.info.utm_campaign, s.info.utm_content].filter(Boolean).join(' / ') || '(no utm)');
  const byDevice = groupBy((s) => `${s.info.device_type || 'unknown'} · ${s.info.in_app_browser || s.info.browser || 'browser'}`);

  const redditSessions = allSessions.filter((s) => (s.info.channel || '').startsWith('reddit_'));
  const byRedditMap = new Map();
  for (const s of redditSessions) {
    const k = [s.info.channel, s.info.utm_campaign || '(no subreddit)', s.info.utm_medium || '', s.info.utm_content || ''].filter(Boolean).join(' / ');
    if (!byRedditMap.has(k)) byRedditMap.set(k, { key: k, sessions: 0, engaged: 0, product: 0, interacted: 0, checkout: 0, purchased: 0 });
    const g = byRedditMap.get(k);
    g.sessions++;
    if (s.steps.has('site_engaged')) g.engaged++;
    if (s.steps.has('viewed_product')) g.product++;
    if (s.steps.has('interacted_product')) g.interacted++;
    if (s.steps.has('started_checkout')) g.checkout++;
    if (s.steps.has('purchased')) g.purchased++;
  }
  const byReddit = [...byRedditMap.values()].sort((a, b) => b.sessions - a.sessions);

  // 3. Edition breakdown
  const editions = new Map();
  const touchEdition = (ed) => {
    if (!ed) return null;
    if (!editions.has(ed)) editions.set(ed, { edition: ed, viewers: new Set(), gallery: new Set(), config: new Set(), quotes: new Set(), checkouts: new Set(), purchases: new Set() });
    return editions.get(ed);
  };
  for (const s of allSessions) {
    for (const ev of s.events) {
      const ed = ev.event_data?.edition;
      if (!ed) continue;
      const row = touchEdition(ed);
      if (['page_view', 'studio_view', 'studio_edition_switch', 'edition_card_click'].includes(ev.event_name)) row.viewers.add(s.id);
      if (['studio_gallery_step', 'studio_lightbox_open', 'studio_preview_mode'].includes(ev.event_name)) row.gallery.add(s.id);
      if (ev.event_name === 'studio_config_change') row.config.add(s.id);
      if (ev.event_name === 'studio_quote_loaded') row.quotes.add(s.id);
      if (['studio_checkout_click', 'checkout_session_created'].includes(ev.event_name)) row.checkouts.add(s.id);
      if (ev.event_name === 'purchase_completed') row.purchases.add(s.id);
    }
  }
  const editionRows = [...editions.values()].map((r) => ({
    edition: r.edition,
    viewers: r.viewers.size,
    gallery: r.gallery.size,
    config: r.config.size,
    quotes: r.quotes.size,
    checkouts: r.checkouts.size,
    purchases: r.purchases.size
  })).sort((a, b) => b.viewers - a.viewers);

  // 4. Page & section visibility + clicks + friction + web vitals
  const pages = new Map();
  const sections = new Map();
  const clicks = new Map();
  const friction = new Map();
  const vitals = { mobileLcp: [], desktopLcp: [], ttfb: [], quoteLatency: [] };

  for (const s of allSessions) {
    const dev = s.info.device_type || 'unknown';
    for (const ev of s.events) {
      const d = ev.event_data || {};
      const pt = d.page_type || 'other';
      if (ev.event_name === 'page_view') {
        if (!pages.has(pt)) pages.set(pt, { page_type: pt, views: 0, sessions: new Set(), activeMs: [], scrollPcts: [], bounces: 0, exits: 0 });
        const p = pages.get(pt);
        p.views++;
        p.sessions.add(s.id);
      } else if (ev.event_name === 'page_exit') {
        const p = pages.get(pt);
        if (p) {
          p.exits++;
          if (typeof d.active_ms === 'number') p.activeMs.push(d.active_ms);
          if (typeof d.max_scroll_pct === 'number') p.scrollPcts.push(d.max_scroll_pct);
          if (d.bounced) p.bounces++;
        }
      } else if (ev.event_name === 'section_view' && d.section) {
        const k = `${pt} :: ${d.section}`;
        if (!sections.has(k)) sections.set(k, { key: k, page_type: pt, section: d.section, sessions: new Set() });
        sections.get(k).sessions.add(s.id);
      } else if (['ui_click', 'contact_click', 'outbound_click', 'edition_card_click'].includes(ev.event_name)) {
        const k = `${pt} | ${d.section || '-'} | ${d.label || d.edition || d.el_id || ev.event_name}`;
        clicks.set(k, (clicks.get(k) || 0) + 1);
      } else if (ev.event_name === 'web_vitals') {
        if (typeof d.lcp_ms === 'number' && d.lcp_ms > 0) (dev === 'mobile' ? vitals.mobileLcp : vitals.desktopLcp).push(d.lcp_ms);
        if (typeof d.ttfb_ms === 'number' && d.ttfb_ms >= 0) vitals.ttfb.push(d.ttfb_ms);
      } else if (['studio_quote_loaded', 'builder_quote_loaded'].includes(ev.event_name)) {
        if (typeof d.latency_ms === 'number') vitals.quoteLatency.push(d.latency_ms);
      }
      if (['rage_click', 'dead_click', 'js_error', 'unhandled_rejection', 'image_error', 'studio_quote_error', 'studio_checkout_error', 'studio_coupon_rejected', 'builder_quote_error', 'builder_checkout_error', 'checkout_cancelled'].includes(ev.event_name)) {
        const detail = d.label || d.error || d.message || d.reason || d.src || d.edition || '-';
        const k = `${ev.event_name} | ${pt} | ${detail}`;
        friction.set(k, (friction.get(k) || 0) + 1);
      }
    }
  }

  const pageRows = [...pages.values()].map((p) => ({
    page_type: p.page_type,
    views: p.views,
    sessions: p.sessions.size,
    median_active_s: p.activeMs.length ? (percentile(p.activeMs, 50) / 1000).toFixed(1) : '-',
    median_scroll: p.scrollPcts.length ? percentile(p.scrollPcts, 50) + '%' : '-',
    bounce_rate: p.exits ? pct(p.bounces, p.exits) : '-'
  })).sort((a, b) => b.views - a.views);

  const sectionRows = [...sections.values()].map((r) => ({
    page_type: r.page_type,
    section: r.section,
    sessions: r.sessions.size,
    pct_of_page: pct(r.sessions.size, pages.get(r.page_type)?.sessions.size || totalSessions)
  })).sort((a, b) => b.sessions - a.sessions).slice(0, 20);

  const topClicks = [...clicks.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20);
  const topFriction = [...friction.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20);

  // High-intent session journeys (prioritize purchased -> checkout -> configured -> interacted)
  const rankSession = (s) =>
    (s.steps.has('purchased') ? 1000 : 0) +
    (s.steps.has('checkout_cancelled') ? 600 : 0) +
    (s.steps.has('started_checkout') ? 500 : 0) +
    (s.steps.has('configured_product') ? 200 : 0) +
    (s.steps.has('interacted_product') ? 100 : 0) +
    Math.min(50, s.events.length);

  const sampleJourneys = [...allSessions]
    .filter((s) => s.events.length >= 2)
    .sort((a, b) => rankSession(b) - rankSession(a) || Date.parse(b.started_at) - Date.parse(a.started_at));

  return {
    totalSessions,
    totalEvents: allSessions.reduce((sum, s) => sum + s.events.length, 0),
    funnelStats,
    heavensFunnelStats,
    bySocialSource,
    linkHubRows,
    cancelledCount,
    byChannel,
    byCampaign,
    byDevice,
    byReddit,
    editionRows,
    pageRows,
    sectionRows,
    topClicks,
    topFriction,
    vitals: {
      mobileLcpP50: percentile(vitals.mobileLcp, 50),
      mobileLcpP75: percentile(vitals.mobileLcp, 75),
      desktopLcpP50: percentile(vitals.desktopLcp, 50),
      ttfbP50: percentile(vitals.ttfb, 50),
      quoteP50: percentile(vitals.quoteLatency, 50),
      quoteP95: percentile(vitals.quoteLatency, 95)
    },
    sampleJourneys
  };
}

function summarizeEvent(ev) {
  const d = ev.event_data || {};
  switch (ev.event_name) {
    case 'page_view': return `PAGE ${d.path || d.page_type}${d.is_entry ? ' (entry)' : ''}`;
    case 'section_view': return `SAW section:${d.section}`;
    case 'scroll_milestone': return `SCROLL ${d.depth_pct}%`;
    case 'studio_gallery_step': return `GALLERY ${d.method} -> #${(d.shot_index || 0) + 1} (${d.shot_label || d.shot_id})`;
    case 'studio_lightbox_open': return `ZOOM OPEN (${d.trigger})`;
    case 'studio_lightbox_close': return `ZOOM CLOSE (${Math.round((d.duration_ms || 0) / 1000)}s, ${d.shots_viewed || 1} shots)`;
    case 'studio_preview_mode': return `PREVIEW ${d.from_view} -> ${d.to_view}`;
    case 'studio_edition_switch': return `EDITION ${d.from_edition} -> ${d.to_edition}`;
    case 'studio_config_change': return `CONFIG ${d.field}: ${d.from} -> ${d.to}`;
    case 'studio_quote_loaded': return `QUOTE $${((d.total_cents || 0) / 100).toFixed(2)} (ship $${((d.shipping_cents || 0) / 100).toFixed(2)}, ${d.latency_ms}ms)`;
    case 'studio_checkout_click': return `CHECKOUT CLICK $${((d.total_cents || 0) / 100).toFixed(2)} (${d.edition} ${d.size} ${d.format})`;
    case 'studio_checkout_redirect': return `STRIPE REDIRECT (${d.latency_ms}ms)`;
    case 'checkout_cancelled': return `STRIPE CANCELLED (returned)`;
    case 'purchase_completed': return `PAID PURCHASE $${((d.amount_total_cents || 0) / 100).toFixed(2)} (${d.edition})`;
    case 'ui_click': return `CLICK [${d.section}] ${d.label || d.el_id || d.href}`;
    case 'dead_click': return `DEAD CLICK [${d.section}] ${d.reason}: ${d.label || d.el_tag}`;
    case 'rage_click': return `RAGE CLICK [${d.section}] ${d.label || d.el_tag}`;
    case 'page_exit': return `EXIT (${Math.round((d.active_ms || 0) / 1000)}s active, ${d.max_scroll_pct || 0}% scroll, ${d.click_count || 0} clicks${d.bounced ? ', BOUNCED' : ''})`;
    default: return `${ev.event_name} ${JSON.stringify(d).slice(0, 90)}`;
  }
}

function printTextReport(report, args) {
  console.log(`\n═══════════════════════════════════════════════════════════════════════`);
  console.log(` PATHFINDR FUNNEL & UX DIAGNOSTICS — Last ${args.days} day(s)${args.channel ? ` [channel=${args.channel}]` : ''}`);
  console.log(` Sessions: ${report.totalSessions}  |  Events: ${report.totalEvents}`);
  console.log(`═══════════════════════════════════════════════════════════════════════\n`);

  console.log('1) END-TO-END CONVERSION FUNNEL (SITE & SHOP)');
  for (const row of report.funnelStats) {
    const bar = '█'.repeat(Math.round((row.count / Math.max(1, report.funnelStats[0].count)) * 24));
    console.log(`  ${row.label.padEnd(48)} ${String(row.count).padStart(5)}  (${row.ofTop.padStart(6)} of top | ${row.ofPrev.padStart(6)} step)  ${bar}`);
  }
  console.log(`  ${'Checkout Cancelled (returned from Stripe)'.padEnd(48)} ${String(report.cancelledCount).padStart(5)}\n`);

  console.log('1b) MAP OF THE HEAVENS FUNNEL (/ & /heavens/)');
  for (const row of report.heavensFunnelStats || []) {
    const bar = '█'.repeat(Math.round((row.count / Math.max(1, report.heavensFunnelStats[0].count)) * 24));
    console.log(`  ${row.label.padEnd(48)} ${String(row.count).padStart(5)}  (${row.ofTop.padStart(6)} of top | ${row.ofPrev.padStart(6)} step)  ${bar}`);
  }
  console.log('');

  console.log('1c) SOCIAL PLATFORM ATTRIBUTION (utm_source / channel)');
  for (const r of (report.bySocialSource || []).slice(0, 12)) {
    console.log(`  ${r.source.padEnd(18)} sess=${String(r.sessions).padStart(4)}  hub=${String(r.hub_views).padStart(3)}->${String(r.hub_clicks).padStart(3)} (${pct(r.hub_clicks, r.hub_views).padStart(6)})  hvn=${String(r.heavens_landed).padStart(3)}->${String(r.entered_sky).padStart(3)}  shop=${String(r.shop_clicked).padStart(3)}/${String(r.shop_viewed).padStart(3)}  chk=${String(r.checkouts).padStart(3)}  paid=${r.purchased}`);
  }
  console.log('');

  if (report.linkHubRows?.length) {
    console.log('1d) CELESTIAL LINK HUB CTR (By Social Source & Button)');
    for (const r of report.linkHubRows.slice(0, 15)) {
      console.log(`  ${(r.utm_source + ' / ' + r.link_id).padEnd(42)} clicks=${String(r.clicks).padStart(4)}  sess=${String(r.sessions).padStart(3)}/${String(r.hub_views).padStart(3)}  ctr=${r.ctr.padStart(6)}`);
    }
    console.log('');
  }

  console.log('2) BY TRAFFIC CHANNEL');
  for (const r of report.byChannel.slice(0, 10)) {
    console.log(`  ${r.key.padEnd(20)} sess=${String(r.sessions).padStart(4)}  eng=${pct(r.engaged, r.sessions).padStart(6)}  prod=${pct(r.product, r.sessions).padStart(6)}  chk=${String(r.checkout).padStart(3)} (${pct(r.checkout, r.sessions)})  paid=${r.purchased}`);
  }
  console.log('');

  if (report.byReddit.length) {
    console.log('2b) REDDIT BREAKDOWN (By Channel / Subreddit / Medium)');
    for (const r of report.byReddit.slice(0, 15)) {
      console.log(`  ${r.key.padEnd(42)} sess=${String(r.sessions).padStart(4)}  eng=${pct(r.engaged, r.sessions).padStart(6)}  prod=${pct(r.product, r.sessions).padStart(6)}  chk=${String(r.checkout).padStart(3)}  paid=${r.purchased}`);
    }
    console.log('');
  }

  console.log('3) BY DEVICE & BROWSER ENVIRONMENT (Spot IG/FB In-App Browser Friction)');
  for (const r of report.byDevice.slice(0, 10)) {
    console.log(`  ${r.key.padEnd(28)} sess=${String(r.sessions).padStart(4)}  eng=${pct(r.engaged, r.sessions).padStart(6)}  chk=${String(r.checkout).padStart(3)} (${pct(r.checkout, r.sessions)})  paid=${r.purchased}`);
  }
  console.log('');

  console.log('4) EDITION PERFORMANCE');
  for (const r of report.editionRows.slice(0, 12)) {
    console.log(`  ${r.edition.padEnd(30)} view=${String(r.viewers).padStart(4)}  gallery=${String(r.gallery).padStart(4)}  cfg=${String(r.config).padStart(4)}  quote=${String(r.quotes).padStart(4)}  chk=${String(r.checkouts).padStart(3)}  paid=${r.purchases}`);
  }
  console.log('');

  console.log('5) PAGE ENGAGEMENT & BOUNCE RATE');
  for (const r of report.pageRows) {
    console.log(`  ${r.page_type.padEnd(16)} views=${String(r.views).padStart(5)}  sess=${String(r.sessions).padStart(4)}  med_active=${String(r.median_active_s + 's').padStart(7)}  med_scroll=${String(r.median_scroll).padStart(5)}  bounce=${r.bounce_rate}`);
  }
  console.log('');

  console.log('6) SPEED & CORE WEB VITALS');
  const v = report.vitals;
  console.log(`  Mobile LCP: p50=${v.mobileLcpP50 ?? '-'}ms  p75=${v.mobileLcpP75 ?? '-'}ms  |  Desktop LCP p50=${v.desktopLcpP50 ?? '-'}ms`);
  console.log(`  TTFB p50=${v.ttfbP50 ?? '-'}ms  |  Live Quote Latency: p50=${v.quoteP50 ?? '-'}ms  p95=${v.quoteP95 ?? '-'}ms\n`);

  console.log('7) UX FRICTION ALARMS (Dead Clicks, Rage Clicks, Errors, Cancels)');
  if (!report.topFriction.length) console.log('  None recorded in this window.');
  for (const [k, count] of report.topFriction.slice(0, 12)) {
    console.log(`  ${String(count).padStart(4)}x  ${k}`);
  }
  console.log('');

  console.log('8) TOP CLICKED ELEMENTS');
  for (const [k, count] of report.topClicks.slice(0, 12)) {
    console.log(`  ${String(count).padStart(4)}x  ${k}`);
  }
  console.log('');

  if (args.journeys > 0 && report.sampleJourneys.length) {
    console.log(`9) HIGH-INTENT SESSION JOURNEYS (Top ${Math.min(args.journeys, report.sampleJourneys.length)})`);
    for (const s of report.sampleJourneys.slice(0, args.journeys)) {
      const t0 = Date.parse(s.events[0]?.created_at || s.started_at);
      console.log(`  ── Session ${s.id} [${s.info.channel || 'direct'} | ${s.info.device_type || '?'} / ${s.info.in_app_browser || s.info.browser || '?'} | steps=${[...s.steps].join(',')}]`);
      for (const ev of s.events.slice(0, 22)) {
        const dt = Math.max(0, Math.round((Date.parse(ev.created_at) - t0) / 1000));
        console.log(`     +${String(dt).padStart(4)}s  ${summarizeEvent(ev)}`);
      }
    }
  }
}

function escHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function buildHtmlDashboard(report, args) {
  const topCount = Math.max(1, report.funnelStats[0]?.count || report.totalSessions);
  const funnelBars = report.funnelStats.map((r) => {
    const w = Math.max(2, Math.round((r.count / topCount) * 100));
    return `<tr><td>${escHtml(r.label)}</td><td class="num">${r.count}</td><td class="num">${r.ofTop}</td><td class="num">${r.ofPrev}</td><td><div class="bar"><span style="width:${w}%"></span></div></td></tr>`;
  }).join('');
  const hvnTopCount = Math.max(1, report.heavensFunnelStats?.[0]?.count || 0);
  const hvnFunnelBars = (report.heavensFunnelStats || []).map((r) => {
    const w = Math.max(2, Math.round((r.count / hvnTopCount) * 100));
    return `<tr><td>${escHtml(r.label)}</td><td class="num">${r.count}</td><td class="num">${r.ofTop}</td><td class="num">${r.ofPrev}</td><td><div class="bar"><span style="width:${w}%"></span></div></td></tr>`;
  }).join('');
  const tableRows = (rows, cols) => rows.map((r) => `<tr>${cols.map((c) => `<td${c.num ? ' class="num"' : ''}>${escHtml(c.fn(r))}</td>`).join('')}</tr>`).join('');
  const journeyHtml = report.sampleJourneys.slice(0, 15).map((s) => {
    const t0 = Date.parse(s.events[0]?.created_at || s.started_at);
    const items = s.events.slice(0, 25).map((ev) => {
      const dt = Math.max(0, Math.round((Date.parse(ev.created_at) - t0) / 1000));
      return `<li><span class="dt">+${dt}s</span> ${escHtml(summarizeEvent(ev))}</li>`;
    }).join('');
    return `<details class="journey"><summary><strong>${escHtml(s.id)}</strong> · ${escHtml(s.info.channel || 'direct')} · ${escHtml(s.info.device_type || '?')} (${escHtml(s.info.in_app_browser || s.info.browser || '?')}) · <span>${escHtml([...s.steps].join(' → '))}</span></summary><ul>${items}</ul></details>`;
  }).join('');

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pathfindr Funnel &amp; UX Report (${args.days}d)</title>
<style>body{margin:0;background:#f7f3eb;color:#1e2b24;font:14px/1.5 system-ui,-apple-system,sans-serif}main{max-width:1160px;margin:0 auto;padding:28px 20px 60px}h1{font:600 26px/1.2 Georgia,serif;margin:0 0 6px}h2{font:600 17px/1.3 system-ui;margin:28px 0 10px;border-bottom:1px solid #d4d8cf;padding-bottom:6px}.meta{color:#55635b;margin:0 0 20px}.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin-bottom:24px}.kpi{background:#fffdf8;border:1px solid #d8ddd3;border-radius:8px;padding:14px}.kpi small{display:block;color:#5a6960;font-size:11px;text-transform:uppercase;letter-spacing:.6px}.kpi strong{font-size:24px;display:block;margin-top:4px;color:#203f31}table{width:100%;border-collapse:collapse;background:#fffdf8;border:1px solid #d8ddd3;border-radius:8px;overflow:hidden}th,td{padding:9px 12px;border-bottom:1px solid #ebeee6;text-align:left}th{background:#eef1ea;font-size:12px;text-transform:uppercase;letter-spacing:.5px;color:#3d4d44}.num{text-align:right;font-variant-numeric:tabular-nums}.bar{height:12px;background:#e6ece4;border-radius:6px;overflow:hidden;min-width:120px}.bar span{display:block;height:100%;background:#2c5e47}.grid{display:grid;grid-template-columns:1fr 1fr;gap:20px}@media(max-width:860px){.grid{grid-template-columns:1fr}}.journey{background:#fffdf8;border:1px solid #d8ddd3;border-radius:8px;padding:10px 14px;margin-bottom:8px}.journey summary{cursor:pointer}.journey ul{margin:10px 0 0;padding-left:0;list-style:none;font:12.5px/1.6 ui-monospace,monospace}.dt{display:inline-block;min-width:46px;color:#5c6c63}</style></head>
<body><main>
<h1>Pathfindr Conversion Funnel &amp; UX Diagnostics</h1>
<p class="meta">Window: last ${args.days} day(s)${args.channel ? ` · channel=${escHtml(args.channel)}` : ''} · Generated ${new Date().toISOString()}</p>
<div class="kpis">
  <div class="kpi"><small>Sessions</small><strong>${report.totalSessions}</strong></div>
  <div class="kpi"><small>Events Captured</small><strong>${report.totalEvents}</strong></div>
  <div class="kpi"><small>Checkout Starts</small><strong>${report.funnelStats.find((x) => x.step === 'started_checkout')?.count || 0}</strong></div>
  <div class="kpi"><small>Paid Purchases</small><strong>${report.funnelStats.find((x) => x.step === 'purchased')?.count || 0}</strong></div>
  <div class="kpi"><small>Checkout Cancels</small><strong>${report.cancelledCount}</strong></div>
  <div class="kpi"><small>Mobile LCP p75</small><strong>${report.vitals.mobileLcpP75 ? (report.vitals.mobileLcpP75 / 1000).toFixed(2) + 's' : '—'}</strong></div>
</div>
<h2>End-to-End Conversion Funnel (Site &amp; Shop)</h2>
<table><thead><tr><th>Stage</th><th class="num">Sessions</th><th class="num">% of Top</th><th class="num">Step Conv</th><th>Visual</th></tr></thead><tbody>${funnelBars}</tbody></table>
<h2>Map of the Heavens Funnel (/ &amp; /heavens/)</h2>
<table><thead><tr><th>Stage</th><th class="num">Sessions</th><th class="num">% of Top</th><th class="num">Step Conv</th><th>Visual</th></tr></thead><tbody>${hvnFunnelBars}</tbody></table>
<h2>Social Platform Attribution</h2>
<table><thead><tr><th>Source</th><th class="num">Sess</th><th class="num">Hub V/C</th><th class="num">Hub CTR</th><th class="num">Atlas</th><th class="num">Entered</th><th class="num">Shop Clk</th><th class="num">Chk</th><th class="num">Paid</th></tr></thead><tbody>${tableRows(report.bySocialSource || [], [{ fn: (r) => r.source }, { fn: (r) => r.sessions, num: true }, { fn: (r) => `${r.hub_views}/${r.hub_clicks}`, num: true }, { fn: (r) => pct(r.hub_clicks, r.hub_views), num: true }, { fn: (r) => r.heavens_landed, num: true }, { fn: (r) => r.entered_sky, num: true }, { fn: (r) => r.shop_clicked, num: true }, { fn: (r) => r.checkouts, num: true }, { fn: (r) => r.purchased, num: true }])}</tbody></table>
${report.linkHubRows?.length ? `<h2>Celestial Link Hub Performance</h2><table><thead><tr><th>Source</th><th>Button (utm_content)</th><th class="num">Clicks</th><th class="num">Click Sess</th><th class="num">Hub Views</th><th class="num">CTR</th></tr></thead><tbody>${tableRows(report.linkHubRows, [{ fn: (r) => r.utm_source }, { fn: (r) => r.link_id }, { fn: (r) => r.clicks, num: true }, { fn: (r) => r.sessions, num: true }, { fn: (r) => r.hub_views, num: true }, { fn: (r) => r.ctr, num: true }])}</tbody></table>` : ''}
<div class="grid">
  <div><h2>By Traffic Channel</h2><table><thead><tr><th>Channel</th><th class="num">Sess</th><th class="num">Eng</th><th class="num">Chk</th><th class="num">Paid</th></tr></thead><tbody>${tableRows(report.byChannel, [{ fn: (r) => r.key }, { fn: (r) => r.sessions, num: true }, { fn: (r) => pct(r.engaged, r.sessions), num: true }, { fn: (r) => r.checkout, num: true }, { fn: (r) => r.purchased, num: true }])}</tbody></table></div>
  <div><h2>Device &amp; Browser Environment</h2><table><thead><tr><th>Device / Browser</th><th class="num">Sess</th><th class="num">Eng</th><th class="num">Chk</th><th class="num">Paid</th></tr></thead><tbody>${tableRows(report.byDevice, [{ fn: (r) => r.key }, { fn: (r) => r.sessions, num: true }, { fn: (r) => pct(r.engaged, r.sessions), num: true }, { fn: (r) => r.checkout, num: true }, { fn: (r) => r.purchased, num: true }])}</tbody></table></div>
</div>
${report.byReddit.length ? `<h2>Reddit Breakdown (Channel / Subreddit / Medium)</h2><table><thead><tr><th>Reddit Source</th><th class="num">Sess</th><th class="num">Eng</th><th class="num">Product</th><th class="num">Chk</th><th class="num">Paid</th></tr></thead><tbody>${tableRows(report.byReddit, [{ fn: (r) => r.key }, { fn: (r) => r.sessions, num: true }, { fn: (r) => pct(r.engaged, r.sessions), num: true }, { fn: (r) => pct(r.product, r.sessions), num: true }, { fn: (r) => r.checkout, num: true }, { fn: (r) => r.purchased, num: true }])}</tbody></table>` : ''}
<h2>Edition Performance</h2>
<table><thead><tr><th>Edition</th><th class="num">Viewers</th><th class="num">Gallery/Zoom</th><th class="num">Configured</th><th class="num">Quoted</th><th class="num">Checkout</th><th class="num">Paid</th></tr></thead><tbody>${tableRows(report.editionRows, [{ fn: (r) => r.edition }, { fn: (r) => r.viewers, num: true }, { fn: (r) => r.gallery, num: true }, { fn: (r) => r.config, num: true }, { fn: (r) => r.quotes, num: true }, { fn: (r) => r.checkouts, num: true }, { fn: (r) => r.purchases, num: true }])}</tbody></table>
<div class="grid">
  <div><h2>UX Friction Alarms</h2><table><thead><tr><th>Signal</th><th class="num">Count</th></tr></thead><tbody>${tableRows(report.topFriction, [{ fn: (r) => r[0] }, { fn: (r) => r[1], num: true }])}</tbody></table></div>
  <div><h2>Top Clicks</h2><table><thead><tr><th>Element</th><th class="num">Clicks</th></tr></thead><tbody>${tableRows(report.topClicks, [{ fn: (r) => r[0] }, { fn: (r) => r[1], num: true }])}</tbody></table></div>
</div>
<h2>High-Intent Session Journeys</h2>
${journeyHtml || '<p>No multi-event sessions recorded yet.</p>'}
</main></body></html>`;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  loadEnv(args.envFile);
  let baseUrl = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  let key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!baseUrl || !key) {
    const cfgPath = path.resolve(__dirname, '../prints/account-config.js');
    if (fs.existsSync(cfgPath)) {
      const m = fs.readFileSync(cfgPath, 'utf8').match(/=\s*(\{.*\})/);
      if (m) {
        const cfg = JSON.parse(m[1]);
        baseUrl = baseUrl || String(cfg.url || '').replace(/\/+$/, '');
        key = key || String(cfg.key || '');
      }
    }
  }
  if (!baseUrl || !key) {
    console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY. Pass them in env or via --env=/path/to/.env');
    process.exit(1);
  }
  const sinceIso = new Date(Date.now() - args.days * 86400000).toISOString();
  const [events, sessions, funnels] = await Promise.all([
    fetchAllRows(baseUrl, key, 'events', `select=session_id,event_name,event_data,platform,app_version,created_at&app_version=eq.telemetry-v1&created_at=gte.${encodeURIComponent(sinceIso)}&order=created_at.desc`),
    fetchAllRows(baseUrl, key, 'analytics_sessions', `select=id,platform,app_version,device_info,started_at,last_active_at,total_duration_ms&app_version=eq.telemetry-v1&started_at=gte.${encodeURIComponent(sinceIso)}&order=started_at.desc`).catch(() => []),
    fetchAllRows(baseUrl, key, 'funnels', `select=session_id,step,reached_at&reached_at=gte.${encodeURIComponent(sinceIso)}&order=reached_at.desc`)
  ]);
  const report = analyze({ events, sessions, funnels, channelFilter: args.channel, includeQa: args.includeQa });
  printTextReport(report, args);
  if (args.html) {
    fs.writeFileSync(args.html, buildHtmlDashboard(report, args));
    console.log(`\nInteractive HTML dashboard written to ${args.html}`);
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}

module.exports = { analyze, buildHtmlDashboard, summarizeEvent, normalizeChannel };
