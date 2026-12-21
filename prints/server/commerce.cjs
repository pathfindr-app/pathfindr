'use strict';
const crypto = require('node:crypto');
const Renderer = require('../render.js');
const Products = require('../product-catalog.js');
const StudioEditions = require('../studio-editions.js');
const CatalogSSOT = require('../catalog-ssot.js');
const Printify = require('./printify-fulfillment.cjs');
const Qpmn = require('./qpmn-fulfillment.cjs');
const Tracking = require('./tracking.cjs');
const catalog = {
  '8x10': { sku: 'GLOBAL-FAP-8X10', width: 2400, height: 3000 },
  '12x16': { sku: 'GLOBAL-FAP-12X16', width: 3600, height: 4800 },
  '12x18': { sku: 'GLOBAL-FAP-12X18', skuSize: '12X18', width: 3600, height: 5400 },
  '18x12': { sku: 'GLOBAL-FAP-12X18', skuSize: '12X18', width: 5400, height: 3600 },
  '16x20': { sku: 'GLOBAL-FAP-16X20', skuSize: '16X20', width: 4800, height: 6000 },
  'a3': { sku: 'GLOBAL-FAP-A3', skuSize: 'A3', width: 3507, height: 4960 },
  '18x24': { sku: 'GLOBAL-FAP-18X24', width: 5400, height: 7200 },
  '20x24': { sku: 'GLOBAL-FAP-20X24', width: 6000, height: 7200 },
  '20x28': { sku: 'GLOBAL-FAP-20X28', width: 6000, height: 8400 },
  '24x24': { sku: 'GLOBAL-FAP-24X24', width: 7200, height: 7200 },
  '24x28': { sku: 'GLOBAL-FAP-24X28', width: 7200, height: 8400 },
  '24x36': { sku: 'GLOBAL-FAP-24X36', skuSize: '24X36', width: 7200, height: 10800 },
  '36x24': { sku: 'GLOBAL-FAP-24X36', skuSize: '24X36', width: 10800, height: 7200 },
  '28x40': { sku: 'GLOBAL-FAP-28X40', skuSize: '28X40', width: 8400, height: 12000 },
  '30x45': { sku: 'GLOBAL-FAP-30X45', skuSize: '30X45', width: 9000, height: 13500 },
  '45x30': { sku: 'GLOBAL-FAP-30X45', skuSize: '30X45', width: 13500, height: 9000 },
  '36x42': { sku: 'GLOBAL-FAP-36X42', width: 10800, height: 12600 }
};
const countries = [...CatalogSSOT.SUPPORTED_COUNTRIES];
const HEAVENS_POSTER_PRICES = CatalogSSOT.HEAVENS_POSTER_SIZES;
const HEAVENS_TEE_SPECS = CatalogSSOT.HEAVENS_TEE;
const HEAVENS_TAROT_SPECS = CatalogSSOT.HEAVENS_TAROT;
const FULL_FOLIO_PHYSICAL_UNLOCK_CENTS = CatalogSSOT.FULL_FOLIO_PHYSICAL_UNLOCK_CENTS;
const CUSTOM_DATE_UNLOCK_CENTS = CatalogSSOT.CUSTOM_DATE_UNLOCK_CENTS;
const DEFAULT_LIVE_STRIPE_PUBLISHABLE_KEY = 'pk_live_51SmYlPF241gDG9XDTe2tTZ11giUqHTLBgS5nAF27M3eWCM8CyzoMVfCDhAWrlurQ39VK1T0l76UmmtTDOk7bA4Tj00vJHJ2htU';

function resolveStripePublishableKey(env = process.env, mode = 'sandbox') {
  const configured = String(env.STRIPE_PUBLISHABLE_KEY || env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || '').trim();
  if (configured) return configured;
  return mode === 'live' ? DEFAULT_LIVE_STRIPE_PUBLISHABLE_KEY : null;
}

function normalizeCheckoutUiMode(raw) {
  if (raw == null || raw === '') return 'hosted';
  const mode = String(raw).trim().toLowerCase();
  if (mode === 'hosted' || mode === 'embedded') return mode;
  throw Object.assign(Error('Choose a valid checkout UI mode (hosted or embedded).'), { status: 400 });
}

function isSizeCheckConstraintError(err) {
  if (!err) return false;
  const code = String(err.code || '').trim();
  const msg = `${err.message || ''} ${err.details || ''} ${err.hint || ''}`;
  return code === '23514' || /print_orders_size_check/i.test(msg);
}

function supplierRailForOrder(order = {}) {
  const kind = order?.design?.heavensProduct;
  if (kind === 'heavens_tee') return 'Printify';
  if (kind === 'heavens_tarot') return 'QPMN';
  if (kind === 'heavens_custom_date') return 'Digital';
  return 'Prodigi';
}

function parseHeavensArtworkDataUrl(dataUrl) {
  if (typeof dataUrl !== 'string') throw Object.assign(Error('Capture your sky plate before checkout.'), { status: 400 });
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg));base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match) throw Object.assign(Error('Artwork must be a PNG or JPEG image.'), { status: 400 });
  const mime = match[1];
  const buffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
  if (buffer.length < 256 || buffer.length > 4200000) throw Object.assign(Error('Captured sky plate image is outside allowed size bounds.'), { status: 400 });
  const isPng = mime === 'image/png' && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4E && buffer[3] === 0x47;
  const isJpg = mime === 'image/jpeg' && buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF;
  if (!isPng && !isJpg) throw Object.assign(Error('Captured artwork header does not match its image type.'), { status: 400 });
  return { buffer, mime, extension: isPng ? 'png' : 'jpg' };
}

function validateHeavensSelection(input = {}) {
  const kind = input.heavensProduct;
  const cleanStr = (v, max = 80) => String(v || '').replace(/[<>]/g, '').trim().slice(0, max);
  const preset = CatalogSSOT.normalizePlateTheme(input.preset, CatalogSSOT.DEFAULT_PLATE_THEME);
  const skyVeil = CatalogSSOT.normalizeSkyVeil(input.skyVeil, CatalogSSOT.DEFAULT_SKY_VEIL);
  const pattern = CatalogSSOT.normalizeArtworkPattern(input.pattern, CatalogSSOT.DEFAULT_ARTWORK_PATTERN);
  const focusedConstellations = CatalogSSOT.normalizeFocusedConstellations(input.focusedConstellations);
  const rawSkyMode = String(input.skyMode || '').trim().toLowerCase();
  const skyMode = ['tonight', 'birth', 'preselected', 'custom'].includes(rawSkyMode) ? rawSkyMode : 'birth';
  const rawPrintTier = String(input.printTier || '').trim().toLowerCase();
  const printTier = ['saved', 'clean', 'spotlight', 'work'].includes(rawPrintTier) ? rawPrintTier : null;
  const timeKnown = typeof input.timeKnown === 'boolean' ? input.timeKnown : Boolean(cleanStr(input.birthTime || '', 32));
  const customName = cleanStr(input.customName || '', 40);

  if (kind === 'heavens_custom_date') {
    const country = countries.includes(input.country) ? input.country : 'US';
    return {
      heavensProduct: 'heavens_custom_date',
      supplier: 'digital',
      size: 'digital',
      sizeLabel: 'Custom Date & Birth-Sky Unlock',
      country,
      deliveryFormat: 'digital',
      paperType: 'digital',
      frameColor: null,
      retailCents: CUSTOM_DATE_UNLOCK_CENTS,
      shippingCents: 0,
      supplierCost: 0,
      sku: 'HVN-CUSTOM-DATE-UNLOCK',
      preset,
      skyVeil,
      pattern,
      focusedConstellations,
      title: cleanStr(input.title || 'Map of the Heavens · Custom Date Unlock', 90),
      subtitle: cleanStr(input.subtitle || 'Unlock any custom birth date, anniversary, or historical sky', 120),
      birthDate: cleanStr(input.birthDate || '', 32),
      birthTime: cleanStr(input.birthTime || '', 32),
      birthLocation: cleanStr(input.birthLocation || '', 80),
    };
  }

  const country = input.country || 'US';
  if (!countries.includes(country)) throw Object.assign(Error('Choose an available delivery country.'), { status: 400 });

  if (kind === 'heavens_tarot') {
    const editionId = String(input.tarotEdition || input.edition || HEAVENS_TAROT_SPECS.defaultEdition).trim().toLowerCase();
    const spec = CatalogSSOT.resolveTarotEdition(editionId);
    if (!spec) throw Object.assign(Error('Choose a valid 5×7 tarot card edition (matte-350, foil-400, or folio-3).'), { status: 400 });
    const retailCents = spec.retailCents;
    const shippingCents = country === 'US'
      ? (retailCents >= FULL_FOLIO_PHYSICAL_UNLOCK_CENTS ? 0 : spec.usShippingCents)
      : spec.intlShippingCents;
    const supplierCost = spec.cogsCents + (country === 'US' ? 0 : Math.max(0, spec.intlShippingCents - spec.usShippingCents));
    return {
      heavensProduct: 'heavens_tarot',
      supplier: 'qpmn',
      tarotEdition: spec.id,
      size: spec.dbSize,
      dbSize: spec.dbSize,
      sizeLabel: spec.label,
      cardCount: spec.cardCount,
      widthIn: spec.widthIn,
      heightIn: spec.heightIn,
      widthPx: spec.widthPx,
      heightPx: spec.heightPx,
      country,
      deliveryFormat: 'tarot',
      paperType: spec.paperType,
      finishSpec: spec.finishSpec,
      frameColor: null,
      retailCents,
      shippingCents,
      supplierCost,
      sku: spec.sku,
      supplierSku: spec.supplierSku,
      preset,
      skyVeil,
      skyMode,
      printTier,
      timeKnown,
      customName,
      pattern: CatalogSSOT.normalizeArtworkPattern(input.pattern, 'tarot-arcana'),
      focusedConstellations,
      title: cleanStr(input.title || 'Map of the Heavens · Tarot Card', 90),
      subtitle: cleanStr(input.subtitle || '', 120),
      birthDate: cleanStr(input.birthDate || '', 32),
      birthTime: cleanStr(input.birthTime || '', 32),
      birthLocation: cleanStr(input.birthLocation || '', 80),
      sunSign: HEAVENS_TEE_SPECS.signs.includes(input.sunSign) ? input.sunSign : cleanStr(input.sunSign || '', 24),
      moonSign: cleanStr(input.moonSign || '', 24),
      risingSign: cleanStr(input.risingSign || '', 24),
    };
  }

  if (kind === 'heavens_poster') {
    const size = input.size || '16x20';
    const spec = HEAVENS_POSTER_PRICES[size];
    if (!spec) throw Object.assign(Error('Choose an available Map of the Heavens print size (8x10, 12x16, 16x20, 18x24, or 24x36).'), { status: 400 });
    const deliveryFormat = input.deliveryFormat || 'print';
    const paperType = input.paperType || 'fine-art';
    const frameColor = input.frameColor || 'black';
    if (!['print', 'framed'].includes(deliveryFormat)) throw Object.assign(Error('Choose unframed print or framed heirloom finish.'), { status: 400 });
    if (!['fine-art', 'cotton', 'gold-foil'].includes(paperType)) throw Object.assign(Error('Choose fine art, cotton rag, or metallic gold foil.'), { status: 400 });
    if (paperType === 'cotton' && deliveryFormat !== 'print') throw Object.assign(Error('Cotton rag is available as an unframed art print.'), { status: 400 });
    if (paperType === 'gold-foil' && deliveryFormat === 'framed' && size !== '16x20') throw Object.assign(Error('Framed metallic gold foil is available in the signature 16×20 edition.'), { status: 400 });
    if (paperType === 'gold-foil' && !spec.goldFoil) throw Object.assign(Error('Metallic gold foil is available in 8×10, 12×16, 16×20, or 18×24 editions.'), { status: 400 });
    if (deliveryFormat === 'framed' && !spec.frameColors.includes(frameColor)) {
      throw Object.assign(Error(`Frame color "${frameColor}" is not available for ${size}. Available frame colors: ${spec.frameColors.join(', ')}.`), { status: 400 });
    }
    const retailCents = CatalogSSOT.resolvePosterRetailCents(size, deliveryFormat, paperType);
    if (!Number.isSafeInteger(retailCents)) throw Object.assign(Error('Choose an available Map of the Heavens finish for this size.'), { status: 400 });
    const p = product(size, country, deliveryFormat, frameColor, paperType);
    return {
      heavensProduct: 'heavens_poster',
      supplier: 'prodigi',
      size,
      sizeLabel: spec.label,
      country,
      deliveryFormat,
      paperType,
      frameColor,
      retailCents,
      product: p,
      preset,
      skyVeil,
      skyMode,
      printTier,
      timeKnown,
      customName,
      pattern,
      focusedConstellations,
      title: cleanStr(input.title || 'Map of the Heavens', 80),
      subtitle: cleanStr(input.subtitle || '', 120),
      birthDate: cleanStr(input.birthDate || '', 32),
      birthTime: cleanStr(input.birthTime || '', 32),
      birthLocation: cleanStr(input.birthLocation || '', 80),
      sunSign: HEAVENS_TEE_SPECS.signs.includes(input.sunSign) ? input.sunSign : cleanStr(input.sunSign || '', 24),
      moonSign: cleanStr(input.moonSign || '', 24),
      risingSign: cleanStr(input.risingSign || '', 24),
    };
  }

  if (kind === 'heavens_tee') {
    const rawBlank = String(input.blankId || 'CC-1717').trim().toUpperCase();
    const blankKey = rawBlank === 'CC-1717'
      ? 'CC-1717'
      : (rawBlank === 'SHAKA-SHMHSS' || rawBlank === 'SHAKA-WEAR-SHMHSS')
        ? 'SHAKA-SHMHSS'
        : null;
    if (!blankKey) throw Object.assign(Error('Choose a valid heavyweight tee blank (CC-1717).'), { status: 400 });
    const blank = HEAVENS_TEE_SPECS.blanks[blankKey];
    const teeTrack = input.teeTrack === 'track_a' ? 'track_a' : 'track_b';
    const shirtSize = String(input.shirtSize || input.size || 'L').toUpperCase();
    if (!HEAVENS_TEE_SPECS.sizes.includes(shirtSize)) throw Object.assign(Error('Choose a valid heavyweight tee size (S, M, L, XL, or 2XL).'), { status: 400 });
    const rawColorKey = String(input.shirtColor || blank.colorways[0] || 'pepper').trim().toLowerCase();
    const swatch = CatalogSSOT.TEE_COLOR_SWATCHES[rawColorKey];
    if (!swatch || !blank.colorways.includes(swatch.id)) {
      throw Object.assign(Error(`Choose an available garment colorway for ${blank.name} (${blank.colorways.join(', ')}).`), { status: 400 });
    }
    const canonicalColor = swatch.id;
    const shirtColorName = swatch.label;
    const rawInk = String(input.inkColor || '').trim().toLowerCase();
    if (rawInk && !['gold', 'white', 'black'].includes(rawInk)) {
      throw Object.assign(Error('Choose a valid ink color (gold, white, or black).'), { status: 400 });
    }
    const inkColor = rawInk || (swatch.inkPolarity === 'light' ? 'black' : 'gold');
    const sunSign = HEAVENS_TEE_SPECS.signs.includes(input.sunSign) ? input.sunSign : 'Gemini';
    const baseRetail = blank.retailCents;
    const retailCents = baseRetail + (shirtSize === '2XL' ? blank.xxlSurcharge : 0);
    const shippingCents = country === 'US'
      ? (retailCents >= FULL_FOLIO_PHYSICAL_UNLOCK_CENTS ? blank.usShippingCents : HEAVENS_TEE_SPECS.sub49UsShippingCents)
      : blank.intlShippingCents;
    const supplierCost = blank.cogsCents + (shirtSize === '2XL' ? 250 : 0) + (country === 'US' ? 0 : 900);
    const signCode = HEAVENS_TEE_SPECS.signCodes[sunSign] || sunSign.slice(0, 3).toUpperCase();
    return {
      heavensProduct: 'heavens_tee',
      supplier: 'printify',
      teeTrack,
      blankId: blankKey,
      blankName: blank.name,
      size: shirtSize,
      sizeLabel: `${shirtSize} · ${shirtColorName}`,
      shirtColor: canonicalColor,
      shirtColorName,
      inkColor,
      sunSign,
      frontLockup: '4×4 Arcane Magic Square',
      country,
      deliveryFormat: 'apparel',
      paperType: 'heavyweight-cotton',
      frameColor: null,
      retailCents,
      shippingCents,
      supplierCost,
      sku: teeTrack === 'track_a' ? `${blank.skuPrefix}-${signCode}-${shirtSize}` : `${blank.customSkuPrefix}-${signCode}-${shirtSize}`,
      preset,
      skyVeil,
      skyMode,
      printTier,
      timeKnown,
      customName,
      pattern: CatalogSSOT.normalizeArtworkPattern(input.pattern, 'magic-square'),
      focusedConstellations,
      title: cleanStr(input.title || `${sunSign} Birth Sky · Heavyweight Tee`, 90),
      subtitle: cleanStr(input.subtitle || '', 120),
      birthDate: cleanStr(input.birthDate || '', 32),
      birthTime: cleanStr(input.birthTime || '', 32),
      birthLocation: cleanStr(input.birthLocation || '', 80),
      moonSign: cleanStr(input.moonSign || '', 24),
      risingSign: cleanStr(input.risingSign || '', 24),
    };
  }

  throw Object.assign(Error('Choose a valid Map of the Heavens product.'), { status: 400 });
}

