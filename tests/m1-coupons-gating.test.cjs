'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');

const CatalogSSOT = require('../prints/catalog-ssot.js');
const Commerce = require('../prints/server/commerce.cjs');

const ROOT = path.resolve(__dirname, '..');

function fakeValidPngDataUrl() {
  const buf = Buffer.alloc(320, 0x00);
  Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]).copy(buf, 0);
  return `data:image/png;base64,${buf.toString('base64')}`;
}

function buildMockHeavensDb() {
  const users = {
    'jwt-free': {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'free@pathfindr.test',
      has_purchased: false,
      heavens_full_folio: false,
      heavens_daily_oracle_expires_at: null,
    },
    'jwt-folio': {
      id: '22222222-2222-4222-8222-222222222222',
      email: 'folio@pathfindr.test',
      has_purchased: true,
      heavens_full_folio: true,
      heavens_daily_oracle_expires_at: null,
    },
    'jwt-oracle': {
      id: '33333333-3333-4333-8333-333333333333',
      email: 'oracle@pathfindr.test',
      has_purchased: true,
      heavens_full_folio: true,
      heavens_daily_oracle_expires_at: new Date(Date.now() + 14 * 86400 * 1000).toISOString(),
    },
  };
  const redemptions = new Map();
  const heavensDb = {
    auth: {
      getUser: async (token) => {
        const u = users[token];
        return u ? { data: { user: { id: u.id, email: u.email } }, error: null } : { data: { user: null }, error: Error('Invalid JWT') };
      },
    },
    from(table) {
      let filters = [];
      let action = 'select';
      let values = null;
      const q = {
        select() { action = 'select'; return q; },
        update(v) { action = 'update'; values = v; return q; },
        eq(k, v) { filters.push([k, v]); return q; },
        maybeSingle() {
          if (table === 'users') {
            const u = Object.values(users).find((r) => filters.every(([k, v]) => r[k] === v)) || null;
            return Promise.resolve({ data: u, error: null });
          }
          if (table === 'coupon_redemptions') {
            const uid = filters.find(([k]) => k === 'user_id')?.[1];
            const code = filters.find(([k]) => k === 'coupon_code')?.[1];
            return Promise.resolve({ data: redemptions.get(`${uid}:${code}`) || null, error: null });
          }
          return Promise.resolve({ data: null, error: null });
        },
        upsert(row) {
          if (table === 'coupon_redemptions') {
            redemptions.set(`${row.user_id}:${row.coupon_code}`, { ...row });
          }
          return Promise.resolve({ data: row, error: null });
        },
        then(resolve, reject) {
          return Promise.resolve().then(() => {
            if (table === 'users' && action === 'update') {
              const u = Object.values(users).find((r) => filters.every(([k, v]) => r[k] === v));
              if (u) Object.assign(u, values);
              return { data: u || null, error: null };
            }
            return { data: null, error: null };
          }).then(resolve, reject);
        },
      };
      return q;
    },
    rpc: async (fn, params) => {
      const key = `${params.p_user_id}:${params.p_coupon_code}`;
      const existing = redemptions.get(key);
      if (fn === 'reserve_heavens_coupon') {
        if (existing?.status === 'redeemed') return { data: { allowed: false, reason: 'already_redeemed' }, error: null };
        if (existing?.status === 'reserved' && existing.order_id !== params.p_order_id) {
          return { data: { allowed: false, reason: 'reserved' }, error: null };
        }
        redemptions.set(key, {
          user_id: params.p_user_id,
          coupon_code: params.p_coupon_code,
          order_id: params.p_order_id,
          status: 'reserved',
          created_at: new Date().toISOString(),
        });
        return { data: { allowed: true, status: 'reserved' }, error: null };
      }
      if (fn === 'redeem_heavens_coupon') {
        redemptions.set(key, {
          user_id: params.p_user_id,
          coupon_code: params.p_coupon_code,
          order_id: params.p_order_id,
          stripe_session_id: params.p_stripe_session_id,
          status: 'redeemed',
          redeemed_at: new Date().toISOString(),
        });
        return { data: { redeemed: true }, error: null };
      }
      if (fn === 'release_heavens_coupon') {
        if (existing?.status === 'reserved' && existing.order_id === params.p_order_id) {
          redemptions.set(key, { ...existing, status: 'released' });
        }
        return { data: { released: true }, error: null };
      }
      return { data: null, error: Error(`Unknown RPC: ${fn}`) };
    },
  };
  return { heavensDb, redemptions, users };
}

test('P0-1: BESTPARENTS is completely scrubbed from all client JS bundles and rejected server-side', () => {
  assert.equal(Object.hasOwn(CatalogSSOT.COUPONS, 'BESTPARENTS'), false);
  const clientDirs = ['prints', 'heavens'];
  const hits = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'server' || entry.name === 'launch' || entry.name === 'campaigns') continue;
        walk(full);
      } else if (/\.(js|mjs|html)$/i.test(entry.name)) {
        const src = fs.readFileSync(full, 'utf8');
        if (src.includes('BESTPARENTS')) hits.push(path.relative(ROOT, full));
      }
    }
  }
  clientDirs.forEach((d) => walk(path.join(ROOT, d)));
  assert.deepEqual(hits, [], `BESTPARENTS leaked in client files: ${hits.join(', ')}`);

  assert.throws(
    () => Commerce.applyCoupon({ item: 6900, shipping: 0, total: 6900, supplierCost: 2200 }, 'BESTPARENTS'),
    (err) => err.status === 400
  );
  // Even if someone passes atCostCode='BESTPARENTS', the leaked code is permanently banned
  assert.throws(
    () => Commerce.applyCoupon({ item: 6900, shipping: 0, total: 6900, supplierCost: 2200 }, 'BESTPARENTS', { atCostCode: 'BESTPARENTS' }),
    (err) => err.status === 400
  );
});

