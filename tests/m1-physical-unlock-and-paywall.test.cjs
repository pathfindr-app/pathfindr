'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const Commerce = require('../prints/server/commerce.cjs');

const ROOT = path.resolve(__dirname, '..');

function fakeValidPngDataUrl() {
  const buf = Buffer.alloc(320, 0x00);
  Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]).copy(buf, 0);
  return `data:image/png;base64,${buf.toString('base64')}`;
}

function createHarness() {
  const printRows = new Map();
  const uploads = new Map();
  const heavensUsers = new Map([
    ['55555555-5555-4555-8555-555555555555', {
      id: '55555555-5555-4555-8555-555555555555',
      email: 'member@pathfindr.test',
      has_purchased: false,
      heavens_full_folio: false,
      heavens_daily_oracle_expires_at: null,
      _token: 'jwt-member',
    }],
  ]);
  const heavensTransactions = new Map();
  let lastSession = null;

  const env = {
    PRINTS_MODE: 'sandbox',
    PRINTS_ORIGIN: 'https://www.pathfindr.world',
    PRODIGI_API_KEY: 'prodigi_test',
    STRIPE_SECRET_KEY: 'sk_test_123',
    PRINTS_STRIPE_WEBHOOK_SECRET: 'whsec_test_123',
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'service_key',
    PRINTS_ALLOW_LIVE_ORDERS: 'true',
    PRINTS_REQUIRE_REVIEW: 'true',
  };

  const db = {
    from() {
      let action, values, filters = [];
      const q = {
        insert(v) { action = 'insert'; values = v; return q; },
        update(v) { action = 'update'; values = v; return q; },
        select() { action = 'select'; return q; },
        eq(k, v) { filters.push([k, v]); return q; },
        is(k, v) { filters.push([k, v]); return q; },
        single() { return q; },
        then(resolve, reject) {
          return Promise.resolve().then(() => {
            if (action === 'insert') {
              printRows.set(values.id, { ...values });
              return { error: null };
            }
            const row = [...printRows.values()].find((r) => filters.every(([k, v]) => (r[k] ?? null) === v));
            if (action === 'update' && row) Object.assign(row, values);
            return { data: row, error: row ? null : Error('missing') };
          }).then(resolve, reject);
        },
      };
      return q;
    },
    storage: {
      from() {
        return {
          upload: async (p) => { uploads.set(p, true); return { error: null }; },
          createSignedUrl: async (p) => ({ data: { signedUrl: `https://example.supabase.co/signed/${p}` }, error: null }),
        };
      },
    },
  };

  const heavensDb = {
    auth: {
      getUser: async (token) => {
        const u = [...heavensUsers.values()].find((r) => r._token === token);
        return u ? { data: { user: { id: u.id, email: u.email } }, error: null } : { data: { user: null }, error: Error('bad') };
      },
    },
    from(table) {
      let action = 'select';
      let values = null;
      const filters = [];
      const q = {
        select() { action = 'select'; return q; },
        update(v) { action = 'update'; values = v; return q; },
        upsert(v) {
          if (table === 'transactions') {
            heavensTransactions.set(v.stripe_session_id, { ...v });
          }
          return Promise.resolve({ data: v, error: null });
        },
        eq(k, v) { filters.push([k, v]); return q; },
        maybeSingle() {
          if (table === 'users') {
            const u = [...heavensUsers.values()].find((r) => filters.every(([k, v]) => r[k] === v)) || null;
            return Promise.resolve({ data: u ? { ...u } : null, error: null });
          }
          return Promise.resolve({ data: null, error: null });
        },
        then(resolve, reject) {
          return Promise.resolve().then(() => {
            if (table === 'users' && action === 'update') {
              const u = [...heavensUsers.values()].find((r) => filters.every(([k, v]) => r[k] === v));
              if (u) Object.assign(u, values);
              return { data: u || null, error: null };
            }
            return { data: null, error: null };
          }).then(resolve, reject);
        },
      };
      return q;
    },
  };

  const stripe = {
    checkout: {
      sessions: {
        create: async (cfg) => {
          lastSession = { id: `cs_phys_${printRows.size}`, url: `https://checkout.stripe.com/c/pay/cs_phys_${printRows.size}`, metadata: cfg.metadata };
          return lastSession;
        },
        retrieve: async () => ({ ...lastSession, payment_status: 'paid' }),
        update: async () => ({}),
        expire: async () => {},
      },
    },
  };

  const fetcher = async (url) => {
    if (url.endsWith('/quotes')) {
      return {
        ok: true,
        json: async () => ({
          quotes: [{ shipmentMethod: 'Express', costSummary: { items: { amount: '16.50', currency: 'USD' }, shipping: { amount: '11.50', currency: 'USD' } } }],
        }),
      };
    }
    return { ok: true, json: async () => ({}) };
  };

  const service = Commerce.createService({
    env,
    db,
    heavensDb,
    stripe,
    fetcher,
    sendReceipt: async () => {},
    sendReview: async () => {},
  });

  return { service, heavensUsers, heavensTransactions, getLastSession: () => lastSession };
}

