'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  DEFAULT_SHOP_ID,
  COMFORT_COLORS_1717_BLUEPRINT_ID,
  MONSTER_DIGITAL_PROVIDER_ID,
  PrintifyClient,
  OrderLedger,
  normalizeGarmentSelection,
  buildPrintifyCustomProductPayload,
  buildPrintifyOrderPayload,
  buildHeavensTeeFulfillmentJob,
  processCustomTeeOrder,
} = require('../prints/server/printify-fulfillment.cjs');

test('maps Comfort Colors 1717 colorways, ink polarities, and sizes from TikTok/Printify and Web commerce orders', () => {
  const darkTikTok = normalizeGarmentSelection({
    line_items: [{ variant_id: 73123, quantity: 1, metadata: { variant_label: 'Blue Spruce / XL' } }],
  });
  assert.equal(darkTikTok.colorId, 'blue-spruce');
  assert.equal(darkTikTok.colorName, 'Blue Spruce');
  assert.equal(darkTikTok.ink, 'dark');
  assert.equal(darkTikTok.size, 'XL');
  assert.equal(darkTikTok.variantId, 73123);

  const lightTikTok = normalizeGarmentSelection({
    line_items: [{ quantity: 2, metadata: { variant_label: 'Blossom / xxl' } }],
  });
  assert.equal(lightTikTok.colorId, 'blossom');
  assert.equal(lightTikTok.ink, 'light');
  assert.equal(lightTikTok.size, '2XL');
  assert.equal(lightTikTok.quantity, 2);

  const webTee = normalizeGarmentSelection({
    size: 'M',
    design: { heavensProduct: 'heavens_tee', shirtColor: 'ivory', shirtColorName: 'Ivory' },
  });
  assert.equal(webTee.colorId, 'ivory');
  assert.equal(webTee.ink, 'light');
  assert.equal(webTee.size, 'M');
});

test('builds Blueprint 706 Monster Digital product and Printify v1 order payloads cleanly', () => {
  const prod = buildPrintifyCustomProductPayload({
    title: 'Test Custom Sky Tee',
    variantId: 73100,
    priceCents: 4900,
    frontImageId: 'img_front_1',
    backImageId: 'img_back_1',
  });
  assert.equal(prod.blueprint_id, COMFORT_COLORS_1717_BLUEPRINT_ID);
  assert.equal(prod.print_provider_id, MONSTER_DIGITAL_PROVIDER_ID);
  assert.equal(prod.variants[0].id, 73100);
  assert.equal(prod.print_areas[0].placeholders.length, 2);
  assert.deepEqual(
    prod.print_areas[0].placeholders.map((p) => p.position),
    ['front', 'back']
  );

  const ord = buildPrintifyOrderPayload({
    externalId: 'tt-9001',
    productId: 'prod_1',
    variantId: 73100,
    quantity: 1,
    addressTo: {
      first_name: 'Maya',
      last_name: 'Tanaka',
      email: 'maya@example.com',
      country: 'US',
      region: 'HI',
      address1: '100 Main St',
      city: 'Kahului',
      zip: '96732',
    },
  });
  assert.equal(ord.external_id, 'tt-9001');
  assert.equal(ord.line_items[0].product_id, 'prod_1');
  assert.equal(ord.address_to.city, 'Kahului');
});