function environment(env = process.env) {
  const mode = env.PRINTS_MODE || 'disabled';
  if (!['sandbox', 'live'].includes(mode)) throw Object.assign(Error('Print ordering opens soon. Save your design in the meantime.'), { status: 503 });
  for (const key of ['PRODIGI_API_KEY', 'STRIPE_SECRET_KEY', 'PRINTS_STRIPE_WEBHOOK_SECRET', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'PRINTS_ORIGIN']) if (!env[key]) throw Object.assign(Error('Print ordering is being connected. Your artwork can still be saved.'), { status: 503 });
  if ((mode === 'live') !== env.STRIPE_SECRET_KEY.startsWith('sk_live_')) throw Error('Print payment environment does not match fulfillment environment.');
  const origin = new URL(env.PRINTS_ORIGIN).origin;
  if (mode === 'live' && !origin.startsWith('https://')) throw Error('Live printing requires HTTPS.');
  return { mode, origin, base: mode === 'live' ? 'https://api.prodigi.com/v4.0' : 'https://api.sandbox.prodigi.com/v4.0' };
}
function product(size, country, format='print', frameColor='brown', paperType='fine-art') { if (!Object.hasOwn(catalog, size) || !countries.includes(country)) throw Object.assign(Error('Choose an available print size and delivery country.'), { status: 400 }); if(!['print','digital','framed','canvas'].includes(format)||!['brown','black','white','natural','gold'].includes(frameColor))throw Object.assign(Error('Choose an available print finish.'),{status:400});if(!['fine-art','cotton','gold-foil'].includes(paperType)||paperType==='cotton'&&format!=='print')throw Object.assign(Error('Cotton rag is available as an unframed art print.'),{status:400});if(paperType==='gold-foil'&&(!['print','framed'].includes(format)||(format==='framed'&&size!=='16x20')||(format==='print'&&!['8x10','12x16','16x20','18x24'].includes(size))))throw Object.assign(Error('Metallic gold foil is available in 8×10, 12×16, 16×20, or 18×24 prints and 16×20 framed editions.'),{status:400});const skuSize=catalog[size].skuSize||size.toUpperCase();const sku=format==='digital'?'DIGITAL-PNG':format==='canvas'?'GLOBAL-CAN-'+skuSize:paperType==='gold-foil'?(format==='framed'?'FRA-CLA-FOIL-GOL-'+skuSize:'ART-FOIL-GOL-'+skuSize):format==='framed'?'GLOBAL-CFP-'+skuSize:paperType==='cotton'?'GLOBAL-HPR-'+skuSize:catalog[size].sku;const selected={...catalog[size],sku,attributes:format==='framed'?{color:frameColor}:format==='canvas'?{wrap:'ImageWrap'}:{},...(format==='canvas'?{mime:'image/jpeg',extension:'jpg'}:{})}; if(format!=='digital'){const area=require('./supplier-products.cjs').printArea(selected.sku,country,selected.attributes);selected.printArea=area;if(format!=='canvas'){selected.width=area.width;selected.height=area.height;}}return selected; }
function quotePrice(quote, env = process.env) {
  const items = quote?.costSummary?.items, shipping = quote?.costSummary?.shipping;
  if (items?.currency !== 'USD' || shipping?.currency !== 'USD') throw Error('The print supplier did not return a USD quote.');
  const cost = Number(items.amount), delivery = Number(shipping.amount), multiplier = Number(env.PRINTS_MARKUP || 2.5);
  if (![cost, delivery, multiplier].every(Number.isFinite) || cost <= 0 || delivery < 0 || multiplier < 1 || multiplier > 10) throw Error('The print quote could not be validated.');
  const item = Math.ceil(cost * multiplier) * 100, shippingCents = Math.ceil(delivery * 100);
  return { item, shipping: shippingCents, total: item + shippingCents, supplierCost: Math.ceil((cost + delivery) * 100) };
}
function timingSafeCodeMatch(supplied, expected) {
  if (typeof supplied !== 'string' || typeof expected !== 'string') return false;
  const a = Buffer.from(supplied, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || b.length < 10) return false;
  return crypto.timingSafeEqual(a, b);
}
// Discounts are calculated on the server, before tax; supplier funding is unchanged.
function applyCoupon(price, value, { allowPercentCoupons = true, allowHeavensCoupons = false, verifiedHeavensCoupon = null, atCostCode = null, noStackMessage } = {}) {
  if (value == null || value === '') return price;
  if (typeof value !== 'string' || value.length > 64) throw Object.assign(Error('Enter a valid coupon code.'), { status: 400 });
  const code = value.trim().toUpperCase();
  if (!code) return price;
  const configuredAtCost = typeof atCostCode === 'string' ? atCostCode.trim().toUpperCase() : '';
  if (configuredAtCost && configuredAtCost !== 'BESTPARENTS' && timingSafeCodeMatch(code, configuredAtCost)) {
    if (!Number.isSafeInteger(price.supplierCost) || price.supplierCost <= 0) throw Object.assign(Error('At-cost pricing is available for physical prints only.'), { status: 400 });
    if (price.supplierCost <= price.shipping || price.supplierCost > price.total) throw Error('This print is currently unavailable at this price and destination.');
    return { ...price, item: price.supplierCost - price.shipping, total: price.supplierCost, discount: price.total - price.supplierCost, coupon: code, atCost: true };
  }
  if (code === 'FOLIO10') {
    if (!allowHeavensCoupons) throw Object.assign(Error('FOLIO10 is valid for Map of the Heavens orders only.'), { status: 400 });
    if (verifiedHeavensCoupon !== 'FOLIO10') throw Object.assign(Error('Sign in to your Map of the Heavens account to apply FOLIO10.'), { status: 401, code: 'AUTH_REQUIRED' });
  }
  if (code === 'ORACLE15') {
    if (!allowHeavensCoupons) throw Object.assign(Error('ORACLE15 is valid for Map of the Heavens orders only.'), { status: 400 });
    if (verifiedHeavensCoupon !== 'ORACLE15') throw Object.assign(Error('Sign in to your Map of the Heavens account to apply ORACLE15.'), { status: 401, code: 'AUTH_REQUIRED' });
  }
  const percent = code === 'MAHALO20'
    ? 20
    : code === 'AQUAADVENTURE'
      ? 25
      : (code === 'ORACLE15' && allowHeavensCoupons)
        ? 15
        : (code === 'FOLIO10' && allowHeavensCoupons)
          ? 10
          : 0;
  if (!percent) throw Object.assign(Error('That coupon code is not valid.'), { status: 400 });
  if (!allowPercentCoupons) {
    throw Object.assign(Error(noStackMessage || 'Promo codes cannot be combined with Free 3-Day Express Shipping on US unframed Studio prints.'), { status: 400, code: 'COUPON_NO_STACK' });
  }
  const discount = Math.round(price.item * percent / 100);
  return { ...price, item: price.item - discount, total: price.total - discount, discount, coupon: code };
}
function hash(value) { return crypto.createHash('sha256').update(value).digest('hex'); }
// Pad supplier_budget above country-level /quotes to cover US state sales tax
// (~4.5%-10.5%) and Hawaii Express surcharges while keeping supplier_budget <= total.
function supplierBudgetFor(price) {
  const base = price?.supplierCost;
  if (!Number.isSafeInteger(base) || base <= 0) return base;
  const buffer = Math.max(800, Math.ceil(base * 0.15));
  return Math.min(price.total, base + buffer);
}
function recipient(session) {
  const shipping = session.collected_information?.shipping_details || session.shipping_details, a = shipping?.address;
  if (!shipping?.name || !a?.line1 || !a?.city || !a?.country || !a?.postal_code) throw Error('The paid order is missing a complete delivery address.');
  return { name: shipping.name, email: session.customer_details?.email, address: { line1: a.line1, ...(a.line2?.trim() ? { line2: a.line2.trim() } : {}), postalOrZipCode: a.postal_code, countryCode: a.country, townOrCity: a.city, ...(a.state?.trim() ? { stateOrCounty: a.state.trim() } : {}) } };
}
function shippingMethodFor(country, deliveryFormat = 'print', env = process.env) {
  const format = deliveryFormat || 'print';
  if (country === 'US' && format === 'print') {
    const configured = String(env.PRINTS_US_UNFRAMED_SHIPPING_METHOD || 'Express').trim();
    return configured || 'Express';
  }
  return 'Standard';
}
function fulfillmentPayload(order, session, assetUrl, env = process.env) {
  if (session.payment_status !== 'paid' || session.metadata?.print_order_id !== order.id || session.id !== order.stripe_session_id || session.currency !== 'usd' || session.amount_subtotal !== order.total) throw Error('Payment does not match this print order.');
  const delivery = recipient(session); if (delivery.address.countryCode !== order.country) throw Error('Delivery country does not match the print quote.');
  if (order.design.heavensProduct === 'heavens_tarot') {
    return Qpmn.buildHeavensTarotFulfillmentJob(order, session, assetUrl);
  }
  if (order.design.heavensProduct === 'heavens_tee') {
    return {
      provider: 'printify',
      shopId: env.PRINTIFY_SHOP_ID || CatalogSSOT.PRINTIFY_STORE_ID,
      merchantReference: `pathfindr:${order.id}`,
      idempotencyKey: order.id,
      shippingMethod: order.country === 'US' ? 'MTO Standard' : 'International MTO',
      recipient: delivery,
      items: [{
        merchantReference: order.id,
        sku: order.sku,
        copies: 1,
        blankId: order.design.blankId,
        size: order.size,
        color: order.design.shirtColor,
        frontLockup: order.design.frontLockup,
        assets: [{ printArea: 'back', url: assetUrl }],
      }],
      metadata: { channel: 'pathfindr_heavens', designHash: order.design_hash },
    };
  }
  const deliveryFormat = order.design.deliveryFormat || 'print';
  const shippingMethod = shippingMethodFor(order.country, deliveryFormat, env);
  return { merchantReference: `pathfindr:${order.id}`, idempotencyKey: order.id, shippingMethod, recipient: delivery, items: [{ merchantReference: order.id, sku: order.sku, copies: 1, sizing: 'fillPrintArea', attributes: product(order.size,order.country,deliveryFormat,order.design.frameColor||'brown',order.design.paperType||'fine-art').attributes, assets: [{ printArea: 'default', url: assetUrl }] }], metadata: { channel: 'pathfindr', designHash: order.design_hash } };
}
function createService({ env = process.env, fetcher = fetch, db, heavensDb = null, stripe, rasterize, loadMap, authorizeFunding, sendReceipt, sendReview, sendShipping } = {}) {
  const settings = environment(env);
  const reviewRequired = settings.mode === 'live' || env.PRINTS_REQUIRE_REVIEW === 'true';
  const configuredAtCostCode = String(env.PRINTS_AT_COST_COUPON_CODE || '').trim().toUpperCase();
  let cachedHeavensDb = heavensDb || null;
  function getHeavensDb() {
    if (cachedHeavensDb) return cachedHeavensDb;
    const url = env.HEAVENS_SUPABASE_URL;
    const key = env.HEAVENS_SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) return null;
    const { createClient } = require('@supabase/supabase-js');
    cachedHeavensDb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    return cachedHeavensDb;
  }
  async function resolveHeavensMemberCoupon(rawCoupon, { authHeader = '', mode = 'quote', orderId = null } = {}) {
    if (rawCoupon == null || rawCoupon === '') return { verifiedCoupon: null, userId: null, reserved: false };
    if (typeof rawCoupon !== 'string' || rawCoupon.length > 64) throw Object.assign(Error('Enter a valid coupon code.'), { status: 400 });
    const code = rawCoupon.trim().toUpperCase();
    if (code !== 'FOLIO10' && code !== 'ORACLE15') return { verifiedCoupon: null, userId: null, reserved: false };

    const token = String(authHeader || '').replace(/^Bearer\s+/i, '').trim();
    if (!token) {
      throw Object.assign(Error(`Sign in to your Map of the Heavens account to apply ${code}.`), { status: 401, code: 'AUTH_REQUIRED' });
    }
    const hDb = getHeavensDb();
    if (!hDb) {
      throw Object.assign(Error('Map of the Heavens member verification is temporarily unavailable.'), { status: 503, code: 'HEAVENS_AUTH_UNAVAILABLE' });
    }
    const { data: userData, error: userErr } = await hDb.auth.getUser(token);
    if (userErr || !userData?.user?.id) {
      throw Object.assign(Error('Invalid or expired Map of the Heavens session. Please sign in again.'), { status: 401, code: 'INVALID_TOKEN' });
    }
    const user = userData.user;
    const { data: profile, error: profileErr } = await hDb
      .from('users')
      .select('id, email, has_purchased, heavens_full_folio, heavens_daily_oracle_expires_at')
      .eq('id', user.id)
      .maybeSingle();
    if (profileErr) {
      throw Object.assign(Error('Unable to verify Map of the Heavens membership right now.'), { status: 503, code: 'ENTITLEMENT_CHECK_UNAVAILABLE' });
    }
    const oracleExp = profile?.heavens_daily_oracle_expires_at ? Date.parse(profile.heavens_daily_oracle_expires_at) : NaN;
    const hasDailyOracle = Number.isFinite(oracleExp) && oracleExp > Date.now();
    const hasFullFolio = Boolean(hasDailyOracle || profile?.heavens_full_folio || profile?.has_purchased);

    if (code === 'ORACLE15' && !hasDailyOracle) {
      throw Object.assign(Error('ORACLE15 requires an active Daily Oracle membership.'), { status: 403, code: 'ENTITLEMENT_REQUIRED' });
    }
    if (code === 'FOLIO10' && !hasFullFolio) {
      throw Object.assign(Error('FOLIO10 requires an active Early Access / Full Folio membership.'), { status: 403, code: 'ENTITLEMENT_REQUIRED' });
    }

    // Both FOLIO10 (10% lifetime for Early Access / Full Folio) and ORACLE15 (15% lifetime for Daily Oracle)
    // are reusable lifetime member perks gated strictly by verified server tier ownership.
    const couponSpec = CatalogSSOT.COUPONS[code];
    let reserved = false;
    if (couponSpec?.singleUse) {
      if (mode === 'checkout') {
        if (typeof hDb.rpc === 'function') {
          const { data: resv, error: resvErr } = await hDb.rpc('reserve_heavens_coupon', {
            p_user_id: user.id,
            p_coupon_code: code,
            p_order_id: orderId || '',
            p_ttl_minutes: 35,
          });
          if (resvErr) {
            throw Object.assign(Error(`Unable to verify ${code} redemption status right now.`), { status: 503, code: 'COUPON_CHECK_UNAVAILABLE' });
          }
          if (!resv?.allowed) {
            if (resv?.reason === 'reserved') {
              throw Object.assign(Error(`${code} is already reserved on an open checkout. Complete or wait for that checkout to expire.`), { status: 409, code: 'COUPON_RESERVED' });
            }
            throw Object.assign(Error(`${code} has already been redeemed on this account.`), { status: 403, code: 'COUPON_ALREADY_REDEEMED' });
          }
          reserved = true;
        }
      } else {
        const { data: existing, error: exErr } = await hDb
          .from('coupon_redemptions')
          .select('status, redeemed_at')
          .eq('user_id', user.id)
          .eq('coupon_code', code)
          .maybeSingle();
        if (exErr) {
          throw Object.assign(Error(`Unable to verify ${code} redemption status right now.`), { status: 503, code: 'COUPON_CHECK_UNAVAILABLE' });
        }
        if (existing?.status === 'redeemed') {
          throw Object.assign(Error(`${code} has already been redeemed on this account.`), { status: 403, code: 'COUPON_ALREADY_REDEEMED' });
        }
      }
    }
    return { verifiedCoupon: code, userId: user.id, email: user.email || profile?.email || null, reserved };
  }
  async function releaseHeavensCouponReservation({ userId, code, orderId }) {
    if (!userId || code !== 'FOLIO10') return;
    const hDb = getHeavensDb();
    if (!hDb) return;
    try {
      if (typeof hDb.rpc === 'function') {
        await hDb.rpc('release_heavens_coupon', { p_user_id: userId, p_coupon_code: code, p_order_id: orderId || '' });
      } else {
        await hDb.from('coupon_redemptions').update({ status: 'released' }).eq('user_id', userId).eq('coupon_code', code).eq('order_id', orderId).eq('status', 'reserved');
      }
    } catch {}
  }
  async function resolveOptionalHeavensUserId(authHeader) {
    const token = String(authHeader || '').replace(/^Bearer\s+/i, '').trim();
    if (!token) return null;
    const hDb = getHeavensDb();
    if (!hDb) return null;
    try {
      const { data, error } = await hDb.auth.getUser(token);
      if (error || !data?.user?.id) return null;
      return data.user.id;
    } catch {
      return null;
    }
  }
  async function resolveOptionalHeavensMember(authHeader) {
    const token = String(authHeader || '').replace(/^Bearer\s+/i, '').trim();
    if (!token) return null;
    const hDb = getHeavensDb();
    if (!hDb) return null;
    try {
      const { data: userData, error: userErr } = await hDb.auth.getUser(token);
      if (userErr || !userData?.user?.id) return null;
      const user = userData.user;
      const { data: profile, error: profileErr } = await hDb
        .from('users')
        .select('id, email, has_purchased, heavens_full_folio, heavens_daily_oracle_expires_at')
        .eq('id', user.id)
        .maybeSingle();
      if (profileErr) return { userId: user.id, email: user.email || null, hasFullFolio: false, hasDailyOracle: false };
      const oracleExp = profile?.heavens_daily_oracle_expires_at ? Date.parse(profile.heavens_daily_oracle_expires_at) : NaN;
      const hasDailyOracle = Number.isFinite(oracleExp) && oracleExp > Date.now();
      const hasFullFolio = Boolean(hasDailyOracle || profile?.heavens_full_folio || profile?.has_purchased);
      return {
        userId: user.id,
        email: user.email || profile?.email || null,
        hasFullFolio,
        hasDailyOracle,
      };
    } catch {
      return null;
    }
  }
  function signCustomDateUnlockToken({ unlockId, sessionId = null, userId = null, source = 'stripe_checkout', paidAt = new Date().toISOString() }) {
    const nowSec = Math.floor(Date.now() / 1000);
    const payload = {
      v: 1,
      scope: 'heavens_custom_date',
      unlockId: String(unlockId || crypto.randomUUID()),
      sessionId: sessionId ? String(sessionId) : null,
      userId: userId ? String(userId) : null,
      source: String(source || 'stripe_checkout'),
      paidAt: String(paidAt || new Date().toISOString()),
      iat: nowSec,
      exp: nowSec + 60 * 60 * 24 * 365,
    };
    const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = crypto
      .createHmac('sha256', env.PRINTS_STRIPE_WEBHOOK_SECRET)
      .update('heavens_custom_date:' + payloadB64)
      .digest('base64url');
    return `pfdu1.${payloadB64}.${sig}`;
  }
  function verifySignedCustomDateUnlockToken(rawToken) {
    if (typeof rawToken !== 'string') return null;
    const trimmed = rawToken.trim();
    if (!trimmed.startsWith('pfdu1.') || trimmed.length > 2048) return null;
    const parts = trimmed.split('.');
    if (parts.length !== 3) return null;
    const [, payloadB64, sig] = parts;
    if (!payloadB64 || !sig || !/^[A-Za-z0-9_-]+$/.test(payloadB64) || !/^[A-Za-z0-9_-]+$/.test(sig)) return null;
    const expectedSig = crypto
      .createHmac('sha256', env.PRINTS_STRIPE_WEBHOOK_SECRET)
      .update('heavens_custom_date:' + payloadB64)
      .digest('base64url');
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    try {
      const claims = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
      if (!claims || claims.v !== 1 || claims.scope !== 'heavens_custom_date') return null;
      if (!Number.isFinite(claims.exp) || claims.exp <= Math.floor(Date.now() / 1000)) return null;
      return claims;
    } catch {
      return null;
    }
  }
  async function grantPhysicalOrderFullFolioUnlock({ order, session }) {
    if (!order?.design?.heavensProduct) return { skipped: true };
    const eligible = session?.metadata?.unlocks_full_folio === 'true' || Number(order.total) >= FULL_FOLIO_PHYSICAL_UNLOCK_CENTS;
    if (!eligible) return { skipped: true };
    const hDb = getHeavensDb();
    if (!hDb) return { skipped: true, reason: 'heavens_db_unconfigured' };

    const buyerEmail = String(session?.customer_details?.email || session?.customer_email || '').trim().toLowerCase() || null;
    let userId = session?.metadata?.heavens_user_id || order.design?.heavensUserId || null;
    if (userId) {
      const { data: u } = await hDb.from('users').select('id').eq('id', userId).maybeSingle();
      if (!u?.id) userId = null;
    }
    if (!userId && buyerEmail) {
      const { data: u } = await hDb.from('users').select('id').eq('email', buyerEmail).maybeSingle();
      if (u?.id) userId = u.id;
    }

    const nowIso = new Date().toISOString();
    const txRow = {
      user_id: userId,
      email: buyerEmail,
      stripe_customer_id: typeof session?.customer === 'string' ? session.customer : null,
      stripe_session_id: session.id,
      print_order_id: order.id,
      amount: Number.isFinite(Number(session?.amount_total)) ? Number(session.amount_total) : order.total,
      currency: String(session?.currency || 'usd').toLowerCase(),
      status: 'completed',
      product_id: order.design.heavensProduct,
      metadata: {
        source: 'physical_order_unlock',
        print_order_id: order.id,
        unlocks_full_folio: 'true',
        order_total_cents: order.total,
      },
    };
    const txRes = await hDb.from('transactions').upsert(txRow, { onConflict: 'stripe_session_id' });
    if (txRes?.error) {
      console.error('Failed to record $49+ physical Full Folio unlock transaction:', txRes.error.message);
      return { granted: false, error: txRes.error.message };
    }
    if (userId) {
      const userRes = await hDb
        .from('users')
        .update({ has_purchased: true, purchase_date: nowIso, heavens_full_folio: true })
        .eq('id', userId);
      if (userRes?.error) {
        console.error('Failed to grant heavens_full_folio on physical order:', userRes.error.message);
        return { granted: false, error: userRes.error.message };
      }
      return { granted: true, userId };
    }
    return { granted: false, pendingSignupLink: Boolean(buyerEmail), email: buyerEmail };
  }
  async function markHeavensCouponRedeemed({ userId, code, orderId, stripeSessionId }) {
    if (!userId || !CatalogSSOT.COUPONS[code]?.singleUse) return;
    const hDb = getHeavensDb();
    if (!hDb) return;
    if (typeof hDb.rpc === 'function') {
      const { error } = await hDb.rpc('redeem_heavens_coupon', {
        p_user_id: userId,
        p_coupon_code: code,
        p_order_id: orderId || '',
        p_stripe_session_id: stripeSessionId || '',
      });
      if (error) console.error('Failed to record FOLIO10 redemption:', error.message);
    } else {
      await hDb.from('coupon_redemptions').upsert(
        { user_id: userId, coupon_code: code, order_id: orderId || null, stripe_session_id: stripeSessionId || null, status: 'redeemed', redeemed_at: new Date().toISOString() },
        { onConflict: 'user_id,coupon_code' }
      );
    }
  }
  function controlKey(kind, order) { return crypto.createHmac('sha256',env.PRINTS_STRIPE_WEBHOOK_SECRET).update(kind+':'+order.id+':'+order.design_hash).digest('hex'); }
  function validKey(kind,order,key) { const expected=controlKey(kind,order);return typeof key==='string'&&/^[a-f0-9]{64}$/.test(key)&&crypto.timingSafeEqual(Buffer.from(expected),Buffer.from(key)); }
  async function notifyOnce(session,key,send) {
    const current=await stripe.checkout.sessions.retrieve(session.id);
    if(current.metadata?.[key])return;
    await send();
    await stripe.checkout.sessions.update(session.id,{metadata:{[key]:new Date().toISOString()}});
  }

  function attributionMeta(input) {
    const out = {};
    for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content']) {
      if (typeof input.attribution?.[k] === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(input.attribution[k])) out[k] = input.attribution[k];
    }
    if (typeof input.attribution?.fbp === 'string' && /^[a-zA-Z0-9_.-]{1,120}$/.test(input.attribution.fbp)) out.meta_fbp = input.attribution.fbp;
    if (typeof input.attribution?.fbc === 'string' && /^[a-zA-Z0-9_.-]{1,200}$/.test(input.attribution.fbc)) out.meta_fbc = input.attribution.fbc;
    if (typeof input.attribution?.pf_sid === 'string' && /^[a-zA-Z0-9_.:-]{4,96}$/.test(input.attribution.pf_sid)) out.pf_sid = input.attribution.pf_sid;
    if (typeof input.attribution?.pf_vid === 'string' && /^[a-zA-Z0-9_.:-]{4,96}$/.test(input.attribution.pf_vid)) out.pf_vid = input.attribution.pf_vid;
    if (typeof input.attribution?.channel === 'string' && /^[a-z0-9_-]{2,40}$/.test(input.attribution.channel)) out.pf_channel = input.attribution.channel;
    if (input.attribution?.adsConsent === true) out.pf_ads_consent = 'true';
    return out;
  }
  async function logServerTelemetry(payload) {
    try {
      await Tracking.recordServerEvent(payload, { env, fetcher });
    } catch (e) {
      console.error('Server commerce telemetry failed (non-blocking):', e.message);
    }
  }
  function orderContentId(order) {
    if (order.design.heavensProduct === 'heavens_tarot') return `heavens_tarot_${order.design.tarotEdition || order.size}`;
    if (order.design.heavensProduct) return `${order.design.heavensProduct}_${order.size}`;
    return order.design.studioEdition ? `${order.design.city}_${order.design.studioEdition}` : `${order.design.city}_${order.design.memoryLayout ? 'atlas' : 'map'}`;
  }
  async function sendMetaCapiPurchase(order, session) {
    if (settings.mode !== 'live' || !env.META_CAPI_ACCESS_TOKEN) return;
    if (session.metadata?.pf_ads_consent !== 'true') return;
    const pixelId = env.META_PIXEL_ID || '2536987270098224';
    const amountTotal = Number(session.amount_total);
    if (!Number.isSafeInteger(amountTotal) || amountTotal <= 0 || session.currency !== 'usd') return;
    const eventId = 'print_' + hash(order.stripe_session_id || session.id).slice(0, 32);
    const email = session.customer_details?.email?.trim().toLowerCase();
    const zip = (session.collected_information?.shipping_details?.address?.postal_code || session.shipping_details?.address?.postal_code || '').trim().toLowerCase().replace(/\s+/g, '');
    const country = (session.collected_information?.shipping_details?.address?.country || session.shipping_details?.address?.country || order.country || '').trim().toLowerCase();
    const user_data = {
      ...(email ? { em: [hash(email)] } : {}),
      ...(zip ? { zp: [hash(zip)] } : {}),
      ...(country ? { country: [hash(country)] } : {}),
      ...(session.metadata?.meta_fbp ? { fbp: session.metadata.meta_fbp } : {}),
      ...(session.metadata?.meta_fbc ? { fbc: session.metadata.meta_fbc } : {}),
    };
    const body = {
      data: [{
        event_name: 'Purchase',
        event_time: Math.floor(Date.now() / 1000),
        event_id: eventId,
        action_source: 'website',
        event_source_url: `${settings.origin}/prints/receipt`,
        user_data,
        custom_data: {
          value: amountTotal / 100,
          currency: 'USD',
          content_ids: [orderContentId(order)],
          content_type: 'product',
          order_id: order.id,
        },
      }],
    };
    const res = await fetcher(`https://graph.facebook.com/v21.0/${encodeURIComponent(pixelId)}/events?access_token=${encodeURIComponent(env.META_CAPI_ACCESS_TOKEN)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw Error(`Meta CAPI HTTP ${res.status}`);
  }

  function assertAvailable(city, { studioEdition = false } = {}) {
    const raw = studioEdition ? (env.PRINTS_LIVE_STUDIO_CITIES || 'maui,hawaii,oahu,kauai') : (env.PRINTS_LIVE_CITIES || 'maui');
    const enabled = raw.split(',').map(s => s.trim()).filter(Boolean);
    if (settings.mode === 'live' && !enabled.includes(city)) throw Object.assign(Error('Ordering for this location is not open yet. Maui is our first release.'), { status: 503 });
  }
  function assertHeavensAvailable() {
    if (settings.mode === 'live' && env.PRINTS_ALLOW_LIVE_ORDERS !== 'true') {
      throw Object.assign(Error('Map of the Heavens physical ordering opens after final verification.'), { status: 503 });
    }
  }
  async function heavensQuote(input = {}, ctx = {}) {
    const sel = validateHeavensSelection(input);
    if (sel.heavensProduct === 'heavens_custom_date') {
      const member = ctx.authHeader ? await resolveOptionalHeavensMember(ctx.authHeader) : null;
      const freeForMember = Boolean(member?.hasFullFolio || member?.hasDailyOracle);
      const itemCents = freeForMember ? 0 : CUSTOM_DATE_UNLOCK_CENTS;
      return {
        item: itemCents,
        shipping: 0,
        total: itemCents,
        supplierCost: 0,
        shippingMethod: 'Digital',
        sandbox: settings.mode === 'sandbox',
        sku: sel.sku,
        supplier: 'digital',
        sizeLabel: sel.sizeLabel,
        unlocksFullFolio: false,
        freeForMember,
        ...(freeForMember ? { unlocked: true } : {}),
      };
    }
    const couponCheck = await resolveHeavensMemberCoupon(input.coupon, {
      authHeader: ctx.authHeader || '',
      mode: ctx.mode || 'quote',
      orderId: ctx.orderId || null,
    });
    if (ctx._couponMeta && typeof ctx._couponMeta === 'object') {
      Object.assign(ctx._couponMeta, couponCheck);
    }
    const couponOpts = {
      allowHeavensCoupons: true,
      verifiedHeavensCoupon: couponCheck.verifiedCoupon,
      atCostCode: configuredAtCostCode,
    };
    if (sel.heavensProduct === 'heavens_tarot') {
      const price = {
        item: sel.retailCents,
        shipping: sel.shippingCents,
        total: sel.retailCents + sel.shippingCents,
        supplierCost: sel.supplierCost,
        shippingMethod: sel.country === 'US' ? 'US Standard Tarot Parcel' : 'International Tarot Parcel',
        sandbox: settings.mode === 'sandbox',
      };
      const final = applyCoupon(price, input.coupon, couponOpts);
      if (final.total < price.supplierCost || (final.total === price.supplierCost && !final.atCost)) {
        throw Object.assign(Error('This tarot card edition is currently unavailable at this price and destination.'), { status: 400, code: 'PRICE_BELOW_COST' });
      }
      return {
        ...final,
        sku: sel.sku,
        supplierSku: sel.supplierSku,
        supplier: 'qpmn',
        tarotEdition: sel.tarotEdition,
        sizeLabel: sel.sizeLabel,
        unlocksFullFolio: final.item >= FULL_FOLIO_PHYSICAL_UNLOCK_CENTS,
      };
    }
    if (sel.heavensProduct === 'heavens_tee') {
      const blankSpec = CatalogSSOT.resolveTeeBlank(sel.blankId);
      if (blankSpec && !blankSpec.availableForCheckout && env.PRINTS_ALLOW_SHAKA_ORDERS !== 'true') {
        throw Object.assign(Error('Shaka Wear 7.5 oz blank is temporarily unavailable for automated fulfillment. Please choose Comfort Colors 1717.'), { status: 503 });
      }
      const price = {
        item: sel.retailCents,
        shipping: sel.shippingCents,
        total: sel.retailCents + sel.shippingCents,
        supplierCost: sel.supplierCost,
        shippingMethod: sel.country === 'US' ? 'MTO Standard (3-7 Days)' : 'International MTO',
        sandbox: settings.mode === 'sandbox',
      };
      const final = applyCoupon(price, input.coupon, couponOpts);
      if (final.total < price.supplierCost || (final.total === price.supplierCost && !final.atCost)) {
        throw Object.assign(Error('This garment is currently unavailable at this price and destination.'), { status: 400, code: 'PRICE_BELOW_COST' });
      }
      return {
        ...final,
        sku: sel.sku,
        supplier: 'printify',
        sizeLabel: sel.sizeLabel,
        inkColor: sel.inkColor,
        unlocksFullFolio: final.item >= FULL_FOLIO_PHYSICAL_UNLOCK_CENTS,
      };
    }
    if (sel.paperType === 'gold-foil' && !CatalogSSOT.HEAVENS_POSTER.goldFoilEnabled && env.PRINTS_ALLOW_GOLD_FOIL !== 'true') {
      throw Object.assign(Error('Metallic Gold Foil wall plates are temporarily unavailable pending sample verification.'), { status: 503 });
    }
    const p = sel.product;
    // Sub-$49 US heavens posters (e.g. 8x10 at $29 + $6.95 shipping) use Prodigi Standard shipping so pricing & promo codes stay profitable.
    const shippingMethod = (sel.country === 'US' && sel.deliveryFormat === 'print' && sel.retailCents < FULL_FOLIO_PHYSICAL_UNLOCK_CENTS)
      ? 'Standard'
      : shippingMethodFor(sel.country, sel.deliveryFormat, env);
    const result = await prodigi('/quotes', {
      shippingMethod,
      destinationCountryCode: sel.country,
      currencyCode: 'USD',
      items: [{ sku: p.sku, copies: 1, attributes: p.attributes, assets: [{ printArea: 'default' }] }],
    });
    const match = result.quotes?.find(q => q.shipmentMethod?.toLowerCase() === shippingMethod.toLowerCase());
    if (!match) throw Error('This celestial plate is currently unavailable for the selected destination.');
    const price = quotePrice(match, env);
    if (sel.deliveryFormat === 'framed') {
      price.item = Math.max(price.item, sel.retailCents);
      if (sel.country === 'US' && price.item >= FULL_FOLIO_PHYSICAL_UNLOCK_CENTS) price.shipping = 0;
    } else {
      price.item = sel.retailCents;
      if (sel.country === 'US') {
        price.shipping = price.item >= FULL_FOLIO_PHYSICAL_UNLOCK_CENTS ? 0 : HEAVENS_TEE_SPECS.sub49UsShippingCents;
      }
    }
    price.total = price.item + price.shipping;
    const final = applyCoupon({ ...price, shippingMethod, sandbox: settings.mode === 'sandbox' }, input.coupon, couponOpts);
    if (final.total < price.supplierCost || (final.total === price.supplierCost && !final.atCost)) {
      throw Object.assign(Error('This celestial plate is currently unavailable at this price and destination.'), { status: 400, code: 'PRICE_BELOW_COST' });
    }
    return {
      ...final,
      sku: p.sku,
      supplier: 'prodigi',
      sizeLabel: sel.sizeLabel,
      unlocksFullFolio: final.item >= FULL_FOLIO_PHYSICAL_UNLOCK_CENTS,
    };
  }
  async function prodigi(path, body) {
    if (path === '/orders' && body && settings.mode === 'live' && env.PRINTS_ALLOW_LIVE_ORDERS !== 'true') throw Error('Live supplier orders are disabled.');
    const response = await fetcher(`${settings.base}${path}`, { method: body ? 'POST' : 'GET', headers: { 'X-API-Key': env.PRODIGI_API_KEY, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(25000) });
    if (!response.ok) throw Error(`Print supplier request failed (${response.status}). Please try again.`);
    return response.json();
  }
  async function quote(size, country,format='print',frameColor='brown',coupon,paperType='fine-art',edition='map',studioEditionId=null) {
    if(studioEditionId){
      const studio=StudioEditions.validateSelection({studioEdition:studioEditionId,size,deliveryFormat:format,frameColor,paperType});
      if(studio.deliveryFormat==='digital'){
        return applyCoupon({item:studio.retailCents,shipping:0,total:studio.retailCents,supplierCost:0,shippingMethod:'Digital',sandbox:settings.mode==='sandbox'},coupon,{ atCostCode: configuredAtCostCode });
      }
      const p=product(studio.size,country,studio.deliveryFormat,studio.frameColor,studio.paperType);
      const shippingMethod=shippingMethodFor(country,studio.deliveryFormat,env);
      const result=await prodigi('/quotes',{shippingMethod,destinationCountryCode:country,currencyCode:'USD',items:[{sku:p.sku,copies:1,attributes:p.attributes,assets:[{printArea:'default'}]}]});
      const match=result.quotes?.find(q=>q.shipmentMethod?.toLowerCase()===shippingMethod.toLowerCase());
      if(!match)throw Error('This print is currently unavailable for the selected destination.');
      const price=quotePrice(match,env);
      if(studio.deliveryFormat==='framed'){
        price.item=Math.max(price.item,studio.retailCents);
      }else{
        price.item=studio.retailCents;
        if(country==='US')price.shipping=0;
      }
      price.total=price.item+price.shipping;
      const freeExpressIncluded = country === 'US' && studio.deliveryFormat === 'print' && price.shipping === 0 && ['Express', 'Overnight'].includes(shippingMethod);
      const final=applyCoupon({...price,shippingMethod,sandbox:settings.mode==='sandbox'},coupon,{ allowPercentCoupons: !freeExpressIncluded, atCostCode: configuredAtCostCode });
      if(final.total<price.supplierCost||(final.total===price.supplierCost&&!final.atCost))throw Error('This print is currently unavailable at this price and destination.');
      return final;
    }
    if(!['map','atlas'].includes(edition))throw Object.assign(Error('Choose a valid map edition.'),{status:400});
    const digitalPrice=Products.retailCents(edition,'digital',size);
    const p=product(size,country,format,frameColor,paperType);if(format==='digital')return applyCoupon({item:digitalPrice,shipping:0,total:digitalPrice,supplierCost:0,sandbox:settings.mode==='sandbox'},coupon,{ atCostCode: configuredAtCostCode });
    const shippingMethod = shippingMethodFor(country, format, env);
    const result = await prodigi('/quotes', { shippingMethod, destinationCountryCode: country, currencyCode: 'USD', items: [{ sku: p.sku, copies: 1, attributes: p.attributes, assets: [{ printArea: 'default' }] }] });
    const match = result.quotes?.find(q => q.shipmentMethod?.toLowerCase() === shippingMethod.toLowerCase());
    if (!match) throw Error('This print is currently unavailable for the selected destination.');
    const price = quotePrice(match, env);
    if(format==='framed'){
      const retail = Number(env['PRINTS_RETAIL_' + size.toUpperCase()] || 0);
      if (!Number.isFinite(retail) || retail < 0) throw Error('Print retail pricing is unavailable.');
      price.item=Math.max(price.item,Math.round(retail*100),Products.retailCents(edition,'framed',size));
    }else if(format!=='canvas'){
      price.item=Products.retailCents(edition,'print',size,paperType);
      if(country==='US')price.shipping=0;
    }
    price.total=price.item+price.shipping;
    const final=applyCoupon({...price,shippingMethod,sandbox:settings.mode==='sandbox'},coupon,{ atCostCode: configuredAtCostCode });
    if(final.total<price.supplierCost||(final.total===price.supplierCost&&!final.atCost))throw Error('This print is currently unavailable at this price and destination.');
    return final;
  }

  async function ensureArtwork(order) {
    const existing = await db.storage.from('print-artwork').createSignedUrl(order.asset_path, 60 * 60 * 24 * 7);
    if (!existing.error) return existing.data.signedUrl;
    if (order.design?.studioEdition) throw Error('Studio print master is unavailable. Contact help@pathfindr.world before printing.');
    if (order.design?.heavensProduct) throw Error('Captured celestial plate artwork is unavailable. Contact help@pathfindr.world before printing.');
    const map = await loadMap(order.design.city, order.design);
    if (order.design.city === 'custom' && (!order.design.mapRevision || map.revision !== order.design.mapRevision)) throw Error('Map data has changed. Contact help@pathfindr.world so we can review your artwork before production.');
    const selected=product(order.size,order.country,order.design.deliveryFormat||'print',order.design.frameColor||'brown',order.design.paperType||'fine-art');
    const artwork=await rasterize(Renderer.render(map,order.design),selected,order.design);
    const uploaded = await db.storage.from('print-artwork').upload(order.asset_path, artwork, { contentType:selected.mime||'image/png', upsert: false });
    if (uploaded.error) {
      const retry = await db.storage.from('print-artwork').createSignedUrl(order.asset_path, 60 * 60 * 24 * 7);
      if (retry.error) throw Error('Artwork could not be saved. Contact help@pathfindr.world with your payment receipt.');
      return retry.data.signedUrl;
    }
    const ready = await db.storage.from('print-artwork').createSignedUrl(order.asset_path, 60 * 60 * 24 * 7);
    if (ready.error) throw Error('Print artwork is unavailable.');
    return ready.data.signedUrl;
  }
  async function checkout(input, ctx = {}) {
    if (input?.heavensProduct === 'heavens_custom_date') {
      assertHeavensAvailable();
      const uiMode = normalizeCheckoutUiMode(input.uiMode);
      const sel = validateHeavensSelection(input);
      const unlockId = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(input.requestId || '')
        ? input.requestId
        : crypto.randomUUID();
      const member = ctx.authHeader ? await resolveOptionalHeavensMember(ctx.authHeader) : null;
      if (member?.hasFullFolio || member?.hasDailyOracle) {
        const paidAt = new Date().toISOString();
        const unlockToken = signCustomDateUnlockToken({
          unlockId,
          userId: member.userId,
          source: 'member_entitlement',
          paidAt,
        });
        return {
          unlocked: true,
          freeForMember: true,
          unlockId,
          unlockToken,
          paidAt,
          uiMode,
        };
      }
      const returnBase = input.returnPath === '/heavens/' ? '/heavens/' : '/prints/';
      const sessionConfig = {
        mode: 'payment',
        client_reference_id: unlockId,
        branding_settings: { display_name: 'Map of the Heavens · Pathfindr', background_color: '#070a14', button_color: '#c9a24b', font_family: 'lora', border_style: 'rectangular' },
        metadata: {
          product_type: 'heavens_custom_date',
          heavens_product: 'heavens_custom_date',
          unlock_id: unlockId,
          ...(member?.userId ? { heavens_user_id: member.userId } : {}),
          ...(sel.birthDate ? { birth_date: sel.birthDate } : {}),
          ...attributionMeta(input),
        },
        line_items: [
          {
            price_data: {
              currency: 'usd',
              unit_amount: CUSTOM_DATE_UNLOCK_CENTS,
              product_data: {
                tax_code: 'txcd_10505001',
                name: 'Map of the Heavens · Custom Date & Birth-Sky Unlock',
                description: 'Unlock any custom birth date, anniversary, or historical sky in the Celestial Atelier.',
              },
            },
            quantity: 1,
          },
        ],
        automatic_tax: { enabled: true },
        ...(uiMode === 'embedded'
          ? {
              ui_mode: 'embedded_page',
              redirect_on_completion: 'if_required',
              return_url: `${settings.origin}${returnBase}?date_unlock=success&session_id={CHECKOUT_SESSION_ID}`,
            }
          : {
              success_url: `${settings.origin}${returnBase}?date_unlock=success&session_id={CHECKOUT_SESSION_ID}`,
              cancel_url: `${settings.origin}${returnBase}?date_unlock=cancelled`,
            }),
        expires_at: Math.floor(Date.now() / 1000) + 1800,
      };
      const session = await stripe.checkout.sessions.create(sessionConfig, { idempotencyKey: `date-unlock:${unlockId}` });
      if (uiMode === 'embedded' && !session?.client_secret) {
        if (session?.id && typeof stripe.checkout.sessions.expire === 'function') {
          try { await stripe.checkout.sessions.expire(session.id); } catch {}
        }
        throw Error('Embedded checkout session did not return a client secret.');
      }
      await logServerTelemetry({
        sessionId: input.attribution?.pf_sid,
        visitorId: input.attribution?.pf_vid,
        eventName: 'checkout_session_created',
        funnelStep: uiMode === 'embedded' ? 'embedded_stripe' : 'redirected_stripe',
        eventData: {
          order_id: unlockId,
          product_flow: 'heavens_custom_date',
          edition: sel.preset,
          city: 'heavens',
          size: 'digital',
          format: 'digital',
          country: sel.country,
          item_cents: CUSTOM_DATE_UNLOCK_CENTS,
          shipping_cents: 0,
          discount_cents: 0,
          total_cents: CUSTOM_DATE_UNLOCK_CENTS,
          ui_mode: uiMode,
          channel: input.attribution?.channel || null,
          utm_source: input.attribution?.utm_source || null,
          utm_campaign: input.attribution?.utm_campaign || null,
          utm_content: input.attribution?.utm_content || null,
          mode: settings.mode,
        },
      });
      if (uiMode === 'embedded') {
        return {
          clientSecret: session.client_secret,
          sessionId: session.id,
          unlockId,
          uiMode: 'embedded',
          publishableKey: resolveStripePublishableKey(env, settings.mode),
        };
      }
      return { url: session.url, sessionId: session.id, unlockId, uiMode: 'hosted' };
    }
    if (!input.proofApproved || !/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(input.requestId || '')) throw Object.assign(Error('Review and approve your artwork before checkout.'), { status: 400 });
    if (input.heavensProduct) {
      assertHeavensAvailable();
      const uiMode = normalizeCheckoutUiMode(input.uiMode);
      const sel = validateHeavensSelection(input);
      // Gate unverified SKUs (Shaka Wear SHMHSS without blueprintId, and Gold Foil without spot-foil mask)
      if (sel.heavensProduct === 'heavens_poster' && sel.paperType === 'gold-foil' && env.PRINTS_ALLOW_GOLD_FOIL_ORDERS !== 'true') {
        throw Object.assign(Error('Metallic gold foil prints are temporarily unavailable while spot-foil mask verification is completed. Choose Fine Art Matte, Cotton Rag, or Solid Wood Framed.'), { status: 503 });
      }
      if (sel.heavensProduct === 'heavens_tee') {
        const blankSpec = CatalogSSOT.resolveTeeBlank(sel.blankId);
        if ((!blankSpec?.blueprintId || blankSpec.availableForCheckout === false) && env.PRINTS_ALLOW_SHAKA_ORDERS !== 'true') {
          throw Object.assign(Error('Shaka Wear 7.5 oz blank is temporarily unavailable while supplier fulfillment is verified. Choose Comfort Colors 1717.'), { status: 503 });
        }
      }
      const art = parseHeavensArtworkDataUrl(input.artworkDataUrl);
      const id = input.requestId;
      const token = crypto.createHmac('sha256', env.PRINTS_STRIPE_WEBHOOK_SECRET).update('receipt:' + id).digest('hex');
      const couponMeta = {};
      const price = await heavensQuote(input, { authHeader: ctx.authHeader || '', mode: 'checkout', orderId: id, _couponMeta: couponMeta });
      if (!couponMeta.userId && ctx.authHeader) {
        couponMeta.userId = await resolveOptionalHeavensUserId(ctx.authHeader);
      }
      try {
      const assetName = sel.heavensProduct === 'heavens_tee'
        ? 'heavens-tee-back'
        : sel.heavensProduct === 'heavens_tarot'
          ? 'heavens-tarot-card'
          : 'heavens-plate';
      const assetPath = `${id}/${assetName}.${art.extension}`;
      const uploaded = await db.storage.from('print-artwork').upload(assetPath, art.buffer, { contentType: art.mime, upsert: false });
      if (uploaded.error) throw Error('Your celestial plate could not be saved for production. Please try again.');

      // Required separate 4×4 Arcane Magic Square front chest artwork for heavyweight tees
      let frontAssetPath = null;
      if (sel.heavensProduct === 'heavens_tee') {
        if (!input.frontArtworkDataUrl) {
          throw Object.assign(Error('Front left-chest Magic Square artwork is required for heavyweight tees.'), { status: 400 });
        }
        const frontArt = parseHeavensArtworkDataUrl(input.frontArtworkDataUrl);
        frontAssetPath = `${id}/heavens-tee-front.${frontArt.extension}`;
        const upFront = await db.storage.from('print-artwork').upload(frontAssetPath, frontArt.buffer, { contentType: frontArt.mime, upsert: false });
        if (upFront.error) throw Error('Your front Magic Square artwork could not be saved for production. Please try again.');
      }

      // Optional multi-card (Sun / Moon / Rising) & back artwork for 5×7 tarot orders
      const extraAssetPaths = [];
      let backAssetPath = null;
      if (sel.heavensProduct === 'heavens_tarot') {
        if (Array.isArray(input.extraArtworkDataUrls)) {
          const extras = input.extraArtworkDataUrls.filter(Boolean).slice(0, 2);
          for (let i = 0; i < extras.length; i++) {
            const extraArt = parseHeavensArtworkDataUrl(extras[i]);
            const extraPath = `${id}/heavens-tarot-card-${i + 2}.${extraArt.extension}`;
            const upExtra = await db.storage.from('print-artwork').upload(extraPath, extraArt.buffer, { contentType: extraArt.mime, upsert: false });
            if (upExtra.error) throw Error(`Tarot card ${i + 2} artwork could not be saved for production. Please try again.`);
            extraAssetPaths.push(extraPath);
          }
        }
        if (input.backArtworkDataUrl) {
          const backArt = parseHeavensArtworkDataUrl(input.backArtworkDataUrl);
          backAssetPath = `${id}/heavens-tarot-back.${backArt.extension}`;
          const upBack = await db.storage.from('print-artwork').upload(backAssetPath, backArt.buffer, { contentType: backArt.mime, upsert: false });
          if (upBack.error) throw Error('Tarot card back artwork could not be saved for production. Please try again.');
        }
      }

      const design = sel.heavensProduct === 'heavens_tarot'
        ? {
            heavensProduct: 'heavens_tarot',
            supplier: 'qpmn',
            city: 'heavens',
            title: sel.title,
            subtitle: sel.subtitle,
            size: sel.dbSize,
            tarotSize: sel.dbSize,
            tarotEdition: sel.tarotEdition,
            cardCount: sel.cardCount,
            sku: sel.sku,
            supplierSku: sel.supplierSku,
            deliveryFormat: 'tarot',
            paperType: sel.paperType,
            frameColor: null,
            ...(extraAssetPaths.length ? { extraAssetPaths } : {}),
            ...(backAssetPath ? { backAssetPath } : {}),
            preset: sel.preset,
            skyVeil: sel.skyVeil,
            skyMode: sel.skyMode,
            printTier: sel.printTier,
            timeKnown: sel.timeKnown,
            customName: sel.customName,
            pattern: sel.pattern,
            focusedConstellations: sel.focusedConstellations,
            birthDate: sel.birthDate,
            birthTime: sel.birthTime,
            birthLocation: sel.birthLocation,
            sunSign: sel.sunSign,
            moonSign: sel.moonSign,
            risingSign: sel.risingSign,
            legend: false,
            memoryLayout: false,
          }
        : sel.heavensProduct === 'heavens_tee'
          ? {
              heavensProduct: 'heavens_tee',
              supplier: 'printify',
              city: 'heavens',
              title: sel.title,
              subtitle: sel.subtitle,
              size: sel.size,
              deliveryFormat: 'apparel',
              paperType: 'heavyweight-cotton',
              frameColor: null,
              blankId: sel.blankId,
              blankName: sel.blankName,
              shirtColor: sel.shirtColor,
              shirtColorName: sel.shirtColorName,
              inkColor: sel.inkColor,
              sunSign: sel.sunSign,
              moonSign: sel.moonSign,
              risingSign: sel.risingSign,
              frontLockup: sel.frontLockup,
              ...(frontAssetPath ? { frontAssetPath } : {}),
              preset: sel.preset,
              skyVeil: sel.skyVeil,
              skyMode: sel.skyMode,
              printTier: sel.printTier,
              timeKnown: sel.timeKnown,
              customName: sel.customName,
              pattern: sel.pattern,
              focusedConstellations: sel.focusedConstellations,
              birthDate: sel.birthDate,
              birthTime: sel.birthTime,
              birthLocation: sel.birthLocation,
              legend: false,
              memoryLayout: false,
            }
          : {
              heavensProduct: 'heavens_poster',
              supplier: 'prodigi',
              city: 'heavens',
              title: sel.title,
              subtitle: sel.subtitle,
              size: sel.size,
              deliveryFormat: sel.deliveryFormat,
              frameColor: sel.frameColor,
              paperType: sel.paperType,
              preset: sel.preset,
              skyVeil: sel.skyVeil,
              skyMode: sel.skyMode,
              printTier: sel.printTier,
              timeKnown: sel.timeKnown,
              customName: sel.customName,
              pattern: sel.pattern,
              focusedConstellations: sel.focusedConstellations,
              birthDate: sel.birthDate,
              birthTime: sel.birthTime,
              birthLocation: sel.birthLocation,
              sunSign: sel.sunSign,
              moonSign: sel.moonSign,
              risingSign: sel.risingSign,
              legend: false,
              memoryLayout: false,
            };

      if (couponMeta.userId) {
        design.heavensUserId = couponMeta.userId;
      }
      const frozen = JSON.stringify(design);
      const sku = sel.heavensProduct === 'heavens_poster' ? sel.product.sku : sel.sku;
      const order = {
        id,
        token_hash: hash(token),
        design,
        design_hash: hash(frozen),
        size: sel.heavensProduct === 'heavens_tarot' ? sel.dbSize : sel.size,
        sku,
        country: sel.country,
        total: price.total,
        item_total: price.item,
        shipping_total: price.shipping,
        supplier_budget: supplierBudgetFor(price),
        mode: settings.mode,
        status: 'awaiting_payment',
        asset_path: assetPath,
      };
      let inserted = await db.from('print_orders').insert(order);
      if (inserted.error && sel.heavensProduct === 'heavens_tarot' && isSizeCheckConstraintError(inserted.error)) {
        // Migration 038 graceful fallback: store size='8x10' in legacy column while preserving exact tarotSize, tarotEdition, and sku in design/sku.
        inserted = await db.from('print_orders').insert({ ...order, size: '8x10' });
      }
      if (inserted.error) throw Error('This checkout could not be reserved. Please try again.');

      const lineName = sel.heavensProduct === 'heavens_tarot'
        ? `Map of the Heavens · ${sel.title} · ${sel.sizeLabel}`
        : sel.heavensProduct === 'heavens_tee'
          ? `Map of the Heavens · ${sel.title} · ${sel.sizeLabel}`
          : `Map of the Heavens · ${sel.title} · ${sel.deliveryFormat === 'framed' ? (sel.paperType === 'gold-foil' ? 'Framed Metallic Gold Foil' : 'Framed Plate') : (sel.paperType === 'gold-foil' ? 'Metallic Gold Foil Plate' : sel.paperType === 'cotton' ? 'Cotton Rag Plate' : 'Fine Art Plate')} · ${sel.sizeLabel}`;
      const dimLabel = String(sel.size || '').replace(/x/i, '×');
      const lineDesc = sel.heavensProduct === 'heavens_tarot'
        ? `${sel.finishSpec}. 5×7" (300 DPI) custom sky tarot card${sel.cardCount > 1 ? ` (${sel.cardCount}-card set)` : ''}${sel.birthLocation ? ` · ${sel.birthLocation}` : ''}.`
        : sel.heavensProduct === 'heavens_tee'
          ? `${sel.blankName}. 4×4 Arcane Magic Square (front chest) + Custom Birth Sky & Ephemeris (back)${sel.birthLocation ? ` (${sel.birthLocation})` : ''}. Made-to-order.`
          : sel.deliveryFormat === 'framed'
            ? `${sel.paperType === 'gold-foil' ? `Real metallic gold foil ${dimLabel}" edition on 350 gsm archival stock. ` : ''}Classic wood frame in ${sel.frameColor}. No mat. Acrylic glazing.`
            : sel.paperType === 'gold-foil'
              ? `Unframed ${dimLabel}" real metallic gold foil celestial plate on 350 gsm archival stock.`
              : sel.paperType === 'cotton'
                ? 'Unframed Hahnemühle Photo Rag celestial plate. 308 gsm, 100% cotton.'
                : 'Unframed enhanced matte fine art celestial plate. 200 gsm.';

      const unlocksFullFolio = price.item >= FULL_FOLIO_PHYSICAL_UNLOCK_CENTS;
      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        client_reference_id: id,
        branding_settings: { display_name: 'Map of the Heavens · Pathfindr', background_color: '#070a14', button_color: '#c9a24b', font_family: 'lora', border_style: 'rectangular' },
        metadata: {
          product_type: 'pathfindr_print',
          heavens_product: sel.heavensProduct,
          print_order_id: id,
          unlocks_full_folio: unlocksFullFolio ? 'true' : 'false',
          ...(couponMeta.userId ? { heavens_user_id: couponMeta.userId } : {}),
          ...(sel.tarotEdition ? { tarot_edition: sel.tarotEdition } : {}),
          ...(sel.inkColor ? { ink_color: sel.inkColor } : {}),
          ...(sel.skyMode ? { sky_mode: sel.skyMode } : {}),
          ...(sel.skyVeil ? { sky_veil: sel.skyVeil } : {}),
          ...(sel.printTier ? { print_tier: sel.printTier } : {}),
          ...(sel.focusedConstellations?.length ? { focused_constellations: sel.focusedConstellations.join(',').slice(0, 120) } : {}),
          ...(sel.sunSign ? { sun_sign: sel.sunSign } : {}),
          ...(sel.preset ? { plate_preset: sel.preset } : {}),
          ...(price.coupon ? { coupon_code: price.coupon, discount_cents: String(price.discount) } : {}),
          ...attributionMeta(input),
        },
        line_items: [
          {
            price_data: {
              currency: 'usd',
              unit_amount: price.item,
              product_data: {
                tax_code: sel.heavensProduct === 'heavens_tee' ? 'txcd_20010001' : 'txcd_99999999',
                name: lineName,
                description: lineDesc,
                ...(price.coupon ? { metadata: { coupon_code: price.coupon } } : {}),
              },
            },
            quantity: 1,
          },
          ...(price.shipping ? [{
            price_data: {
              currency: 'usd',
              unit_amount: price.shipping,
              product_data: {
                name: sel.heavensProduct === 'heavens_tarot'
                  ? 'Tarot card parcel delivery'
                  : sel.heavensProduct === 'heavens_tee'
                    ? 'Made-to-order apparel shipping'
                    : (price.shippingMethod === 'Overnight' ? 'Overnight print delivery' : price.shippingMethod === 'Express' ? 'Expedited print delivery' : 'Standard print delivery'),
                tax_code: 'txcd_92010001',
              },
            },
            quantity: 1,
          }] : []),
        ],
        billing_address_collection: 'required',
        shipping_address_collection: { allowed_countries: [sel.country] },
        automatic_tax: { enabled: true },
        ...(uiMode === 'embedded'
          ? {
              ui_mode: 'embedded_page',
              redirect_on_completion: 'if_required',
              return_url: `${settings.origin}/prints/receipt?id=${id}&token=${token}&source=heavens&session_id={CHECKOUT_SESSION_ID}`,
            }
          : {
              success_url: `${settings.origin}/prints/receipt?id=${id}&token=${token}&source=heavens`,
              cancel_url: `${settings.origin}${input.returnPath === '/prints/' ? '/prints/?checkout=cancelled' : '/heavens/?checkout=cancelled'}`,
            }),
        expires_at: Math.floor(Date.now() / 1000) + 1800,
      }, { idempotencyKey: `print-checkout:${id}` });

      if (uiMode === 'embedded' && !session?.client_secret) {
        if (session?.id && typeof stripe.checkout.sessions.expire === 'function') {
          try { await stripe.checkout.sessions.expire(session.id); } catch {}
        }
        throw Error('Embedded checkout session did not return a client secret.');
      }

      const updated = await db.from('print_orders').update({ stripe_session_id: session.id }).eq('id', id);
      if (updated.error) { await stripe.checkout.sessions.expire(session.id); throw Error('Checkout could not be saved. No payment has been taken.'); }

      await logServerTelemetry({
        sessionId: input.attribution?.pf_sid,
        visitorId: input.attribution?.pf_vid,
        eventName: 'checkout_session_created',
        funnelStep: uiMode === 'embedded' ? 'embedded_stripe' : 'redirected_stripe',
        eventData: {
          order_id: id,
          product_flow: sel.heavensProduct,
          edition: sel.preset,
          city: 'heavens',
          size: sel.size,
          format: sel.deliveryFormat,
          frame_color: sel.deliveryFormat === 'framed' ? sel.frameColor : null,
          paper_type: sel.paperType,
          country: sel.country,
          item_cents: price.item,
          shipping_cents: price.shipping,
          discount_cents: price.discount || 0,
          total_cents: price.total,
          unlocks_full_folio: unlocksFullFolio,
          ui_mode: uiMode,
          coupon: price.coupon || null,
          channel: input.attribution?.channel || null,
          utm_source: input.attribution?.utm_source || null,
          utm_campaign: input.attribution?.utm_campaign || null,
          utm_content: input.attribution?.utm_content || null,
          mode: settings.mode,
        },
      });
      if (uiMode === 'embedded') {
        return {
          clientSecret: session.client_secret,
          sessionId: session.id,
          orderId: id,
          token,
          unlocksFullFolio,
          uiMode: 'embedded',
          publishableKey: resolveStripePublishableKey(env, settings.mode),
        };
      }
      return { url: session.url, orderId: id, token, unlocksFullFolio };
      } catch (err) {
        if (couponMeta.reserved && couponMeta.userId) {
          await releaseHeavensCouponReservation({ userId: couponMeta.userId, code: couponMeta.verifiedCoupon, orderId: id });
        }
        throw err;
      }
    }
    if (input.studioEdition) {
      if (settings.mode === 'live' && env.PRINTS_ALLOW_LIVE_ORDERS !== 'true') throw Object.assign(Error('Ordering opens after final verification.'), { status: 503 });
      const studio = StudioEditions.validateSelection({ studioEdition: input.studioEdition, size: input.size, deliveryFormat: input.deliveryFormat || 'print', frameColor: input.frameColor || 'natural', paperType: input.paperType || 'fine-art' });
      assertAvailable(studio.edition.city, { studioEdition: true });
      const isDigital = studio.deliveryFormat === 'digital';
      const checkoutCountry = isDigital ? (countries.includes(input.country) ? input.country : 'US') : input.country;
      const p = isDigital
        ? { sku: 'DIGITAL-JPG', width: studio.sizeSpec.width, height: studio.sizeSpec.height }
        : product(studio.size, checkoutCountry, studio.deliveryFormat, studio.frameColor, studio.paperType);
      if (!isDigital) {
        const dimsMatch = (p.width === studio.sizeSpec.width && p.height === studio.sizeSpec.height) || (p.width === studio.sizeSpec.height && p.height === studio.sizeSpec.width);
        if (!dimsMatch) throw Error('Studio print dimensions do not match the verified supplier print area.');
      }
      const design = { studioEdition: studio.edition.id, city: studio.edition.city, title: studio.edition.title, subtitle: studio.edition.region, size: studio.size, deliveryFormat: studio.deliveryFormat, frameColor: studio.frameColor, paperType: studio.paperType, legend: false, memoryLayout: false };
      const frozen = JSON.stringify(design), id = input.requestId, token = crypto.createHmac('sha256', env.PRINTS_STRIPE_WEBHOOK_SECRET).update('receipt:' + input.requestId).digest('hex');
      const price = await quote(studio.size, checkoutCountry, studio.deliveryFormat, studio.frameColor, input.coupon, studio.paperType, 'map', studio.edition.id);
      const order = { id, token_hash: hash(token), design, design_hash: hash(frozen), size: studio.size, sku: p.sku, country: checkoutCountry, total: price.total, item_total: price.item, shipping_total: price.shipping, supplier_budget: isDigital ? null : supplierBudgetFor(price), mode: settings.mode, status: 'awaiting_payment', asset_path: studio.assetPath };
      const inserted = await db.from('print_orders').insert(order); if (inserted.error) throw Error('This checkout could not be reserved. Please try again.');
      const session = await stripe.checkout.sessions.create({
        mode: 'payment', client_reference_id: id,
        branding_settings: { display_name: 'Pathfindr Prints', background_color: '#f5eee3', button_color: '#30473e', font_family: 'lora', border_style: 'rectangular' },
        metadata: { product_type: 'pathfindr_print', print_order_id: id, studio_edition: studio.edition.id, ...(price.coupon ? { coupon_code: price.coupon, discount_cents: String(price.discount) } : {}), ...attributionMeta(input) },
        line_items: [
          { price_data: { currency: 'usd', unit_amount: price.item, product_data: { tax_code: isDigital ? 'txcd_10505001' : 'txcd_99999999', name: isDigital ? `Pathfindr · ${studio.edition.title} · Digital download (300 DPI)` : `Pathfindr · ${studio.edition.title} · ${studio.deliveryFormat === 'framed' ? 'Framed print' : 'Art print'} · ${studio.sizeSpec.label}`, description: isDigital ? `High-resolution 300 DPI digital artwork (${studio.sizeSpec.width.toLocaleString('en-US')} × ${studio.sizeSpec.height.toLocaleString('en-US')} px JPG). Personal use.` : studio.deliveryFormat === 'framed' ? `Classic wood frame in ${studio.frameColor}. No mat. Acrylic glazing.` : studio.paperType === 'cotton' ? 'Unframed Hahnemühle Photo Rag print. 308 gsm, 100% cotton.' : 'Unframed enhanced matte fine art print. 200 gsm.', ...(price.coupon ? { metadata: { coupon_code: price.coupon } } : {}) } }, quantity: 1 },
          ...(price.shipping ? [{ price_data: { currency: 'usd', unit_amount: price.shipping, product_data: { name: price.shippingMethod === 'Overnight' ? 'Overnight print delivery' : price.shippingMethod === 'Express' ? 'Expedited print delivery' : 'Standard print delivery', tax_code: 'txcd_92010001' } }, quantity: 1 }] : [])
        ],
        billing_address_collection: 'required',
        ...(isDigital ? {} : { shipping_address_collection: { allowed_countries: [checkoutCountry] } }),
        automatic_tax: { enabled: true },
        success_url: `${settings.origin}/prints/receipt?id=${id}&token=${token}`,
        cancel_url: `${settings.origin}/prints/studio?edition=${encodeURIComponent(studio.edition.id)}&checkout=cancelled`,
        expires_at: Math.floor(Date.now() / 1000) + 1800
      }, { idempotencyKey: `print-checkout:${id}` });
      const updated = await db.from('print_orders').update({ stripe_session_id: session.id }).eq('id', id);
      if (updated.error) { await stripe.checkout.sessions.expire(session.id); throw Error('Checkout could not be saved. No payment has been taken.'); }
      await logServerTelemetry({
        sessionId: input.attribution?.pf_sid,
        visitorId: input.attribution?.pf_vid,
        eventName: 'checkout_session_created',
        funnelStep: 'redirected_stripe',
        eventData: {
          order_id: id,
          product_flow: 'studio',
          edition: studio.edition.id,
          city: studio.edition.city,
          size: studio.size,
          format: studio.deliveryFormat,
          frame_color: studio.deliveryFormat === 'framed' ? studio.frameColor : null,
          paper_type: studio.deliveryFormat === 'print' ? studio.paperType : null,
          country: input.country,
          item_cents: price.item,
          shipping_cents: price.shipping,
          discount_cents: price.discount || 0,
          total_cents: price.total,
          coupon: price.coupon || null,
          channel: input.attribution?.channel || null,
          utm_source: input.attribution?.utm_source || null,
          utm_campaign: input.attribution?.utm_campaign || null,
          utm_content: input.attribution?.utm_content || null,
          mode: settings.mode
        }
      });
      return { url: session.url, orderId: id, token };
    }
    if (settings.mode === 'live' && (input.design?.deliveryFormat==='digital'?env.PRINTS_ALLOW_DIGITAL_ORDERS:env.PRINTS_ALLOW_LIVE_ORDERS) !== 'true') throw Object.assign(Error('Ordering opens after final verification.'), { status: 503 });
    const design = Renderer.normalize(input.design);
    // The owner will stamp source credits by hand. Keep this preset out of
    // direct-to-customer supplier fulfillment until that handoff is arranged.
    const productHold=Products.checkoutHold(Products.editionForDesign(design),design.deliveryFormat);if(productHold)throw Object.assign(Error(productHold),{status:503});
    if(settings.mode==='live'&&design.deliveryFormat==='canvas'&&env.PRINTS_ALLOW_CANVAS_ORDERS!=='true')throw Object.assign(Error('Wrapped canvas ordering opens after canvas sample verification.'),{status:503});
    assertAvailable(design.city);
    const p = product(design.size, input.country,design.deliveryFormat,design.frameColor,design.paperType);
    if(design.legend&&design.markers.some(m=>!Renderer.placeHeadingFits(m.label)))throw Object.assign(Error('Shorten a place heading before checkout so it fits without shrinking.'),{status:400});
    if(design.legend&&design.memoryLayout&&design.markers.some(m=>Renderer.memoryCopyFit(m.description,m.note,design.markers.length).overflow))throw Object.assign(Error('Shorten the places text to fit your artwork before checkout.'),{status:400});
    const frozen = JSON.stringify(design), id = input.requestId, token = crypto.createHmac('sha256',env.PRINTS_STRIPE_WEBHOOK_SECRET).update('receipt:'+input.requestId).digest('hex');
    // Custom maps must be checked before payment because the live map source can change.
    if (design.city === 'custom') {
      const map = await loadMap(design.city, design);
      if (!design.mapRevision || map.revision !== design.mapRevision) throw Error('Map data has changed. Reopen the place and review the updated artwork before checkout.');
    }
    const price = await quote(design.size, input.country,design.deliveryFormat,design.frameColor,input.coupon,design.paperType,design.legend&&design.memoryLayout?'atlas':'map');
    const order = { id, token_hash: hash(token), design, design_hash: hash(frozen), size: design.size, sku: p.sku, country: input.country, total: price.total, item_total: price.item, shipping_total: price.shipping, supplier_budget: design.deliveryFormat==='digital'?null:supplierBudgetFor(price), mode: settings.mode, status: 'awaiting_payment', asset_path: `${id}/artwork.${p.extension||'png'}` };
    const inserted = await db.from('print_orders').insert(order); if (inserted.error) throw Error('This checkout could not be reserved. Please try again.');
    const session = await stripe.checkout.sessions.create({
      // Checkout selects eligible payment methods from Stripe Dashboard settings.
      mode: 'payment', client_reference_id: id,
      branding_settings:{display_name:'Pathfindr Prints',background_color:'#f5eee3',button_color:'#30473e',font_family:'lora',border_style:'rectangular'},
      metadata: { product_type: 'pathfindr_print', print_order_id: id, ...(price.coupon?{coupon_code:price.coupon,discount_cents:String(price.discount)}:{}), ...attributionMeta(input) },
      line_items: [
        {price_data:{currency:'usd',unit_amount:price.item,product_data:{tax_code:design.deliveryFormat==='digital'?'txcd_10505001':'txcd_99999999',name:`Pathfindr · ${design.title} · ${design.deliveryFormat==='digital'?'Digital artwork':design.deliveryFormat==='framed'?'Framed print':design.deliveryFormat==='canvas'?'Wrapped canvas':'Art print'} · ${Renderer.sizes[design.size].label}`,description:design.deliveryFormat==='digital'?'High-resolution PNG artwork. Personal use.':design.deliveryFormat==='canvas'?'38 mm stretched canvas. Solid palette-colored edges keep the full artwork on the front. No outer frame.':design.deliveryFormat==='framed'?`Classic wood frame in ${design.frameColor}. No mat. Acrylic glazing.`:design.paperType==='cotton'?'Unframed Hahnemühle Photo Rag print. 308 gsm, 100% cotton.':'Unframed fine art matte print.',...(price.coupon?{metadata:{coupon_code:price.coupon}}:{})}},quantity:1},
        ...(price.shipping?[{price_data:{currency:'usd',unit_amount:price.shipping,product_data:{name:price.shippingMethod==='Overnight'?'Overnight print delivery':price.shippingMethod==='Express'?'Expedited print delivery':'Standard print delivery',tax_code:'txcd_92010001'}},quantity:1}]:[])
      ],
      billing_address_collection:'required',
      ...(design.deliveryFormat==='digital'?{}:{shipping_address_collection:{allowed_countries:[input.country]}}),
      automatic_tax: { enabled: true },
      success_url: `${settings.origin}/prints/receipt?id=${id}&token=${token}`, cancel_url: `${settings.origin}/prints/builder?island=${encodeURIComponent(design.city)}&product=${design.atlasPreset?'curated':design.memoryLayout?'atlas':'map'}${/^[a-f0-9-]{36}$/.test(input.draftId||'')?'&draft='+input.draftId:''}&checkout=cancelled`,
      expires_at: Math.floor(Date.now() / 1000) + 1800
    }, { idempotencyKey: `print-checkout:${id}` });
    const updated = await db.from('print_orders').update({ stripe_session_id: session.id }).eq('id', id);
    if (updated.error) { await stripe.checkout.sessions.expire(session.id); throw Error('Checkout could not be saved. No payment has been taken.'); }
    await logServerTelemetry({
      sessionId: input.attribution?.pf_sid,
      visitorId: input.attribution?.pf_vid,
      eventName: 'checkout_session_created',
      funnelStep: 'redirected_stripe',
      eventData: {
        order_id: id,
        product_flow: 'builder',
        edition: design.atlasPreset ? 'curated' : design.memoryLayout ? 'atlas' : 'map',
        city: design.city,
        size: design.size,
        format: design.deliveryFormat || 'print',
        frame_color: design.deliveryFormat === 'framed' ? design.frameColor : null,
        paper_type: design.deliveryFormat === 'print' ? design.paperType : null,
        country: input.country,
        item_cents: price.item,
        shipping_cents: price.shipping,
        discount_cents: price.discount || 0,
        total_cents: price.total,
        coupon: price.coupon || null,
        channel: input.attribution?.channel || null,
        utm_source: input.attribution?.utm_source || null,
        utm_campaign: input.attribution?.utm_campaign || null,
        utm_content: input.attribution?.utm_content || null,
        mode: settings.mode
      }
    });
    return { url: session.url, orderId: id, token };
  }
  async function fulfill(session, { approved = false } = {}) {
    if (session.metadata?.product_type === 'heavens_custom_date' && session.payment_status === 'paid') {
      const verified = issueCustomDateUnlockFromSession(session);
      const hDb = getHeavensDb();
      if (hDb) {
        try {
          await hDb.from('transactions').upsert({
            stripe_session_id: session.id,
            product_id: 'heavens_custom_date',
            user_id: session.metadata?.heavens_user_id || null,
            customer_email: session.customer_details?.email || null,
            amount_cents: session.amount_total || CUSTOM_DATE_UNLOCK_CENTS,
            currency: 'usd',
            status: 'paid',
          }, { onConflict: 'stripe_session_id' });
        } catch (err) {
          console.error('Custom date unlock transaction persistence failed (non-blocking):', err?.message || err);
        }
      }
      if (sendReceipt && session.customer_details?.email) {
        try {
          const restoreUrl = `${settings.origin}/prints/?date_unlock=success&session_id=${encodeURIComponent(session.id)}`;
          await notifyOnce(session, 'pf_date_unlock_receipt', () => sendReceipt({
            to: session.customer_details.email,
            id: verified.unlockId,
            url: restoreUrl,
            title: 'Custom Historical Date Unlock',
            summary: 'Pathfindr Celestial Shop · Custom Date & Birth-Sky Unlock ($1.00) · Click link to restore on any device',
            sandbox: settings.mode === 'sandbox',
            isHeavens: true,
          }));
        } catch (err) {
          console.error('Custom date unlock receipt email failed (non-blocking):', err?.message || err);
        }
      }
      return { fulfilled: true, customDateUnlock: true, unlockId: verified.unlockId };
    }
    if (session.metadata?.product_type !== 'pathfindr_print' || session.payment_status !== 'paid') return { skipped: true };
    const result = await db.from('print_orders').select('*').eq('id', session.metadata.print_order_id).single(); if (result.error || !result.data) throw Error('Print order not found.');
    const order = result.data;
    if(settings.mode==='live'&&order.design.deliveryFormat==='canvas'&&env.PRINTS_ALLOW_CANVAS_ORDERS!=='true')throw Object.assign(Error('Canvas production is awaiting sample verification.'),{status:503});
    if (order.mode !== settings.mode) throw Error('Order environment mismatch.');
    if(order.design.deliveryFormat==='digital'){
      if(session.id!==order.stripe_session_id||session.currency!=='usd'||session.amount_subtotal!==order.total)throw Error('Payment does not match this digital order.');
      const already=order.status==='submitted';
      if(!already){
        await ensureArtwork(order);const saved=await db.from('print_orders').update({status:'submitted',paid_at:new Date().toISOString()}).eq('id',order.id);if(saved.error)throw Error('Digital payment could not be recorded.');
        await logServerTelemetry({
          sessionId: session.metadata?.pf_sid,
          visitorId: session.metadata?.pf_vid,
          eventName: 'purchase_completed',
          funnelStep: 'purchased',
          eventData: {
            order_id: order.id,
            content_id: orderContentId(order),
            edition: order.design.studioEdition || (order.design.memoryLayout ? 'atlas' : 'map'),
            city: order.design.city,
            size: order.size,
            format: 'digital',
            country: order.country,
            amount_total_cents: session.amount_total || order.total,
            currency: 'USD',
            coupon: session.metadata?.coupon_code || null,
            channel: session.metadata?.pf_channel || null,
            utm_source: session.metadata?.utm_source || null,
            utm_campaign: session.metadata?.utm_campaign || null,
            utm_content: session.metadata?.utm_content || null,
            mode: settings.mode
          }
        });
      }
      if(sendReceipt){const token=crypto.createHmac('sha256',env.PRINTS_STRIPE_WEBHOOK_SECRET).update('receipt:'+order.id).digest('hex');const editionLabel=order.design.studioEdition?'Studio geology edition':order.design.memoryLayout?'Personal atlas':'Island map';const sizeLabel=Renderer.sizes[order.size]?.label||StudioEditions.sizeLabel(order.size)||order.size;const themeLabel=order.design.studioEdition?'Archival relief':(Renderer.themes[order.design.theme]?.name||order.design.theme);await sendReceipt({to:session.customer_details?.email,id:order.id,url:`${settings.origin}/prints/receipt?id=${order.id}&token=${token}`,title:order.design.title,summary:`${editionLabel} · ${sizeLabel} · ${themeLabel} · digital download (300 DPI)`,sandbox:settings.mode==='sandbox'});}
      return already?{duplicate:true}:{fulfilled:true,digital:true};
    }
    async function physicalReceipt(waiting=false){if(sendReceipt){const token=crypto.createHmac('sha256',env.PRINTS_STRIPE_WEBHOOK_SECRET).update('receipt:'+order.id).digest('hex');const tarotSpec=order.design.heavensProduct==='heavens_tarot'?CatalogSSOT.resolveTarotEdition(order.design.tarotEdition):null;const editionLabel=order.design.heavensProduct==='heavens_tarot'?'Map of the Heavens · Heavyweight Tarot Card':order.design.heavensProduct==='heavens_tee'?'Map of the Heavens · Heavyweight Birth-Sky Tee':order.design.heavensProduct==='heavens_poster'?'Map of the Heavens · Celestial Plate':order.design.studioEdition?'Studio geology edition':order.design.memoryLayout?'Personal atlas':'Island map';const sizeLabel=order.design.heavensProduct==='heavens_tarot'?(tarotSpec?.label||order.design.tarotSize||'5×7"'):order.design.heavensProduct==='heavens_tee'?`${order.size} (${order.design.shirtColorName||order.design.shirtColor})`:(HEAVENS_POSTER_PRICES[order.size]?.label||Renderer.sizes[order.size]?.label||StudioEditions.sizeLabel(order.size)||order.size);const themeLabel=order.design.heavensProduct?(CatalogSSOT.PLATE_THEMES[order.design.preset]?.name||order.design.preset||'1850 Asa Smith Archival'):order.design.studioEdition?'Archival relief':(Renderer.themes[order.design.theme]?.name||order.design.theme);const paperLabel=order.design.heavensProduct==='heavens_tarot'?(tarotSpec?.shortLabel||order.design.paperType||'400gsm Gold-Foil'):order.design.paperType==='gold-foil'?'Metallic Gold Foil':order.design.paperType==='cotton'?'Cotton rag':order.design.paperType==='heavyweight-cotton'?(order.design.blankName||'Heavyweight cotton'):'Fine art matte';await sendReceipt({to:session.customer_details?.email,id:order.id,url:`${settings.origin}/prints/receipt?id=${order.id}&token=${token}`,title:order.design.title,summary:`${editionLabel} · ${sizeLabel} · ${themeLabel} · ${order.design.deliveryFormat||'print'}${order.design.deliveryFormat==='framed'?' · '+order.design.frameColor+' frame':''}${order.design.deliveryFormat==='canvas'?' · 38 mm canvas · Solid palette-colored edges':order.design.deliveryFormat==='digital'?'':' · '+paperLabel}`,sandbox:settings.mode==='sandbox',physical:true,waiting,productKind:order.design.heavensProduct,isHeavens:Boolean(order.design.heavensProduct)});}}
    const isNonProdigiSubmitted = ['heavens_tee', 'heavens_tarot'].includes(order.design.heavensProduct) && order.status === 'submitted' && Boolean(order.design?.fulfillment?.submitted);
    if (order.prodigi_order_id || isNonProdigiSubmitted) { await notifyOnce(session, 'pf_receipt', () => physicalReceipt(false)); return { duplicate: true }; }
    fulfillmentPayload(order,session,'pending-artwork',env);
    const assetUrl = await ensureArtwork(order);
    const payload = fulfillmentPayload(order, session, assetUrl, env);
    // Retries (including concurrent webhooks) always reuse Prodigi's permanent idempotency key.
    const status = await db.from('print_orders').update({ status: 'paid', paid_at: order.paid_at || new Date().toISOString() }).eq('id', order.id).is('prodigi_order_id',null); if (status.error) throw Error('Payment state could not be persisted.');
    if (session.metadata?.coupon_code === 'FOLIO10') {
      const couponUserId = session.metadata?.heavens_user_id || order.design?.heavensUserId || null;
      if (couponUserId) {
        await markHeavensCouponRedeemed({ userId: couponUserId, code: 'FOLIO10', orderId: order.id, stripeSessionId: session.id });
      }
    }
    if (order.design?.heavensProduct && (session.metadata?.unlocks_full_folio === 'true' || Number(order.total) >= FULL_FOLIO_PHYSICAL_UNLOCK_CENTS)) {
      await grantPhysicalOrderFullFolioUnlock({ order, session });
    }
    if (!order.paid_at) {
      await logServerTelemetry({
        sessionId: session.metadata?.pf_sid,
        visitorId: session.metadata?.pf_vid,
        eventName: 'purchase_completed',
        funnelStep: 'purchased',
        eventData: {
          order_id: order.id,
          content_id: orderContentId(order),
          edition: order.design.heavensProduct || order.design.studioEdition || (order.design.memoryLayout ? 'atlas' : 'map'),
          city: order.design.city,
          size: order.design.tarotSize || order.size,
          format: order.design.deliveryFormat || 'print',
          frame_color: order.design.deliveryFormat === 'framed' ? order.design.frameColor : null,
          paper_type: order.design.deliveryFormat === 'print' || order.design.heavensProduct ? order.design.paperType : null,
          country: order.country,
          amount_total_cents: session.amount_total || order.total,
          currency: 'USD',
          coupon: session.metadata?.coupon_code || null,
          channel: session.metadata?.pf_channel || null,
          utm_source: session.metadata?.utm_source || null,
          utm_campaign: session.metadata?.utm_campaign || null,
          utm_content: session.metadata?.utm_content || null,
          mode: settings.mode
        }
      });
    }
    if (settings.mode === 'live' && env.META_CAPI_ACCESS_TOKEN && session.metadata?.pf_ads_consent === 'true') {
      try { await notifyOnce(session, 'pf_meta_capi', () => sendMetaCapiPurchase(order, session)); }
      catch (e) { console.error('Meta CAPI purchase event failed (non-blocking):', e.message); }
    }
    const reviewScope = String(env.PRINTS_REVIEW_SCOPE || 'all').trim().toLowerCase();
    const isPrintOrder = !['heavens_tee', 'heavens_tarot'].includes(order.design.heavensProduct);
    const mustHoldForReview = reviewScope === 'prints_only'
      ? (isPrintOrder && reviewRequired)
      : (reviewRequired || !isPrintOrder);
    if (mustHoldForReview && !approved) {
      if(!sendReceipt||!sendReview)throw Error('Order review notifications are not configured.');
      await notifyOnce(session,'pf_receipt',()=>physicalReceipt(true));
      await notifyOnce(session,'pf_review',()=>sendReview({id:order.id,title:order.design.title,size:order.design.tarotSize||order.size,sandbox:settings.mode==='sandbox',productKind:order.design.heavensProduct,supplier:supplierRailForOrder(order),url:`${settings.origin}/prints/order-review#id=${order.id}&key=${controlKey('review',order)}`}));
      return { awaitingReview:true };
    }
    async function submitOrderToPrintify(teeOrder, teeSession, backAssetUrl) {
      const printifyToken = String(env.PRINTIFY_API_TOKEN || '').trim();
      const blank = CatalogSSOT.resolveTeeBlank(teeOrder.design.blankId || 'CC-1717');
      if (!blank || !blank.blueprintId) {
        return {
          submitted: false,
          supplier: 'printify',
          live: false,
          mode: 'studio_dispatch_required',
          blankId: blank?.id || teeOrder.design.blankId || 'UNKNOWN',
          reason: 'Shaka Wear SHMHSS requires studio MTO dispatch (no Printify CC-1717 fallback).',
          submittedAt: new Date().toISOString(),
        };
      }
      if (!printifyToken) {
        return {
          submitted: false,
          supplier: 'printify',
          live: false,
          mode: 'studio_dispatch',
          blankId: blank.id,
          submittedAt: new Date().toISOString(),
        };
      }
      if (settings.mode === 'live') {
        if (env.PRINTS_ALLOW_LIVE_ORDERS !== 'true') throw Error('Live supplier orders are disabled.');
        // Printify bills directly via Printify account balance/card; do NOT gate on PRIVACY_PRODIGI_CARD_TOKEN.
      }
      const shopId = env.PRINTIFY_SHOP_ID || CatalogSSOT.PRINTIFY_STORE_ID;
      const pfyClient = new Printify.PrintifyClient({ apiToken: printifyToken, shopId, fetcher, dryRun: false });

      // Idempotency guard: if a Printify order was already created on an earlier attempt/pending hold,
      // NEVER create a duplicate product or duplicate Printify order — only release to production!
      const existingSupplierOrderId = teeOrder.design?.fulfillment?.supplierOrderId;
      if (existingSupplierOrderId) {
        let prodStatus = teeOrder.design?.fulfillment?.status || 'pending';
        let sentToProduction = false;
        if (env.PRINTIFY_AUTO_SEND_TO_PRODUCTION === 'true' || approved) {
          const sent = await pfyClient.sendToProduction(existingSupplierOrderId);
          prodStatus = sent?.status || 'sending-to-production';
          sentToProduction = true;
        }
        const normalizedProdStatus = String(prodStatus || '').toLowerCase();
        const isProductionSubmitted = sentToProduction || ['sending-to-production', 'in-production', 'fulfilled', 'shipped'].includes(normalizedProdStatus);
        return {
          ...(teeOrder.design.fulfillment || {}),
          submitted: isProductionSubmitted,
          orderCreated: true,
          sentToProduction,
          supplier: 'printify',
          live: true,
          mode: isProductionSubmitted ? 'api_submitted' : 'api_pending_production',
          supplierOrderId: existingSupplierOrderId,
          status: prodStatus,
          submittedAt: isProductionSubmitted ? new Date().toISOString() : null,
        };
      }

      const blueprintId = blank.blueprintId;
      const printProviderId = blank.printProviderId || CatalogSSOT.PRINTIFY_MONSTER_DIGITAL_PROVIDER_ID;
      const variantSpec = await pfyClient.resolveVariantSpec({
        blueprintId,
        printProviderId,
        colorName: teeOrder.design.shirtColorName || teeOrder.design.shirtColor || 'Pepper',
        size: teeOrder.size,
      });
      const variantId = variantSpec.variantId;

      if (!teeOrder.design.frontAssetPath) {
        throw Error('Front Magic Square artwork is missing. Do not print back artwork on the front chest.');
      }
      const signedFront = await db.storage.from('print-artwork').createSignedUrl(teeOrder.design.frontAssetPath, 60 * 60 * 24 * 7);
      if (signedFront.error || !signedFront.data?.signedUrl) {
        throw Error('Saved front Magic Square artwork is unavailable. Do not print.');
      }
      const frontAssetUrl = signedFront.data.signedUrl;

      const uploadedBack = await pfyClient.uploadImage({ url: backAssetUrl, fileName: `${teeOrder.id}_heavens_tee_back.png` });
      const uploadedFront = await pfyClient.uploadImage({ url: frontAssetUrl, fileName: `${teeOrder.id}_heavens_tee_front.png` });

      const prodPayload = Printify.buildPrintifyCustomProductPayload({
        title: `Heavens Birth-Sky Tee · ${teeOrder.design.sunSign || ''} · ${teeOrder.id}`,
        description: teeOrder.design.title,
        variantId,
        priceCents: teeOrder.item_total || blank.retailCents,
        frontImageId: uploadedFront.id,
        backImageId: uploadedBack.id,
        blueprintId,
        printProviderId,
        frontPlacement: 'left_chest',
        backPlacement: 'shoulder_globe',
        frontPlaceholder: variantSpec.frontPlaceholder,
        backPlaceholder: variantSpec.backPlaceholder,
      });
      const draft = await pfyClient.createProductDraft(prodPayload);
      const teeJob = Printify.buildHeavensTeeFulfillmentJob(teeOrder, teeSession);
      const orderPayload = Printify.buildPrintifyOrderPayload({
        externalId: teeOrder.id,
        label: `Pathfindr Heavens · ${teeOrder.id}`,
        productId: draft.id,
        variantId,
        quantity: 1,
        addressTo: teeJob.address_to,
        sendShippingNotification: false,
      });
      const created = await pfyClient.createOrder(orderPayload);

      // Persist supplierOrderId immediately BEFORE sendToProduction so retries never create duplicates!
      if (created?.id) {
        const interimFulfillment = {
          ...(teeOrder.design.fulfillment || {}),
          submitted: false,
          orderCreated: true,
          supplier: 'printify',
          live: true,
          blankId: blank.id,
          shopId,
          productId: draft.id,
          frontImageId: uploadedFront.id,
          backImageId: uploadedBack.id,
          supplierOrderId: created.id,
          status: created.status || 'pending',
          createdAt: new Date().toISOString(),
        };
        await db.from('print_orders').update({
          design: { ...teeOrder.design, fulfillment: interimFulfillment },
        }).eq('id', teeOrder.id);
      }

      let prodStatus = created?.status || 'pending';
      let sentToProduction = false;
      if (env.PRINTIFY_AUTO_SEND_TO_PRODUCTION === 'true' && created?.id) {
        const sent = await pfyClient.sendToProduction(created.id);
        prodStatus = sent?.status || 'sending-to-production';
        sentToProduction = true;
      }
      const normalizedProdStatus = String(prodStatus || '').toLowerCase();
      const isProductionSubmitted = sentToProduction || ['sending-to-production', 'in-production', 'fulfilled', 'shipped'].includes(normalizedProdStatus);
      return {
        submitted: isProductionSubmitted,
        orderCreated: Boolean(created?.id),
        sentToProduction,
        supplier: 'printify',
        live: true,
        mode: isProductionSubmitted ? 'api_submitted' : 'api_pending_production',
        ...(isProductionSubmitted ? {} : { reason: 'Printify order created in pending hold (PRINTIFY_AUTO_SEND_TO_PRODUCTION is not enabled).' }),
        blankId: blank.id,
        shopId,
        productId: draft.id,
        frontImageId: uploadedFront.id,
        backImageId: uploadedBack.id,
        supplierOrderId: created.id,
        status: prodStatus,
        submittedAt: isProductionSubmitted ? new Date().toISOString() : null,
        createdAt: new Date().toISOString(),
      };
    }

    if (order.design.heavensProduct === 'heavens_tee') {
      let supplierDispatch;
      try {
        supplierDispatch = await submitOrderToPrintify(order, session, assetUrl);
      } catch (err) {
        supplierDispatch = {
          submitted: false,
          supplier: 'printify',
          live: Boolean(env.PRINTIFY_API_TOKEN),
          mode: 'dispatch_error',
          lastError: String(err?.message || err).slice(0, 300),
          failedAt: new Date().toISOString(),
        };
      }
      const nextDesign = { ...order.design, fulfillment: { ...(order.design.fulfillment || {}), ...supplierDispatch } };
      const nextStatus = supplierDispatch.submitted ? 'submitted' : 'needs_attention';
      const saved = await db.from('print_orders').update({ status: nextStatus, design: nextDesign }).eq('id', order.id);
      if (saved.error) throw Error('Apparel dispatch status could not be recorded.');
      await notifyOnce(session, 'pf_receipt', () => physicalReceipt(!supplierDispatch.submitted));
      if (!supplierDispatch.submitted && sendReview) {
        await notifyOnce(session, 'pf_review', () => sendReview({ id: order.id, title: order.design.title, size: order.size, sandbox: settings.mode === 'sandbox', productKind: order.design.heavensProduct, supplier: supplierRailForOrder(order), url: `${settings.origin}/prints/order-review#id=${order.id}&key=${controlKey('review', order)}` }));
      }
      return {
        fulfilled: Boolean(supplierDispatch.submitted),
        mtoApparel: true,
        studioDispatchRequired: !supplierDispatch.submitted,
        supplierDispatch,
      };
    }
    if (order.design.heavensProduct === 'heavens_tarot') {
      let supplierDispatch;
      try {
        const extraArtworkUrls = [];
        if (Array.isArray(order.design.extraAssetPaths)) {
          for (const extraPath of order.design.extraAssetPaths.slice(0, 2)) {
            const signedExtra = await db.storage.from('print-artwork').createSignedUrl(extraPath, 60 * 60 * 24 * 7);
            if (signedExtra.error) throw Error('Saved multi-card tarot artwork is unavailable. Do not print.');
            extraArtworkUrls.push(signedExtra.data.signedUrl);
          }
        }
        let backArtworkUrl = null;
        if (order.design.backAssetPath) {
          const signedBack = await db.storage.from('print-artwork').createSignedUrl(order.design.backAssetPath, 60 * 60 * 24 * 7);
          if (signedBack.error) throw Error('Saved tarot card back artwork is unavailable. Do not print.');
          backArtworkUrl = signedBack.data.signedUrl;
        }
        const tarotPayload = Qpmn.buildHeavensTarotFulfillmentJob(order, session, assetUrl, {
          extraArtworkUrls,
          backArtworkUrl,
          callbackUrl: `${settings.origin}/api/print-shipping?provider=qpmn&id=${order.id}&key=${controlKey('shipping', order)}`,
        });
        const qpmnToken = String(env.QPMN_API_TOKEN || '').trim();
        supplierDispatch = {
          submitted: false,
          supplier: 'qpmn',
          live: false,
          mode: 'studio_dispatch',
          storeId: env.QPMN_STORE_ID || CatalogSSOT.QPMN_STORE_ID,
          cardAssetsCount: tarotPayload.items[0].assets.length,
          submittedAt: new Date().toISOString(),
        };
        if (qpmnToken) {
          if (settings.mode === 'live') {
            if (env.PRINTS_ALLOW_LIVE_ORDERS !== 'true') throw Error('Live supplier orders are disabled.');
          }
          const qpmnClient = new Qpmn.QpmnClient({
            apiToken: qpmnToken,
            storeId: env.QPMN_STORE_ID || CatalogSSOT.QPMN_STORE_ID,
            baseUrl: env.QPMN_API_BASE || Qpmn.QPMN_API_BASE,
            fetcher,
            dryRun: false,
          });
          const created = await qpmnClient.createOrder(tarotPayload);
          supplierDispatch = {
            submitted: true,
            supplier: 'qpmn',
            live: true,
            mode: 'api_submitted',
            storeId: qpmnClient.storeId,
            supplierOrderId: created.id,
            status: created.status || 'submitted',
            cardAssetsCount: tarotPayload.items[0].assets.length,
            submittedAt: new Date().toISOString(),
          };
        }
      } catch (err) {
        supplierDispatch = {
          submitted: false,
          supplier: 'qpmn',
          live: Boolean(env.QPMN_API_TOKEN),
          mode: 'dispatch_error',
          lastError: String(err?.message || err).slice(0, 300),
          failedAt: new Date().toISOString(),
        };
      }
      const nextDesign = { ...order.design, fulfillment: { ...(order.design.fulfillment || {}), ...supplierDispatch } };
      const nextStatus = supplierDispatch.submitted ? 'submitted' : 'needs_attention';
      const saved = await db.from('print_orders').update({ status: nextStatus, design: nextDesign }).eq('id', order.id);
      if (saved.error) throw Error('Tarot dispatch status could not be recorded.');
      await notifyOnce(session, 'pf_receipt', () => physicalReceipt(!supplierDispatch.submitted));
      if (!supplierDispatch.submitted && sendReview) {
        await notifyOnce(session, 'pf_review', () => sendReview({ id: order.id, title: order.design.title, size: order.design.tarotSize || order.size, sandbox: settings.mode === 'sandbox', productKind: order.design.heavensProduct, supplier: supplierRailForOrder(order), url: `${settings.origin}/prints/order-review#id=${order.id}&key=${controlKey('review', order)}` }));
      }
      return {
        fulfilled: Boolean(supplierDispatch.submitted),
        tarotFulfillment: true,
        studioDispatchRequired: !supplierDispatch.submitted,
        supplierDispatch,
      };
    }
    payload.callbackUrl=`${settings.origin}/api/print-shipping?id=${order.id}&key=${controlKey('shipping',order)}`;
    try {
      if (settings.mode === 'live') {
        if (env.PRINTS_ALLOW_LIVE_ORDERS !== 'true') throw Error('Live supplier orders are disabled.');
        if (!authorizeFunding) throw Error('Order funding controls are not configured.');
        await authorizeFunding(order);
      }
      const response = await prodigi('/orders', payload); if (!response.order?.id) throw Error('Print supplier returned no order ID.');
      const saved = await db.from('print_orders').update({ status: response.outcome?.toLowerCase() === 'createdwithissues' ? 'needs_attention' : 'submitted', prodigi_order_id: response.order.id }).eq('id', order.id);
      if (saved.error) throw Error('Supplier order could not be recorded.');
      if(!reviewRequired)await physicalReceipt();
      return { fulfilled: true };
    } catch (e) { await db.from('print_orders').update({ status: 'needs_attention' }).eq('id', order.id).is('prodigi_order_id', null); throw e; }
  }
  function issueCustomDateUnlockFromSession(session) {
    if (!session || session.metadata?.heavens_product !== 'heavens_custom_date') {
      throw Object.assign(Error('Checkout session is not a valid custom date unlock.'), { status: 403, code: 'INVALID_UNLOCK_SESSION' });
    }
    if (settings.mode === 'live' && session.livemode === false) {
      throw Object.assign(Error('Checkout session environment mismatch.'), { status: 403, code: 'ENVIRONMENT_MISMATCH' });
    }
    if (session.payment_status !== 'paid') {
      throw Object.assign(Error('Custom date unlock payment has not been completed yet.'), { status: 402, code: 'PAYMENT_REQUIRED' });
    }
    if (session.currency && String(session.currency).toLowerCase() !== 'usd') {
      throw Object.assign(Error('Custom date unlock currency mismatch.'), { status: 403, code: 'INVALID_UNLOCK_SESSION' });
    }
    const amountCheck = session.amount_subtotal != null ? Number(session.amount_subtotal) : (session.amount_total != null ? Number(session.amount_total) : CUSTOM_DATE_UNLOCK_CENTS);
    if (!Number.isFinite(amountCheck) || amountCheck < CUSTOM_DATE_UNLOCK_CENTS) {
      throw Object.assign(Error('Custom date unlock payment amount is invalid.'), { status: 403, code: 'INVALID_UNLOCK_SESSION' });
    }
    const paidAt = Number.isFinite(Number(session.created))
      ? new Date(Number(session.created) * 1000).toISOString()
      : new Date().toISOString();
    const unlockId = session.metadata?.unlock_id || session.client_reference_id || session.id;
    const unlockToken = signCustomDateUnlockToken({
      unlockId,
      sessionId: session.id,
      userId: session.metadata?.heavens_user_id || null,
      source: 'stripe_checkout',
      paidAt,
    });
    return {
      unlocked: true,
      unlockToken,
      paidAt,
      sessionId: session.id,
      unlockId,
      source: 'stripe_checkout',
    };
  }

  async function verifyCustomDateUnlock(input = {}, ctx = {}) {
    if (input?.unlockToken) {
      const claims = verifySignedCustomDateUnlockToken(input.unlockToken);
      if (!claims) {
        throw Object.assign(Error('Custom date unlock token is invalid or expired.'), { status: 403, code: 'INVALID_UNLOCK_TOKEN' });
      }
      return {
        unlocked: true,
        unlockToken: input.unlockToken.trim(),
        paidAt: claims.paidAt,
        unlockId: claims.unlockId,
        sessionId: claims.sessionId || null,
        source: claims.source,
      };
    }

    if (input?.sessionId) {
      const sessionId = String(input.sessionId || '').trim();
      if (!/^cs_[A-Za-z0-9_]{6,200}$/.test(sessionId)) {
        throw Object.assign(Error('Invalid checkout session ID.'), { status: 400, code: 'INVALID_SESSION_ID' });
      }
      let session;
      try {
        session = await stripe.checkout.sessions.retrieve(sessionId);
      } catch (err) {
        if (err?.statusCode === 404 || err?.code === 'resource_missing') {
          throw Object.assign(Error('Checkout session not found.'), { status: 404 });
        }
        throw err;
      }
      return issueCustomDateUnlockFromSession(session);
    }

    if (ctx.authHeader) {
      const member = await resolveOptionalHeavensMember(ctx.authHeader);
      if (member?.hasFullFolio || member?.hasDailyOracle) {
        const paidAt = new Date().toISOString();
        const unlockId = crypto.randomUUID();
        const unlockToken = signCustomDateUnlockToken({
          unlockId,
          userId: member.userId,
          source: 'member_entitlement',
          paidAt,
        });
        return {
          unlocked: true,
          freeForMember: true,
          unlockToken,
          paidAt,
          unlockId,
          source: 'member_entitlement',
        };
      }
    }

    throw Object.assign(Error('Provide a checkout sessionId or unlockToken to verify custom date unlock.'), { status: 400 });
  }

  async function sessionStatus(input = {}, ctx = {}) {
    const sessionId = String(input?.sessionId || '').trim();
    if (!/^cs_[A-Za-z0-9_]{6,200}$/.test(sessionId)) {
      throw Object.assign(Error('Invalid checkout session ID.'), { status: 400, code: 'INVALID_SESSION_ID' });
    }
    let session;
    try {
      session = await stripe.checkout.sessions.retrieve(sessionId);
    } catch (err) {
      if (err?.statusCode === 404 || err?.code === 'resource_missing') {
        throw Object.assign(Error('Checkout session not found.'), { status: 404 });
      }
      throw err;
    }
    const productType = session?.metadata?.product_type || null;
    const heavensProduct = session?.metadata?.heavens_product || null;
    if (!session || (productType !== 'pathfindr_print' && productType !== 'heavens_custom_date' && !heavensProduct)) {
      throw Object.assign(Error('Checkout session not found.'), { status: 404 });
    }
    if (settings.mode === 'live' && session.livemode === false) {
      throw Object.assign(Error('Checkout session environment mismatch.'), { status: 403 });
    }
    const paid = session.payment_status === 'paid';
    const out = {
      sessionId: session.id,
      status: session.status || (paid ? 'complete' : 'open'),
      paymentStatus: session.payment_status || 'unpaid',
      paid,
      heavensProduct,
      orderId: session.metadata?.print_order_id || null,
      unlocksFullFolio: session.metadata?.unlocks_full_folio === 'true',
      customerEmail: session.customer_details?.email || null,
    };
    if (heavensProduct === 'heavens_custom_date') {
      if (paid) {
        const verified = issueCustomDateUnlockFromSession(session);
        Object.assign(out, {
          unlocked: true,
          unlockToken: verified.unlockToken,
          paidAt: verified.paidAt,
          unlockId: verified.unlockId,
        });
      } else {
        out.unlocked = false;
      }
    } else if (productType === 'pathfindr_print') {
      if (paid && out.unlocksFullFolio) {
        const paidAt = Number.isFinite(Number(session.created))
          ? new Date(Number(session.created) * 1000).toISOString()
          : new Date().toISOString();
        out.unlocked = true;
        out.unlockToken = signCustomDateUnlockToken({
          unlockId: out.orderId || session.id,
          sessionId: session.id,
          userId: session.metadata?.heavens_user_id || null,
          source: 'physical_order_unlock',
          paidAt,
        });
      }
      if (input?.id && input?.token && input.id === session.metadata?.print_order_id) {
        try {
          out.orderStatus = await status({ id: input.id, token: input.token });
          out.receiptUrl = `${settings.origin}/prints/receipt?id=${encodeURIComponent(input.id)}&token=${encodeURIComponent(input.token)}&source=heavens`;
        } catch {}
      }
    }
    return out;
  }

  async function status(input, ctx = {}) {
    if (!input?.id && !input?.token && input?.sessionId) {
      return sessionStatus(input, ctx);
    }
    if (!/^[\da-f-]{36}$/i.test(input.id || '') || !/^[\da-f]{64}$/i.test(input.token || '')) throw Object.assign(Error('Order not found.'), { status: 404 });
    const result = await db.from('print_orders').select('*').eq('id', input.id).eq('token_hash', hash(input.token)).single(); if (!result.data) throw Object.assign(Error('Order not found.'), { status: 404 });
    const order = result.data;
    if(settings.mode==='live'&&order.design.deliveryFormat==='canvas'&&env.PRINTS_ALLOW_CANVAS_ORDERS!=='true')throw Object.assign(Error('Canvas production is awaiting sample verification.'),{status:503});
    let tracking=[],supplierStage=null;
    const itemWord = order.design.heavensProduct === 'heavens_tarot'
      ? 'tarot card order'
      : order.design.heavensProduct === 'heavens_tee'
        ? 'heavyweight tee'
        : 'print';
    const pendingStudioDispatch = order.status === 'needs_attention' && order.design?.fulfillment && order.design.fulfillment.submitted === false;
    let message = {
      preparing: 'Your artwork is being prepared.',
      awaiting_payment: 'Payment has not been confirmed. If you just paid, refresh in a moment.',
      paid: `Payment received. We’re checking your artwork before production. We’ll email you when your ${itemWord} ships.`,
      needs_attention: pendingStudioDispatch
        ? `Payment received. Your ${itemWord} is queued with our studio for custom made-to-order dispatch. We’ll email you as soon as carrier tracking is issued.`
        : `Payment received. Your ${itemWord} needs a studio review. Contact help@pathfindr.world with your payment receipt.`,
      submitted: `Payment received. Your ${itemWord} has been submitted to our production partner.`,
    }[order.status] || 'Your order is being reviewed.';
    if(order.prodigi_order_id){try{const latest=await prodigi(`/orders/${encodeURIComponent(order.prodigi_order_id)}`);supplierStage=latest.order?.status?.stage;
      tracking=(latest.order?.shipments||[]).map(s=>{let url=null;try{const parsed=new URL(s.tracking?.url);if(parsed.protocol==='https:')url=parsed.href;}catch{}return {status:s.status||'',url,number:s.tracking?.number||''};});
      if(tracking.some(s=>s.status==='Shipped'))message='Your print has shipped. Follow the carrier link below when tracking is available.';
      else if(supplierStage==='Complete')message='Production is complete. Tracking is shown below when supplied by the carrier.';
      if(supplierStage==='Cancelled')message='Production was cancelled. Contact us to confirm your refund status.';
    }catch{/* The saved order remains available if supplier tracking is temporarily unavailable. */}}
    if (['heavens_tee', 'heavens_tarot'].includes(order.design.heavensProduct)) {
      const storedFulfillment = order.design.fulfillment || {};
      if (Array.isArray(storedFulfillment.tracking) && storedFulfillment.tracking.length) {
        tracking = storedFulfillment.tracking.map((t) => {
          let url = null;
          try { const parsed = new URL(t.url); if (parsed.protocol === 'https:') url = parsed.href; } catch {}
          return { status: t.status || 'Shipped', carrier: t.carrier || '', url, number: t.number || '' };
        });
        supplierStage = storedFulfillment.status || (tracking.some((t) => /delivered/i.test(t.status)) ? 'Delivered' : 'Shipped');
      }
      if (!tracking.length && storedFulfillment.supplierOrderId) {
        if (order.design.heavensProduct === 'heavens_tee' && env.PRINTIFY_API_TOKEN) {
          try {
            const pfy = new Printify.PrintifyClient({ apiToken: env.PRINTIFY_API_TOKEN, shopId: storedFulfillment.shopId || env.PRINTIFY_SHOP_ID || CatalogSSOT.PRINTIFY_STORE_ID, fetcher, dryRun: false });
            const latest = await pfy.getOrder(storedFulfillment.supplierOrderId);
            supplierStage = latest?.status || supplierStage;
            tracking = Printify.extractPrintifyTracking(latest);
          } catch {}
        } else if (order.design.heavensProduct === 'heavens_tarot' && env.QPMN_API_TOKEN) {
          try {
            const qpmn = new Qpmn.QpmnClient({ apiToken: env.QPMN_API_TOKEN, storeId: storedFulfillment.storeId || env.QPMN_STORE_ID || CatalogSSOT.QPMN_STORE_ID, baseUrl: env.QPMN_API_BASE || Qpmn.QPMN_API_BASE, fetcher, dryRun: false });
            const latest = await qpmn.getOrderTracking(storedFulfillment.supplierOrderId);
            supplierStage = latest?.status || supplierStage;
            tracking = latest?.tracking || [];
          } catch {}
        }
      }
      if (tracking.some((t) => /delivered/i.test(t.status))) {
        message = `Your ${itemWord} has been delivered. Follow the carrier link below for delivery details.`;
      } else if (tracking.length) {
        message = `Your ${itemWord} has shipped. Follow the carrier link below when tracking is available.`;
      }
    }

    if (order.mode === 'sandbox') message = `TEST ORDER: no physical print will be produced. ${message}`;
    let purchase=null,artworkUrl=null,receiptUrl=null;
    if(order.mode==='live'&&order.stripe_session_id){
      try{
        const session=await stripe.checkout.sessions.retrieve(order.stripe_session_id,{expand:['payment_intent.latest_charge']});
        const charge=session.payment_intent?.latest_charge;
        if(session.livemode===true&&session.payment_status==='paid'&&session.client_reference_id===order.id&&session.metadata?.print_order_id===order.id&&charge&&charge.paid===true&&!charge.refunded&&!charge.disputed&&!charge.amount_refunded&&Number.isSafeInteger(session.amount_total)&&session.amount_total>0&&session.currency==='usd'){
          if(!order.design.heavensProduct || order.design.deliveryFormat==='digital'){
            try{const signed=await db.storage.from('print-artwork').createSignedUrl(order.asset_path,300);if(!signed.error)artworkUrl=signed.data.signedUrl;}catch{}
          }
          if(charge.receipt_url?.startsWith('https://'))receiptUrl=charge.receipt_url;
          purchase={eventId:'print_'+hash(order.stripe_session_id).slice(0,32),value:session.amount_total/100,currency:'USD',content_ids:[orderContentId(order)]};
        }
      }catch{ /* Receipt stays usable if advertising measurement cannot be verified. */ }
    }
    const tarotSummarySpec = order.design.heavensProduct === 'heavens_tarot' ? CatalogSSOT.resolveTarotEdition(order.design.tarotEdition) : null;
    const readyOrder = order.status === 'submitted' || Boolean(order.paid_at);
    const physicalUnlocksFolio = Boolean(order.design.heavensProduct && (order.item_total || order.total) >= FULL_FOLIO_PHYSICAL_UNLOCK_CENTS);
    if(order.design.deliveryFormat==='digital'&&order.status==='submitted')message='Your digital artwork is ready to download.';return { status: order.status, message, digital:order.design.deliveryFormat==='digital',ready:readyOrder,...(order.design.heavensProduct?{unlocksFullFolio:physicalUnlocksFolio,...(physicalUnlocksFolio&&readyOrder?{fullFolioUnlockUrl:'/heavens/?checkout=success&source=physical_order'}:{}),supplierRail:supplierRailForOrder(order)}:{}),purchase,artworkUrl,receiptUrl,tracking,supplierStage,summary:{island:order.design.title,edition:order.design.heavensProduct==='heavens_tarot'?'Map of the Heavens · Heavyweight Tarot Card':order.design.heavensProduct==='heavens_tee'?'Map of the Heavens · Heavyweight Tee':order.design.heavensProduct==='heavens_poster'?'Map of the Heavens · Celestial Plate':order.design.studioEdition?'Studio geology edition':order.design.memoryLayout?'Personal atlas':'Island map',size:order.design.heavensProduct==='heavens_tarot'?(tarotSummarySpec?.label||order.design.tarotSize||'5×7"'):order.design.heavensProduct==='heavens_tee'?`${order.size} · ${order.design.shirtColorName||order.design.shirtColor}`:(HEAVENS_POSTER_PRICES[order.size]?.label||Renderer.sizes[order.size]?.label||StudioEditions.sizeLabel(order.size)||order.size),...(order.design.inkColor?{inkColor:order.design.inkColor}:{}),palette:order.design.heavensProduct?(CatalogSSOT.PLATE_THEMES[order.design.preset]?.name||order.design.preset||'1850 Asa Smith Archival'):order.design.studioEdition?'Archival relief':(Renderer.themes[order.design.theme]?.name||order.design.theme),format:order.design.deliveryFormat||'print',paper:order.design.paperType||'fine-art',frame:order.design.deliveryFormat==='framed'?order.design.frameColor:null,totalBeforeTax:order.total,currency:'USD'} };
  }
  async function download(input){
    const state=await status(input);if(!state.ready)throw Object.assign(Error('Your paid artwork is not ready.'),{status:403});
    const result=await db.from('print_orders').select('*').eq('id',input.id).eq('token_hash',hash(input.token)).single();
    const paid=await stripe.checkout.sessions.retrieve(result.data.stripe_session_id,{expand:['payment_intent.latest_charge']});const charge=paid.payment_intent?.latest_charge;if(paid.payment_status!=='paid'||!charge||charge.refunded||charge.disputed||charge.amount_refunded>0)throw Object.assign(Error('This payment is not eligible for a download. Contact help@pathfindr.world.'),{status:403});
    const ext=result.data.asset_path?.endsWith('.jpg')||result.data.design.deliveryFormat==='canvas'?'jpg':'png';
    const asset=await db.storage.from('print-artwork').createSignedUrl(result.data.asset_path,300,{download:`pathfindr-${result.data.design.studioEdition||result.data.design.city}-${result.data.design.tarotSize||result.data.size}-${result.data.id}.${ext}`});if(asset.error)throw Error('Download temporarily unavailable.');return{url:asset.data.signedUrl};
  }

  async function controlledOrder(input,kind) {
    if(!input||!/^[a-f0-9-]{36}$/i.test(input.id||''))throw Object.assign(Error('Invalid order link.'),{status:403});
    const result=await db.from('print_orders').select('*').eq('id',input.id).single();const order=result.data;
    if(result.error||!order||order.mode!==settings.mode||!validKey(kind,order,input.key))throw Object.assign(Error('Invalid order link.'),{status:403});
    return order;
  }
  async function reviewOrder(input) {
    const order=await controlledOrder(input,'review');
    if(!order.paid_at||order.design.deliveryFormat==='digital')throw Object.assign(Error('This order is not awaiting print review.'),{status:409});
    const session=await stripe.checkout.sessions.retrieve(order.stripe_session_id,{expand:['payment_intent.latest_charge']});
    const charge=session.payment_intent?.latest_charge;
    if(session.payment_status!=='paid'||!charge||charge.refunded||charge.disputed||charge.amount_refunded>0)throw Object.assign(Error('Payment is refunded, disputed, or unpaid. Do not print.'),{status:409});
    fulfillmentPayload(order,session,'review',env);
    if(input.action==='approve') {
      if(input.confirmed!==true)throw Object.assign(Error('Confirm the artwork before printing.'),{status:400});
      const asset=await db.storage.from('print-artwork').createSignedUrl(order.asset_path,300);if(asset.error)throw Error('Saved artwork is unavailable. Do not print.');
      await stripe.checkout.sessions.update(session.id,{metadata:{pf_approved_at:new Date().toISOString(),pf_approved_design:order.design_hash}});
      return fulfill(session,{approved:true});
    }
    const asset=await db.storage.from('print-artwork').createSignedUrl(order.asset_path,300);if(asset.error)throw Error('Saved artwork is unavailable.');
    const extraArtworks = [];
    if (order.design?.frontAssetPath) {
      const signedFront = await db.storage.from('print-artwork').createSignedUrl(order.design.frontAssetPath, 300);
      if (!signedFront.error && signedFront.data?.signedUrl) {
        extraArtworks.push({ role: 'front_magic_square', url: signedFront.data.signedUrl });
      }
    }
    let backArtwork = null;
    if (order.design?.backAssetPath) {
      const signedBack = await db.storage.from('print-artwork').createSignedUrl(order.design.backAssetPath, 300);
      if (!signedBack.error && signedBack.data?.signedUrl) {
        backArtwork = signedBack.data.signedUrl;
        extraArtworks.push({ role: 'tarot_back', url: signedBack.data.signedUrl });
      }
    }
    if (Array.isArray(order.design?.extraAssetPaths)) {
      for (let idx = 0; idx < Math.min(2, order.design.extraAssetPaths.length); idx++) {
        const signedExtra = await db.storage.from('print-artwork').createSignedUrl(order.design.extraAssetPaths[idx], 300);
        if (!signedExtra.error && signedExtra.data?.signedUrl) {
          extraArtworks.push({ role: `card_${idx + 2}`, url: signedExtra.data.signedUrl });
        }
      }
    }
    const supplierRail = supplierRailForOrder(order);
    const supplierOrderId = order.prodigi_order_id || order.design?.fulfillment?.supplierOrderId || null;
    const isNonProdigi = ['heavens_tee', 'heavens_tarot'].includes(order.design?.heavensProduct);
    const submitted = Boolean(
      order.prodigi_order_id ||
      (isNonProdigi
        ? order.design?.fulfillment?.submitted === true
        : (supplierOrderId || order.status === 'submitted'))
    );
    const studioDispatchRequired = Boolean(isNonProdigi && order.design?.fulfillment && order.design.fulfillment.submitted === false);
    const dispatchReason = order.design?.fulfillment?.reason || null;
    const personalization = order.design?.heavensProduct ? {
      heavensProduct: order.design.heavensProduct,
      birthDate: order.design.birthDate || '',
      birthTime: order.design.birthTime || '',
      birthLocation: order.design.birthLocation || '',
      sunSign: order.design.sunSign || '',
      moonSign: order.design.moonSign || '',
      risingSign: order.design.risingSign || '',
      preset: order.design.preset || '',
      skyVeil: order.design.skyVeil || '',
      pattern: order.design.pattern || '',
      focusedConstellations: Array.isArray(order.design.focusedConstellations) ? order.design.focusedConstellations : [],
      tarotEdition: order.design.tarotEdition || null,
      tarotSize: order.design.tarotSize || null,
      blankName: order.design.blankName || null,
      shirtColorName: order.design.shirtColorName || null,
      frontLockup: order.design.frontLockup || null,
    } : null;
    return {
      id: order.id,
      title: order.design.title,
      size: order.design.tarotSize || order.size,
      sku: order.sku,
      finish: order.design.deliveryFormat,
      paper: order.design.paperType,
      frame: order.design.frameColor,
      status: order.status,
      submitted,
      studioDispatchRequired,
      dispatchReason,
      supplierRail,
      supplierOrderId,
      heavensProduct: order.design.heavensProduct || null,
      personalization,
      artwork: asset.data.signedUrl,
      ...(backArtwork ? { backArtwork } : {}),
      extraArtworks,
      customer: recipient(session),
      total: session.amount_total,
      currency: session.currency,
    };
  }
  async function shipment(input) {
    const order = await controlledOrder(input, 'shipping');
    if (input.provider === 'qpmn' || order.design?.heavensProduct === 'heavens_tarot') {
      const nowIso = new Date().toISOString();
      const prevFulfillment = order.design?.fulfillment || {};
      let trackingList = Qpmn.extractQpmnTracking(input.payload || {});
      if (!trackingList.length && prevFulfillment.supplierOrderId && env.QPMN_API_TOKEN) {
        const qpmnClient = new Qpmn.QpmnClient({
          apiToken: env.QPMN_API_TOKEN,
          storeId: prevFulfillment.storeId || env.QPMN_STORE_ID || CatalogSSOT.QPMN_STORE_ID,
          baseUrl: env.QPMN_API_BASE || Qpmn.QPMN_API_BASE,
          fetcher,
          dryRun: false,
        });
        const remote = await qpmnClient.getOrderTracking(prevFulfillment.supplierOrderId);
        trackingList = remote?.tracking || [];
      }
      if (!trackingList.length) return { pending: true, provider: 'qpmn' };
      const prevTracking = Array.isArray(prevFulfillment.tracking) ? prevFulfillment.tracking : [];
      const mergedTracking = [...prevTracking];
      for (const item of trackingList) {
        const idx = mergedTracking.findIndex((t) => (item.number && t.number === item.number) || (item.url && t.url === item.url));
        const normalized = { ...item, updatedAt: nowIso };
        if (idx >= 0) mergedTracking[idx] = normalized;
        else mergedTracking.push(normalized);
      }
      const delivered = trackingList.some((t) => /delivered/i.test(t.status || '')) || /delivered/i.test(String(input.payload?.status || input.payload?.event || ''));
      const nextDesign = {
        ...order.design,
        fulfillment: {
          ...prevFulfillment,
          supplier: 'qpmn',
          status: delivered ? 'Delivered' : 'Shipped',
          tracking: mergedTracking,
          updatedAt: nowIso,
        },
      };
      const saved = await db.from('print_orders').update({ design: nextDesign }).eq('id', order.id);
      if (saved.error) throw Error('QPMN tracking could not be recorded.');
      if (!sendShipping) throw Error('Shipping email is not configured.');
      const session = await stripe.checkout.sessions.retrieve(order.stripe_session_id);
      for (const item of trackingList) {
        const shipKey = String(item.number || item.url || order.id);
        await notifyOnce(
          session,
          `pf_qpmn_${delivered ? 'deliv' : 'ship'}_` + hash(shipKey).slice(0, 16),
          () => sendShipping({
            id: order.id,
            shipmentId: `${delivered ? 'deliv' : 'ship'}-${shipKey}`,
            to: session.customer_details?.email,
            title: order.design.title,
            tracking: item.url || undefined,
            number: item.number || undefined,
            carrier: item.carrier || undefined,
            sandbox: settings.mode === 'sandbox',
            productKind: 'heavens_tarot',
            delivered,
          })
        );
      }
      return { checked: true, provider: 'qpmn', trackingCount: mergedTracking.length };
    }
    if(!order.prodigi_order_id)throw Error('Supplier submission is still being recorded. Retry.');
    const result=await prodigi('/orders/'+encodeURIComponent(order.prodigi_order_id));const remote=result.order;
    if(!remote||remote.id!==order.prodigi_order_id)throw Error('Supplier order mismatch.');
    const shipped=(remote.shipments||[]).filter(s=>s.status==='Shipped'&&s.id);
    if(!shipped.length)return {pending:true};
    if(!sendShipping)throw Error('Shipping email is not configured.');
    const session=await stripe.checkout.sessions.retrieve(order.stripe_session_id);
    for(const item of shipped){let tracking;try{const url=new URL(item.tracking?.url);if(url.protocol==='https:')tracking=url.href;}catch{}
      await notifyOnce(session,'pf_ship_'+hash(item.id).slice(0,16),()=>sendShipping({id:order.id,shipmentId:item.id,to:session.customer_details?.email,title:order.design.title,tracking,number:item.tracking?.number,sandbox:settings.mode==='sandbox',productKind:order.design.heavensProduct}));
    }
    return {checked:true};
  }
  return { quote, heavensQuote, checkout, fulfill, status, sessionStatus, verifyCustomDateUnlock, download, assertAvailable, assertHeavensAvailable, reviewOrder, shipment };
}
module.exports = { applyCoupon, product, catalog, countries, environment, quotePrice, supplierBudgetFor, shippingMethodFor, fulfillmentPayload, createService, hash, CatalogSSOT, HEAVENS_POSTER_PRICES, HEAVENS_TEE_SPECS, HEAVENS_TAROT_SPECS, FULL_FOLIO_PHYSICAL_UNLOCK_CENTS, CUSTOM_DATE_UNLOCK_CENTS, normalizeCheckoutUiMode, resolveStripePublishableKey, validateHeavensSelection, parseHeavensArtworkDataUrl, isSizeCheckConstraintError, supplierRailForOrder };