test('P0-4: $49+ sandbox physical order webhook unlocks public.users.heavens_full_folio immediately (and records pending signup link for guests)', async () => {
  const h = createHarness();
  const uid = '55555555-5555-4555-8555-555555555555';

  // 1. Signed-in buyer orders $49+ Heavyweight Tee
  const orderId1 = '7b542e91-77cb-4a62-b219-444a67457dd1';
  const co1 = await h.service.checkout({
    heavensProduct: 'heavens_tee',
    blankId: 'CC-1717',
    shirtColor: 'pepper',
    shirtSize: 'L',
    sunSign: 'Gemini',
    country: 'US',
    requestId: orderId1,
    proofApproved: true,
    frontArtworkDataUrl: fakeValidPngDataUrl(),
    artworkDataUrl: fakeValidPngDataUrl(),
  }, { authHeader: 'Bearer jwt-member' });
  assert.equal(co1.unlocksFullFolio, true);

  const sess1 = h.getLastSession();
  assert.equal(sess1.metadata.heavens_user_id, uid);
  assert.equal(sess1.metadata.unlocks_full_folio, 'true');

  const ful1 = await h.service.fulfill({
    id: sess1.id,
    payment_status: 'paid',
    currency: 'usd',
    amount_subtotal: 4900,
    amount_total: 4900,
    metadata: sess1.metadata,
    customer_details: { email: 'member@pathfindr.test' },
    shipping_details: { name: 'Member Buyer', address: { line1: '1 Star Ln', city: 'Kihei', state: 'HI', postal_code: '96753', country: 'US' } },
  });
  assert.equal(ful1.awaitingReview, true);
  // Unlocked immediately upon payment — does NOT wait for manual print review!
  assert.equal(h.heavensUsers.get(uid).heavens_full_folio, true);
  assert.equal(h.heavensUsers.get(uid).has_purchased, true);
  assert.equal(h.heavensTransactions.get(sess1.id).metadata.unlocks_full_folio, 'true');

  // Receipt status includes unlocksFullFolio + fullFolioUnlockUrl
  const st1 = await h.service.status({ id: orderId1, token: co1.token });
  assert.equal(st1.unlocksFullFolio, true);
  assert.equal(st1.fullFolioUnlockUrl, '/heavens/?checkout=success&source=physical_order');

  // 2. Guest buyer (no Heavens account yet) orders $49+ Tee -> pending transaction stored by email for auto-link on signup
  const orderId2 = '7b542e91-77cb-4a62-b219-444a67457dd2';
  await h.service.checkout({
    heavensProduct: 'heavens_tee',
    blankId: 'CC-1717',
    shirtColor: 'pepper',
    shirtSize: 'L',
    sunSign: 'Leo',
    country: 'US',
    requestId: orderId2,
    proofApproved: true,
    frontArtworkDataUrl: fakeValidPngDataUrl(),
    artworkDataUrl: fakeValidPngDataUrl(),
  });
  const sess2 = h.getLastSession();
  await h.service.fulfill({
    id: sess2.id,
    payment_status: 'paid',
    currency: 'usd',
    amount_subtotal: 4900,
    amount_total: 4900,
    metadata: sess2.metadata,
    customer_details: { email: 'guest-buyer@pathfindr.test' },
    shipping_details: { name: 'Guest Buyer', address: { line1: '2 Moon Rd', city: 'Kihei', state: 'HI', postal_code: '96753', country: 'US' } },
  });
  const pendingTx = h.heavensTransactions.get(sess2.id);
  assert.equal(pendingTx.user_id, null);
  assert.equal(pendingTx.email, 'guest-buyer@pathfindr.test');
  assert.equal(pendingTx.metadata.unlocks_full_folio, 'true');

  // 3. Sub-$49 Tarot ($15 + $4.95 = $19.95) does NOT grant Full Folio unlock
  const orderId3 = '7b542e91-77cb-4a62-b219-444a67457dd3';
  const co3 = await h.service.checkout({
    heavensProduct: 'heavens_tarot',
    tarotEdition: 'matte-350',
    country: 'US',
    requestId: orderId3,
    proofApproved: true,
    artworkDataUrl: fakeValidPngDataUrl(),
  });
  assert.equal(co3.unlocksFullFolio, false);
  const sess3 = h.getLastSession();
  await h.service.fulfill({
    id: sess3.id,
    payment_status: 'paid',
    currency: 'usd',
    amount_subtotal: 1995,
    amount_total: 1995,
    metadata: sess3.metadata,
    customer_details: { email: 'sub49@pathfindr.test' },
    shipping_details: { name: 'Sub49 Buyer', address: { line1: '3 Sky Ct', city: 'Kihei', state: 'HI', postal_code: '96753', country: 'US' } },
  });
  assert.equal(h.heavensTransactions.has(sess3.id), false);
});

