'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..');

const CatalogSSOT = require('../prints/catalog-ssot.js');
const SupplierCatalog = require('../prints/server/supplier-catalog.cjs');
const Commerce = require('../prints/server/commerce.cjs');
const Printify = require('../prints/server/printify-fulfillment.cjs');
const Qpmn = require('../prints/server/qpmn-fulfillment.cjs');
const Mail = require('../prints/server/mail.cjs');
const TikTokRouter = require('../prints/server/tiktok-fulfillment-router.cjs');
const printsApiHandler = require('../api/prints.js');
const { createPrintShippingHandler } = require('../api/print-shipping.js');
const { createPrintifyWebhookHandler } = require('../api/printify-webhook.js');
const { createPersonalGuideHandler } = require('../api/heavens-personal-guide.js');

function fakeValidPngDataUrl() {
  const buf = Buffer.alloc(320, 0x00);
  Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]).copy(buf, 0);
  return `data:image/png;base64,${buf.toString('base64')}`;
}

function createHarness({
  mode = 'sandbox',
  allowLiveOrders = 'true',
  reviewRequired = false,
  extraEnv = {},
  reject5x7Constraint = false,
} = {}) {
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
    PRINTS_STRIPE_WEBHOOK_SECRET: 'whsec_ssot_fixture',
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'supabase_fixture',
    PRINTS_ALLOW_LIVE_ORDERS: allowLiveOrders,
    PRINTS_REQUIRE_REVIEW: String(reviewRequired),
    ...extraEnv,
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
              if (reject5x7Constraint && (values.size === '5x7' || values.size === '5x7-3pack')) {
                return {
                  error: {
                    code: '23514',
                    message: 'new row for relation "print_orders" violates check constraint "print_orders_size_check"',
                  },
                };
              }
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
          return { id: 'cs_ssot_test_1', url: 'https://checkout.stripe.com/c/pay/cs_ssot_test_1' };
        },
        retrieve: async () => ({
          payment_status: 'paid',
          ...paidSession,
          metadata: { ...(paidSession.metadata || {}), ...sessionMetadata },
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

  const fetcher = async (url, options = {}) => {
    const body = options?.body ? JSON.parse(options.body) : null;
    calls.push({ kind: 'fetch', method: options.method || 'GET', url, body });

    if (url.includes('graph.facebook.com')) {
      return { ok: true, json: async () => ({ events_received: 1 }), text: async () => '{"events_received":1}' };
    }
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
    if (url.includes('prodigi.com') && url.endsWith('/orders')) {
      return { ok: true, json: async () => ({ outcome: 'Created', order: { id: 'ord_prodigi_ssot_1', shipments: [] } }) };
    }
    if (url.includes('api.printify.com')) {
      if (url.endsWith('/variants.json')) {
        return {
          ok: true,
          text: async () => JSON.stringify({
            id: 29,
            title: 'Monster Digital',
            variants: [
              { id: 73100, options: { color: 'Pepper', size: 'L' } },
              { id: 73101, options: { color: 'Blossom', size: 'M' } },
              { id: 73102, options: { color: 'Black', size: '2XL' } },
            ],
          }),
        };
      }
      if (url.endsWith('/uploads/images.json')) {
        const tag = String(body?.file_name || '').includes('front') ? 'front' : 'back';
        return { ok: true, text: async () => JSON.stringify({ id: `pfy_img_${tag}_${calls.length}` }) };
      }
      if (url.endsWith('/products.json')) {
        return { ok: true, text: async () => JSON.stringify({ id: 'pfy_prod_live_1' }) };
      }
      if (url.endsWith('/orders.json')) {
        return { ok: true, text: async () => JSON.stringify({ id: 'pfy_ord_live_1', status: 'pending' }) };
      }
      if (url.endsWith('/send_to_production.json')) {
        return { ok: true, text: async () => JSON.stringify({ id: 'pfy_ord_live_1', status: 'sending-to-production' }) };
      }
      if (url.includes('/orders/pfy_ord_live_1.json')) {
        return {
          ok: true,
          text: async () => JSON.stringify({
            id: 'pfy_ord_live_1',
            status: 'fulfilled',
            shipments: [{ carrier: 'USPS', number: '9400111899562000111', url: 'https://tools.usps.com/go/TrackConfirmAction?tLabels=9400111899562000111' }],
          }),
        };
      }
    }
    if (url.includes('qpmarketnetwork.com')) {
      if (options.method === 'POST' && url.endsWith('/orders')) {
        return { ok: true, text: async () => JSON.stringify({ id: 'qpmn_ord_live_1', status: 'submitted' }) };
      }
      if ((options.method || 'GET') === 'GET' && url.includes('/orders/qpmn_ord_live_1')) {
        return {
          ok: true,
          text: async () => JSON.stringify({
            id: 'qpmn_ord_live_1',
            status: 'shipped',
            shipments: [{ status: 'Shipped', carrier: 'USPS', tracking_number: 'QPMN99887766', tracking_url: 'https://tools.usps.com/go/TrackConfirmAction?tLabels=QPMN99887766' }],
          }),
        };
      }
    }
    return { ok: true, json: async () => ({}), text: async () => '{}' };
  };

  const service = Commerce.createService({
    env,
    db,
    stripe,
    fetcher,
    authorizeFunding: async () => { fundingAuthorized++; },
    sendReceipt: async (msg) => { emails.push({ kind: 'receipt', ...msg }); },
    sendReview: async (msg) => { emails.push({ kind: 'review', ...msg }); },
    sendShipping: async (msg) => { emails.push({ kind: 'shipping', ...msg }); },
  });

  return {
    env,
    db,
    stripe,
    service,
    rows,
    uploads,
    calls,
    emails,
    sessionMetadata,
    setPaidSession(s) { paidSession = s; },
    get fundingAuthorized() { return fundingAuthorized; },
  };
}

test('SSOT catalog has zero drift across CJS, ESM, commerce, Printify, QPMN, commerce-studio, and supplier-catalog', async () => {
  const esmMod = await import(pathToFileURL(path.join(ROOT, 'prints/catalog-ssot.mjs')).href);
  const studioMod = await import(pathToFileURL(path.join(ROOT, 'heavens/src/ui/commerce-studio.js')).href);

  assert.equal(esmMod.CATALOG_VERSION, CatalogSSOT.CATALOG_VERSION);
  assert.equal(esmMod.FREE_SAVED_SKIES_LIMIT, 10);
  assert.equal(esmMod.FULL_FOLIO_PHYSICAL_UNLOCK_CENTS, 4900);
  assert.equal(esmMod.DEFAULT_SKY_VEIL, 'veiled');
  assert.deepEqual(esmMod.SKY_VEIL_IDS, ['veiled', 'focus', 'stars', 'figures']);
  assert.deepEqual(esmMod.ARTWORK_PATTERN_IDS, ['classic-plate', 'tarot-arcana', 'magic-square']);
  assert.deepEqual(esmMod.PLATE_THEME_IDS, [
    'ASA_SMITH_1850',
    'AHSOKA_HOLO',
    'GILDED_OBSIDIAN',
    'ROSE_AMETHYST',
    'DUNE_TAROT',
    'CELESTIAL_EMERALD',
    'CELESTIAL_SKY',
    'ARCHIVAL_SUN',
  ]);
  assert.deepEqual(Object.keys(CatalogSSOT.COUPONS), ['FOLIO10', 'ORACLE15', 'MAHALO20', 'AQUAADVENTURE']);
  assert.equal(Object.hasOwn(CatalogSSOT.COUPONS, 'BESTPARENTS'), false, 'BESTPARENTS must never be exposed in client SSOT');

  // Tarot parity with QPMN
  assert.equal(Qpmn.DEFAULT_STORE_ID, '934706119');
  assert.equal(CatalogSSOT.HEAVENS_TAROT_EDITIONS['matte-350'].retailCents, 1500);
  assert.equal(CatalogSSOT.HEAVENS_TAROT_EDITIONS['matte-350'].cogsCents, 1020);
  assert.equal(CatalogSSOT.HEAVENS_TAROT_EDITIONS['matte-350'].sku, 'HVN-TAROT-5X7-MATTE');
  assert.equal(CatalogSSOT.HEAVENS_TAROT_EDITIONS['foil-400'].retailCents, 1800);
  assert.equal(CatalogSSOT.HEAVENS_TAROT_EDITIONS['foil-400'].cogsCents, 1300);
  assert.equal(CatalogSSOT.HEAVENS_TAROT_EDITIONS['foil-400'].sku, 'HVN-TAROT-5X7-FOIL');
  assert.equal(CatalogSSOT.HEAVENS_TAROT_EDITIONS['folio-3'].retailCents, 3900);
  assert.equal(CatalogSSOT.HEAVENS_TAROT_EDITIONS['folio-3'].cogsCents, 1600);
  assert.equal(CatalogSSOT.HEAVENS_TAROT_EDITIONS['folio-3'].sku, 'HVN-TAROT-3CARD-SET');

  // Tee parity with Printify + commerce-studio
  assert.equal(Printify.DEFAULT_SHOP_ID, '30158966');
  assert.equal(Printify.COMFORT_COLORS_1717_BLUEPRINT_ID, 706);
  assert.equal(Printify.MONSTER_DIGITAL_PROVIDER_ID, 29);
  assert.equal(Printify.DEFAULT_RETAIL_CENTS, 4900);
  assert.equal(Printify.XXL_RETAIL_CENTS, 5200);
  assert.equal(studioMod.DEFAULT_HEAVENS_COMMERCE_CATALOG.tees['CC-1717'].retailCents, 4900);
  assert.equal(studioMod.DEFAULT_HEAVENS_COMMERCE_CATALOG.tees['SHAKA-SHMHSS'].retailCents, 5800);
  for (const cw of CatalogSSOT.HEAVENS_TEE_BLANKS['CC-1717'].colorways) {
    assert.ok(Printify.CC1717_COLORWAYS[cw], `CC-1717 colorway "${cw}" must exist in printify-fulfillment.cjs CC1717_COLORWAYS`);
  }

  // Poster parity with supplier-catalog.cjs + commerce-studio (incl. 24x36 and 18x24 framed $179)
  assert.equal(CatalogSSOT.HEAVENS_POSTER_SIZES['18x24'].framed, 17900);
  assert.equal(studioMod.DEFAULT_HEAVENS_COMMERCE_CATALOG.posters['18x24'].framed, 17900);
  assert.equal(CatalogSSOT.HEAVENS_POSTER_SIZES['24x36'].fineArt, 13900);
  assert.equal(CatalogSSOT.HEAVENS_POSTER_SIZES['24x36'].cotton, 17900);
  assert.equal(CatalogSSOT.HEAVENS_POSTER_SIZES['24x36'].framed, 28900);
  assert.deepEqual(CatalogSSOT.HEAVENS_POSTER_SIZES['24x36'].frameColors, ['black', 'natural', 'brown', 'white']);

  for (const [size, spec] of Object.entries(CatalogSSOT.HEAVENS_POSTER_SIZES)) {
    for (const [finish, sku] of Object.entries(spec.skus)) {
      const sup = SupplierCatalog.products[sku];
      assert.ok(sup, `Missing SKU ${sku} (${size}/${finish}) in supplier-catalog.cjs`);
      if (finish === 'framed' || finish === 'framedGoldFoil') {
        const verifiedColors = new Set(sup.variants.map((v) => v.attributes.color));
        for (const color of spec.frameColors) {
          assert.ok(verifiedColors.has(color), `Frame color "${color}" on ${sku} must be verified in supplier-catalog.cjs`);
        }
      }
    }
  }
});

test('heavens_tarot end-to-end: matte-350, foil-400, folio-3 quoting, 23514 DB fallback, review approval, live QPMN submit & tracking', async () => {
  const h = createHarness({
    mode: 'live',
    allowLiveOrders: 'true',
    reviewRequired: true,
    reject5x7Constraint: true,
    extraEnv: { QPMN_API_TOKEN: 'qpmn_live_token_test' },
  });

  const qMatte = await h.service.heavensQuote({ heavensProduct: 'heavens_tarot', tarotEdition: 'matte-350', country: 'US' });
  assert.equal(qMatte.sku, 'HVN-TAROT-5X7-MATTE');
  assert.equal(qMatte.item, 1500);
  assert.equal(qMatte.shipping, 495);
  assert.equal(qMatte.total, 1995);

  const qFoil = await h.service.heavensQuote({ heavensProduct: 'heavens_tarot', tarotEdition: 'foil-400', country: 'US' });
  assert.equal(qFoil.sku, 'HVN-TAROT-5X7-FOIL');
  assert.equal(qFoil.item, 1800);
  assert.equal(qFoil.shipping, 495);

  const qFolio3 = await h.service.heavensQuote({ heavensProduct: 'heavens_tarot', tarotEdition: 'folio-3', country: 'US' });
  assert.equal(qFolio3.sku, 'HVN-TAROT-3CARD-SET');
  assert.equal(qFolio3.item, 3900);
  assert.equal(qFolio3.shipping, 695);

  // Checkout with simulated Postgres 23514 print_orders_size_check error falls back to size='8x10' cleanly
  const id = '11112222-3333-4444-8555-666677778888';
  const co = await h.service.checkout({
    heavensProduct: 'heavens_tarot',
    tarotEdition: 'foil-400',
    preset: 'DUNE_TAROT',
    skyVeil: 'focus',
    pattern: 'tarot-arcana',
    focusedConstellations: ['Ori', 'Sco', 'Tau', 'Ori'], // deduped
    title: 'Natal Sky Tarot · Kahului',
    birthDate: '1991-06-20',
    birthTime: '08:30',
    birthLocation: 'Winchester, VA',
    sunSign: 'Gemini',
    moonSign: 'Libra',
    risingSign: 'Leo',
    country: 'US',
    requestId: id,
    proofApproved: true,
    artworkDataUrl: fakeValidPngDataUrl(),
  });

  const savedOrder = h.rows.get(id);
  assert.equal(savedOrder.size, '8x10', 'DB fallback must store legacy-safe 8x10 when 23514 constraint fires');
  assert.equal(savedOrder.sku, 'HVN-TAROT-5X7-FOIL');
  assert.equal(savedOrder.design.tarotSize, '5x7');
  assert.equal(savedOrder.design.tarotEdition, 'foil-400');
  assert.deepEqual(savedOrder.design.focusedConstellations, ['Ori', 'Sco', 'Tau']);

  const session = {
    id: 'cs_ssot_test_1',
    metadata: { product_type: 'pathfindr_print', print_order_id: id },
    payment_status: 'paid',
    currency: 'usd',
    amount_subtotal: savedOrder.total,
    amount_total: savedOrder.total,
    customer_details: { email: 'tarot@example.com' },
    collected_information: {
      shipping_details: {
        name: 'Elena Vance',
        address: { line1: '200 Star Way', city: 'Kahului', state: 'HI', country: 'US', postal_code: '96732' },
      },
    },
  };
  h.setPaidSession(session);

  // Holds for mandatory owner review first
  assert.deepEqual(await h.service.fulfill(session), { awaitingReview: true });
  const reviewEmail = h.emails.find((e) => e.kind === 'review');
  assert.equal(reviewEmail.productKind, 'heavens_tarot');
  assert.equal(reviewEmail.supplier, 'QPMN');

  const reviewKey = new URL(reviewEmail.url).hash.match(/key=([a-f0-9]{64})/)[1];
  const loadedBefore = await h.service.reviewOrder({ id, key: reviewKey, action: 'load' });
  assert.equal(loadedBefore.submitted, false);
  assert.equal(loadedBefore.supplierRail, 'QPMN');
  assert.equal(loadedBefore.size, '5x7');
  assert.deepEqual(loadedBefore.personalization.focusedConstellations, ['Ori', 'Sco', 'Tau']);

  // Owner approval executes live QPMN order creation
  const approvedRes = await h.service.reviewOrder({ id, key: reviewKey, action: 'approve', confirmed: true });
  assert.equal(approvedRes.fulfilled, true);
  assert.equal(approvedRes.tarotFulfillment, true);
  assert.equal(approvedRes.supplierDispatch.supplier, 'qpmn');
  assert.equal(approvedRes.supplierDispatch.live, true);
  assert.equal(approvedRes.supplierDispatch.supplierOrderId, 'qpmn_ord_live_1');

  // Review reload now shows submitted: true even without prodigi_order_id
  const loadedAfter = await h.service.reviewOrder({ id, key: reviewKey, action: 'load' });
  assert.equal(loadedAfter.submitted, true);
  assert.equal(loadedAfter.supplierOrderId, 'qpmn_ord_live_1');

  // Customer status queries live QPMN tracking
  const st = await h.service.status({ id, token: co.token });
  assert.equal(st.supplierRail, 'QPMN');
  assert.equal(st.tracking.length, 1);
  assert.equal(st.tracking[0].number, 'QPMN99887766');
  assert.match(st.message, /tarot card order has shipped/i);
});

test('heavens_poster supports all 5 sizes incl. 24x36, enforces per-size frame colors, and accepts 8 themes / 4 veils / 12 constellations', async () => {
  const h = createHarness({ mode: 'sandbox' });

  const q24Fap = await h.service.heavensQuote({ heavensProduct: 'heavens_poster', size: '24x36', deliveryFormat: 'print', paperType: 'fine-art', country: 'US' });
  assert.equal(q24Fap.sku, 'GLOBAL-FAP-24X36');
  assert.equal(q24Fap.item, 13900);
  assert.equal(q24Fap.shipping, 0);

  const q24Hpr = await h.service.heavensQuote({ heavensProduct: 'heavens_poster', size: '24x36', deliveryFormat: 'print', paperType: 'cotton', country: 'US' });
  assert.equal(q24Hpr.sku, 'GLOBAL-HPR-24X36');
  assert.equal(q24Hpr.item, 17900);

  const q24Framed = await h.service.heavensQuote({ heavensProduct: 'heavens_poster', size: '24x36', deliveryFormat: 'framed', frameColor: 'black', paperType: 'fine-art', country: 'US' });
  assert.equal(q24Framed.sku, 'GLOBAL-CFP-24X36');
  assert.equal(q24Framed.item, 28900);

  const q18Framed = await h.service.heavensQuote({ heavensProduct: 'heavens_poster', size: '18x24', deliveryFormat: 'framed', frameColor: 'gold', paperType: 'fine-art', country: 'US' });
  assert.equal(q18Framed.item, 17900);

  // Rejects 'gold' frame on 24x36 (not verified in supplier-catalog.cjs) and gold-foil on 24x36
  await assert.rejects(
    () => h.service.heavensQuote({ heavensProduct: 'heavens_poster', size: '24x36', deliveryFormat: 'framed', frameColor: 'gold', country: 'US' }),
    /Frame color "gold" is not available for 24x36/
  );
  await assert.rejects(
    () => h.service.heavensQuote({ heavensProduct: 'heavens_poster', size: '24x36', deliveryFormat: 'print', paperType: 'gold-foil', country: 'US' }),
    /Metallic gold foil/
  );

  // Validates all 8 themes, default 'veiled' sky style, and caps focusedConstellations at 12
  const fifteen = ['Ari', 'Tau', 'Gem', 'Cnc', 'Leo', 'Vir', 'Lib', 'Sco', 'Sgr', 'Cap', 'Aqr', 'Psc', 'Ori', 'UMa', 'Cas'];
  const sel = Commerce.validateHeavensSelection({
    heavensProduct: 'heavens_poster',
    size: '16x20',
    preset: 'CELESTIAL_EMERALD',
    pattern: 'magic-square',
    focusedConstellations: fifteen,
    country: 'US',
  });
  assert.equal(sel.preset, 'CELESTIAL_EMERALD');
  assert.equal(sel.skyVeil, 'veiled');
  assert.equal(sel.pattern, 'magic-square');
  assert.equal(sel.focusedConstellations.length, 12);
});

test('heavens_tee live Printify submission on owner approval + live Printify tracking + reviewOrder submitted state', async () => {
  const h = createHarness({
    mode: 'live',
    allowLiveOrders: 'true',
    reviewRequired: true,
    extraEnv: { PRINTIFY_API_TOKEN: 'pfy_live_token_test', PRINTIFY_AUTO_SEND_TO_PRODUCTION: 'true' },
  });

  const qCc = await h.service.heavensQuote({ heavensProduct: 'heavens_tee', blankId: 'CC-1717', shirtColor: 'blossom', shirtSize: 'M', sunSign: 'Libra', country: 'US' });
  assert.equal(qCc.item, 4900);
  assert.equal(qCc.shipping, 0);

  await assert.rejects(
    () => h.service.heavensQuote({ heavensProduct: 'heavens_tee', blankId: 'SHAKA-SHMHSS', shirtColor: 'black', shirtSize: '2XL', sunSign: 'Leo', country: 'US' }),
    (err) => err.status === 503
  );

  const id = '22223333-4444-4555-8666-777788889999';
  const co = await h.service.checkout({
    heavensProduct: 'heavens_tee',
    blankId: 'CC-1717',
    shirtColor: 'pepper',
    shirtSize: 'L',
    sunSign: 'Gemini',
    preset: 'ROSE_AMETHYST',
    skyVeil: 'veiled',
    country: 'US',
    requestId: id,
    proofApproved: true,
    frontArtworkDataUrl: fakeValidPngDataUrl(),
    artworkDataUrl: fakeValidPngDataUrl(),
  });
  const order = h.rows.get(id);
  const session = {
    id: 'cs_ssot_test_1',
    metadata: { product_type: 'pathfindr_print', print_order_id: id },
    payment_status: 'paid',
    currency: 'usd',
    amount_subtotal: order.total,
    amount_total: order.total,
    customer_details: { email: 'tee-buyer@example.com' },
    collected_information: {
      shipping_details: {
        name: 'Kai Aloha',
        address: { line1: '55 Ocean Ave', city: 'Kihei', state: 'HI', country: 'US', postal_code: '96753' },
      },
    },
  };
  h.setPaidSession(session);
  assert.deepEqual(await h.service.fulfill(session), { awaitingReview: true });

  const reviewEmail = h.emails.find((e) => e.kind === 'review');
  assert.equal(reviewEmail.supplier, 'Printify');
  const reviewKey = new URL(reviewEmail.url).hash.match(/key=([a-f0-9]{64})/)[1];

  const approved = await h.service.reviewOrder({ id, key: reviewKey, action: 'approve', confirmed: true });
  assert.equal(approved.fulfilled, true);
  assert.equal(approved.mtoApparel, true);
  assert.equal(approved.supplierDispatch.live, true);
  assert.equal(approved.supplierDispatch.supplierOrderId, 'pfy_ord_live_1');
  assert.equal(approved.supplierDispatch.status, 'sending-to-production');

  const reviewReload = await h.service.reviewOrder({ id, key: reviewKey, action: 'load' });
  assert.equal(reviewReload.submitted, true);
  assert.equal(reviewReload.supplierRail, 'Printify');

  const st = await h.service.status({ id, token: co.token });
  assert.equal(st.tracking.length, 1);
  assert.equal(st.tracking[0].number, '9400111899562000111');
  assert.match(st.message, /heavyweight tee has shipped/i);
});

test('Meta CAPI blocks purchase event when adsConsent is absent/false and fires ONLY when adsConsent === true', async () => {
  // 1. Without adsConsent -> zero Meta CAPI requests
  const hNoConsent = createHarness({
    mode: 'live',
    allowLiveOrders: 'true',
    reviewRequired: true,
    extraEnv: { META_CAPI_ACCESS_TOKEN: 'meta_capi_secret' },
  });
  const id1 = '33334444-5555-4666-8777-888899990001';
  await hNoConsent.service.checkout({
    heavensProduct: 'heavens_poster',
    size: '16x20',
    country: 'US',
    requestId: id1,
    proofApproved: true,
    artworkDataUrl: fakeValidPngDataUrl(),
    attribution: { adsConsent: false, utm_source: 'meta' },
  });
  const stripeCfg1 = hNoConsent.calls.find((c) => c.kind === 'stripe_create').config;
  assert.equal(stripeCfg1.metadata.pf_ads_consent, undefined);

  const ord1 = hNoConsent.rows.get(id1);
  const sess1 = {
    id: 'cs_ssot_test_1',
    metadata: { ...stripeCfg1.metadata },
    payment_status: 'paid',
    currency: 'usd',
    amount_subtotal: ord1.total,
    amount_total: ord1.total,
    customer_details: { email: 'noconsent@example.com' },
    collected_information: { shipping_details: { name: 'No Consent', address: { line1: '1 Main', city: 'Kahului', state: 'HI', country: 'US', postal_code: '96732' } } },
  };
  hNoConsent.setPaidSession(sess1);
  await hNoConsent.service.fulfill(sess1);
  assert.equal(hNoConsent.calls.filter((c) => c.url?.includes('graph.facebook.com')).length, 0);

  // 2. With affirmative adsConsent: true -> fires Meta CAPI once
  const hConsent = createHarness({
    mode: 'live',
    allowLiveOrders: 'true',
    reviewRequired: true,
    extraEnv: { META_CAPI_ACCESS_TOKEN: 'meta_capi_secret' },
  });
  const id2 = '33334444-5555-4666-8777-888899990002';
  await hConsent.service.checkout({
    heavensProduct: 'heavens_poster',
    size: '16x20',
    country: 'US',
    requestId: id2,
    proofApproved: true,
    artworkDataUrl: fakeValidPngDataUrl(),
    attribution: { adsConsent: true, fbp: 'fb.1.123456.7890' },
  });
  const stripeCfg2 = hConsent.calls.find((c) => c.kind === 'stripe_create').config;
  assert.equal(stripeCfg2.metadata.pf_ads_consent, 'true');

  const ord2 = hConsent.rows.get(id2);
  const sess2 = {
    id: 'cs_ssot_test_1',
    metadata: { ...stripeCfg2.metadata },
    payment_status: 'paid',
    currency: 'usd',
    amount_subtotal: ord2.total,
    amount_total: ord2.total,
    customer_details: { email: 'consented@example.com' },
    collected_information: { shipping_details: { name: 'Yes Consent', address: { line1: '1 Main', city: 'Kahului', state: 'HI', country: 'US', postal_code: '96732' } } },
  };
  hConsent.setPaidSession(sess2);
  await hConsent.service.fulfill(sess2);
  assert.equal(hConsent.calls.filter((c) => c.url?.includes('graph.facebook.com')).length, 1);
});

test('Unified TikTok Shop US router routes tees->Printify, prints->Prodigi, tarot->QPMN and enforces zero off-platform URLs', async () => {
  const baseAddress = {
    first_name: 'Maya',
    last_name: 'Lin',
    email: 'maya@example.com',
    address1: '100 Main St',
    city: 'Chicago',
    region: 'IL',
    zip: '60606',
    country: 'US',
  };

  // 1. Tee -> Printify 30158966
  const teeRes = await TikTokRouter.routeFulfillmentOrder({
    id: 'TTS-ORDER-1',
    external_id: 'TTS-ORDER-1',
    channel: 'tiktok_shop',
    line_items: [{ metadata: { sku: 'HVN-TEE-CC1717-GEM-L', variant_label: 'Blossom / L', personalization: 'June 20 1991, 8:30am, Winchester VA' } }],
    address_to: baseAddress,
  });
  assert.equal(teeRes.ok, true);
  assert.equal(teeRes.route.supplier, 'printify');
  assert.equal(teeRes.route.storeId, '30158966');
  assert.equal(teeRes.tiktokCompliant, true);
  assert.equal(teeRes.renderGuardrails.includeOffPlatformUrls, false);

  // 2. Print -> Prodigi v4 verified SKU
  const printRes = await TikTokRouter.routeFulfillmentOrder({
    id: 'TTS-ORDER-2',
    external_id: 'TTS-ORDER-2',
    channel: 'tiktok_shop',
    line_items: [{ metadata: { sku: 'HVN-FOIL-12X16-GOL', personalization: '10/31/1995 Chicago IL' } }],
    address_to: baseAddress,
  });
  assert.equal(printRes.ok, true);
  assert.equal(printRes.route.supplier, 'prodigi');
  assert.equal(printRes.payload.items[0].sku, 'ART-FOIL-GOL-12X16');
  assert.equal(printRes.payload.metadata.includeOffPlatformUrls, false);

  // 3. 5x7 Gold-Foil Tarot -> QPMN 934706119
  const tarotRes = await TikTokRouter.routeFulfillmentOrder({
    id: 'TTS-ORDER-3',
    external_id: 'TTS-ORDER-3',
    channel: 'tiktok_shop',
    line_items: [{ metadata: { sku: 'HVN-TAROT-5X7-FOIL', personalization: '1991-06-20 08:30 Winchester VA' } }],
    address_to: baseAddress,
  });
  assert.equal(tarotRes.ok, true);
  assert.equal(tarotRes.route.supplier, 'qpmn');
  assert.equal(tarotRes.route.storeId, '934706119');
  assert.equal(tarotRes.payload.items[0].sku, 'HVN-TAROT-5X7-FOIL');
  assert.equal(tarotRes.payload.items[0].dimensions.widthPx, 1500);
  assert.equal(tarotRes.payload.items[0].dimensions.heightPx, 2100);
  assert.equal(tarotRes.payload.metadata.includeOffPlatformUrls, false);

  // 4. Blocks off-platform URL leakage in printed artwork copy on TikTok Shop
  await assert.rejects(
    () => TikTokRouter.routeFulfillmentOrder({
      id: 'TTS-ORDER-BAD',
      channel: 'tiktok_shop',
      sku: 'HVN-TAROT-5X7-FOIL',
      design: { subtitle: 'Visit https://www.pathfindr.world for more!' },
      address_to: baseAddress,
    }),
    (err) => err.code === 'TIKTOK_OFF_PLATFORM_URL_BLOCKED'
  );
});

test('api/printify-webhook.js verifies HMAC, saves tracking, and dispatches idempotent Resend shipping & delivery emails', async () => {
  const h = createHarness({ mode: 'live' });
  const orderId = '44445555-6666-4777-8888-999900001111';
  h.rows.set(orderId, {
    id: orderId,
    stripe_session_id: 'cs_ssot_test_1',
    mode: 'live',
    status: 'submitted',
    design: {
      heavensProduct: 'heavens_tee',
      title: 'Gemini to the core · Birth Sky Tee',
      fulfillment: { supplier: 'printify', supplierOrderId: 'pfy_123' },
    },
  });
  h.setPaidSession({
    id: 'cs_ssot_test_1',
    customer_details: { email: 'customer@example.com' },
    metadata: {},
  });

  const sentMails = [];
  const secret = 'pfy_webhook_secret_32bytes_test!';
  const webhookHandler = createPrintifyWebhookHandler({
    getRuntime: () => ({ db: h.db, stripe: h.stripe, settings: { mode: 'live' } }),
    getSecret: () => secret,
    sendShipping: async (args) => {
      sentMails.push(args);
      return { id: 're_ship_1' };
    },
  });

  const invoke = async (payload, sigOverride = null) => {
    const raw = JSON.stringify(payload);
    const sig = sigOverride !== null
      ? sigOverride
      : 'sha256=' + crypto.createHmac('sha256', secret).update(raw).digest('hex');
    let status;
    let bodyOut = '';
    await webhookHandler(
      { method: 'POST', rawBody: raw, headers: { 'x-pfy-signature': sig } },
      { setHeader() {}, set statusCode(v) { status = v; }, end(v) { bodyOut = v; } }
    );
    return { status, body: JSON.parse(bodyOut) };
  };

  const shipEvent = {
    id: 'evt_pfy_1',
    type: 'order:shipment:created',
    resource: {
      id: 'pfy_123',
      data: {
        external_id: orderId,
        carrier: {
          code: 'USPS',
          tracking_number: '9400111899562999888',
          tracking_url: 'https://tools.usps.com/go/TrackConfirmAction?tLabels=9400111899562999888',
        },
      },
    },
  };

  // Invalid HMAC -> 401
  const badSig = await invoke(shipEvent, 'sha256=' + '0'.repeat(64));
  assert.equal(badSig.status, 401);
  assert.equal(sentMails.length, 0);

  // Valid HMAC -> persists tracking + emails customer once
  const okShip = await invoke(shipEvent);
  assert.equal(okShip.status, 200);
  assert.equal(okShip.body.emailed, true);
  assert.equal(sentMails.length, 1);
  assert.equal(sentMails[0].productKind, 'heavens_tee');
  assert.equal(sentMails[0].number, '9400111899562999888');
  assert.equal(h.rows.get(orderId).design.fulfillment.tracking[0].number, '9400111899562999888');

  // Repeat webhook -> idempotent (zero duplicate emails!)
  const dupShip = await invoke(shipEvent);
  assert.equal(dupShip.status, 200);
  assert.equal(dupShip.body.emailed, false);
  assert.equal(sentMails.length, 1);

  // Delivered webhook -> sends delivery confirmation
  const delivEvent = { ...shipEvent, id: 'evt_pfy_2', type: 'order:shipment:delivered' };
  const okDeliv = await invoke(delivEvent);
  assert.equal(okDeliv.status, 200);
  assert.equal(okDeliv.body.emailed, true);
  assert.equal(sentMails.length, 2);
  assert.equal(sentMails[1].delivered, true);

  // Verify mail.cjs renders accurate nouns for tarot, tee, and poster
  assert.equal(Mail.itemDescriptor('heavens_tarot').noun, 'tarot card');
  assert.equal(Mail.itemDescriptor('heavens_tee').noun, 'heavyweight tee');
  assert.equal(Mail.itemDescriptor('heavens_poster').noun, 'celestial plate');
});

test('GET /api/prints?action=catalog returns public SSOT catalog and availability cleanly', async () => {
  let status, raw = '';
  await printsApiHandler(
    { method: 'GET', url: '/api/prints?action=catalog', headers: {} },
    { setHeader() {}, set statusCode(v) { status = v; }, end(v) { raw = v; } }
  );
  assert.equal(status, 200);
  const json = JSON.parse(raw);
  assert.equal(json.version, CatalogSSOT.CATALOG_VERSION);
  assert.equal(json.freeSavedSkiesLimit, 10);
  assert.equal(json.defaultSkyVeil, 'veiled');
  assert.equal(json.products.heavens_tarot.editions['foil-400'].retailCents, 1800);
  assert.equal(json.products.heavens_poster.sizes['24x36'].framed, 28900);
  assert.equal(json.products.heavens_tee.blanks['CC-1717'].retailCents, 4900);
  assert.ok(Array.isArray(json.availability.products));
  assert.ok(json.availability.products.includes('heavens_tarot'));
});

test('api/heavens-personal-guide.js accepts first_sky_interactive mode and migrations enforce 5x7 & 10 saved skies', async () => {
  let savedPayload = null;
  const mockStore = {
    authorizeRequest: async () => ({
      authorized: true,
      isPreviewKey: false,
      user: { id: 'user_uuid_1', displayName: 'Maya' },
      entitlement: { tier: 'full_folio', hasFullFolio: true, hasDailyOracle: false },
    }),
    assertCanGenerate: () => {},
    savePersonalizedGuide: async (args) => {
      savedPayload = args;
      return { id: 'guide_first_sky_1', status: 'ready', chart_signature: args.chartSignature, expires_at: '2027-01-19T00:00:00Z' };
    },
  };

  const guideHandler = createPersonalGuideHandler({ getStore: () => mockStore });
  const validFirstSkyTour = {
    mode: 'first_sky_interactive',
    chartSignature: 'leda_aabbccddeeff',
    dateStr: '2026-12-19',
    displayName: 'Maya',
    chartFacts: {
      sunSign: 'Gemini',
      moonSign: 'Libra',
      risingSign: 'Leo',
      timeUnknown: false,
      verifiedDates: [],
    },
    lessons: [
      {
        id: 'first_sky_1',
        kind: 'natal_transits',
        personalized: true,
        steps: [
          {
            clipId: 'first_sky_step_1',
            title: 'Your Birth Sky',
            estSec: 18,
            narrationScript: 'Welcome Maya. Your Sun sits in Gemini, your Moon shines in Libra, and Leo rises on the eastern horizon.',
            audioSource: { cacheKey: 'leda_aabbccddeeff:2026-12:first_sky_interactive:first_sky_step_1' },
            beats: [
              {
                atFrac: 0.05,
                anchorPhrase: 'Welcome Maya',
                camera: { focus: 'center', zoom: 1.2 },
                collar: { mode: 'dual_layer' },
                portal: { kind: 'off' },
              },
              {
                atFrac: 0.55,
                anchorPhrase: 'Leo rises',
                camera: { focus: 'horizon:east', zoom: 1.4 },
                collar: { mode: 'degree_tracker' },
                portal: { kind: 'off' },
              },
            ],
          },
        ],
      },
    ],
  };

  let status, raw = '';
  await guideHandler(
    { method: 'POST', headers: { authorization: 'Bearer test_jwt' }, body: { tour: validFirstSkyTour, synthesizeSteps: [] } },
    { setHeader() {}, set statusCode(v) { status = v; }, end(v) { raw = v; } }
  );
  const res = JSON.parse(raw);
  assert.equal(status, 200, `Expected 200 for first_sky_interactive, got ${status}: ${raw}`);
  assert.equal(res.ok, true);
  assert.equal(res.delivered, true);
  assert.equal(savedPayload.mode, 'first_sky_interactive');

  // Verify Supabase migrations exist and contain required idempotent constraints & 10-sky limits
  const mig038 = fs.readFileSync(path.join(ROOT, 'supabase/migrations/038_heavens_tarot_and_saved_limits.sql'), 'utf8');
  assert.ok(mig038.includes("'5x7'"));
  assert.ok(mig038.includes("'5x7-3pack'"));
  assert.ok(mig038.includes('print_orders_size_check'));
  assert.ok(mig038.includes('v_existing_count >= 10'));
  assert.ok(mig038.includes('public.print_designs'));

  const migHvn003 = fs.readFileSync(path.join(ROOT, 'supabase/heavens/003_free_tier_ten_saved_skies.sql'), 'utf8');
  assert.ok(migHvn003.includes('enforce_natal_chart_tier_limit'));
  assert.ok(migHvn003.includes('v_existing_count >= 10'));
  assert.ok(migHvn003.includes('public.natal_charts'));
  // Verify Migration 038 enforces 10-entry cap on saved-skies.js 'heavens_sky_v1' rows in BOTH trigger checks!
  const skyV1Matches = mig038.match(/'heavens_sky_v1'/g) || [];
  assert.equal(skyV1Matches.length, 2, 'Migration 038 must match heavens_sky_v1 in both v_is_celestial and COUNT(*)');
});

test('QA Tier 1 fixes: separate front Magic Square & back sky Printify uploads, zero Shaka->CC1717 fallback, updated Stripe copy', async () => {
  const h = createHarness({
    mode: 'live',
    allowLiveOrders: 'true',
    reviewRequired: true,
    extraEnv: { PRINTIFY_API_TOKEN: 'pfy_live_token_test' },
  });

  // 1. CC-1717 with separate front Magic Square PNG & back Sky PNG uploads TWO distinct image IDs to Printify
  const ccId = '99991111-2222-4333-8444-555566667771';
  await h.service.checkout({
    heavensProduct: 'heavens_tee',
    blankId: 'CC-1717',
    shirtColor: 'pepper',
    shirtSize: 'L',
    sunSign: 'Gemini',
    country: 'US',
    requestId: ccId,
    proofApproved: true,
    frontArtworkDataUrl: fakeValidPngDataUrl(),
    artworkDataUrl: fakeValidPngDataUrl(),
  });
  const ccOrder = h.rows.get(ccId);
  assert.equal(ccOrder.design.frontAssetPath, `${ccId}/heavens-tee-front.png`);
  assert.equal(h.uploads.has(`${ccId}/heavens-tee-front.png`), true);
  assert.equal(h.uploads.has(`${ccId}/heavens-tee-back.png`), true);

  const stripeCfg = h.calls.find((c) => c.kind === 'stripe_create').config;
  const lineItem = stripeCfg.line_items[0].price_data.product_data;
  assert.ok(lineItem.description.includes('4×4 Arcane Magic Square (front chest) + Custom Birth Sky & Ephemeris (back)'));
  assert.ok(!lineItem.name.includes('to the core'));
  assert.ok(!lineItem.description.includes('to the core'));

  const ccSession = {
    id: 'cs_ssot_test_1',
    metadata: { product_type: 'pathfindr_print', print_order_id: ccId },
    payment_status: 'paid',
    currency: 'usd',
    amount_subtotal: ccOrder.total,
    amount_total: ccOrder.total,
    customer_details: { email: 'cc@example.com' },
    collected_information: { shipping_details: { name: 'CC Buyer', address: { line1: '1 Main', city: 'Kahului', state: 'HI', country: 'US', postal_code: '96732' } } },
  };
  h.setPaidSession(ccSession);
  await h.service.fulfill(ccSession);
  const ccApproved = await h.service.fulfill(ccSession, { approved: true });
  // Without PRINTIFY_AUTO_SEND_TO_PRODUCTION='true', Printify order stays pending hold honestly (never false submitted)
  assert.equal(ccApproved.fulfilled, false);
  assert.equal(ccApproved.studioDispatchRequired, true);
  assert.equal(ccApproved.supplierDispatch.submitted, false);
  assert.equal(ccApproved.supplierDispatch.orderCreated, true);
  assert.equal(ccApproved.supplierDispatch.sentToProduction, false);
  assert.equal(ccApproved.supplierDispatch.mode, 'api_pending_production');
  assert.equal(h.rows.get(ccId).status, 'needs_attention');
  assert.ok(ccApproved.supplierDispatch.frontImageId.startsWith('pfy_img_front_'));
  assert.ok(ccApproved.supplierDispatch.backImageId.startsWith('pfy_img_back_'));
  assert.notEqual(ccApproved.supplierDispatch.frontImageId, ccApproved.supplierDispatch.backImageId);

  const prodCall = h.calls.find((c) => c.url?.endsWith('/products.json'));
  const placeholders = prodCall.body.print_areas[0].placeholders;
  assert.equal(placeholders.find((p) => p.position === 'front').images[0].id, ccApproved.supplierDispatch.frontImageId);
  assert.equal(placeholders.find((p) => p.position === 'back').images[0].id, ccApproved.supplierDispatch.backImageId);

  // 2. Shaka Wear SHMHSS ($58) MUST fail closed at checkout by default (503) and NEVER call Printify CC-1717 Blueprint 706!
  const shakaCallsBefore = h.calls.filter((c) => c.url?.includes('api.printify.com')).length;
  const shakaId = '99991111-2222-4333-8444-555566667772';
  await assert.rejects(
    () => h.service.checkout({
      heavensProduct: 'heavens_tee',
      blankId: 'SHAKA-SHMHSS',
      shirtColor: 'black',
      shirtSize: 'L',
      sunSign: 'Scorpio',
      country: 'US',
      requestId: shakaId,
      proofApproved: true,
      frontArtworkDataUrl: fakeValidPngDataUrl(),
      artworkDataUrl: fakeValidPngDataUrl(),
    }),
    (err) => err.status === 503 && /Shaka Wear 7\.5 oz blank is temporarily unavailable/i.test(err.message)
  );
  assert.equal(
    h.calls.filter((c) => c.url?.includes('api.printify.com')).length,
    shakaCallsBefore,
    'Shaka Wear must NEVER make a Printify CC-1717 Blueprint 706 API call'
  );

  // 3. printify-fulfillment.cjs processCustomTeeOrder also blocks Shaka Wear -> CC-1717 fallback
  const pfyHold = await Printify.processCustomTeeOrder(
    { id: 'shaka-worker-1', design: { heavensProduct: 'heavens_tee', blankId: 'SHAKA-SHMHSS', birthDate: '1991-06-20', birthLocation: 'Winchester VA' } },
    { renderTee: async () => { throw new Error('Should not render CC-1717 for Shaka Wear'); } }
  );
  assert.equal(pfyHold.ok, false);
  assert.equal(pfyHold.studioDispatchRequired, true);
  assert.equal(pfyHold.code, 'STUDIO_DISPATCH_REQUIRED');
});

test('QA Tier 1 fixes: folio-3 multi-card QPMN upload, QPMN tracking webhook via api/print-shipping.js, receipt/mail/order-review copy', async () => {
  const h = createHarness({
    mode: 'live',
    allowLiveOrders: 'true',
    reviewRequired: true,
    extraEnv: { QPMN_API_TOKEN: 'qpmn_live_token_test' },
  });

  const id = '88881111-2222-4333-8444-555566667773';
  await h.service.checkout({
    heavensProduct: 'heavens_tarot',
    tarotEdition: 'folio-3',
    title: 'Natal 3-Card Foil Folio',
    country: 'US',
    requestId: id,
    proofApproved: true,
    artworkDataUrl: fakeValidPngDataUrl(),
    extraArtworkDataUrls: [fakeValidPngDataUrl(), fakeValidPngDataUrl()],
    backArtworkDataUrl: fakeValidPngDataUrl(),
  });
  const order = h.rows.get(id);
  assert.equal(order.design.extraAssetPaths.length, 2);
  assert.equal(order.design.backAssetPath, `${id}/heavens-tarot-back.png`);

  const session = {
    id: 'cs_ssot_test_1',
    metadata: { product_type: 'pathfindr_print', print_order_id: id },
    payment_status: 'paid',
    currency: 'usd',
    amount_subtotal: order.total,
    amount_total: order.total,
    customer_details: { email: 'folio3@example.com' },
    collected_information: { shipping_details: { name: 'Folio Buyer', address: { line1: '3 Star Rd', city: 'Kahului', state: 'HI', country: 'US', postal_code: '96732' } } },
  };
  h.setPaidSession(session);
  await h.service.fulfill(session);
  const approved = await h.service.fulfill(session, { approved: true });
  assert.equal(approved.supplierDispatch.submitted, true);
  assert.equal(approved.supplierDispatch.cardAssetsCount, 4);

  const qpmnPost = h.calls.find((c) => c.url?.includes('qpmarketnetwork.com') && c.method === 'POST');
  assert.equal(qpmnPost.body.items[0].assets.length, 4);
  assert.deepEqual(
    qpmnPost.body.items[0].assets.map((a) => a.role || a.printArea),
    ['sun', 'moon', 'rising', 'back']
  );
  assert.match(qpmnPost.body.callbackUrl, /\/api\/print-shipping\?provider=qpmn&id=/);

  // Trigger QPMN tracking callback through api/print-shipping.js using exact signed callbackUrl!
  const cbUrl = new URL(qpmnPost.body.callbackUrl);
  const shippingHandler = createPrintShippingHandler({
    getRuntime: () => ({ settings: { origin: 'https://www.pathfindr.world' }, service: h.service }),
  });
  let cbStatus = 0;
  let cbText = '';
  await shippingHandler(
    {
      method: 'POST',
      url: cbUrl.pathname + cbUrl.search,
      body: {
        status: 'Shipped',
        shipments: [{ status: 'Shipped', carrier: 'USPS', tracking_number: 'QPMN-FOLIO-777', tracking_url: 'https://tools.usps.com/go/TrackConfirmAction?tLabels=QPMN-FOLIO-777' }],
      },
    },
    { setHeader() {}, set statusCode(v) { cbStatus = v; }, end(v) { cbText = v; } }
  );
  assert.equal(cbStatus, 200);
  assert.equal(cbText, 'ok');
  assert.equal(h.rows.get(id).design.fulfillment.tracking[0].number, 'QPMN-FOLIO-777');
  const shipMail = h.emails.find((e) => e.kind === 'shipping');
  assert.ok(shipMail);
  assert.equal(shipMail.productKind, 'heavens_tarot');
  assert.equal(shipMail.number, 'QPMN-FOLIO-777');

  // Verify mail.cjs does NOT promise high-resolution digital download on physical Heavens receipts
  const origFetch = global.fetch;
  const origKey = process.env.PRINTS_RESEND_KEY;
  process.env.PRINTS_RESEND_KEY = 're_test_key';
  let capturedHeavensMail = null;
  let capturedIslandMail = null;
  try {
    global.fetch = async (_url, opts) => {
      const parsed = JSON.parse(opts.body);
      if (parsed.subject.includes('tarot')) capturedHeavensMail = parsed;
      else capturedIslandMail = parsed;
      return { ok: true, json: async () => ({ id: 'mail_ok' }) };
    };
    await Mail.sendReceipt({ to: 'a@example.com', id: 'ord1', url: 'https://www.pathfindr.world/prints/receipt', title: 'Birth Sky', physical: true, waiting: true, productKind: 'heavens_tarot', isHeavens: true });
    await Mail.sendReceipt({ to: 'b@example.com', id: 'ord2', url: 'https://www.pathfindr.world/prints/receipt', title: 'Maui', physical: true, waiting: true });
  } finally {
    global.fetch = origFetch;
    process.env.PRINTS_RESEND_KEY = origKey;
  }
  assert.ok(!capturedHeavensMail.text.includes('high-resolution digital artwork'));
  assert.ok(capturedHeavensMail.text.includes('Follow your order status and live carrier tracking here'));
  assert.ok(capturedIslandMail.text.includes('high-resolution digital artwork'));

  // Verify receipt.js maps tarot-foil-folio-3 and order-review.html is supplier-aware
  const receiptSrc = fs.readFileSync(path.join(ROOT, 'prints/receipt.js'), 'utf8');
  assert.ok(receiptSrc.includes('tarot-foil-folio-3'));
  assert.ok(receiptSrc.includes('400 gsm 22k gold-foil 3-card collector folio'));
  const reviewHtml = fs.readFileSync(path.join(ROOT, 'prints/order-review.html'), 'utf8');
  assert.ok(reviewHtml.includes('Prodigi, Printify, or QPMN'));
});

test('QA Tier 1 fixes: TikTok router fails closed without fake assets.internal.invalid on live + supports live Prodigi + consent/HTML pricing sync', async () => {
  const baseAddress = {
    first_name: 'Maya',
    last_name: 'Lin',
    email: 'maya@example.com',
    address1: '100 Main St',
    city: 'Chicago',
    region: 'IL',
    zip: '60606',
    country: 'US',
  };

  // 1. Live Prodigi / QPMN calls without real HTTPS artworkUrl MUST fail closed (never emit assets.internal.invalid!)
  const missingProdigiArt = await TikTokRouter.routeFulfillmentOrder(
    {
      id: 'TTS-LIVE-NOART-1',
      channel: 'tiktok_shop',
      line_items: [{ metadata: { sku: 'HVN-PRINT-16X20-FAP', personalization: '10/31/1995 Chicago IL' } }],
      address_to: baseAddress,
    },
    { executeLive: true, prodigiApiKey: 'prodigi_live_key' }
  );
  assert.equal(missingProdigiArt.ok, false);
  assert.equal(missingProdigiArt.needsArtworkRender, true);
  assert.equal(missingProdigiArt.code, 'MISSING_ARTWORK_URL');

  const missingQpmnArt = await TikTokRouter.routeFulfillmentOrder(
    {
      id: 'TTS-LIVE-NOART-2',
      channel: 'tiktok_shop',
      line_items: [{ metadata: { sku: 'HVN-TAROT-5X7-FOIL', personalization: '10/31/1995 Chicago IL' } }],
      address_to: baseAddress,
    },
    { executeLive: true }
  );
  assert.equal(missingQpmnArt.ok, false);
  assert.equal(missingQpmnArt.needsArtworkRender, true);

  // 2. Live Prodigi submission succeeds cleanly when real HTTPS artworkUrl is supplied
  const prodigiCalls = [];
  const livePrintRes = await TikTokRouter.routeFulfillmentOrder(
    {
      id: 'TTS-LIVE-PRINT-1',
      channel: 'tiktok_shop',
      line_items: [{ metadata: { sku: 'HVN-PRINT-24X36-FAP', personalization: '10/31/1995 Chicago IL' } }],
      address_to: baseAddress,
    },
    {
      executeLive: true,
      prodigiApiKey: 'prodigi_live_key',
      artworkUrl: 'https://cdn.example.com/signed/tts-live-print-1.png',
      fetcher: async (url, init) => {
        prodigiCalls.push({ url, body: JSON.parse(init.body) });
        return { ok: true, json: async () => ({ outcome: 'Created', order: { id: 'ord_tts_prodigi_1' } }) };
      },
    }
  );
  assert.equal(livePrintRes.ok, true);
  assert.equal(livePrintRes.dryRun, false);
  assert.equal(livePrintRes.submission.order.id, 'ord_tts_prodigi_1');
  assert.equal(prodigiCalls.length, 1);
  assert.equal(prodigiCalls[0].body.items[0].sku, 'GLOBAL-FAP-24X36');
  assert.equal(prodigiCalls[0].body.metadata.includeOffPlatformUrls, false);

  // 3. consent.js POLICY_VERSION is 2026-12-19 and heavens HTML reflects $49 / $58 SSOT tee pricing & 4x4 Magic Square parity
  const consentSrc = fs.readFileSync(path.join(ROOT, 'consent.js'), 'utf8');
  assert.ok(consentSrc.includes("POLICY_VERSION = '2026-12-19'"));
  for (const rel of ['heavens/index.html', 'heavens/heavens1.html']) {
    const html = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.ok(html.includes('Comfort Colors 1717 (6.1 oz &middot; $49)'), `${rel} must show $49 for CC-1717`);
    assert.ok(html.includes('Shaka Wear 7.5 oz Max ($58)'), `${rel} must show $58 for Shaka Wear`);
    assert.ok(html.includes('data-poster-size="24x36"'), `${rel} must include 24x36 size`);
    assert.ok(html.includes('data-order-tab="tarot"'), `${rel} must include 5x7 Tarot tab`);
    assert.ok(html.includes('4&times;4 Arcane Magic Square'), `${rel} must show 4x4 Arcane Magic Square tee copy`);
    assert.ok(!html.includes('to the core'), `${rel} must not retain legacy "to the core" tee copy`);
  }

  // 4. heavens/src/ui/commerce-studio.js sends frontArtworkDataUrl, extraArtworkDataUrls, tracks heavens_tarot, and has zero stale Friday release copy
  const commerceStudioSrc = fs.readFileSync(path.join(ROOT, 'heavens/src/ui/commerce-studio.js'), 'utf8');
  assert.ok(commerceStudioSrc.includes('frontArtworkDataUrl'));
  assert.ok(commerceStudioSrc.includes('extraArtworkDataUrls'));
  assert.ok(commerceStudioSrc.includes('heavens_tarot'));
  assert.ok(!commerceStudioSrc.includes('to the core'));
  assert.ok(!commerceStudioSrc.includes('Friday release'));

  // 5. processCustomTeeOrder refuses Shaka Wear (no Printify blueprintId) instead of falling back to Blueprint 706
  const shakaRes = await Printify.processCustomTeeOrder(
    {
      id: 'SHAKA-GUARD-1',
      blankId: 'SHAKA-SHMHSS',
      sku: 'HVN-TEE-SHAKA-SHMHSS-BLACK-L',
      line_items: [{ metadata: { sku: 'HVN-TEE-SHAKA-SHMHSS-BLACK-L', personalization: '10/31/1995 Chicago IL' } }],
    },
    {
      renderTee: async () => {
        throw new Error('renderTee must NOT be invoked for unverified Shaka blank');
      },
    }
  );
  assert.equal(shakaRes.ok, false);
  assert.equal(shakaRes.studioDispatchRequired, true);
  assert.equal(shakaRes.code, 'STUDIO_DISPATCH_REQUIRED');
  assert.equal(shakaRes.blankId, 'SHAKA-SHMHSS');
});

test('QA Tier 2 fixes: Printify webhook fails closed without secret, un-submitted Shaka/studio orders stay needs_attention (never false submitted), check-prints-release matches catalog schema', async () => {
  // 1. Printify webhook MUST fail closed when PRINTIFY_WEBHOOK_SECRET is unset
  const { verifyPrintifySignature } = require('../api/printify-webhook.js');
  assert.equal(verifyPrintifySignature(Buffer.from('{}'), 'sha256=' + 'a'.repeat(64), ''), false);
  assert.equal(verifyPrintifySignature(Buffer.from('{}'), '', null), false);
  const noSecretHandler = createPrintifyWebhookHandler({ getSecret: () => '' });
  let statusCode = 0;
  let respBody = '';
  await noSecretHandler(
    { method: 'POST', headers: {}, body: JSON.stringify({ type: 'order:shipment:created' }) },
    { setHeader() {}, end(s) { respBody = s; }, set statusCode(c) { statusCode = c; }, get statusCode() { return statusCode; } }
  );
  assert.equal(statusCode, 503);
  assert.equal(JSON.parse(respBody).ok, false);

  // 2. commerce.cjs: Shaka Wear fails closed at checkout by default (503), and even if explicitly enabled via PRINTS_ALLOW_SHAKA_ORDERS,
  //    approving it (no Printify blueprintId) MUST persist needs_attention (NEVER false status='submitted')
  const hDefault = createHarness({ extraEnv: { PRINTIFY_API_TOKEN: 'pfy_live_tok_test' } });
  await assert.rejects(
    () => hDefault.service.checkout({
      requestId: crypto.randomUUID(),
      heavensProduct: 'heavens_tee',
      blankId: 'SHAKA-SHMHSS',
      shirtColor: 'black',
      shirtSize: 'L',
      sunSign: 'Gemini',
      country: 'US',
      proofApproved: true,
      returnPath: '/prints/',
      artworkDataUrl: fakeValidPngDataUrl(),
      frontArtworkDataUrl: fakeValidPngDataUrl(),
    }),
    (err) => err.status === 503 && /Shaka Wear 7\.5 oz blank is temporarily unavailable/i.test(err.message)
  );

  const h = createHarness({ extraEnv: { PRINTIFY_API_TOKEN: 'pfy_live_tok_test', PRINTS_ALLOW_SHAKA_ORDERS: 'true' } });
  const shakaCheckout = await h.service.checkout({
    requestId: crypto.randomUUID(),
    heavensProduct: 'heavens_tee',
    blankId: 'SHAKA-SHMHSS',
    shirtColor: 'black',
    shirtSize: 'L',
    sunSign: 'Gemini',
    country: 'US',
    proofApproved: true,
    returnPath: '/prints/',
    artworkDataUrl: fakeValidPngDataUrl(),
    frontArtworkDataUrl: fakeValidPngDataUrl(),
  });
  assert.ok(shakaCheckout.url.startsWith('https://checkout.stripe.com/'));
  const orderRow = [...h.rows.values()][0];
  const paidSessionObj = {
    id: orderRow.stripe_session_id,
    payment_status: 'paid',
    amount_subtotal: orderRow.total,
    amount_total: orderRow.total,
    currency: 'usd',
    customer_details: { name: 'Ari Test', email: 'ari@example.com' },
    collected_information: {
      shipping_details: {
        name: 'Ari Test',
        address: { line1: '100 Main St', city: 'Maui', state: 'HI', postal_code: '96753', country: 'US' },
      },
    },
    metadata: { product_type: 'pathfindr_print', print_order_id: orderRow.id },
  };
  h.setPaidSession(paidSessionObj);
  await h.service.fulfill(paidSessionObj);
  const reviewEmail = h.emails.find((e) => e.kind === 'review');
  const reviewKey = new URL(reviewEmail.url).hash.match(/key=([a-f0-9]{64})/)[1];
  const approveRes = await h.service.reviewOrder({ id: orderRow.id, key: reviewKey, action: 'approve', confirmed: true });
  assert.equal(approveRes.fulfilled, false);
  assert.equal(approveRes.studioDispatchRequired, true);
  assert.equal(h.rows.get(orderRow.id).status, 'needs_attention');
  const reviewAfter = await h.service.reviewOrder({ id: orderRow.id, key: reviewKey });
  assert.equal(reviewAfter.submitted, false);
  assert.equal(reviewAfter.studioDispatchRequired, true);
  assert.equal(reviewAfter.extraArtworks.length, 1);
  assert.equal(reviewAfter.extraArtworks[0].role, 'front_magic_square');

  // 3. scripts/check-prints-release.cjs matches GET /api/prints?action=catalog schema
  const checkSrc = fs.readFileSync(path.join(ROOT, 'scripts/check-prints-release.cjs'), 'utf8');
  assert.ok(checkSrc.includes("products?.heavens_tarot?.editions?.['foil-400']"));
  assert.ok(!checkSrc.includes("catalog?.tarot?.editions"));
});
