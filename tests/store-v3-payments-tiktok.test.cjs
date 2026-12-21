'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..');

const CatalogSSOT = require('../prints/catalog-ssot.js');
const Commerce = require('../prints/server/commerce.cjs');
const Printify = require('../prints/server/printify-fulfillment.cjs');
const TikTokRouter = require('../prints/server/tiktok-fulfillment-router.cjs');
const printsApiHandler = require('../api/prints.js');

function fakeValidPngDataUrl() {
  const buf = Buffer.alloc(320, 0x00);
  Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]).copy(buf, 0);
  return `data:image/png;base64,${buf.toString('base64')}`;
}

function createHarness({
  mode = 'live',
  allowLiveOrders = 'true',
  allowDigitalOrders = 'false',
  reviewRequired = true,
  extraEnv = {},
} = {}) {
  const rows = new Map();
  const uploads = new Map();
  const stripeCreateCalls = [];
  const stripeRetrieveCalls = [];
  const emails = [];
  const sessionsById = new Map();
  let sessionCounter = 0;

  const env = {
    PRINTS_MODE: mode,
    PRINTS_ORIGIN: 'https://www.pathfindr.world',
    PRODIGI_API_KEY: 'prodigi_test_key',
    STRIPE_SECRET_KEY: mode === 'live' ? 'sk_live_storev3_fixture' : 'sk_test_storev3_fixture',
    PRINTS_STRIPE_WEBHOOK_SECRET: 'whsec_storev3_fixture_secret_key',
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'supabase_fixture',
    PRINTS_ALLOW_LIVE_ORDERS: allowLiveOrders,
    PRINTS_ALLOW_DIGITAL_ORDERS: allowDigitalOrders,
    PRINTS_REQUIRE_REVIEW: String(reviewRequired),
    ...extraEnv,
  };

  const db = {
    rpc: async () => ({ data: true, error: null }),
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

  const heavensUsers = {
    'tok-free': { id: '10000000-0000-4000-8000-000000000001', email: 'free@example.com', has_purchased: false, heavens_full_folio: false, heavens_daily_oracle_expires_at: null },
    'tok-folio': { id: '10000000-0000-4000-8000-000000000002', email: 'folio@example.com', has_purchased: true, heavens_full_folio: true, heavens_daily_oracle_expires_at: null },
    'tok-oracle': { id: '10000000-0000-4000-8000-000000000003', email: 'oracle@example.com', has_purchased: true, heavens_full_folio: true, heavens_daily_oracle_expires_at: new Date(Date.now() + 30 * 86400 * 1000).toISOString() },
  };

  const heavensDb = {
    auth: {
      getUser: async (token) => {
        const u = heavensUsers[token];
        return u ? { data: { user: { id: u.id, email: u.email } }, error: null } : { data: { user: null }, error: Error('Invalid JWT') };
      },
    },
    from(table) {
      const filters = [];
      const q = {
        select() { return q; },
        eq(k, v) { filters.push([k, v]); return q; },
        maybeSingle() {
          if (table === 'users') {
            const u = Object.values(heavensUsers).find((row) => filters.every(([k, v]) => row[k] === v)) || null;
            return Promise.resolve({ data: u, error: null });
          }
          return Promise.resolve({ data: null, error: null });
        },
        upsert(v) { return Promise.resolve({ data: v, error: null }); },
        update() { return q; },
        then(resolve, reject) { return Promise.resolve({ data: null, error: null }).then(resolve, reject); },
      };
      return q;
    },
  };

  const stripe = {
    checkout: {
      sessions: {
        create: async (config, options) => {
          sessionCounter += 1;
          const id = `cs_${mode === 'live' ? 'live' : 'test'}_v3_${sessionCounter}`;
          stripeCreateCalls.push({ id, config, options });
          const created = {
            id,
            livemode: mode === 'live',
            status: 'open',
            payment_status: 'unpaid',
            currency: 'usd',
            amount_subtotal: config.line_items.reduce((sum, li) => sum + (li.price_data?.unit_amount || 0) * (li.quantity || 1), 0),
            amount_total: config.line_items.reduce((sum, li) => sum + (li.price_data?.unit_amount || 0) * (li.quantity || 1), 0),
            created: Math.floor(Date.now() / 1000),
            client_reference_id: config.client_reference_id,
            metadata: { ...(config.metadata || {}) },
            ...(config.ui_mode === 'embedded_page'
              ? { client_secret: `${id}_secret_embedded_mock` }
              : { url: `https://checkout.stripe.com/c/pay/${id}` }),
          };
          sessionsById.set(id, created);
          return created;
        },
        retrieve: async (id) => {
          stripeRetrieveCalls.push(id);
          const sess = sessionsById.get(id);
          if (!sess) throw Object.assign(Error('No such checkout.session'), { status: 404 });
          return { ...sess };
        },
        update: async (id, { metadata }) => {
          const sess = sessionsById.get(id);
          if (sess) sess.metadata = { ...(sess.metadata || {}), ...(metadata || {}) };
          return sess || {};
        },
        expire: async () => {},
      },
    },
  };

  const fetcher = async (url, options = {}) => {
    const body = options?.body ? JSON.parse(options.body) : null;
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
    return { ok: true, json: async () => ({}), text: async () => '{}' };
  };

  const service = Commerce.createService({
    env,
    db,
    heavensDb,
    stripe,
    fetcher,
    authorizeFunding: async () => {},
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
    emails,
    sessionsById,
    stripeCreateCalls,
    stripeRetrieveCalls,
  };
}

test('SSOT exports CUSTOM_DATE_UNLOCK_CENTS = 100 across CJS, ESM, commerce.cjs, and public catalog', async () => {
  const esmMod = await import(pathToFileURL(path.join(ROOT, 'prints/catalog-ssot.mjs')).href);
  assert.equal(CatalogSSOT.CUSTOM_DATE_UNLOCK_CENTS, 100);
  assert.equal(esmMod.CUSTOM_DATE_UNLOCK_CENTS, 100);
  assert.equal(Commerce.CUSTOM_DATE_UNLOCK_CENTS, 100);
  const pub = CatalogSSOT.getPublicCatalog();
  assert.equal(pub.customDateUnlockCents, 100);
  assert.equal(pub.products.heavens_custom_date.retailCents, 100);
  assert.equal(pub.products.heavens_custom_date.shippingCents, 0);
});

test('Stripe Embedded Checkout (uiMode: embedded) works for tarot, tee, poster with return_url, no payment_method_types, and keeps hosted backwards compatible + live review hold', async () => {
  const h = createHarness({ mode: 'live', allowLiveOrders: 'true', reviewRequired: true });

  // 1. Embedded checkout for heavens_tarot
  const tarotId = 'aaaaaaaa-1111-4111-8111-000000000001';
  const tarotEmb = await h.service.checkout({
    heavensProduct: 'heavens_tarot',
    tarotEdition: 'foil-400',
    country: 'US',
    uiMode: 'embedded',
    requestId: tarotId,
    proofApproved: true,
    artworkDataUrl: fakeValidPngDataUrl(),
  });
  assert.equal(tarotEmb.uiMode, 'embedded');
  assert.ok(tarotEmb.clientSecret.endsWith('_secret_embedded_mock'));
  assert.equal(tarotEmb.orderId, tarotId);
  assert.match(tarotEmb.token, /^[a-f0-9]{64}$/);
  assert.equal(tarotEmb.unlocksFullFolio, false);
  assert.ok(tarotEmb.publishableKey && tarotEmb.publishableKey.startsWith('pk_live_'));
  assert.equal(tarotEmb.url, undefined);

  const tarotCfg = h.stripeCreateCalls[0].config;
  assert.equal(tarotCfg.ui_mode, 'embedded_page');
  assert.equal(tarotCfg.redirect_on_completion, 'if_required');
  assert.ok(tarotCfg.return_url.includes(`/prints/receipt?id=${tarotId}&token=${tarotEmb.token}&source=heavens&session_id={CHECKOUT_SESSION_ID}`));
  assert.equal(Object.hasOwn(tarotCfg, 'success_url'), false);
  assert.equal(Object.hasOwn(tarotCfg, 'cancel_url'), false);
  assert.equal(Object.hasOwn(tarotCfg, 'payment_method_types'), false);
  assert.equal(Object.hasOwn(tarotCfg, 'automatic_payment_methods'), false);

  // 2. Embedded checkout for heavens_tee
  const teeId = 'aaaaaaaa-1111-4111-8111-000000000002';
  const teeEmb = await h.service.checkout({
    heavensProduct: 'heavens_tee',
    blankId: 'CC-1717',
    shirtColor: 'pepper',
    shirtSize: 'L',
    sunSign: 'Gemini',
    country: 'US',
    uiMode: 'embedded',
    requestId: teeId,
    proofApproved: true,
    frontArtworkDataUrl: fakeValidPngDataUrl(),
    artworkDataUrl: fakeValidPngDataUrl(),
  });
  assert.equal(teeEmb.uiMode, 'embedded');
  assert.equal(teeEmb.unlocksFullFolio, true);
  assert.ok(teeEmb.clientSecret);
  const teeCfg = h.stripeCreateCalls[1].config;
  assert.equal(teeCfg.ui_mode, 'embedded_page');
  assert.equal(teeCfg.redirect_on_completion, 'if_required');
  assert.equal(Object.hasOwn(teeCfg, 'payment_method_types'), false);
  assert.equal(Object.hasOwn(teeCfg, 'success_url'), false);

  // 3. Embedded checkout for heavens_poster
  const posterId = 'aaaaaaaa-1111-4111-8111-000000000003';
  const posterEmb = await h.service.checkout({
    heavensProduct: 'heavens_poster',
    size: '16x20',
    deliveryFormat: 'print',
    paperType: 'fine-art',
    country: 'US',
    uiMode: 'embedded',
    requestId: posterId,
    proofApproved: true,
    artworkDataUrl: fakeValidPngDataUrl(),
  });
  assert.equal(posterEmb.uiMode, 'embedded');
  assert.equal(posterEmb.unlocksFullFolio, true);
  const posterCfg = h.stripeCreateCalls[2].config;
  assert.equal(posterCfg.ui_mode, 'embedded_page');
  assert.equal(posterCfg.redirect_on_completion, 'if_required');
  assert.equal(Object.hasOwn(posterCfg, 'payment_method_types'), false);

  // Live physical-order review hold MUST still fire after embedded checkout payment!
  const posterSession = h.sessionsById.get(posterEmb.sessionId);
  Object.assign(posterSession, {
    status: 'complete',
    payment_status: 'paid',
    customer_details: { email: 'buyer@example.com' },
    collected_information: {
      shipping_details: {
        name: 'Embedded Buyer',
        address: { line1: '1 Star Way', city: 'Kahului', state: 'HI', country: 'US', postal_code: '96732' },
      },
    },
  });
  const fulfillRes = await h.service.fulfill(posterSession);
  assert.deepEqual(fulfillRes, { awaitingReview: true });

  // sessionStatus returns paid status + orderStatus + receiptUrl + signed unlockToken for $49+ physical orders
  const sessStat = await h.service.sessionStatus({ sessionId: posterEmb.sessionId, id: posterId, token: posterEmb.token });
  assert.equal(sessStat.paid, true);
  assert.equal(sessStat.heavensProduct, 'heavens_poster');
  assert.equal(sessStat.orderId, posterId);
  assert.equal(sessStat.unlocksFullFolio, true);
  assert.equal(sessStat.unlocked, true);
  assert.ok(sessStat.unlockToken && sessStat.unlockToken.startsWith('pfdu1.'));
  assert.ok(sessStat.receiptUrl.includes(`/prints/receipt?id=${posterId}`));
  const verifiedPhysicalUnlock = await h.service.verifyCustomDateUnlock({ unlockToken: sessStat.unlockToken });
  assert.equal(verifiedPhysicalUnlock.unlocked, true);
  assert.equal(verifiedPhysicalUnlock.source, 'physical_order_unlock');

  // 4. Hosted checkout default (omitted uiMode) stays 100% backwards compatible
  const hostedId = 'aaaaaaaa-1111-4111-8111-000000000004';
  const hostedRes = await h.service.checkout({
    heavensProduct: 'heavens_tarot',
    tarotEdition: 'matte-350',
    country: 'US',
    requestId: hostedId,
    proofApproved: true,
    artworkDataUrl: fakeValidPngDataUrl(),
  });
  assert.ok(hostedRes.url.startsWith('https://checkout.stripe.com/'));
  assert.equal(hostedRes.clientSecret, undefined);
  const hostedCfg = h.stripeCreateCalls[3].config;
  assert.equal(Object.hasOwn(hostedCfg, 'ui_mode'), false);
  assert.equal(Object.hasOwn(hostedCfg, 'redirect_on_completion'), false);
  assert.equal(Object.hasOwn(hostedCfg, 'return_url'), false);
  assert.equal(Object.hasOwn(hostedCfg, 'payment_method_types'), false);
  assert.ok(hostedCfg.success_url.includes(`/prints/receipt?id=${hostedId}`));
  assert.ok(hostedCfg.cancel_url.includes('checkout=cancelled'));

  // 5. Invalid uiMode rejects with 400
  await assert.rejects(
    () => h.service.checkout({
      heavensProduct: 'heavens_tarot',
      uiMode: 'popup',
      country: 'US',
      requestId: 'aaaaaaaa-1111-4111-8111-000000000005',
      proofApproved: true,
      artworkDataUrl: fakeValidPngDataUrl(),
    }),
    (err) => err.status === 400
  );
});

test('$1.00 Custom Date Unlock: quote, embedded & hosted checkout (not blocked by PRINTS_ALLOW_DIGITAL_ORDERS=false), member free unlock, and signed token verification', async () => {
  // Live mode with PRINTS_ALLOW_LIVE_ORDERS=true and PRINTS_ALLOW_DIGITAL_ORDERS=false MUST allow heavens_custom_date!
  const h = createHarness({ mode: 'live', allowLiveOrders: 'true', allowDigitalOrders: 'false' });

  // 1. Guest quote -> $1.00, $0 shipping
  const guestQuote = await h.service.heavensQuote({ heavensProduct: 'heavens_custom_date' });
  assert.equal(guestQuote.item, 100);
  assert.equal(guestQuote.shipping, 0);
  assert.equal(guestQuote.total, 100);
  assert.equal(guestQuote.sku, 'HVN-CUSTOM-DATE-UNLOCK');
  assert.equal(guestQuote.freeForMember, false);

  // 2. Full Folio & Daily Oracle members get $0 free unlock quote + instant free signed token at checkout!
  const memberQuote = await h.service.heavensQuote({ heavensProduct: 'heavens_custom_date' }, { authHeader: 'Bearer tok-folio' });
  assert.equal(memberQuote.total, 0);
  assert.equal(memberQuote.freeForMember, true);
  assert.equal(memberQuote.unlocked, true);

  const memberCheckout = await h.service.checkout(
    { heavensProduct: 'heavens_custom_date', uiMode: 'embedded' },
    { authHeader: 'Bearer tok-oracle' }
  );
  assert.equal(memberCheckout.unlocked, true);
  assert.equal(memberCheckout.freeForMember, true);
  assert.ok(memberCheckout.unlockToken.startsWith('pfdu1.'));
  assert.equal(h.stripeCreateCalls.length, 0, 'Full Folio / Daily Oracle members must never be charged $1');

  const memberTokenCheck = await h.service.verifyCustomDateUnlock({ unlockToken: memberCheckout.unlockToken });
  assert.equal(memberTokenCheck.unlocked, true);
  assert.equal(memberTokenCheck.source, 'member_entitlement');

  // 3. Guest Embedded Checkout (no proofApproved, no artworkDataUrl, no shipping address)
  const embCheckout = await h.service.checkout({
    heavensProduct: 'heavens_custom_date',
    uiMode: 'embedded',
    birthDate: '1991-06-20',
  });
  assert.equal(embCheckout.uiMode, 'embedded');
  assert.ok(embCheckout.clientSecret.endsWith('_secret_embedded_mock'));
  assert.ok(embCheckout.sessionId.startsWith('cs_live_'));
  assert.ok(embCheckout.unlockId);
  assert.ok(embCheckout.publishableKey.startsWith('pk_live_'));

  const embCfg = h.stripeCreateCalls[0].config;
  assert.equal(embCfg.ui_mode, 'embedded_page');
  assert.equal(embCfg.redirect_on_completion, 'if_required');
  assert.equal(embCfg.line_items[0].price_data.unit_amount, 100);
  assert.equal(embCfg.metadata.heavens_product, 'heavens_custom_date');
  assert.equal(Object.hasOwn(embCfg, 'shipping_address_collection'), false);
  assert.equal(Object.hasOwn(embCfg, 'payment_method_types'), false);
  assert.equal(Object.hasOwn(embCfg, 'success_url'), false);
  assert.equal(embCfg.return_url, 'https://www.pathfindr.world/prints/?date_unlock=success&session_id={CHECKOUT_SESSION_ID}');

  // 4. Guest Hosted Checkout
  const hostedCheckout = await h.service.checkout({
    heavensProduct: 'heavens_custom_date',
    uiMode: 'hosted',
  });
  assert.equal(hostedCheckout.uiMode, 'hosted');
  assert.ok(hostedCheckout.url.startsWith('https://checkout.stripe.com/'));
  const hostedCfg = h.stripeCreateCalls[1].config;
  assert.equal(Object.hasOwn(hostedCfg, 'ui_mode'), false);
  assert.equal(hostedCfg.success_url, 'https://www.pathfindr.world/prints/?date_unlock=success&session_id={CHECKOUT_SESSION_ID}');
  assert.equal(hostedCfg.cancel_url, 'https://www.pathfindr.world/prints/?date_unlock=cancelled');

  // 5. Unpaid session rejected cleanly (402)
  await assert.rejects(
    () => h.service.verifyCustomDateUnlock({ sessionId: embCheckout.sessionId }),
    (err) => err.status === 402 && err.code === 'PAYMENT_REQUIRED'
  );

  // 6. Mark session paid -> verifyCustomDateUnlock AND status({ sessionId }) issue HMAC-signed token
  const sess = h.sessionsById.get(embCheckout.sessionId);
  sess.payment_status = 'paid';
  sess.status = 'complete';
  sess.customer_details = { email: 'guest@example.com' };

  // fulfill() webhook handler fulfills heavens_custom_date cleanly (persists unlock & sends restore email)
  const customFulfill = await h.service.fulfill(sess);
  assert.equal(customFulfill.fulfilled, true);
  assert.equal(customFulfill.customDateUnlock, true);
  assert.ok(customFulfill.unlockId);

  const verified = await h.service.verifyCustomDateUnlock({ sessionId: embCheckout.sessionId });
  assert.equal(verified.unlocked, true);
  assert.ok(verified.unlockToken.startsWith('pfdu1.'));
  assert.ok(verified.paidAt);

  // Re-verifying the signed token passes server-side
  const tokenVerify = await h.service.verifyCustomDateUnlock({ unlockToken: verified.unlockToken });
  assert.equal(tokenVerify.unlocked, true);
  assert.equal(tokenVerify.sessionId, embCheckout.sessionId);

  // status({ sessionId }) delegates to sessionStatus and returns unlockToken in a single Stripe retrieve call
  const retrievesBefore = h.stripeRetrieveCalls.length;
  const viaStatus = await h.service.status({ sessionId: embCheckout.sessionId });
  assert.equal(h.stripeRetrieveCalls.length - retrievesBefore, 1, 'Must retrieve Stripe session only once');
  assert.equal(viaStatus.paid, true);
  assert.equal(viaStatus.unlocked, true);
  assert.ok(viaStatus.unlockToken.startsWith('pfdu1.'));

  // 7. Rejects tampered token, forged token, and wrong-product session
  const tamperedToken = verified.unlockToken.slice(0, -4) + 'AAAA';
  await assert.rejects(
    () => h.service.verifyCustomDateUnlock({ unlockToken: tamperedToken }),
    (err) => err.status === 403 && err.code === 'INVALID_UNLOCK_TOKEN'
  );

  h.sessionsById.set('cs_live_wrong_product', {
    id: 'cs_live_wrong_product',
    livemode: true,
    payment_status: 'paid',
    currency: 'usd',
    amount_subtotal: 4900,
    metadata: { product_type: 'pathfindr_print', heavens_product: 'heavens_tee' },
  });
  await assert.rejects(
    () => h.service.verifyCustomDateUnlock({ sessionId: 'cs_live_wrong_product' }),
    (err) => err.status === 403 && err.code === 'INVALID_UNLOCK_SESSION'
  );

  h.sessionsById.set('cs_test_in_live_env', {
    id: 'cs_test_in_live_env',
    livemode: false,
    payment_status: 'paid',
    currency: 'usd',
    amount_subtotal: 100,
    metadata: { product_type: 'heavens_custom_date', heavens_product: 'heavens_custom_date' },
  });
  await assert.rejects(
    () => h.service.verifyCustomDateUnlock({ sessionId: 'cs_test_in_live_env' }),
    (err) => err.status === 403 && err.code === 'ENVIRONMENT_MISMATCH'
  );

  // 8. When PRINTS_ALLOW_LIVE_ORDERS=false in live mode, heavens_custom_date is gated (503)
  const hClosed = createHarness({ mode: 'live', allowLiveOrders: 'false', allowDigitalOrders: 'false' });
  await assert.rejects(
    () => hClosed.service.checkout({ heavensProduct: 'heavens_custom_date' }),
    (err) => err.status === 503
  );

  // 9. Sandbox mode is always open regardless of PRINTS_ALLOW_LIVE_ORDERS / PRINTS_ALLOW_DIGITAL_ORDERS
  const hSandbox = createHarness({ mode: 'sandbox', allowLiveOrders: 'false', allowDigitalOrders: 'false' });
  const sbCheckout = await hSandbox.service.checkout({ heavensProduct: 'heavens_custom_date', uiMode: 'embedded' });
  assert.equal(sbCheckout.uiMode, 'embedded');
  assert.ok(sbCheckout.clientSecret);
});

test('TikTok Shop US router propagates skyMode, skyVeil, preset, focusedConstellations, and back-tee shoulder-globe + ephemeris placement across all 3 rails with strict zero-URL enforcement', async () => {
  const baseAddress = {
    first_name: 'Kai',
    last_name: 'Mori',
    email: 'kai@example.com',
    address1: '100 Main St',
    city: 'Chicago',
    region: 'IL',
    zip: '60606',
    country: 'US',
  };

  // 1. Tee -> Printify 30158966 (dry run + renderTee callback audit)
  const teeDry = await TikTokRouter.routeFulfillmentOrder({
    id: 'TTS-V3-TEE-1',
    external_id: 'TTS-V3-TEE-1',
    channel: 'tiktok_shop',
    line_items: [{
      metadata: {
        sku: 'HVN-CUSTOM-TEE-CC1717-GEM-L',
        variant_label: 'Pepper / L',
        personalization: 'June 20 1991, 8:30am, Winchester VA',
        sky_mode: 'birth',
        sky_veil: 'focus',
        plate_preset: 'GILDED_OBSIDIAN',
        focused_constellations: 'Ori, Gem, Tau, Ori',
      },
    }],
    address_to: baseAddress,
  });
  assert.equal(teeDry.ok, true);
  assert.equal(teeDry.route.supplier, 'printify');
  assert.equal(teeDry.route.storeId, '30158966');
  assert.equal(teeDry.tiktokCompliant, true);
  assert.equal(teeDry.celestialSpec.skyMode, 'birth');
  assert.equal(teeDry.celestialSpec.skyVeil, 'focus');
  assert.equal(teeDry.celestialSpec.preset, 'GILDED_OBSIDIAN');
  assert.deepEqual(teeDry.celestialSpec.focusedConstellations, ['Ori', 'Gem', 'Tau']);
  assert.equal(teeDry.celestialSpec.teePlacement.frontPlacement, 'left_chest');
  assert.equal(teeDry.celestialSpec.teePlacement.backPlacement, 'shoulder_globe');
  assert.equal(teeDry.celestialSpec.teePlacement.backComposition, 'shoulder_globe_ephemeris');
  assert.equal(teeDry.payload.metadata.backPlacement, 'shoulder_globe');
  assert.equal(teeDry.payload.metadata.backComposition, 'shoulder_globe_ephemeris');
  assert.equal(teeDry.payload.metadata.includeOffPlatformUrls, false);

  // Verify renderTee callback receives skyMode, skyVeil, preset, focusedConstellations, shoulder_globe + zero-URL guardrails
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-tts-v3-'));
  try {
    const frontPng = path.join(tmpDir, 'front.png');
    const backPng = path.join(tmpDir, 'back.png');
    fs.writeFileSync(frontPng, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2]));
    fs.writeFileSync(backPng, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 3, 4]));
    let receivedRenderOpts = null;
    const teeRendered = await TikTokRouter.routeFulfillmentOrder(
      {
        id: 'TTS-V3-TEE-2',
        external_id: 'TTS-V3-TEE-2',
        channel: 'tiktok_shop',
        line_items: [{
          metadata: {
            sku: 'HVN-CUSTOM-TEE-CC1717-LEO-M',
            variant_label: 'Blossom / M',
            personalization: 'August 14 1994, 9:15pm, Honolulu HI',
            skyMode: 'tonight',
            skyVeil: 'stars',
            preset: 'ROSE_AMETHYST',
            focusedConstellations: ['Leo', 'Sco'],
          },
        }],
        address_to: baseAddress,
      },
      {
        client: new Printify.PrintifyClient({ dryRun: true }),
        renderTee: async (opts) => {
          receivedRenderOpts = opts;
          return {
            ok: true,
            orderId: opts.orderId,
            durationMs: 100,
            birthChart: { sunSign: 'Leo', summaryText: 'Sun Leo' },
            files: {
              frontDtg: { path: frontPng },
              backDtg: { path: backPng },
            },
          };
        },
      }
    );
    assert.equal(teeRendered.ok, true);
    assert.equal(receivedRenderOpts.skyMode, 'tonight');
    assert.equal(receivedRenderOpts.skyVeil, 'stars');
    assert.equal(receivedRenderOpts.preset, 'ROSE_AMETHYST');
    assert.deepEqual(receivedRenderOpts.focusedConstellations, ['Leo', 'Sco']);
    assert.equal(receivedRenderOpts.frontPlacement, 'left_chest');
    assert.equal(receivedRenderOpts.backPlacement, 'shoulder_globe');
    assert.equal(receivedRenderOpts.backComposition, 'shoulder_globe_ephemeris');
    assert.equal(receivedRenderOpts.includeOffPlatformUrls, false);
    assert.equal(receivedRenderOpts.qrCodeUrl, null);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  // 2. Tarot -> QPMN 934706119 carries skyMode, skyVeil, preset, focusedConstellations
  const tarotRes = await TikTokRouter.routeFulfillmentOrder({
    id: 'TTS-V3-TAROT-1',
    external_id: 'TTS-V3-TAROT-1',
    channel: 'tiktok_shop',
    design: {
      skyMode: 'tonight',
      skyVeil: 'figures',
      preset: 'DUNE_TAROT',
      focusedConstellations: ['Ori', 'Cas'],
    },
    line_items: [{ metadata: { sku: 'HVN-TAROT-5X7-FOIL', personalization: '1991-06-20 08:30 Winchester VA' } }],
    address_to: baseAddress,
  });
  assert.equal(tarotRes.ok, true);
  assert.equal(tarotRes.route.supplier, 'qpmn');
  assert.equal(tarotRes.payload.metadata.skyMode, 'tonight');
  assert.equal(tarotRes.payload.metadata.skyVeil, 'figures');
  assert.equal(tarotRes.payload.metadata.preset, 'DUNE_TAROT');
  assert.deepEqual(tarotRes.payload.metadata.focusedConstellations, ['Ori', 'Cas']);
  assert.equal(tarotRes.payload.metadata.includeOffPlatformUrls, false);

  // 3. Poster -> Prodigi v4 carries skyMode, skyVeil, preset, focusedConstellations
  const posterRes = await TikTokRouter.routeFulfillmentOrder({
    id: 'TTS-V3-POSTER-1',
    external_id: 'TTS-V3-POSTER-1',
    channel: 'tiktok_shop',
    design: {
      skyMode: 'birth',
      skyVeil: 'veiled',
      preset: 'CELESTIAL_SKY',
      focusedConstellations: ['UMa', 'Cyg'],
    },
    line_items: [{ metadata: { sku: 'GLOBAL-HPR-16X20', personalization: '10/31/1995 Chicago IL' } }],
    address_to: baseAddress,
  });
  assert.equal(posterRes.ok, true);
  assert.equal(posterRes.route.supplier, 'prodigi');
  assert.equal(posterRes.payload.items[0].sku, 'GLOBAL-HPR-16X20');
  assert.equal(posterRes.payload.metadata.skyMode, 'birth');
  assert.equal(posterRes.payload.metadata.skyVeil, 'veiled');
  assert.equal(posterRes.payload.metadata.preset, 'CELESTIAL_SKY');
  assert.deepEqual(posterRes.payload.metadata.focusedConstellations, ['UMa', 'Cyg']);
  assert.equal(posterRes.payload.metadata.includeOffPlatformUrls, false);

  // 4. Strictly blocks off-platform URLs in design copy, line_item metadata, AND focusedConstellations
  await assert.rejects(
    () => TikTokRouter.routeFulfillmentOrder({
      id: 'TTS-V3-BAD-1',
      channel: 'tiktok_shop',
      sku: 'HVN-TAROT-5X7-FOIL',
      line_items: [{ metadata: { sku: 'HVN-TAROT-5X7-FOIL', customText: 'Shop at pathfindr.world!' } }],
      address_to: baseAddress,
    }),
    (err) => err.code === 'TIKTOK_OFF_PLATFORM_URL_BLOCKED'
  );

  await assert.rejects(
    () => TikTokRouter.routeFulfillmentOrder({
      id: 'TTS-V3-BAD-2',
      channel: 'tiktok_shop',
      sku: 'HVN-TAROT-5X7-FOIL',
      design: { focusedConstellations: ['Ori', 'evil.shop'] },
      address_to: baseAddress,
    }),
    (err) => err.code === 'TIKTOK_OFF_PLATFORM_URL_BLOCKED'
  );
});

