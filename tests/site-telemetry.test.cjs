'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const Tracking = require('../prints/server/tracking.cjs');
const handler = require('../api/print-campaign-event.js');
const FunnelReport = require('../scripts/funnel-report.cjs');

test('sanitizePath strips bearer tokens, click IDs, and PII while preserving safe catalog params', () => {
  assert.equal(
    Tracking.sanitizePath('/prints/receipt?id=ord_123&token=deadbeef0123456789abcdef01234567'),
    '/prints/receipt?id=ord_123'
  );
  assert.equal(
    Tracking.sanitizePath('/prints/studio?edition=maui-1942-geology&utm_source=meta&fbclid=IwAR_secret123&email=test@example.com'),
    '/prints/studio?edition=maui-1942-geology&utm_source=meta'
  );
});

test('sanitizeTelemetryEvent redacts emails and long hex tokens and rejects invalid event names', () => {
  assert.equal(Tracking.sanitizeTelemetryEvent({ event_name: 'BAD<script>', session_id: 's_1' }), null);
  assert.equal(Tracking.sanitizeTelemetryEvent({ event_name: 'page_view' }), null);
  const clean = Tracking.sanitizeTelemetryEvent({
    session_id: 's_abc_123',
    event_name: 'ui_click',
    platform: 'web_prints',
    event_data: {
      label: 'Email bob@example.com with token 0123456789abcdef0123456789abcdef',
      token: 'should_be_dropped',
      edition: 'maui-1942-geology',
      x_pct: 42.123456
    }
  });
  assert.equal(clean.event_name, 'ui_click');
  assert.equal(clean.event_data.token, undefined);
  assert.ok(!clean.event_data.label.includes('bob@example.com'));
  assert.ok(!clean.event_data.label.includes('0123456789abcdef0123456789abcdef'));
  assert.equal(clean.event_data.edition, 'maui-1942-geology');
  assert.equal(clean.event_data.x_pct, 42.123);
});

test('recordBatch upserts session, inserts events and deduplicated funnel steps to Supabase REST', async () => {
  const calls = [];
  const fakeFetch = async (url, init) => {
    calls.push({ url, method: init.method, headers: init.headers, body: JSON.parse(init.body) });
    return { ok: true, status: 201, text: async () => '' };
  };
  const env = { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'srv_key' };
  const result = await Tracking.recordBatch({
    session: { id: 's_test_1', platform: 'web_prints', total_duration_ms: 15200, device_info: { channel: 'meta_ads', device_type: 'mobile' } },
    events: [
      { event_name: 'page_view', event_data: { page_type: 'studio', edition: 'maui-1942-geology' } },
      { event_name: 'studio_gallery_step', event_data: { method: 'swipe', shot_index: 1 } }
    ],
    funnels: ['site_landed', 'viewed_product', 'site_landed', 'bogus_step']
  }, { headers: { 'x-vercel-ip-country': 'US', 'x-vercel-ip-country-region': 'HI' } }, { env, fetcher: fakeFetch });

  assert.equal(result.recorded, true);
  assert.deepEqual(result.counts, { session: 1, events: 2, funnels: 2 });
  assert.equal(calls.length, 3);
  const sessCall = calls.find((c) => c.url.includes('/rest/v1/analytics_sessions'));
  assert.ok(sessCall.url.includes('on_conflict=id'));
  assert.equal(sessCall.body[0].device_info.country, 'US');
  assert.equal(sessCall.body[0].device_info.region, 'HI');
  const funnelCall = calls.find((c) => c.url.includes('/rest/v1/funnels'));
  assert.deepEqual(funnelCall.body.map((r) => r.step), ['site_landed', 'viewed_product']);
});

test('api/print-campaign-event handles OPTIONS, rejects GET/oversized, and fails open on malformed JSON', async () => {
  const run = async (req) => {
    const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { this.body = b; } };
    await handler(req, res);
    return res;
  };
  const opt = await run({ method: 'OPTIONS', headers: {} });
  assert.equal(opt.statusCode, 204);
  const get = await run({ method: 'GET', headers: {} });
  assert.equal(get.statusCode, 405);
  const big = await run({ method: 'POST', headers: { 'content-length': '70000' }, body: '{}' });
  assert.equal(big.statusCode, 413);
  const bad = await run({ method: 'POST', headers: {}, body: '{not-json' });
  assert.equal(bad.statusCode, 200);
  assert.deepEqual(JSON.parse(bad.body), { ok: true });
});

