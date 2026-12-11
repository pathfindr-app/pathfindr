'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const StudioEditions = require('../prints/studio-editions.js');
const Commerce = require('../prints/server/commerce.cjs');
const SupplierProducts = require('../prints/server/supplier-products.cjs');

test('all studio edition SKUs match verified Prodigi print areas 1:1 with zero stretch', () => {
  for (const edition of StudioEditions.list()) {
    for (const [size, spec] of Object.entries(edition.sizes)) {
      if (spec.formats.print) {
        const fineArt = Commerce.product(size, 'US', 'print', 'natural', 'fine-art');
        assert.equal(fineArt.width, spec.width, `${edition.id} ${size} fine-art width`);
        assert.equal(fineArt.height, spec.height, `${edition.id} ${size} fine-art height`);
        const area = SupplierProducts.printArea(fineArt.sku, 'US', fineArt.attributes);
        assert.deepEqual(area, { width: spec.width, height: spec.height });
        if (spec.formats.print.cottonCents) {
          const cotton = Commerce.product(size, 'US', 'print', 'natural', 'cotton');
          assert.equal(cotton.width, spec.width);
          assert.equal(cotton.height, spec.height);
        }
      }
      if (spec.formats.framed) {
        for (const color of spec.formats.framed.colors) {
          const framed = Commerce.product(size, 'US', 'framed', color, 'fine-art');
          assert.equal(framed.width, spec.width, `${edition.id} ${size} framed ${color} width`);
          assert.equal(framed.height, spec.height, `${edition.id} ${size} framed ${color} height`);
        }
      }
    }
  }
});

test('Haleakala uses native 24x28 and 36x42 unframed sheets (no square frame crop)', () => {
  assert.throws(
    () => StudioEditions.validateSelection({ studioEdition: 'haleakala-geology', size: '24x28', deliveryFormat: 'framed', frameColor: 'natural' }),
    /not available/i
  );
  const s24 = StudioEditions.validateSelection({ studioEdition: 'haleakala-geology', size: '24x28', deliveryFormat: 'print', paperType: 'fine-art' });
  assert.equal(s24.assetPath, 'studio-editions/haleakala-geology-24x28.jpg');
  assert.equal(s24.retailCents, 10900);
  const s36 = StudioEditions.validateSelection({ studioEdition: 'haleakala-geology', size: '36x42', deliveryFormat: 'print', paperType: 'fine-art' });
  assert.equal(s36.assetPath, 'studio-editions/haleakala-geology-36x42.jpg');
  assert.equal(s36.retailCents, 14900);
});

