'use strict';

/**
 * Pathfindr Map of the Heavens — Printify v1 API & TikTok Shop US Fulfillment Client
 * ====================================================================================
 * Target Store:  Pathfindr (Store ID: 30158966) -> TikTok Shop US & Direct Web
 * Target Blank:  Comfort Colors 1717 (Blueprint ID: 706 · Monster Digital US: Provider ID 29)
 * Print Canvas:  4500 x 5400 px @ 300 DPI (15" x 18" Front & Back DTG)
 *
 * Supports:
 *   - Clean `--dry-run` / test mode (executes full personalization parsing, geocoding,
 *     astronomical chart & 300 DPI PNG generation, and logs exact Printify v1 payloads
 *     with zero live API calls when `PRINTIFY_API_TOKEN` is unset).
 *   - Full live Printify v1 API execution (`uploadImage`, `getOrder`, `listOrders`,
 *     `getBlueprintVariants`, `createProductDraft`, `createOrder`, `sendToProduction`,
 *     `cancelOrder`) with strict file-backed idempotency so an order is never double-submitted.
 *   - Direct bridge helper (`buildHeavensTeeFulfillmentJob`) for `prints/server/commerce.cjs`
 *     (`heavens_tee`) orders placed on `pathfindr.world/heavens`.
 */

const fs = require('node:fs');
const path = require('node:path');
const CatalogSSOT = require('../catalog-ssot.js');
const {
  extractPersonalizationFromOrder,
  parseBuyerPersonalization,
} = require('./heavens-personalization.cjs');

const PRINTIFY_API_BASE = 'https://api.printify.com/v1';
const DEFAULT_SHOP_ID = CatalogSSOT.PRINTIFY_STORE_ID;
const COMFORT_COLORS_1717_BLUEPRINT_ID = CatalogSSOT.PRINTIFY_CC1717_BLUEPRINT_ID;
const MONSTER_DIGITAL_PROVIDER_ID = CatalogSSOT.PRINTIFY_MONSTER_DIGITAL_PROVIDER_ID;
const DEFAULT_RETAIL_CENTS = CatalogSSOT.HEAVENS_TEE_BLANKS['CC-1717'].retailCents;
const XXL_RETAIL_CENTS =
  CatalogSSOT.HEAVENS_TEE_BLANKS['CC-1717'].retailCents +
  CatalogSSOT.HEAVENS_TEE_BLANKS['CC-1717'].xxlSurcharge;

const CC1717_COLORWAYS = Object.freeze({
  black: { id: 'black', name: 'Black', hex: '#1d1e21', ink: 'dark', family: 'Core' },
  white: { id: 'white', name: 'White', hex: '#f5f4f0', ink: 'light', family: 'Core' },
  blossom: { id: 'blossom', name: 'Blossom', hex: '#e7bec8', ink: 'light', family: 'Pink' },
  pepper: { id: 'pepper', name: 'Pepper', hex: '#403e3c', ink: 'dark', family: 'Neutral' },
  ivory: { id: 'ivory', name: 'Ivory', hex: '#efe5d3', ink: 'light', family: 'Neutral' },
  berry: { id: 'berry', name: 'Berry', hex: '#7b415c', ink: 'dark', family: 'Pink' },
  navy: { id: 'navy', name: 'Navy', hex: '#1e2b3f', ink: 'dark', family: 'Blue' },
  'true-navy': { id: 'navy', name: 'Navy', hex: '#1e2b3f', ink: 'dark', family: 'Blue' },
  midnight: { id: 'navy', name: 'Navy', hex: '#1e2b3f', ink: 'dark', family: 'Blue' },
  'blue-spruce': { id: 'blue-spruce', name: 'Blue Spruce', hex: '#35514c', ink: 'dark', family: 'Green' },
  chambray: { id: 'chambray', name: 'Chambray', hex: '#b7cde0', ink: 'light', family: 'Blue' },
  'blue-jean': { id: 'blue-jean', name: 'Blue Jean', hex: '#435667', ink: 'dark', family: 'Blue' },
  denim: { id: 'blue-jean', name: 'Blue Jean', hex: '#435667', ink: 'dark', family: 'Blue' },
  butter: { id: 'butter', name: 'Butter', hex: '#f0dda7', ink: 'light', family: 'Warm' },
  'chalky-mint': { id: 'chalky-mint', name: 'Chalky Mint', hex: '#a8ccc4', ink: 'light', family: 'Green' },
  moss: { id: 'moss', name: 'Moss', hex: '#45503d', ink: 'dark', family: 'Green' },
  hemp: { id: 'moss', name: 'Moss', hex: '#45503d', ink: 'dark', family: 'Green' },
  bay: { id: 'bay', name: 'Bay', hex: '#5f7665', ink: 'dark', family: 'Green' },
  espresso: { id: 'espresso', name: 'Espresso', hex: '#4a352e', ink: 'dark', family: 'Earth' },
  crimson: { id: 'crimson', name: 'Crimson', hex: '#852739', ink: 'dark', family: 'Warm' },
  brick: { id: 'brick', name: 'Brick', hex: '#9e473a', ink: 'dark', family: 'Earth' },
  terracotta: { id: 'brick', name: 'Brick', hex: '#9e473a', ink: 'dark', family: 'Earth' },
  chili: { id: 'chili', name: 'Chili', hex: '#8f302c', ink: 'dark', family: 'Warm' },
  crunchberry: { id: 'crunchberry', name: 'Crunchberry', hex: '#c76d86', ink: 'dark', family: 'Pink' },
  'flo-blue': { id: 'flo-blue', name: 'Flo Blue', hex: '#6d85b0', ink: 'dark', family: 'Blue' },
  graphite: { id: 'graphite', name: 'Graphite', hex: '#525458', ink: 'dark', family: 'Neutral' },
  grey: { id: 'grey', name: 'Grey', hex: '#9a9c9e', ink: 'light', family: 'Neutral' },
  'island-reef': { id: 'island-reef', name: 'Island Reef', hex: '#9bd1c5', ink: 'light', family: 'Green' },
  'lagoon-blue': { id: 'lagoon-blue', name: 'Lagoon Blue', hex: '#5a94a8', ink: 'dark', family: 'Blue' },
  'light-green': { id: 'light-green', name: 'Light Green', hex: '#b6c9b4', ink: 'light', family: 'Green' },
  mustard: { id: 'mustard', name: 'Mustard', hex: '#c89b42', ink: 'light', family: 'Warm' },
  'neon-pink': { id: 'neon-pink', name: 'Neon Pink', hex: '#e56f97', ink: 'light', family: 'Pink' },
  'neon-violet': { id: 'neon-violet', name: 'Neon Violet', hex: '#7f6bb3', ink: 'dark', family: 'Purple' },
  orchid: { id: 'orchid', name: 'Orchid', hex: '#b89cb8', ink: 'light', family: 'Purple' },
  red: { id: 'red', name: 'Red', hex: '#a82c2c', ink: 'dark', family: 'Warm' },
  sapphire: { id: 'sapphire', name: 'Sapphire', hex: '#3e6288', ink: 'dark', family: 'Blue' },
  violet: { id: 'violet', name: 'Violet', hex: '#635378', ink: 'dark', family: 'Purple' },
  watermelon: { id: 'watermelon', name: 'Watermelon', hex: '#d86c74', ink: 'light', family: 'Pink' },
  yam: { id: 'yam', name: 'Yam', hex: '#b56c3b', ink: 'dark', family: 'Earth' },
  'off-white': { id: 'ivory', name: 'Ivory', hex: '#efe5d3', ink: 'light', family: 'Neutral' },
  charcoal: { id: 'pepper', name: 'Pepper', hex: '#403e3c', ink: 'dark', family: 'Neutral' },
});

