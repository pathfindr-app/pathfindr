'use strict';
/**
 * Pathfindr Map of the Heavens — QPMN / MakePlayingCards Fulfillment Client
 * =========================================================================
 * Target Store: Pathfindr Heavens (Store ID: 934706119 · slug: pathfindr-heavens)
 * Products:     5×7 Heavyweight Tarot Cards (350gsm Matte, 400gsm 22k Gold-Foil,
 *               3-Card Personalized Natal Foil Folio) @ 1500×2100 px (300 DPI)
 *
 * Supports:
 *   - Clean dry-run mode when `QPMN_API_TOKEN` is absent or `dryRun: true`
 *     (builds full payloads & records HTTP request traces with zero network calls).
 *   - Real HTTP execution against the QPMN REST API when `QPMN_API_TOKEN` is set.
 *   - File-backed OR in-memory idempotency ledger (`QpmnOrderLedger`) so no order
 *     is ever double-submitted.
 *   - Order status & carrier tracking extraction (`getOrder`, `getOrderTracking`).
 */

const fs = require('node:fs');
const path = require('node:path');
const CatalogSSOT = require('../catalog-ssot.js');

const QPMN_API_BASE = 'https://api.qpmarketnetwork.com/v1';
const DEFAULT_STORE_ID = CatalogSSOT.QPMN_STORE_ID;
const DEFAULT_STORE_SLUG = CatalogSSOT.QPMN_STORE_SLUG;
const TAROT_EDITIONS = CatalogSSOT.HEAVENS_TAROT_EDITIONS;

