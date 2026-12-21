'use strict';
/**
 * Pathfindr Map of the Heavens — Unified TikTok Shop US & Multi-Supplier Fulfillment Router
 * =========================================================================================
 * Routes incoming TikTok Shop US, Printify, and Direct Web orders through ONE SSOT engine
 * (`prints/catalog-ssot.js` + `prints/server/heavens-personalization.cjs`):
 *
 *   - Tees (`HVN-TEE-*` / `HVN-CUSTOM-TEE-*` / `heavens_tee`)
 *       -> Printify Store `30158966` (Comfort Colors 1717 & Shaka Wear SHMHSS)
 *   - Prints & Gold-Foil Plates (`HVN-PRINT-*` / `HVN-FOIL-*` / `HVN-FRAMED-*` / `heavens_poster`)
 *       -> Prodigi v4 API payload builder (verified SKUs in `supplier-catalog.cjs`)
 *   - 5×7 Gold-Foil Tarot Cards (`HVN-TAROT-*` / `heavens_tarot`)
 *       -> QPMN Store `934706119` payload builder (`qpmn-fulfillment.cjs`)
 *
 * Enforces TikTok Shop US Zero-Off-Platform-URL policy automatically whenever
 * `channel === 'tiktok_shop'` (blocks external URLs/domains/QR links from printed artwork
 * and buyer-facing copy while preserving internal supplier asset fetch URLs).
 */

const CatalogSSOT = require('../catalog-ssot.js');
const Personalization = require('./heavens-personalization.cjs');
const Printify = require('./printify-fulfillment.cjs');
const Qpmn = require('./qpmn-fulfillment.cjs');
const Commerce = require('./commerce.cjs');

const OFF_PLATFORM_URL_RE = /(?:https?:\/\/|www\.|pathfindr\.world|\b[a-z0-9-]+\.(?:com|world|io|net|org|co|shop|app)\b)/i;

function extractPrimarySku(order = {}) {
  const firstItem = Array.isArray(order.line_items) ? order.line_items[0] : null;
  return String(
    order.sku ||
    firstItem?.metadata?.sku ||
    firstItem?.sku ||
    order.design?.sku ||
    ''
  ).trim().toUpperCase();
}

function isTikTokChannel(order = {}, options = {}) {
  const explicit = String(options.channel || order.channel || order.sales_channel || '').trim().toLowerCase();
  if (explicit === 'tiktok_shop' || explicit === 'tiktok') return true;
  const ext = String(order.external_id || order.id || '').trim().toUpperCase();
  if (ext.startsWith('TTS-') || ext.startsWith('TIKTOK-')) return true;
  return false;
}

/**
 * Enforce zero off-platform URLs / QR codes in printed artwork options for TikTok Shop US orders.
 */
function enforceTikTokGuardrails(renderOptions = {}, order = {}, options = {}) {
  const isTikTok = isTikTokChannel(order, options);
  if (!isTikTok) {
    return {
      ...renderOptions,
      channel: options.channel || order.channel || 'pathfindr_web',
      tiktokCompliant: false,
      includeOffPlatformUrls: renderOptions.includeOffPlatformUrls !== false,
    };
  }
  return {
    ...renderOptions,
    channel: 'tiktok_shop',
    tiktokCompliant: true,
    includeOffPlatformUrls: false,
    stripBrandUrl: true,
    watermarkUrl: null,
    backUrl: null,
    footerUrl: null,
    qrCodeUrl: null,
  };
}

/**
 * Validate printed artwork metadata / copy fields contain ZERO off-platform URLs.
 * Never rejects supplier-only asset download URLs (`assets[].url`), which are never printed.
 */
