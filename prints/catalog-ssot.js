'use strict';
/**
 * Pathfindr — Single Source of Truth (SSOT) Catalog for Map of the Heavens Merch
 * ==============================================================================
 * UMD module: works cleanly in Node.js (`require('./prints/catalog-ssot.js')`),
 * browser globals (`window.PathfindrCatalogSSOT`), and ES modules (re-exported via
 * `prints/catalog-ssot.mjs`).
 *
 * Authoritative source for:
 *   - `heavens_tarot`  (5×7 Heavyweight Gold-Foil Tarot Cards · QPMN Store 934706119)
 *   - `heavens_poster` (Archival Sky Plate Prints · Prodigi v4 API)
 *   - `heavens_tee`    (Heavyweight Custom Birth-Sky + Magic Square Tees · Printify Store 30158966)
 *   - 8 Plate Themes, 4 Sky Styles/Veils (default `veiled`), 3 Celestial Artwork Patterns
 *   - Free Saved Skies limit (`10`), Full Folio unlock threshold (`$49`), Coupons
 */
(function (root, factory) {
  const mod = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = mod;
  }
  if (root) {
    root.PathfindrCatalogSSOT = mod;
  }
  if (typeof window !== 'undefined' && window !== root) {
    window.PathfindrCatalogSSOT = mod;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : null), function () {
  'use strict';

  const CATALOG_VERSION = '2026-12-19.1';
  const FREE_SAVED_SKIES_LIMIT = 10;
  const FULL_FOLIO_PHYSICAL_UNLOCK_CENTS = 4900;
  const CUSTOM_DATE_UNLOCK_CENTS = 100;
  const SUB_49_US_SHIPPING_CENTS = 695;
  const MAX_FOCUSED_CONSTELLATIONS = 12;

  const QPMN_STORE_ID = '934706119';
  const QPMN_STORE_SLUG = 'pathfindr-heavens';
  const PRINTIFY_STORE_ID = '30158966';
  const PRINTIFY_CC1717_BLUEPRINT_ID = 706;
  const PRINTIFY_MONSTER_DIGITAL_PROVIDER_ID = 29;

  const SUPPORTED_COUNTRIES = Object.freeze(['US', 'GB', 'CA', 'AU', 'DE', 'FR']);

  const ZODIAC_SIGNS = Object.freeze([
    'Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo',
    'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces',
  ]);

  const ZODIAC_SIGN_CODES = Object.freeze({
    Aries: 'ARI',
    Taurus: 'TAU',
    Gemini: 'GEM',
    Cancer: 'CNC',
    Leo: 'LEO',
    Virgo: 'VIR',
    Libra: 'LIB',
    Scorpio: 'SCO',
    Sagittarius: 'SGR',
    Capricorn: 'CAP',
    Aquarius: 'AQR',
    Pisces: 'PSC',
  });

  // ---------------------------------------------------------------------------
  // A. 5×7 Heavyweight Gold-Foil Tarot Cards (QPMN Store 934706119)
  // ---------------------------------------------------------------------------
  const HEAVENS_TAROT_EDITIONS = Object.freeze({
    'matte-350': Object.freeze({
      id: 'matte-350',
      label: '5×7" Rigid 350gsm Matte Tarot Card',
      shortLabel: '350gsm Rigid Matte',
      sku: 'HVN-TAROT-5X7-MATTE',
      supplierSku: 'QPMN-5X7-SL35-MATTE',
      retailCents: 1500,
      cogsCents: 1020,
      usShippingCents: 495,
      intlShippingCents: 1200,
      widthIn: 5,
      heightIn: 7,
      widthPx: 1500,
      heightPx: 2100,
      dpi: 300,
      cardCount: 1,
      dbSize: '5x7',
      paperType: 'tarot-matte-350',
      finishSpec: 'Rigid 350gsm archival matte cardstock (0.42 mm) with rounded tarot corners',
      tiktokEligible: true,
    }),
    'foil-400': Object.freeze({
      id: 'foil-400',
      label: '5×7" 400gsm 22k Gold-Foil Gilded Tarot Card',
      shortLabel: '400gsm 22k Gold-Foil',
      sku: 'HVN-TAROT-5X7-FOIL',
      supplierSku: 'QPMN-5X7-400GSM-FOIL',
      retailCents: 1800,
      cogsCents: 1300,
      usShippingCents: 495,
      intlShippingCents: 1200,
      widthIn: 5,
      heightIn: 7,
      widthPx: 1500,
      heightPx: 2100,
      dpi: 300,
      cardCount: 1,
      dbSize: '5x7',
      paperType: 'tarot-foil-400',
      finishSpec: 'Heirloom 400gsm heavyweight cardstock with 22k gold-foil stamping & gilded edge finish',
      tiktokEligible: true,
    }),
    'folio-3': Object.freeze({
      id: 'folio-3',
      label: '3-Card Personalized Natal Foil Folio (Sun / Moon / Rising)',
      shortLabel: '3-Card Natal Foil Folio',
      sku: 'HVN-TAROT-3CARD-SET',
      supplierSku: 'QPMN-TAROT-3C-FOIL',
      retailCents: 3900,
      cogsCents: 1600,
      usShippingCents: 695,
      intlShippingCents: 1400,
      widthIn: 5,
      heightIn: 7,
      widthPx: 1500,
      heightPx: 2100,
      dpi: 300,
      cardCount: 3,
      dbSize: '5x7-3pack',
      paperType: 'tarot-foil-folio-3',
      finishSpec: 'Collector 3-card 5×7" 400gsm 22k gold-foil tarot folio (Sun, Moon & Rising plates)',
      tiktokEligible: true,
    }),
  });

  const HEAVENS_TAROT = Object.freeze({
    productKind: 'heavens_tarot',
    supplier: 'qpmn',
    storeId: QPMN_STORE_ID,
    storeSlug: QPMN_STORE_SLUG,
    defaultEdition: 'foil-400',
    freeUsShippingThresholdCents: FULL_FOLIO_PHYSICAL_UNLOCK_CENTS,
    editions: HEAVENS_TAROT_EDITIONS,
  });

  // ---------------------------------------------------------------------------
  // B. Archival Sky Plate Prints (Prodigi v4 API)
  //    Verification notes (see `prints/server/supplier-catalog.cjs`):
  //      - `prodigiApiVerified: true` (live Prodigi v4 /products + /quotes verified):
  //        GLOBAL-FAP-8X10/12X16/16X20/18X24/24X36,
  //        GLOBAL-HPR-8X10/12X16/16X20/18X24/24X36,
  //        GLOBAL-CFP-8X10/12X16/16X20/18X24/24X36.
  //      - Gated (`goldFoilEnabled: false`, `prodigiApiVerified: false`):
  //        ART-FOIL-GOL-8X10/12X16/16X20/18X24, FRA-CLA-FOIL-GOL-16X20
  //        (disabled in storefront & checkout until 600 DPI spot-foil mask is verified end-to-end).
  // ---------------------------------------------------------------------------
  const ALL_FRAME_COLORS = Object.freeze(['black', 'natural', 'brown', 'white', 'gold']);
  const FRAME_COLORS_NO_GOLD = Object.freeze(['black', 'natural', 'brown', 'white']);

  const HEAVENS_POSTER_SIZES = Object.freeze({
    '8x10': Object.freeze({
      id: '8x10',
      label: '8×10" Altar Plate',
      shortLabel: '8×10"',
      fineArt: 2900,
      cotton: 3900,
      goldFoil: 5400,
      framed: 8900,
      framedGoldFoil: null,
      widthIn: 8,
      heightIn: 10,
      widthPx: 2400,
      heightPx: 3000,
      frameColors: ALL_FRAME_COLORS,
      skus: Object.freeze({
        fineArt: 'GLOBAL-FAP-8X10',
        cotton: 'GLOBAL-HPR-8X10',
        goldFoil: 'ART-FOIL-GOL-8X10',
        framed: 'GLOBAL-CFP-8X10',
      }),
      cogsCents: Object.freeze({
        fineArt: 1800,
        cotton: 2385,
        goldFoil: 2600,
        framed: 3900,
      }),
      tiktokEligible: true,
    }),
    '12x16': Object.freeze({
      id: '12x16',
      label: '12×16" Archival Plate',
      shortLabel: '12×16"',
      fineArt: 5900,
      cotton: 7400,
      goldFoil: 8900,
      framed: 11900,
      framedGoldFoil: null,
      widthIn: 12,
      heightIn: 16,
      widthPx: 3600,
      heightPx: 4800,
      frameColors: ALL_FRAME_COLORS,
      skus: Object.freeze({
        fineArt: 'GLOBAL-FAP-12X16',
        cotton: 'GLOBAL-HPR-12X16',
        goldFoil: 'ART-FOIL-GOL-12X16',
        framed: 'GLOBAL-CFP-12X16',
      }),
      cogsCents: Object.freeze({
        fineArt: 2585,
        cotton: 3085,
        goldFoil: 2985,
        framed: 4600,
      }),
      tiktokEligible: true,
    }),
    '16x20': Object.freeze({
      id: '16x20',
      label: '16×20" Signature Folio',
      shortLabel: '16×20"',
      fineArt: 7900,
      cotton: 9400,
      goldFoil: 11900,
      framed: 14900,
      framedGoldFoil: 17900,
      widthIn: 16,
      heightIn: 20,
      widthPx: 4800,
      heightPx: 6000,
      frameColors: ALL_FRAME_COLORS,
      skus: Object.freeze({
        fineArt: 'GLOBAL-FAP-16X20',
        cotton: 'GLOBAL-HPR-16X20',
        goldFoil: 'ART-FOIL-GOL-16X20',
        framed: 'GLOBAL-CFP-16X20',
        framedGoldFoil: 'FRA-CLA-FOIL-GOL-16X20',
      }),
      cogsCents: Object.freeze({
        fineArt: 2735,
        cotton: 3335,
        goldFoil: 3485,
        framed: 5400,
        framedGoldFoil: 6800,
      }),
      tiktokEligible: true,
    }),
    '18x24': Object.freeze({
      id: '18x24',
      label: '18×24" Grand Celestial',
      shortLabel: '18×24"',
      fineArt: 9900,
      cotton: 11400,
      goldFoil: 13900,
      framed: 17900,
      framedGoldFoil: null,
      widthIn: 18,
      heightIn: 24,
      widthPx: 5400,
      heightPx: 7200,
      frameColors: ALL_FRAME_COLORS,
      skus: Object.freeze({
        fineArt: 'GLOBAL-FAP-18X24',
        cotton: 'GLOBAL-HPR-18X24',
        goldFoil: 'ART-FOIL-GOL-18X24',
        framed: 'GLOBAL-CFP-18X24',
      }),
      cogsCents: Object.freeze({
        fineArt: 2995,
        cotton: 3695,
        goldFoil: 4195,
        framed: 6600,
      }),
      tiktokEligible: true,
    }),
    '24x36': Object.freeze({
      id: '24x36',
      label: '24×36" Statement Wall Plate',
      shortLabel: '24×36"',
      fineArt: 13900,
      cotton: 17900,
      goldFoil: null,
      framed: 28900,
      framedGoldFoil: null,
      widthIn: 24,
      heightIn: 36,
      widthPx: 7200,
      heightPx: 10800,
      // Verified against prints/server/supplier-catalog.cjs: GLOBAL-CFP-24X36 omits 'gold'
      frameColors: FRAME_COLORS_NO_GOLD,
      skus: Object.freeze({
        fineArt: 'GLOBAL-FAP-24X36',
        cotton: 'GLOBAL-HPR-24X36',
        framed: 'GLOBAL-CFP-24X36',
      }),
      cogsCents: Object.freeze({
        fineArt: 3895,
        cotton: 5295,
        framed: 10200,
      }),
      tiktokEligible: true,
    }),
  });

  const HEAVENS_POSTER = Object.freeze({
    productKind: 'heavens_poster',
    supplier: 'prodigi',
    defaultSize: '16x20',
    defaultFormat: 'print',
    defaultPaperType: 'fine-art',
    defaultFrameColor: 'black',
    goldFoilEnabled: false,
    allFrameColors: ALL_FRAME_COLORS,
    sub49UsShippingCents: SUB_49_US_SHIPPING_CENTS,
    freeUsShippingThresholdCents: FULL_FOLIO_PHYSICAL_UNLOCK_CENTS,
    sizes: HEAVENS_POSTER_SIZES,
  });

  // ---------------------------------------------------------------------------
  // C. Heavyweight Custom Birth-Sky + 4×4 Arcane Magic Square Tees (Printify 30158966)
  // ---------------------------------------------------------------------------
  const TEE_COLOR_SWATCHES = Object.freeze({
    pepper:      Object.freeze({ id: 'pepper',      label: 'Pepper',    bg: '#403e3c', ink: '#f2d27a', inkPolarity: 'dark',  border: '#5a5754' }),
    black:       Object.freeze({ id: 'black',       label: 'Black',     bg: '#1d1e21', ink: '#f6d479', inkPolarity: 'dark',  border: '#353742' }),
    navy:        Object.freeze({ id: 'navy',        label: 'Navy',      bg: '#1e2b3f', ink: '#f2d27a', inkPolarity: 'dark',  border: '#304569' }),
    ivory:       Object.freeze({ id: 'ivory',       label: 'Ivory',     bg: '#efe5d3', ink: '#252019', inkPolarity: 'light', border: '#c5b9a2' }),
    moss:        Object.freeze({ id: 'moss',        label: 'Moss',      bg: '#45503d', ink: '#f2d27a', inkPolarity: 'dark',  border: '#607056' }),
    espresso:    Object.freeze({ id: 'espresso',    label: 'Espresso',  bg: '#4a352e', ink: '#f2d27a', inkPolarity: 'dark',  border: '#6b4e44' }),
    blossom:     Object.freeze({ id: 'blossom',     label: 'Blossom',   bg: '#e7bec8', ink: '#252019', inkPolarity: 'light', border: '#c99ba6' }),
    charcoal:    Object.freeze({ id: 'charcoal',    label: 'Charcoal',  bg: '#2d3036', ink: '#f2d27a', inkPolarity: 'dark',  border: '#525660' }),
    'off-white': Object.freeze({ id: 'off-white',   label: 'Off-White', bg: '#f0eadc', ink: '#241e18', inkPolarity: 'light', border: '#cbc0ab' }),
    // Legacy aliases mapped cleanly to canonical labels
    midnight:    Object.freeze({ id: 'navy',        label: 'Navy',      bg: '#1e2b3f', ink: '#f4d278', inkPolarity: 'dark',  border: '#2e4166' }),
    obsidian:    Object.freeze({ id: 'black',       label: 'Black',     bg: '#1d1e21', ink: '#f6d479', inkPolarity: 'dark',  border: '#353742' }),
    indigo:      Object.freeze({ id: 'navy',        label: 'Navy',      bg: '#1e2b3f', ink: '#f4d278', inkPolarity: 'dark',  border: '#2e4166' }),
    bone:        Object.freeze({ id: 'ivory',       label: 'Ivory',     bg: '#efe5d3', ink: '#252019', inkPolarity: 'light', border: '#c5b9a2' }),
  });

  const TEE_COLOR_LABELS = Object.freeze(
    Object.fromEntries(Object.entries(TEE_COLOR_SWATCHES).map(([k, v]) => [k, v.label]))
  );

  const HEAVENS_TEE_BLANKS = Object.freeze({
    'CC-1717': Object.freeze({
      id: 'CC-1717',
      name: 'Comfort Colors 1717 (6.1 oz Garment-Dyed)',
      spec: '100% ring-spun US cotton · double-needle collar, sleeves & hem',
      supplier: 'printify',
      shopId: PRINTIFY_STORE_ID,
      blueprintId: PRINTIFY_CC1717_BLUEPRINT_ID,
      printProviderId: PRINTIFY_MONSTER_DIGITAL_PROVIDER_ID,
      retailCents: 4900,
      trackARetailCents: 4900,
      trackBRetailCents: 4900,
      xxlSurcharge: 300,
      cogsCents: 2220,
      supplierCents: 2220,
      usShippingCents: 0,
      intlShippingCents: 1400,
      skuPrefix: 'HVN-TEE-CC1717',
      customSkuPrefix: 'HVN-CUSTOM-TEE-CC1717',
      colorways: Object.freeze(['pepper', 'black', 'navy', 'ivory', 'moss', 'espresso', 'blossom']),
      availableForCheckout: true,
      tiktokEligible: true,
    }),
    'SHAKA-SHMHSS': Object.freeze({
      id: 'SHAKA-SHMHSS',
      name: 'Shaka Wear SHMHSS (7.5 oz Max Heavyweight)',
      spec: '100% USA heavyweight cotton · 1" stretch-proof collar · double-needle',
      supplier: 'printify',
      shopId: PRINTIFY_STORE_ID,
      blueprintId: null,
      printProviderId: PRINTIFY_MONSTER_DIGITAL_PROVIDER_ID,
      retailCents: 5800,
      trackARetailCents: 5800,
      trackBRetailCents: 5800,
      xxlSurcharge: 300,
      cogsCents: 2614,
      supplierCents: 2614,
      usShippingCents: 0,
      intlShippingCents: 1400,
      skuPrefix: 'HVN-TEE-SHAKA',
      customSkuPrefix: 'HVN-CUSTOM-TEE-SHAKA',
      colorways: Object.freeze(['black', 'charcoal', 'navy', 'off-white']),
      availableForCheckout: false,
      tiktokEligible: false,
    }),
  });

  const HEAVENS_TEE = Object.freeze({
    productKind: 'heavens_tee',
    supplier: 'printify',
    storeId: PRINTIFY_STORE_ID,
    printProviderId: PRINTIFY_MONSTER_DIGITAL_PROVIDER_ID,
    defaultBlankId: 'CC-1717',
    defaultSize: 'L',
    defaultColor: 'pepper',
    sizes: Object.freeze(['S', 'M', 'L', 'XL', '2XL']),
    blanks: HEAVENS_TEE_BLANKS,
    colors: TEE_COLOR_LABELS,
    colorSwatches: TEE_COLOR_SWATCHES,
    signs: ZODIAC_SIGNS,
    signCodes: ZODIAC_SIGN_CODES,
    sub49UsShippingCents: SUB_49_US_SHIPPING_CENTS,
    shippingIntlCents: 1400,
  });

  // ---------------------------------------------------------------------------
  // D. Shared Visual & Commerce Constants
  // ---------------------------------------------------------------------------
  const PLATE_THEMES = Object.freeze({
    ASA_SMITH_1850: Object.freeze({
      id: 'ASA_SMITH_1850',
      name: '1850 Asa Smith Archival',
      shortName: 'Asa Smith 1850',
      paperHex: '#2d2c28',
      inkHex: '#dfd5bd',
      backdropHex: '#0e0e0d',
      accentHex: '#c8bea6',
      isLight: false,
    }),
    AHSOKA_HOLO: Object.freeze({
      id: 'AHSOKA_HOLO',
      name: 'Ahsoka Hologram',
      shortName: 'Holo Indigo',
      paperHex: '#020a10',
      inkHex: '#f6cc62',
      backdropHex: '#01060a',
      accentHex: '#48c6ef',
      isLight: false,
    }),
    GILDED_OBSIDIAN: Object.freeze({
      id: 'GILDED_OBSIDIAN',
      name: 'Gilded Obsidian Gold Foil',
      shortName: 'Gilded Obsidian',
      paperHex: '#202024',
      inkHex: '#f0be52',
      backdropHex: '#121215',
      accentHex: '#d9a441',
      isLight: false,
    }),
    ROSE_AMETHYST: Object.freeze({
      id: 'ROSE_AMETHYST',
      name: 'Archival Rose',
      shortName: 'Archival Rose',
      paperHex: '#6e4756',
      inkHex: '#fff8fa',
      backdropHex: '#24151c',
      accentHex: '#e6b8c7',
      isLight: false,
    }),
    DUNE_TAROT: Object.freeze({
      id: 'DUNE_TAROT',
      name: 'Dune Tarot',
      shortName: 'Dune Tarot',
      paperHex: '#26180d',
      inkHex: '#f5c56b',
      backdropHex: '#120b06',
      accentHex: '#d99b43',
      isLight: false,
    }),
    CELESTIAL_EMERALD: Object.freeze({
      id: 'CELESTIAL_EMERALD',
      name: 'Archival Sage',
      shortName: 'Archival Sage',
      paperHex: '#3a6855',
      inkHex: '#fffdf6',
      backdropHex: '#1b3329',
      accentHex: '#b8d8c8',
      isLight: false,
    }),
    CELESTIAL_SKY: Object.freeze({
      id: 'CELESTIAL_SKY',
      name: 'Archival Sky',
      shortName: 'Archival Sky',
      paperHex: '#396889',
      inkHex: '#ffffff',
      backdropHex: '#152836',
      accentHex: '#b4d6ee',
      isLight: false,
    }),
    ARCHIVAL_SUN: Object.freeze({
      id: 'ARCHIVAL_SUN',
      name: 'Archival Sun',
      shortName: 'Archival Sun',
      paperHex: '#e8d278',
      inkHex: '#261d10',
      backdropHex: '#bfaa54',
      accentHex: '#594423',
      isLight: true,
    }),
  });

  const PLATE_THEME_IDS = Object.freeze(Object.keys(PLATE_THEMES));
  const DEFAULT_PLATE_THEME = 'ASA_SMITH_1850';

  const SKY_VEILS = Object.freeze({
    veiled: Object.freeze({
      id: 'veiled',
      label: 'Veiled Sky',
      description: 'Soft celestial figures veiled beneath crisp starlines and luminous magnitudes.',
      isDefault: true,
    }),
    focus: Object.freeze({
      id: 'focus',
      label: 'Focused Constellations',
      description: 'Spotlight your selected personal constellations while dimming the surrounding vault.',
      isDefault: false,
    }),
    stars: Object.freeze({
      id: 'stars',
      label: 'Pure Starfield',
      description: 'Clean astronomical star chart with coordinate graticule and zero mythic figures.',
      isDefault: false,
    }),
    figures: Object.freeze({
      id: 'figures',
      label: 'Engraved Figures',
      description: 'Full 19th-century Urania engraved constellation illustrations across the hemisphere.',
      isDefault: false,
    }),
  });

  const SKY_VEIL_IDS = Object.freeze(Object.keys(SKY_VEILS));
  const DEFAULT_SKY_VEIL = 'veiled';

  const ARTWORK_PATTERNS = Object.freeze({
    'classic-plate': Object.freeze({
      id: 'classic-plate',
      label: 'Classic Engraved Sky Plate',
      shortLabel: 'Classic Plate',
      description: 'Museum hemisphere projection with archival typography, horizon ticks, and coordinates.',
    }),
    'tarot-arcana': Object.freeze({
      id: 'tarot-arcana',
      label: 'Tarot Arcana Folio',
      shortLabel: 'Tarot Arcana',
      description: 'Ornate gilded tarot frame uniting your exact sky chart with classical zodiac sigils.',
    }),
    'magic-square': Object.freeze({
      id: 'magic-square',
      label: '4×4 Arcane Magic Square',
      shortLabel: 'Magic Square',
      description: 'Planetary talisman magic square paired with your exact birth-sky hemisphere.',
    }),
  });

  const ARTWORK_PATTERN_IDS = Object.freeze(Object.keys(ARTWORK_PATTERNS));
  const DEFAULT_ARTWORK_PATTERN = 'classic-plate';

  const COUPONS = Object.freeze({
    FOLIO10: Object.freeze({ code: 'FOLIO10', type: 'percent', percent: 10, heavensOnly: true, singleUse: false, requiresTier: 'full_folio', description: '10% lifetime off physical prints & merch for Early Access / Full Folio members' }),
    ORACLE15: Object.freeze({ code: 'ORACLE15', type: 'percent', percent: 15, heavensOnly: true, singleUse: false, requiresTier: 'daily_oracle', description: '15% off physical prints & merch for Daily Oracle members' }),
    MAHALO20: Object.freeze({ code: 'MAHALO20', type: 'percent', percent: 20, heavensOnly: false, singleUse: false, description: '20% off Pathfindr prints & merch' }),
    AQUAADVENTURE: Object.freeze({ code: 'AQUAADVENTURE', type: 'percent', percent: 25, heavensOnly: false, singleUse: false, description: '25% off partner promo' }),
  });

  // ---------------------------------------------------------------------------
  // Shared Helpers
  // ---------------------------------------------------------------------------
  function getPosterFrameColors(size) {
    const spec = HEAVENS_POSTER_SIZES[size];
    return spec ? spec.frameColors : ALL_FRAME_COLORS;
  }

  function resolvePosterSku(size, deliveryFormat = 'print', paperType = 'fine-art') {
    const spec = HEAVENS_POSTER_SIZES[size];
    if (!spec) return null;
    if (deliveryFormat === 'framed') {
      if (paperType === 'gold-foil') return spec.skus.framedGoldFoil || null;
      return spec.skus.framed || null;
    }
    if (paperType === 'gold-foil') return spec.skus.goldFoil || null;
    if (paperType === 'cotton') return spec.skus.cotton || null;
    return spec.skus.fineArt || null;
  }

  function resolvePosterRetailCents(size, deliveryFormat = 'print', paperType = 'fine-art') {
    const spec = HEAVENS_POSTER_SIZES[size];
    if (!spec) return null;
    if (deliveryFormat === 'framed') {
      return paperType === 'gold-foil' ? spec.framedGoldFoil : spec.framed;
    }
    if (paperType === 'gold-foil') return spec.goldFoil;
    if (paperType === 'cotton') return spec.cotton;
    return spec.fineArt;
  }

  function resolveTarotEdition(editionId) {
    const key = String(editionId || HEAVENS_TAROT.defaultEdition).trim().toLowerCase();
    return HEAVENS_TAROT_EDITIONS[key] || null;
  }

  function resolveTeeBlank(blankId) {
    const raw = String(blankId || HEAVENS_TEE.defaultBlankId).trim().toUpperCase();
    if (raw === 'SHAKA-SHMHSS' || raw === 'SHAKA-WEAR-SHMHSS' || raw === 'SHAKA') {
      return HEAVENS_TEE_BLANKS['SHAKA-SHMHSS'];
    }
    if (raw === 'CC-1717' || raw === 'CC1717') {
      return HEAVENS_TEE_BLANKS['CC-1717'];
    }
    return null;
  }

  function normalizePlateTheme(preset, fallback = DEFAULT_PLATE_THEME) {
    const key = String(preset || '').trim().toUpperCase();
    return Object.hasOwn(PLATE_THEMES, key) ? key : fallback;
  }

  function normalizeSkyVeil(veil, fallback = DEFAULT_SKY_VEIL) {
    const key = String(veil || '').trim().toLowerCase();
    return Object.hasOwn(SKY_VEILS, key) ? key : fallback;
  }

  function normalizeArtworkPattern(pattern, fallback = DEFAULT_ARTWORK_PATTERN) {
    const key = String(pattern || '').trim().toLowerCase();
    return Object.hasOwn(ARTWORK_PATTERNS, key) ? key : fallback;
  }

  function normalizeFocusedConstellations(raw) {
    if (!Array.isArray(raw)) return [];
    const seen = new Set();
    const out = [];
    for (const item of raw) {
      const clean = String(item || '').replace(/[<>]/g, '').trim().slice(0, 32);
      if (!clean || !/^[A-Za-z0-9 .'-]{2,32}$/.test(clean)) continue;
      const dedupeKey = clean.toLowerCase();
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      out.push(clean);
      if (out.length >= MAX_FOCUSED_CONSTELLATIONS) break;
    }
    return out;
  }

  function getPublicCatalog() {
    return {
      version: CATALOG_VERSION,
      currency: 'USD',
      freeSavedSkiesLimit: FREE_SAVED_SKIES_LIMIT,
      fullFolioUnlockCents: FULL_FOLIO_PHYSICAL_UNLOCK_CENTS,
      customDateUnlockCents: CUSTOM_DATE_UNLOCK_CENTS,
      sub49UsShippingCents: SUB_49_US_SHIPPING_CENTS,
      countries: [...SUPPORTED_COUNTRIES],
      products: {
        heavens_custom_date: {
          productKind: 'heavens_custom_date',
          sku: 'HVN-CUSTOM-DATE-UNLOCK',
          retailCents: CUSTOM_DATE_UNLOCK_CENTS,
          shippingCents: 0,
          deliveryFormat: 'digital',
          freeForMembers: true,
        },
        heavens_tarot: {
          productKind: 'heavens_tarot',
          defaultEdition: HEAVENS_TAROT.defaultEdition,
          freeUsShippingThresholdCents: FULL_FOLIO_PHYSICAL_UNLOCK_CENTS,
          editions: Object.fromEntries(
            Object.entries(HEAVENS_TAROT_EDITIONS).map(([k, v]) => [
              k,
              {
                id: v.id,
                label: v.label,
                shortLabel: v.shortLabel,
                sku: v.sku,
                retailCents: v.retailCents,
                usShippingCents: v.usShippingCents,
                intlShippingCents: v.intlShippingCents,
                widthIn: v.widthIn,
                heightIn: v.heightIn,
                cardCount: v.cardCount,
                finishSpec: v.finishSpec,
                tiktokEligible: v.tiktokEligible,
              },
            ])
          ),
        },
        heavens_poster: {
          productKind: 'heavens_poster',
          defaultSize: HEAVENS_POSTER.defaultSize,
          defaultFormat: HEAVENS_POSTER.defaultFormat,
          defaultPaperType: HEAVENS_POSTER.defaultPaperType,
          defaultFrameColor: HEAVENS_POSTER.defaultFrameColor,
          sub49UsShippingCents: SUB_49_US_SHIPPING_CENTS,
          freeUsShippingThresholdCents: FULL_FOLIO_PHYSICAL_UNLOCK_CENTS,
          sizes: Object.fromEntries(
            Object.entries(HEAVENS_POSTER_SIZES).map(([k, v]) => [
              k,
              {
                id: v.id,
                label: v.label,
                shortLabel: v.shortLabel,
                fineArt: v.fineArt,
                cotton: v.cotton,
                goldFoil: v.goldFoil,
                framed: v.framed,
                framedGoldFoil: v.framedGoldFoil,
                widthIn: v.widthIn,
                heightIn: v.heightIn,
                frameColors: [...v.frameColors],
                skus: { ...v.skus },
                tiktokEligible: v.tiktokEligible,
              },
            ])
          ),
        },
        heavens_tee: {
          productKind: 'heavens_tee',
          defaultBlankId: HEAVENS_TEE.defaultBlankId,
          defaultSize: HEAVENS_TEE.defaultSize,
          defaultColor: HEAVENS_TEE.defaultColor,
          sizes: [...HEAVENS_TEE.sizes],
          intlShippingCents: HEAVENS_TEE.shippingIntlCents,
          blanks: Object.fromEntries(
            Object.entries(HEAVENS_TEE_BLANKS).map(([k, v]) => [
              k,
              {
                id: v.id,
                name: v.name,
                spec: v.spec,
                retailCents: v.retailCents,
                xxlSurcharge: v.xxlSurcharge,
                usShippingCents: v.usShippingCents,
                intlShippingCents: v.intlShippingCents,
                colorways: [...v.colorways],
                tiktokEligible: v.tiktokEligible,
              },
            ])
          ),
          colorSwatches: Object.fromEntries(
            Object.entries(TEE_COLOR_SWATCHES)
              .filter(([k]) => !['midnight', 'obsidian', 'indigo', 'bone'].includes(k))
              .map(([k, v]) => [k, { id: v.id, label: v.label, bg: v.bg, ink: v.ink, border: v.border }])
          ),
        },
      },
      themes: PLATE_THEMES,
      defaultTheme: DEFAULT_PLATE_THEME,
      skyVeils: SKY_VEILS,
      defaultSkyVeil: DEFAULT_SKY_VEIL,
      patterns: ARTWORK_PATTERNS,
      defaultPattern: DEFAULT_ARTWORK_PATTERN,
    };
  }

  return Object.freeze({
    CATALOG_VERSION,
    FREE_SAVED_SKIES_LIMIT,
    FULL_FOLIO_PHYSICAL_UNLOCK_CENTS,
    CUSTOM_DATE_UNLOCK_CENTS,
    SUB_49_US_SHIPPING_CENTS,
    MAX_FOCUSED_CONSTELLATIONS,
    QPMN_STORE_ID,
    QPMN_STORE_SLUG,
    PRINTIFY_STORE_ID,
    PRINTIFY_CC1717_BLUEPRINT_ID,
    PRINTIFY_MONSTER_DIGITAL_PROVIDER_ID,
    SUPPORTED_COUNTRIES,
    ZODIAC_SIGNS,
    ZODIAC_SIGN_CODES,
    HEAVENS_TAROT,
    HEAVENS_TAROT_EDITIONS,
    HEAVENS_POSTER,
    HEAVENS_POSTER_SIZES,
    HEAVENS_TEE,
    HEAVENS_TEE_BLANKS,
    TEE_COLOR_SWATCHES,
    TEE_COLOR_LABELS,
    ALL_FRAME_COLORS,
    PLATE_THEMES,
    PLATE_THEME_IDS,
    DEFAULT_PLATE_THEME,
    SKY_VEILS,
    SKY_VEIL_IDS,
    DEFAULT_SKY_VEIL,
    ARTWORK_PATTERNS,
    ARTWORK_PATTERN_IDS,
    DEFAULT_ARTWORK_PATTERN,
    COUPONS,
    getPosterFrameColors,
    resolvePosterSku,
    resolvePosterRetailCents,
    resolveTarotEdition,
    resolveTeeBlank,
    normalizePlateTheme,
    normalizeSkyVeil,
    normalizeArtworkPattern,
    normalizeFocusedConstellations,
    getPublicCatalog,
  });
});