test('api/prints.js exposes GET tiktok_catalog + catalog.tiktokShop (zero off-platform URLs) and POST session_status + verify_date_unlock', async () => {
  const invoke = async ({ method = 'GET', url, body, headers = {} }) => {
    let status;
    let raw = '';
    await printsApiHandler(
      { method, url, body, headers },
      { setHeader() {}, set statusCode(v) { status = v; }, end(v) { raw = v || ''; } }
    );
    return { status, json: raw ? JSON.parse(raw) : null };
  };

  // 1. GET /api/prints?action=tiktok_catalog
  const ttCat = await invoke({ method: 'GET', url: '/api/prints?action=tiktok_catalog' });
  assert.equal(ttCat.status, 200);
  assert.equal(ttCat.json.channel, 'tiktok_shop');
  assert.equal(ttCat.json.handlingTimeDays, 5);
  assert.equal(ttCat.json.zeroOffPlatformUrls, true);
  assert.equal(ttCat.json.products.heavens_tee.blankId, 'CC-1717');
  assert.equal(ttCat.json.products.heavens_tee.blueprintId, 706);
  assert.equal(ttCat.json.products.heavens_tee.printSpec.backPlacement, 'shoulder_globe');
  assert.equal(ttCat.json.products.heavens_tarot.storeId, '934706119');
  assert.ok(ttCat.json.products.heavens_tarot.editions['foil-400']);
  assert.equal(ttCat.json.products.heavens_poster.sizes['16x20'].finishes.cotton.sku, 'GLOBAL-HPR-16X20');
  assert.equal(TikTokRouter.OFF_PLATFORM_URL_RE.test(JSON.stringify(ttCat.json)), false, 'TikTok catalog feed MUST contain zero off-platform URLs');

  // 2. GET /api/prints?action=catalog embeds tiktokShop + customDateUnlockCents
  const cat = await invoke({ method: 'GET', url: '/api/prints?action=catalog' });
  assert.equal(cat.status, 200);
  assert.equal(cat.json.customDateUnlockCents, 100);
  assert.equal(cat.json.tiktokShop.handlingTimeDays, 5);

  // 3. POST checkout (embedded custom date) + session_status + verify_date_unlock via api/prints.js
  const h = createHarness({ mode: 'live', allowLiveOrders: 'true', allowDigitalOrders: 'false' });
  const runtimePath = require.resolve('../prints/server/runtime.cjs');
  const prevCache = require.cache[runtimePath];
  require.cache[runtimePath] = {
    id: runtimePath,
    filename: runtimePath,
    loaded: true,
    exports: {
      runtime: () => ({
        settings: { mode: 'live', origin: 'https://www.pathfindr.world' },
        db: h.db,
        stripe: h.stripe,
        service: h.service,
      }),
    },
  };
  try {
    const coRes = await invoke({
      method: 'POST',
      url: '/api/prints?action=checkout',
      headers: { origin: 'https://www.pathfindr.world' },
      body: { heavensProduct: 'heavens_custom_date', uiMode: 'embedded' },
    });
    assert.equal(coRes.status, 200);
    assert.equal(coRes.json.uiMode, 'embedded');
    assert.ok(coRes.json.clientSecret);
    assert.ok(coRes.json.sessionId);

    // Mark session paid
    const s = h.sessionsById.get(coRes.json.sessionId);
    s.payment_status = 'paid';
    s.status = 'complete';

    const stRes = await invoke({
      method: 'POST',
      url: '/api/prints?action=session_status',
      headers: { origin: 'https://www.pathfindr.world' },
      body: { sessionId: coRes.json.sessionId },
    });
    assert.equal(stRes.status, 200);
    assert.equal(stRes.json.paid, true);
    assert.equal(stRes.json.unlocked, true);
    assert.ok(stRes.json.unlockToken.startsWith('pfdu1.'));

    const verRes = await invoke({
      method: 'POST',
      url: '/api/prints?action=verify_date_unlock',
      headers: { origin: 'https://www.pathfindr.world' },
      body: { unlockToken: stRes.json.unlockToken },
    });
    assert.equal(verRes.status, 200);
    assert.equal(verRes.json.unlocked, true);
    assert.equal(verRes.json.sessionId, coRes.json.sessionId);
  } finally {
    if (prevCache) require.cache[runtimePath] = prevCache;
    else delete require.cache[runtimePath];
  }
});