test('telemetry.js initializes session, detects Meta IG IAB, scrubs URL tokens, tracks clicks/scroll/exit', () => {
  const localMap = new Map();
  const sessionMap = new Map();
  const beacons = [];
  const fetches = [];
  const docListeners = {};
  const winListeners = {};
  const makeStorage = (m) => ({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) });
  class FakeElement {
    constructor(tag, attrs = {}) {
      this.tagName = tag.toUpperCase();
      this.id = attrs.id || '';
      this.className = attrs.className || '';
      this.textContent = attrs.textContent || '';
      this.dataset = attrs.dataset || {};
      this.attrs = attrs;
      this.parentElement = attrs.parentElement || null;
      this.classList = { contains: (c) => this.className.split(/\s+/).includes(c) };
    }
    getAttribute(k) { return this.attrs[k] ?? null; }
    matches(sel) {
      if (sel.includes('disabled')) return Boolean(this.attrs.disabled);
      if (sel.includes('img')) return this.tagName === 'IMG';
      return false;
    }
    closest(sel) {
      let cur = this;
      while (cur) {
        if (sel.includes('button') && cur.tagName === 'BUTTON') return cur;
        if (sel.includes('a[href]') && cur.tagName === 'A' && cur.attrs.href) return cur;
        cur = cur.parentElement;
      }
      return null;
    }
  }
  const document = {
    title: 'Maui 1942 · Pathfindr Prints',
    referrer: 'https://l.instagram.com/',
    readyState: 'complete',
    visibilityState: 'visible',
    body: new FakeElement('body'),
    documentElement: { scrollHeight: 3000 },
    querySelectorAll: () => [],
    addEventListener(type, fn) { (docListeners[type] ||= []).push(fn); }
  };
  const BlobMock = class { constructor(parts) { this.text = parts.join(''); } };
  const context = {
    URL,
    URLSearchParams,
    Blob: BlobMock,
    Element: FakeElement,
    crypto: require('node:crypto').webcrypto,
    performance: { now: () => 500, getEntriesByType: () => [] },
    innerWidth: 390,
    innerHeight: 844,
    scrollY: 0,
    screen: { width: 390, height: 844 },
    devicePixelRatio: 3,
    location: new URL('https://www.pathfindr.world/prints/studio?edition=maui-1942-geology&fbclid=secret123&utm_source=ig&utm_campaign=xmas26&checkout=cancelled'),
    localStorage: makeStorage(localMap),
    sessionStorage: makeStorage(sessionMap),
    navigator: {
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Instagram 350.0.0',
      maxTouchPoints: 5,
      language: 'en-US',
      sendBeacon: (url, blob) => { beacons.push({ url, payload: JSON.parse(blob.text) }); return true; }
    },
    fetch: async (url, init) => { fetches.push({ url, payload: JSON.parse(init.body) }); return { ok: true }; },
    setInterval: () => 1,
    setTimeout: () => 1,
    clearTimeout: () => {},
    document,
    addEventListener(type, fn) { (winListeners[type] ||= []).push(fn); }
  };
  context.window = context;

  vm.runInNewContext(fs.readFileSync('prints/telemetry.js', 'utf8'), context);

  const id = context.PathfindrTelemetry.identity();
  assert.ok(id.pf_sid.startsWith('s_'));
  assert.ok(id.pf_vid.startsWith('v_'));
  assert.equal(id.channel, 'meta_ads');
  assert.equal(id.in_app_browser, 'instagram');
  assert.equal(id.utm_campaign, 'xmas26');

  // Simulate scroll to 60%, button click, dead click on disabled button, and rage click
  context.scrollY = 1400;
  for (const fn of winListeners.scroll || []) fn();

  const buyBtn = new FakeElement('button', { id: 'studio-buy', textContent: 'Continue to checkout', disabled: true });
  for (let i = 0; i < 3; i++) {
    for (const fn of docListeners.click || []) fn({ target: buyBtn, clientX: 200, clientY: 500 });
  }
  const telLink = new FakeElement('a', { href: 'tel:+18082507337', textContent: '808-250-7337' });
  for (const fn of docListeners.click || []) fn({ target: telLink, clientX: 100, clientY: 600 });

  // Trigger pagehide exit beacon
  for (const fn of winListeners.pagehide || []) fn();

  assert.ok(fetches.length >= 1, 'urgent events flushed immediately via fetch');
  assert.ok(beacons.length >= 1, 'exit events flushed via sendBeacon');
  const allEvents = [...fetches, ...beacons].flatMap((b) => b.payload.events || []);
  const names = allEvents.map((e) => e.event_name);
  assert.ok(names.includes('page_view'));
  assert.ok(names.includes('checkout_cancelled'));
  assert.ok(names.includes('scroll_milestone'));
  assert.ok(names.includes('dead_click'));
  assert.ok(names.includes('rage_click'));
  assert.ok(names.includes('contact_click'));
  assert.ok(names.includes('page_exit'));

  // Verify fbclid never leaked into stored event path
  const pv = allEvents.find((e) => e.event_name === 'page_view');
  assert.ok(!pv.event_data.path.includes('fbclid'));
  assert.equal(pv.event_data.edition, 'maui-1942-geology');
});