test('P0-1: FOLIO10 and ORACLE15 enforce Heavens JWT, tier ownership, and single-use FOLIO10 redemption', async () => {
  const { heavensDb, redemptions } = buildMockHeavensDb();
  const rows = new Map();
  const uploads = new Map();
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
  };

  const db = {
    rpc: async () => ({ data: true, error: null }),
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
              rows.set(values.id, { ...values });
              return { error: null };
            }
            const row = [...rows.values()].find((r) => filters.every(([k, v]) => (r[k] ?? null) === v));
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

  const stripe = {
    checkout: {
      sessions: {
        create: async (cfg) => {
          lastSession = { id: 'cs_folio_1', url: 'https://checkout.stripe.com/c/pay/cs_folio_1', metadata: cfg.metadata };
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
    if (url.endsWith('/orders')) {
      return { ok: true, json: async () => ({ outcome: 'Created', order: { id: 'ord_p_1', shipments: [] } }) };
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

  const baseQuote = { heavensProduct: 'heavens_poster', size: '16x20', deliveryFormat: 'print', paperType: 'cotton', country: 'US' };

  // 1. Unauthenticated -> 401
  await assert.rejects(() => service.heavensQuote({ ...baseQuote, coupon: 'FOLIO10' }), (e) => e.status === 401);
  await assert.rejects(() => service.heavensQuote({ ...baseQuote, coupon: 'ORACLE15' }), (e) => e.status === 401);

  // 2. Free-tier JWT -> 403
  await assert.rejects(() => service.heavensQuote({ ...baseQuote, coupon: 'FOLIO10' }, { authHeader: 'Bearer jwt-free' }), (e) => e.status === 403);
  await assert.rejects(() => service.heavensQuote({ ...baseQuote, coupon: 'ORACLE15' }, { authHeader: 'Bearer jwt-free' }), (e) => e.status === 403);

  // 3. Full Folio JWT cannot use ORACLE15 -> 403
  await assert.rejects(() => service.heavensQuote({ ...baseQuote, coupon: 'ORACLE15' }, { authHeader: 'Bearer jwt-folio' }), (e) => e.status === 403);

  // 4. Daily Oracle JWT succeeds on ORACLE15 (15% off $94 = $14.10 -> 1410 cents)
  const qOracle = await service.heavensQuote({ ...baseQuote, coupon: 'ORACLE15' }, { authHeader: 'Bearer jwt-oracle' });
  assert.equal(qOracle.coupon, 'ORACLE15');
  assert.equal(qOracle.discount, 1410);

  // 5. Full Folio JWT succeeds on FOLIO10 ($10 off)
  const qFolio = await service.heavensQuote({ ...baseQuote, coupon: 'FOLIO10' }, { authHeader: 'Bearer jwt-folio' });
  assert.equal(qFolio.coupon, 'FOLIO10');
  assert.equal(qFolio.discount, 1000);

  // 6. Checkout reserves FOLIO10 -> concurrent second checkout rejected (409)
  const orderId1 = '7b542e91-77cb-4a62-b219-444a67457cc1';
  const orderId2 = '7b542e91-77cb-4a62-b219-444a67457cc2';
  await service.checkout({
    ...baseQuote,
    coupon: 'FOLIO10',
    requestId: orderId1,
    proofApproved: true,
    artworkDataUrl: fakeValidPngDataUrl(),
  }, { authHeader: 'Bearer jwt-folio' });

  await assert.rejects(
    () => service.checkout({
      ...baseQuote,
      coupon: 'FOLIO10',
      requestId: orderId2,
      proofApproved: true,
      artworkDataUrl: fakeValidPngDataUrl(),
    }, { authHeader: 'Bearer jwt-folio' }),
    (e) => e.status === 409 && e.code === 'COUPON_RESERVED'
  );

  // 7. Paid fulfillment marks FOLIO10 permanently redeemed -> repeat quote & checkout rejected (403)
  await service.fulfill({
    id: 'cs_folio_1',
    payment_status: 'paid',
    currency: 'usd',
    amount_subtotal: 8400,
    amount_total: 8400,
    metadata: lastSession.metadata,
    customer_details: { email: 'folio@pathfindr.test' },
    shipping_details: {
      name: 'Test Buyer',
      address: { line1: '123 Star Way', city: 'Kihei', state: 'HI', postal_code: '96753', country: 'US' },
    },
  });
  assert.equal(redemptions.get('22222222-2222-4222-8222-222222222222:FOLIO10')?.status, 'redeemed');

  await assert.rejects(
    () => service.heavensQuote({ ...baseQuote, coupon: 'FOLIO10' }, { authHeader: 'Bearer jwt-folio' }),
    (e) => e.status === 403 && e.code === 'COUPON_ALREADY_REDEEMED'
  );
  await assert.rejects(
    () => service.checkout({
      ...baseQuote,
      coupon: 'FOLIO10',
      requestId: orderId2,
      proofApproved: true,
      artworkDataUrl: fakeValidPngDataUrl(),
    }, { authHeader: 'Bearer jwt-folio' }),
    (e) => e.status === 403 && e.code === 'COUPON_ALREADY_REDEEMED'
  );
});