function assertZeroOffPlatformUrls(copyFields = {}) {
  const violations = [];
  const checkField = (key, val) => {
    if (typeof val !== 'string' || !val.trim()) return;
    if (OFF_PLATFORM_URL_RE.test(val)) {
      violations.push(`${key}: "${val}"`);
    }
  };
  for (const key of [
    'title',
    'subtitle',
    'caption',
    'footer',
    'footerText',
    'watermark',
    'watermarkUrl',
    'backUrl',
    'qrCodeUrl',
    'frontLockup',
    'label',
    'description',
    'customText',
    'dedication',
    'personalizationNote',
  ]) {
    checkField(key, copyFields[key]);
  }
  if (Array.isArray(copyFields.focusedConstellations)) {
    copyFields.focusedConstellations.forEach((item, idx) => checkField(`focusedConstellations[${idx}]`, item));
  }
  if (violations.length) {
    const err = new Error(`TikTok Shop US guardrail blocked off-platform URL in printed artwork metadata: ${violations.join('; ')}`);
    err.code = 'TIKTOK_OFF_PLATFORM_URL_BLOCKED';
    err.violations = violations;
    throw err;
  }
  return true;
}

/**
 * Strip any off-platform URLs from auto-generated titles/descriptions for TikTok Shop orders.
 */
function sanitizeTikTokCopy(text) {
  return String(text || '')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/\b(?:www\.)?pathfindr\.world\b/gi, 'Pathfindr')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Classify incoming order into one of the 3 SSOT supplier rails:
 *   - `heavens_tee`    -> Printify Store 30158966
 *   - `heavens_poster` -> Prodigi v4
 *   - `heavens_tarot`  -> QPMN Store 934706119
 */
function classifyOrderRoute(order = {}) {
  const explicitKind = String(order.design?.heavensProduct || order.heavensProduct || '').trim().toLowerCase();
  const sku = extractPrimarySku(order);

  if (explicitKind === 'heavens_tarot' || sku.startsWith('HVN-TAROT') || sku.startsWith('QPMN-TAROT')) {
    return {
      productKind: 'heavens_tarot',
      supplier: 'qpmn',
      storeId: CatalogSSOT.QPMN_STORE_ID,
      sku,
    };
  }

  if (explicitKind === 'heavens_tee' || sku.startsWith('HVN-TEE') || sku.startsWith('HVN-CUSTOM-TEE')) {
    return {
      productKind: 'heavens_tee',
      supplier: 'printify',
      storeId: CatalogSSOT.PRINTIFY_STORE_ID,
      sku,
    };
  }

  if (
    explicitKind === 'heavens_poster' ||
    sku.startsWith('HVN-PRINT') ||
    sku.startsWith('HVN-FOIL') ||
    sku.startsWith('HVN-POSTER') ||
    sku.startsWith('HVN-FRAMED') ||
    sku.startsWith('GLOBAL-FAP') ||
    sku.startsWith('GLOBAL-HPR') ||
    sku.startsWith('GLOBAL-CFP') ||
    sku.startsWith('ART-FOIL-GOL') ||
    sku.startsWith('FRA-CLA-FOIL-GOL')
  ) {
    return {
      productKind: 'heavens_poster',
      supplier: 'prodigi',
      storeId: null,
      sku,
    };
  }

  const err = new Error(`Unable to classify order SKU "${sku || '(empty)'}" to a Pathfindr fulfillment rail.`);
  err.code = 'UNKNOWN_ORDER_ROUTE';
  throw err;
}

function parsePosterSkuSpec(order = {}) {
  const sku = extractPrimarySku(order);
  const design = order.design || {};
  let size = design.size || order.size || null;
  let deliveryFormat = design.deliveryFormat || order.deliveryFormat || null;
  let paperType = design.paperType || order.paperType || null;
  let frameColor = design.frameColor || order.frameColor || 'black';

  if (!size) {
    const dimMatch = sku.match(/(8X10|12X16|16X20|18X24|24X36)/i);
    size = dimMatch ? dimMatch[1].toLowerCase() : '16x20';
  }
  if (!deliveryFormat) {
    deliveryFormat = sku.includes('FRAMED') || sku.includes('CFP') || sku.startsWith('FRA-CLA-FOIL') ? 'framed' : 'print';
  }
  if (!paperType) {
    if (sku.includes('FOIL') || sku.includes('GOL')) paperType = 'gold-foil';
    else if (sku.includes('HPR') || sku.includes('COTTON')) paperType = 'cotton';
    else paperType = 'fine-art';
  }

  const country = String(order.address_to?.country || order.recipient?.address?.countryCode || order.country || 'US').toUpperCase();
  const prod = Commerce.product(size, country, deliveryFormat, frameColor, paperType);
  return { size, country, deliveryFormat, paperType, frameColor, prodigiProduct: prod };
}

