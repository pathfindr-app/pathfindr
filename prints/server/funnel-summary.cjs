'use strict';

const DEFAULT_EXCLUDED_USER_IDS = [
  '599b69b4-851a-457f-88c6-015a58f09bb9', // submerg5d@gmail.com
  'a5b04472-79b6-442f-91ba-379082262e93', // pathfindr.game@gmail.com
  '321cdddd-ec3c-4d8a-812b-d7f10e747dc8', // owner Apple private relay
  '72706c2d-942b-47f1-8821-6e47f64b120d', // kyle@stayautomatic.com
  'd8375ad2-ce49-4fda-8b45-812d0c227afa', // kyle+qa20261221@stayautomatic.com
  'e9b29cef-50c6-4134-afaa-d7c203a1b4ca'  // dev mock admin
];

const DEFAULT_EXCLUDED_EMAILS = [
  'submerg5d@gmail.com',
  'submerged@gmail.com',
  'pathfindr.game@gmail.com',
  '6wtt2p9vy8@privaterelay.appleid.com',
  'kyle@stayautomatic.com'
];

function normalizeEmail(raw) {
  const s = String(raw || '').trim().toLowerCase();
  const at = s.indexOf('@');
  if (at < 1) return s;
  return s.slice(0, at).replace(/\+.*$/, '') + s.slice(at);
}

function buildExcludedSets(env = process.env, { excludedUserIds, excludedEmails } = {}) {
  const uids = new Set(DEFAULT_EXCLUDED_USER_IDS.map((x) => x.toLowerCase()));
  const emails = new Set(DEFAULT_EXCLUDED_EMAILS.map(normalizeEmail));
  for (const raw of String(env?.PATHFINDR_EXCLUDED_USER_IDS || '').split(',')) {
    const clean = raw.trim().toLowerCase();
    if (clean) uids.add(clean);
  }
  for (const raw of String(env?.PATHFINDR_EXCLUDED_EMAILS || '').split(',')) {
    const clean = normalizeEmail(raw);
    if (clean) emails.add(clean);
  }
  for (const raw of excludedUserIds || []) {
    const clean = String(raw || '').trim().toLowerCase();
    if (clean) uids.add(clean);
  }
  for (const raw of excludedEmails || []) {
    const clean = normalizeEmail(raw);
    if (clean) emails.add(clean);
  }
  return { uids, emails };
}

function isExcludedOwnerIdentity({ id, user_id, email } = {}, sets = buildExcludedSets()) {
  const uid = String(id || user_id || '').trim().toLowerCase();
  if (uid && sets.uids.has(uid)) return true;
  const norm = normalizeEmail(email);
  if (norm && sets.emails.has(norm)) return true;
  return false;
}

function isQaSession(id, info = {}) {
  if (String(id || '').startsWith('s_deploy_qa')) return true;
  if (info.internal_owner === true) return true;
  const src = String(info.utm_source || '').toLowerCase();
  const camp = String(info.utm_campaign || '').toLowerCase();
  return src === 'qa' || camp === 'live_verify';
}

function normalizeSource(info = {}) {
  const src = String(info.utm_source || '').toLowerCase().trim();
  const ref = String(info.referrer_host || '').toLowerCase().trim();
  const iab = String(info.in_app_browser || '').toLowerCase().trim();
  const ch = String(info.channel || '').toLowerCase().trim();
  if (src) return src;
  if (iab === 'facebook' || /(^|\.)facebook\.com$|(^|\.)fb\.com$|(^|\.)m\.facebook\.com$|l\.facebook\.com|lm\.facebook\.com/.test(ref)) return 'facebook';
  if (iab === 'instagram' || /(^|\.)instagram\.com$|l\.instagram\.com/.test(ref)) return 'instagram';
  if (iab === 'tiktok' || /(^|\.)tiktok\.com$/.test(ref)) return 'tiktok';
  if (/(^|\.)youtube\.com$|youtu\.be$/.test(ref)) return 'youtube';
  if (/(^|\.)reddit\.com$|redd\.it$/.test(ref)) return 'reddit';
  if (/(^|\.)t\.co$|(^|\.)x\.com$|(^|\.)twitter\.com$/.test(ref)) return 'x';
  return ch || 'direct';
}