test('funnel-report analyzer computes conversion funnel, friction, and HTML dashboard', () => {
  const now = new Date().toISOString();
  const report = FunnelReport.analyze({
    sessions: [
      { id: 's1', started_at: now, total_duration_ms: 45000, device_info: { channel: 'meta_ads', device_type: 'mobile', in_app_browser: 'instagram' } },
      { id: 's2', started_at: now, total_duration_ms: 4000, device_info: { channel: 'meta_ads', device_type: 'desktop', browser: 'safari' } }
    ],
    funnels: [
      { session_id: 's1', step: 'site_landed' },
      { session_id: 's1', step: 'viewed_product' },
      { session_id: 's1', step: 'started_checkout' },
      { session_id: 's1', step: 'purchased' },
      { session_id: 's2', step: 'site_landed' }
    ],
    events: [
      { session_id: 's1', event_name: 'page_view', created_at: now, event_data: { page_type: 'studio', edition: 'maui-1942-geology', channel: 'meta_ads' } },
      { session_id: 's1', event_name: 'studio_checkout_click', created_at: now, event_data: { page_type: 'studio', edition: 'maui-1942-geology', total_cents: 13900 } },
      { session_id: 's1', event_name: 'purchase_completed', created_at: now, event_data: { edition: 'maui-1942-geology', amount_total_cents: 13900 } },
      { session_id: 's2', event_name: 'page_view', created_at: now, event_data: { page_type: 'home', channel: 'meta_ads' } },
      { session_id: 's2', event_name: 'rage_click', created_at: now, event_data: { page_type: 'home', label: 'Hero photo' } }
    ]
  });
  assert.equal(report.totalSessions, 2);
  assert.equal(report.funnelStats.find((f) => f.step === 'site_landed').count, 2);
  assert.equal(report.funnelStats.find((f) => f.step === 'purchased').count, 1);
  assert.equal(report.topFriction.length, 1);
  const html = FunnelReport.buildHtmlDashboard(report, { days: 7 });
  assert.ok(html.includes('Pathfindr Conversion Funnel'));
  assert.ok(html.includes('maui-1942-geology'));
});

function runTelemetryInVm({ url, referrer = '', userAgent = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1' }) {
  const localMap = new Map();
  const sessionMap = new Map();
  const beacons = [];
  const fetches = [];
  const winListeners = {};
  const makeStorage = (m) => ({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) });
  const document = {
    title: 'Pathfindr Prints',
    referrer,
    readyState: 'complete',
    visibilityState: 'visible',
    body: { addEventListener() {} },
    documentElement: { scrollHeight: 2000 },
    querySelectorAll: () => [],
    addEventListener() {}
  };
  const BlobMock = class { constructor(parts) { this.text = parts.join(''); } };
  const context = {
    URL,
    URLSearchParams,
    Blob: BlobMock,
    Element: class {},
    crypto: require('node:crypto').webcrypto,
    performance: { now: () => 100, getEntriesByType: () => [] },
    innerWidth: 390,
    innerHeight: 844,
    scrollY: 0,
    screen: { width: 390, height: 844 },
    devicePixelRatio: 3,
    location: new URL(url),
    localStorage: makeStorage(localMap),
    sessionStorage: makeStorage(sessionMap),
    navigator: {
      userAgent,
      maxTouchPoints: 5,
      language: 'en-US',
      sendBeacon: (u, blob) => { beacons.push({ url: u, payload: JSON.parse(blob.text) }); return true; }
    },
    fetch: async (u, init) => { fetches.push({ url: u, payload: JSON.parse(init.body) }); return { ok: true }; },
    setInterval: () => 1,
    setTimeout: () => 1,
    clearTimeout: () => {},
    document,
    addEventListener(type, fn) { (winListeners[type] ||= []).push(fn); }
  };
  context.window = context;
  vm.runInNewContext(fs.readFileSync('prints/telemetry.js', 'utf8'), context);
  for (const fn of winListeners.pagehide || []) fn();
  return { id: context.PathfindrTelemetry.identity(), batches: [...fetches, ...beacons] };
}