test('runs full dry-run AND live-mocked Printify order fulfillment with strict idempotency & clarification holds', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-printify-test-'));
  try {
    const frontPng = path.join(tmpDir, 'front_printify.png');
    const backPng = path.join(tmpDir, 'back_printify.png');
    fs.writeFileSync(frontPng, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]));
    fs.writeFileSync(backPng, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 4, 5, 6]));

    const mockRenderTee = async ({ orderId, parsedProfile, color, ink }) => ({
      ok: true,
      orderId,
      durationMs: 1200,
      birthChart: {
        sunSign: 'Aquarius',
        summaryText: `Sun Aquarius · ${parsedProfile.dateStr} · ${color} (${ink})`,
      },
      files: {
        frontDtg: { path: frontPng, width: 1600, height: 1860, cornerAlphaMax: 0 },
        backDtg: { path: backPng, width: 2600, height: 3220, cornerAlphaMax: 0 },
        frontPrintify: { path: frontPng, width: 4500, height: 5400, cornerAlphaMax: 0 },
        backPrintify: { path: backPng, width: 4500, height: 5400, cornerAlphaMax: 0 },
      },
    });

    const ledger = new OrderLedger(path.join(tmpDir, 'ledger.json'));
    const dryClient = new PrintifyClient({ dryRun: true, shopId: DEFAULT_SHOP_ID });

    const ttOrder = {
      id: 'pf_tt_order_101',
      external_id: 'TTS-2026-101',
      status: 'on-hold',
      line_items: [
        {
          variant_id: 71122,
          quantity: 1,
          metadata: { variant_label: 'Blossom / M', personalization: '10/31/1995 Chicago IL' },
        },
      ],
      address_to: {
        first_name: 'Alex',
        last_name: 'Rivera',
        email: 'alex@example.com',
        country: 'US',
        region: 'IL',
        address1: '233 S Wacker Dr',
        city: 'Chicago',
        zip: '60606',
      },
    };

    // 1. Dry-run product_swap_ready flow
    const dryRes = await processCustomTeeOrder(ttOrder, {
      client: dryClient,
      ledger,
      renderTee: mockRenderTee,
      outDir: path.join(tmpDir, 'out-dry'),
      fulfillmentMode: 'product_swap_ready',
    });
    assert.equal(dryRes.ok, true);
    assert.equal(dryRes.dryRun, true);
    assert.equal(dryRes.garment.ink, 'light');
    assert.equal(dryRes.parsedProfile.timeKnown, false);
    assert.equal(dryClient.recordedRequests.length, 3); // 2 uploads + 1 createProductDraft

    // 2. Live-mode mocked HTTP flow (commerce.cjs direct order -> submit_order + sendToProduction)
    const liveCalls = [];
    const mockFetcher = async (url, init) => {
      const parsedBody = init?.body ? JSON.parse(init.body) : null;
      liveCalls.push({ method: init?.method || 'GET', url, body: parsedBody });
      if (url.endsWith('/variants.json')) {
        return {
          ok: true,
          text: async () =>
            JSON.stringify({
              id: 29,
              title: 'Monster Digital',
              variants: [{ id: 88101, options: { color: 'Pepper', size: 'L' } }],
            }),
        };
      }
      if (url.endsWith('/uploads/images.json')) {
        return { ok: true, text: async () => JSON.stringify({ id: `live_img_${liveCalls.length}` }) };
      }
      if (url.endsWith('/products.json')) {
        return { ok: true, text: async () => JSON.stringify({ id: 'live_prod_77' }) };
      }
      if (url.endsWith('/orders.json')) {
        return { ok: true, text: async () => JSON.stringify({ id: 'live_ord_88', status: 'pending' }) };
      }
      if (url.endsWith('/send_to_production.json')) {
        return { ok: true, text: async () => JSON.stringify({ id: 'live_ord_88', status: 'sending-to-production' }) };
      }
      throw new Error(`Unexpected URL: ${url}`);
    };

    const liveClient = new PrintifyClient({
      apiToken: 'test_live_token_123',
      shopId: DEFAULT_SHOP_ID,
      fetcher: mockFetcher,
      dryRun: false,
    });

    const commerceOrder = buildHeavensTeeFulfillmentJob(
      {
        id: 'web-uuid-999',
        size: 'L',
        country: 'US',
        design: {
          heavensProduct: 'heavens_tee',
          shirtColor: 'pepper',
          shirtColorName: 'Pepper',
          birthDate: '1991-06-20',
          birthTime: '08:30',
          birthLocation: 'Winchester, VA',
        },
      },
      {
        customer_details: { email: 'buyer@pathfindr.world' },
        collected_information: {
          shipping_details: {
            name: 'Sky Buyer',
            address: { line1: '100 Main St', city: 'Kahului', state: 'HI', country: 'US', postal_code: '96732' },
          },
        },
      }
    );

    const liveRes = await processCustomTeeOrder(commerceOrder, {
      client: liveClient,
      ledger,
      renderTee: mockRenderTee,
      outDir: path.join(tmpDir, 'out-live'),
      fulfillmentMode: 'submit_order',
      autoSendToProduction: true,
    });
    assert.equal(liveRes.ok, true);
    assert.equal(liveRes.dryRun, false);
    assert.equal(liveRes.status, 'submitted_to_production');
    assert.equal(liveRes.printify.productId, 'live_prod_77');
    assert.equal(liveRes.printify.submittedOrderId, 'live_ord_88');
    assert.equal(liveCalls.length, 6); // variants + 2 uploads + product + order + send_to_production

    // 3. Re-running same live order MUST skip via idempotency ledger (zero extra HTTP calls!)
    const dupRes = await processCustomTeeOrder(commerceOrder, {
      client: liveClient,
      ledger,
      renderTee: mockRenderTee,
      outDir: path.join(tmpDir, 'out-live'),
      fulfillmentMode: 'submit_order',
      autoSendToProduction: true,
    });
    assert.equal(dupRes.skippedDuplicate, true);
    assert.equal(liveCalls.length, 6);

    // 4. Unparseable personalization note returns needsClarification without submitting
    const badRes = await processCustomTeeOrder(
      { id: 'tt-bad-1', note: 'Happy Birthday please make it pretty!' },
      { client: liveClient, ledger, renderTee: mockRenderTee, outDir: path.join(tmpDir, 'out-bad') }
    );
    assert.equal(badRes.ok, false);
    assert.equal(badRes.needsClarification, true);
    assert.equal(liveCalls.length, 6);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