test('prints/receipt.js builds verified HTTPS carrier tracking links when url is omitted and renders supplierRail & supplierStage', async () => {
  const vm = require('node:vm');
  const receiptSrc = fs.readFileSync(path.join(ROOT, 'prints/receipt.js'), 'utf8');

  const elements = {};
  const makeEl = (tag = 'div') => {
    const el = {
      tagName: tag.toUpperCase(),
      hidden: false,
      disabled: false,
      textContent: '',
      href: '',
      src: '',
      rel: '',
      target: '',
      className: '',
      style: {},
      children: [],
      replaceChildren() { this.children = []; },
      append(...nodes) { this.children.push(...nodes); },
    };
    return el;
  };
  for (const id of [
    'status', 'order', 'download', 'full-folio-unlock', 'full-folio-cta',
    'summary', 'order-details', 'digital-help', 'shipping-status',
    'tracking', 'order-art', 'stripe-receipt', 'refresh', 'support',
  ]) {
    elements[id] = makeEl();
  }

  let fetchPayload = {
    status: 'submitted',
    message: 'Your heavyweight tee has shipped.',
    digital: false,
    ready: true,
    supplierRail: 'Printify',
    supplierStage: 'in-production',
    tracking: [
      { carrier: 'USPS', number: '9400111899562000111', status: 'Shipped', url: null },
      { carrier: 'UPS', number: '1Z999AA10123456784', status: 'In Transit', url: '' },
      { carrier: 'FedEx', number: '123456789012', status: 'Shipped', url: 'javascript:alert(1)' },
      { carrier: 'DHL', number: 'JD014600006753', status: 'Shipped' },
      { carrier: 'Asendia', number: 'AS99887766US', status: 'Shipped' },
      { carrier: 'USPS', number: 'DIRECT123', status: 'Delivered', url: 'https://tools.usps.com/go/TrackConfirmAction?tLabels=DIRECT123' },
    ],
    summary: {
      island: 'Birth Sky Tee',
      edition: 'Map of the Heavens · Heavyweight Tee',
      size: 'L · Pepper',
      palette: '1850 Asa Smith Archival',
      format: 'apparel',
      paper: 'heavyweight-cotton',
      frame: null,
      totalBeforeTax: 4900,
      currency: 'USD',
    },
  };

  const ctx = {
    URL,
    URLSearchParams,
    Intl,
    location: { search: '?id=11111111-2222-4333-8444-555555555555&token=' + 'a'.repeat(64), pathname: '/prints/receipt', origin: 'https://www.pathfindr.world', assign() {} },
    history: { replaceState() {} },
    sessionStorage: { setItem() {}, getItem() { return null; } },
    localStorage: { setItem() {}, getItem() { return null; } },
    window: { addEventListener() {} },
    document: {
      getElementById: (id) => elements[id],
      createElement: (tag) => makeEl(tag),
    },
    fetch: async () => ({ ok: true, json: async () => fetchPayload }),
  };
  ctx.window.document = ctx.document;
  vm.runInNewContext(receiptSrc, ctx);
  await new Promise((r) => setTimeout(r, 20));

  const children = elements.tracking.children;
  // First child is subtle supplierStage + supplierRail metadata paragraph
  assert.equal(children[0].tagName, 'P');
  assert.equal(children[0].textContent, 'Fulfillment stage: In Production · Partner: Printify');

  const links = children.filter((c) => c.tagName === 'A');
  assert.equal(links.length, 6);
  assert.equal(links[0].href, 'https://tools.usps.com/go/TrackConfirmAction?tLabels=9400111899562000111');
  assert.equal(links[1].href, 'https://www.ups.com/track?tracknum=1Z999AA10123456784');
  assert.equal(links[2].href, 'https://www.fedex.com/fedextrack/?trknbr=123456789012');
  assert.equal(links[3].href, 'https://www.dhl.com/us-en/home/tracking.html?tracking-id=JD014600006753');
  assert.equal(links[4].href, 'https://t.17track.net/en#nums=AS99887766US');
  assert.equal(links[5].href, 'https://tools.usps.com/go/TrackConfirmAction?tLabels=DIRECT123');
  assert.ok(links[0].textContent.includes('USPS') && links[0].textContent.includes('9400111899562000111') && links[0].textContent.includes('Shipped'));
  assert.ok(links.every((l) => l.href.startsWith('https://') && l.rel === 'noopener noreferrer' && l.target === '_blank'));
});

