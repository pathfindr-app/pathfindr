'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const Commerce = require('../prints/server/commerce.cjs');
const SupplierCatalog = require('../prints/server/supplier-catalog.cjs');
const printsApiHandler = require('../api/prints.js');

const ROOT = path.resolve(__dirname, '..');

function readPngDimensions(filePath) {
  const buf = fs.readFileSync(filePath);
  assert.equal(buf[0], 0x89, `${filePath} PNG signature byte 0`);
  assert.equal(buf[1], 0x50, `${filePath} PNG signature byte 1`);
  assert.equal(buf[2], 0x4E, `${filePath} PNG signature byte 2`);
  assert.equal(buf[3], 0x47, `${filePath} PNG signature byte 3`);
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), bytes: buf.length };
}

function fakeValidPngDataUrl() {
  // Valid 320-byte PNG-prefixed binary fixture for upload validation tests
  const buf = Buffer.alloc(320, 0x00);
  Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]).copy(buf, 0);
  return `data:image/png;base64,${buf.toString('base64')}`;
}

function createCommerceHarness({ mode = 'sandbox', allowLiveOrders = 'true', reviewRequired = false } = {}) {
  const rows = new Map();
  const uploads = new Map();
  const calls = [];
  const emails = [];
  let paidSession = {};
  const sessionMetadata = {};
  let fundingAuthorized = 0;

  const env = {
    PRINTS_MODE: mode,
    PRINTS_ORIGIN: 'https://www.pathfindr.world',
    PRODIGI_API_KEY: 'prodigi_test_key',
    STRIPE_SECRET_KEY: mode === 'live' ? 'sk_live_test_fixture' : 'sk_test_fixture',
    PRINTS_STRIPE_WEBHOOK_SECRET: 'whsec_heavens_fixture',
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'supabase_fixture',
    PRINTS_ALLOW_LIVE_ORDERS: allowLiveOrders,
    PRINTS_REQUIRE_REVIEW: String(reviewRequired),
  };

  const db = {
    from() {
      let action, values, filters = [];
      const query = {
        insert(v) { action = 'insert'; values = v; return query; },
        update(v) { action = 'update'; values = v; return query; },
        select() { action = 'select'; return query; },
        eq(k, v) { filters.push([k, v]); return query; },
        is(k, v) { filters.push([k, v]); return query; },
        single() { return query; },
        then(resolve, reject) {
          return Promise.resolve().then(() => {
            if (action === 'insert') {
              if (rows.has(values.id)) return { error: Error('duplicate') };
              rows.set(values.id, { ...values });
              return { error: null };
            }
            const row = [...rows.values()].find((r) => filters.every(([k, v]) => (r[k] ?? null) === v));
            if (action === 'update' && row) Object.assign(row, values);
            return { data: row, error: row ? null : Error('missing') };
          }).then(resolve, reject);
        },
      };
      return query;
    },
    storage: {
      from() {
        return {
          upload: async (assetPath, buffer, opts) => {
            uploads.set(assetPath, { size: buffer.length, contentType: opts?.contentType });
            return { error: null };
          },
          createSignedUrl: async (assetPath) =>
            uploads.has(assetPath)
              ? { data: { signedUrl: `https://example.supabase.co/signed/${assetPath}` }, error: null }
              : { error: Error('missing') },
        };
      },
    },
  };

  const stripe = {
    checkout: {
      sessions: {
        create: async (config, options) => {
          calls.push({ kind: 'stripe_create', config, options });
          return { id: 'cs_heavens_test_1', url: 'https://checkout.stripe.com/c/pay/cs_heavens_test_1' };
        },
        retrieve: async () => ({
          payment_status: 'paid',
          ...paidSession,
          metadata: { ...paidSession.metadata, ...sessionMetadata },
          payment_intent: { latest_charge: { paid: true, refunded: false, disputed: false, amount_refunded: 0 } },
        }),
        update: async (_id, { metadata }) => {
          Object.assign(sessionMetadata, metadata);
          return {};
        },
        expire: async () => {},
      },
    },
  };

  const fetcher = async (url, options) => {
    const body = options?.body ? JSON.parse(options.body) : null;
    calls.push({ kind: 'fetch', url, body });
    if (url.endsWith('/quotes')) {
      return {
        ok: true,
        json: async () => ({
          quotes: [{
            shipmentMethod: body?.shippingMethod || 'Express',
            costSummary: {
              items: { amount: '16.50', currency: 'USD' },
              shipping: { amount: '11.50', currency: 'USD' },
            },
          }],
        }),
      };
    }
    if (url.endsWith('/orders')) {
      return { ok: true, json: async () => ({ outcome: 'Created', order: { id: 'ord_prodigi_heavens_1', shipments: [] } }) };
    }
    return { ok: true, json: async () => ({}) };
  };

  const heavensUsers = {
    'tok-free': { id: '00000000-0000-4000-8000-000000000001', email: 'free@example.com', has_purchased: false, heavens_full_folio: false, heavens_daily_oracle_expires_at: null },
    'tok-folio': { id: '00000000-0000-4000-8000-000000000002', email: 'folio@example.com', has_purchased: true, heavens_full_folio: true, heavens_daily_oracle_expires_at: null },
    'tok-oracle': { id: '00000000-0000-4000-8000-000000000003', email: 'oracle@example.com', has_purchased: true, heavens_full_folio: true, heavens_daily_oracle_expires_at: new Date(Date.now() + 30 * 86400 * 1000).toISOString() },
  };
  const couponRedemptions = new Map();
  const heavensDb = {
    auth: {
      getUser: async (token) => {
        const u = heavensUsers[token];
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
            const u = Object.values(heavensUsers).find((row) => filters.every(([k, v]) => row[k] === v)) || null;
            return Promise.resolve({ data: u, error: null });
          }
          if (table === 'coupon_redemptions') {
            const key = `${filters.find(([k]) => k === 'user_id')?.[1]}:${filters.find(([k]) => k === 'coupon_code')?.[1]}`;
            return Promise.resolve({ data: couponRedemptions.get(key) || null, error: null });
          }
          return Promise.resolve({ data: null, error: null });
        },
        upsert(row) {
          if (table === 'coupon_redemptions') {
            couponRedemptions.set(`${row.user_id}:${row.coupon_code}`, { ...row });
          }
          return Promise.resolve({ data: row, error: null });
        },
        then(resolve, reject) {
          return Promise.resolve().then(() => {
            if (table === 'users' && action === 'update') {
              const u = Object.values(heavensUsers).find((row) => filters.every(([k, v]) => row[k] === v));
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
      const existing = couponRedemptions.get(key);
      if (fn === 'reserve_heavens_coupon') {
        if (existing?.status === 'redeemed') return { data: { allowed: false, reason: 'already_redeemed' }, error: null };
        if (existing?.status === 'reserved' && existing.order_id !== params.p_order_id) return { data: { allowed: false, reason: 'reserved' }, error: null };
        couponRedemptions.set(key, { user_id: params.p_user_id, coupon_code: params.p_coupon_code, order_id: params.p_order_id, status: 'reserved', created_at: new Date().toISOString() });
        return { data: { allowed: true, status: 'reserved' }, error: null };
      }
      if (fn === 'redeem_heavens_coupon') {
        couponRedemptions.set(key, { user_id: params.p_user_id, coupon_code: params.p_coupon_code, order_id: params.p_order_id, stripe_session_id: params.p_stripe_session_id, status: 'redeemed', redeemed_at: new Date().toISOString() });
        return { data: { redeemed: true }, error: null };
      }
      if (fn === 'release_heavens_coupon') {
        if (existing?.status === 'reserved' && existing.order_id === params.p_order_id) {
          couponRedemptions.set(key, { ...existing, status: 'released' });
        }
        return { data: { released: true }, error: null };
      }
      return { data: null, error: Error(`Unknown RPC ${fn}`) };
    },
  };

  const service = Commerce.createService({
    env,
    db,
    heavensDb,
    stripe,
    fetcher,
    authorizeFunding: async () => { fundingAuthorized++; },
    sendReceipt: async (msg) => { emails.push({ kind: 'receipt', ...msg }); },
    sendReview: async (msg) => { emails.push({ kind: 'review', ...msg }); },
    sendShipping: async (msg) => { emails.push({ kind: 'shipping', ...msg }); },
  });

  return {
    service,
    rows,
    uploads,
    calls,
    emails,
    couponRedemptions,
    setPaidSession(s) { paidSession = s; },
    get fundingAuthorized() { return fundingAuthorized; },
  };
}

test('PWA manifest, service worker, crisp PNG icons, and HTML meta tags are Friday-ready', () => {
  const manifestPath = path.join(ROOT, 'heavens/manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert.equal(manifest.name, 'Map of the Heavens');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.theme_color, '#070a14');
  assert.equal(manifest.background_color, '#070a14');
  assert.ok(manifest.icons.some((i) => i.src.includes('icon-192.png') && i.sizes === '192x192'));
  assert.ok(manifest.icons.some((i) => i.src.includes('icon-512.png') && i.sizes === '512x512'));

  const i192 = readPngDimensions(path.join(ROOT, 'heavens/assets/icon-192.png'));
  const i512 = readPngDimensions(path.join(ROOT, 'heavens/assets/icon-512.png'));
  const iApple = readPngDimensions(path.join(ROOT, 'heavens/assets/apple-touch-icon.png'));
  assert.deepEqual({ w: i192.width, h: i192.height }, { w: 192, h: 192 });
  assert.deepEqual({ w: i512.width, h: i512.height }, { w: 512, h: 512 });
  assert.deepEqual({ w: iApple.width, h: iApple.height }, { w: 180, h: 180 });
  assert.ok(i512.bytes > 10000, 'icon-512.png must be a rich rendered PNG, not an empty stub');

  const sw = fs.readFileSync(path.join(ROOT, 'heavens/sw.js'), 'utf8');
  assert.ok(sw.includes('isNavigationRequest'), 'Service worker handles network-first HTML navigations');
  assert.ok(sw.includes('"/api/"'), 'Service worker never caches /api/ routes');

  const html = fs.readFileSync(path.join(ROOT, 'heavens/index.html'), 'utf8');
  assert.ok(html.includes('rel="manifest" href="./manifest.json"'));
  assert.ok(html.includes('name="apple-mobile-web-app-capable" content="yes"'));
  assert.ok(html.includes('rel="apple-touch-icon"'));
  assert.ok(html.includes('id="heavens-pwa-drawer"'));
  assert.ok(html.includes('id="heavens-order-drawer"'));
  assert.ok(html.includes('id="heavens-account-drawer"'));
  assert.ok(html.includes('id="btn-print-order-studio"'));
  assert.ok(html.includes('src="../vendor/supabase.js'));
  assert.ok(html.includes('src="../config.js'));
  assert.ok(html.includes('src="../auth.js"'));
  assert.ok(html.includes('src="../payments.js'));
  assert.ok(html.includes('id="btn-account-apple"'));
  assert.ok(html.includes('id="btn-account-google"'));
  assert.ok(html.includes('id="btn-account-restore"'));
  assert.ok(html.includes('id="btn-account-delete"'));

  const bundledCatalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'heavens/data/merch-catalog.json'), 'utf8'));
  const skus = new Map(bundledCatalog.products.prints_and_keepsakes.map((i) => [i.sku, i]));
  assert.equal(skus.get('HVN-POSTER-8X10-FAP')?.pricing?.retail_price_usd, 29);
  assert.equal(skus.get('HVN-FRAMED-8X10-CFP')?.pricing?.retail_price_usd, 89);
  assert.equal(skus.get('HVN-FRAMED-FOIL-16X20')?.pricing?.retail_price_usd, 179);
  assert.equal(skus.get('HVN-FRAMED-FOIL-16X20')?.supplier_sku, 'FRA-CLA-FOIL-GOL-16X20');
});

test('Vercel Pro serverless function inventory stays bounded (<= 25 files in api/)', () => {
  const apiFiles = fs.readdirSync(path.join(ROOT, 'api')).filter((f) => f.endsWith('.js'));
  assert.ok(apiFiles.length <= 25, `Expected <= 25 api/*.js files on Vercel Pro, found ${apiFiles.length}: ${apiFiles.join(', ')}`);
});

test('worldwide city geocoding is 100% commercial-safe offline with zero Open-Meteo dependency', async () => {
  const pickerSrc = fs.readFileSync(path.join(ROOT, 'heavens/src/ui/world-location-picker.js'), 'utf8');
  assert.ok(!pickerSrc.includes('open-meteo.com'), 'Non-commercial Open-Meteo endpoint must be completely removed');

  const picker = await import(pathToFileURL(path.join(ROOT, 'heavens/src/ui/world-location-picker.js')).href);
  const citiesMod = await import(pathToFileURL(path.join(ROOT, 'heavens/src/data/world-cities.js')).href);
  assert.ok(citiesMod.WORLD_CITIES.length >= 250, `Expected 250+ offline cities, got ${citiesMod.WORLD_CITIES.length}`);

  const winchester = await picker.searchWorldwideLocations('Winchester VA', { dateStr: '1991-06-20' });
  assert.equal(winchester[0].titleLocation, 'WINCHESTER');
  assert.equal(winchester[0].tzOffsetStr, '-04:00');

  const kihei = await picker.searchWorldwideLocations('kihei', { dateStr: '2026-12-18' });
  assert.equal(kihei[0].ianaTz, 'Pacific/Honolulu');

  const tokyo = await picker.searchWorldwideLocations('Tokyo', { dateStr: '2026-12-18' });
  assert.equal(tokyo[0].ianaTz, 'Asia/Tokyo');

  const saoPaulo = await picker.searchWorldwideLocations('sao paulo', { dateStr: '2026-12-18' });
  assert.equal(saoPaulo[0].ianaTz, 'America/Sao_Paulo');

  const coords = await picker.searchWorldwideLocations('35.68N 139.65E', { dateStr: '2026-12-18' });
  assert.equal(coords.length, 1);
  assert.equal(coords[0].ianaTz, 'Asia/Tokyo');
});

test('Prodigi Heavens SKUs (Fine Art, Cotton, Metallic Gold Foil, Framed) match verified supplier catalog', () => {
  const cases = [
    ['8x10', 'US', 'print', 'black', 'cotton', 'GLOBAL-HPR-8X10'],
    ['12x16', 'US', 'print', 'black', 'fine-art', 'GLOBAL-FAP-12X16'],
    ['16x20', 'US', 'print', 'black', 'fine-art', 'GLOBAL-FAP-16X20'],
    ['16x20', 'US', 'print', 'black', 'cotton', 'GLOBAL-HPR-16X20'],
    ['16x20', 'US', 'print', 'black', 'gold-foil', 'ART-FOIL-GOL-16X20'],
    ['16x20', 'US', 'framed', 'gold', 'fine-art', 'GLOBAL-CFP-16X20'],
    ['16x20', 'US', 'framed', 'black', 'gold-foil', 'FRA-CLA-FOIL-GOL-16X20'],
    ['12x16', 'GB', 'print', 'black', 'gold-foil', 'ART-FOIL-GOL-12X16'],
    ['18x24', 'CA', 'print', 'black', 'gold-foil', 'ART-FOIL-GOL-18X24'],
  ];
  for (const [size, country, format, frameColor, paperType, expectedSku] of cases) {
    const p = Commerce.product(size, country, format, frameColor, paperType);
    assert.equal(p.sku, expectedSku);
    assert.ok(SupplierCatalog.products[expectedSku], `Missing supplier catalog SKU ${expectedSku}`);
  }
  // Live-verified Cotton Rag & Framed SKUs vs gated Metallic Gold Foil SKUs
  assert.equal(SupplierCatalog.products['ART-FOIL-GOL-16X20'].prodigiApiVerified, false);
  assert.equal(SupplierCatalog.products['ART-FOIL-GOL-16X20'].checkoutDisabled, true);
  assert.equal(SupplierCatalog.products['FRA-CLA-FOIL-GOL-16X20'].prodigiApiVerified, false);
  assert.equal(SupplierCatalog.products['FRA-CLA-FOIL-GOL-16X20'].checkoutDisabled, true);
  assert.equal(SupplierCatalog.products['GLOBAL-HPR-16X20'].prodigiApiVerified, true);
  assert.equal(SupplierCatalog.products['GLOBAL-CFP-16X20'].prodigiApiVerified, true);
  assert.throws(() => Commerce.product('12x16', 'US', 'framed', 'black', 'gold-foil'), /Metallic gold foil/);
  assert.throws(() => Commerce.product('16x20', 'US', 'framed', 'black', 'cotton'), /Cotton rag/);
});

test('heavens_poster checkout syncs locked merch pricing, applies FOLIO10/ORACLE15, and enforces live owner review hold', async () => {
  const h = createCommerceHarness({ mode: 'live', allowLiveOrders: 'true', reviewRequired: true });

  // Sub-$49 8x10 Altar Plate charges $6.95 US shipping and does not trigger $49 Full Folio unlock
  const qAltar = await h.service.heavensQuote({
    heavensProduct: 'heavens_poster',
    size: '8x10',
    deliveryFormat: 'print',
    paperType: 'cotton',
    country: 'US',
  });
  assert.equal(qAltar.item, 3900);
  assert.equal(qAltar.shipping, 695);
  assert.equal(qAltar.total, 4595);
  assert.equal(qAltar.unlocksFullFolio, false);

  // Unauthenticated FOLIO10 / ORACLE15 MUST fail closed with 401
  await assert.rejects(
    () => h.service.heavensQuote({ heavensProduct: 'heavens_poster', size: '16x20', deliveryFormat: 'print', paperType: 'cotton', country: 'US', coupon: 'FOLIO10' }),
    (err) => err.status === 401
  );
  // 16x20 Cotton Rag ($94) with authenticated Full Folio member + FOLIO10 (10% lifetime off -> $9.40 discount -> $84.60) Free US Ship + Full Folio unlock
  const qCotton = await h.service.heavensQuote({
    heavensProduct: 'heavens_poster',
    size: '16x20',
    deliveryFormat: 'print',
    paperType: 'cotton',
    country: 'US',
    coupon: 'FOLIO10',
  }, { authHeader: 'Bearer tok-folio' });
  assert.equal(qCotton.sku, 'GLOBAL-HPR-16X20');
  assert.equal(qCotton.item, 8460);
  assert.equal(qCotton.shipping, 0);
  assert.equal(qCotton.discount, 940);
  assert.equal(qCotton.unlocksFullFolio, true);

  // Disabled Metallic Gold Foil MUST reject at checkout with 503 until spot-foil mask verification is enabled
  await assert.rejects(
    () => h.service.checkout({
      heavensProduct: 'heavens_poster',
      size: '16x20',
      deliveryFormat: 'print',
      paperType: 'gold-foil',
      country: 'US',
      requestId: '7b542e91-77cb-4a62-b219-444a67457aa0',
      proofApproved: true,
      artworkDataUrl: fakeValidPngDataUrl(),
    }),
    (err) => err.status === 503 && /Metallic gold foil prints are temporarily unavailable/i.test(err.message)
  );

  // Rejects non-image SVG payload safely
  await assert.rejects(
    () => h.service.checkout({
      heavensProduct: 'heavens_poster',
      size: '16x20',
      deliveryFormat: 'print',
      paperType: 'cotton',
      country: 'US',
      requestId: '7b542e91-77cb-4a62-b219-444a67457aa1',
      proofApproved: true,
      artworkDataUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
    }),
    /PNG or JPEG/
  );

  // Valid checkout creates order, uploads plate, and builds Stripe session with Apple Pay support
  const id = '7b542e91-77cb-4a62-b219-444a67457ab2';
  const co = await h.service.checkout({
    heavensProduct: 'heavens_poster',
    size: '16x20',
    deliveryFormat: 'print',
    paperType: 'cotton',
    country: 'US',
    coupon: 'ORACLE15',
    title: 'Birth Sky · Winchester',
    sunSign: 'Gemini',
    preset: 'GILDED_OBSIDIAN',
    requestId: id,
    proofApproved: true,
    artworkDataUrl: fakeValidPngDataUrl(),
  }, { authHeader: 'Bearer tok-oracle' });
  assert.equal(co.unlocksFullFolio, true);
  assert.ok(co.url.startsWith('https://checkout.stripe.com/'));
  assert.equal(h.uploads.has(`${id}/heavens-plate.png`), true);

  const stripeCfg = h.calls.find((c) => c.kind === 'stripe_create').config;
  assert.equal(Object.hasOwn(stripeCfg, 'automatic_payment_methods'), false);
  assert.equal(stripeCfg.metadata.heavens_product, 'heavens_poster');
  assert.equal(stripeCfg.metadata.unlocks_full_folio, 'true');
  assert.ok(!stripeCfg.success_url.includes('unlock=folio'), 'success_url must never include spoofable unlock=folio param');
  assert.ok(stripeCfg.line_items[0].price_data.product_data.name.includes('16×20"'));
  assert.ok(stripeCfg.line_items[0].price_data.product_data.description.includes('308 gsm'));

  // Verify 12x16 fine art checkout uses actual 12x16 dimensions and 200 gsm stock (not hardcoded 16x20)
  const id12 = '7b542e91-77cb-4a62-b219-444a67457ab9';
  await h.service.checkout({
    heavensProduct: 'heavens_poster',
    size: '12x16',
    deliveryFormat: 'print',
    paperType: 'fine-art',
    country: 'US',
    requestId: id12,
    proofApproved: true,
    artworkDataUrl: fakeValidPngDataUrl(),
  });
  const stripeCfg12 = h.calls.filter((c) => c.kind === 'stripe_create')[1].config;
  assert.ok(stripeCfg12.line_items[0].price_data.product_data.name.includes('12×16"'));
  assert.ok(stripeCfg12.line_items[0].price_data.product_data.description.includes('200 gsm'));

  // Fulfill in live mode MUST hold for mandatory owner review (zero Prodigi /orders call yet!)
  const order = h.rows.get(id);
  const session = {
    id: 'cs_heavens_test_1',
    metadata: { product_type: 'pathfindr_print', print_order_id: id },
    payment_status: 'paid',
    currency: 'usd',
    amount_subtotal: order.total,
    amount_total: order.total,
    customer_details: { email: 'stargazer@example.com' },
    collected_information: {
      shipping_details: {
        name: 'Stargazer Buyer',
        address: { line1: '100 Observatory Way', city: 'Kahului', state: 'HI', country: 'US', postal_code: '96732' },
      },
    },
  };
  h.setPaidSession(session);
  const held = await h.service.fulfill(session);
  assert.deepEqual(held, { awaitingReview: true });
  assert.equal(h.calls.filter((c) => c.url?.endsWith('/orders')).length, 0, 'Must NEVER submit to Prodigi before owner approval');
  assert.equal(h.emails.some((e) => e.kind === 'review'), true);

  // Explicit owner approval authorizes funding and submits GLOBAL-HPR-16X20 to Prodigi v4
  const reviewUrl = h.emails.find((e) => e.kind === 'review').url;
  const reviewKey = new URL(reviewUrl).hash.match(/key=([a-f0-9]{64})/)[1];
  const approvedRes = await h.service.reviewOrder({ id, key: reviewKey, action: 'approve', confirmed: true });
  assert.deepEqual(approvedRes, { fulfilled: true });
  assert.equal(h.fundingAuthorized, 1);
  const prodigiOrder = h.calls.find((c) => c.url?.endsWith('/orders')).body;
  assert.equal(prodigiOrder.items[0].sku, 'GLOBAL-HPR-16X20');
  assert.ok(prodigiOrder.items[0].assets[0].url.includes(`${id}/heavens-plate.png`));
});

test('heavens_tee custom Birth-Sky Heavyweight Tee holds for MTO review and never submits shirt SKU to Prodigi', async () => {
  const h = createCommerceHarness({ mode: 'sandbox', reviewRequired: false });
  const qCc = await h.service.heavensQuote({
    heavensProduct: 'heavens_tee',
    teeTrack: 'track_b',
    blankId: 'CC-1717',
    shirtColor: 'pepper',
    shirtSize: 'L',
    sunSign: 'Gemini',
    country: 'US',
  });
  assert.equal(qCc.item, 4900);
  assert.equal(qCc.shipping, 0);
  assert.equal(qCc.unlocksFullFolio, true);

  const qShaka2xl = await h.service.heavensQuote({
    heavensProduct: 'heavens_tee',
    teeTrack: 'track_b',
    blankId: 'SHAKA-SHMHSS',
    shirtColor: 'black',
    shirtSize: '2XL',
    sunSign: 'Scorpio',
    country: 'US',
  });
  assert.equal(qShaka2xl.item, 6100); // $58 + $3 2XL

  // Verify IAU sign codes (CNC, SGR, AQR, PSC) and Shaka Track A SKU prefix match merch_catalog.json
  const trackAShakaCancer = Commerce.validateHeavensSelection({
    heavensProduct: 'heavens_tee',
    teeTrack: 'track_a',
    blankId: 'SHAKA-SHMHSS',
    shirtSize: 'L',
    sunSign: 'Cancer',
    country: 'US',
  });
  assert.equal(trackAShakaCancer.sku, 'HVN-TEE-SHAKA-CNC-L');
  assert.equal(
    Commerce.validateHeavensSelection({ heavensProduct: 'heavens_tee', teeTrack: 'track_a', blankId: 'CC-1717', shirtSize: 'M', sunSign: 'Sagittarius', country: 'US' }).sku,
    'HVN-TEE-CC1717-SGR-M'
  );
  assert.equal(
    Commerce.validateHeavensSelection({ heavensProduct: 'heavens_tee', teeTrack: 'track_a', blankId: 'CC-1717', shirtSize: 'S', sunSign: 'Aquarius', country: 'US' }).sku,
    'HVN-TEE-CC1717-AQR-S'
  );
  assert.equal(
    Commerce.validateHeavensSelection({ heavensProduct: 'heavens_tee', teeTrack: 'track_a', blankId: 'CC-1717', shirtSize: 'XL', sunSign: 'Pisces', country: 'US' }).sku,
    'HVN-TEE-CC1717-PSC-XL'
  );

  // Missing front left-chest Magic Square artwork MUST reject with 400
  await assert.rejects(
    () => h.service.checkout({
      heavensProduct: 'heavens_tee',
      teeTrack: 'track_b',
      blankId: 'CC-1717',
      shirtColor: 'midnight',
      shirtSize: 'L',
      sunSign: 'Gemini',
      requestId: '8b542e91-77cb-4a62-b219-444a67457ac8',
      proofApproved: true,
      artworkDataUrl: fakeValidPngDataUrl(),
    }),
    (err) => err.status === 400 && /Front left-chest Magic Square artwork is required/i.test(err.message)
  );

  const id = '8b542e91-77cb-4a62-b219-444a67457ac9';
  const co = await h.service.checkout({
    heavensProduct: 'heavens_tee',
    teeTrack: 'track_b',
    blankId: 'CC-1717',
    shirtColor: 'midnight',
    shirtSize: 'L',
    sunSign: 'Gemini',
    requestId: id,
    proofApproved: true,
    frontArtworkDataUrl: fakeValidPngDataUrl(),
    artworkDataUrl: fakeValidPngDataUrl(),
  });
  assert.equal(co.unlocksFullFolio, true);
  assert.equal(h.uploads.has(`${id}/heavens-tee-front.png`), true);
  assert.equal(h.uploads.has(`${id}/heavens-tee-back.png`), true);

  const order = h.rows.get(id);
  const session = {
    id: 'cs_heavens_test_1',
    metadata: { product_type: 'pathfindr_print', print_order_id: id },
    payment_status: 'paid',
    currency: 'usd',
    amount_subtotal: order.total,
    amount_total: order.total,
    customer_details: { email: 'tee@example.com' },
    collected_information: {
      shipping_details: {
        name: 'Tee Buyer',
        address: { line1: '100 Observatory Way', city: 'Kahului', state: 'HI', country: 'US', postal_code: '96732' },
      },
    },
  };
  h.setPaidSession(session);
  // Even in sandbox, custom MTO apparel holds for owner review first
  assert.deepEqual(await h.service.fulfill(session), { awaitingReview: true });
  assert.equal(h.calls.filter((c) => c.url?.endsWith('/orders')).length, 0);

  // Approving without PRINTIFY_API_TOKEN records studio MTO dispatch honestly (never falsely 'submitted', zero Prodigi calls)
  const approved = await h.service.fulfill(session, { approved: true });
  assert.equal(approved.fulfilled, false);
  assert.equal(approved.mtoApparel, true);
  assert.equal(approved.studioDispatchRequired, true);
  assert.equal(approved.supplierDispatch?.supplier, 'printify');
  assert.equal(approved.supplierDispatch?.live, false);
  assert.equal(h.calls.filter((c) => c.url?.endsWith('/orders')).length, 0);
  const st = await h.service.status({ id, token: co.token });
  assert.equal(st.unlocksFullFolio, true);
  assert.equal(st.status, 'needs_attention');
  assert.ok(st.message.includes('queued with our studio'));
});

test('api/prints.js enforces allowlisted CORS for Capacitor native + web origins and secures waitlist', async () => {
  const invoke = async ({ method = 'POST', url = '/api/prints?action=waitlist', body, headers = {} } = {}) => {
    let status;
    let raw = '';
    const resHeaders = {};
    await printsApiHandler(
      { method, url, body, headers },
      {
        setHeader(k, v) { resHeaders[k] = v; },
        set statusCode(v) { status = v; },
        end(v) { raw = v || ''; },
      }
    );
    return { status, headers: resHeaders, payload: raw ? JSON.parse(raw) : null };
  };

  // Preflight OPTIONS allowed for Capacitor & production origins, rejected for untrusted origin
  for (const origin of ['https://www.pathfindr.world', 'https://pathfindr.world', 'capacitor://localhost', 'https://localhost']) {
    const pre = await invoke({ method: 'OPTIONS', url: '/api/prints?action=checkout', headers: { origin } });
    assert.equal(pre.status, 204, `Expected 204 OPTIONS for ${origin}`);
    assert.equal(pre.headers['Access-Control-Allow-Origin'], origin);
  }
  const badPre = await invoke({ method: 'OPTIONS', url: '/api/prints?action=checkout', headers: { origin: 'https://evil.example.com' } });
  assert.equal(badPre.status, 403);

  // Waitlist enforces origin check, email validation, and fails closed with 503 when persistence DB is unavailable
  const badOrigin = await invoke({ body: { email: 'a@example.com' }, headers: { origin: 'https://evil.example.com' } });
  assert.equal(badOrigin.status, 403);
  const badEmail = await invoke({ body: { email: 'not-an-email' }, headers: { origin: 'capacitor://localhost' } });
  assert.equal(badEmail.status, 400);
  const noDb = await invoke({ body: { email: 'launch@pathfindr.world', platform: 'ios' }, headers: { origin: 'capacitor://localhost' } });
  assert.equal(noDb.status, 503, 'Waitlist must fail closed (503) instead of falsely returning 200 when persistence fails');
  assert.equal(noDb.payload.ok, false);
  assert.equal(noDb.payload.persisted, false);
  assert.equal(noDb.headers['Access-Control-Allow-Origin'], 'capacitor://localhost');

  // Blocked server/launch rewrite target returns clean 404 on both GET and POST
  const forbGet = await invoke({ method: 'GET', url: '/api/prints?action=forbidden' });
  assert.equal(forbGet.status, 404);
  const forbPost = await invoke({ method: 'POST', url: '/api/prints?action=forbidden' });
  assert.equal(forbPost.status, 404);

  // Verify print_waitlist upsert payload includes 64-char sha256 email_hash matching migration 035 NOT NULL UNIQUE
  const runtimePath = require.resolve('../prints/server/runtime.cjs');
  const prevCache = require.cache[runtimePath];
  const captured = [];
  require.cache[runtimePath] = {
    id: runtimePath,
    filename: runtimePath,
    loaded: true,
    exports: {
      runtime: () => ({
        db: {
          rpc: async () => ({ data: true, error: null }),
          from: (table) => ({
            upsert: async (row, opts) => {
              captured.push({ table, row, opts });
              return { error: null };
            },
          }),
        },
      }),
    },
  };
  try {
    const saved = await invoke({ body: { email: 'Star@Pathfindr.world', platform: 'both' }, headers: { origin: 'https://www.pathfindr.world' } });
    assert.equal(saved.status, 200);
    assert.equal(saved.payload.ok, true);
    assert.equal(saved.payload.persisted, true);
    assert.equal(captured.length, 1);
    assert.equal(captured[0].table, 'print_waitlist');
    assert.equal(captured[0].row.email, 'star@pathfindr.world');
    assert.match(captured[0].row.email_hash, /^[a-f0-9]{64}$/);
    assert.equal(captured[0].opts.onConflict, 'email_hash');
  } finally {
    if (prevCache) require.cache[runtimePath] = prevCache;
    else delete require.cache[runtimePath];
  }
});

test('client entitlements module maps PathfindrPayments restorePurchases shapes, resolves native Capacitor API URLs, and wires real digital checkout + account compliance', async () => {
  const mod = await import(pathToFileURL(path.join(ROOT, 'heavens/src/ui/entitlements.js')).href);
  assert.equal(mod.HEAVENS_PRICING.tiers.full_folio.priceCents, 300);
  assert.equal(mod.HEAVENS_PRICING.tiers.full_folio.physicalDiscountPct, 10);
  assert.equal(mod.HEAVENS_PRICING.tiers.daily_oracle.monthlyCents, 399);
  assert.equal(mod.HEAVENS_PRICING.tiers.daily_oracle.annualCents, 2999);
  assert.equal(mod.HEAVENS_PRICING.tiers.daily_oracle.comingSoon, true);
  assert.equal(mod.HEAVENS_PRICING.PHYSICAL_UNLOCK_THRESHOLD_CENTS, 4900);
  assert.equal(mod.getPaymentRail('physical'), 'stripe_apple_pay');
  assert.equal(mod.getPaymentRail('digital'), 'stripe_checkout');

  // P0-3: Restore Purchases result mapping for all PathfindrPayments shapes
  assert.equal(mod.resolveTierFromPaymentsResult({ hasDailyOracle: true, hasFullFolio: true, isPremium: true }), 'daily_oracle');
  assert.equal(mod.resolveTierFromPaymentsResult({ hasFullFolio: true, isPremium: true }), 'full_folio');
  assert.equal(mod.resolveTierFromPaymentsResult({ isPremium: true }), 'full_folio');
  assert.equal(mod.resolveTierFromPaymentsResult({ tier: 'daily_oracle' }), 'daily_oracle');
  assert.equal(mod.resolveTierFromPaymentsResult({ isPremium: false, hasFullFolio: false, hasDailyOracle: false }), null);

  // P0-4: Native Capacitor URL resolution
  assert.equal(mod.resolvePrintsApiUrl('checkout'), '/api/prints?action=checkout');
  globalThis.window = { Capacitor: { isNativePlatform: () => true }, location: { protocol: 'capacitor:', hostname: 'localhost' } };
  try {
    assert.equal(mod.resolvePrintsApiUrl('checkout'), 'https://www.pathfindr.world/api/prints?action=checkout');
    assert.equal(mod.resolvePrintsApiUrl('quote'), 'https://www.pathfindr.world/api/prints?action=quote');
  } finally {
    delete globalThis.window;
  }

  // Default preview/QA mode does not block free workflows
  const previewCtrl = mod.createEntitlementController({ enforceGate: false });
  assert.equal(previewCtrl.hasFeature('all_finishes'), true);

  // Enforced mode respects exact Free -> Full Folio -> Daily Oracle matrix + $49 physical unlock
  const gatedCtrl = mod.createEntitlementController({ enforceGate: true });
  assert.equal(gatedCtrl.hasFeature('live_sky'), true);
  assert.equal(gatedCtrl.hasFeature('physical_checkout'), true);
  assert.equal(gatedCtrl.hasFeature('all_finishes'), false);
  assert.equal(gatedCtrl.applyPhysicalOrderUnlock(4595, 'ord_small'), false);
  assert.equal(gatedCtrl.applyPhysicalOrderUnlock(5800, 'ord_tee'), true);
  assert.equal(gatedCtrl.hasFeature('all_finishes'), true);
  assert.equal(gatedCtrl.hasFeature('daily_ai_oracle'), false);

  gatedCtrl.setTier('full_folio', { unlockedVia: 'purchase', printCreditAvailable: true });
  assert.equal(gatedCtrl.getPhysicalPerk().code, 'FOLIO10');
  gatedCtrl.setTier('daily_oracle', { unlockedVia: 'subscription' });
  assert.equal(gatedCtrl.getPhysicalPerk().code, 'ORACLE15');
  assert.equal(gatedCtrl.hasFeature('daily_ai_oracle'), true);

  // P0-3 & P1-1: Never self-grant from ?unlock=folio URL param; propagate pathfindr:entitlement-updated live!
  const listeners = new Map();
  globalThis.window = {
    location: { search: '?unlock=folio&checkout=success&session_id=cs_test_1', protocol: 'https:', hostname: 'www.pathfindr.world' },
    addEventListener(type, fn) { listeners.set(type, fn); },
  };
  try {
    const spoofedCtrl = mod.createEntitlementController({ enforceGate: true });
    assert.equal(spoofedCtrl.getState().tier, 'free', 'Unauthenticated ?unlock=folio MUST NEVER bypass paywall');
    assert.equal(spoofedCtrl.hasFeature('all_finishes'), false);
    assert.equal(spoofedCtrl.needsCheckoutVerify(), true);

    // Live native RevenueCat entitlement event immediately updates in-memory state
    const handler = listeners.get('pathfindr:entitlement-updated');
    assert.equal(typeof handler, 'function');
    handler({ detail: { hasFullFolio: true, source: 'revenuecat' } });
    assert.equal(spoofedCtrl.getState().tier, 'full_folio');
    assert.equal(spoofedCtrl.hasFeature('all_finishes'), true);
  } finally {
    delete globalThis.window;
  }

  // Verify commerce-studio, entitlements, & account-drawer enforce Tier 2 security fixes
  const studioSrc = fs.readFileSync(path.join(ROOT, 'heavens/src/ui/commerce-studio.js'), 'utf8');
  assert.ok(studioSrc.includes('./data/merch-catalog.json'));
  assert.ok(studioSrc.includes('metallic_gold_foil'));
  assert.ok(studioSrc.includes('framed_plate'));
  assert.ok(studioSrc.includes('purchaseDigitalProduct'));
  assert.ok(studioSrc.includes('resolvePrintsApiUrl'));
  assert.ok(studioSrc.includes('result?.redirected || result?.pending'));
  assert.ok(!studioSrc.includes('?unlock=folio'));
  assert.ok(studioSrc.includes('https://checkout.stripe.com/'));
  assert.ok(studioSrc.includes('Browser?.open'));

  const entSrc = fs.readFileSync(path.join(ROOT, 'heavens/src/ui/entitlements.js'), 'utf8');
  assert.ok(entSrc.includes('pathfindr_heavens_entitlement_v1'));
  assert.ok(entSrc.includes('pathfindr:entitlement-updated'));
  assert.ok(!entSrc.includes('get("unlock")'));
  assert.ok(entSrc.includes('json?.persisted === false'));

  const accountSrc = fs.readFileSync(path.join(ROOT, 'heavens/src/ui/account-drawer.js'), 'utf8');
  assert.ok(accountSrc.includes('signInWithApple'));
  assert.ok(accountSrc.includes('signInWithGoogle'));
  assert.ok(accountSrc.includes('auth.signUp'));
  assert.ok(accountSrc.includes('ACCOUNT_DELETED'));
  assert.ok(accountSrc.includes('showDeleteAccountModal'));
  assert.ok(accountSrc.includes('deleteAccount({ confirmed: true })'));
  assert.ok(accountSrc.includes('restorePurchases'));
});

test('heavens analytics module wires Vercel Insights, First-Party Telemetry, Meta Pixel 2536987270098224, and configurable TikTok Pixel', () => {
  const src = fs.readFileSync(path.join(ROOT, 'heavens/src/ui/analytics.js'), 'utf8');
  assert.ok(src.includes('/_vercel/insights/script.js'));
  assert.ok(src.includes('/prints/telemetry.js'));
  assert.ok(src.includes('/prints/ads.js'));
  assert.ok(src.includes('2536987270098224'));
  assert.ok(src.includes('PATHFINDR_TIKTOK_PIXEL_ID'));
  assert.ok(src.includes('InitiateCheckout'));
});