const VALID_SIZES = new Set(['S', 'M', 'L', 'XL', '2XL', '3XL', '4XL']);

function normalizeSize(rawSize) {
  const s = String(rawSize || 'L').trim().toUpperCase();
  if (s === 'XXL') return '2XL';
  if (s === 'XXXL') return '3XL';
  if (VALID_SIZES.has(s)) return s;
  return 'L';
}

function normalizeColorway(rawColor) {
  const key = String(rawColor || 'black')
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, '-');
  return CC1717_COLORWAYS[key] || CC1717_COLORWAYS.black;
}

/**
 * Resolve Comfort Colors 1717 colorway, ink polarity (`dark` | `light`), size, and optional variant_id
 * from any Printify, TikTok Shop, or `heavens_tee` commerce order payload.
 */
function normalizeGarmentSelection(orderPayload = {}) {
  if (orderPayload?.design?.heavensProduct === 'heavens_tee') {
    const cw = normalizeColorway(orderPayload.design.shirtColorName || orderPayload.design.shirtColor || 'pepper');
    const size = normalizeSize(orderPayload.size || orderPayload.design.size || 'L');
    return {
      colorId: cw.id,
      colorName: cw.name,
      hex: cw.hex,
      ink: cw.ink,
      size,
      variantId: null,
      quantity: 1,
    };
  }

  const firstItem = Array.isArray(orderPayload?.line_items) ? orderPayload.line_items[0] : null;
  const variantLabel = String(
    firstItem?.metadata?.variant_label ||
      firstItem?.variant_label ||
      firstItem?.title ||
      ''
  );

  let rawColor = firstItem?.color || orderPayload?.color || '';
  let rawSize = firstItem?.size || orderPayload?.size || '';

  if ((!rawColor || !rawSize) && variantLabel.includes('/')) {
    const parts = variantLabel.split('/').map((p) => p.trim());
    if (!rawColor && parts[0]) rawColor = parts[0];
    if (!rawSize && parts[1]) rawSize = parts[1];
  }
  if (!rawColor && firstItem?.metadata?.sku) {
    const skuParts = String(firstItem.metadata.sku).split('-');
    if (skuParts.length >= 2) {
      rawSize = rawSize || skuParts[skuParts.length - 1];
    }
  }

  const cw = normalizeColorway(rawColor || 'black');
  const size = normalizeSize(rawSize || 'L');
  return {
    colorId: cw.id,
    colorName: cw.name,
    hex: cw.hex,
    ink: cw.ink,
    size,
    variantId: Number.isFinite(Number(firstItem?.variant_id)) ? Number(firstItem.variant_id) : null,
    quantity: Math.max(1, Number(firstItem?.quantity) || 1),
  };
}

const PRINTIFY_FRONT_LEFT_CHEST_IN = Object.freeze({ widthIn: 3.55, heightIn: 4.13 });
const PRINTIFY_BACK_GLOBE_IN = Object.freeze({ widthIn: 12.4, heightIn: 15.2 });
const PRINTIFY_DEFAULT_PLACEHOLDER_PX = Object.freeze({ width: 4200, height: 4800, dpi: 300 });