function extractAddressTo(order = {}) {
  if (order.address_to?.address1) return order.address_to;
  const r = order.recipient;
  if (r?.address?.line1) {
    const fullName = String(r.name || 'Customer').trim();
    const sp = fullName.indexOf(' ');
    return {
      first_name: sp > 0 ? fullName.slice(0, sp) : fullName,
      last_name: sp > 0 ? fullName.slice(sp + 1).trim() : '',
      email: r.email || '',
      phone: r.phone || '',
      address1: r.address.line1,
      address2: r.address.line2 || '',
      city: r.address.townOrCity || r.address.city || '',
      region: r.address.stateOrCounty || r.address.state || '',
      zip: r.address.postalOrZipCode || r.address.postal_code || '',
      country: r.address.countryCode || order.country || 'US',
    };
  }
  return null;
}

function extractCelestialRenderSpec(order = {}, options = {}, productKind = null) {
  const firstItemMeta = Array.isArray(order.line_items) ? (order.line_items[0]?.metadata || {}) : {};
  const design = order.design || {};
  const renderOpts = options.renderOptions || {};
  const orderMeta = order.metadata || {};

  const pick = (...keys) => {
    for (const src of [renderOpts, design, firstItemMeta, orderMeta, order]) {
      if (!src || typeof src !== 'object') continue;
      for (const k of keys) {
        if (src[k] !== undefined && src[k] !== null && src[k] !== '') return src[k];
      }
    }
    return undefined;
  };

  const rawSkyMode = String(pick('skyMode', 'sky_mode') || 'birth').trim().toLowerCase();
  const skyMode = rawSkyMode === 'tonight' ? 'tonight' : 'birth';
  const skyVeil = CatalogSSOT.normalizeSkyVeil(pick('skyVeil', 'sky_veil'), CatalogSSOT.DEFAULT_SKY_VEIL);
  const preset = CatalogSSOT.normalizePlateTheme(pick('preset', 'plate_preset', 'platePreset'), CatalogSSOT.DEFAULT_PLATE_THEME);
  const defaultPattern = productKind === 'heavens_tee'
    ? 'magic-square'
    : productKind === 'heavens_tarot'
      ? 'tarot-arcana'
      : CatalogSSOT.DEFAULT_ARTWORK_PATTERN;
  const pattern = CatalogSSOT.normalizeArtworkPattern(pick('pattern', 'artworkPattern'), defaultPattern);

  const rawFocused = pick('focusedConstellations', 'focused_constellations');
  const focusedList = typeof rawFocused === 'string'
    ? rawFocused.split(',').map((s) => s.trim()).filter(Boolean)
    : rawFocused;
  const focusedConstellations = CatalogSSOT.normalizeFocusedConstellations(focusedList);

  const spec = {
    skyMode,
    skyVeil,
    preset,
    pattern,
    focusedConstellations,
  };

  if (productKind === 'heavens_tee') {
    const frontPlacement = String(pick('frontPlacement', 'front_placement') || 'left_chest').trim().toLowerCase() === 'full_canvas'
      ? 'full_canvas'
      : 'left_chest';
    const backPlacement = String(pick('backPlacement', 'back_placement') || 'shoulder_globe').trim().toLowerCase() === 'full_canvas'
      ? 'full_canvas'
      : 'shoulder_globe';
    const backComposition = String(pick('backComposition', 'back_composition') || 'shoulder_globe_ephemeris').trim();
    spec.teePlacement = {
      frontPlacement,
      backPlacement,
      frontLockup: '4×4 Arcane Magic Square',
      backComposition,
      frontDimensionsIn: { ...Printify.PRINTIFY_FRONT_LEFT_CHEST_IN },
      backDimensionsIn: { ...Printify.PRINTIFY_BACK_GLOBE_IN },
      placements: Printify.computePrintifyTeePlacements({ frontPlacement, backPlacement }),
    };
  }

  return spec;
}