async function fetchRestRows(baseUrl, key, table, query, { fetcher = fetch, maxRows = 5000 } = {}) {
  const out = [];
  const pageSize = 1000;
  for (let offset = 0; offset < maxRows; offset += pageSize) {
    const res = await fetcher(`${baseUrl}/rest/v1/${table}?${query}&limit=${pageSize}&offset=${offset}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` }
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`Supabase ${table} (${res.status}): ${txt.slice(0, 160)}`);
    }
    const batch = await res.json();
    if (!Array.isArray(batch)) break;
    out.push(...batch);
    if (batch.length < pageSize) break;
  }
  return out;
}

async function fetchExactCount(baseUrl, key, table, filterQuery = '', { fetcher = fetch } = {}) {
  const qs = filterQuery ? `${filterQuery}&limit=1` : 'limit=1';
  const res = await fetcher(`${baseUrl}/rest/v1/${table}?select=id&${qs}`, {
    headers: { apikey: key, Authorization: `Bearer ${key}`, Prefer: 'count=exact' }
  });
  if (!res.ok) return null;
  const cr = res.headers.get('content-range') || '';
  const m = cr.match(/\/(\d+)$/);
  return m ? Number(m[1]) : null;
}

function summarizeTelemetry({ events = [], sessions = [], funnels = [], includeQa = false, env = process.env, excludedUserIds, excludedEmails } = {}) {
  const excludedSets = buildExcludedSets(env, { excludedUserIds, excludedEmails });
  const sessionMap = new Map();
  for (const s of sessions) {
    sessionMap.set(s.id, {
      id: s.id,
      user_id: s.user_id || null,
      started_at: s.started_at,
      info: { ...(s.device_info || {}) },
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
        info: {},
        steps: new Set(),
        events: []
      });
    }
    const sess = sessionMap.get(ev.session_id);
    if (ev.user_id && !sess.user_id) sess.user_id = ev.user_id;
    if (d.visitor_id && !sess.info.visitor_id) sess.info.visitor_id = d.visitor_id;
    if (d.internal_owner === true) sess.info.internal_owner = true;
    if (d.channel && (!sess.info.channel || sess.info.channel === 'direct' || sess.info.channel === 'unknown')) sess.info.channel = d.channel;
    if (d.device_type && (!sess.info.device_type || sess.info.device_type === 'unknown')) sess.info.device_type = d.device_type;
    if (d.utm_source && !sess.info.utm_source) sess.info.utm_source = d.utm_source;
    if (d.utm_medium && !sess.info.utm_medium) sess.info.utm_medium = d.utm_medium;
    if (d.utm_campaign && !sess.info.utm_campaign) sess.info.utm_campaign = d.utm_campaign;
    if (d.utm_content && !sess.info.utm_content) sess.info.utm_content = d.utm_content;
    if (d.referrer_host && !sess.info.referrer_host) sess.info.referrer_host = d.referrer_host;
    if (d.in_app_browser && !sess.info.in_app_browser) sess.info.in_app_browser = d.in_app_browser;
    if (d.browser && !sess.info.browser) sess.info.browser = d.browser;
    if (ev.event_name === 'page_view' && d.path && !sess.info.landing_path) sess.info.landing_path = d.path;
    sess.events.push(ev);
  }

  const excludedVisitorIds = new Set();
  if (!includeQa) {
    for (const s of sessionMap.values()) {
      const isOwner = s.info.internal_owner === true || isExcludedOwnerIdentity({ user_id: s.user_id }, excludedSets);
      if (isOwner && s.info.visitor_id) {
        excludedVisitorIds.add(String(s.info.visitor_id));
      }
    }
  }

  for (const [sid, s] of [...sessionMap.entries()]) {
    if (!includeQa) {
      const excludedByOwner =
        isExcludedOwnerIdentity({ user_id: s.user_id }, excludedSets) ||
        (s.info.visitor_id && excludedVisitorIds.has(String(s.info.visitor_id)));
      if (isQaSession(sid, s.info) || excludedByOwner) {
        sessionMap.delete(sid);
      }
    }
  }

  for (const f of funnels) {
    const s = sessionMap.get(f.session_id);
    if (s) s.steps.add(f.step);
  }

  const totals = {
    sessions: 0,
    events: 0,
    page_views: 0,
    engaged_sessions: 0,
    link_hub_views: 0,
    link_hub_clicks: 0,
    heavens_landed: 0,
    heavens_entered_sky: 0,
    heavens_birth_sky: 0,
    heavens_theme_changed: 0,
    heavens_shop_clicked: 0,
    heavens_signin_started: 0,
    heavens_checkout_started: 0,
    shop_viewed: 0,
    shop_configured: 0,
    shop_checkout_started: 0,
    stripe_redirected: 0,
    checkout_cancelled: 0,
    purchased: 0
  };

  const sourceMap = new Map();
  const pageMap = new Map();
  const deviceMap = new Map();
  const hubButtons = new Map();
  const clicksMap = new Map();
  const frictionMap = new Map();
  let totalErrors = 0;

  for (const s of sessionMap.values()) {
    for (const ev of s.events) {
      const d = ev.event_data || {};
      if (ev.event_name === 'page_view') {
        s.steps.add('site_landed');
        totals.page_views++;
        const pt = d.page_type || 'other';
        if (!pageMap.has(pt)) pageMap.set(pt, { page_type: pt, views: 0, sessions: new Set() });
        const p = pageMap.get(pt);
        p.views++;
        p.sessions.add(s.id);
        if (['studio', 'builder', 'maui_guide', 'shop'].includes(pt)) s.steps.add('viewed_product');
        if (d.app_surface === 'heavens' || pt === 'heavens') s.steps.add('heavens_landed');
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
      if (['studio_config_change', 'builder_config_change', 'builder_proof_approved', 'store_sky_configured'].includes(ev.event_name)) s.steps.add('configured_product');
      if (['studio_checkout_click', 'builder_checkout_click', 'store_checkout_click', 'heavens_initiate_checkout'].includes(ev.event_name)) s.steps.add('started_checkout');
      if (['studio_checkout_redirect', 'builder_checkout_redirect', 'store_checkout_opened', 'checkout_session_created'].includes(ev.event_name)) s.steps.add('redirected_stripe');
      if (ev.event_name === 'checkout_cancelled') s.steps.add('checkout_cancelled');
      if (['purchase_completed', 'receipt_purchase_verified', 'store_purchase_verified', 'heavens_purchase_verified'].includes(ev.event_name)) s.steps.add('purchased');

      if (['ui_click', 'contact_click', 'outbound_click', 'edition_card_click'].includes(ev.event_name)) {
        const k = `${d.page_type || 'other'} | ${d.label || d.edition || d.el_id || ev.event_name}`;
        clicksMap.set(k, (clicksMap.get(k) || 0) + 1);
      }
      if (['js_error', 'unhandled_rejection', 'image_error', 'studio_quote_error', 'studio_checkout_error', 'builder_quote_error', 'builder_checkout_error', 'rage_click', 'dead_click', 'checkout_cancelled'].includes(ev.event_name)) {
        const detail = d.label || d.error || d.message || d.reason || d.src || '-';
        const k = `${ev.event_name} | ${d.page_type || 'other'} | ${String(detail).slice(0, 80)}`;
        frictionMap.set(k, (frictionMap.get(k) || 0) + 1);
        if (['js_error', 'unhandled_rejection', 'studio_checkout_error', 'builder_checkout_error'].includes(ev.event_name)) {
          totalErrors++;
        }
      }
    }
    if (s.steps.has('embedded_stripe')) s.steps.add('redirected_stripe');
    if (s.steps.has('initiated_checkout')) s.steps.add('started_checkout');

    totals.sessions++;
    totals.events += s.events.length;
    if (s.steps.has('site_engaged')) totals.engaged_sessions++;
    if (s.steps.has('link_hub_viewed')) totals.link_hub_views++;
    if (s.steps.has('link_hub_clicked')) totals.link_hub_clicks++;
    if (s.steps.has('heavens_landed')) totals.heavens_landed++;
    if (s.steps.has('heavens_entered_sky')) totals.heavens_entered_sky++;
    if (s.steps.has('heavens_birth_sky_opened')) totals.heavens_birth_sky++;
    if (s.steps.has('heavens_theme_changed')) totals.heavens_theme_changed++;
    if (s.steps.has('heavens_shop_clicked')) totals.heavens_shop_clicked++;
    if (s.steps.has('heavens_signin_started')) totals.heavens_signin_started++;
    if (s.steps.has('heavens_checkout_started')) totals.heavens_checkout_started++;
    if (s.steps.has('viewed_product')) totals.shop_viewed++;
    if (s.steps.has('configured_product')) totals.shop_configured++;
    if (s.steps.has('started_checkout')) totals.shop_checkout_started++;
    if (s.steps.has('redirected_stripe')) totals.stripe_redirected++;
    if (s.steps.has('checkout_cancelled')) totals.checkout_cancelled++;
    if (s.steps.has('purchased')) totals.purchased++;

    const src = normalizeSource(s.info);
    if (!sourceMap.has(src)) {
      sourceMap.set(src, { source: src, sessions: 0, hub_views: 0, hub_clicks: 0, heavens_landed: 0, entered_sky: 0, shop_clicked: 0, shop_viewed: 0, checkouts: 0, purchased: 0 });
    }
    const sr = sourceMap.get(src);
    sr.sessions++;
    if (s.steps.has('link_hub_viewed')) sr.hub_views++;
    if (s.steps.has('link_hub_clicked')) sr.hub_clicks++;
    if (s.steps.has('heavens_landed')) sr.heavens_landed++;
    if (s.steps.has('heavens_entered_sky')) sr.entered_sky++;
    if (s.steps.has('heavens_shop_clicked')) sr.shop_clicked++;
    if (s.steps.has('viewed_product')) sr.shop_viewed++;
    if (s.steps.has('started_checkout') || s.steps.has('heavens_checkout_started')) sr.checkouts++;
    if (s.steps.has('purchased')) sr.purchased++;

    const seenBtn = new Set();
    for (const ev of s.events) {
      if (ev.event_name === 'link_hub_click') {
        const bSrc = String(ev.event_data?.utm_source || src).toLowerCase();
        const linkId = String(ev.event_data?.link_id || ev.event_data?.utm_content || 'unknown');
        const k = `${bSrc}::${linkId}`;
        if (!hubButtons.has(k)) hubButtons.set(k, { source: bSrc, link_id: linkId, clicks: 0, sessions: 0 });
        const item = hubButtons.get(k);
        item.clicks++;
        if (!seenBtn.has(k)) { seenBtn.add(k); item.sessions++; }
      }
    }

    const devKey = `${s.info.device_type || 'unknown'} / ${s.info.in_app_browser || s.info.browser || 'browser'}`;
    if (!deviceMap.has(devKey)) deviceMap.set(devKey, { device: devKey, sessions: 0, checkouts: 0, purchased: 0 });
    const dr = deviceMap.get(devKey);
    dr.sessions++;
    if (s.steps.has('started_checkout') || s.steps.has('heavens_checkout_started')) dr.checkouts++;
    if (s.steps.has('purchased')) dr.purchased++;
  }

  return {
    totals,
    by_source: [...sourceMap.values()].sort((a, b) => b.sessions - a.sessions).slice(0, 15),
    link_hub: {
      view_sessions: totals.link_hub_views,
      click_sessions: totals.link_hub_clicks,
      by_button: [...hubButtons.values()].sort((a, b) => b.clicks - a.clicks).slice(0, 15)
    },
    by_page: [...pageMap.values()].map((p) => ({ page_type: p.page_type, views: p.views, sessions: p.sessions.size })).sort((a, b) => b.views - a.views),
    by_device: [...deviceMap.values()].sort((a, b) => b.sessions - a.sessions).slice(0, 10),
    top_clicks: [...clicksMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([label, count]) => ({ label, count })),
    friction: {
      total_errors: totalErrors,
      top: [...frictionMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([signal, count]) => ({ signal, count }))
    }
  };
}