test('studio edition quote, checkout, review hold, and Prodigi fulfillment payload work end-to-end', async () => {
  const insertedOrders = [];
  const prodigiCalls = [];
  const reviewEmails = [];
  const receiptEmails = [];
  const reqId = '11111111-2222-4333-8444-555555555555';

  const env = {
    PRINTS_MODE: 'live',
    PRINTS_ALLOW_LIVE_ORDERS: 'true',
    PRINTS_LIVE_CITIES: 'maui',
    PRINTS_REQUIRE_REVIEW: 'true',
    PRODIGI_API_KEY: 'test-prodigi-key',
    STRIPE_SECRET_KEY: 'sk_live_test123',
    PRINTS_STRIPE_WEBHOOK_SECRET: 'whsec_test123',
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'service-key',
    PRINTS_ORIGIN: 'https://www.pathfindr.world',
  };

  const fetcher = async (url, opts) => {
    const body = opts?.body ? JSON.parse(opts.body) : null;
    prodigiCalls.push({ url, body });
    if (url.endsWith('/quotes')) {
      const sku = body.items[0].sku;
      const isFramed = sku.includes('-CFP-');
      return {
        ok: true,
        json: async () => ({
          quotes: [{
            shipmentMethod: 'Standard',
            costSummary: {
              items: { amount: isFramed ? '60.00' : '19.00', currency: 'USD' },
              shipping: { amount: isFramed ? '34.85' : '13.95', currency: 'USD' },
            },
          }],
        }),
      };
    }
    if (url.endsWith('/orders')) {
      return { ok: true, json: async () => ({ outcome: 'Created', order: { id: 'ord_prodigi_123' } }) };
    }
    throw new Error('Unexpected fetch: ' + url);
  };

  const db = {
    from() {
      return {
        async insert(row) { insertedOrders.push({ ...row }); return { error: null }; },
        update(patch) {
          return {
            eq(_col, id) {
              const target = insertedOrders.find((o) => o.id === id);
              if (target) Object.assign(target, patch);
              return { error: null, is() { return { error: null }; } };
            },
          };
        },
        select() {
          return {
            eq(_col, id) {
              return {
                async single() {
                  const found = insertedOrders.find((o) => o.id === id);
                  return { data: found || null, error: found ? null : new Error('not found') };
                },
              };
            },
          };
        },
      };
    },
    storage: {
      from() {
        return {
          async createSignedUrl(objectPath) {
            return { error: null, data: { signedUrl: `https://example.supabase.co/storage/v1/object/sign/print-artwork/${objectPath}?token=abc` } };
          },
        };
      },
    },
  };

  let createdSession = null;
  const stripe = {
    checkout: {
      sessions: {
        async create(payload) {
          createdSession = {
            id: 'cs_live_studio_1',
            url: 'https://checkout.stripe.com/c/pay/cs_live_studio_1',
            payment_status: 'paid',
            currency: 'usd',
            amount_subtotal: payload.line_items.reduce((s, li) => s + li.price_data.unit_amount, 0),
            metadata: { ...payload.metadata },
            customer_details: { email: 'buyer@example.com' },
            shipping_details: { name: 'Kai Tester', address: { line1: '100 Front St', city: 'Kihei', state: 'HI', postal_code: '96753', country: 'US' } },
          };
          return createdSession;
        },
        async retrieve() { return createdSession; },
        async update(_id, patch) { Object.assign(createdSession.metadata, patch.metadata || {}); return createdSession; },
      },
    },
  };

  const service = Commerce.createService({
    env,
    fetcher,
    db,
    stripe,
    authorizeFunding: async () => {},
    sendReceipt: async (m) => receiptEmails.push(m),
    sendReview: async (m) => reviewEmails.push(m),
  });

  // 1. Live quote with MAHALO20
  const q = await service.quote('20x28', 'US', 'framed', 'natural', 'MAHALO20', 'fine-art', 'map', 'south-maui-geology');
  assert.equal(q.item, 15600); // $195 * 0.80 = $156
  assert.equal(q.shipping, 3485);
  assert.equal(q.total, 19085);
  assert.equal(q.coupon, 'MAHALO20');

  // 2. Checkout creates Stripe session pointing to exact private master in print-artwork
  const co = await service.checkout({
    studioEdition: 'south-maui-geology',
    size: '20x28',
    deliveryFormat: 'framed',
    frameColor: 'natural',
    country: 'US',
    coupon: 'MAHALO20',
    proofApproved: true,
    requestId: reqId,
  });
  assert.equal(co.orderId, reqId);
  assert.equal(insertedOrders[0].sku, 'GLOBAL-CFP-20X28');
  assert.equal(insertedOrders[0].asset_path, 'studio-editions/south-maui-geology-20x28.jpg');

  // 3. Fulfill holds for mandatory owner email review before calling Prodigi /orders
  const hold = await service.fulfill(createdSession);
  assert.deepEqual(hold, { awaitingReview: true });
  assert.equal(reviewEmails.length, 1);
  assert.equal(prodigiCalls.filter((c) => c.url.endsWith('/orders')).length, 0);

  // 4. Owner approval submits exact verified payload to Prodigi
  const approved = await service.fulfill(createdSession, { approved: true });
  assert.deepEqual(approved, { fulfilled: true });
  const orderCall = prodigiCalls.find((c) => c.url.endsWith('/orders'));
  assert.ok(orderCall);
  assert.equal(orderCall.body.items[0].sku, 'GLOBAL-CFP-20X28');
  assert.equal(orderCall.body.items[0].sizing, 'fillPrintArea');
  assert.deepEqual(orderCall.body.items[0].attributes, { color: 'natural' });
  assert.match(orderCall.body.items[0].assets[0].url, /studio-editions\/south-maui-geology-20x28\.jpg/);
});
