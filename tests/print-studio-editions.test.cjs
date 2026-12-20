'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const StudioEditions = require('../prints/studio-editions.js');
const Commerce = require('../prints/server/commerce.cjs');
const SupplierProducts = require('../prints/server/supplier-products.cjs');

function assertAreaMatches(actual, expected, label) {
  const exact = actual.width === expected.width && actual.height === expected.height;
  const rotated = actual.width === expected.height && actual.height === expected.width;
  assert.ok(exact || rotated, `${label}: expected ${expected.width}x${expected.height} (or rotated), got ${actual.width}x${actual.height}`);
}

test('all studio edition SKUs match verified Prodigi print areas 1:1 with zero stretch', () => {
  for (const edition of StudioEditions.list()) {
    for (const [size, spec] of Object.entries(edition.sizes)) {
      if (spec.formats.print) {
        const fineArt = Commerce.product(size, 'US', 'print', 'natural', 'fine-art');
        assertAreaMatches(fineArt, spec, `${edition.id} ${size} fine-art`);
        const area = SupplierProducts.printArea(fineArt.sku, 'US', fineArt.attributes);
        assertAreaMatches(area, spec, `${edition.id} ${size} supplier area`);
        if (spec.formats.print.cottonCents) {
          const cotton = Commerce.product(size, 'US', 'print', 'natural', 'cotton');
          assertAreaMatches(cotton, spec, `${edition.id} ${size} cotton`);
        }
      }
      if (spec.formats.framed) {
        for (const color of spec.formats.framed.colors) {
          const framed = Commerce.product(size, 'US', 'framed', color, 'fine-art');
          assertAreaMatches(framed, spec, `${edition.id} ${size} framed ${color}`);
        }
      }
    }
  }
});

test('Haleakala uses native 16x20, 24x28, and 36x42 unframed sheets plus digital download (no square frame crop)', () => {
  assert.throws(
    () => StudioEditions.validateSelection({ studioEdition: 'haleakala-geology', size: '24x28', deliveryFormat: 'framed', frameColor: 'natural' }),
    /not available/i
  );
  const s16 = StudioEditions.validateSelection({ studioEdition: 'haleakala-geology', size: '16x20', deliveryFormat: 'print', paperType: 'fine-art' });
  assert.equal(s16.assetPath, 'studio-editions/haleakala-geology-16x20.jpg');
  assert.equal(s16.retailCents, 6900);
  const s24 = StudioEditions.validateSelection({ studioEdition: 'haleakala-geology', size: '24x28', deliveryFormat: 'print', paperType: 'fine-art' });
  assert.equal(s24.assetPath, 'studio-editions/haleakala-geology-24x28.jpg');
  assert.equal(s24.retailCents, 10900);
  const s36 = StudioEditions.validateSelection({ studioEdition: 'haleakala-geology', size: '36x42', deliveryFormat: 'print', paperType: 'fine-art' });
  assert.equal(s36.assetPath, 'studio-editions/haleakala-geology-36x42.jpg');
  assert.equal(s36.retailCents, 14900);
  const dig = StudioEditions.validateSelection({ studioEdition: 'haleakala-geology', size: '16x20', deliveryFormat: 'digital' });
  assert.equal(dig.size, '36x42');
  assert.equal(dig.assetPath, 'studio-editions/haleakala-geology-36x42.jpg');
  assert.equal(dig.retailCents, 2900);
});