test('telemetry.js classifies Reddit organic, Reddit iOS IAB (no referrer), Reddit DM, and Reddit Ads', () => {
  const androidApp = runTelemetryInVm({
    url: 'https://www.pathfindr.world/',
    referrer: 'android-app://com.reddit.frontpage/'
  });
  assert.equal(androidApp.id.channel, 'reddit_organic');
  assert.equal(androidApp.id.referrer_host, 'com.reddit.frontpage');

  const iosIab = runTelemetryInVm({
    url: 'https://www.pathfindr.world/prints/studio?edition=hawaii-1945-geology',
    referrer: '',
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Reddit/Version 2026.12.0'
  });
  assert.equal(iosIab.id.in_app_browser, 'reddit');
  assert.equal(iosIab.id.channel, 'reddit_organic');

  const dm = runTelemetryInVm({
    url: 'https://www.pathfindr.world/prints/studio?edition=hawaii-1945-geology&utm_source=reddit&utm_medium=dm&utm_campaign=r_bigisland'
  });
  assert.equal(dm.id.channel, 'reddit_dm');
  assert.equal(dm.id.utm_medium, 'dm');
  assert.equal(dm.id.utm_campaign, 'r_bigisland');
  const dmPv = dm.batches.flatMap((b) => b.payload.events || []).find((e) => e.event_name === 'page_view');
  assert.equal(dmPv.event_data.utm_medium, 'dm');

  const rdtAd = runTelemetryInVm({
    url: 'https://www.pathfindr.world/prints/?rdt_cid=secret_click_999&utm_source=reddit&utm_medium=cpc'
  });
  assert.equal(rdtAd.id.channel, 'reddit_ads');
  const adPv = rdtAd.batches.flatMap((b) => b.payload.events || []).find((e) => e.event_name === 'page_view');
  assert.ok(!adPv.event_data.path.includes('rdt_cid'));
});

test('funnel-report promotes legacy Reddit referrers, filters --channel=reddit, excludes QA, and outputs byReddit', () => {
  const now = new Date().toISOString();
  const report = FunnelReport.analyze({
    sessions: [],
    funnels: [
      { session_id: 's_rdt_old', step: 'site_landed' },
      { session_id: 's_rdt_old', step: 'site_engaged' },
      { session_id: 's_rdt_dm', step: 'site_landed' },
      { session_id: 's_rdt_dm', step: 'viewed_product' },
      { session_id: 's_qa', step: 'site_landed' }
    ],
    events: [
      { session_id: 's_rdt_old', event_name: 'page_view', created_at: now, event_data: { page_type: 'home', channel: 'social_organic', referrer_host: 'com.reddit.frontpage', device_type: 'mobile' } },
      { session_id: 's_rdt_dm', event_name: 'page_view', created_at: now, event_data: { page_type: 'studio', channel: 'reddit_dm', utm_source: 'reddit', utm_medium: 'dm', utm_campaign: 'r_bigisland', device_type: 'mobile' } },
      { session_id: 's_meta', event_name: 'page_view', created_at: now, event_data: { page_type: 'shop', channel: 'meta_ads', device_type: 'mobile' } },
      { session_id: 's_qa', event_name: 'page_view', created_at: now, event_data: { page_type: 'studio', channel: 'direct', utm_source: 'qa', utm_campaign: 'live_verify', device_type: 'desktop' } }
    ],
    channelFilter: 'reddit'
  });
  assert.equal(report.totalSessions, 2);
  assert.equal(report.byReddit.length, 2);
  assert.ok(report.byChannel.some((c) => c.key === 'reddit_organic' && c.sessions === 1));
  assert.ok(report.byChannel.some((c) => c.key === 'reddit_dm' && c.sessions === 1));
  const html = FunnelReport.buildHtmlDashboard(report, { days: 7, channel: 'reddit' });
  assert.ok(html.includes('Reddit Breakdown'));
  assert.ok(html.includes('r_bigisland'));
});

test('every public HTML page loads /prints/telemetry.js', () => {
  const pages = [
    'prints/home-root.html',
    'prints/index.html',
    'prints/studio.html',
    'prints/builder.html',
    'prints/islands.html',
    'prints/hawaii.html',
    'prints/maui-guide.html',
    'prints/canvas-demo.html',
    'prints/policies.html',
    'prints/references.html',
    'prints/receipt.html',
    'prints/mug.html',
    'heavens/index.html',
    'links/index.html',
    'game/index.html',
    'index.html'
  ];
  for (const file of pages) {
    const html = fs.readFileSync(file, 'utf8');
    assert.ok(html.includes('/prints/telemetry.js'), `Missing /prints/telemetry.js in ${file}`);
  }
});