/**
 * Compute calibrated Printify `x`, `y`, `scale` placement for Blueprint 706 / Monster Digital.
 * Printify's `scale` is relative to the placeholder width (`scale: 1` spans 100% of placeholder width).
 * - Front `left_chest` targets 3.55" × 4.13" on the wearer's left chest (viewer's right: `x: 0.74, y: 0.22`).
 * - Back `shoulder_globe` targets 12.4" × 15.2" centered across the upper/mid back (`x: 0.5, y: 0.49`).
 * - Pass `frontPlacement: 'full_canvas'` / `backPlacement: 'full_canvas'` ONLY for pre-padded full-bleed canvases.
 */
function computePrintifyTeePlacements({
  frontPlaceholder = null,
  backPlaceholder = null,
  frontPlacement = 'left_chest',
  backPlacement = 'shoulder_globe',
} = {}) {
  const dpi = PRINTIFY_DEFAULT_PLACEHOLDER_PX.dpi;
  const frontPhW = Number(frontPlaceholder?.width) > 0 ? Number(frontPlaceholder.width) : PRINTIFY_DEFAULT_PLACEHOLDER_PX.width;
  const backPhW = Number(backPlaceholder?.width) > 0 ? Number(backPlaceholder.width) : PRINTIFY_DEFAULT_PLACEHOLDER_PX.width;

  const front = frontPlacement === 'full_canvas'
    ? { x: 0.5, y: 0.5, scale: 1, angle: 0 }
    : {
        x: 0.74,
        y: 0.22,
        scale: Number(Math.min(0.45, Math.max(0.18, PRINTIFY_FRONT_LEFT_CHEST_IN.widthIn / (frontPhW / dpi))).toFixed(4)),
        angle: 0,
      };

  const back = backPlacement === 'full_canvas'
    ? { x: 0.5, y: 0.5, scale: 1, angle: 0 }
    : {
        x: 0.5,
        y: 0.49,
        scale: Number(Math.min(0.8857, Math.max(0.75, PRINTIFY_BACK_GLOBE_IN.widthIn / (backPhW / dpi))).toFixed(4)),
        angle: 0,
      };

  return { front, back };
}

function buildPrintifyCustomProductPayload({
  title,
  description,
  variantId,
  priceCents,
  frontImageId,
  backImageId,
  blueprintId = COMFORT_COLORS_1717_BLUEPRINT_ID,
  printProviderId = MONSTER_DIGITAL_PROVIDER_ID,
  frontPlacement = 'left_chest',
  backPlacement = 'shoulder_globe',
  frontPlaceholder = null,
  backPlaceholder = null,
}) {
  if (!variantId) {
    throw new Error('buildPrintifyCustomProductPayload requires a numeric `variantId`.');
  }
  if (!frontImageId || !backImageId) {
    throw new Error('buildPrintifyCustomProductPayload requires both `frontImageId` and `backImageId`.');
  }

  const placements = computePrintifyTeePlacements({
    frontPlaceholder,
    backPlaceholder,
    frontPlacement,
    backPlacement,
  });

  return {
    title: String(title || 'Pathfindr Map of the Heavens — Custom Birth-Sky Tee').slice(0, 200),
    description:
      String(
        description ||
          'Custom heavyweight Comfort Colors 1717 tee featuring your exact astronomical birth sky, 4x4 Arcane Magic Square, and Borderless Ephemeris Natalis.'
      ).slice(0, 2000),
    blueprint_id: Number(blueprintId),
    print_provider_id: Number(printProviderId),
    variants: [
      {
        id: Number(variantId),
        price: Number(priceCents || DEFAULT_RETAIL_CENTS),
        is_enabled: true,
      },
    ],
    print_areas: [
      {
        variant_ids: [Number(variantId)],
        placeholders: [
          {
            position: 'front',
            images: [
              {
                id: String(frontImageId),
                x: placements.front.x,
                y: placements.front.y,
                scale: placements.front.scale,
                angle: placements.front.angle,
              },
            ],
          },
          {
            position: 'back',
            images: [
              {
                id: String(backImageId),
                x: placements.back.x,
                y: placements.back.y,
                scale: placements.back.scale,
                angle: placements.back.angle,
              },
            ],
          },
        ],
      },
    ],
  };
}

function buildPrintifyOrderPayload({
  externalId,
  label,
  productId,
  variantId,
  quantity = 1,
  printAreas = null,
  addressTo,
  shippingMethod = 1,
  sendShippingNotification = true,
}) {
  if (!externalId) throw new Error('buildPrintifyOrderPayload requires `externalId`.');
  if (!addressTo || !addressTo.address1 || !addressTo.city || !addressTo.country || !addressTo.zip) {
    throw new Error('buildPrintifyOrderPayload requires complete `addressTo`.');
  }

  const lineItem = {
    variant_id: Number(variantId),
    quantity: Math.max(1, Number(quantity) || 1),
  };
  if (productId) {
    lineItem.product_id = String(productId);
  }
  if (printAreas) {
    lineItem.print_areas = printAreas;
  }

  return {
    external_id: String(externalId),
    label: String(label || externalId).slice(0, 120),
    line_items: [lineItem],
    shipping_method: Number(shippingMethod) || 1,
    send_shipping_notification: Boolean(sendShippingNotification),
    address_to: {
      first_name: String(addressTo.first_name || 'Customer'),
      last_name: String(addressTo.last_name || ''),
      email: String(addressTo.email || ''),
      phone: String(addressTo.phone || ''),
      country: String(addressTo.country),
      region: String(addressTo.region || ''),
      address1: String(addressTo.address1),
      ...(addressTo.address2 ? { address2: String(addressTo.address2) } : {}),
      city: String(addressTo.city),
      zip: String(addressTo.zip),
    },
  };
}