function buildTikTokShopCatalog() {
  const cc1717 = CatalogSSOT.HEAVENS_TEE_BLANKS['CC-1717'];
  const teePlacements = Printify.computePrintifyTeePlacements({
    frontPlacement: 'left_chest',
    backPlacement: 'shoulder_globe',
  });

  const tarotEditions = Object.fromEntries(
    Object.entries(CatalogSSOT.HEAVENS_TAROT_EDITIONS)
      .filter(([, ed]) => ed.tiktokEligible)
      .map(([id, ed]) => [
        id,
        {
          id: ed.id,
          label: sanitizeTikTokCopy(ed.label),
          shortLabel: sanitizeTikTokCopy(ed.shortLabel),
          sku: ed.sku,
          supplierSku: ed.supplierSku,
          retailCents: ed.retailCents,
          usShippingCents: ed.usShippingCents,
          dimensionsIn: { widthIn: ed.widthIn, heightIn: ed.heightIn },
          dimensionsPx: { widthPx: ed.widthPx, heightPx: ed.heightPx, dpi: ed.dpi },
          cardCount: ed.cardCount,
          finishSpec: sanitizeTikTokCopy(ed.finishSpec),
          handlingTimeDays: 5,
        },
      ])
  );

  const posterSizes = Object.fromEntries(
    Object.entries(CatalogSSOT.HEAVENS_POSTER_SIZES)
      .filter(([, sz]) => sz.tiktokEligible)
      .map(([id, sz]) => [
        id,
        {
          id: sz.id,
          label: sanitizeTikTokCopy(sz.label),
          shortLabel: sanitizeTikTokCopy(sz.shortLabel),
          dimensionsIn: { widthIn: sz.widthIn, heightIn: sz.heightIn },
          dimensionsPx: { widthPx: sz.widthPx, heightPx: sz.heightPx, dpi: 300 },
          frameColors: [...sz.frameColors],
          finishes: {
            fineArt: { sku: sz.skus.fineArt, retailCents: sz.fineArt },
            cotton: { sku: sz.skus.cotton, retailCents: sz.cotton },
            framed: { sku: sz.skus.framed, retailCents: sz.framed },
          },
          handlingTimeDays: 5,
        },
      ])
  );

  return {
    channel: 'tiktok_shop',
    region: 'US',
    catalogVersion: CatalogSSOT.CATALOG_VERSION,
    currency: 'USD',
    madeToOrder: true,
    handlingTimeDays: 5,
    handlingSlaLabel: 'Made-to-order in 3–5 business days',
    zeroOffPlatformUrls: true,
    personalizationSpec: {
      required: true,
      maxLength: 240,
      prompt: 'Enter Birth Date, Birth Time (optional), and Birth City/State (e.g. June 20 1991, 8:30am, Winchester VA).',
      supportedSkyModes: ['birth', 'tonight'],
      defaultSkyMode: 'birth',
      supportedSkyVeils: [...CatalogSSOT.SKY_VEIL_IDS],
      defaultSkyVeil: CatalogSSOT.DEFAULT_SKY_VEIL,
      supportedPlateThemes: [...CatalogSSOT.PLATE_THEME_IDS],
      defaultPlateTheme: CatalogSSOT.DEFAULT_PLATE_THEME,
      supportedPatterns: [...CatalogSSOT.ARTWORK_PATTERN_IDS],
      maxFocusedConstellations: CatalogSSOT.MAX_FOCUSED_CONSTELLATIONS,
    },
    products: {
      heavens_tee: {
        productKind: 'heavens_tee',
        supplier: 'printify',
        storeId: CatalogSSOT.PRINTIFY_STORE_ID,
        blueprintId: cc1717.blueprintId,
        printProviderId: cc1717.printProviderId,
        blankId: cc1717.id,
        blankName: sanitizeTikTokCopy(cc1717.name),
        spec: sanitizeTikTokCopy(cc1717.spec),
        skuPrefix: cc1717.skuPrefix,
        customSkuPrefix: cc1717.customSkuPrefix,
        retailCents: cc1717.retailCents,
        xxlSurcharge: cc1717.xxlSurcharge,
        usShippingCents: cc1717.usShippingCents,
        sizes: [...CatalogSSOT.HEAVENS_TEE.sizes],
        colorways: [...cc1717.colorways],
        handlingTimeDays: 5,
        printSpec: {
          frontPlacement: 'left_chest',
          frontLockup: '4×4 Arcane Magic Square',
          frontDimensionsIn: { ...Printify.PRINTIFY_FRONT_LEFT_CHEST_IN },
          backPlacement: 'shoulder_globe',
          backComposition: 'shoulder_globe_ephemeris',
          backDimensionsIn: { ...Printify.PRINTIFY_BACK_GLOBE_IN },
          placements: teePlacements,
          dpi: 300,
        },
      },
      heavens_tarot: {
        productKind: 'heavens_tarot',
        supplier: 'qpmn',
        storeId: CatalogSSOT.QPMN_STORE_ID,
        storeSlug: CatalogSSOT.QPMN_STORE_SLUG,
        defaultEdition: CatalogSSOT.HEAVENS_TAROT.defaultEdition,
        handlingTimeDays: 5,
        editions: tarotEditions,
      },
      heavens_poster: {
        productKind: 'heavens_poster',
        supplier: 'prodigi',
        defaultSize: CatalogSSOT.HEAVENS_POSTER.defaultSize,
        goldFoilEnabled: CatalogSSOT.HEAVENS_POSTER.goldFoilEnabled,
        handlingTimeDays: 5,
        sizes: posterSizes,
      },
    },
  };
}