test('FUNNEL_STEPS covers link hub, heavens, shop, and embedded checkout milestones', () => {
  for (const step of [
    'link_hub_viewed', 'link_hub_clicked',
    'heavens_landed', 'heavens_entered_sky', 'heavens_birth_sky_opened',
    'heavens_theme_changed', 'heavens_shop_clicked', 'heavens_signin_started',
    'heavens_checkout_started', 'embedded_stripe', 'initiated_checkout',
    'waitlist_signup', 'purchased'
  ]) {
    assert.ok(Tracking.FUNNEL_STEPS.has(step), `Missing funnel step: ${step}`);
  }
});

test('analytics-providers.js enforces GPC/minor opt-out, US cookieless default, and PII scrubbing', () => {
  const src = fs.readFileSync('analytics-providers.js', 'utf8');
  const makeCtx = ({ region = 'US', decided = false, analytics = false, isMinor = false, gpc = false, host = 'www.pathfindr.world' }) => {
    const ctx = {
      URLSearchParams,
      location: { hostname: host, search: '' },
      navigator: { onLine: true, globalPrivacyControl: gpc, doNotTrack: '0' },
      document: { readyState: 'complete', querySelector: () => null, addEventListener() {}, createElement: () => ({}), getElementsByTagName: () => [{ parentNode: { insertBefore() {} } }] },
      PathfindrConfig: { analytics: { posthogKey: '', clarityId: '' } },
      PathfindrConsent: { getState: () => ({ region, decided, analytics, isMinor, gpcApplied: gpc }), onChange() {} },
      setTimeout: (fn) => { fn(); return 1; },
    };
    ctx.window = ctx;
    vm.runInNewContext(src, ctx);
    return ctx.PathfindrAnalyticsBridge;
  };
  assert.equal(makeCtx({ region: 'US', decided: false }).getMode(), 'cookieless');
  assert.equal(makeCtx({ region: 'EEA_UK_CH', decided: false }).getMode(), 'off');
  assert.equal(makeCtx({ region: 'EEA_UK_CH', decided: true, analytics: true }).getMode(), 'full');
  assert.equal(makeCtx({ region: 'US', decided: true, analytics: false }).getMode(), 'off');
  assert.equal(makeCtx({ region: 'US', decided: true, analytics: true, isMinor: true }).getMode(), 'off');
  assert.equal(makeCtx({ region: 'US', decided: true, analytics: true, gpc: true }).getMode(), 'off');
  assert.equal(makeCtx({ host: 'localhost' }).getMode(), 'off');

  const scrubbed = makeCtx({}).sanitizeProps({
    utm_source: 'instagram',
    email: 'a@b.com',
    birth_date: '1990-01-01',
    token: 'secret',
    note: 'reach bob@example.com or 0123456789abcdef0123456789abcdef'
  });
  assert.equal(scrubbed.utm_source, 'instagram');
  assert.equal(scrubbed.email, undefined);
  assert.equal(scrubbed.birth_date, undefined);
  assert.equal(scrubbed.token, undefined);
  assert.ok(!scrubbed.note.includes('bob@example.com'));
  assert.ok(!scrubbed.note.includes('0123456789abcdef0123456789abcdef'));
});

test('telemetry.js exposes getAttribution, decorateUrl, and emits heavens_landed on root heavens surface', () => {
  const localMap = new Map();
  const sessionMap = new Map();
  const fetches = [];
  const makeStorage = (m) => ({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) });
  const ctx = {
    URL,
    URLSearchParams,
    Blob: class { constructor(p) { this.text = p.join(''); } },
    Element: class {},
    crypto: require('node:crypto').webcrypto,
    performance: { now: () => 50, getEntriesByType: () => [] },
    innerWidth: 390,
    innerHeight: 844,
    scrollY: 0,
    screen: { width: 390, height: 844 },
    devicePixelRatio: 2,
    location: new URL('https://www.pathfindr.world/?utm_source=tiktok&utm_medium=bio&utm_campaign=see_the_stars&utm_content=try_free_browser'),
    localStorage: makeStorage(localMap),
    sessionStorage: makeStorage(sessionMap),
    navigator: { userAgent: 'Mozilla/5.0', maxTouchPoints: 5, language: 'en-US' },
    fetch: async (u, init) => { fetches.push(JSON.parse(init.body)); return { ok: true }; },
    setInterval: () => 1,
    setTimeout: () => 1,
    clearTimeout: () => {},
    document: {
      title: 'Map of the Heavens',
      referrer: '',
      readyState: 'complete',
      visibilityState: 'visible',
      body: { addEventListener() {} },
      documentElement: { scrollHeight: 1000 },
      querySelector: (sel) => sel.includes('pathfindr-app-surface') ? { getAttribute: () => 'heavens' } : null,
      querySelectorAll: () => [],
      addEventListener() {}
    },
    addEventListener() {}
  };
  ctx.window = ctx;
  vm.runInNewContext(fs.readFileSync('prints/telemetry.js', 'utf8'), ctx);
  const attr = ctx.PathfindrTelemetry.getAttribution();
  assert.equal(attr.utm_source, 'tiktok');
  assert.equal(attr.channel, 'social_organic');
  assert.equal(
    ctx.PathfindrTelemetry.decorateUrl('/prints/?product=tarot'),
    '/prints/?product=tarot&utm_source=tiktok&utm_medium=bio&utm_campaign=see_the_stars&utm_content=try_free_browser'
  );
  ctx.PathfindrTelemetry.flush(false, false);
  const names = fetches.flatMap((b) => (b.events || []).map((e) => e.event_name));
  const steps = fetches.flatMap((b) => b.funnels || []);
  assert.ok(names.includes('heavens_landed'));
  assert.ok(steps.includes('heavens_landed'));
});