/**
 * Bridge adapter for direct `pathfindr.world/heavens` Stripe orders (`prints/server/commerce.cjs`).
 * Converts a `print_orders` row + Stripe checkout session into a Printify worker job payload.
 */
function buildHeavensTeeFulfillmentJob(commerceOrder, stripeSession = {}) {
  if (!commerceOrder || commerceOrder.design?.heavensProduct !== 'heavens_tee') {
    throw new Error('Order is not a heavens_tee apparel order.');
  }
  const shipping = stripeSession?.collected_information?.shipping_details || stripeSession?.shipping_details || {};
  const addr = shipping.address || {};
  const fullName = String(shipping.name || 'Pathfindr Customer').trim();
  const spaceIdx = fullName.indexOf(' ');
  const firstName = spaceIdx > 0 ? fullName.slice(0, spaceIdx) : fullName;
  const lastName = spaceIdx > 0 ? fullName.slice(spaceIdx + 1).trim() : '.';

  return {
    id: `pathfindr-${commerceOrder.id}`,
    external_id: String(commerceOrder.id),
    channel: 'pathfindr_web_heavens',
    design: commerceOrder.design,
    size: commerceOrder.size,
    address_to: {
      first_name: firstName,
      last_name: lastName,
      email: stripeSession?.customer_details?.email || '',
      phone: stripeSession?.customer_details?.phone || '',
      country: addr.country || commerceOrder.country || 'US',
      region: addr.state || '',
      address1: addr.line1 || '',
      address2: addr.line2 || '',
      city: addr.city || '',
      zip: addr.postal_code || '',
    },
  };
}

/**
 * Persistent file-backed idempotency ledger preventing duplicate order submissions.
 */
class OrderLedger {
  constructor(ledgerPath) {
    this.ledgerPath = path.resolve(ledgerPath);
    this._data = null;
  }

  _load() {
    if (this._data) return this._data;
    if (fs.existsSync(this.ledgerPath)) {
      try {
        this._data = JSON.parse(fs.readFileSync(this.ledgerPath, 'utf8'));
      } catch {
        this._data = { orders: {} };
      }
    } else {
      this._data = { orders: {} };
    }
    if (!this._data.orders || typeof this._data.orders !== 'object') {
      this._data.orders = {};
    }
    return this._data;
  }

  get(orderKey) {
    const data = this._load();
    return data.orders[String(orderKey)] || null;
  }

  set(orderKey, record) {
    const data = this._load();
    data.orders[String(orderKey)] = {
      ...record,
      updatedAt: new Date().toISOString(),
    };
    fs.mkdirSync(path.dirname(this.ledgerPath), { recursive: true });
    fs.writeFileSync(this.ledgerPath, JSON.stringify(data, null, 2));
    return data.orders[String(orderKey)];
  }
}

/**
 * Printify REST API v1 Client with clean dry-run recording & live HTTP execution.
 */
class PrintifyClient {
  constructor({
    apiToken = process.env.PRINTIFY_API_TOKEN || '',
    shopId = process.env.PRINTIFY_SHOP_ID || DEFAULT_SHOP_ID,
    baseUrl = PRINTIFY_API_BASE,
    fetcher = globalThis.fetch,
    dryRun = false,
  } = {}) {
    this.apiToken = String(apiToken || '').trim();
    this.shopId = String(shopId || DEFAULT_SHOP_ID).trim();
    this.baseUrl = String(baseUrl || PRINTIFY_API_BASE).replace(/\/+$/, '');
    this.fetcher = fetcher;
    this.dryRun = Boolean(dryRun || !this.apiToken);
    this.recordedRequests = [];
    this._variantCache = new Map();
  }

  async _request(method, endpoint, body = null, { dryRunStub = null } = {}) {
    const url = `${this.baseUrl}${endpoint}`;
    const headers = {
      'Content-Type': 'application/json',
      'User-Agent': 'Pathfindr-Heavens-Fulfillment/1.0',
      ...(this.apiToken ? { Authorization: `Bearer ${this.apiToken}` } : {}),
    };

    // Sanitize huge base64 strings in recorded logs
    let loggedBody = body;
    if (body && typeof body === 'object' && typeof body.contents === 'string') {
      loggedBody = {
        ...body,
        contents: `<base64:${body.contents.length} chars>`,
      };
    }

    this.recordedRequests.push({
      method,
      url,
      headers: {
        ...headers,
        ...(headers.Authorization ? { Authorization: 'Bearer [REDACTED]' } : {}),
      },
      body: loggedBody,
      dryRun: this.dryRun,
    });

    if (this.dryRun) {
      return typeof dryRunStub === 'function' ? dryRunStub(body) : dryRunStub;
    }

    if (!this.apiToken) {
      throw new Error('PRINTIFY_API_TOKEN is required for live Printify API requests.');
    }
    if (typeof this.fetcher !== 'function') {
      throw new Error('No fetch implementation available for Printify API client.');
    }

    const res = await this.fetcher(url, {
      method,
      headers,
      ...(body !== null ? { body: JSON.stringify(body) } : {}),
    });

    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : {};
    } catch {
      json = { raw: text };
    }