test('P0-6 (entitlements.js): paywall defaults ON, gates all paid feature keys, and overrides tampered localStorage from server profile', async () => {
  const store = new Map([
    ['pathfindr_heavens_entitlement_v1', JSON.stringify({ tier: 'daily_oracle', unlockedVia: 'tampered_localstorage' })],
  ]);
  globalThis.localStorage = {
    getItem: (k) => store.get(k) || null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  try {
    const mod = await import(pathToFileURL(path.join(ROOT, 'heavens/src/ui/entitlements.js')).href);
    const ctrl = mod.createEntitlementController();
    assert.equal(ctrl.getState().gateEnforced, true, 'Paywall gate must default ON');
    assert.equal(ctrl.getState().tier, 'daily_oracle', 'Pre-sync reads cached tier');

    // Authoritative server profile says user is FREE -> MUST override tampered localStorage!
    ctrl.syncFromServerProfile({ has_purchased: false, heavens_full_folio: false, heavens_daily_oracle_expires_at: null });
    assert.equal(ctrl.getState().tier, 'free');
    assert.equal(JSON.parse(store.get('pathfindr_heavens_entitlement_v1')).tier, 'free');

    // All paid feature keys locked for free user + requireFeature invokes onLocked
    const lockedEvents = [];
    for (const key of ['all_finishes', 'all_veils', 'full_time_travel', 'all_guide_lessons', 'synastry']) {
      assert.equal(ctrl.hasFeature(key), false, `Free user must not have ${key}`);
      const ok = ctrl.requireFeature(key, (info) => lockedEvents.push(info));
      assert.equal(ok, false);
    }
    assert.equal(lockedEvents.length, 5);
    assert.equal(lockedEvents.find((e) => e.featureKey === 'all_veils').requiredTier, 'full_folio');
    assert.equal(lockedEvents.find((e) => e.featureKey === 'synastry').requiredTier, 'daily_oracle');

    // Owner Hard IP Rule: clean_png_export is permanently removed across ALL tiers
    for (const tier of Object.values(mod.HEAVENS_PRICING.tiers)) {
      assert.equal(tier.features.includes('clean_png_export'), false, `Tier ${tier.id} must never include clean_png_export`);
    }
    ctrl.setTier('daily_oracle', { unlockedVia: 'test' });
    assert.equal(ctrl.hasFeature('clean_png_export'), false, 'Even daily_oracle must not grant clean_png_export');
  } finally {
    delete globalThis.localStorage;
  }
});

test('P0-5/P0-1 migration 004 defines atomic coupon redemptions, AI quota ledger/RPC, and service_role grants', () => {
  const sql = fs.readFileSync(path.join(ROOT, 'supabase/heavens/004_monetization_coupons_and_ai_quota.sql'), 'utf8');
  for (const token of [
    'CREATE TABLE IF NOT EXISTS public.coupon_redemptions',
    'CREATE OR REPLACE FUNCTION public.reserve_heavens_coupon',
    'CREATE OR REPLACE FUNCTION public.redeem_heavens_coupon',
    'CREATE OR REPLACE FUNCTION public.release_heavens_coupon',
    'CREATE TABLE IF NOT EXISTS public.ai_usage_ledger',
    'CREATE OR REPLACE FUNCTION public.consume_heavens_ai_allowance',
    'CREATE OR REPLACE FUNCTION public.link_pending_transactions',
    'GRANT EXECUTE ON FUNCTION public.consume_heavens_ai_allowance',
  ]) {
    assert.ok(sql.includes(token), `Migration 004 missing: ${token}`);
  }
});