test('every studio edition offers Small, Standard, Large, and Digital with exact physical preview geometry', () => {
  const ProductPreview = require('../prints/product-preview.js');
  for (const ed of StudioEditions.list()) {
    const entries = Object.entries(ed.sizes);
    assert.equal(entries.length, 3, `${ed.id} must expose Small, Standard, and Large`);
    assert.deepEqual(entries.map(([, s]) => s.tier), ['Small', 'Standard', 'Large'], `${ed.id} tier order`);
    for (const [sizeKey, spec] of entries) {
      assert.ok(spec.formats.digital?.retailCents === 2900, `${ed.id} ${sizeKey} digital price`);
      const g = ProductPreview.geometry(sizeKey, 'print');
      const pxRatio = spec.width / spec.height;
      const mmRatio = g.width / g.height;
      assert.ok(Math.abs(pxRatio - mmRatio) < 0.015, `${ed.id} ${sizeKey} preview ratio ${mmRatio.toFixed(4)} vs master ${pxRatio.toFixed(4)}`);
    }
  }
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
            shipmentMethod: body.shippingMethod || 'Standard',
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
  assert.equal(orderCall.body.shippingMethod, 'Standard');
  assert.equal(orderCall.body.items[0].sizing, 'fillPrintArea');
  assert.deepEqual(orderCall.body.items[0].attributes, { color: 'natural' });
  assert.match(orderCall.body.items[0].assets[0].url, /studio-editions\/south-maui-geology-20x28\.jpg/);

  // 5. US unframed studio prints default to Express (UPS 3 Day Select) while international keeps Standard
  assert.equal(Commerce.shippingMethodFor('US', 'print'), 'Express');
  assert.equal(Commerce.shippingMethodFor('US', 'framed'), 'Standard');
  assert.equal(Commerce.shippingMethodFor('CA', 'print'), 'Standard');
  const qExpress = await service.quote('20x28', 'US', 'print', 'natural', undefined, 'fine-art', 'map', 'south-maui-geology');
  assert.equal(qExpress.shippingMethod, 'Express');
  assert.equal(qExpress.shipping, 0);

  // 5b. Percentage promo codes (MAHALO20, AQUAADVENTURE) cannot stack with Free 3-Day Express on US unframed studio prints,
  // while BESTPARENTS (at-cost) and international/framed paid-shipping orders remain unaffected.
  await assert.rejects(
    service.quote('36x24', 'US', 'print', 'natural', 'MAHALO20', 'fine-art', 'map', 'maui-relief-archival'),
    /cannot be combined/i
  );
  await assert.rejects(
    service.quote('36x24', 'US', 'print', 'natural', 'AQUAADVENTURE', 'cotton', 'map', 'maui-relief-archival'),
    /cannot be combined/i
  );
  await assert.rejects(
    service.checkout({
      studioEdition: 'maui-relief-archival',
      size: '36x24',
      deliveryFormat: 'print',
      paperType: 'fine-art',
      country: 'US',
      coupon: 'MAHALO20',
      proofApproved: true,
      requestId: '33333333-4444-4555-8666-777777777777',
    }),
    /cannot be combined/i
  );
  const qBestParents = await service.quote('36x24', 'US', 'print', 'natural', 'BESTPARENTS', 'fine-art', 'map', 'maui-relief-archival');
  assert.equal(qBestParents.coupon, 'BESTPARENTS');
  assert.equal(qBestParents.total, qBestParents.supplierCost);
  const qIntlMahalo = await service.quote('36x24', 'CA', 'print', 'natural', 'MAHALO20', 'fine-art', 'map', 'maui-relief-archival');
  assert.equal(qIntlMahalo.coupon, 'MAHALO20');
  assert.ok(qIntlMahalo.shipping > 0);

  // 6. All 4 historic 3D survey editions (including portrait Big Island 24x36, Oahu, Kauai) quote & checkout cleanly
  for (const [id, size, expectedPath] of [
    ['maui-1942-geology', '36x24', 'studio-editions/maui-1942-geology-v2-36x24.jpg'],
    ['hawaii-1945-geology', '24x36', 'studio-editions/hawaii-1945-geology-24x36.jpg'],
    ['oahu-1938-geology', '36x24', 'studio-editions/oahu-1938-geology-36x24.jpg'],
    ['kauai-1912-topo', '36x24', 'studio-editions/kauai-1912-topo-36x24.jpg'],
  ]) {
    const sel = StudioEditions.validateSelection({ studioEdition: id, size, deliveryFormat: 'print', paperType: 'fine-art' });
    assert.equal(sel.assetPath, expectedPath);
    const sq = await service.quote(size, 'US', 'print', 'natural', undefined, 'fine-art', 'map', id);
    assert.equal(sq.item, 13900);
    assert.equal(sq.shipping, 0);
  }
  const hiReqId = '22222222-3333-4444-8555-666666666666';
  const hiCo = await service.checkout({
    studioEdition: 'hawaii-1945-geology',
    size: '24x36',
    deliveryFormat: 'print',
    paperType: 'fine-art',
    country: 'US',
    proofApproved: true,
    requestId: hiReqId,
  });
  assert.equal(hiCo.orderId, hiReqId);
  const hiOrder = insertedOrders.find((o) => o.id === hiReqId);
  assert.equal(hiOrder.sku, 'GLOBAL-FAP-24X36');
  assert.equal(hiOrder.asset_path, 'studio-editions/hawaii-1945-geology-24x36.jpg');
  // supplier_budget includes >= $8 / 15% tax + HI Express buffer while staying <= total
  assert.equal(hiOrder.supplier_budget, Commerce.supplierBudgetFor({ supplierCost: 3296, total: 13900 }));
  assert.ok(hiOrder.supplier_budget >= 4096 && hiOrder.supplier_budget <= hiOrder.total);
  // BESTPARENTS stays capped at total === supplierCost
  assert.equal(Commerce.supplierBudgetFor({ supplierCost: 4835, total: 4835 }), 4835);
  // Hero $139 Express ($48.35 live quote) pads by $8 -> $56.35 (covers CA 8.5% $52.46 & HI $51.05)
  assert.equal(Commerce.supplierBudgetFor({ supplierCost: 4835, total: 13900 }), 5635);

  // 7. Small & Large sizes quote cleanly with US free delivery
  const qSmall = await service.quote('18x12', 'US', 'print', 'natural', undefined, 'fine-art', 'map', 'maui-1942-geology');
  assert.equal(qSmall.item, 6900);
  assert.equal(qSmall.shipping, 0);
  const qLarge = await service.quote('45x30', 'US', 'print', 'natural', undefined, 'fine-art', 'map', 'maui-1942-geology');
  assert.equal(qLarge.item, 19900);
  assert.equal(qLarge.shipping, 0);

  // 8. Studio digital download quotes ($29, $0 shipping, no Prodigi call), checks out, and fulfills immediately
  const prodigiOnly = () => prodigiCalls.filter((c) => c.url.includes('prodigi.com')).length;
  const prodigiCountBeforeDigital = prodigiOnly();
  const qDig = await service.quote('18x12', 'US', 'digital', 'natural', 'MAHALO20', 'fine-art', 'map', 'hawaii-1945-geology');
  assert.equal(qDig.item, 2320); // $29 * 0.80
  assert.equal(qDig.shipping, 0);
  assert.equal(qDig.total, 2320);
  assert.equal(prodigiOnly(), prodigiCountBeforeDigital);

  const digReqId = '44444444-5555-4666-8777-888888888888';
  const digCo = await service.checkout({
    studioEdition: 'hawaii-1945-geology',
    size: '12x18',
    deliveryFormat: 'digital',
    country: 'US',
    proofApproved: true,
    requestId: digReqId,
  });
  assert.equal(digCo.orderId, digReqId);
  const digOrder = insertedOrders.find((o) => o.id === digReqId);
  assert.equal(digOrder.sku, 'DIGITAL-JPG');
  assert.equal(digOrder.size, '24x36');
  assert.equal(digOrder.asset_path, 'studio-editions/hawaii-1945-geology-24x36.jpg');
  assert.equal(digOrder.supplier_budget, null);
  const digFulfill = await service.fulfill(createdSession);
  assert.deepEqual(digFulfill, { fulfilled: true, digital: true });
  assert.equal(prodigiOnly(), prodigiCountBeforeDigital);
  assert.match(receiptEmails[receiptEmails.length - 1].summary, /Studio geology edition.*digital download/i);
});