    if (!res.ok) {
      const err = new Error(
        `Printify API ${method} ${endpoint} failed (${res.status}): ${json?.message || json?.error || text.slice(0, 300)}`
      );
      err.status = res.status;
      err.response = json;
      throw err;
    }
    return json;
  }

  async getShops() {
    return this._request('GET', '/shops.json', null, {
      dryRunStub: () => [{ id: Number(this.shopId), title: 'Pathfindr', sales_channel: 'tiktok' }],
    });
  }

  async getBlueprintVariants(
    blueprintId = COMFORT_COLORS_1717_BLUEPRINT_ID,
    printProviderId = MONSTER_DIGITAL_PROVIDER_ID
  ) {
    const cacheKey = `${blueprintId}:${printProviderId}`;
    if (this._variantCache.has(cacheKey)) {
      return this._variantCache.get(cacheKey);
    }
    const res = await this._request(
      'GET',
      `/catalog/blueprints/${blueprintId}/print_providers/${printProviderId}/variants.json`,
      null,
      {
        dryRunStub: () => ({
          id: Number(printProviderId),
          title: 'Monster Digital',
          variants: [],
        }),
      }
    );
    this._variantCache.set(cacheKey, res);
    return res;
  }

  async resolveVariantSpec({
    blueprintId = COMFORT_COLORS_1717_BLUEPRINT_ID,
    printProviderId = MONSTER_DIGITAL_PROVIDER_ID,
    colorName,
    size,
    fallbackVariantId = null,
  }) {
    if (Number.isFinite(Number(fallbackVariantId)) && Number(fallbackVariantId) > 0) {
      return { variantId: Number(fallbackVariantId), frontPlaceholder: null, backPlaceholder: null };
    }
    if (this.dryRun) {
      // Deterministic synthetic placeholder ID for dry-run payload inspection
      return {
        variantId: 900000 + Math.abs(hashString(`${colorName}:${size}`)) % 99999,
        frontPlaceholder: { width: PRINTIFY_DEFAULT_PLACEHOLDER_PX.width, height: PRINTIFY_DEFAULT_PLACEHOLDER_PX.height },
        backPlaceholder: { width: PRINTIFY_DEFAULT_PLACEHOLDER_PX.width, height: PRINTIFY_DEFAULT_PLACEHOLDER_PX.height },
      };
    }
    const catalog = await this.getBlueprintVariants(blueprintId, printProviderId);
    const variants = Array.isArray(catalog?.variants) ? catalog.variants : [];
    const COLOR_ALIASES = {
      navy: ['navy', 'true navy', 'midnight'],
      'true navy': ['true navy', 'navy'],
      moss: ['moss', 'hemp', 'bay', 'khaki'],
      hemp: ['hemp', 'moss'],
      ivory: ['ivory', 'natural', 'white'],
      blossom: ['blossom', 'peony', 'light pink'],
      pepper: ['pepper', 'graphite'],
    };
    const targetColor = String(colorName || 'Black').trim().toLowerCase();
    const acceptedColors = COLOR_ALIASES[targetColor] || [targetColor];
    const targetSize = normalizeSize(size);
    const match = variants.find((v) => {
      const vColor = String(v?.options?.color || '').trim().toLowerCase();
      const vSize = normalizeSize(v?.options?.size || '');
      if (vColor && vSize) {
        return acceptedColors.includes(vColor) && vSize === targetSize;
      }
      const title = String(v?.title || '').toLowerCase();
      return acceptedColors.some((c) => title.includes(c)) && title.split(/[\s/]+/).includes(targetSize.toLowerCase());
    });
    if (!match?.id) {
      throw new Error(
        `No Printify variant found on blueprint ${blueprintId} provider ${printProviderId} for ${colorName} / ${targetSize}.`
      );
    }
    const placeholders = Array.isArray(match.placeholders) ? match.placeholders : [];
    const frontPlaceholder = placeholders.find((p) => p.position === 'front') || null;
    const backPlaceholder = placeholders.find((p) => p.position === 'back') || null;
    return { variantId: Number(match.id), frontPlaceholder, backPlaceholder };
  }

  async resolveVariantId(opts) {
    const spec = await this.resolveVariantSpec(opts);
    return spec.variantId;
  }

  async uploadImage({ filePath, buffer, fileName, url }) {
    if (!url) {
      const buf = buffer || fs.readFileSync(filePath);
      const name = fileName || path.basename(filePath || 'artwork.png');
      const b64 = Buffer.from(buf).toString('base64');
      return this._request(
        'POST',
        '/uploads/images.json',
        { file_name: name, contents: b64 },
        {
          dryRunStub: () => ({
            id: `dry_img_${hashString(name + ':' + buf.length).toString(16)}`,
            file_name: name,
            width: 4500,
            height: 5400,
            preview_url: `https://images.printify.com/dry-run/${encodeURIComponent(name)}`,
          }),
        }
      );
    }
    return this._request(
      'POST',
      '/uploads/images.json',
      { file_name: fileName || 'artwork.png', url },
      {
        dryRunStub: () => ({
          id: `dry_img_${hashString(url).toString(16)}`,
          file_name: fileName || 'artwork.png',
          preview_url: url,
        }),
      }
    );
  }

  async listShops() {
    return this._request('GET', '/shops.json', null, {
      dryRunStub: () => [{ id: Number(this.shopId), title: 'Pathfindr', sales_channel: 'disconnected' }],
    });
  }

  async listOrders({ status = null, page = 1, limit = 20 } = {}) {
    const qs = new URLSearchParams();
    if (status) qs.set('status', status);
    qs.set('page', String(page));
    qs.set('limit', String(limit));
    return this._request('GET', `/shops/${this.shopId}/orders.json?${qs.toString()}`, null, {
      dryRunStub: () => ({ current_page: page, data: [], total: 0 }),
    });
  }

  async getOrder(orderId) {
    return this._request(
      'GET',
      `/shops/${this.shopId}/orders/${encodeURIComponent(orderId)}.json`,
      null,
      {
        dryRunStub: () => ({ id: String(orderId), status: 'on-hold', line_items: [] }),
      }
    );
  }

  async createProductDraft(productPayload) {
    return this._request(
      'POST',
      `/shops/${this.shopId}/products.json`,
      productPayload,
      {
        dryRunStub: () => ({
          id: `dry_prod_${hashString(productPayload.title || '').toString(16)}`,
          title: productPayload.title,
          blueprint_id: productPayload.blueprint_id,
          print_provider_id: productPayload.print_provider_id,
          variants: productPayload.variants,
        }),
      }
    );
  }

  async createOrder(orderPayload) {
    return this._request(
      'POST',
      `/shops/${this.shopId}/orders.json`,
      orderPayload,
      {
        dryRunStub: () => ({
          id: `dry_ord_${hashString(orderPayload.external_id || '').toString(16)}`,
          external_id: orderPayload.external_id,
          status: 'pending',
        }),
      }
    );
  }

  async sendToProduction(orderId) {
    return this._request(
      'POST',
      `/shops/${this.shopId}/orders/${encodeURIComponent(orderId)}/send_to_production.json`,
      {},
      {
        dryRunStub: () => ({
          id: String(orderId),
          status: 'sending-to-production',
        }),
      }
    );
  }

  async cancelOrder(orderId) {
    return this._request(
      'POST',
      `/shops/${this.shopId}/orders/${encodeURIComponent(orderId)}/cancel.json`,
      {},
      {
        dryRunStub: () => ({
          id: String(orderId),
          status: 'canceled',
        }),
      }
    );
  }
}