async function buildLiveSummary({ hours = 24, includeQa = false, env = process.env, fetcher = fetch } = {}) {
  const windowHours = Math.max(1, Math.min(168, Number(hours) || 24));
  const sinceIso = new Date(Date.now() - windowHours * 3600000).toISOString();
  const baseUrl = String(env.SUPABASE_URL || '').replace(/\/+$/, '');
  const key = String(env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!baseUrl || !key) {
    throw new Error('Main Supabase service credentials are not configured.');
  }

  const [events, sessions, funnels, printOrders] = await Promise.all([
    fetchRestRows(baseUrl, key, 'events', `select=session_id,user_id,event_name,event_data,platform,created_at&app_version=eq.telemetry-v1&created_at=gte.${encodeURIComponent(sinceIso)}&order=created_at.desc`, { fetcher }),
    fetchRestRows(baseUrl, key, 'analytics_sessions', `select=id,user_id,platform,device_info,started_at,total_duration_ms&app_version=eq.telemetry-v1&started_at=gte.${encodeURIComponent(sinceIso)}&order=started_at.desc`, { fetcher }).catch(() => []),
    fetchRestRows(baseUrl, key, 'funnels', `select=session_id,step,reached_at&reached_at=gte.${encodeURIComponent(sinceIso)}&order=reached_at.desc`, { fetcher }),
    fetchRestRows(baseUrl, key, 'print_orders', `select=id,status,amount_total_cents,edition,format,size,created_at,paid_at&created_at=gte.${encodeURIComponent(sinceIso)}&order=created_at.desc`, { fetcher, maxRows: 200 }).catch(() => [])
  ]);

  const excludedSets = buildExcludedSets(env);
  const telemetry = summarizeTelemetry({ events, sessions, funnels, includeQa, env });

  const paidOrders = printOrders.filter((o) => ['paid', 'submitted', 'in_production', 'shipped', 'fulfilled', 'delivered'].includes(String(o.status || '').toLowerCase()) || Boolean(o.paid_at));
  const printSummary = {
    total_created_window: printOrders.length,
    paid_window: paidOrders.length,
    paid_revenue_cents: paidOrders.reduce((sum, o) => sum + (Number(o.amount_total_cents) || 0), 0),
    recent: printOrders.slice(0, 10).map((o) => ({
      id: o.id,
      status: o.status,
      amount_cents: o.amount_total_cents || 0,
      edition: o.edition || null,
      format: o.format || null,
      size: o.size || null,
      created_at: o.created_at
    }))
  };

  let heavensAccounts = null;
  const hUrl = String(env.HEAVENS_SUPABASE_URL || '').replace(/\/+$/, '');
  const hKey = String(env.HEAVENS_SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (hUrl && hKey) {
    const [allUsers, recentTxRaw] = await Promise.all([
      fetchRestRows(hUrl, hKey, 'users', 'select=id,email,heavens_full_folio,created_at&order=created_at.desc', { fetcher, maxRows: 5000 }).catch(() => null),
      fetchRestRows(hUrl, hKey, 'transactions', `select=id,user_id,email,product_id,amount,status,created_at&created_at=gte.${encodeURIComponent(sinceIso)}&order=created_at.desc`, { fetcher, maxRows: 200 }).catch(() => [])
    ]);
    let totalUsers = null;
    let newUsers = null;
    let totalFolio = null;
    if (Array.isArray(allUsers)) {
      const filteredUsers = includeQa
        ? allUsers
        : allUsers.filter((u) => !isExcludedOwnerIdentity({ id: u.id, email: u.email }, excludedSets));
      totalUsers = filteredUsers.length;
      newUsers = filteredUsers.filter((u) => u.created_at && String(u.created_at) >= sinceIso).length;
      totalFolio = filteredUsers.filter((u) => Boolean(u.heavens_full_folio)).length;
    } else {
      const uidFilter = !includeQa && excludedSets.uids.size
        ? `id=not.in.(${[...excludedSets.uids].join(',')})`
        : '';
      const joinFilter = (a, b) => [a, b].filter(Boolean).join('&');
      [totalUsers, newUsers, totalFolio] = await Promise.all([
        fetchExactCount(hUrl, hKey, 'users', uidFilter, { fetcher }).catch(() => null),
        fetchExactCount(hUrl, hKey, 'users', joinFilter(uidFilter, `created_at=gte.${encodeURIComponent(sinceIso)}`), { fetcher }).catch(() => null),
        fetchExactCount(hUrl, hKey, 'users', joinFilter(uidFilter, 'heavens_full_folio=eq.true'), { fetcher }).catch(() => null)
      ]);
    }
    const recentTx = (includeQa
      ? recentTxRaw
      : recentTxRaw.filter((t) => !isExcludedOwnerIdentity({ user_id: t.user_id, email: t.email }, excludedSets))
    ).map((t) => ({
      id: t.id,
      product_key: t.product_id || t.product_key || null,
      amount_cents: Number(t.amount ?? t.amount_cents ?? 0),
      status: t.status,
      created_at: t.created_at
    }));
    heavensAccounts = {
      total_users: totalUsers,
      new_users_window: newUsers,
      total_full_folio: totalFolio,
      transactions_window: recentTx.length,
      transactions_revenue_cents: recentTx.reduce((sum, t) => sum + (Number(t.amount_cents) || 0), 0),
      recent_transactions: recentTx.slice(0, 10)
    };
  }

  return {
    ok: true,
    window_hours: windowHours,
    since_iso: sinceIso,
    generated_at: new Date().toISOString(),
    ...telemetry,
    print_orders: printSummary,
    heavens_accounts: heavensAccounts
  };
}

module.exports = {
  summarizeTelemetry,
  buildLiveSummary,
  normalizeSource,
  normalizeEmail,
  isExcludedOwnerIdentity,
  DEFAULT_EXCLUDED_USER_IDS,
  DEFAULT_EXCLUDED_EMAILS
};