test('all 10 studio editions expose verified multi-shot website galleries with Stearns featured first', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const root = path.resolve(__dirname, '..');
  const list = StudioEditions.list();
  assert.equal(list.length, 10);
  assert.deepEqual(
    list.slice(0, 4).map((e) => e.id),
    ['maui-1942-geology', 'hawaii-1945-geology', 'oahu-1938-geology', 'kauai-1912-topo']
  );
  function jpegDimensions(buf) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const marker = buf[i + 1];
      const len = buf.readUInt16BE(i + 2);
      if (marker === 0xc0 || marker === 0xc2) {
        return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
      }
      i += 2 + len;
    }
    throw new Error('Could not parse JPEG SOF dimensions');
  }
  const fourShotIds = new Set(['maui-1942-geology', 'hawaii-1945-geology', 'oahu-1938-geology', 'kauai-1912-topo']);
  for (const ed of list) {
    assert.ok(Array.isArray(ed.gallery), `${ed.id} missing gallery array`);
    const expectedCount = fourShotIds.has(ed.id) ? 4 : 3;
    assert.equal(ed.gallery.length, expectedCount, `${ed.id} expected ${expectedCount} gallery shots`);
    for (const shot of ed.gallery) {
      assert.ok(shot.src.startsWith(`/prints/assets/studio/gallery/${ed.id}/`), `${ed.id} shot path ${shot.src}`);
      const abs = path.join(root, shot.src.replace(/^\//, ''));
      assert.ok(fs.existsSync(abs) && fs.statSync(abs).size > 10000, `missing or empty gallery image: ${abs}`);
      assert.ok(!/[—–]/.test(`${shot.title} ${shot.caption} ${shot.thumbLabel}`), `dash found in ${ed.id} shot copy`);
    }
    for (const [sizeKey, spec] of Object.entries(ed.sizes)) {
      assert.equal(spec.roomMockup, `/prints/assets/studio/gallery/${ed.id}/room-${sizeKey}.jpg`, `${ed.id} ${sizeKey} roomMockup path`);
      const expectedUnframed = spec.formats.framed
        ? `/prints/assets/studio/gallery/${ed.id}/room-${sizeKey}-unframed.jpg`
        : `/prints/assets/studio/gallery/${ed.id}/room-${sizeKey}.jpg`;
      assert.equal(spec.roomMockupUnframed, expectedUnframed, `${ed.id} ${sizeKey} roomMockupUnframed path`);
      assert.equal(spec.roomFramed, Boolean(spec.formats.framed), `${ed.id} ${sizeKey} roomFramed must match framed availability`);
      for (const rel of new Set([spec.roomMockup, spec.roomMockupUnframed])) {
        const absRoom = path.join(root, rel.replace(/^\//, ''));
        assert.ok(fs.existsSync(absRoom) && fs.statSync(absRoom).size > 10000, `missing or empty size room mockup: ${absRoom}`);
        const dim = jpegDimensions(fs.readFileSync(absRoom));
        assert.deepEqual(dim, { width: 1280, height: 960 }, `${rel} must be 1280x960`);
      }
      if (spec.roomFramed) {
        const framedBytes = fs.readFileSync(path.join(root, spec.roomMockup.replace(/^\//, '')));
        const unframedBytes = fs.readFileSync(path.join(root, spec.roomMockupUnframed.replace(/^\//, '')));
        assert.ok(!framedBytes.equals(unframedBytes), `${ed.id} ${sizeKey} framed and unframed mockups must differ`);
      }
    }
    const heroRoom = fs.readFileSync(path.join(root, `prints/assets/studio/gallery/${ed.id}/01-room.jpg`));
    const defaultRoom = fs.readFileSync(path.join(root, ed.sizes[ed.defaultSize].roomMockup.replace(/^\//, '')));
    assert.ok(heroRoom.equals(defaultRoom), `${ed.id} 01-room.jpg must match default size room mockup`);
  }
  const studioJs = fs.readFileSync(path.join(root, 'prints/studio.js'), 'utf8');
  assert.ok(studioJs.includes("? params.get('edition') : 'maui-1942-geology'"), 'studio.js must default to maui-1942-geology');
  for (const page of ['prints/index.html', 'prints/home-root.html']) {
    const html = fs.readFileSync(path.join(root, page), 'utf8');
    const mauiIdx = html.indexOf('maui-1942-geology');
    const hawaiiIdx = html.indexOf('hawaii-1945-geology');
    const oahuIdx = html.indexOf('oahu-1938-geology');
    assert.ok(mauiIdx > 0 && hawaiiIdx > mauiIdx && oahuIdx > hawaiiIdx, `${page} must feature Stay Grounded historic geology surveys in order`);
    assert.ok(html.includes('/prints/studio'), `${page} must link to the 3D Relief Studio configurator`);
    assert.ok(html.includes('/prints/assets/studio/gallery/maui-1942-geology/04-overview.jpg'), `${page} must feature maui-1942-geology overview render`);
    assert.ok(html.includes('href="/game"'), `${page} must preserve game links`);
  }
});