test('PRINTS_REVIEW_SCOPE=prints_only holds wall prints for owner review while auto-dispatching tees and tarot', async () => {
  const h = createHarness({ mode: 'live', allowLiveOrders: 'true', reviewRequired: false });
  h.env.PRINTS_REVIEW_SCOPE = 'prints_only';

  // 1. Wall print (heavens_poster) STILL holds for owner manual review
  const posterId = 'bbbbbbbb-1111-4111-8111-000000000001';
  const posterCo = await h.service.checkout({
    heavensProduct: 'heavens_poster',
    size: '18x24',
    deliveryFormat: 'print',
    paperType: 'fine-art',
    country: 'US',
    uiMode: 'embedded',
    requestId: posterId,
    proofApproved: true,
    artworkDataUrl: fakeValidPngDataUrl(),
  });
  const posterSession = h.sessionsById.get(posterCo.sessionId);
  Object.assign(posterSession, {
    status: 'complete',
    payment_status: 'paid',
    customer_details: { email: 'print-buyer@example.com' },
    collected_information: {
      shipping_details: {
        name: 'Print Buyer',
        address: { line1: '1 Star Way', city: 'Kahului', state: 'HI', country: 'US', postal_code: '96732' },
      },
    },
  });
  assert.deepEqual(await h.service.fulfill(posterSession), { awaitingReview: true });

  // 2. Heavyweight Tee (heavens_tee) bypasses manual review hold when PRINTS_REVIEW_SCOPE=prints_only
  const teeId = 'bbbbbbbb-1111-4111-8111-000000000002';
  const teeCo = await h.service.checkout({
    heavensProduct: 'heavens_tee',
    blankId: 'CC-1717',
    shirtColor: 'pepper',
    shirtSize: 'L',
    country: 'US',
    uiMode: 'embedded',
    requestId: teeId,
    proofApproved: true,
    frontArtworkDataUrl: fakeValidPngDataUrl(),
    artworkDataUrl: fakeValidPngDataUrl(),
  });
  const teeSession = h.sessionsById.get(teeCo.sessionId);
  Object.assign(teeSession, {
    status: 'complete',
    payment_status: 'paid',
    customer_details: { email: 'tee-buyer@example.com' },
    collected_information: {
      shipping_details: {
        name: 'Tee Buyer',
        address: { line1: '1 Star Way', city: 'Kahului', state: 'HI', country: 'US', postal_code: '96732' },
      },
    },
  });
  const teeRes = await h.service.fulfill(teeSession);
  assert.equal(teeRes.awaitingReview, undefined);
  assert.equal(teeRes.mtoApparel, true);
});