function hashString(str) {
  let h = 2166136261;
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * File-backed OR in-memory idempotency ledger (safe for serverless & CLI workers).
 */
class QpmnOrderLedger {
  constructor(ledgerPath = null) {
    this.ledgerPath = ledgerPath ? path.resolve(ledgerPath) : null;
    this._data = null;
  }

  _load() {
    if (this._data) return this._data;
    if (this.ledgerPath && fs.existsSync(this.ledgerPath)) {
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
    if (this.ledgerPath) {
      fs.mkdirSync(path.dirname(this.ledgerPath), { recursive: true });
      fs.writeFileSync(this.ledgerPath, JSON.stringify(data, null, 2));
    }
    return data.orders[String(orderKey)];
  }
}

function resolveTarotEditionFromOrder(order = {}) {
  const explicitId = order?.design?.tarotEdition || order?.tarotEdition;
  if (explicitId) {
    const found = CatalogSSOT.resolveTarotEdition(explicitId);
    if (found) return found;
  }
  const sku = String(order?.sku || order?.line_items?.[0]?.metadata?.sku || order?.line_items?.[0]?.sku || '').trim().toUpperCase();
  for (const ed of Object.values(TAROT_EDITIONS)) {
    if (sku === ed.sku || sku === ed.supplierSku) return ed;
  }
  return TAROT_EDITIONS[CatalogSSOT.HEAVENS_TAROT.defaultEdition];
}

function extractRecipient(order = {}, stripeSession = {}) {
  const shipping = stripeSession?.collected_information?.shipping_details || stripeSession?.shipping_details;
  if (shipping?.address?.line1) {
    const a = shipping.address;
    return {
      name: String(shipping.name || 'Pathfindr Customer').trim(),
      email: String(stripeSession?.customer_details?.email || '').trim(),
      phone: String(stripeSession?.customer_details?.phone || '').trim(),
      address: {
        line1: String(a.line1).trim(),
        ...(a.line2?.trim() ? { line2: a.line2.trim() } : {}),
        townOrCity: String(a.city || '').trim(),
        ...(a.state?.trim() ? { stateOrCounty: a.state.trim() } : {}),
        postalOrZipCode: String(a.postal_code || '').trim(),
        countryCode: String(a.country || order.country || 'US').trim().toUpperCase(),
      },
    };
  }

  const addrTo = order?.address_to || order?.recipient?.address || order?.recipient;
  if (addrTo) {
    const fullName =
      order?.recipient?.name ||
      [addrTo.first_name, addrTo.last_name].filter(Boolean).join(' ').trim() ||
      'Pathfindr Customer';
    return {
      name: fullName,
      email: String(addrTo.email || order?.recipient?.email || '').trim(),
      phone: String(addrTo.phone || order?.recipient?.phone || '').trim(),
      address: {
        line1: String(addrTo.address1 || addrTo.line1 || '').trim(),
        ...(addrTo.address2 || addrTo.line2 ? { line2: String(addrTo.address2 || addrTo.line2).trim() } : {}),
        townOrCity: String(addrTo.city || addrTo.townOrCity || '').trim(),
        ...(addrTo.region || addrTo.stateOrCounty || addrTo.state
          ? { stateOrCounty: String(addrTo.region || addrTo.stateOrCounty || addrTo.state).trim() }
          : {}),
        postalOrZipCode: String(addrTo.zip || addrTo.postalOrZipCode || addrTo.postal_code || '').trim(),
        countryCode: String(addrTo.country || addrTo.countryCode || order.country || 'US').trim().toUpperCase(),
      },
    };
  }

  return null;
}

/**
 * Build a QPMN / MakePlayingCards fulfillment job payload from a Pathfindr `print_orders`
 * record + Stripe checkout session (or TikTok Shop order) + signed 300 DPI artwork URL.
 */
function buildHeavensTarotFulfillmentJob(order, stripeSession = {}, artworkUrl = '', options = {}) {
  if (!order || typeof order !== 'object') {
    throw new Error('buildHeavensTarotFulfillmentJob requires an order object.');
  }
  const productKind = order?.design?.heavensProduct || order?.heavensProduct;
  const orderSku = String(order?.sku || order?.line_items?.[0]?.metadata?.sku || order?.line_items?.[0]?.sku || '').toUpperCase();
  if (productKind && productKind !== 'heavens_tarot' && !orderSku.startsWith('HVN-TAROT')) {
    throw new Error('Order is not a heavens_tarot card order.');
  }

  const edition = resolveTarotEditionFromOrder(order);
  const recipient = extractRecipient(order, stripeSession);
  if (!recipient || !recipient.address.line1 || !recipient.address.townOrCity || !recipient.address.postalOrZipCode) {
    throw new Error('The tarot order is missing a complete delivery address.');
  }

  const externalId = String(order.id || order.external_id || order.order_id || '');
  if (!externalId) {
    throw new Error('Tarot order must include `id` or `external_id`.');
  }

  const country = recipient.address.countryCode || order.country || 'US';
  const quantity = Math.max(1, Number(options.quantity || order.quantity || order?.line_items?.[0]?.quantity || 1));
  const storeId = String(options.storeId || process.env.QPMN_STORE_ID || DEFAULT_STORE_ID).trim();
  const channel = String(options.channel || order.channel || 'pathfindr_heavens');
  const assets = [];
  if (artworkUrl) {
    assets.push({
      printArea: 'front',
      cardIndex: 1,
      role: edition.cardCount === 3 ? 'sun' : 'primary',
      url: String(artworkUrl),
      dpi: edition.dpi,
    });
  }
  const extraUrls = Array.isArray(options.extraArtworkUrls) ? options.extraArtworkUrls : [];
  const folioRoles = ['moon', 'rising'];
  for (let i = 0; i < Math.min(extraUrls.length, 2); i++) {
    if (extraUrls[i]) {
      assets.push({
        printArea: 'front',
        cardIndex: i + 2,
        role: folioRoles[i] || `card_${i + 2}`,
        url: String(extraUrls[i]),
        dpi: edition.dpi,
      });
    }
  }
  if (options.backArtworkUrl) {
    assets.push({ printArea: 'back', url: String(options.backArtworkUrl), dpi: edition.dpi });
  }

  const isGoldFoil = edition.id !== 'matte-350';
  return {
    provider: 'qpmn',
    storeId,
    storeSlug: DEFAULT_STORE_SLUG,
    externalId,
    merchantReference: `pathfindr:${externalId}`,
    idempotencyKey: externalId,
    ...(options.callbackUrl ? { callbackUrl: String(options.callbackUrl) } : {}),
    shippingMethod: country === 'US' ? 'US Standard Tarot Parcel' : 'International Tarot Parcel',
    recipient,
    items: [
      {
        merchantReference: externalId,
        sku: edition.sku,
        supplierSku: edition.supplierSku,
        tarotEdition: edition.id,
        label: edition.label,
        copies: quantity,
        cardCount: edition.cardCount,
        dimensions: {
          widthIn: edition.widthIn,
          heightIn: edition.heightIn,
          widthPx: edition.widthPx,
          heightPx: edition.heightPx,
          dpi: edition.dpi,
        },
        finish: {
          paperType: edition.paperType,
          cardstockGsm: isGoldFoil ? 400 : 350,
          goldFoilStamping: isGoldFoil,
          gildedEdges: isGoldFoil,
          roundedCorners: true,
        },
        assets,
      },
    ],
    metadata: {
      channel,
      designHash: order.design_hash || null,
      tarotEdition: edition.id,
      preset: order?.design?.preset || CatalogSSOT.DEFAULT_PLATE_THEME,
      skyVeil: order?.design?.skyVeil || CatalogSSOT.DEFAULT_SKY_VEIL,
      pattern: order?.design?.pattern || 'tarot-arcana',
      focusedConstellations: Array.isArray(order?.design?.focusedConstellations)
        ? order.design.focusedConstellations
        : [],
    },
  };
}

/**
 * Extract normalized carrier tracking links from a QPMN order response.
 */
function extractQpmnTracking(orderData) {
  const rawShipments = Array.isArray(orderData?.shipments)
    ? orderData.shipments
    : Array.isArray(orderData?.data?.shipments)
      ? orderData.data.shipments
      : orderData?.tracking
        ? [orderData.tracking]
        : [];
  const out = [];
  for (const s of rawShipments) {
    if (!s || typeof s !== 'object') continue;
    let url = null;
    const rawUrl = s.tracking_url || s.trackingUrl || s.url || s.tracking?.url || '';
    if (rawUrl) {
      try {
        const parsed = new URL(rawUrl);
        if (parsed.protocol === 'https:') url = parsed.href;
      } catch {}
    }
    const number = String(s.tracking_number || s.trackingNumber || s.number || s.tracking?.number || '').trim();
    const carrier = String(s.carrier || s.courier || '').trim();
    const status = String(s.status || (url || number ? 'Shipped' : 'Processing')).trim();
    if (url || number || status) {
      out.push({ status, carrier, number, url });
    }
  }
  return out;
}

/**
 * QPMN / MakePlayingCards REST Client with clean dry-run recording & live HTTP execution.
 */
class QpmnClient {
  constructor({
    apiToken = process.env.QPMN_API_TOKEN || '',
    storeId = process.env.QPMN_STORE_ID || DEFAULT_STORE_ID,
    baseUrl = process.env.QPMN_API_BASE || QPMN_API_BASE,
    fetcher = globalThis.fetch,
    dryRun = false,
  } = {}) {
    this.apiToken = String(apiToken || '').trim();
    this.storeId = String(storeId || DEFAULT_STORE_ID).trim();
    this.baseUrl = String(baseUrl || QPMN_API_BASE).replace(/\/+$/, '');
    this.fetcher = fetcher;
    this.dryRun = Boolean(dryRun || !this.apiToken);
    this.recordedRequests = [];
  }

  async _request(method, endpoint, body = null, { idempotencyKey = null, dryRunStub = null } = {}) {
    const url = `${this.baseUrl}${endpoint}`;
    const headers = {
      'Content-Type': 'application/json',
      'User-Agent': 'Pathfindr-Heavens-QPMN/1.0',
      'X-QPMN-Store-Id': this.storeId,
      ...(this.apiToken ? { Authorization: `Bearer ${this.apiToken}` } : {}),
      ...(idempotencyKey ? { 'Idempotency-Key': String(idempotencyKey) } : {}),
    };

    this.recordedRequests.push({
      method,
      url,
      headers: {
        ...headers,
        ...(headers.Authorization ? { Authorization: 'Bearer [REDACTED]' } : {}),
      },
      body,
      dryRun: this.dryRun,
    });

    if (this.dryRun) {
      return typeof dryRunStub === 'function' ? dryRunStub(body) : dryRunStub;
    }

    if (!this.apiToken) {
      throw new Error('QPMN_API_TOKEN is required for live QPMN API requests.');
    }
    if (typeof this.fetcher !== 'function') {
      throw new Error('No fetch implementation available for QPMN API client.');
    }

    const res = await this.fetcher(url, {
      method,
      headers,
      ...(body !== null ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(25000),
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
        `QPMN API ${method} ${endpoint} failed (${res.status}): ${json?.message || json?.error || text.slice(0, 300)}`
      );
      err.status = res.status;
      err.response = json;
      throw err;
    }
    return json;
  }

  async createOrder(jobPayload, { ledger = null, force = false } = {}) {
    const key = String(jobPayload?.idempotencyKey || jobPayload?.externalId || '');
    if (!key) {
      throw new Error('QPMN createOrder requires `idempotencyKey` or `externalId`.');
    }

    if (ledger && !force) {
      const existing = ledger.get(key);
      if (existing && !existing.dryRun && existing.supplierOrderId) {
        return {
          id: existing.supplierOrderId,
          externalId: key,
          status: existing.status || 'submitted',
          skippedDuplicate: true,
          dryRun: false,
        };
      }
    }

    const res = await this._request(
      'POST',
      `/stores/${encodeURIComponent(this.storeId)}/orders`,
      jobPayload,
      {
        idempotencyKey: key,
        dryRunStub: () => ({
          id: `dry_qpmn_${hashString(key).toString(16)}`,
          storeId: this.storeId,
          externalId: key,
          status: 'dry_run_ready',
          dryRun: true,
        }),
      }
    );

    const supplierOrderId = String(res?.id || res?.order?.id || res?.data?.id || '');
    const status = String(res?.status || res?.order?.status || res?.data?.status || (this.dryRun ? 'dry_run_ready' : 'submitted'));

    if (ledger) {
      ledger.set(key, {
        supplier: 'qpmn',
        storeId: this.storeId,
        supplierOrderId,
        status,
        dryRun: this.dryRun,
      });
    }

    return {
      ...res,
      id: supplierOrderId,
      externalId: key,
      status,
      dryRun: this.dryRun,
    };
  }

  async getOrder(orderId) {
    if (!orderId) throw new Error('QPMN getOrder requires `orderId`.');
    return this._request(
      'GET',
      `/stores/${encodeURIComponent(this.storeId)}/orders/${encodeURIComponent(orderId)}`,
      null,
      {
        dryRunStub: () => ({
          id: String(orderId),
          storeId: this.storeId,
          status: 'processing',
          shipments: [],
          dryRun: true,
        }),
      }
    );
  }

  async getOrderTracking(orderId) {
    const orderData = await this.getOrder(orderId);
    return {
      orderId: String(orderId),
      status: String(orderData?.status || orderData?.data?.status || 'processing'),
      tracking: extractQpmnTracking(orderData),
      dryRun: this.dryRun,
    };
  }
}

module.exports = {
  QPMN_API_BASE,
  DEFAULT_STORE_ID,
  DEFAULT_STORE_SLUG,
  TAROT_EDITIONS,
  QpmnOrderLedger,
  QpmnClient,
  resolveTarotEditionFromOrder,
  buildHeavensTarotFulfillmentJob,
  extractQpmnTracking,
};