test('funnel-report computes social attribution, link hub CTR, and heavens funnel', () => {
  const now = new Date().toISOString();
  const report = FunnelReport.analyze({
    sessions: [],
    funnels: [],
    events: [
      { session_id: 's_ig1', event_name: 'link_hub_view', created_at: now, event_data: { page_type: 'links', utm_source: 'instagram', channel: 'social_organic' } },
      { session_id: 's_ig1', event_name: 'link_hub_click', created_at: now, event_data: { page_type: 'links', utm_source: 'instagram', link_id: 'try_free_browser' } },
      { session_id: 's_ig1', event_name: 'heavens_landed', created_at: now, event_data: { page_type: 'heavens', utm_source: 'instagram' } },
      { session_id: 's_ig1', event_name: 'heavens_entered_sky', created_at: now, event_data: { page_type: 'heavens', utm_source: 'instagram' } },
      { session_id: 's_ig1', event_name: 'heavens_shop_clicked', created_at: now, event_data: { page_type: 'heavens', utm_source: 'instagram' } },
      { session_id: 's_ig1', event_name: 'store_viewed', created_at: now, event_data: { page_type: 'shop', utm_source: 'instagram' } },
      { session_id: 's_ig1', event_name: 'store_purchase_verified', created_at: now, event_data: { page_type: 'shop', utm_source: 'instagram' } }
    ]
  });
  assert.equal(report.bySocialSource.find((r) => r.source === 'instagram').hub_views, 1);
  assert.equal(report.linkHubRows[0].ctr, '100.0%');
  assert.equal(report.heavensFunnelStats.find((f) => f.step === 'heavens_entered_sky').count, 1);
  assert.equal(report.heavensFunnelStats.find((f) => f.step === 'purchased').count, 1);
});

test('funnel-summary aggregates facebook/social sessions and rejects invalid x-report-key', async () => {
  const { summarizeTelemetry } = require('../prints/server/funnel-summary.cjs');
  const now = new Date().toISOString();
  const out = summarizeTelemetry({
    sessions: [
      { id: 's_fb1', started_at: now, device_info: { utm_source: 'facebook', device_type: 'mobile', in_app_browser: 'facebook' } },
      { id: 's_deploy_qa_1', started_at: now, device_info: { utm_source: 'qa' } }
    ],
    funnels: [
      { session_id: 's_fb1', step: 'heavens_landed' },
      { session_id: 's_fb1', step: 'heavens_entered_sky' }
    ],
    events: [
      { session_id: 's_fb1', event_name: 'link_hub_view', created_at: now, event_data: { page_type: 'links', utm_source: 'facebook' } },
      { session_id: 's_fb1', event_name: 'link_hub_click', created_at: now, event_data: { page_type: 'links', utm_source: 'facebook', link_id: 'try_free_browser' } },
      { session_id: 's_fb1', event_name: 'page_view', created_at: now, event_data: { page_type: 'heavens', app_surface: 'heavens' } }
    ]
  });
  assert.equal(out.totals.sessions, 1);
  assert.equal(out.totals.heavens_landed, 1);
  assert.equal(out.totals.heavens_entered_sky, 1);
  assert.equal(out.by_source[0].source, 'facebook');
  assert.equal(out.link_hub.by_button[0].link_id, 'try_free_browser');

  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { this.body = b; } };
  await handler({ method: 'GET', headers: { 'x-report-key': 'wrong-key' }, url: '/api/print-campaign-event?hours=24' }, res);
  assert.equal(res.statusCode, 403);
});