function hashString(str) {
  let h = 2166136261;
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function resolveOrderKey(orderPayload = {}) {
  const id = orderPayload.id || orderPayload.external_id || orderPayload.order_id;
  if (!id) {
    throw new Error('Incoming order payload must include `id` or `external_id`.');
  }
  return String(id);
}

/**
 * End-to-end automated order processor:
 *   1. Idempotency check via OrderLedger
 *   2. Extract & parse buyer personalization + geocode + historical DST
 *   3. Render unique 300 DPI Front & Back PNGs (via injected `renderTee`)
 *   4. Upload 4500x5400 Printify PNGs & create custom Blueprint 706 product draft
 *   5. Optionally submit/recreate order & send to production (`fulfillmentMode`)
 */
async function processCustomTeeOrder(orderPayload, options = {}) {
  const {
    client,
    ledger,
    renderTee,
    outDir,
    templateId = 'v6',
    fulfillmentMode = 'product_swap_ready', // 'product_swap_ready' | 'submit_order' | 'cancel_and_recreate'
    autoSendToProduction = false,
    force = false,
    geocodeFallback = null,
    geoapifyApiKey = process.env.GEOAPIFY_API_KEY || '',
  } = options;

  if (typeof renderTee !== 'function') {
    throw new Error('processCustomTeeOrder requires a `renderTee` callback.');
  }
  const activeClient = client || new PrintifyClient({ dryRun: true });
  const orderKey = resolveOrderKey(orderPayload);

  // 0. Guard against silent Shaka Wear -> CC-1717 Blueprint 706 bait-and-switch!
  const rawBlankId =
    orderPayload?.blankId ||
    orderPayload?.design?.blankId ||
    (String(
      orderPayload?.sku ||
      orderPayload?.line_items?.[0]?.metadata?.sku ||
      orderPayload?.line_items?.[0]?.metadata?.title ||
      ''
    ).toUpperCase().includes('SHAKA')
      ? 'SHAKA-SHMHSS'
      : 'CC-1717');
  const resolvedBlank = CatalogSSOT.resolveTeeBlank(rawBlankId);
  if (!resolvedBlank || !resolvedBlank.blueprintId) {
    const holdRes = {
      ok: false,
      studioDispatchRequired: true,
      orderKey,
      blankId: resolvedBlank?.id || String(rawBlankId),
      code: 'STUDIO_DISPATCH_REQUIRED',
      message: `${resolvedBlank?.name || rawBlankId} has no verified Printify blueprint ID and requires studio MTO dispatch (never falls back to Comfort Colors 1717 Blueprint 706).`,
    };
    if (ledger) ledger.set(orderKey, { status: 'studio_dispatch_required', dryRun: activeClient.dryRun, error: holdRes });
    return holdRes;
  }

  // 1. Idempotency guard (never double-submit in live mode!)
  if (ledger && !force) {
    const existing = ledger.get(orderKey);
    if (
      existing &&
      !existing.dryRun &&
      ['product_draft_created', 'submitted_to_production'].includes(existing.status)
    ) {
      return {
        ok: true,
        skippedDuplicate: true,
        orderKey,
        status: existing.status,
        ledgerEntry: existing,
      };
    }
  }

  // 2. Extract & parse buyer personalization
  const extracted = extractPersonalizationFromOrder(orderPayload);
  if (!extracted) {
    const errRes = {
      ok: false,
      needsClarification: true,
      orderKey,
      code: 'MISSING_PERSONALIZATION',
      message: 'No personalization birth note or structured birth data found on order.',
    };
    if (ledger) ledger.set(orderKey, { status: 'needs_clarification', dryRun: activeClient.dryRun, error: errRes });
    return errRes;
  }

  const parsed = await parseBuyerPersonalization(
    extracted.structured || extracted.rawText,
    { geocodeFallback, geoapifyApiKey }
  );
  if (!parsed.ok) {
    const errRes = {
      ...parsed,
      orderKey,
      extractedFrom: extracted.source,
    };
    if (ledger) ledger.set(orderKey, { status: 'needs_clarification', dryRun: activeClient.dryRun, error: errRes });
    return errRes;
  }

  // 3. Map garment colorway & size + celestial styling metadata
  const garment = normalizeGarmentSelection(orderPayload);
  const priceCents = garment.size === '2XL' || garment.size === '3XL' || garment.size === '4XL'
    ? XXL_RETAIL_CENTS
    : DEFAULT_RETAIL_CENTS;
  const firstItemMeta = Array.isArray(orderPayload?.line_items) ? (orderPayload.line_items[0]?.metadata || {}) : {};
  const rawSkyMode = String(options.skyMode || orderPayload?.design?.skyMode || firstItemMeta.skyMode || firstItemMeta.sky_mode || orderPayload?.skyMode || 'birth').trim().toLowerCase();
  const skyMode = rawSkyMode === 'tonight' ? 'tonight' : 'birth';
  const skyVeil = CatalogSSOT.normalizeSkyVeil(
    options.skyVeil || orderPayload?.design?.skyVeil || firstItemMeta.skyVeil || firstItemMeta.sky_veil || orderPayload?.skyVeil,
    CatalogSSOT.DEFAULT_SKY_VEIL
  );
  const preset = CatalogSSOT.normalizePlateTheme(
    options.preset || orderPayload?.design?.preset || firstItemMeta.preset || firstItemMeta.plate_preset || orderPayload?.preset,
    CatalogSSOT.DEFAULT_PLATE_THEME
  );
  const pattern = CatalogSSOT.normalizeArtworkPattern(
    options.pattern || orderPayload?.design?.pattern || firstItemMeta.pattern || orderPayload?.pattern,
    'magic-square'
  );
  const rawFocused = options.focusedConstellations || orderPayload?.design?.focusedConstellations || firstItemMeta.focusedConstellations || firstItemMeta.focused_constellations || orderPayload?.focusedConstellations;
  const focusedConstellations = CatalogSSOT.normalizeFocusedConstellations(
    typeof rawFocused === 'string' ? rawFocused.split(',').map((s) => s.trim()).filter(Boolean) : rawFocused
  );
  const requestedFrontPlacement = (options.frontPlacement || orderPayload?.design?.frontPlacement) === 'full_canvas' ? 'full_canvas' : 'left_chest';
  const requestedBackPlacement = (options.backPlacement || orderPayload?.design?.backPlacement) === 'full_canvas' ? 'full_canvas' : 'shoulder_globe';
  const backComposition = String(options.backComposition || orderPayload?.design?.backComposition || 'shoulder_globe_ephemeris');

  // 4. Render unique 300 DPI Front & Back PNGs
  const orderOutDir = outDir || path.resolve(process.cwd(), 'output/printify-orders', orderKey);
  const renderResult = await renderTee({
    orderId: orderKey,
    parsedProfile: parsed,
    color: garment.colorId,
    ink: garment.ink,
    templateId,
    skyMode,
    skyVeil,
    preset,
    pattern,
    focusedConstellations,
    frontPlacement: requestedFrontPlacement,
    backPlacement: requestedBackPlacement,
    backComposition,
    outDir: orderOutDir,
  });

  if (!renderResult?.ok) {
    throw new Error(`Artwork render failed for order ${orderKey}: ${JSON.stringify(renderResult)}`);
  }

  // 5. Resolve Printify variant ID & placeholder dimensions on Blueprint 706 / Monster Digital 29
  const variantSpec = await activeClient.resolveVariantSpec({
    blueprintId: COMFORT_COLORS_1717_BLUEPRINT_ID,
    printProviderId: MONSTER_DIGITAL_PROVIDER_ID,
    colorName: garment.colorName,
    size: garment.size,
    fallbackVariantId: garment.variantId,
  });
  const variantId = variantSpec.variantId;

  // 6. Upload Printify 300 DPI Front & Back PNGs
  const hasFrontFullCanvas = Boolean(renderResult.files.frontPrintify?.path);
  const hasBackFullCanvas = Boolean(renderResult.files.backPrintify?.path);
  const frontUploadPath = renderResult.files.frontPrintify?.path || renderResult.files.frontDtg.path;
  const backUploadPath = renderResult.files.backPrintify?.path || renderResult.files.backDtg.path;

  const [frontUpload, backUpload] = await Promise.all([
    activeClient.uploadImage({
      filePath: frontUploadPath,
      fileName: `${orderKey}_front_300dpi.png`,
    }),
    activeClient.uploadImage({
      filePath: backUploadPath,
      fileName: `${orderKey}_back_300dpi.png`,
    }),
  ]);

  // 7. Create custom Printify product draft (Blueprint 706, Monster Digital 29)
  const productTitle = `Heavens Birth-Sky Tee · ${renderResult.birthChart.sunSign} · ${parsed.dateStr} · ${orderKey}`;
  const productDescription = `Custom Birth Sky: ${renderResult.birthChart.summaryText}. Location: ${parsed.label}. Color: ${garment.colorName}, Size: ${garment.size}.`;
  const effectiveFrontPlacement = hasFrontFullCanvas ? 'full_canvas' : requestedFrontPlacement;
  const effectiveBackPlacement = hasBackFullCanvas ? 'full_canvas' : requestedBackPlacement;
  const productPayload = buildPrintifyCustomProductPayload({
    title: productTitle,
    description: productDescription,
    variantId,
    priceCents,
    frontImageId: frontUpload.id,
    backImageId: backUpload.id,
    frontPlacement: effectiveFrontPlacement,
    backPlacement: effectiveBackPlacement,
    frontPlaceholder: variantSpec.frontPlaceholder,
    backPlaceholder: variantSpec.backPlaceholder,
  });
  const productDraft = await activeClient.createProductDraft(productPayload);

  // 8. Execute requested fulfillment action
  let submittedOrder = null;
  let productionResponse = null;
  let canceledOriginal = null;
  let finalStatus = 'product_draft_created';

  if (fulfillmentMode === 'submit_order' || fulfillmentMode === 'cancel_and_recreate') {
    if (fulfillmentMode === 'cancel_and_recreate' && orderPayload.id && !String(orderPayload.id).startsWith('pathfindr-')) {
      canceledOriginal = await activeClient.cancelOrder(orderPayload.id);
    }

    const orderBody = buildPrintifyOrderPayload({
      externalId: orderPayload.external_id || orderKey,
      label: `Pathfindr Heavens · ${orderKey}`,
      productId: productDraft.id,
      variantId,
      quantity: garment.quantity,
      addressTo: orderPayload.address_to,
      shippingMethod: orderPayload.shipping_method || 1,
      sendShippingNotification: true,
    });
    submittedOrder = await activeClient.createOrder(orderBody);
    finalStatus = 'order_created_on_hold';

    if (autoSendToProduction && submittedOrder?.id) {
      productionResponse = await activeClient.sendToProduction(submittedOrder.id);
      finalStatus = 'submitted_to_production';
    }
  }

  const resultRecord = {
    ok: true,
    orderKey,
    dryRun: activeClient.dryRun,
    status: activeClient.dryRun ? `dry_run_${finalStatus}` : finalStatus,
    fulfillmentMode,
    garment: { ...garment, variantId },
    parsedProfile: parsed,
    birthChart: renderResult.birthChart,
    renderDurationMs: renderResult.durationMs,
    files: renderResult.files,
    printify: {
      shopId: activeClient.shopId,
      blueprintId: COMFORT_COLORS_1717_BLUEPRINT_ID,
      printProviderId: MONSTER_DIGITAL_PROVIDER_ID,
      frontImageId: frontUpload.id,
      backImageId: backUpload.id,
      productId: productDraft.id,
      orderDashboardUrl: orderPayload.id
        ? `https://printify.com/app/store/${activeClient.shopId}/orders/${orderPayload.id}`
        : null,
      submittedOrderId: submittedOrder?.id || null,
      productionResponse,
      canceledOriginal,
    },
    apiRequests: activeClient.recordedRequests,
  };

  if (ledger) {
    ledger.set(orderKey, resultRecord);
  }
  return resultRecord;
}

function extractPrintifyTracking(orderOrPayload) {
  if (!orderOrPayload || typeof orderOrPayload !== 'object') return [];
  const rawList = [];
  if (Array.isArray(orderOrPayload.shipments)) {
    rawList.push(...orderOrPayload.shipments);
  }
  const resData = orderOrPayload.resource?.data;
  if (resData && typeof resData === 'object') {
    if (Array.isArray(resData.shipments)) rawList.push(...resData.shipments);
    else if (resData.carrier || resData.tracking_number || resData.tracking_url) {
      rawList.push({
        carrier: typeof resData.carrier === 'object' ? resData.carrier.code : resData.carrier,
        number: resData.carrier?.tracking_number || resData.tracking_number || '',
        url: resData.carrier?.tracking_url || resData.tracking_url || '',
        status: orderOrPayload.type === 'order:shipment:delivered' ? 'Delivered' : 'Shipped',
      });
    }
  }
  const out = [];
  for (const s of rawList) {
    if (!s || typeof s !== 'object') continue;
    let url = null;
    const rawUrl = s.url || s.tracking_url || s.carrier?.tracking_url || '';
    if (rawUrl) {
      try {
        const parsed = new URL(rawUrl);
        if (parsed.protocol === 'https:') url = parsed.href;
      } catch {}
    }
    const number = String(s.number || s.tracking_number || s.carrier?.tracking_number || '').trim();
    const carrier = String(typeof s.carrier === 'string' ? s.carrier : s.carrier?.code || '').trim();
    const status = String(s.status || (s.delivered_at ? 'Delivered' : 'Shipped')).trim();
    if (url || number || carrier) {
      out.push({ status, carrier, number, url });
    }
  }
  return out;
}

module.exports = {
  PRINTIFY_API_BASE,
  DEFAULT_SHOP_ID,
  COMFORT_COLORS_1717_BLUEPRINT_ID,
  MONSTER_DIGITAL_PROVIDER_ID,
  DEFAULT_RETAIL_CENTS,
  XXL_RETAIL_CENTS,
  CC1717_COLORWAYS,
  PrintifyClient,
  OrderLedger,
  normalizeGarmentSelection,
  normalizeColorway,
  normalizeSize,
  PRINTIFY_FRONT_LEFT_CHEST_IN,
  PRINTIFY_BACK_GLOBE_IN,
  PRINTIFY_DEFAULT_PLACEHOLDER_PX,
  computePrintifyTeePlacements,
  buildPrintifyCustomProductPayload,
  buildPrintifyOrderPayload,
  buildHeavensTeeFulfillmentJob,
  extractPrintifyTracking,
  processCustomTeeOrder,
};