function buildProdigiPayloadForRoutedOrder(order, spec, artworkUrl, channel, celestialSpec = {}) {
  const addr = extractAddressTo(order);
  if (!addr || !addr.address1 || !addr.city || !addr.zip) {
    throw new Error('Prodigi print order is missing a complete shipping address.');
  }
  const externalId = String(order.external_id || order.id || '');
  const fullName = [addr.first_name, addr.last_name].filter(Boolean).join(' ').trim() || 'Customer';
  const shippingMethod = Commerce.shippingMethodFor(spec.country, spec.deliveryFormat);
  const copies = Math.max(1, Number(order.quantity || order.line_items?.[0]?.quantity || 1));

  return {
    provider: 'prodigi',
    merchantReference: `${channel === 'tiktok_shop' ? 'tts' : 'pathfindr'}:${externalId}`,
    idempotencyKey: externalId,
    shippingMethod,
    recipient: {
      name: fullName,
      ...(addr.email ? { email: addr.email } : {}),
      address: {
        line1: addr.address1,
        ...(addr.address2 ? { line2: addr.address2 } : {}),
        postalOrZipCode: addr.zip,
        countryCode: spec.country,
        townOrCity: addr.city,
        ...(addr.region ? { stateOrCounty: addr.region } : {}),
      },
    },
    items: [
      {
        merchantReference: externalId,
        sku: spec.prodigiProduct.sku,
        copies,
        sizing: 'fillPrintArea',
        attributes: spec.prodigiProduct.attributes,
        assets: [{ printArea: 'default', url: artworkUrl }],
      },
    ],
    metadata: {
      channel,
      tiktokCompliant: channel === 'tiktok_shop',
      includeOffPlatformUrls: channel !== 'tiktok_shop',
      size: spec.size,
      paperType: spec.paperType,
      deliveryFormat: spec.deliveryFormat,
      skyMode: celestialSpec.skyMode || 'birth',
      skyVeil: celestialSpec.skyVeil || CatalogSSOT.DEFAULT_SKY_VEIL,
      preset: celestialSpec.preset || CatalogSSOT.DEFAULT_PLATE_THEME,
      pattern: celestialSpec.pattern || CatalogSSOT.DEFAULT_ARTWORK_PATTERN,
      focusedConstellations: Array.isArray(celestialSpec.focusedConstellations) ? celestialSpec.focusedConstellations : [],
    },
  };
}

/**
 * Route any incoming TikTok Shop US or Web order end-to-end through ONE unified engine.
 */