test('telemetry.js suppresses tracking for Kyle owner accounts (submerg5d, pathfindr.game, Apple relay, stayautomatic) and tags mid-session sign-in', () => {
  const makeStorage = (m) => ({
    get length() { return m.size; },
    key: (i) => Array.from(m.keys())[i] ?? null,
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k)
  });

  for (const ownerEmail of [
    'submerg5d@gmail.com',
    'pathfindr.game@gmail.com',
    '6wtt2p9vy8@privaterelay.appleid.com',
    'kyle@stayautomatic.com',
    'kyle+qa20261221@stayautomatic.com'
  ]) {
    const localMap = new Map([
      ['sb-muhoktuvudgtrtavrtmq-auth-token', JSON.stringify({ user: { id: '00000000-0000-0000-0000-000000000000', email: ownerEmail } })]
    ]);
    const sessionMap = new Map();
    const fetches = [];
    const beacons = [];
    const vaEvents = [];
    const ctx = {
      URL,
      URLSearchParams,
      Blob: class { constructor(p) { this.text = p.join(''); } },
      Element: class {},
      crypto: require('node:crypto').webcrypto,
      performance: { now: () => 50, getEntriesByType: () => [] },
      innerWidth: 1440,
      innerHeight: 900,
      scrollY: 0,
      screen: { width: 1440, height: 900 },
      devicePixelRatio: 2,
      location: new URL('https://www.pathfindr.world/heavens/'),
      localStorage: makeStorage(localMap),
      sessionStorage: makeStorage(sessionMap),
      navigator: {
        userAgent: 'Mozilla/5.0',
        maxTouchPoints: 0,
        language: 'en-US',
        sendBeacon: (u, b) => { beacons.push(JSON.parse(b.text)); return true; }
      },
      fetch: async (u, init) => { fetches.push(JSON.parse(init.body)); return { ok: true }; },
      va: (...args) => vaEvents.push(args),
      setInterval: () => 1,
      setTimeout: () => 1,
      clearTimeout: () => {},
      document: {
        title: 'Map of the Heavens',
        referrer: '',
        readyState: 'complete',
        visibilityState: 'visible',
        body: { addEventListener() {} },
        documentElement: { scrollHeight: 1000 },
        querySelector: () => null,
        querySelectorAll: () => [],
        addEventListener() {}
      },
      addEventListener() {}
    };
    ctx.window = ctx;
    vm.runInNewContext(fs.readFileSync('prints/telemetry.js', 'utf8'), ctx);
    assert.equal(ctx.PathfindrTelemetry.isInternalExcluded(), true, `Expected exclusion for ${ownerEmail}`);
    assert.equal(ctx.PathfindrTelemetry.isAllowed(), false);
    ctx.PathfindrTelemetry.track('heavens_entered_sky', { mode: 'live' }, { urgent: true });
    ctx.PathfindrTelemetry.flush(true, true);
    assert.equal(fetches.length, 0, `Zero fetches should be sent for ${ownerEmail}`);
    assert.equal(beacons.length, 0, `Zero beacons should be sent for ${ownerEmail}`);
    assert.equal(vaEvents.length, 0, `Zero Vercel Analytics events should fire for ${ownerEmail}`);
    assert.equal(localMap.get('pf_internal_owner_v1'), '1');
  }

  // Mid-session sign-in on a clean browser marks the session as internal_owner and halts further events
  const localMap = new Map();
  const sessionMap = new Map();
  const beacons = [];
  const fetches = [];
  const ctx = {
    URL,
    URLSearchParams,
    Blob: class { constructor(p) { this.text = p.join(''); } },
    Element: class {},
    crypto: require('node:crypto').webcrypto,
    performance: { now: () => 50, getEntriesByType: () => [] },
    innerWidth: 390,
    innerHeight: 844,
    scrollY: 0,
    screen: { width: 390, height: 844 },
    devicePixelRatio: 2,
    location: new URL('https://www.pathfindr.world/heavens/'),
    localStorage: makeStorage(localMap),
    sessionStorage: makeStorage(sessionMap),
    navigator: {
      userAgent: 'Mozilla/5.0',
      maxTouchPoints: 5,
      language: 'en-US',
      sendBeacon: (u, b) => { beacons.push(JSON.parse(b.text)); return true; }
    },
    fetch: async (u, init) => { fetches.push(JSON.parse(init.body)); return { ok: true }; },
    setInterval: () => 1,
    setTimeout: () => 1,
    clearTimeout: () => {},
    document: {
      title: 'Map of the Heavens',
      referrer: '',
      readyState: 'complete',
      visibilityState: 'visible',
      body: { addEventListener() {} },
      documentElement: { scrollHeight: 1000 },
      querySelector: () => null,
      querySelectorAll: () => [],
      addEventListener() {}
    },
    addEventListener() {}
  };
  ctx.window = ctx;
  vm.runInNewContext(fs.readFileSync('prints/telemetry.js', 'utf8'), ctx);
  ctx.PathfindrTelemetry.flush(false, false);
  assert.equal(fetches.length, 1);
  assert.equal(ctx.PathfindrTelemetry.identifyUser({ id: '599b69b4-851a-457f-88c6-015a58f09bb9', email: 'submerg5d@gmail.com' }), true);
  assert.equal(beacons.length, 1);
  assert.equal(beacons[0].session.device_info.internal_owner, true);
  assert.equal(beacons[0].events.length, 0);
  ctx.PathfindrTelemetry.track('heavens_birth_sky_opened', {}, { urgent: true });
  assert.equal(fetches.length, 1);
});

