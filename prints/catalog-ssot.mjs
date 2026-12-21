/**
 * ES Module re-export of Pathfindr's Single Source of Truth Catalog (`prints/catalog-ssot.js`).
 * Works natively in BOTH Node.js ESM and browser `<script type="module">` with zero duplication.
 */
import './catalog-ssot.js';

const SSOT = globalThis.PathfindrCatalogSSOT;

export default SSOT;

export const {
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
} = SSOT;