async function routeFulfillmentOrder(order, options = {}) {
  const route = classifyOrderRoute(order);
  const channel = isTikTokChannel(order, options) ? 'tiktok_shop' : (options.channel || order.channel || 'pathfindr_web');
  const orderKey = String(order.id || order.external_id || order.order_id || '');
  const celestialSpec = extractCelestialRenderSpec(order, options, route.productKind);
  const guardrails = enforceTikTokGuardrails(
    {
      ...celestialSpec,
      ...(options.renderOptions || {}),
      skyMode: celestialSpec.skyMode,
      skyVeil: celestialSpec.skyVeil,
      preset: celestialSpec.preset,
      pattern: celestialSpec.pattern,
      focusedConstellations: celestialSpec.focusedConstellations,
      ...(celestialSpec.teePlacement ? { teePlacement: celestialSpec.teePlacement, frontPlacement: celestialSpec.teePlacement.frontPlacement, backPlacement: celestialSpec.teePlacement.backPlacement, backComposition: celestialSpec.teePlacement.backComposition } : {}),
    },
    order,
    { channel }
  );

  // Validate printed artwork copy for TikTok Shop US zero-off-platform-URL compliance
  if (channel === 'tiktok_shop') {
    const firstMeta = Array.isArray(order.line_items) ? (order.line_items[0]?.metadata || {}) : {};
    const copyToAudit = {
      title: firstMeta.title,
      subtitle: firstMeta.subtitle,
      description: firstMeta.description,
      customText: firstMeta.customText || firstMeta.custom_text,
      dedication: firstMeta.dedication,
      ...(order.design || {}),
      ...(options.artworkCopy || {}),
      focusedConstellations: celestialSpec.focusedConstellations,
    };
    assertZeroOffPlatformUrls(copyToAudit);
  }

  // Extract & parse buyer personalization unless explicitly skipped
  let parsedProfile = null;
  if (!options.skipPersonalization) {
    const extracted = Personalization.extractPersonalizationFromOrder(order);
    if (!extracted) {
      return {
        ok: false,
        needsClarification: true,
        orderKey,
        channel,
        route,
        code: 'MISSING_PERSONALIZATION',
        message: 'No personalization birth note or structured birth data found on order.',
      };
    }
    parsedProfile = await Personalization.parseBuyerPersonalization(
      extracted.structured || extracted.rawText,
      {
        geocodeFallback: options.geocodeFallback || null,
        geoapifyApiKey: options.geoapifyApiKey || process.env.GEOAPIFY_API_KEY || '',
      }
    );
    if (!parsedProfile.ok) {
      return {
        ...parsedProfile,
        orderKey,
        channel,
        route,
        extractedFrom: extracted.source,
      };
    }
  }

  // Rail 1: Heavyweight Tees -> Printify Store 30158966
  if (route.productKind === 'heavens_tee') {
    const garment = Printify.normalizeGarmentSelection(order);
    const blank = CatalogSSOT.resolveTeeBlank(
      order.design?.blankId || (route.sku.includes('SHAKA') ? 'SHAKA-SHMHSS' : 'CC-1717')
    ) || CatalogSSOT.HEAVENS_TEE_BLANKS['CC-1717'];

    if (typeof options.renderTee === 'function') {
      const pfyResult = await Printify.processCustomTeeOrder(order, {
        ...options,
        skyMode: celestialSpec.skyMode,
        skyVeil: celestialSpec.skyVeil,
        preset: celestialSpec.preset,
        pattern: celestialSpec.pattern,
        focusedConstellations: celestialSpec.focusedConstellations,
        frontPlacement: celestialSpec.teePlacement?.frontPlacement || 'left_chest',
        backPlacement: celestialSpec.teePlacement?.backPlacement || 'shoulder_globe',
        backComposition: celestialSpec.teePlacement?.backComposition || 'shoulder_globe_ephemeris',
        renderTee: (renderOpts) => options.renderTee({ ...renderOpts, ...guardrails }),
      });
      return {
        ...pfyResult,
        channel,
        route,
        blankId: blank.id,
        tiktokCompliant: channel === 'tiktok_shop',
        celestialSpec,
        renderGuardrails: guardrails,
      };
    }

    const dryOrderPayload = {
      provider: 'printify',
      shopId: CatalogSSOT.PRINTIFY_STORE_ID,
      blueprintId: blank.blueprintId,
      printProviderId: blank.printProviderId,
      externalId: order.external_id || orderKey,
      garment: { ...garment, blankId: blank.id, blankName: blank.name },
      addressTo: extractAddressTo(order),
      printPlacement: celestialSpec.teePlacement,
      metadata: {
        channel,
        tiktokCompliant: channel === 'tiktok_shop',
        includeOffPlatformUrls: guardrails.includeOffPlatformUrls,
        title: sanitizeTikTokCopy(order.design?.title || `Birth Sky Tee · ${orderKey}`),
        skyMode: celestialSpec.skyMode,
        skyVeil: celestialSpec.skyVeil,
        preset: celestialSpec.preset,
        pattern: celestialSpec.pattern,
        focusedConstellations: celestialSpec.focusedConstellations,
        frontPlacement: celestialSpec.teePlacement?.frontPlacement || 'left_chest',
        backPlacement: celestialSpec.teePlacement?.backPlacement || 'shoulder_globe',
        backComposition: celestialSpec.teePlacement?.backComposition || 'shoulder_globe_ephemeris',
      },
    };
    return {
      ok: true,
      orderKey,
      channel,
      route,
      dryRun: true,
      tiktokCompliant: channel === 'tiktok_shop',
      celestialSpec,
      renderGuardrails: guardrails,
      parsedProfile,
      payload: dryOrderPayload,
    };
  }

  // Rail 2: Archival Sky Plate Prints & Gold-Foil -> Prodigi v4
  if (route.productKind === 'heavens_poster') {
    const spec = parsePosterSkuSpec(order);
    const isLiveProdigi = Boolean(options.executeLive || (options.prodigiClient && !options.prodigiClient.dryRun));
    let artworkUrl = options.artworkUrl || order.artworkUrl || '';
    if (!artworkUrl && typeof options.renderPoster === 'function') {
      const rendered = await options.renderPoster({ order, parsedProfile, spec, ...guardrails });
      artworkUrl = rendered?.artworkUrl || rendered?.url || '';
    }
    const hasRealHttpsUrl = /^https:\/\//i.test(artworkUrl) && !/assets\.internal\.invalid/i.test(artworkUrl);
    if (!hasRealHttpsUrl) {
      if (isLiveProdigi) {
        return {
          ok: false,
          needsArtworkRender: true,
          orderKey,
          channel,
          route,
          code: 'MISSING_ARTWORK_URL',
          message: 'Live Prodigi submission blocked: provide a rendered HTTPS `artworkUrl` (or `renderPoster` callback).',
        };
      }
      artworkUrl = `https://dry-run.prodigi.local/pending-render/${encodeURIComponent(orderKey)}.png`;
    }
    const payload = buildProdigiPayloadForRoutedOrder(order, spec, artworkUrl, channel, celestialSpec);

    let submission = null;
    if (isLiveProdigi) {
      if (options.prodigiClient && typeof options.prodigiClient.createOrder === 'function') {
        submission = await options.prodigiClient.createOrder(payload);
      } else {
        const apiKey = String(options.prodigiApiKey || process.env.PRODIGI_API_KEY || '').trim();
        if (!apiKey) {
          throw new Error('PRODIGI_API_KEY (or `prodigiClient`) is required for live Prodigi submission.');
        }
        const fetcher = options.fetcher || globalThis.fetch;
        const base = options.prodigiBaseUrl || (options.prodigiSandbox ? 'https://api.sandbox.prodigi.com/v4.0' : 'https://api.prodigi.com/v4.0');
        const prodigiBody = {
          merchantReference: payload.merchantReference,
          idempotencyKey: payload.idempotencyKey,
          shippingMethod: payload.shippingMethod,
          recipient: payload.recipient,
          items: payload.items,
          metadata: payload.metadata,
        };
        const res = await fetcher(`${base}/orders`, {
          method: 'POST',
          headers: { 'X-API-Key': apiKey, 'Content-Type': 'application/json' },
          body: JSON.stringify(prodigiBody),
          signal: AbortSignal.timeout(25000),
        });
        if (!res.ok) {
          throw new Error(`Prodigi v4 /orders failed (${res.status}).`);
        }
        submission = await res.json();
      }
    }

    return {
      ok: true,
      orderKey,
      channel,
      route,
      dryRun: !isLiveProdigi,
      tiktokCompliant: channel === 'tiktok_shop',
      celestialSpec,
      renderGuardrails: guardrails,
      parsedProfile,
      spec: {
        size: spec.size,
        deliveryFormat: spec.deliveryFormat,
        paperType: spec.paperType,
        frameColor: spec.frameColor,
        sku: spec.prodigiProduct.sku,
      },
      payload,
      ...(submission ? { submission } : {}),
    };
  }

  // Rail 3: 5×7 Heavyweight Gold-Foil Tarot Cards -> QPMN Store 934706119
  if (route.productKind === 'heavens_tarot') {
    const isLiveQpmn = Boolean(options.executeLive || (options.qpmnClient && !options.qpmnClient.dryRun));
    let artworkUrl = options.artworkUrl || order.artworkUrl || '';
    if (!artworkUrl && typeof options.renderTarot === 'function') {
      const rendered = await options.renderTarot({ order, parsedProfile, ...guardrails });
      artworkUrl = rendered?.artworkUrl || rendered?.url || '';
    }
    const hasRealHttpsUrl = /^https:\/\//i.test(artworkUrl) && !/assets\.internal\.invalid/i.test(artworkUrl);
    if (!hasRealHttpsUrl) {
      if (isLiveQpmn) {
        return {
          ok: false,
          needsArtworkRender: true,
          orderKey,
          channel,
          route,
          code: 'MISSING_ARTWORK_URL',
          message: 'Live QPMN submission blocked: provide a rendered HTTPS `artworkUrl` (or `renderTarot` callback).',
        };
      }
      artworkUrl = `https://dry-run.qpmn.local/pending-tarot/${encodeURIComponent(orderKey)}.png`;
    }
    const payload = Qpmn.buildHeavensTarotFulfillmentJob(order, options.stripeSession || order.stripeSession || {}, artworkUrl, {
      channel,
      storeId: options.qpmnStoreId || CatalogSSOT.QPMN_STORE_ID,
      extraArtworkUrls: options.extraArtworkUrls || order.extraArtworkUrls || [],
      backArtworkUrl: options.backArtworkUrl || order.backArtworkUrl || null,
    });
    payload.metadata = {
      ...payload.metadata,
      skyMode: celestialSpec.skyMode,
      skyVeil: celestialSpec.skyVeil,
      preset: celestialSpec.preset,
      pattern: celestialSpec.pattern,
      focusedConstellations: celestialSpec.focusedConstellations,
    };
    if (channel === 'tiktok_shop') {
      payload.metadata.tiktokCompliant = true;
      payload.metadata.includeOffPlatformUrls = false;
    }

    let submission = null;
    if (options.qpmnClient) {
      submission = await options.qpmnClient.createOrder(payload, { ledger: options.qpmnLedger || null });
    }
    return {
      ok: true,
      orderKey,
      channel,
      route,
      dryRun: submission ? Boolean(submission.dryRun) : !isLiveQpmn,
      tiktokCompliant: channel === 'tiktok_shop',
      celestialSpec,
      renderGuardrails: guardrails,
      parsedProfile,
      payload,
      ...(submission ? { submission } : {}),
    };
  }

  throw new Error(`Unsupported fulfillment route: ${route.productKind}`);
}

module.exports = {
  OFF_PLATFORM_URL_RE,
  isTikTokChannel,
  enforceTikTokGuardrails,
  assertZeroOffPlatformUrls,
  sanitizeTikTokCopy,
  classifyOrderRoute,
  parsePosterSkuSpec,
  extractCelestialRenderSpec,
  buildTikTokShopCatalog,
  routeFulfillmentOrder,
};