test('funnel-summary excludes internal_owner sessions, linked visitor_ids, and Kyle Heavens accounts/transactions', async () => {
  const { summarizeTelemetry, buildLiveSummary } = require('../prints/server/funnel-summary.cjs');
  const now = new Date().toISOString();
  const out = summarizeTelemetry({
    sessions: [
      { id: 's_real', started_at: now, device_info: { visitor_id: 'v_real', utm_source: 'instagram' } },
      { id: 's_kyle_early', started_at: now, device_info: { visitor_id: 'v_kyle', channel: 'direct' } },
      { id: 's_kyle_marked', started_at: now, device_info: { visitor_id: 'v_kyle', internal_owner: true } },
      { id: 's_kyle_uid', user_id: 'a5b04472-79b6-442f-91ba-379082262e93', started_at: now, device_info: { visitor_id: 'v_kyle2' } }
    ],
    funnels: [
      { session_id: 's_real', step: 'heavens_landed' },
      { session_id: 's_kyle_early', step: 'heavens_landed' }
    ],
    events: [
      { session_id: 's_real', event_name: 'page_view', created_at: now, event_data: { page_type: 'heavens', visitor_id: 'v_real' } },
      { session_id: 's_kyle_early', event_name: 'page_view', created_at: now, event_data: { page_type: 'heavens', visitor_id: 'v_kyle' } }
    ]
  });
  assert.equal(out.totals.sessions, 1);
  assert.equal(out.totals.heavens_landed, 1);

  const fakeFetch = async (url) => {
    if (url.includes('/rest/v1/users')) {
      return {
        ok: true,
        json: async () => [
          { id: '599b69b4-851a-457f-88c6-015a58f09bb9', email: 'submerg5d@gmail.com', heavens_full_folio: true, created_at: now },
          { id: 'a5b04472-79b6-442f-91ba-379082262e93', email: 'pathfindr.game@gmail.com', heavens_full_folio: true, created_at: now },
          { id: '321cdddd-ec3c-4d8a-812b-d7f10e747dc8', email: '6wtt2p9vy8@privaterelay.appleid.com', heavens_full_folio: false, created_at: now },
          { id: '72706c2d-942b-47f1-8821-6e47f64b120d', email: 'kyle@stayautomatic.com', heavens_full_folio: true, created_at: now },
          { id: '727c3ab4-4daf-4d4d-a81e-dbeb0db8f939', email: 'notus4027@gmail.com', heavens_full_folio: false, created_at: now },
          { id: '9eb4892c-a151-4efd-a240-5b078ad63209', email: 'hurleyluna@hotmail.com', heavens_full_folio: false, created_at: now }
        ]
      };
    }
    if (url.includes('/rest/v1/transactions')) {
      return {
        ok: true,
        json: async () => [
          { id: 'tx1', user_id: '72706c2d-942b-47f1-8821-6e47f64b120d', email: 'kyle@stayautomatic.com', product_id: 'heavens_full_folio', amount: 314, status: 'paid', created_at: now },
          { id: 'tx2', user_id: '727c3ab4-4daf-4d4d-a81e-dbeb0db8f939', email: 'notus4027@gmail.com', product_id: 'heavens_full_folio', amount: 300, status: 'paid', created_at: now }
        ]
      };
    }
    return { ok: true, json: async () => [] };
  };

  const live = await buildLiveSummary({
    hours: 24,
    env: {
      SUPABASE_URL: 'https://main.supabase.co',
      SUPABASE_SERVICE_ROLE_KEY: 'k1',
      HEAVENS_SUPABASE_URL: 'https://heavens.supabase.co',
      HEAVENS_SUPABASE_SERVICE_ROLE_KEY: 'k2'
    },
    fetcher: fakeFetch
  });
  assert.equal(live.heavens_accounts.total_users, 2);
  assert.equal(live.heavens_accounts.new_users_window, 2);
  assert.equal(live.heavens_accounts.total_full_folio, 0);
  assert.equal(live.heavens_accounts.transactions_window, 1);
  assert.equal(live.heavens_accounts.transactions_revenue_cents, 300);
});
