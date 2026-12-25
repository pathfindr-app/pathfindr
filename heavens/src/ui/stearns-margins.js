/**
 * Map of the Heavens — Illuminated Esoteric Tarot Margin Folios Controller
 * ========================================================================
 * Powers the Desktop Left & Right Tarot Folio Inserts strictly OUTSIDE the
 * centered 16x20 engraved poster plate — with inline gutter expansion so
 * readings, field studies, and natal charts NEVER shroud or blur the poster!
 *
 * Left Margin (`#stearns-left`):
 *   1. Sky Veil bar (`Figures` / `Veiled` / `Pure Stars`)
 *   2. Live Esoteric Reading Insert (`READING`) with inline Deeper Reading
 *   3. Quiet Celestial Key (`CELESTIAL KEY`) with glowing bespoke SVG sigils
 *
 * Right Margin (`#stearns-right`):
 *   1. Field Study (`INSET A`) synced live to Andromeda (M31), all 88 constellations & planets
 *   2. Complete Plain-English Natal Folio (`NATAL CHART`) with inline Birth Inscription
 *      editor, Elemental Balance, all Angles/Planets/Nodes, Twelve Houses & plain Transits
 */

import { ENTITY_SLOTS } from "../contracts.js";
import {
  addBoundedSetKey,
  computeNatalHighlightState,
  getItemReadingKey,
  isExpandableReadingItem,
  makeReadingContextKey,
  makeWhyStorageKey,
  matchGlobalAspectItem,
  normalizeReadingKeyToken,
  resolveReadingRowAction,
} from "./reading-card-state.js";
import {
  ASPECT_EXPLAINERS,
  CHART_PRIMER_LESSONS,
  buildDailySkySynthesis,
  buildTransparentPlacementReading,
  buildTransparentTransitReading,
} from "../data/astrology-primer.js";
import {
  BODY_MEANINGS,
  HOUSE_MEANINGS,
  RETROGRADE_GUIDE,
  SIGN_MEANINGS,
  UI_LEXICON,
  describeElementBalance,
  describeNatalAspect,
  describeNatalPlacement,
  getBodyMeaning,
  getHouseMeaning,
  getSignMeaning,
  normalizeBodyKey,
} from "../data/esoteric-lexicon.js";
import { getActiveAndUpcomingAstronomicalEvents } from "../data/astronomical-events.js";
import { ZODIAC_SIGNS, computeAscendantAndMc, scanOutlookAlerts } from "../ephemeris/astrology.js";
import { formatLunarPhaseGlyph } from "./mobile-instruments.js";
import {
  COMPASS_ASPECTS,
  computeEclipticDeltaDeg,
  findCompassAspectForDelta,
  findIauConstellationForJ2000Vec,
  getAspectTone,
  mod360,
  normalizeCanonicalBodyName,
  normalizeCanonicalTargetId,
  projectJ2000ToLiveAltAz,
  toFiniteNumberOrNull,
} from "../ephemeris/compass-engine.js";
import {
  READING_HORIZONS,
  computeMultiHorizonReading,
  explainReadingItem,
  normalizeReadingHorizon,
} from "../ephemeris/readings-engine.js";
import { classifyLunarPhase, trueObliquityDeg } from "../ephemeris/ephemeris.js";
import {
  svgAspectAngleBadge,
  svgAspectGeometryWheel,
  svgRetrogradeLoopDiagram,
  syncReadingSvgInstruments,
} from "./aspect-geometry-inset.js";
import {
  CLUSTER_CODES_ORDERED,
  CLUSTER_PLATES,
  pickBestVisibleClusterCode,
  renderClusterInsetCanvas,
} from "./cluster-inset.js";
import { ROMAN_NUMERALS } from "./constellation-inspector.js";
import {
  svgBodyGlyph,
  svgLuminousMoon,
  svgRadiantSun,
  svgTarotDivider,
  svgTarotFrameCorners,
  svgUiGlyph,
  svgZodiacGlyph,
} from "./esoteric-glyphs.js";

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const CELESTIAL_KEY_ITEMS = Object.freeze([
  { key: "Sun",        label: "Sun",        entityIndex: ENTITY_SLOTS.PLANET_IDS.Sun },
  { key: "Moon",       label: "Moon",       entityIndex: ENTITY_SLOTS.PLANET_IDS.Moon },
  { key: "Mercury",    label: "Mercury",    entityIndex: ENTITY_SLOTS.PLANET_IDS.Mercury },
  { key: "Venus",      label: "Venus",      entityIndex: ENTITY_SLOTS.PLANET_IDS.Venus },
  { key: "Mars",       label: "Mars",       entityIndex: ENTITY_SLOTS.PLANET_IDS.Mars },
  { key: "Jupiter",    label: "Jupiter",    entityIndex: ENTITY_SLOTS.PLANET_IDS.Jupiter },
  { key: "Saturn",     label: "Saturn",     entityIndex: ENTITY_SLOTS.PLANET_IDS.Saturn },
  { key: "Uranus",     label: "Uranus",     entityIndex: ENTITY_SLOTS.PLANET_IDS.Uranus },
  { key: "Neptune",    label: "Neptune",    entityIndex: ENTITY_SLOTS.PLANET_IDS.Neptune },
  { key: "Pluto",      label: "Pluto",      entityIndex: ENTITY_SLOTS.PLANET_IDS.Pluto },
  { key: "Retrograde", label: "Retrograde", special: "retrograde" },
]);

const PREFERRED_INSET_TABS = ["And", "Tau", "Ori", "Gem", "Leo", "Sco", "Sgr", "Per"];

const READING_MODE_STORAGE_KEY = "pathfindr.heavens.readingMode.v1";

const COMPASS_DIRS_16 = Object.freeze([
  "N", "NNE", "NE", "ENE",
  "E", "ESE", "SE", "SSE",
  "S", "SSW", "SW", "WSW",
  "W", "WNW", "NW", "NNW",
]);

const SKY_WEATHER_PLANET_ORDER = Object.freeze([
  "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto",
]);

const NAKED_EYE_PLANET_SET = new Set(["Mercury", "Venus", "Mars", "Jupiter", "Saturn"]);
const TELESCOPIC_PLANET_SET = new Set(["Uranus", "Neptune", "Pluto"]);

const PLANET_ENTITY_ID_SET = new Set(
  CELESTIAL_KEY_ITEMS.filter((it) => it.entityIndex != null).map((it) => it.entityIndex)
);

const ELEMENT_SIGNS_TOOLTIPS = Object.freeze({
  Fire: "Fire signs: Aries, Leo, Sagittarius — energetic, initiating, expressive",
  Earth: "Earth signs: Taurus, Virgo, Capricorn — grounded, practical, steady",
  Air: "Air signs: Gemini, Libra, Aquarius — analytical, social, communicative",
  Water: "Water signs: Cancer, Scorpio, Pisces — intuitive, emotional, reflective",
});

const NATAL_ANGLE_DISPLAY_NAMES = Object.freeze({
  Sun: "Sun",
  Moon: "Moon",
  Ascendant: "Ascendant",
  Midheaven: "Midheaven",
  Descendant: "Descendant",
  IC: "IC",
  "ImumCoeli": "IC",
  "North Node": "North Node",
  "South Node": "South Node",
});

const RETROGRADE_PLAIN_EXPLAINER =
  "Apparent backward drift against the stars \u2014 a planet pauses at a Station before reversing or resuming direct motion.";

const RETROGRADE_KEY_TOOLTIP =
  "Planets appearing to drift backward from Earth\u2019s perspective \u2014 select to trace their orbital loop";

function readStoredReadingMode() {
  try {
    if (typeof localStorage !== "undefined") {
      const saved = localStorage.getItem(READING_MODE_STORAGE_KEY);
      if (saved === "global" || saved === "personal") return saved;
    }
  } catch {
    // Ignore storage access errors in restricted/SSR contexts
  }
  return "personal";
}

function writeStoredReadingMode(mode) {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(READING_MODE_STORAGE_KEY, mode);
    }
  } catch {
    // Ignore storage write errors in private/SSR contexts
  }
}

function formatAzBearing(azDeg) {
  const az = mod360(azDeg);
  if (az === null) return null;
  const dir = COMPASS_DIRS_16[Math.round(az / 22.5) % 16];
  return `${Math.round(az)}\u00b0 ${dir}`;
}

function formatDegMinInSign(degInSign) {
  const num = toFiniteNumberOrNull(degInSign);
  if (num === null) return "";
  const clamped = Math.max(0, Math.min(29.9999, num));
  const totalMin = Math.min(1799, Math.round(clamped * 60));
  const d = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${d}\u00b0${String(m).padStart(2, "0")}\u2032`;
}

function resolveZodiacFromLonPure(lonDeg) {
  const lonNum = toFiniteNumberOrNull(lonDeg);
  if (lonNum === null) return null;
  const norm = mod360(lonNum);
  if (norm === null) return null;
  const totalMin = Math.round(norm * 60) % 21600;
  const idx = Math.floor(totalMin / 1800) % 12;
  const minInSign = totalMin % 1800;
  const sign = ZODIAC_SIGNS[idx];
  if (!sign) return null;
  const d = Math.floor(minInSign / 60);
  const m = minInSign % 60;
  return {
    name: sign.name,
    element: sign.element,
    glyph: sign.glyph,
    degInSign: minInSign / 60,
    degFormatted: `${d}\u00b0${String(m).padStart(2, "0")}\u2032`,
  };
}

/**
 * Single Law-3-strict badge resolver for Reading, Natal Chart, and Mobile Aspects cards.
 * - Valid astrological aspect -> exact aspect badge (`svgAspectAngleBadge`).
 * - Station / Natal Retrograde -> Retrograde badge.
 * - Lunation -> true phase aspect (`New Moon` -> Conjunction, `Full Moon` -> Opposition,
 *   `First/Last Quarter` -> Square) or neutral astronomical lunation glyph if phase is indeterminate.
 * - Pure-astronomy / calendar items (`meteor_shower`, `ingress`, `sign_ingress`, `seasonal_marker`,
 *   `eclipse`, `occultation`, or any item without a valid `aspectName`) -> neutral astronomical
 *   glyph & label pill (NEVER an astrological `"Trine"` or `"120°"` badge!).
 */
function resolveCardBadgeSpec(it, { size = 27 } = {}) {
  const rawKind = String(it?.kind || "").trim().toLowerCase();
  const rawType = String(it?.type || "").trim().toLowerCase();
  const textHint = `${it?.phaseName || ""} ${it?.title || ""} ${it?.headline || ""}`.trim();

  if (
    rawKind === "station"
    || rawKind === "natal_retrograde"
    || rawType === "retrograde_active"
    || rawType === "station_retrograde"
    || rawType === "station_direct"
  ) {
    return {
      domain: "astrology",
      badgeKey: "Retrograde",
      toneClass: "warning",
      svgHtml: svgAspectAngleBadge("Retrograde", { size }),
    };
  }

  const rawAspect = typeof it?.aspectName === "string" ? it.aspectName.trim() : "";
  const aspectTone = rawAspect ? getAspectTone(rawAspect) : null;
  if (rawAspect && aspectTone) {
    return {
      domain: "astrology",
      badgeKey: rawAspect,
      toneClass: aspectTone === "tension" ? "tension" : "flow",
      svgHtml: svgAspectAngleBadge(rawAspect, { size }),
    };
  }

  if (rawKind === "lunation") {
    if (/\bnew\s+moon\b/i.test(textHint)) {
      return {
        domain: "astrology",
        badgeKey: "Conjunction",
        toneClass: "flow",
        svgHtml: svgAspectAngleBadge("Conjunction", { size }),
      };
    }
    if (/\bfull\s+moon\b/i.test(textHint)) {
      return {
        domain: "astrology",
        badgeKey: "Opposition",
        toneClass: "tension",
        svgHtml: svgAspectAngleBadge("Opposition", { size }),
      };
    }
    if (/\b(?:first|last|third)\s+quarter\b/i.test(textHint)) {
      return {
        domain: "astrology",
        badgeKey: "Square",
        toneClass: "tension",
        svgHtml: svgAspectAngleBadge("Square", { size }),
      };
    }
    return {
      domain: "astronomy",
      badgeKey: null,
      toneClass: "flow",
      svgHtml: `<span class="st-event-badge-pill" data-badge-domain="astronomy" title="Lunar phase event"><span aria-hidden="true">&#x263D;</span><span>LUNATION</span></span>`,
    };
  }

  // Pure astronomy / calendar events — strictly NO astrological aspect badge (Law 3)
  let tagLabel = "SKY EVENT";
  let glyphChar = "&#x2726;";
  if (rawKind === "meteor_shower" || /\bmeteor\b/i.test(textHint)) {
    tagLabel = "METEOR";
    glyphChar = "&#x2604;";
  } else if (rawKind === "ingress" || rawKind === "sign_ingress" || /\bingress|enters\b/i.test(textHint)) {
    tagLabel = "INGRESS";
    glyphChar = "&#x2192;";
  } else if (rawKind === "seasonal_marker" || /\bsolstice\b/i.test(textHint)) {
    tagLabel = /\bequinox\b/i.test(textHint) ? "EQUINOX" : "SOLSTICE";
    glyphChar = "&#x2600;";
  } else if (/\bequinox\b/i.test(textHint)) {
    tagLabel = "EQUINOX";
    glyphChar = "&#x2600;";
  } else if (rawKind === "eclipse" || /\beclipse\b/i.test(textHint)) {
    tagLabel = "ECLIPSE";
    glyphChar = "&#x25D0;";
  } else if (rawKind === "occultation" || /\boccultation\b/i.test(textHint)) {
    tagLabel = "OCCULT";
    glyphChar = "&#x25CE;";
  }

  return {
    domain: "astronomy",
    badgeKey: null,
    toneClass: "flow",
    svgHtml: `<span class="st-event-badge-pill" data-badge-domain="astronomy" title="Astronomical sky event"><span aria-hidden="true">${glyphChar}</span><span>${tagLabel}</span></span>`,
  };
}

function ensureStearnsMarginsWs3Styles() {
  if (typeof document === "undefined" || !document.head) return;
  if (document.getElementById("stearns-margins-ws3-styles")) return;
  const style = document.createElement("style");
  style.id = "stearns-margins-ws3-styles";
  style.textContent = `
    /* Reading Mode 2-Tab Underline Switcher (Unboxed Editorial) */
    .reading-mode-tabs {
      display: flex;
      align-items: center;
      gap: 18px;
      margin: 0 0 10px;
      padding: 0 0 1px;
      border-bottom: 1px solid var(--line-faint, rgba(232, 196, 104, 0.16));
    }
    .reading-mode-tab {
      appearance: none;
      background: transparent;
      border: none;
      border-bottom: 2px solid transparent;
      margin-bottom: -2px;
      padding: 4px 1px 6px;
      font-family: "EB Garamond", Georgia, serif;
      font-size: 11px;
      letter-spacing: 0.13em;
      text-transform: uppercase;
      color: var(--ink-muted, rgba(235, 224, 196, 0.68));
      cursor: pointer;
      transition: color 150ms ease, border-color 150ms ease;
    }
    .reading-mode-tab:hover {
      color: var(--ink-cream, #f4ead2);
    }
    .reading-mode-tab.is-active {
      color: var(--ink-gold-bright, #f6d479);
      border-bottom-color: var(--ink-gold-bright, #f6d479);
    }
    .reading-mode-tab[data-reading-mode="global"].is-active {
      color: var(--ink-cyan, #7ceeff);
      border-bottom-color: var(--ink-cyan, #7ceeff);
    }
    .reading-owner-badge {
      display: flex;
      align-items: center;
      gap: 6px;
      margin: 0 0 8px;
      font-size: 11.2px;
      letter-spacing: 0.04em;
      color: var(--ink-gold, #e8c468);
      line-height: 1.35;
    }
    .reading-owner-badge-gem {
      color: var(--ink-gold-bright, #f6d479);
      font-size: 10px;
    }
    .st-event-badge-pill {
      display: inline-flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 1px;
      min-width: 34px;
      padding: 2px 4px;
      border-bottom: 1px solid rgba(232, 196, 104, 0.34);
      font-family: "EB Garamond", Georgia, serif;
      font-size: 8px;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      line-height: 1.05;
      color: var(--ink-gold, #e8c468);
      white-space: nowrap;
    }
    body.is-sun .st-event-badge-pill {
      color: #6b4c14;
      border-bottom-color: rgba(107, 76, 20, 0.32);
    }

    /* Global Sky Weather Panel (Astronomy-First, Unboxed Editorial) */
    .sky-weather-panel {
      display: flex;
      flex-direction: column;
      gap: 11px;
    }
    .sky-weather-kicker-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      font-size: 10.2px;
      letter-spacing: 0.13em;
      text-transform: uppercase;
      color: var(--ink-cyan, #7ceeff);
      border-bottom: 1px solid var(--line-hair, rgba(232, 196, 104, 0.12));
      padding-bottom: 4px;
      margin-bottom: 5px;
    }
    .sky-weather-kicker-sub {
      color: var(--ink-muted, rgba(235, 224, 196, 0.68));
      letter-spacing: 0.06em;
      text-transform: none;
      font-style: italic;
      font-size: 11.2px;
    }
    .sky-weather-lunar-btn {
      appearance: none;
      width: 100%;
      border: none;
      border-bottom: 1px solid var(--line-hair, rgba(232, 196, 104, 0.12));
      background: transparent;
      color: var(--ink-cream, #f4ead2);
      font-family: "EB Garamond", Georgia, serif;
      padding: 4px 2px 8px;
      text-align: left;
      display: flex;
      align-items: flex-start;
      gap: 9px;
      cursor: pointer;
      transition: background 140ms ease, color 140ms ease;
    }
    .sky-weather-lunar-btn:hover {
      background: rgba(124, 238, 255, 0.06);
    }
    .sky-weather-lunar-copy {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }
    .sky-weather-lunar-title {
      font-size: 14px;
      color: var(--ink-cream, #f4ead2);
      font-variant-numeric: tabular-nums;
    }
    .sky-weather-lunar-meta {
      font-size: 12px;
      color: var(--ink-muted, rgba(235, 224, 196, 0.72));
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 5px;
    }
    .sky-weather-list {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .sky-weather-row {
      appearance: none;
      width: 100%;
      border: none;
      border-bottom: 1px solid var(--line-hair, rgba(232, 196, 104, 0.1));
      background: transparent;
      color: var(--ink-cream, #f4ead2);
      font-family: "EB Garamond", Georgia, serif;
      padding: 5px 3px;
      text-align: left;
      display: flex;
      align-items: flex-start;
      gap: 8px;
      cursor: pointer;
      transition: background 140ms ease, transform 140ms ease;
    }
    .sky-weather-row:last-child {
      border-bottom: none;
    }
    .sky-weather-row:hover {
      background: rgba(124, 238, 255, 0.07);
    }
    .sky-weather-row-copy {
      display: flex;
      flex-direction: column;
      gap: 1px;
      min-width: 0;
      flex: 1;
    }
    .sky-weather-row-top {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 6px;
      font-size: 13px;
    }
    .sky-weather-row-title {
      color: var(--ink-cream, #f4ead2);
    }
    .sky-weather-row-stat {
      font-size: 11.4px;
      font-variant-numeric: tabular-nums;
      color: var(--ink-cyan, #7ceeff);
      white-space: nowrap;
    }
    .sky-weather-row-sub {
      font-size: 11.8px;
      color: var(--ink-muted, rgba(235, 224, 196, 0.72));
      line-height: 1.35;
    }
    .sky-weather-rx-explainer {
      margin: 0 0 5px;
      font-size: 11.8px;
      font-style: italic;
      color: var(--ink-muted, rgba(235, 224, 196, 0.74));
      line-height: 1.4;
    }
    .sky-weather-empty {
      margin: 2px 0 0;
      font-size: 12px;
      font-style: italic;
      color: var(--ink-muted, rgba(235, 224, 196, 0.72));
      line-height: 1.4;
    }

    /* Natal Chart Foundational Subtitle Pill & Unmistakable Angle Labels */
    .natal-foundation-pill {
      margin: 4px 0 7px;
      padding: 5px 0 6px;
      border-top: 1px solid rgba(232, 196, 104, 0.16);
      border-bottom: 1px solid rgba(232, 196, 104, 0.16);
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .natal-foundation-main {
      font-size: 10.4px;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: var(--ink-gold-bright, #f6d479);
      line-height: 1.35;
    }
    .natal-foundation-note {
      font-size: 11.5px;
      font-style: normal;
      color: var(--ink-muted, rgba(235, 224, 196, 0.76));
      line-height: 1.35;
    }
    .natal-foundation-cyan {
      color: var(--ink-legend-cyan, #6cd8eb);
      font-style: normal;
      letter-spacing: 0.04em;
    }
    .natal-triad-row.natal-triad-row--labeled {
      grid-template-columns: 22px minmax(0, 1.45fr) auto auto;
    }
    .natal-triad-row--labeled .natal-triad-role {
      font-size: 10.4px;
      letter-spacing: 0.05em;
      white-space: normal;
      line-height: 1.2;
      overflow: visible;
      text-overflow: clip;
    }
    .natal-triad-angle-name {
      color: var(--ink-cream, #f4ead2);
      letter-spacing: 0.07em;
    }
    .natal-triad-angle-sep {
      color: var(--ink-gold, #e8c468);
      opacity: 0.72;
    }
    .natal-triad-angle-sub {
      color: var(--ink-muted, rgba(235, 224, 196, 0.72));
    }

    /* Color Semantic Consistency & Sky Key Multi-Select */
    .ephem-vis-pip.ephem-vis-pip--live-up,
    .st-symbol-vis.st-symbol-vis--live-up {
      background: var(--ink-cyan, #7ceeff);
      box-shadow: 0 0 6px rgba(124, 238, 255, 0.78);
    }
    .st-symbol-color-legend {
      margin: 2px 0 8px;
      padding-bottom: 6px;
      border-bottom: 1px solid var(--line-hair, rgba(232, 196, 104, 0.14));
      font-size: 11.5px;
      line-height: 1.3;
      color: var(--ink-muted, rgba(235, 224, 196, 0.78));
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
    }
    .st-legend-toggle {
      appearance: none;
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: 999px;
      background: rgba(0, 0, 0, 0.20);
      padding: 2px 9px 2px 7px;
      min-height: 24px;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      cursor: pointer;
      font-family: "EB Garamond", Georgia, serif;
      font-size: 11.5px;
      letter-spacing: 0.03em;
      color: var(--ink-muted, rgba(235, 224, 196, 0.72));
      opacity: 0.56;
      transition: opacity 140ms ease, border-color 140ms ease, background-color 140ms ease, color 140ms ease;
    }
    .st-legend-toggle.is-active {
      opacity: 1;
    }
    .st-legend-toggle--cyan.is-active {
      border-color: rgba(92, 225, 255, 0.58);
      background: rgba(92, 225, 255, 0.14);
      color: #d8f8ff;
    }
    .st-legend-toggle--gold.is-active {
      border-color: rgba(255, 191, 71, 0.62);
      background: rgba(255, 191, 71, 0.16);
      color: #ffe8b3;
    }
    .st-legend-pip {
      width: 6px;
      height: 6px;
      border-radius: 999px;
      border: 1.3px solid currentColor;
      background: transparent;
      flex-shrink: 0;
    }
    .st-legend-toggle--cyan.is-active .st-legend-pip {
      border-color: #5ce1ff;
      background: #5ce1ff;
    }
    .st-legend-toggle--gold.is-active .st-legend-pip {
      border-color: #ffbf47;
      background: #ffbf47;
    }
    body.is-sun .st-legend-toggle {
      border-color: rgba(58, 44, 22, 0.22);
      background: rgba(246, 238, 214, 0.72);
      color: rgba(45, 34, 18, 0.72);
    }
    body.is-sun .st-legend-toggle--cyan.is-active {
      border-color: rgba(10, 86, 120, 0.62);
      background: rgba(10, 86, 120, 0.13);
      color: #094561;
    }
    body.is-sun .st-legend-toggle--cyan.is-active .st-legend-pip {
      border-color: #0a5678;
      background: #0a5678;
    }
    body.is-sun .st-legend-toggle--gold.is-active {
      border-color: rgba(133, 70, 4, 0.62);
      background: rgba(168, 96, 12, 0.14);
      color: #5e3102;
    }
    body.is-sun .st-legend-toggle--gold.is-active .st-legend-pip {
      border-color: #854604;
      background: #854604;
    }
    .st-skykey-tabs {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      margin: 2px 0 8px;
      padding-bottom: 6px;
      border-bottom: 1px solid var(--line-hair, rgba(232, 196, 104, 0.14));
      width: 100%;
    }
    .st-skykey-tab {
      appearance: none;
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: 999px;
      background: transparent;
      color: var(--ink-muted, rgba(235, 224, 196, 0.74));
      font-family: "EB Garamond", Georgia, serif;
      font-size: 12px;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      padding: 3px 12px;
      min-height: 27px;
      cursor: pointer;
      transition: border-color 140ms ease, background-color 140ms ease, color 140ms ease;
    }
    .st-skykey-tab.is-active {
      border-color: rgba(255, 191, 71, 0.58);
      background: rgba(255, 191, 71, 0.15);
      color: var(--ink-cream, #f4ead2);
    }
    body.is-sun .st-skykey-tab {
      border-color: rgba(58, 44, 22, 0.22);
      color: rgba(45, 34, 18, 0.72);
    }
    body.is-sun .st-skykey-tab.is-active {
      border-color: rgba(133, 70, 4, 0.62);
      background: rgba(168, 96, 12, 0.14);
      color: #4a2602;
    }
    :where(.st-legend-cyan, .color-legend-cyan) {
      color: #5ce1ff;
    }
    :where(.st-legend-gold, .color-legend-gold) {
      color: #ffbf47;
    }
    .reading-backdrop-row {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px;
      margin: -2px 0 10px;
      font-size: 12px;
      color: var(--ink-muted, rgba(235, 224, 196, 0.78));
    }
    .reading-backdrop-btn {
      appearance: none;
      border: 1px solid rgba(232, 196, 104, 0.30);
      border-radius: 999px;
      background: rgba(232, 196, 104, 0.08);
      color: var(--ink-cream, #f4ead2);
      font-family: "EB Garamond", Georgia, serif;
      font-size: 12px;
      letter-spacing: 0.02em;
      padding: 2px 9px;
      cursor: pointer;
      transition: border-color 140ms ease, background-color 140ms ease, color 140ms ease;
    }
    .reading-backdrop-btn:hover {
      border-color: rgba(255, 191, 71, 0.65);
      background: rgba(255, 191, 71, 0.16);
      color: #ffe8b3;
    }
    body.is-sun .reading-backdrop-btn {
      border-color: rgba(58, 44, 22, 0.28);
      background: rgba(58, 44, 22, 0.06);
      color: #2c2010;
    }
    body.is-sun .reading-backdrop-btn:hover {
      border-color: rgba(133, 70, 4, 0.62);
      background: rgba(168, 96, 12, 0.14);
      color: #5e3102;
    }

    /* Sky Key Constellation Picker (Desktop & Mobile) */
    .st-con-picker {
      margin-top: 12px;
      padding-top: 10px;
      border-top: 1px solid var(--line-hair, rgba(232, 196, 104, 0.16));
    }
    .st-con-picker-head {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 7px;
    }
    .st-con-picker-title {
      font-size: 10.5px;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: var(--ink-gold-bright, #e8c468);
    }
    .st-con-picker-meta {
      font-size: 11px;
      color: var(--ink-muted, rgba(235, 224, 196, 0.72));
    }
    .st-con-picker-controls {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-bottom: 7px;
      flex-wrap: wrap;
    }
    .st-con-filter-tabs {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    .st-con-filter-btn {
      appearance: none;
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: 999px;
      background: transparent;
      color: var(--ink-muted, rgba(235, 224, 196, 0.74));
      font-family: "EB Garamond", Georgia, serif;
      font-size: 11.5px;
      letter-spacing: 0.03em;
      padding: 2px 9px;
      min-height: 24px;
      cursor: pointer;
      transition: border-color 130ms ease, background-color 130ms ease, color 130ms ease;
    }
    .st-con-filter-btn.is-active {
      border-color: rgba(255, 191, 71, 0.56);
      background: rgba(255, 191, 71, 0.14);
      color: var(--ink-cream, #f4ead2);
    }
    .st-con-search {
      flex: 1 1 110px;
      min-width: 100px;
      border: 1px solid rgba(255, 255, 255, 0.16);
      border-radius: 0;
      background: rgba(0, 0, 0, 0.22);
      color: var(--ink-cream, #f4ead2);
      font-family: "EB Garamond", Georgia, serif;
      font-size: 12.5px;
      padding: 3px 8px;
      min-height: 26px;
      outline: none;
    }
    @media (max-width: 1039px) {
      .st-con-search {
        font-size: 16px;
      }
    }
    .st-con-search:focus {
      border-color: rgba(255, 191, 71, 0.58);
    }
    .st-con-list {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 5px;
      max-height: 210px;
      overflow-y: auto;
      padding-right: 2px;
    }
    .st-con-chip {
      appearance: none;
      border: 1px solid rgba(255, 255, 255, 0.10);
      border-radius: 6px;
      background: rgba(255, 255, 255, 0.025);
      color: var(--ink-cream, #f4ead2);
      font-family: "EB Garamond", Georgia, serif;
      font-size: 12.2px;
      padding: 5px 7px;
      min-height: 30px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 5px;
      text-align: left;
      cursor: pointer;
      transition: border-color 130ms ease, background-color 130ms ease, color 130ms ease;
    }
    .st-con-chip:hover {
      border-color: rgba(255, 191, 71, 0.45);
      background: rgba(255, 191, 71, 0.09);
    }
    .st-con-chip.is-active {
      border-color: rgba(92, 225, 255, 0.65);
      background: rgba(92, 225, 255, 0.16);
      color: #dff8ff;
    }
    .st-con-chip.is-below {
      opacity: 0.62;
    }
    .st-con-chip-name {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    .st-con-chip-status {
      font-size: 10px;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--ink-muted, rgba(235, 224, 196, 0.62));
      flex-shrink: 0;
    }
    .st-con-chip:not(.is-below) .st-con-chip-status {
      color: var(--ink-gold-bright, #e8c468);
    }
    .st-con-empty {
      grid-column: 1 / -1;
      font-size: 12px;
      color: var(--ink-muted, rgba(235, 224, 196, 0.68));
      padding: 6px 2px;
      font-style: italic;
    }
    body.is-sun .st-con-filter-btn {
      border-color: rgba(58, 44, 22, 0.22);
      color: rgba(45, 34, 18, 0.72);
    }
    body.is-sun .st-con-filter-btn.is-active {
      border-color: rgba(133, 70, 4, 0.62);
      background: rgba(168, 96, 12, 0.14);
      color: #4a2602;
    }
    body.is-sun .st-con-search {
      border-color: rgba(58, 44, 22, 0.24);
      background: rgba(255, 252, 244, 0.85);
      color: #24190a;
    }
    body.is-sun .st-con-chip {
      border-color: rgba(58, 44, 22, 0.16);
      background: rgba(58, 44, 22, 0.04);
      color: #291e0e;
    }
    body.is-sun .st-con-chip.is-active {
      border-color: rgba(10, 86, 120, 0.62);
      background: rgba(10, 86, 120, 0.14);
      color: #094561;
    }
    body.is-sun .st-con-chip:not(.is-below) .st-con-chip-status {
      color: #854604;
    }
    /* Strict Sky Key Planets vs Constellations DOM Isolation (beats mobile-ui.css !important grids) */
    #st-ephemeris-plate.is-skykey-hidden,
    #st-ephemeris-plate[hidden],
    #st-key-plate.is-skykey-hidden,
    #st-key-plate[hidden],
    #st-ephemeris-plate .is-skykey-hidden,
    #st-key-plate .is-skykey-hidden,
    .st-constellations-pane.is-skykey-hidden,
    .st-constellations-pane[hidden],
    #mobile-sheet-body #st-ephemeris-plate.is-skykey-hidden,
    #mobile-sheet-body #st-ephemeris-plate[hidden],
    #mobile-sheet-body #st-ephemeris-plate .ephemeris-ledger-grid.is-skykey-hidden,
    #mobile-sheet-body #st-ephemeris-plate .ephemeris-ledger-grid[hidden],
    #mobile-sheet-body #st-key-plate.is-skykey-hidden,
    #mobile-sheet-body #st-key-plate[hidden],
    #mobile-sheet-body #st-key-plate .st-symbols-grid.is-skykey-hidden,
    #mobile-sheet-body #st-key-plate .st-symbols-grid[hidden],
    #mobile-sheet-body .st-constellations-pane.is-skykey-hidden,
    #mobile-sheet-body .st-constellations-pane[hidden] {
      display: none !important;
    }
    .st-key-clear-btn {
      appearance: none;
      background: transparent;
      border: none;
      border-bottom: 1px solid rgba(124, 238, 255, 0.45);
      padding: 0 2px 1px;
      margin-left: auto;
      margin-right: 6px;
      font-family: "EB Garamond", Georgia, serif;
      font-size: 10.5px;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--ink-cyan, #7ceeff);
      cursor: pointer;
    }
    .st-key-clear-btn:hover {
      color: var(--ink-cream, #f4ead2);
      border-bottom-color: var(--ink-cream, #f4ead2);
    }
    .ephemeris-balance-line.ephemeris-balance-line--explained {
      display: block;
      white-space: normal;
      line-height: 1.44;
      font-size: 11.6px;
      margin: 0 0 7px;
    }
    .ephemeris-elem-chip {
      border-bottom: 1px dotted rgba(232, 196, 104, 0.36);
      cursor: help;
      color: var(--ink-cream, #f4ead2);
    }
    .ephemeris-elem-chip:hover,
    .ephemeris-elem-chip:focus-visible {
      color: var(--ink-gold-bright, #f6d479);
      border-bottom-color: var(--ink-gold-bright, #f6d479);
      outline: none;
    }

    /* Multi-Horizon Reading Controls, Arenas & Provenance Disclosure */
    .reading-horizon-tabs {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 4px 12px;
      margin: -4px 0 9px;
      padding: 0 0 4px;
      border-bottom: 1px solid var(--line-hair, rgba(232, 196, 104, 0.12));
    }
    .reading-horizon-tab {
      appearance: none;
      background: transparent;
      border: none;
      border-bottom: 1.5px solid transparent;
      margin-bottom: -5px;
      padding: 2px 1px 4px;
      font-family: "EB Garamond", Georgia, serif;
      font-size: 10.6px;
      letter-spacing: 0.09em;
      text-transform: uppercase;
      color: var(--ink-muted, rgba(235, 224, 196, 0.66));
      cursor: pointer;
      transition: color 140ms ease, border-color 140ms ease;
    }
    .reading-horizon-tab:hover {
      color: var(--ink-cream, #f4ead2);
    }
    .reading-horizon-tab.is-active {
      color: var(--ink-gold-bright, #f6d479);
      border-bottom-color: var(--ink-gold-bright, #f6d479);
    }
    .reading-mode-global .reading-horizon-tab.is-active {
      color: var(--ink-cyan, #7ceeff);
      border-bottom-color: var(--ink-cyan, #7ceeff);
    }
    .reading-framing-note {
      margin: 0 0 7px;
      font-size: 11px;
      font-style: italic;
      color: var(--ink-muted, rgba(235, 224, 196, 0.72));
      line-height: 1.38;
    }
    .reading-live-strip {
      display: grid;
      grid-template-columns: 1fr;
      gap: 3px;
      margin: 0 0 8px;
      padding: 6px 0;
      border-top: 1px solid var(--line-hair, rgba(232, 196, 104, 0.14));
      border-bottom: 1px solid var(--line-hair, rgba(232, 196, 104, 0.14));
      font-size: 11.4px;
      color: var(--ink-cream, #f4ead2);
      line-height: 1.38;
    }
    .reading-live-strip strong {
      color: var(--ink-gold, #e8c468);
      font-weight: 500;
    }
    .reading-arena-grid {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin: 8px 0 9px;
      padding: 7px 0;
      border-top: 1px solid var(--line-hair, rgba(232, 196, 104, 0.14));
      border-bottom: 1px solid var(--line-hair, rgba(232, 196, 104, 0.14));
    }
    .reading-arena-item {
      display: flex;
      flex-direction: column;
      gap: 1px;
    }
    .reading-arena-head {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 8px;
      font-size: 10.2px;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: var(--ink-gold, #e8c468);
    }
    .reading-arena-lead {
      font-size: 10.6px;
      letter-spacing: 0.02em;
      text-transform: none;
      color: var(--ink-muted, rgba(235, 224, 196, 0.7));
    }
    .reading-arena-body {
      margin: 0;
      font-size: 11.6px;
      line-height: 1.38;
      color: var(--ink-cream, #f4ead2);
    }
    .reading-item-card {
      position: relative;
      border-bottom: 1px solid var(--line-hair, rgba(232, 196, 104, 0.11));
      padding-bottom: 5px;
    }
    .reading-item-card:last-child {
      border-bottom: none;
    }
    .reading-item-head {
      display: flex;
      align-items: flex-start;
      gap: 2px;
      width: 100%;
      min-width: 0;
    }
    .reading-item-head > .st-transit-row,
    .reading-item-head > .sky-weather-row {
      flex: 1 1 auto;
      min-width: 0;
    }
    .reading-item-card .st-transit-row,
    .reading-item-card .sky-weather-row {
      border-bottom: none;
      position: relative;
    }
    .reading-why-details:not([open]) > .reading-why-body,
    .reading-disclosure:not([open]) > .reading-disclosure-body {
      display: none;
    }
    .reading-why-summary {
      position: relative;
      flex: 0 0 auto;
      appearance: none;
      width: calc(36px * min(1.22, var(--heavens-text-scale, 1)));
      min-height: calc(38px * min(1.22, var(--heavens-text-scale, 1)));
      margin-top: 1px;
      list-style: none;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      background: transparent;
      border: none;
      border-radius: 0;
      padding: 0;
      color: var(--ink-gold, #e8c468);
      opacity: 0.82;
      touch-action: manipulation;
      -webkit-tap-highlight-color: transparent;
      transition: color 140ms ease, opacity 140ms ease, transform 140ms ease;
    }
    .reading-why-summary::-webkit-details-marker {
      display: none;
    }
    .reading-why-summary::marker {
      content: "";
    }
    .reading-why-q {
      font-family: "EB Garamond", Georgia, serif;
      font-style: italic;
      font-size: calc(16px * var(--heavens-text-scale, 1));
      font-weight: 500;
      line-height: 1;
      display: inline-block;
      transition: transform 140ms ease;
    }
    .reading-why-summary::after {
      content: "";
      position: absolute;
      left: 50%;
      bottom: 8px;
      width: 10px;
      height: 1px;
      background: currentColor;
      opacity: 0;
      transform: translateX(-50%) scaleX(0.4);
      transition: opacity 140ms ease, transform 140ms ease;
      pointer-events: none;
    }
    .reading-why-summary:hover,
    .reading-why-summary:focus-visible {
      opacity: 1;
      color: var(--ink-gold-bright, #f6d479);
    }
    .reading-why-summary:focus-visible {
      outline: 1px solid var(--ink-cyan, #7ceeff);
      outline-offset: 2px;
    }
    .reading-why-summary:hover .reading-why-q,
    .reading-why-summary:focus-visible .reading-why-q {
      transform: translateY(-1px) rotate(-4deg);
    }
    .reading-why-summary.is-open,
    .reading-why-details[open] > .reading-why-summary {
      opacity: 1;
      color: var(--ink-cyan, #7ceeff);
    }
    .reading-why-summary.is-open::after,
    .reading-why-details[open] > .reading-why-summary::after {
      opacity: 0.9;
      transform: translateX(-50%) scaleX(1);
    }
    .reading-hero-wrap {
      position: relative;
    }
    .reading-hero-row {
      display: flex;
      align-items: flex-start;
      gap: 4px;
      width: 100%;
      min-width: 0;
    }
    .reading-hero.is-collapsible {
      position: relative;
      flex: 1 1 auto;
      min-width: 0;
      cursor: pointer;
      padding-right: 22px;
      padding-bottom: 4px;
      border-bottom: 1px solid transparent;
      touch-action: manipulation;
      -webkit-tap-highlight-color: transparent;
      transition: border-color 140ms ease, opacity 140ms ease;
    }
    .reading-hero.is-collapsible:hover,
    .reading-hero.is-collapsible:focus-visible {
      border-bottom-color: var(--line-cyan, rgba(124, 238, 255, 0.45));
    }
    .reading-hero.is-collapsible:focus-visible {
      outline: 1px solid var(--ink-cyan, #7ceeff);
      outline-offset: 2px;
    }
    .reading-hero-chev {
      position: absolute;
      top: 6px;
      right: 0;
      width: 18px;
      height: 28px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 11.5px;
      line-height: 1;
      color: var(--ink-muted, rgba(235, 224, 196, 0.72));
      transition: color 140ms ease, transform 140ms ease;
      pointer-events: none;
    }
    .reading-hero.is-collapsible:hover .reading-hero-chev,
    .reading-hero.is-collapsible:focus-visible .reading-hero-chev {
      color: var(--ink-gold-bright, #f6d479);
      transform: translateY(-1px);
    }
    .reading-why-body[hidden] {
      display: none !important;
    }
    .st-row-chev {
      flex-shrink: 0;
      align-self: flex-start;
      margin-top: 9px;
      font-size: 11px;
      line-height: 1;
      color: var(--ink-muted, rgba(235, 224, 196, 0.62));
      margin-left: 4px;
      transition: transform 160ms ease, color 140ms ease;
      pointer-events: none;
    }
    .st-transit-row.is-active .st-row-chev,
    .sky-weather-row.is-active .st-row-chev {
      transform: rotate(180deg);
      color: var(--ink-gold-bright, #f6d479);
    }
    body.is-sun .reading-why-summary {
      color: #6e4209;
      opacity: 1;
    }
    body.is-sun .reading-why-summary:hover,
    body.is-sun .reading-why-summary:focus-visible {
      color: #3d2203;
    }
    body.is-sun .reading-why-summary:focus-visible,
    body.is-sun .reading-hero.is-collapsible:focus-visible {
      outline-color: #0e5874;
    }
    body.is-sun .reading-why-summary.is-open,
    body.is-sun .reading-why-details[open] > .reading-why-summary {
      color: #0e5874;
    }
    body.is-sun .reading-why-body {
      color: #24190c;
      border-left-color: rgba(58, 44, 22, 0.28);
    }
    body.is-sun .reading-why-meta {
      color: #554325;
    }
    body.is-sun .reading-hero-chev,
    body.is-sun .st-row-chev {
      color: rgba(45, 34, 18, 0.68);
    }

    /* Calm Glance Progressive Disclosure Drawers (Module M6) */
    .reading-disclosure {
      margin: 6px 0 0;
      border-top: 1px solid var(--line-hair, rgba(232, 196, 104, 0.14));
      padding-top: 5px;
    }
    .reading-disclosure-summary {
      list-style: none;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 4px 2px;
      font-family: "EB Garamond", Georgia, serif;
      font-size: 11px;
      letter-spacing: 0.11em;
      text-transform: uppercase;
      color: var(--ink-gold, #e8c468);
      user-select: none;
      transition: color 140ms ease;
    }
    .reading-disclosure-summary::-webkit-details-marker {
      display: none;
    }
    .reading-disclosure-summary:hover,
    .reading-disclosure-summary:focus-visible {
      color: var(--ink-gold-bright, #f6d479);
      outline: none;
    }
    .reading-disclosure-label {
      flex: 1 1 auto;
      min-width: 0;
    }
    .reading-disclosure-meta {
      font-size: 11px;
      letter-spacing: 0.03em;
      text-transform: none;
      font-style: italic;
      color: var(--ink-muted, rgba(235, 224, 196, 0.72));
      white-space: nowrap;
    }
    .reading-disclosure-chev {
      font-size: 11px;
      color: var(--ink-gold, #e8c468);
      transition: transform 160ms ease;
      display: inline-block;
      flex-shrink: 0;
    }
    .reading-disclosure[open] > .reading-disclosure-summary .reading-disclosure-chev {
      transform: rotate(90deg);
    }
    .reading-disclosure-body {
      padding: 6px 0 4px;
      display: flex;
      flex-direction: column;
      gap: 7px;
    }
    .reading-classical-tags {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin: 0;
      font-size: 11px;
      color: var(--ink-gold, #e8c468);
    }
    .reading-classical-tag {
      border: 1px solid var(--line-hair, rgba(232, 196, 104, 0.22));
      border-radius: 999px;
      padding: 1px 8px;
      font-size: 10.6px;
      letter-spacing: 0.04em;
    }
    body.is-sun .reading-disclosure {
      border-top-color: rgba(58, 44, 22, 0.16);
    }
    body.is-sun .reading-disclosure-summary,
    body.is-sun .reading-disclosure-chev,
    body.is-sun .reading-classical-tags {
      color: #6e4209;
    }
    body.is-sun .reading-disclosure-summary:hover {
      color: #3d2203;
    }
    body.is-sun .reading-disclosure-meta {
      color: rgba(45, 34, 18, 0.74);
    }
    body.is-sun .reading-classical-tag {
      border-color: rgba(58, 44, 22, 0.26);
    }
    .reading-why-body {
      margin: 4px 0 3px;
      padding: 4px 0 4px 8px;
      border-left: 1px solid rgba(232, 196, 104, 0.28);
      font-size: 10.9px;
      line-height: 1.4;
      color: var(--ink-cream, #f4ead2);
      display: flex;
      flex-direction: column;
      gap: 3px;
    }
    .reading-why-meta {
      color: var(--ink-muted, rgba(235, 224, 196, 0.74));
      font-style: italic;
    }
    .reading-keydates-list {
      display: flex;
      flex-direction: column;
      gap: 3px;
      margin: 4px 0 0;
    }
    .reading-keydate-row {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 8px;
      font-size: 11.4px;
      padding: 2px 0;
      border-bottom: 1px solid var(--line-hair, rgba(232, 196, 104, 0.08));
    }
    .reading-keydate-row:last-child {
      border-bottom: none;
    }
    .reading-keydate-date {
      color: var(--ink-gold, #e8c468);
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
      font-size: 10.8px;
    }
    .reading-keydate-title {
      color: var(--ink-cream, #f4ead2);
      flex: 1;
      min-width: 0;
      text-align: right;
    }
    .reading-provenance-foot {
      margin: 8px 0 0;
      padding-top: 6px;
      border-top: 1px solid var(--line-hair, rgba(232, 196, 104, 0.12));
      font-size: 10.2px;
      line-height: 1.38;
      color: var(--ink-muted, rgba(235, 224, 196, 0.64));
    }

    /* Exact Minute (HH:MM) Panel Live Clock Badge Across Reading, Chart & Sky Key */
    .panel-live-clock {
      display: inline-flex;
      align-items: center;
      font-family: "EB Garamond", Georgia, serif;
      font-size: 10.4px;
      font-variant-numeric: tabular-nums;
      letter-spacing: 0.04em;
      color: var(--ink-cyan, #7ceeff);
      opacity: 0.88;
      white-space: nowrap;
      line-height: 1.2;
    }
    .panel-live-clock--birth {
      color: var(--ink-gold-bright, #f6d479);
    }
    .tarot-plate-head--stacked .panel-live-clock {
      margin-top: 1px;
    }
    .astro-nested-summary .panel-live-clock {
      margin-left: auto;
      margin-right: 6px;
    }

    /* Timeline-Linked 7-Day / 30-Day Transit Outlook & Notable Sky Events */
    .reading-outlook-section {
      margin: 10px 0 2px;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .sky-weather-event-badge {
      display: inline-block;
      font-size: 10px;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--ink-gold-bright, #f6d479);
      margin-left: 5px;
    }

    /* Condensed Mobile Sheet Headers & Tight Sub-Navigation (< 1040px) */
    @media (max-width: 1039px) {
      #mobile-sheet-body #st-reading-title,
      #mobile-sheet-body #st-natal-plate > .tarot-plate-head > .tarot-plate-title,
      #mobile-sheet-body #st-ephemeris-title,
      #mobile-sheet-body #st-ephemeris-meta,
      #mobile-sheet-body #st-ephemeris-scope,
      #mobile-sheet-body #st-key-plate > details > summary > .tarot-plate-title,
      #mobile-sheet-body #st-key-plate > details > summary > .tarot-plate-kicker,
      #mobile-sheet-body .tarot-divider-host,
      #mobile-sheet-body .panel-live-clock,
      #mobile-sheet-body .mobile-sheet-context-note,
      #mobile-sheet-body #st-natal-foundation-pill .natal-foundation-note,
      #mobile-sheet-body .st-con-picker-head {
        display: none !important;
      }
      #mobile-sheet-body #st-reading-plate > .tarot-plate-head,
      #mobile-sheet-body #st-ephemeris-plate > .tarot-plate-head {
        margin: 0;
        padding: 0;
        min-height: 0;
        border-bottom: none;
      }
      #mobile-sheet-body #st-natal-plate > .tarot-plate-head {
        margin: 0 0 4px;
        padding: 0;
        border-bottom: none;
        gap: 2px;
      }
      #mobile-sheet-body #st-natal-foundation-pill {
        margin: 0 0 6px;
        padding: 4px 8px;
      }
      #mobile-sheet-body .st-symbol-color-legend {
        margin: 0 0 5px;
      }
      #mobile-sheet-body .st-skykey-tabs {
        margin: 0 0 5px;
        padding-bottom: 4px;
        gap: 5px;
      }
      #mobile-sheet-body .st-skykey-tab {
        padding: 2px 10px;
        min-height: 26px;
        font-size: 11.5px;
        letter-spacing: 0.05em;
      }
      #mobile-sheet-body .st-con-picker {
        margin-top: 2px;
        padding-top: 2px;
        border-top: none;
      }
      #mobile-sheet-body .st-con-picker-controls {
        margin-bottom: 6px;
      }
      #mobile-sheet-body .st-con-list {
        max-height: none;
        overflow-y: visible;
      }
    }
  `;
  document.head.appendChild(style);
}

function escHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function svgStarEmblem(size = 22) {
  return `<svg class="eso-glyph eso-glyph--constellation" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" focusable="false">
    <circle cx="12" cy="12" r="9.4" fill="none" stroke="currentColor" stroke-width="0.7" opacity="0.45"/>
    <path d="M12 2.8 Q12.5 11.4 21.2 12 Q12.5 12.6 12 21.2 Q11.5 12.6 2.8 12 Q11.5 11.4 12 2.8 Z" fill="currentColor" opacity="0.92"/>
    <circle cx="12" cy="12" r="1.4" fill="var(--bg-gallery, #040b11)"/>
  </svg>`;
}

export function formatBirthStamp(dateStr, locationLabel) {
  const city = String(locationLabel || "").split(",")[0].trim();
  const rawDate = String(dateStr || "").trim();
  const match = rawDate.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (match) {
    const y = toFiniteNumberOrNull(match[1]);
    const m = toFiniteNumberOrNull(match[2]);
    const d = toFiniteNumberOrNull(match[3]);
    if (y !== null && m !== null && d !== null && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      const mon = MONTHS_SHORT[m - 1];
      return city ? `${mon} ${d}, ${y} \u00b7 ${city}` : `${mon} ${d}, ${y}`;
    }
  }
  return city ? `Birth Sky \u00b7 ${city}` : "Birth Sky";
}

function computeWholeSignHouseNum(signName, risingSign) {
  if (!risingSign || !signName) return null;
  const risingIdx = Number.isInteger(risingSign.index)
    ? risingSign.index
    : ZODIAC_SIGNS.findIndex((z) => z.name.toLowerCase() === String(risingSign.name || "").toLowerCase());
  const signIdx = ZODIAC_SIGNS.findIndex(
    (z) => z.name.toLowerCase() === String(signName).toLowerCase() || z.iauCode.toLowerCase() === String(signName).toLowerCase()
  );
  if (risingIdx < 0 || signIdx < 0) return null;
  return ((signIdx - risingIdx + 12) % 12) + 1;
}

export function deriveOppositeSign(signObj, catalogs) {
  if (!signObj) return null;
  const idx = Number.isInteger(signObj.index)
    ? signObj.index
    : ZODIAC_SIGNS.findIndex((z) => z.name === signObj.name);
  if (idx < 0) return null;
  const opp = ZODIAC_SIGNS[(idx + 6) % 12];
  const conMeta = catalogs?.constellationByCode?.get(opp.iauCode.toLowerCase()) || null;
  const degInSign = toFiniteNumberOrNull(signObj.degInSign);
  const explicitLon = toFiniteNumberOrNull(signObj.eclLonDeg);
  const oppLon = explicitLon !== null
    ? (((explicitLon + 180) % 360) + 360) % 360
    : (degInSign !== null ? ((idx + 6) % 12) * 30 + degInSign : null);
  return {
    ...opp,
    degInSign,
    eclLonDeg: oppLon,
    degFormatted: signObj.degFormatted || (degInSign !== null ? `${Math.floor(degInSign)}\u00b000'` : ""),
    entityIndex: conMeta?.entityIndex ?? null,
    constellationName: conMeta?.name ?? opp.name,
  };
}

function resolvePlacementLonDeg(signName, degFormatted, explicitLon) {
  const validExplicit = toFiniteNumberOrNull(explicitLon);
  if (validExplicit !== null) return ((validExplicit % 360) + 360) % 360;
  const idx = ZODIAC_SIGNS.findIndex(
    (z) => z.name.toLowerCase() === String(signName || "").toLowerCase()
      || z.iauCode.toLowerCase() === String(signName || "").toLowerCase()
  );
  if (idx < 0) return null;
  const m = String(degFormatted || "").match(/(\d+(?:\.\d+)?)\D*(\d+)?/);
  if (!m) return null;
  const degVal = toFiniteNumberOrNull(m[1]);
  if (degVal === null) return null;
  const minVal = toFiniteNumberOrNull(m[2]) ?? 0;
  const deg = degVal + (minVal / 60);
  return ((idx * 30 + deg) % 360 + 360) % 360;
}

function resolveAllNatalAngles(natalChart, catalogs) {
  if (!natalChart) return [];
  const timeUnknown = Boolean(natalChart.timeUnknown);
  const rising = timeUnknown ? null : (natalChart.risingSign || null);
  const mc = timeUnknown ? null : (natalChart.mcSign || null);
  const dsc = timeUnknown ? null : (natalChart.descendantSign || deriveOppositeSign(rising, catalogs));
  const ic = timeUnknown ? null : (natalChart.icSign || deriveOppositeSign(mc, catalogs));

  const items = [];
  if (natalChart.sunSign) {
    items.push({
      key: "Sun",
      bodyName: "Sun",
      role: BODY_MEANINGS.Sun.posterKey,
      shortRole: BODY_MEANINGS.Sun.shortRole,
      sign: natalChart.sunSign,
      planetEntityId: ENTITY_SLOTS.PLANET_IDS.Sun,
      houseNum: timeUnknown
        ? null
        : (natalChart.placements?.find((p) => normalizeBodyKey(p.name) === "Sun")?.house
            ?? computeWholeSignHouseNum(natalChart.sunSign.name, rising)),
      isRetrograde: false,
      primary: true,
    });
  }
  if (natalChart.moonSign) {
    items.push({
      key: "Moon",
      bodyName: "Moon",
      role: BODY_MEANINGS.Moon.posterKey,
      shortRole: BODY_MEANINGS.Moon.shortRole,
      sign: natalChart.moonSign,
      planetEntityId: ENTITY_SLOTS.PLANET_IDS.Moon,
      houseNum: timeUnknown
        ? null
        : (natalChart.placements?.find((p) => normalizeBodyKey(p.name) === "Moon")?.house
            ?? computeWholeSignHouseNum(natalChart.moonSign.name, rising)),
      isRetrograde: false,
      primary: true,
    });
  }
  if (rising) {
    items.push({
      key: "Ascendant",
      bodyName: "Ascendant",
      role: BODY_MEANINGS.Ascendant.posterKey,
      shortRole: BODY_MEANINGS.Ascendant.shortRole,
      sign: rising,
      planetEntityId: null,
      houseNum: 1,
      isRetrograde: false,
      primary: true,
    });
  }
  if (mc) {
    items.push({
      key: "Midheaven",
      bodyName: "Midheaven",
      role: BODY_MEANINGS.Midheaven.posterKey,
      shortRole: BODY_MEANINGS.Midheaven.shortRole,
      sign: mc,
      planetEntityId: null,
      houseNum: computeWholeSignHouseNum(mc.name, rising) ?? 10,
      isRetrograde: false,
      primary: true,
    });
  }
  if (dsc) {
    items.push({
      key: "Descendant",
      bodyName: "Descendant",
      role: BODY_MEANINGS.Descendant.posterKey,
      shortRole: BODY_MEANINGS.Descendant.shortRole,
      sign: dsc,
      planetEntityId: null,
      houseNum: 7,
      isRetrograde: false,
      primary: false,
    });
  }
  if (ic) {
    items.push({
      key: "IC",
      bodyName: "IC",
      role: BODY_MEANINGS.ImumCoeli.posterKey,
      shortRole: BODY_MEANINGS.ImumCoeli.shortRole,
      sign: ic,
      planetEntityId: null,
      houseNum: computeWholeSignHouseNum(ic.name, rising) ?? 4,
      isRetrograde: false,
      primary: false,
    });
  }
  return items;
}

function formatShortDeg(degInSign, degFormatted) {
  const rawFmt = String(degFormatted || "").trim();
  if (/^\d+\u00b0\d{1,2}[\u2032']?$/.test(rawFmt)) return rawFmt;
  const num = toFiniteNumberOrNull(degInSign);
  if (num !== null) return formatDegMinInSign(num);
  const m = rawFmt.match(/^(\d+(?:\.\d+)?)/);
  const parsed = m ? toFiniteNumberOrNull(m[1]) : null;
  return parsed !== null ? `${Math.round(parsed)}\u00b0` : "";
}

function resolveNatalPlanetsAndNodes(natalChart, catalogs) {
  if (!natalChart) return [];
  const timeUnknown = Boolean(natalChart.timeUnknown);
  const rising = timeUnknown ? null : (natalChart.risingSign || null);
  const order = [
    "Mercury", "Venus", "Mars",
    "Jupiter", "Saturn",
    "Uranus", "Neptune", "Pluto",
    "NorthNode", "SouthNode",
  ];
  const rawPlacements = Array.isArray(natalChart.placements) ? natalChart.placements : [];
  const result = [];

  for (const canonical of order) {
    const canonName = normalizeCanonicalBodyName(canonical) || canonical;
    const found = rawPlacements.find((p) => {
      const normP = normalizeCanonicalBodyName(p?.name);
      return normP ? normP === canonName : normalizeBodyKey(p?.name) === canonical;
    });
    if (found) {
      const signMeta = getSignMeaning(found.sign);
      const conMeta = signMeta ? catalogs?.constellationByCode?.get(signMeta.iauCode.toLowerCase()) : null;
      const bodyMeaning = getBodyMeaning(canonName) || BODY_MEANINGS[canonical];
      result.push({
        key: canonName,
        bodyName: canonName,
        title: bodyMeaning?.title || canonName,
        shortRole: bodyMeaning?.shortRole || "",
        posterKey: bodyMeaning?.posterKey || canonName,
        group: bodyMeaning?.group || "outer",
        signName: found.sign,
        iauCode: found.iauCode || signMeta?.iauCode || String(found.sign || "").slice(0, 3),
        degFormatted: found.degFormatted || formatDegMinInSign(found.degInSign),
        degShort: formatShortDeg(found.degInSign, found.degFormatted),
        eclLonDeg: resolvePlacementLonDeg(found.sign, found.degFormatted, found.eclLonDeg),
        houseNum: timeUnknown ? null : (found.house ?? computeWholeSignHouseNum(found.sign, rising)),
        isRetrograde: Boolean(found.isRetrograde),
        entityIndex: found.entityIndex ?? ENTITY_SLOTS.PLANET_IDS[canonName] ?? ENTITY_SLOTS.PLANET_IDS[canonical] ?? null,
        constellationEntityIndex: found.constellationEntityIndex ?? conMeta?.entityIndex ?? null,
      });
      continue;
    }

    // Defensive support for top-level northNodeSign / southNodeSign on natalChart
    if (canonical === "NorthNode" && natalChart.northNodeSign) {
      const nn = natalChart.northNodeSign;
      result.push({
        key: "North Node",
        bodyName: "North Node",
        title: BODY_MEANINGS.NorthNode.title,
        shortRole: BODY_MEANINGS.NorthNode.shortRole,
        posterKey: BODY_MEANINGS.NorthNode.posterKey,
        group: "nodes",
        signName: nn.name,
        iauCode: nn.iauCode,
        degFormatted: nn.degFormatted || formatDegMinInSign(nn.degInSign),
        degShort: formatShortDeg(nn.degInSign, nn.degFormatted),
        eclLonDeg: resolvePlacementLonDeg(nn.name, nn.degFormatted, nn.eclLonDeg),
        houseNum: timeUnknown ? null : (nn.house ?? computeWholeSignHouseNum(nn.name, rising)),
        isRetrograde: Boolean(nn.isRetrograde),
        entityIndex: null,
        constellationEntityIndex: nn.entityIndex ?? null,
      });
    } else if (canonical === "SouthNode" && natalChart.southNodeSign) {
      const sn = natalChart.southNodeSign;
      result.push({
        key: "South Node",
        bodyName: "South Node",
        title: BODY_MEANINGS.SouthNode.title,
        shortRole: BODY_MEANINGS.SouthNode.shortRole,
        posterKey: BODY_MEANINGS.SouthNode.posterKey,
        group: "nodes",
        signName: sn.name,
        iauCode: sn.iauCode,
        degFormatted: sn.degFormatted || formatDegMinInSign(sn.degInSign),
        degShort: formatShortDeg(sn.degInSign, sn.degFormatted),
        eclLonDeg: resolvePlacementLonDeg(sn.name, sn.degFormatted, sn.eclLonDeg),
        houseNum: timeUnknown ? null : (sn.house ?? computeWholeSignHouseNum(sn.name, rising)),
        isRetrograde: Boolean(sn.isRetrograde),
        entityIndex: null,
        constellationEntityIndex: sn.entityIndex ?? null,
      });
    }
  }

  return result;
}

export function createStearnsMargins({
  stageEl,
  leftMarginEl,
  rightMarginEl,
  // Left Reading Insert, Celestial Key & Chart Primer
  readingBreadcrumbsEl,
  readingBodyEl,
  readingFooterEl,
  deeperReadingBtn,
  onSwitchMode = null,
  symbolsGridEl,
  primerPlateEl,
  primerHeadEl,
  primerToggleBtn,
  primerBodyEl,
  primerLessonsEl,
  // Right Ephemeris Grid
  ephemerisPlateEl = null,
  ephemerisMetaEl = null,
  ephemerisBalanceEl = null,
  ephemerisGridEl = null,
  // Right Field Study (`INSET A`) & Inline Transits Ledger
  transitsPlateEl,
  clusterHeaderTitleEl,
  insetExpandBtn,
  insetTabsEl,
  clusterCanvasEl,
  clusterMetaEl,
  insetExpandedActionsEl,
  inlineInsetFocusBtn,
  inlineInsetReadingBtn,
  // Right Natal Folio
  miniNatalStampEl,
  inlineBirthEditorEl,
  miniNatalTriadEl,
  natalPlanetsDividerEl,
  natalPlanetsHintEl,
  miniNatalPlanetsEl,
  natalExpandedBodyEl,
  natalExpandBtn,
  natalElementsEl,
  natalFullPlacementsEl,
  dailyClimateEl,
  natalTransitsHeadEl,
  natalTransitsEl,
  natalRxFootnoteEl,
  natalHousesEl,
  // Fallback Compact-Viewport Zoom Overlay elements
  zoomClusterTabsEl,
  zoomInsetTitleEl,
  zoomInsetSubEl,
  zoomClusterCanvasEl,
  zoomInsetNoteEl,
  zoomInsetFocusBtn,
  zoomInsetDossierBtn,
  zoomNatalMirrorEl,
  // Callbacks
  renderInlineConstellationCanvas = null,
  onSelectStackEntry = null,
  onAtlasEntryRemove = null,
  onSymbolClick = null,
  onClearMultiSelect = null,
  onConstellationClick = null,
  onClearAstroSelection = null,
  onToggleSkyLayer = null,
  getSkyLayerState = null,
  onTransitClick = null,
  onGlobalAspectClick = null,
  onReadingModeChange = null,
  onSkyKeySubTabChange = null,
  onReadingHorizonChange = null,
  onClusterIsolate = null,
  onClusterDetail = null,
  onOpenZoom = null,
  onOpenDossierOverlay = null,
  onAstroEntityClick = null,
  onStartSkyDemo = null,
  onClearSkyDemo = null,
  onToggleMyAspects = null,
  isMyAspectsVisible = null,
  onOpenGuidedTour = null,
  onReadingContextActivated = null,
  onCollapseFocusedReading = null,
  isCompassMeasureActive = null,
  onCompassPickBody = null,
  onCompassPickNatal = null,
  onCompassPickConstellation = null,
  onOpenWheelView = null,
  onToggleWheelOverlay = null,
  getWheelState = null,
  getCompassSelection = null,
  stateBus = null,
}) {
  ensureStearnsMarginsWs3Styles();

  let currentPresetId = "ASA_SMITH_1850";
  let currentMode = "local";
  let currentReadingMode = readStoredReadingMode(); // "personal" | "global"
  let currentReadingHorizon = "24h"; // "now" | "24h" | "7d" | "30d"
  let currentTimelineSpan = "24h"; // "6h" | "24h" | "7d" | "30d"
  let currentOutlookAlerts = [];
  let currentClockText = "";
  const horizonReadingCache = new Map();
  const MAX_HORIZON_READING_CACHE = 12;
  let cachedMarginsWindowW = typeof window !== "undefined" ? window.innerWidth : 1440;
  if (typeof window !== "undefined") {
    const syncMarginsWinW = () => { cachedMarginsWindowW = window.innerWidth; };
    window.addEventListener("resize", syncMarginsWinW, { passive: true });
    window.addEventListener("orientationchange", syncMarginsWinW, { passive: true });
  }
  let currentCatalogs = null;
  let currentSkyState = null;
  let currentNatalChart = null;
  let currentDailyBrief = null;
  let currentBirthDateStr = "";
  let currentBirthTimeStr = "";
  let currentBirthTimeUnknown = false;
  let currentBirthLocationLabel = "";
  let currentBirthFirstName = "";
  let currentIsSampleBirth = false;
  let currentStackDetails = [];
  let currentSelectedSet = new Set();
  let activeSymbolSet = new Set();
  let currentActiveEntity = null;
  let lastActiveEntity = null;
  let activeReadingContext = null; // { kind: "natal_placement" | "natal_aspect" | "retrograde_guide", ... }
  let customBackLabel = null;

  const readingNestedNavEl = document.getElementById("reading-nested-nav");
  const readingBackBtnEl = document.getElementById("btn-reading-back");
  const readingBackLabelEl = document.getElementById("reading-back-label");
  const readingCollapseBtnEl = document.getElementById("btn-reading-collapse");

  function getDefaultReadingBackLabel() {
    return currentReadingMode === "global" ? "Back to Sky Weather" : "Back to Daily Reading";
  }

  function resolveReadingBackLabel() {
    if (!customBackLabel || customBackLabel === "Back to Overview" || customBackLabel === "Back to List") {
      return getDefaultReadingBackLabel();
    }
    return customBackLabel;
  }

  function getReadingMode() {
    return currentReadingMode;
  }

  function getReadingHorizon() {
    return currentReadingHorizon;
  }

  function getTimelineSpan() {
    return currentTimelineSpan;
  }

  function normalizeTimelineSpanId(spanId) {
    return ["6h", "24h", "7d", "30d"].includes(spanId) ? spanId : "24h";
  }

  function formatIsoLocalDateTimeToClock(isoStr, tzSuffix = "") {
    const raw = String(isoStr || "").trim();
    const m = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})[T\s](\d{1,2}):(\d{2})/);
    if (!m) return "";
    const y = toFiniteNumberOrNull(m[1]);
    const mo = toFiniteNumberOrNull(m[2]);
    const d = toFiniteNumberOrNull(m[3]);
    const hh = toFiniteNumberOrNull(m[4]);
    const mm = toFiniteNumberOrNull(m[5]);
    if (y === null || mo === null || d === null || hh === null || mm === null) return "";
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return "";
    const mon = MONTHS_SHORT[mo - 1];
    const hhStr = String(Math.floor(hh)).padStart(2, "0");
    const mmStr = String(Math.floor(mm)).padStart(2, "0");
    const suffix = tzSuffix ? ` ${tzSuffix}` : "";
    return `${mon} ${Math.floor(d)}, ${Math.floor(y)} \u00b7 ${hhStr}:${mmStr}${suffix}`;
  }

  function formatPanelClockText() {
    const trimmedClock = String(currentClockText || "").trim();
    if (trimmedClock && /\d{1,2}:\d{2}/.test(trimmedClock)) {
      return trimmedClock;
    }

    if (currentMode === "birth") {
      const birthIso = currentSkyState?.timeState?.datetimeLocal
        || currentNatalChart?.timeState?.datetimeLocal
        || "";
      const tzLabel = currentNatalChart?.timeUnknown
        ? "Noon"
        : (currentNatalChart?.profile?.tzLabel || "");
      const formattedBirth = formatIsoLocalDateTimeToClock(birthIso, tzLabel);
      if (formattedBirth) return formattedBirth;
      if (currentBirthDateStr) {
        const base = formatBirthStamp(currentBirthDateStr, "");
        return currentNatalChart?.timeUnknown ? `${base} \u00b7 12:00 Noon` : base;
      }
      return trimmedClock || "";
    }

    const liveLocalIso = currentSkyState?.timeState?.datetimeLocal || "";
    const formattedLocal = formatIsoLocalDateTimeToClock(liveLocalIso);
    if (formattedLocal) return formattedLocal;

    const liveUtcIso = currentSkyState?.timeState?.datetimeUtc || "";
    const formattedUtc = formatIsoLocalDateTimeToClock(liveUtcIso, "UTC");
    if (formattedUtc) return formattedUtc;

    const jdUtc = toFiniteNumberOrNull(currentSkyState?.timeState?.jdUtc ?? currentSkyState?.jdUtc);
    if (jdUtc !== null) {
      const d = new Date(Math.round((jdUtc - 2440587.5) * 86400000));
      if (Number.isFinite(d.getTime())) {
        return formatIsoLocalDateTimeToClock(d.toISOString(), "UTC");
      }
    }
    return trimmedClock || "";
  }

  function ensurePanelClockBadge(headEl, slotKey, insertBeforeSelector = null) {
    if (!headEl || typeof document === "undefined") return null;
    let badge = headEl.querySelector(`.panel-live-clock[data-panel-clock="${slotKey}"]`);
    if (!badge) {
      badge = document.createElement("span");
      badge.className = "panel-live-clock";
      badge.dataset.panelClock = slotKey;
      const anchor = insertBeforeSelector ? headEl.querySelector(insertBeforeSelector) : null;
      if (anchor && anchor.parentElement === headEl) {
        headEl.insertBefore(badge, anchor);
      } else {
        headEl.appendChild(badge);
      }
    }
    return badge;
  }

  function syncPanelLiveClocks() {
    if (typeof document === "undefined") return;
    const text = formatPanelClockText();
    const isBirth = currentMode === "birth";

    // 1. Reading header clock
    const readingPlate = readingBodyEl?.closest("#st-reading-plate")
      || document.getElementById("st-reading-plate");
    const readingHead = readingPlate?.querySelector(".tarot-plate-head") || null;
    const readingBadge = ensurePanelClockBadge(readingHead, "reading", ".tarot-plate-head-right");

    // 2. Chart header clock
    const natalPlate = miniNatalTriadEl?.closest("#st-natal-plate")
      || document.getElementById("st-natal-plate");
    const natalHead = natalPlate?.querySelector(".tarot-plate-head") || null;
    const chartBadge = ensurePanelClockBadge(natalHead, "chart");

    // 3. Sky Key header clock
    const keyPlate = symbolsGridEl?.closest("#st-key-plate")
      || document.getElementById("st-key-plate");
    const keyHead = keyPlate?.querySelector("summary.tarot-plate-head")
      || keyPlate?.querySelector(".tarot-plate-head")
      || null;
    const keyBadge = ensurePanelClockBadge(keyHead, "sky-key", ".tarot-plate-kicker");

    for (const badge of [readingBadge, chartBadge, keyBadge]) {
      if (!badge) continue;
      badge.hidden = !text;
      if (badge.textContent !== text) badge.textContent = text;
      badge.classList.toggle("panel-live-clock--birth", isBirth);
      badge.title = isBirth ? "Birth Sky exact time" : "Live Sky exact time";
    }
  }

  function formatTzOffsetFromMinutes(tzMin) {
    const m = toFiniteNumberOrNull(tzMin);
    if (m === null) return null;
    const rounded = Math.round(m);
    const sign = rounded < 0 ? "-" : "+";
    const abs = Math.abs(rounded);
    const hh = String(Math.floor(abs / 60)).padStart(2, "0");
    const mm = String(abs % 60).padStart(2, "0");
    return `${sign}${hh}:${mm}`;
  }

  function resolveObserverTzOffsetStr(skyState = currentSkyState) {
    const explicit = skyState?.tzOffsetStr || skyState?.timeState?.tzOffsetStr;
    if (typeof explicit === "string" && explicit.trim()) return explicit.trim();
    const fromMin = formatTzOffsetFromMinutes(skyState?.timeState?.tzOffsetMin);
    return fromMin || "+00:00";
  }

  function setReadingHorizon(horizon, { silent = false } = {}) {
    const normalized = normalizeReadingHorizon(horizon);
    const changed = currentReadingHorizon !== normalized;
    if (!changed) {
      return currentReadingHorizon;
    }
    currentReadingHorizon = normalized;
    currentTimelineSpan = normalized === "now" ? "6h" : normalized;
    horizonReadingCache.clear();
    syncReadingNestedNav();
    renderReadingInsert();
    if (!silent && typeof onReadingHorizonChange === "function") {
      onReadingHorizonChange(normalized);
    }
    return currentReadingHorizon;
  }

  function setTimelineSpan(spanId, outlookAlerts = null) {
    const normalizedSpan = normalizeTimelineSpanId(spanId);
    const mappedHorizon = normalizedSpan === "6h" ? "now" : normalizedSpan;
    currentTimelineSpan = normalizedSpan;
    currentReadingHorizon = normalizeReadingHorizon(mappedHorizon);
    if (Array.isArray(outlookAlerts)) {
      currentOutlookAlerts = outlookAlerts;
    }
    horizonReadingCache.clear();
    syncReadingNestedNav();
    renderReadingInsert();
    syncPanelLiveClocks();
    return currentTimelineSpan;
  }

  function resolveActiveOutlookAlertsForSpan() {
    if (currentMode === "birth") return [];
    if (currentTimelineSpan !== "7d" && currentTimelineSpan !== "30d") return [];
    let rawAlerts = Array.isArray(currentOutlookAlerts) ? currentOutlookAlerts : [];
    if (rawAlerts.length === 0) {
      const jdUtc = toFiniteNumberOrNull(currentSkyState?.timeState?.jdUtc ?? currentSkyState?.jdUtc);
      if (jdUtc !== null) {
        try {
          const days = currentTimelineSpan === "30d" ? 30 : 7;
          rawAlerts = scanOutlookAlerts(jdUtc, days, currentCatalogs, currentNatalChart) || [];
        } catch {
          rawAlerts = [];
        }
      }
    }
    if (rawAlerts.length === 0) return [];
    if (currentReadingMode === "personal") {
      const personal = rawAlerts.filter((al) =>
        al?.type === "natal_transit"
        || al?.severity === "natal"
        || Boolean(al?.isNatal)
        || Boolean(al?.natalBodyName)
        || Boolean(al?.natalLabel)
      );
      return personal.length > 0 ? personal : rawAlerts;
    }
    const collective = rawAlerts.filter((al) =>
      al?.type !== "natal_transit" && !al?.natalBodyName
    );
    return collective.length > 0 ? collective : rawAlerts;
  }

  function renderTimelineOutlookSection(parentEl) {
    if (!parentEl || currentMode === "birth") return;
    if (currentTimelineSpan !== "7d" && currentTimelineSpan !== "30d") return;
    const alerts = resolveActiveOutlookAlertsForSpan();
    if (!alerts.length) return;

    const spanLabel = currentTimelineSpan === "30d" ? "30-DAY TRANSIT OUTLOOK" : "7-DAY TRANSIT OUTLOOK";
    const sec = document.createElement("section");
    sec.className = "sky-weather-section reading-outlook-section";
    const head = document.createElement("div");
    head.className = "sky-weather-kicker-row";
    head.innerHTML = `<span>${spanLabel}</span><span class="sky-weather-kicker-sub">${alerts.length} passage${alerts.length === 1 ? "" : "s"}</span>`;
    sec.appendChild(head);

    const list = document.createElement("div");
    list.className = "sky-weather-list";
    for (const al of alerts.slice(0, 6)) {
      const action = resolveReadingRowAction(al);
      const rowKey = action?.type === "retrograde"
        ? makeReadingContextKey({ kind: "retrograde_guide", planetName: action.planet })
        : (action?.type === "aspect" ? makeReadingContextKey({ kind: "natal_aspect", hit: al, isGlobalAspect: action.isGlobalAspect }) : null);
      const isLit = Boolean(rowKey && getActiveReadingKey() === rowKey);
      const row = document.createElement("button");
      row.type = "button";
      row.className = `sky-weather-row${isLit ? " is-active" : ""}`;
      if (rowKey) row.setAttribute("aria-expanded", String(isLit));
      const isRx = al.type === "retrograde_active" || al.type === "station_retrograde" || Boolean(al.isRetrograde);
      const bodyKey = al.planet || al.transitBodyName || al.transitPlanet || al.bodyA || "Sun";
      const offsetNum = toFiniteNumberOrNull(al.offsetDays);
      const timingStat = al.dateLabel
        || (offsetNum !== null && offsetNum > 0.5 ? `+${Math.round(offsetNum)}d` : "Active");
      const titleText = String(al.title || al.headline || `${bodyKey} Transit`).replace(/\bRx\b/g, "Retrograde");
      const detailText = String(al.detail || al.summary || "").replace(/\bRx\b/g, "Retrograde");

      row.innerHTML = `
        <span aria-hidden="true">${svgBodyGlyph(bodyKey, { size: 17, isRetrograde: isRx })}</span>
        <span class="sky-weather-row-copy">
          <span class="sky-weather-row-top">
            <span class="sky-weather-row-title">${escHtml(titleText)}</span>
            <span class="sky-weather-row-stat">${escHtml(timingStat)}</span>
          </span>
          ${detailText ? `<span class="sky-weather-row-sub">${escHtml(detailText)}</span>` : ""}
        </span>
        ${rowKey ? `<span class="st-row-chev" aria-hidden="true">&#x25BE;</span>` : ""}
      `;
      row.addEventListener("click", () => {
        if (action?.type === "retrograde") {
          if (showRetrogradeReading(action.planet) && typeof onStartSkyDemo === "function") {
            onStartSkyDemo({ kind: "retrograde", planetName: action.planet });
          }
          return;
        }
        if (action?.type === "aspect") {
          const ids = [al.transitEntityId, al.natalConEntityId, al.entityIndex].filter((x) => x != null);
          focusNatalAspect(al, ids, al.transitEntityId ?? al.natalConEntityId ?? ids[0], { isGlobalAspect: action.isGlobalAspect });
          return;
        }
        const pId = ENTITY_SLOTS.PLANET_IDS[bodyKey] ?? al.transitEntityId ?? null;
        if (pId != null && typeof onSymbolClick === "function") {
          onSymbolClick({ key: bodyKey, label: bodyKey, entityIndex: pId }, { toggleMulti: false });
        } else if (al.entityIndex != null && typeof onClusterDetail === "function") {
          onClusterDetail(al.entityIndex);
        }
      });
      list.appendChild(row);
    }
    sec.appendChild(list);
    parentEl.appendChild(sec);
  }

  function buildHorizonCacheKey(mode = currentReadingMode, horizon = currentReadingHorizon) {
    const jd = toFiniteNumberOrNull(currentSkyState?.timeState?.jdUtc ?? currentSkyState?.jdUtc);
    const bucketFactor = horizon === "now" ? 288 : (horizon === "24h" ? 144 : 24);
    const jdBucket = jd !== null ? Math.floor(jd * bucketFactor) : "na";
    const lat = toFiniteNumberOrNull(currentSkyState?.latDeg);
    const lon = toFiniteNumberOrNull(currentSkyState?.lonDeg);
    const tz = resolveObserverTzOffsetStr(currentSkyState);
    const p = currentNatalChart?.profile || {};
    const profileKey = mode === "global"
      ? "global"
      : `${p.dateStr || ""}|${p.timeStr || ""}|${p.timeUnknown ? 1 : 0}|${p.ianaTz || ""}|${p.tzOffsetStr || ""}|${toFiniteNumberOrNull(p.latDeg) ?? ""}|${toFiniteNumberOrNull(p.lonDeg) ?? ""}`;
    return `${mode}|${horizon}|${jdBucket}|${lat !== null ? lat.toFixed(2) : "na"}|${lon !== null ? lon.toFixed(2) : "na"}|${tz}|${profileKey}`;
  }

  function getMultiHorizonReading({ mode = currentReadingMode, horizon = currentReadingHorizon } = {}) {
    if (!currentSkyState) return null;
    const key = buildHorizonCacheKey(mode, horizon);
    if (horizonReadingCache.has(key)) {
      const hit = horizonReadingCache.get(key);
      // Refresh LRU position
      horizonReadingCache.delete(key);
      horizonReadingCache.set(key, hit);
      return hit;
    }
    try {
      const payload = computeMultiHorizonReading({
        natalChart: mode === "personal" ? currentNatalChart : null,
        skyState: currentSkyState,
        horizon,
        mode,
        catalogs: currentCatalogs,
        latDeg: toFiniteNumberOrNull(currentSkyState?.latDeg),
        lonDeg: toFiniteNumberOrNull(currentSkyState?.lonDeg),
        tzOffsetStr: resolveObserverTzOffsetStr(currentSkyState),
      });
      horizonReadingCache.set(key, payload);
      while (horizonReadingCache.size > MAX_HORIZON_READING_CACHE) {
        const oldest = horizonReadingCache.keys().next().value;
        if (oldest === undefined) break;
        horizonReadingCache.delete(oldest);
      }
      return payload;
    } catch {
      return null;
    }
  }

  function trimToCalmSentences(rawText, maxSentences = 2) {
    const clean = String(rawText || "").replace(/\s+/g, " ").trim();
    if (!clean) return { preview: "", overflow: "" };
    const sentences = [];
    let start = 0;
    for (let i = 0; i < clean.length; i += 1) {
      const ch = clean[i];
      if (ch === "." || ch === "!" || ch === "?") {
        const next = clean[i + 1];
        const prev = i > 0 ? clean[i - 1] : "";
        // Do not split on decimals (e.g. 1.2°)
        if (ch === "." && /\d/.test(prev) && /\d/.test(next || "")) continue;
        if (!next || /\s/.test(next)) {
          const piece = clean.slice(start, i + 1).trim();
          if (piece) sentences.push(piece);
          start = i + 1;
          while (start < clean.length && /\s/.test(clean[start])) start += 1;
        }
      }
    }
    if (start < clean.length) {
      const tail = clean.slice(start).trim();
      if (tail) sentences.push(tail);
    }
    if (sentences.length <= maxSentences) {
      return { preview: clean, overflow: "" };
    }
    return {
      preview: sentences.slice(0, maxSentences).join(" "),
      overflow: sentences.slice(maxSentences).join(" "),
    };
  }

  const openWhyKeys = new Set();
  const openDrawerIds = new Set();

  let whyDomSeq = 0;

  function notifySheetLayoutChanged() {
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
      window.dispatchEvent(new CustomEvent("heavens:sheet-layout-changed"));
    }
  }

  function getActiveProfileScope() {
    const prof = currentNatalChart?.profile || {};
    const lat = toFiniteNumberOrNull(prof.latDeg ?? currentNatalChart?.latDeg);
    const lon = toFiniteNumberOrNull(prof.lonDeg ?? currentNatalChart?.lonDeg);
    const tz = prof.ianaTz || currentNatalChart?.ianaTz || "";
    return `${currentBirthFirstName || ""}|${currentBirthDateStr || ""}|${currentBirthTimeStr || ""}|${currentBirthTimeUnknown ? "u" : "k"}|${currentBirthLocationLabel || ""}|${lat !== null ? lat.toFixed(3) : ""}|${lon !== null ? lon.toFixed(3) : ""}|${tz}`;
  }

  function buildReadingDrawer({ id, title, meta = "", open = false } = {}) {
    const det = document.createElement("details");
    det.className = "reading-disclosure";
    const drawerKey = id ? `${getActiveProfileScope()}:${currentMode}:${currentReadingMode}:${currentReadingHorizon}:${id}` : null;
    if (id) det.dataset.readingDrawer = id;
    if (open || (drawerKey && openDrawerIds.has(drawerKey))) det.open = true;
    det.addEventListener("toggle", () => {
      if (drawerKey) {
        if (det.open) addBoundedSetKey(openDrawerIds, drawerKey, 40);
        else openDrawerIds.delete(drawerKey);
      }
      notifySheetLayoutChanged();
    });
    const sum = document.createElement("summary");
    sum.className = "reading-disclosure-summary";
    sum.innerHTML = `
      <span class="reading-disclosure-label">${escHtml(title || "More")}</span>
      ${meta ? `<span class="reading-disclosure-meta">${escHtml(meta)}</span>` : ""}
      <span class="reading-disclosure-chev" aria-hidden="true">&#x25B8;</span>
    `;
    const body = document.createElement("div");
    body.className = "reading-disclosure-body";
    det.appendChild(sum);
    det.appendChild(body);
    return { drawerEl: det, bodyEl: body };
  }

  function buildWhyDetailsEl(item, { placement = "card", isGlobalAspect = false } = {}) {
    const why = explainReadingItem(item);
    if (!why || !why.whyText) return null;
    const whyKey = makeWhyStorageKey(item, {
      profileScope: getActiveProfileScope(),
      mode: currentMode,
      isGlobalAspect,
    });
    const initiallyOpen = Boolean(whyKey && openWhyKeys.has(whyKey));
    whyDomSeq += 1;
    const panelId = `reading-why-panel-${whyDomSeq}`;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `reading-why-summary${initiallyOpen ? " is-open" : ""}${placement === "hero" ? " reading-why-summary--hero" : ""}`;
    btn.setAttribute("aria-label", "Why this? View geometry and sources");
    btn.setAttribute("title", "Why this? Geometry and sources");
    btn.setAttribute("aria-expanded", String(initiallyOpen));
    btn.setAttribute("aria-controls", panelId);
    btn.innerHTML = `<span class="reading-why-q" aria-hidden="true">?</span>`;

    const body = document.createElement("div");
    body.id = panelId;
    body.className = placement === "hero"
      ? "reading-why-body reading-why-body--hero"
      : "reading-why-body";
    body.hidden = !initiallyOpen;
    body.addEventListener("click", (ev) => ev.stopPropagation());

    const mainP = document.createElement("div");
    mainP.textContent = why.whyText;
    body.appendChild(mainP);
    if (why.geometrySummary) {
      const geoP = document.createElement("div");
      geoP.className = "reading-why-meta";
      geoP.textContent = why.geometrySummary;
      body.appendChild(geoP);
    }
    if (why.traditionSummary) {
      const trP = document.createElement("div");
      trP.className = "reading-why-meta";
      trP.textContent = why.traditionSummary;
      body.appendChild(trP);
    }
    if (Array.isArray(why.primaryPassages) && why.primaryPassages.length > 0) {
      const passP = document.createElement("div");
      passP.className = "reading-why-meta";
      passP.textContent = `Primary rules: ${why.primaryPassages.slice(0, 3).map((p) => {
        const cleanPass = String(p.passage || "").trim().replace(/^\(|\)$/g, "");
        return cleanPass ? `${p.source} (${cleanPass})` : String(p.source || "");
      }).filter(Boolean).join("; ")}`;
      body.appendChild(passP);
    }
    if (Array.isArray(why.citations) && why.citations.length > 0) {
      const citeP = document.createElement("div");
      citeP.className = "reading-why-meta";
      citeP.textContent = `Sources: ${why.citations.map((c) => `${c.author} — ${c.title}`).join("; ")}`;
      body.appendChild(citeP);
    }

    const setOpen = (next) => {
      btn.classList.toggle("is-open", next);
      btn.setAttribute("aria-expanded", String(next));
      body.hidden = !next;
      if (whyKey) {
        if (next) addBoundedSetKey(openWhyKeys, whyKey, 60);
        else openWhyKeys.delete(whyKey);
      }
      notifySheetLayoutChanged();
    };
    btn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      setOpen(body.hidden);
    });
    btn.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" || ev.key === " ") ev.stopPropagation();
    });

    return { toggleEl: btn, bodyEl: body };
  }

  function appendCardRowWithWhy(cardEl, rowEl, whyCtrl) {
    if (!whyCtrl) {
      cardEl.appendChild(rowEl);
      return;
    }
    cardEl.classList.add("has-why");
    const headEl = document.createElement("div");
    headEl.className = "reading-item-head";
    headEl.appendChild(rowEl);
    headEl.appendChild(whyCtrl.toggleEl);
    cardEl.appendChild(headEl);
    cardEl.appendChild(whyCtrl.bodyEl);
  }

  function attachCollapsibleHero(containerEl, titleText = "details", { whyEl = null } = {}) {
    const heroEl = containerEl?.querySelector?.(".reading-hero");
    if (!heroEl) return;
    const wrap = document.createElement("div");
    wrap.className = whyEl ? "reading-hero-wrap has-why" : "reading-hero-wrap";
    heroEl.parentNode?.insertBefore(wrap, heroEl);

    const row = document.createElement("div");
    row.className = "reading-hero-row";
    row.appendChild(heroEl);
    if (whyEl?.toggleEl) {
      row.appendChild(whyEl.toggleEl);
    }
    wrap.appendChild(row);

    heroEl.classList.add("is-collapsible");
    heroEl.setAttribute("role", "button");
    heroEl.setAttribute("tabindex", "0");
    heroEl.setAttribute("aria-expanded", "true");
    heroEl.setAttribute("aria-label", `Collapse ${titleText}`);
    heroEl.title = "Tap to collapse";

    const chev = document.createElement("span");
    chev.className = "reading-hero-chev";
    chev.setAttribute("aria-hidden", "true");
    chev.innerHTML = "&#x25B4;";
    heroEl.appendChild(chev);

    const handleCollapse = (ev) => {
      if (ev.target?.closest?.("button, a, summary, details, .reading-why-summary, .reading-why-body")) return;
      onCollapseFocusedReading?.();
    };
    heroEl.addEventListener("click", handleCollapse);
    heroEl.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" || ev.key === " ") {
        if (ev.target?.closest?.("button, a, summary, details, .reading-why-summary, .reading-why-body")) return;
        ev.preventDefault();
        onCollapseFocusedReading?.();
      }
    });

    if (whyEl?.bodyEl) {
      wrap.appendChild(whyEl.bodyEl);
    }
  }

  function renderReadingProvenanceFoot(parentEl, reading) {
    const cites = reading?.provenance?.citations;
    if (!Array.isArray(cites) || cites.length === 0) return;
    const foot = document.createElement("p");
    foot.className = "reading-provenance-foot";
    const names = cites.slice(0, 4).map((c) => `${c.author} (${c.title})`);
    foot.textContent = `Grounded in: ${names.join(" · ")}${cites.length > 4 ? ` +${cites.length - 4} more` : ""}.`;
    parentEl.appendChild(foot);
  }

  function renderReadingKeyDates(parentEl, reading, titleText = "KEY DATES") {
    const timeline = Array.isArray(reading?.keyDatesTimeline) ? reading.keyDatesTimeline : [];
    if (timeline.length === 0) return;
    const sec = document.createElement("section");
    sec.className = "sky-weather-section";
    const head = document.createElement("div");
    head.className = "sky-weather-kicker-row";
    head.innerHTML = `<span>${escHtml(titleText)}</span><span class="sky-weather-kicker-sub">${timeline.length} milestones</span>`;
    sec.appendChild(head);
    const list = document.createElement("div");
    list.className = "reading-keydates-list";
    for (const ev of timeline.slice(0, 8)) {
      const row = document.createElement("div");
      row.className = "reading-keydate-row";
      row.innerHTML = `<span class="reading-keydate-date">${escHtml(ev.dateTimeLabel || ev.dateLabel || "")}</span><span class="reading-keydate-title">${escHtml(ev.title || ev.label || "")}</span>`;
      list.appendChild(row);
    }
    sec.appendChild(list);
    parentEl.appendChild(sec);
  }

  function renderReadingHorizonTabs(parentEl) {
    if (currentMode === "birth") return;
    const tabsEl = document.createElement("div");
    tabsEl.className = `reading-horizon-tabs${currentReadingMode === "global" ? " reading-mode-global" : ""}`;
    tabsEl.setAttribute("role", "tablist");
    tabsEl.setAttribute("aria-label", "Reading time horizon");
    for (const id of ["now", "24h", "7d", "30d"]) {
      const meta = READING_HORIZONS[id];
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `reading-horizon-tab${currentReadingHorizon === id ? " is-active" : ""}`;
      btn.dataset.readingHorizon = id;
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", String(currentReadingHorizon === id));
      btn.textContent = meta.shortLabel;
      btn.addEventListener("click", () => setReadingHorizon(id));
      tabsEl.appendChild(btn);
    }
    parentEl.appendChild(tabsEl);
  }

  function setReadingMode(mode, { persist = true, silent = false } = {}) {
    const normalized = mode === "global" ? "global" : "personal";
    const changed = currentReadingMode !== normalized;
    currentReadingMode = normalized;
    if (persist) writeStoredReadingMode(normalized);
    syncReadingNestedNav();
    renderReadingInsert();
    if (changed && !silent && typeof onReadingModeChange === "function") {
      onReadingModeChange(normalized);
    }
    return currentReadingMode;
  }

  function getSelectedSymbols() {
    const merged = new Set();
    for (const id of activeSymbolSet) {
      if (PLANET_ENTITY_ID_SET.has(id)) merged.add(id);
    }
    for (const id of currentSelectedSet) {
      if (PLANET_ENTITY_ID_SET.has(id)) merged.add(id);
    }
    return Array.from(merged);
  }

  function isLiveSkyEntityHighlighted(entIdx) {
    if (entIdx == null || !PLANET_ENTITY_ID_SET.has(entIdx)) return false;
    if (activeReadingContext) {
      if (activeReadingContext.kind === "natal_placement") {
        if (!activeReadingContext.isLive) return false;
        const liveName = normalizeCanonicalBodyName(activeReadingContext.bodyName);
        return Boolean(liveName && ENTITY_SLOTS.PLANET_IDS[liveName] === entIdx);
      }
      if (activeReadingContext.kind === "natal_aspect") {
        const hit = activeReadingContext.hit || {};
        const rawKind = String(hit.kind || "").trim().toLowerCase();
        const isNatalOnly = hit.isTransit !== true && (rawKind === "natal_aspect" || rawKind === "natal_retrograde" || hit.isTransit === false);
        if (isNatalOnly) return false;
        const isGlobal = Boolean(activeReadingContext.isGlobalAspect || hit.isGlobalAspect || rawKind === "global_aspect");
        const actorCanon = normalizeCanonicalBodyName(hit.transitBodyName || hit.transitPlanet || hit.bodyA || "");
        const actorId = actorCanon ? (ENTITY_SLOTS.PLANET_IDS[actorCanon] ?? null) : null;
        if (isGlobal) {
          const targetCanon = normalizeCanonicalBodyName(hit.natalBodyName || hit.natalLabel || hit.bodyB || "");
          const targetId = targetCanon ? (ENTITY_SLOTS.PLANET_IDS[targetCanon] ?? null) : null;
          return entIdx === actorId || entIdx === targetId;
        }
        // Live transit-to-natal aspect: highlight ONLY the live transiting actor, NEVER the natal target!
        return entIdx === actorId;
      }
      if (activeReadingContext.kind === "retrograde_guide") {
        const rxCanon = normalizeCanonicalBodyName(activeReadingContext.planetName || "");
        return Boolean(rxCanon && ENTITY_SLOTS.PLANET_IDS[rxCanon] === entIdx);
      }
      return false;
    }
    return activeSymbolSet.has(entIdx) || currentSelectedSet.has(entIdx);
  }

  function matchesCompassSlotPoint(pt, bodyName, { isNatal = false, entityIndex = null } = {}) {
    if (!pt) return false;
    const ptIsNatal = Boolean(pt.isNatal === true || pt.kind === "natal" || String(pt.sourceKey || "").toLowerCase().startsWith("natal:"));
    if (ptIsNatal !== Boolean(isNatal)) return false;
    const domain = isNatal ? "natal" : "live";
    const expectedId = normalizeCanonicalTargetId(bodyName, domain);
    const ptId = normalizeCanonicalTargetId(pt.sourceKey || pt.bodyName || pt.name || pt.label || "", domain);
    if (expectedId && ptId && expectedId === ptId) return true;
    if (!isNatal && entityIndex != null && pt.entityIndex === entityIndex && !pt.sourceKey) return true;
    return false;
  }

  function findLivePlanetInSky(skyState, rawBodyName) {
    if (!skyState || !rawBodyName) return null;
    const canon = normalizeCanonicalBodyName(rawBodyName);
    if (!canon) return null;
    const planets = getAllSkyPlanetsWithPluto(skyState);
    return planets.find((p) => (normalizeCanonicalBodyName(p?.name) || p?.name) === canon) || null;
  }

  function lookupNatalLonByBodyName(rawName) {
    if (!rawName || !currentNatalChart) return null;
    const canon = normalizeCanonicalBodyName(rawName);
    const compact = String(rawName || "").trim().toLowerCase().replace(/^(?:natal|your)\s+/i, "").replace(/[\s_-]+/g, "");
    if (canon === "Ascendant" || compact === "ascendant" || compact === "rising" || compact === "asc") {
      return toFiniteNumberOrNull(currentNatalChart.risingSign?.eclLonDeg);
    }
    if (canon === "Descendant" || compact === "descendant" || compact === "dsc" || compact === "desc") {
      return toFiniteNumberOrNull(currentNatalChart.descendantSign?.eclLonDeg);
    }
    if (canon === "Midheaven" || compact === "midheaven" || compact === "mc" || compact === "mediumcoeli") {
      return toFiniteNumberOrNull(currentNatalChart.mcSign?.eclLonDeg);
    }
    if (canon === "IC" || compact === "ic" || compact === "imumcoeli") {
      return toFiniteNumberOrNull(currentNatalChart.icSign?.eclLonDeg);
    }
    if (canon === "Mean North Node" || compact === "meannode" || compact === "meannorthnode") {
      return toFiniteNumberOrNull(currentNatalChart.meanNorthNodeSign?.eclLonDeg);
    }
    if (canon === "North Node" || compact === "northnode" || compact === "truenode" || compact === "rahu") {
      return toFiniteNumberOrNull(currentNatalChart.northNodeSign?.eclLonDeg);
    }
    if (canon === "South Node" || compact === "southnode" || compact === "ketu") {
      return toFiniteNumberOrNull(currentNatalChart.southNodeSign?.eclLonDeg);
    }
    if (compact === "partoffortune" || compact === "lotoffortune" || compact === "fortune" || compact === "pof") {
      return toFiniteNumberOrNull(currentNatalChart.partOfFortune?.eclLonDeg ?? currentNatalChart.lotOfFortune?.eclLonDeg);
    }
    const pl = (currentNatalChart.placements || []).find((p) => {
      const pCanon = normalizeCanonicalBodyName(p?.name);
      return (canon && pCanon === canon) || String(p?.name || "").trim().toLowerCase().replace(/[\s_-]+/g, "") === compact;
    });
    return toFiniteNumberOrNull(pl?.eclLonDeg);
  }

  function buildLiveUpdatedAspectHit(hit, skyState) {
    if (!hit || !skyState) return hit;
    const rawKind = String(hit.kind || "").trim().toLowerCase();
    const isFixedNatal = hit.isTransit !== true && (rawKind === "natal_aspect" || rawKind === "natal_retrograde" || hit.isTransit === false);
    if (isFixedNatal) return hit;

    const isGlobal = rawKind === "global_aspect" || Boolean(hit.isGlobalAspect);
    const actorRaw = hit.bodyA || hit.transitBodyName || hit.transitPlanet || "";
    const liveA = findLivePlanetInSky(skyState, actorRaw);
    const nextHit = { ...hit, _liveSkyState: skyState };

    if (liveA) {
      const lonA = toFiniteNumberOrNull(liveA.eclLonDeg);
      if (lonA !== null) {
        const zodA = resolveZodiacFromLonPure(lonA);
        nextHit.transitLonDeg = lonA;
        nextHit.lonADeg = lonA;
        if (zodA) {
          nextHit.transitSign = zodA.name;
          nextHit.transitDegFormatted = zodA.degFormatted;
        }
      }
      nextHit.isRetrograde = Boolean(liveA.isRetrograde);
      nextHit.bodyARx = Boolean(liveA.isRetrograde);
    }

    if (isGlobal) {
      const targetRaw = hit.bodyB || hit.natalBodyName || hit.natalLabel || "";
      const liveB = findLivePlanetInSky(skyState, targetRaw);
      if (liveB) {
        const lonB = toFiniteNumberOrNull(liveB.eclLonDeg);
        if (lonB !== null) {
          const zodB = resolveZodiacFromLonPure(lonB);
          nextHit.natalLonDeg = lonB;
          nextHit.lonBDeg = lonB;
          if (zodB) {
            nextHit.natalSign = zodB.name;
            nextHit.natalDegFormatted = zodB.degFormatted;
          }
        }
        nextHit.bodyBRx = Boolean(liveB.isRetrograde);
      }
    }

    const effLonA = toFiniteNumberOrNull(nextHit.transitLonDeg ?? nextHit.lonADeg);
    const effLonB = toFiniteNumberOrNull(nextHit.natalLonDeg ?? nextHit.lonBDeg)
      ?? (!isGlobal ? lookupNatalLonByBodyName(hit.natalBodyName || hit.natalLabel || hit.bodyB) : null);

    if (effLonA !== null && effLonB !== null) {
      const liveDelta = computeEclipticDeltaDeg(effLonA, effLonB);
      if (liveDelta !== null) {
        nextHit.eclDeltaDeg = liveDelta;
        const targetAngle = toFiniteNumberOrNull(hit.angleDeg);
        if (targetAngle !== null) {
          nextHit.orbDeg = Math.abs(liveDelta - targetAngle);
        } else {
          const matched = findCompassAspectForDelta(liveDelta)?.match || null;
          if (matched) {
            nextHit.orbDeg = toFiniteNumberOrNull(matched.orb);
            if (!nextHit.aspectName) nextHit.aspectName = matched.name;
            if (nextHit.angleDeg == null) nextHit.angleDeg = matched.angle;
          }
        }
      }
    }
    return nextHit;
  }

  function refreshFocusedReadingFromSky(skyState = currentSkyState) {
    if (!readingBodyEl || !activeReadingContext || !skyState) return false;
    if (skyState !== currentSkyState) currentSkyState = skyState;

    // 1. Live single-body placement card
    if (activeReadingContext.kind === "natal_placement" && activeReadingContext.isLive) {
      const livePl = findLivePlanetInSky(skyState, activeReadingContext.bodyName);
      if (!livePl) return false;
      const lon = toFiniteNumberOrNull(livePl.eclLonDeg);
      const zod = lon !== null ? resolveZodiacFromLonPure(lon) : null;
      if (lon !== null) activeReadingContext.eclLonDeg = lon;
      if (zod) {
        activeReadingContext.signName = zod.name;
        activeReadingContext.degFormatted = zod.degFormatted;
      }
      activeReadingContext.isRetrograde = Boolean(livePl.isRetrograde);
      if (currentClockText) activeReadingContext.observationLabel = currentClockText;

      const bodyName = normalizeCanonicalBodyName(activeReadingContext.bodyName) || activeReadingContext.bodyName;
      const bodyMeaning = getBodyMeaning(bodyName);
      const signMeaning = getSignMeaning(activeReadingContext.signName);
      const desc = describeNatalPlacement({
        bodyName,
        signName: activeReadingContext.signName,
        degFormatted: activeReadingContext.degFormatted,
        houseNum: null,
        isRetrograde: activeReadingContext.isRetrograde,
      });
      const altNum = toFiniteNumberOrNull(livePl.altDeg);
      const altTxt = altNum !== null
        ? (livePl.visible ? `Above horizon (${Math.round(altNum)}\u00b0 alt)` : `Below horizon (${Math.round(altNum)}\u00b0 alt)`)
        : "";
      const obsNote = [
        activeReadingContext.observationLabel ? `Current sky at ${activeReadingContext.observationLabel}` : "Current Live Sky Position",
        altTxt,
      ].filter(Boolean).join(" \u00b7 ");
      const liveSummary = [
        bodyMeaning?.plainIntro ? `${bodyMeaning.title} (${bodyMeaning.plainIntro})` : `${bodyName} in the live sky`,
        signMeaning
          ? `is currently moving through ${signMeaning.name} (${activeReadingContext.degFormatted || ""}) \u2014 ${signMeaning.plainSummary}`
          : `is currently at ${activeReadingContext.degFormatted || ""} ${activeReadingContext.signName || ""}.`,
      ].join(" ");

      const titleEl = readingBodyEl.querySelector('[data-live-reading-slot="title"]');
      if (titleEl) titleEl.textContent = `Live ${desc.headline}`;
      const obsEl = readingBodyEl.querySelector('[data-live-reading-slot="live-obs"]');
      if (obsEl) obsEl.textContent = obsNote;
      const signValEl = readingBodyEl.querySelector('[data-live-reading-slot="live-sign-val"]');
      if (signValEl && signMeaning) signValEl.textContent = `${signMeaning.name} ${activeReadingContext.degFormatted || ""}`.trim();
      const proseEl = readingBodyEl.querySelector('[data-live-reading-slot="live-prose"]');
      if (proseEl) proseEl.textContent = liveSummary;
      syncLiveDiagrams({ skyState });
      return true;
    }

    // 2. Live global aspect OR live transit-to-natal aspect card
    if (activeReadingContext.kind === "natal_aspect" && activeReadingContext.hit) {
      const hit = activeReadingContext.hit;
      const rawKind = String(hit.kind || "").trim().toLowerCase();
      const isFixedNatal = hit.isTransit !== true && (rawKind === "natal_aspect" || rawKind === "natal_retrograde" || hit.isTransit === false);
      if (isFixedNatal) return false;

      const liveHit = buildLiveUpdatedAspectHit(hit, skyState);
      if (rawKind === "global_aspect" || activeReadingContext.isGlobalAspect) {
        const bodyAName = normalizeCanonicalBodyName(liveHit.bodyA || liveHit.transitBodyName) || liveHit.bodyA || "Sun";
        const bodyBName = normalizeCanonicalBodyName(liveHit.bodyB || liveHit.natalBodyName) || liveHit.bodyB || "Moon";
        const angleNum = toFiniteNumberOrNull(liveHit.angleDeg);
        const orbNum = toFiniteNumberOrNull(liveHit.orbDeg);
        const deltaNum = toFiniteNumberOrNull(liveHit.eclDeltaDeg);
        const connectorSub = angleNum !== null
          ? `${angleNum}\u00b0${orbNum !== null ? ` \u00b7 ${orbNum.toFixed(1)}\u00b0 orb` : ""}${deltaNum !== null ? ` \u00b7 \u0394\u03bb ${deltaNum.toFixed(1)}\u00b0` : ""}`
          : (deltaNum !== null ? `\u0394\u03bb ${deltaNum.toFixed(1)}\u00b0` : "Live Sky Alignment");
        const posA = [liveHit.transitSign, liveHit.transitDegFormatted].filter(Boolean).join(" ");
        const posB = [liveHit.natalSign, liveHit.natalDegFormatted].filter(Boolean).join(" ");

        const roleEl = readingBodyEl.querySelector('[data-live-reading-slot="role"]');
        if (roleEl) roleEl.textContent = `Live Overhead Sky Alignment \u00b7 ${connectorSub}`;
        const actorPosEl = readingBodyEl.querySelector('[data-live-reading-slot="actor-pos"]');
        if (actorPosEl && posA) actorPosEl.textContent = posA;
        const targetPosEl = readingBodyEl.querySelector('[data-live-reading-slot="target-pos"]');
        if (targetPosEl && posB) targetPosEl.textContent = posB;
        const derivedEl = readingBodyEl.querySelector('[data-live-reading-slot="derived"]');
        if (derivedEl) {
          derivedEl.textContent = `Measured live along the tropical ecliptic: ${bodyAName} (${posA}) and ${bodyBName} (${posB}) are separated by ${deltaNum !== null ? `${deltaNum.toFixed(1)}\u00b0` : "\u2014"}${orbNum !== null && angleNum !== null ? ` (${orbNum.toFixed(1)}\u00b0 from an exact ${angleNum}\u00b0 ${liveHit.aspectName})` : ""}.`;
        }
        syncLiveDiagrams({ skyState });
        return true;
      }

      // Live transit-to-natal aspect
      const reading = buildTransparentTransitReading(liveHit, currentNatalChart, skyState, currentCatalogs);
      const connectorAngle = toFiniteNumberOrNull(liveHit.angleDeg ?? reading.formula.connector.angleDeg);
      const connectorOrb = toFiniteNumberOrNull(liveHit.orbDeg ?? reading.formula.connector.orbDeg);
      const deltaNum = toFiniteNumberOrNull(liveHit.eclDeltaDeg);
      const connectorSub = connectorAngle !== null
        ? `${connectorAngle}\u00b0${connectorOrb !== null ? ` \u00b7 ${connectorOrb.toFixed(1)}\u00b0 orb` : ""}${deltaNum !== null ? ` \u00b7 \u0394\u03bb ${deltaNum.toFixed(1)}\u00b0` : ""}`
        : (deltaNum !== null ? `\u0394\u03bb ${deltaNum.toFixed(1)}\u00b0` : "Inward Arc");

      const roleEl = readingBodyEl.querySelector('[data-live-reading-slot="role"]');
      if (roleEl) roleEl.textContent = `${reading.formula.connector.label} \u00b7 ${connectorSub}`;
      const derivedEl = readingBodyEl.querySelector('[data-live-reading-slot="derived"]');
      if (derivedEl && reading.howDerived) derivedEl.textContent = reading.howDerived;
      const skyNoteEl = readingBodyEl.querySelector('[data-live-reading-slot="sky-note"]');
      if (skyNoteEl && reading.skyNote) skyNoteEl.textContent = reading.skyNote;
      syncLiveDiagrams({ skyState });
      return true;
    }

    return false;
  }

  let lastMobilePlaybackSyncMs = 0;

  function syncEphemerisRowsInPlace(skyState = currentSkyState) {
    if (!ephemerisGridEl || !skyState) return;
    const planets = getAllSkyPlanetsWithPluto(skyState);
    if (!planets.length) return;
    const byName = new Map(planets.map((p) => [p.name, p]));
    const moon = byName.get("Moon");
    if (ephemerisMetaEl) {
      const nextMoonTxt = formatConsistentMoonPhase(moon);
      if (ephemerisMetaEl.textContent !== nextMoonTxt) ephemerisMetaEl.textContent = nextMoonTxt;
    }
    const rows = ephemerisGridEl.querySelectorAll(".ephem-row[data-entity-index]");
    for (const row of rows) {
      const entIdx = toFiniteNumberOrNull(row.dataset.entityIndex);
      if (entIdx === null) continue;
      const p = planets.find((b) => (b.entityIndex ?? ENTITY_SLOTS.PLANET_IDS[b.name]) === entIdx);
      if (!p) continue;
      const isVis = p.name === "Sun" ? Boolean(p.visible && skyState.showSun) : Boolean(p.visible);
      row.classList.toggle("is-below", !isVis);
      row.classList.toggle("is-rx", Boolean(p.isRetrograde));
      const zod = resolveZodiacFromLonPure(p.eclLonDeg) || p.zodiac;
      const signTxtEl = row.querySelector(".ephem-sign-txt");
      if (signTxtEl && zod?.name) {
        const nextTxt = `${zod.name.slice(0, 3)} ${zod.degFormatted || ""}`.trim();
        if (signTxtEl.textContent !== nextTxt) signTxtEl.textContent = nextTxt;
      }
    }
  }

  function syncEphemerisRowActiveStates() {
    if (!ephemerisGridEl) return;
    const rows = ephemerisGridEl.querySelectorAll(".ephem-row[data-entity-index]");
    for (const row of rows) {
      const entIdx = toFiniteNumberOrNull(row.dataset.entityIndex);
      const isLit = entIdx !== null && isLiveSkyEntityHighlighted(entIdx);
      row.classList.toggle("is-active", isLit);
      row.setAttribute("aria-pressed", String(isLit));
    }
  }

  function setSelectedSymbols(entityIndices) {
    activeSymbolSet = new Set();
    if (entityIndices && typeof entityIndices[Symbol.iterator] === "function") {
      for (const id of entityIndices) {
        if (PLANET_ENTITY_ID_SET.has(id)) activeSymbolSet.add(id);
      }
    }
    for (const id of Array.from(currentSelectedSet)) {
      if (PLANET_ENTITY_ID_SET.has(id) && !activeSymbolSet.has(id)) {
        currentSelectedSet.delete(id);
      }
    }
    if (!isElementParkedHiddenOnMobile(symbolsGridEl)) {
      renderSymbolsLegend();
    }
    if (!isElementParkedHiddenOnMobile(ephemerisGridEl)) {
      renderEphemerisGrid();
      syncEphemerisRowActiveStates();
    }
  }

  function hasActiveReadingContext() {
    return Boolean(activeReadingContext || currentStackDetails.length > 0);
  }

  function getActiveReadingKey() {
    if (activeReadingContext) return makeReadingContextKey(activeReadingContext);
    if (currentActiveEntity != null) return `entity:${currentActiveEntity}`;
    return null;
  }

  function setReadingBackLabel(label) {
    customBackLabel = label || null;
    if (readingBackLabelEl) readingBackLabelEl.textContent = resolveReadingBackLabel();
  }

  function syncReadingNestedNav() {
    if (!readingNestedNavEl) return;
    const active = hasActiveReadingContext();
    readingNestedNavEl.hidden = !active;
    if (readingBackLabelEl) {
      readingBackLabelEl.textContent = resolveReadingBackLabel();
    }
    if (readingCollapseBtnEl) {
      readingCollapseBtnEl.hidden = true;
    }
  }

  readingBackBtnEl?.addEventListener("click", (e) => {
    e.stopPropagation();
    onCollapseFocusedReading?.();
  });
  readingCollapseBtnEl?.addEventListener("click", (e) => {
    e.stopPropagation();
    onCollapseFocusedReading?.();
  });

  let manualClusterCode = null;
  let activeClusterCode = "Tau";
  let lastMarginBounds = null;
  let lastAvailLeft = 0;
  let lastAvailRight = 0;
  let lastEphemSig = "";

  let leftExpanded = false;
  let primerExpanded = false;
  let placePanelExpanded = false;
  let demoExpanded = false;
  let currentDemoState = null; // { kind, planetName, aspectName, hit } | null
  let insetExpanded = false;
  let natalExpanded = false;
  let birthEditorOpen = false;
  let transitsExpanded = false;
  let wasMobileBroadsheet = false;
  let autoExpandedForMobile = false;

  function syncInsetUiChrome() {
    if (insetExpandBtn) {
      insetExpandBtn.setAttribute("aria-expanded", String(insetExpanded));
      insetExpandBtn.textContent = insetExpanded ? "Fold \u25B4" : "Unfold \u25BE";
    }
    if (insetTabsEl) insetTabsEl.hidden = !insetExpanded;
    if (insetExpandedActionsEl) insetExpandedActionsEl.hidden = !insetExpanded;
  }

  function syncNatalUiChrome() {
    if (natalExpandedBodyEl) natalExpandedBodyEl.hidden = !natalExpanded;
    if (natalPlanetsDividerEl) natalPlanetsDividerEl.hidden = natalExpanded;
    if (natalPlanetsHintEl) natalPlanetsHintEl.hidden = natalExpanded;
    if (natalExpandBtn) {
      natalExpandBtn.setAttribute("aria-expanded", String(natalExpanded));
      natalExpandBtn.textContent = natalExpanded ? "Compact Chart" : "Full Chart";
    }
  }

  function syncPrimerUiChrome() {
    if (primerBodyEl) primerBodyEl.hidden = !primerExpanded;
    if (primerHeadEl) primerHeadEl.setAttribute("aria-expanded", String(primerExpanded));
    if (primerToggleBtn) {
      primerToggleBtn.setAttribute("aria-expanded", String(primerExpanded));
      primerToggleBtn.textContent = primerExpanded ? "\u25B4" : "\u25BE";
      primerToggleBtn.title = primerExpanded ? "Fold Chart Guide" : "Unfold Chart Guide";
    }
  }

  // -------------------------------------------------------------------------
  // 1. Dynamic Margin Sizing & Outer-Edge Framing (Generous Breathing Room Around Sky Disc)
  // -------------------------------------------------------------------------
  function applyColumnWidths() {
    if (!stageEl) return;
    if (cachedMarginsWindowW < 1040) return;
    const vw = cachedMarginsWindowW || lastMarginBounds?.viewportW || 1440;
    const canExpandLeftInline = lastAvailLeft >= 240;
    const canExpandRightInline = lastAvailRight >= 240;

    // Crisp resting width while preserving generous quiet breathing room beside the sky circle
    const quietLeftW = lastAvailLeft >= 420
      ? 332
      : (lastAvailLeft >= 330
        ? Math.min(312, Math.max(272, lastAvailLeft - 42))
        : Math.max(216, Math.min(268, lastAvailLeft - 24)));
    const quietRightW = lastAvailRight >= 420
      ? 332
      : (lastAvailRight >= 330
        ? Math.min(312, Math.max(272, lastAvailRight - 42))
        : Math.max(216, Math.min(268, lastAvailRight - 24)));

    // Gentle desktop hover-breathing (+20px) strictly outside sky horizon rim
    const hoverLeftW = Math.min(quietLeftW + 20, Math.max(quietLeftW, lastAvailLeft - 28));
    const hoverRightW = Math.min(quietRightW + 20, Math.max(quietRightW, lastAvailRight - 28));

    // Expanded details (Jupiter Rx Leo, About, Full Chart, Transits) open BIGGER and WIDER
    const leftWantsExpand = leftExpanded || primerExpanded || placePanelExpanded || demoExpanded;
    const finalLeftW = leftWantsExpand && canExpandLeftInline
      ? Math.max(336, Math.min(424, lastAvailLeft - 24))
      : quietLeftW;

    const rightWantsExpand = insetExpanded || natalExpanded || birthEditorOpen || transitsExpanded;
    const finalRightW = rightWantsExpand && canExpandRightInline
      ? Math.max(336, Math.min(424, lastAvailRight - 24))
      : quietRightW;

    // Push both columns toward the outer left/right viewport edges so the celestial circle
    // breathes with generous museum margin on both flanks at every desktop width.
    const mapLeftPx = lastMarginBounds ? Number(lastMarginBounds.left) : 390;
    const mapRightPx = lastMarginBounds ? Number(lastMarginBounds.right) : (vw - 390);
    const outerEdgePad = Math.max(16, Math.min(64, Math.round(vw * 0.018)));
    const minLeftCircleGap = leftWantsExpand ? 28 : 44;
    const minRightCircleGap = rightWantsExpand ? 28 : 44;
    const leftOffsetX = Math.max(14, Math.min(outerEdgePad, Math.round(mapLeftPx - minLeftCircleGap - finalLeftW)));
    const rightOffsetX = Math.max(14, Math.min(outerEdgePad, Math.round((vw - mapRightPx) - minRightCircleGap - finalRightW)));

    stageEl.style.setProperty("--stearns-left-w", `${finalLeftW}px`);
    stageEl.style.setProperty("--stearns-right-w", `${finalRightW}px`);
    stageEl.style.setProperty("--stearns-left-hover-w", `${hoverLeftW}px`);
    stageEl.style.setProperty("--stearns-right-hover-w", `${hoverRightW}px`);
    stageEl.style.setProperty("--stearns-left-x", `${leftOffsetX}px`);
    stageEl.style.setProperty("--stearns-right-x", `${rightOffsetX}px`);

    leftMarginEl?.classList.toggle("is-expanded", leftWantsExpand && canExpandLeftInline);
    rightMarginEl?.classList.toggle("is-expanded", rightWantsExpand && canExpandRightInline);
  }

  function updateMarginBounds(bounds, { isFullScreen = false, isTarotIntro = false, cameraMode = "zenith" } = {}) {
    if (!stageEl || !bounds) return;
    lastMarginBounds = bounds;
    const vw = window.innerWidth || bounds.viewportW || 1280;
    const isMobile = !isFullScreen && vw <= 1039;

    if (isMobile && !wasMobileBroadsheet) {
      insetExpanded = false;
      natalExpanded = false;
      autoExpandedForMobile = false;
      syncInsetUiChrome();
      syncNatalUiChrome();
    } else if (!isMobile && wasMobileBroadsheet) {
      if (autoExpandedForMobile) {
        insetExpanded = false;
        natalExpanded = false;
        autoExpandedForMobile = false;
        syncInsetUiChrome();
        syncNatalUiChrome();
      }
    }
    wasMobileBroadsheet = isMobile;

    // Maintain >= 18px clean dark museum gutter between side columns and the sky circle/plate
    lastAvailLeft = Math.floor(bounds.left - 18);
    lastAvailRight = Math.floor(vw - bounds.right - 18);

    const showMargins = !isFullScreen
      && !isTarotIntro
      && vw >= 1040
      && cameraMode === "zenith"
      && lastAvailLeft >= 184
      && lastAvailRight >= 184;

    document.body.classList.toggle("has-stearns-margins", showMargins);
    if (!showMargins) {
      leftMarginEl?.classList.remove("is-expanded");
      rightMarginEl?.classList.remove("is-expanded");
      if (currentCatalogs) {
        renderClusterInset();
        renderNatalFolio();
        renderEphemerisGrid();
      }
      return;
    }

    applyColumnWidths();
    if (currentCatalogs) {
      renderClusterInset();
      renderNatalFolio();
      renderEphemerisGrid();
    }
  }

  function canUseInlineLeft() {
    return (document.body.classList.contains("has-stearns-margins") && lastAvailLeft >= 250)
      || document.body.classList.contains("is-mobile-broadsheet");
  }

  function canUseInlineRight() {
    return (document.body.classList.contains("has-stearns-margins") && lastAvailRight >= 250)
      || document.body.classList.contains("is-mobile-broadsheet");
  }

  function setLeftExpanded(next) {
    const target = Boolean(next);
    if (target && !canUseInlineLeft() && currentStackDetails.length > 0 && typeof onOpenDossierOverlay === "function") {
      onOpenDossierOverlay();
      return;
    }
    leftExpanded = target;
    applyColumnWidths();
    renderReadingInsert();
  }

  function setInsetExpanded(next) {
    const target = Boolean(next);
    if (target && !canUseInlineRight() && typeof onOpenZoom === "function") {
      onOpenZoom("inset");
      return;
    }
    insetExpanded = target;
    autoExpandedForMobile = false;
    syncInsetUiChrome();
    applyColumnWidths();
    // Re-render canvas after width settles so tangent plate is razor sharp!
    renderClusterInset();
    requestAnimationFrame(() => renderClusterInset());
    notifySheetLayoutChanged();
  }

  function setNatalExpanded(next) {
    const target = Boolean(next);
    if (target && !canUseInlineRight() && typeof onOpenZoom === "function") {
      renderZoomNatalMirror();
      onOpenZoom("natal");
      return;
    }
    natalExpanded = target;
    autoExpandedForMobile = false;
    syncNatalUiChrome();
    applyColumnWidths();
    renderNatalFolio();
    notifySheetLayoutChanged();
  }

  function setBirthEditorOpen(next) {
    birthEditorOpen = Boolean(next);
    if (inlineBirthEditorEl) inlineBirthEditorEl.hidden = !birthEditorOpen;
    if (miniNatalStampEl) {
      miniNatalStampEl.setAttribute("aria-expanded", String(birthEditorOpen));
      miniNatalStampEl.classList.toggle("is-active", birthEditorOpen);
    }
    applyColumnWidths();
  }

  function setTransitsExpanded(next) {
    transitsExpanded = Boolean(next);
    if (transitsPlateEl) transitsPlateEl.hidden = !transitsExpanded;
    applyColumnWidths();
  }

  function setPrimerExpanded(next) {
    primerExpanded = Boolean(next);
    syncPrimerUiChrome();
    applyColumnWidths();
  }

  function setPlacePanelExpanded(next) {
    placePanelExpanded = Boolean(next);
    applyColumnWidths();
  }

  function setDemoExpanded(next) {
    demoExpanded = Boolean(next);
    applyColumnWidths();
  }

  function syncFocusedReadingDemoButtonsInPlace() {
    if (!activeReadingContext || !readingBodyEl) return false;
    if (!readingBodyEl.querySelector?.(".reading-hero")) return false;

    const aspectBtns = readingBodyEl.querySelectorAll('[data-reading-demo="aspect"]');
    for (const btn of aspectBtns) {
      const hit = activeReadingContext.hit || null;
      const active = Boolean(
        currentDemoState?.kind === "transit_aspect"
        && hit
        && (
          currentDemoState.hit === hit
          || (currentDemoState.hit?.headline && currentDemoState.hit.headline === hit?.headline)
        )
      );
      const wasActive = btn.classList.contains("is-active");
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
      if (wasActive !== active) {
        const inactiveLabel = btn.dataset.inactiveLabel || "Show Aspect on Sky";
        btn.innerHTML = active
          ? `<span>&#x2713; Showing on Sky &middot; Clear</span>`
          : `<span class="demo-play-tri" aria-hidden="true">&#x25B8;</span><span>${escHtml(inactiveLabel)}</span>`;
      }
    }

    const rxBtns = readingBodyEl.querySelectorAll('[data-reading-demo="retrograde"]');
    for (const btn of rxBtns) {
      const targetPlanet = String(btn.dataset.demoPlanet || "").trim().toLowerCase();
      const active = Boolean(
        currentDemoState?.kind === "retrograde"
        && (!targetPlanet || String(currentDemoState.planetName || "").trim().toLowerCase() === targetPlanet)
      );
      const wasActive = btn.classList.contains("is-active");
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
      if (wasActive !== active) {
        const inactiveLabel = btn.dataset.inactiveLabel || "Watch Retrograde Loop on Sky";
        btn.innerHTML = active
          ? `<span>&#x2713; Showing on Sky &middot; Clear</span>`
          : `<span class="demo-play-tri" aria-hidden="true">&#x25B8;</span><span>${escHtml(inactiveLabel)}</span>`;
      }
    }

    return true;
  }

  function setActiveDemoState(nextState) {
    currentDemoState = nextState || null;
    if (syncFocusedReadingDemoButtonsInPlace()) {
      return;
    }
    if (!isElementParkedHiddenOnMobile(readingBodyEl)) {
      renderReadingInsert();
    }
  }

  // Wire inline toggle buttons
  deeperReadingBtn?.addEventListener("click", () => setLeftExpanded(!leftExpanded));
  const togglePrimer = () => setPrimerExpanded(!primerExpanded);
  primerHeadEl?.addEventListener("click", (e) => {
    if (e.target.closest("button")) return;
    togglePrimer();
  });
  primerHeadEl?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); togglePrimer(); }
  });
  primerToggleBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    togglePrimer();
  });

  function getAscLonDeg() {
    if (currentNatalChart?.timeUnknown || !currentNatalChart?.risingSign) return null;
    const explicit = toFiniteNumberOrNull(currentNatalChart.risingSign.eclLonDeg);
    if (explicit !== null) return explicit;
    return resolvePlacementLonDeg(
      currentNatalChart.risingSign.name,
      currentNatalChart.risingSign.degFormatted,
      null
    );
  }

  function getNatalWheelPoints() {
    if (!currentNatalChart) return [];
    const pts = [];
    for (const p of currentNatalChart.placements || []) {
      const lon = resolvePlacementLonDeg(p.sign, p.degFormatted, p.eclLonDeg);
      if (lon != null) pts.push({ bodyKey: normalizeBodyKey(p.name), lonDeg: lon, isRetrograde: Boolean(p.isRetrograde) });
    }
    if (!currentNatalChart.timeUnknown && currentNatalChart.risingSign) {
      const lon = resolvePlacementLonDeg(
        currentNatalChart.risingSign.name,
        currentNatalChart.risingSign.degFormatted,
        currentNatalChart.risingSign.eclLonDeg
      );
      if (lon != null) pts.push({ bodyKey: "Ascendant", lonDeg: lon });
    }
    if (!currentNatalChart.timeUnknown && currentNatalChart.mcSign) {
      const lon = resolvePlacementLonDeg(
        currentNatalChart.mcSign.name,
        currentNatalChart.mcSign.degFormatted,
        currentNatalChart.mcSign.eclLonDeg
      );
      if (lon != null) pts.push({ bodyKey: "Midheaven", lonDeg: lon });
    }
    return pts;
  }

  function renderChartPrimer() {
    if (!primerLessonsEl || primerLessonsEl.dataset.rendered === "1") return;
    primerLessonsEl.dataset.rendered = "1";
    primerLessonsEl.textContent = "";

    for (const lesson of CHART_PRIMER_LESSONS) {
      const details = document.createElement("details");
      details.className = "primer-lesson";
      details.dataset.lessonId = lesson.id;

      let visualHtml = "";
      if (lesson.id === "retrograde-mechanics") {
        visualHtml = `
          <div class="reading-rx-diagram-wrap">
            ${svgRetrogradeLoopDiagram({
              planetName: "Mercury",
              signName: "Apparent Loop",
              width: 244,
              height: 110,
            })}
          </div>
        `;
      } else if (lesson.id === "aspects-and-degrees") {
        const aspectKeys = ["Conjunction", "Sextile", "Square", "Trine", "Opposition"];
        visualHtml = `
          <div class="primer-aspects-grid">
            ${aspectKeys.map((k) => {
              const ex = ASPECT_EXPLAINERS[k];
              return `
                <button type="button" class="primer-aspect-item primer-aspect-btn" data-demo-aspect="${escHtml(k)}" title="Draw ${escHtml(ex.name)} (${ex.angleDeg}\u00b0) live on the sky map">
                  ${svgAspectAngleBadge(k, { size: 28 })}
                  <div class="primer-aspect-copy">
                    <span class="primer-aspect-name">${escHtml(ex.name)} &middot; ${ex.angleDeg}&deg;</span>
                    <span class="primer-aspect-tag">${escHtml(ex.plainTag)}</span>
                  </div>
                  <span class="primer-aspect-play" aria-hidden="true">&#x25B8; Sky</span>
                </button>
              `;
            }).join("")}
          </div>
        `;
      }

      const playLabelMap = {
        "four-part-formula": "Play 4-Step Tour on Sky",
        "retrograde-mechanics": "Watch Retrograde Loop on Sky",
        "aspects-and-degrees": "Tour All 5 Aspects on Sky",
        "signs-vs-constellations": "See Precession Shift on Sky",
        "daily-transits": "Show Live Transit Web on Sky",
        "elements-and-modalities": "Tour Element Triangles on Sky",
      };
      const playLabel = playLabelMap[lesson.id] || "Play on Sky";

      details.innerHTML = `
        <summary class="primer-lesson-summary">
          <span class="primer-lesson-num">${escHtml(lesson.numeral)}</span>
          <span class="primer-lesson-head-copy">
            <span class="primer-lesson-title">${escHtml(lesson.title)}</span>
            <span class="primer-lesson-sub">${escHtml(lesson.subtitle)}</span>
          </span>
          <span class="primer-lesson-caret" aria-hidden="true">&#x25BE;</span>
        </summary>
        <div class="primer-lesson-body">
          <p class="primer-lesson-prose">${escHtml(lesson.body)}</p>
          ${visualHtml}
          <button type="button" class="tarot-demo-btn" data-demo-lesson="${escHtml(lesson.id)}">
            <span class="demo-play-tri" aria-hidden="true">&#x25B8;</span>
            <span>${escHtml(playLabel)}</span>
          </button>
          ${lesson.formulaHint ? `<p class="primer-formula-hint">${escHtml(lesson.formulaHint)}</p>` : ""}
        </div>
      `;

      details.querySelector("[data-demo-lesson]")?.addEventListener("click", (e) => {
        e.stopPropagation();
        if (typeof onStartSkyDemo === "function") {
          onStartSkyDemo({ kind: "lesson", lessonId: lesson.id });
        }
      });
      details.querySelectorAll("[data-demo-aspect]").forEach((aspBtn) => {
        aspBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          const aspectName = aspBtn.dataset.demoAspect;
          if (typeof onStartSkyDemo === "function") {
            onStartSkyDemo({ kind: "aspect", aspectName });
          }
        });
      });

      primerLessonsEl.appendChild(details);
    }
  }
  renderChartPrimer();
  syncPrimerUiChrome();

  // -------------------------------------------------------------------------
  // 2. Left Live Esoteric Reading Insert (`READING`) — Zero Redundant Stack!
  // -------------------------------------------------------------------------
  function renderReadingInsert() {
    if (!readingBodyEl) return;
    try {
      renderReadingInsertBody();
    } finally {
      notifySheetLayoutChanged();
    }
  }

  function renderReadingInsertBody() {
    syncReadingNestedNav();

    // A) Subtle Roman numeral breadcrumbs only when multiple targets are focused
    if (readingBreadcrumbsEl) {
      readingBreadcrumbsEl.textContent = "";
      if (currentStackDetails.length > 1) {
        currentStackDetails.forEach((d, idx) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = `reading-crumb${d.entityIndex === currentActiveEntity ? " is-active" : ""}`;
          btn.textContent = ROMAN_NUMERALS[idx] || String(idx + 1);
          btn.title = `${d.shortTitle || d.title}`;
          btn.addEventListener("click", () => {
            activeReadingContext = null;
            if (typeof onSelectStackEntry === "function") onSelectStackEntry(d.entityIndex);
          });
          readingBreadcrumbsEl.appendChild(btn);
        });
      }
    }

    readingBodyEl.textContent = "";
    const readingPlateEl = readingBodyEl.closest(".tarot-plate");
    const readingTitleEl = document.getElementById("st-reading-title");
    const hasActiveReading = Boolean(activeReadingContext || currentStackDetails.length > 0);
    readingPlateEl?.classList.toggle("is-focused", hasActiveReading);
    if (readingTitleEl) {
      if (hasActiveReading) {
        readingTitleEl.textContent = "READING";
      } else if (currentMode === "birth") {
        readingTitleEl.textContent = "BIRTH SKY";
      } else if (currentReadingMode === "global") {
        if (currentTimelineSpan === "7d") readingTitleEl.textContent = "7-DAY SKY WEATHER";
        else if (currentTimelineSpan === "30d") readingTitleEl.textContent = "30-DAY SKY WEATHER";
        else if (currentTimelineSpan === "6h") readingTitleEl.textContent = "SKY WEATHER \u00b7 6H";
        else readingTitleEl.textContent = "SKY WEATHER \u00b7 24H";
      } else {
        if (currentTimelineSpan === "7d") readingTitleEl.textContent = "7-DAY OUTLOOK";
        else if (currentTimelineSpan === "30d") readingTitleEl.textContent = "30-DAY OUTLOOK";
        else readingTitleEl.textContent = "DAILY READING";
      }
    }
    syncPanelLiveClocks();

    const deferDiagramsOnMobileSheet = Boolean(
      typeof window !== "undefined"
      && cachedMarginsWindowW < 1040
      && typeof requestAnimationFrame === "function"
      && (
        document.body?.classList?.contains("is-mobile-sheet-full")
        || document.body?.classList?.contains("has-mobile-sheet")
      )
    );

    // Priority 1: Explicit Natal OR Live Sky Placement Reading Context (Transparent 4-Part Building Blocks + Zodiac Wheel!)
    if (activeReadingContext?.kind === "natal_placement") {
      const ctx = activeReadingContext;
      const isLiveCtx = Boolean(ctx.isLive);
      const canonBodyName = normalizeCanonicalBodyName(ctx.bodyName) || ctx.bodyName;
      let effSignName = ctx.signName;
      let effDegFormatted = ctx.degFormatted;
      let effLonDeg = resolvePlacementLonDeg(ctx.signName, ctx.degFormatted, ctx.eclLonDeg);
      let effIsRx = Boolean(ctx.isRetrograde);
      let liveAltTxt = "";
      if (isLiveCtx && currentSkyState) {
        const livePl = findLivePlanetInSky(currentSkyState, canonBodyName);
        if (livePl) {
          const liveLon = toFiniteNumberOrNull(livePl.eclLonDeg);
          if (liveLon !== null) {
            effLonDeg = liveLon;
            const liveZod = resolveZodiacFromLonPure(liveLon);
            if (liveZod) {
              effSignName = liveZod.name;
              effDegFormatted = liveZod.degFormatted;
            }
          }
          effIsRx = Boolean(livePl.isRetrograde);
          const altNum = toFiniteNumberOrNull(livePl.altDeg);
          if (altNum !== null) {
            liveAltTxt = livePl.visible
              ? `Above horizon (${Math.round(altNum)}\u00b0 alt)`
              : `Below horizon (${Math.round(altNum)}\u00b0 alt)`;
          }
        }
      }
      const desc = describeNatalPlacement({
        bodyName: canonBodyName,
        signName: effSignName,
        degFormatted: effDegFormatted,
        houseNum: isLiveCtx ? null : ctx.houseNum,
        isRetrograde: effIsRx,
      });
      const bodyMeaning = getBodyMeaning(canonBodyName);
      const signMeaning = getSignMeaning(effSignName);
      const lonDeg = effLonDeg;

      if (isLiveCtx) {
        const bodySvg = svgBodyGlyph(canonBodyName, {
          size: 36,
          glowing: false,
          isRetrograde: effIsRx,
        });
        const signSvg = effSignName ? svgZodiacGlyph(effSignName, { size: 22 }) : "";
        const liveTitle = `Live ${desc.headline}`;
        const obsLabel = currentClockText || ctx.observationLabel;
        const obsNote = [
          obsLabel ? `Current sky at ${obsLabel}` : "Current Live Sky Position",
          liveAltTxt,
        ].filter(Boolean).join(" \u00b7 ");
        const buildLiveWheelSvg = () => (lonDeg != null
          ? svgAspectGeometryWheel({
              transitBody: canonBodyName,
              transitLonDeg: lonDeg,
              transitSign: effSignName,
              natalLonDeg: null,
              isRetrograde: effIsRx,
              isLive: true,
              isNatal: false,
              kind: "live",
              liveTransitSync: true,
              allNatalPoints: [],
              ascLonDeg: null,
              size: 256,
            })
          : "");
        const wheelSvg = !deferDiagramsOnMobileSheet ? buildLiveWheelSvg() : "";
        const liveSummary = [
          bodyMeaning?.plainIntro ? `${bodyMeaning.title} (${bodyMeaning.plainIntro})` : `${canonBodyName} in the live sky`,
          signMeaning ? `is currently moving through ${signMeaning.name} (${effDegFormatted || ""}) \u2014 ${signMeaning.plainSummary}` : `is currently at ${effDegFormatted || ""} ${effSignName || ""}.`,
        ].join(" ");

        readingBodyEl.innerHTML = `
          <div class="reading-hero">
            <span class="reading-sigil">${bodySvg}</span>
            <div class="reading-head-copy">
              <div class="reading-title" data-live-reading-slot="title">${escHtml(liveTitle)}</div>
              <div class="reading-role">${signSvg}<span>${escHtml(desc.roleCaption)}</span></div>
              <div class="reading-house" data-live-reading-slot="live-obs">${escHtml(obsNote)}</div>
            </div>
          </div>
          <p class="reading-prose" data-live-reading-slot="live-prose">${escHtml(liveSummary)}</p>
          ${lonDeg != null ? `<div class="reading-wheel-wrap"${deferDiagramsOnMobileSheet ? ' data-deferred-wheel="1" style="min-height:256px"' : ""}>${wheelSvg}</div>` : ""}
          <div class="reading-section-label">LIVE SKY POSITION</div>
          <div class="reading-blocks-list">
            ${bodyMeaning ? `
              <div class="reading-block-item">
                <div class="reading-block-head">
                  <span class="reading-block-label">POINT</span>
                  <span class="reading-block-val">${escHtml(bodyMeaning.title)}</span>
                </div>
                <p class="reading-block-meaning">${escHtml(bodyMeaning.plainIntro)}</p>
              </div>
            ` : ""}
            ${signMeaning ? `
              <div class="reading-block-item">
                <div class="reading-block-head">
                  <span class="reading-block-label">CURRENT SIGN</span>
                  <span class="reading-block-val" data-live-reading-slot="live-sign-val">${escHtml(signMeaning.name)} ${escHtml(effDegFormatted || "")}</span>
                </div>
                <p class="reading-block-meaning">${escHtml(signMeaning.plainSummary)}</p>
              </div>
            ` : ""}
          </div>
        `;
        attachCollapsibleHero(readingBodyEl, liveTitle);
        if (deferDiagramsOnMobileSheet && lonDeg != null) {
          const expectedCtx = activeReadingContext;
          const wheelWrapEl = readingBodyEl.querySelector('[data-deferred-wheel="1"]');
          requestAnimationFrame(() => {
            setTimeout(() => {
              if (activeReadingContext !== expectedCtx) return;
              if (wheelWrapEl && wheelWrapEl.isConnected) {
                wheelWrapEl.innerHTML = buildLiveWheelSvg();
                wheelWrapEl.style.minHeight = "";
                wheelWrapEl.removeAttribute("data-deferred-wheel");
                notifySheetLayoutChanged();
              }
            }, 0);
          });
        }
        if (readingFooterEl) readingFooterEl.hidden = false;
        if (deeperReadingBtn) deeperReadingBtn.textContent = leftExpanded ? "Quiet Margin" : "Deeper Reading";
        return;
      }

      const primer = buildTransparentPlacementReading(
        {
          bodyName: canonBodyName,
          signName: effSignName,
          degFormatted: effDegFormatted,
          houseNum: ctx.houseNum,
          isRetrograde: effIsRx,
        },
        currentNatalChart,
        currentCatalogs
      );
      const houseMeaning = getHouseMeaning(ctx.houseNum);
      const ascLonDeg = getAscLonDeg();
      const buildNatalPlacementWheelSvg = () => (lonDeg != null
        ? svgAspectGeometryWheel({
            transitBody: canonBodyName,
            transitLonDeg: lonDeg,
            transitSign: effSignName,
            natalLonDeg: null,
            isRetrograde: effIsRx,
            isLive: false,
            isNatal: true,
            kind: "natal",
            liveTransitSync: false,
            allNatalPoints: getNatalWheelPoints(),
            ascLonDeg,
            size: 256,
          })
        : "");
      const buildNatalPlacementRxSvg = () => (ctx.isRetrograde
        ? svgRetrogradeLoopDiagram({
            planetName: bodyMeaning?.title || ctx.bodyName,
            signName: ctx.signName,
            degFormatted: ctx.degFormatted,
            width: 244,
            height: 110,
          })
        : "");

      const bodySvg = svgBodyGlyph(ctx.bodyName, {
        size: 36,
        glowing: ctx.bodyName === "Sun" || ctx.bodyName === "Moon",
        isRetrograde: ctx.isRetrograde,
      });
      const signSvg = ctx.signName ? svgZodiacGlyph(ctx.signName, { size: 22 }) : "";
      const wheelSvg = !deferDiagramsOnMobileSheet ? buildNatalPlacementWheelSvg() : "";
      const rxDiagramSvg = !deferDiagramsOnMobileSheet ? buildNatalPlacementRxSvg() : "";

      readingBodyEl.innerHTML = `
        <div class="reading-hero">
          <span class="reading-sigil">${bodySvg}</span>
          <div class="reading-head-copy">
            <div class="reading-title">${escHtml(desc.headline)}</div>
            <div class="reading-role">${signSvg}<span>${escHtml(desc.roleCaption)}</span></div>
            ${desc.houseCaption ? `<div class="reading-house">${escHtml(desc.houseCaption)}</div>` : ""}
          </div>
        </div>
        <p class="reading-prose">${escHtml(primer.plainSummary || desc.reading)}</p>
        ${lonDeg != null ? `<div class="reading-wheel-wrap"${deferDiagramsOnMobileSheet ? ' data-deferred-wheel="1" style="min-height:256px"' : ""}>${wheelSvg}</div>` : ""}
        <div class="reading-section-label">BUILDING BLOCKS</div>
        <div class="reading-blocks-list">
          ${(primer.formulaSteps || []).map((st) => `
            <div class="reading-block-item">
              <div class="reading-block-head">
                <span class="reading-block-label">${escHtml(st.label)}</span>
                <span class="reading-block-val">${escHtml(st.value)}</span>
              </div>
              <p class="reading-block-meaning">${escHtml(st.meaning)}</p>
            </div>
          `).join("")}
        </div>
        ${ctx.isRetrograde ? `<div class="reading-rx-diagram-wrap"${deferDiagramsOnMobileSheet ? ' data-deferred-rx="1" style="min-height:110px"' : ""}>${rxDiagramSvg}</div>` : ""}
        ${leftExpanded ? `
          <div class="reading-expanded">
            ${svgTarotDivider({ motif: "diamond", width: 220 })}
            <div class="reading-section-label">HOW TO READ IT YOURSELF</div>
            <p class="reading-detail-line">${escHtml(primer.howToReadIt)}</p>
            ${bodyMeaning ? `<p class="reading-detail-line"><strong>${escHtml(bodyMeaning.title)}:</strong> ${escHtml(bodyMeaning.plainIntro)}</p>` : ""}
            ${signMeaning ? `<p class="reading-detail-line"><strong>${escHtml(signMeaning.name)} (${escHtml(signMeaning.archetype)}):</strong> ${escHtml(signMeaning.plainSummary)}</p>` : ""}
            ${houseMeaning ? `<p class="reading-detail-line"><strong>${escHtml(houseMeaning.name)}:</strong> ${escHtml(houseMeaning.plainMeaning)}</p>` : ""}
            ${primer.skyFact ? `<p class="reading-sky-note">${escHtml(primer.skyFact)}</p>` : ""}
          </div>
        ` : (primer.skyFact ? `<p class="reading-sky-note">${escHtml(primer.skyFact)}</p>` : "")}
      `;

      attachCollapsibleHero(readingBodyEl, desc.headline);
      if (deferDiagramsOnMobileSheet && (lonDeg != null || ctx.isRetrograde)) {
        const expectedCtx = activeReadingContext;
        const wheelWrapEl = readingBodyEl.querySelector('[data-deferred-wheel="1"]');
        const rxWrapEl = readingBodyEl.querySelector('[data-deferred-rx="1"]');
        requestAnimationFrame(() => {
          setTimeout(() => {
            if (activeReadingContext !== expectedCtx) return;
            let hydrated = false;
            if (wheelWrapEl && wheelWrapEl.isConnected && lonDeg != null) {
              wheelWrapEl.innerHTML = buildNatalPlacementWheelSvg();
              wheelWrapEl.style.minHeight = "";
              wheelWrapEl.removeAttribute("data-deferred-wheel");
              hydrated = true;
            }
            if (rxWrapEl && rxWrapEl.isConnected && ctx.isRetrograde) {
              rxWrapEl.innerHTML = buildNatalPlacementRxSvg();
              rxWrapEl.style.minHeight = "";
              rxWrapEl.removeAttribute("data-deferred-rx");
              hydrated = true;
            }
            if (hydrated) notifySheetLayoutChanged();
          }, 0);
        });
      }
      if (readingFooterEl) readingFooterEl.hidden = false;
      if (deeperReadingBtn) deeperReadingBtn.textContent = leftExpanded ? "Quiet Margin" : "Deeper Reading";
      return;
    }

    // Priority 2: Explicit Natal Aspect / Transit / Live Global Alignment Reading Context
    // Renders: 4-Part Glyph Formula + Live 360° Aspect Geometry Wheel + Retrograde S-Loop + How Astrologers Derive This!
    if (activeReadingContext?.kind === "natal_aspect") {
      const rawHit = activeReadingContext.hit;
      const hit = buildLiveUpdatedAspectHit(rawHit, currentSkyState || rawHit?._liveSkyState);

      // Global Sky Weather overhead planet-to-planet alignment (honestly non-natal!)
      if (hit?.kind === "global_aspect") {
        const bodyAName = normalizeCanonicalBodyName(hit.bodyA || hit.transitBodyName) || hit.bodyA || hit.transitBodyName || "Sun";
        const bodyBName = normalizeCanonicalBodyName(hit.bodyB || hit.natalBodyName) || hit.bodyB || hit.natalBodyName || "Moon";
        const lonA = toFiniteNumberOrNull(hit.transitLonDeg);
        const lonB = toFiniteNumberOrNull(hit.natalLonDeg);
        const orbNum = toFiniteNumberOrNull(hit.orbDeg);
        const angleNum = toFiniteNumberOrNull(hit.angleDeg);
        const deltaNum = toFiniteNumberOrNull(hit.eclDeltaDeg);
        const aspectSpec = COMPASS_ASPECTS.find((a) => a.name === hit.aspectName) || null;
        const bodyAMeta = getBodyMeaning(bodyAName);
        const bodyBMeta = getBodyMeaning(bodyBName);
        const bodyARx = Boolean(
          hit.bodyARx ?? (hit.bodyBRx === undefined ? hit.isRetrograde : false)
        ) && bodyAName !== "Sun" && bodyAName !== "Moon";
        const bodyBRx = Boolean(hit.bodyBRx) && bodyBName !== "Sun" && bodyBName !== "Moon";

        const actorSvg = svgBodyGlyph(bodyAName, { size: 30, glowing: bodyAName === "Sun" || bodyAName === "Moon", isRetrograde: bodyARx });
        const targetSvg = svgBodyGlyph(bodyBName, { size: 28, glowing: bodyBName === "Sun" || bodyBName === "Moon", isRetrograde: bodyBRx });
        const angleBadgeSvg = svgAspectAngleBadge(hit.aspectName || "Conjunction", { size: 38 });
        const connectorSub = angleNum !== null
          ? `${angleNum}\u00b0${orbNum !== null ? ` \u00b7 ${orbNum.toFixed(1)}\u00b0 orb` : ""}${deltaNum !== null ? ` \u00b7 \u0394\u03bb ${deltaNum.toFixed(1)}\u00b0` : ""}`
          : (deltaNum !== null ? `\u0394\u03bb ${deltaNum.toFixed(1)}\u00b0` : "Live Sky Alignment");

        const effLiveSky = currentSkyState || hit._liveSkyState;
        const liveLst = toFiniteNumberOrNull(effLiveSky?.timeState?.lstDeg);
        const liveLat = toFiniteNumberOrNull(effLiveSky?.latDeg ?? effLiveSky?.timeState?.latDeg);
        const liveJdTt = toFiniteNumberOrNull(effLiveSky?.timeState?.jdTt);
        const liveObl = toFiniteNumberOrNull(effLiveSky?.timeState?.obliquityDeg)
          ?? trueObliquityDeg(liveJdTt ?? 2451545.0);
        const liveAsc = (liveLst !== null && liveLat !== null)
          ? toFiniteNumberOrNull(computeAscendantAndMc(liveLst, liveLat, liveObl)?.ascendantLonDeg)
          : null;

        const buildGlobalWheelSvg = () => (lonA !== null
          ? svgAspectGeometryWheel({
              transitBody: bodyAName,
              transitLonDeg: lonA,
              transitSign: hit.transitSign || "",
              natalLabel: `Live ${bodyBName}`,
              natalBodyKey: bodyBName,
              natalLonDeg: lonB,
              natalSign: hit.natalSign || "",
              natalIsLive: true,
              aspectName: hit.aspectName || "",
              angleDeg: angleNum,
              orbDeg: orbNum,
              isRetrograde: bodyARx,
              natalIsRetrograde: bodyBRx,
              allNatalPoints: [],
              ascLonDeg: liveAsc,
              size: 256,
            })
          : "");
        const wheelSvg = !deferDiagramsOnMobileSheet ? buildGlobalWheelSvg() : "";

        const isAspectDemoActive = Boolean(
          currentDemoState?.kind === "transit_aspect"
          && (currentDemoState.hit === hit
              || (currentDemoState.hit?.headline && currentDemoState.hit.headline === hit?.headline))
        );

        const globalAspectInactiveLabel = `Show ${angleNum !== null ? `${angleNum}\u00b0 ${hit.aspectName || "Aspect"}` : "Alignment"} on Sky`;

        readingBodyEl.innerHTML = `
          <div class="reading-hero">
            <span class="reading-sigil">${svgBodyGlyph(bodyAName, { size: 35, glowing: bodyAName === "Sun" || bodyAName === "Moon", isRetrograde: bodyARx })}</span>
            <div class="reading-head-copy">
              <div class="reading-title">${escHtml(hit.headline || `${bodyAName} ${hit.aspectName || ""} ${bodyBName}`)}</div>
              <div class="reading-role" data-live-reading-slot="role">Live Overhead Sky Alignment &middot; ${escHtml(connectorSub)}</div>
            </div>
          </div>

          <div class="reading-formula-strip" aria-label="Live planetary alignment geometry">
            <div class="formula-node">
              <span class="formula-node-glyph">${actorSvg}</span>
              <span class="formula-node-name">${escHtml(bodyAName)}</span>
              <span class="formula-node-role" data-live-reading-slot="actor-pos">${escHtml([hit.transitSign, hit.transitDegFormatted].filter(Boolean).join(" "))}</span>
            </div>
            <div class="formula-connector">
              ${angleBadgeSvg}
              <span class="formula-connector-label">${escHtml(hit.aspectName || "Aspect")}</span>
            </div>
            <div class="formula-node">
              <span class="formula-node-glyph">${targetSvg}</span>
              <span class="formula-node-name">${escHtml(bodyBName)}</span>
              <span class="formula-node-role" data-live-reading-slot="target-pos">${escHtml([hit.natalSign, hit.natalDegFormatted].filter(Boolean).join(" "))}</span>
            </div>
          </div>

          ${lonA !== null ? `<div class="reading-wheel-wrap"${deferDiagramsOnMobileSheet ? ' data-deferred-wheel="1" style="min-height:256px"' : ""}>${wheelSvg}</div>` : ""}

          <div class="reading-demo-actions">
            <button type="button" class="tarot-demo-btn${isAspectDemoActive ? " is-active" : ""}" data-reading-demo="aspect" data-inactive-label="${escHtml(globalAspectInactiveLabel)}" aria-pressed="${isAspectDemoActive ? "true" : "false"}">
              ${isAspectDemoActive
                ? `<span>&#x2713; Showing on Sky &middot; Clear</span>`
                : `<span class="demo-play-tri" aria-hidden="true">&#x25B8;</span><span>${escHtml(globalAspectInactiveLabel)}</span>`}
            </button>
          </div>

          <p class="reading-prose">${escHtml(aspectSpec?.expect || `Live ecliptic ${hit.aspectName || "alignment"} between ${bodyAName} and ${bodyBName}.`)}</p>

          <div class="reading-section-label">LIVE ECLIPTIC GEOMETRY</div>
          <p class="reading-detail-line" data-live-reading-slot="derived">Measured live along the tropical ecliptic: ${escHtml(bodyAName)} (${escHtml([hit.transitSign, hit.transitDegFormatted].filter(Boolean).join(" "))}) and ${escHtml(bodyBName)} (${escHtml([hit.natalSign, hit.natalDegFormatted].filter(Boolean).join(" "))}) are separated by ${deltaNum !== null ? `${deltaNum.toFixed(1)}\u00b0` : "\u2014"}${orbNum !== null && angleNum !== null ? ` (${orbNum.toFixed(1)}\u00b0 from an exact ${angleNum}\u00b0 ${hit.aspectName})` : ""}.</p>
          ${bodyAMeta?.astronomicalNote ? `<p class="reading-sky-note"><strong>${escHtml(bodyAName)}:</strong> ${escHtml(bodyAMeta.astronomicalNote)}</p>` : ""}
          ${bodyBMeta?.astronomicalNote ? `<p class="reading-sky-note"><strong>${escHtml(bodyBName)}:</strong> ${escHtml(bodyBMeta.astronomicalNote)}</p>` : ""}
        `;

        const globalAspectBtn = readingBodyEl.querySelector('[data-reading-demo="aspect"]');
        globalAspectBtn?.addEventListener("click", () => {
          const liveActive = globalAspectBtn.classList.contains("is-active") || Boolean(
            currentDemoState?.kind === "transit_aspect"
            && (currentDemoState.hit === hit
                || (currentDemoState.hit?.headline && currentDemoState.hit.headline === hit?.headline))
          );
          if (liveActive) {
            onClearSkyDemo?.();
          } else if (typeof onStartSkyDemo === "function") {
            onStartSkyDemo({ kind: "transit_aspect", hit });
          }
        });

        // Match rich global reading provenance FIRST so card & focused hero share exact citations + `?` open state
        const mhGlobal = getMultiHorizonReading({ mode: "global", horizon: currentReadingHorizon });
        const gPool = [
          ...(Array.isArray(mhGlobal?.items) ? mhGlobal.items : []),
          ...(Array.isArray(mhGlobal?.sections?.globalAspectPeaks) ? mhGlobal.sections.globalAspectPeaks : []),
        ];
        const matchedGlobal = matchGlobalAspectItem(hit, gPool);
        const focusedGlobalWhy = buildWhyDetailsEl(matchedGlobal || hit, { placement: "hero", isGlobalAspect: true });
        attachCollapsibleHero(
          readingBodyEl,
          hit.headline || `${bodyAName} ${hit.aspectName || ""} ${bodyBName}`,
          { whyEl: focusedGlobalWhy }
        );
        if (deferDiagramsOnMobileSheet && lonA !== null) {
          const expectedCtx = activeReadingContext;
          const wheelWrapEl = readingBodyEl.querySelector('[data-deferred-wheel="1"]');
          requestAnimationFrame(() => {
            setTimeout(() => {
              if (activeReadingContext !== expectedCtx) return;
              if (wheelWrapEl && wheelWrapEl.isConnected) {
                wheelWrapEl.innerHTML = buildGlobalWheelSvg();
                wheelWrapEl.style.minHeight = "";
                wheelWrapEl.removeAttribute("data-deferred-wheel");
                notifySheetLayoutChanged();
              }
            }, 0);
          });
        }

        if (readingFooterEl) readingFooterEl.hidden = false;
        if (deeperReadingBtn) deeperReadingBtn.textContent = leftExpanded ? "Quiet Margin" : "Deeper Reading";
        return;
      }

      const reading = buildTransparentTransitReading(hit, currentNatalChart, currentSkyState || hit._liveSkyState, currentCatalogs);
      const actorKey = normalizeCanonicalBodyName(reading.formula.actor.bodyKey || hit.transitBodyName || hit.transitPlanet) || reading.formula.actor.bodyKey || hit.transitBodyName || hit.transitPlanet || "Sun";
      const targetKey = normalizeCanonicalBodyName(reading.formula.target.bodyKey || hit.natalBodyName) || reading.formula.target.bodyKey || hit.natalBodyName || "Ascendant";
      const isRx = Boolean(
        hit.kind === "natal_retrograde" || (hit.bodyARx ?? hit.isRetrogradeA ?? hit.isRetrograde)
      ) && actorKey !== "Sun" && actorKey !== "Moon";
      const normalizeNatalLookupKey = (rawName) => String(rawName || "")
        .trim()
        .toLowerCase()
        .replace(/^(?:natal|your)\s+/i, "")
        .replace(/[\s_-]+/g, "");
      const lookupNatalPlacement = (rawName) => {
        if (!rawName || !currentNatalChart) return null;
        const k = normalizeNatalLookupKey(rawName);
        if (!k) return null;
        return (currentNatalChart.placements || []).find(
          (p) => normalizeNatalLookupKey(p?.name) === k
        ) || null;
      };
      const natalTargetPl = hit.kind === "natal_retrograde" ? null : lookupNatalPlacement(targetKey);
      const natalRx = Boolean(
        hit.bodyBRx ?? hit.isRetrogradeB ?? hit.natalIsRetrograde ?? natalTargetPl?.isRetrograde
      ) && targetKey !== "Sun" && targetKey !== "Moon";
      const badgeKey = hit.kind === "natal_retrograde" ? "Retrograde" : (hit.aspectName || "Conjunction");
      const actorSvg = svgBodyGlyph(actorKey, {
        size: 30,
        glowing: actorKey === "Sun" || actorKey === "Moon",
        isRetrograde: isRx,
      });
      const targetSvg = hit.kind === "natal_retrograde" && reading.formula.target.sign
        ? svgZodiacGlyph(reading.formula.target.sign, { size: 26 })
        : svgBodyGlyph(targetKey, {
            size: 28,
            glowing: targetKey === "Sun" || targetKey === "Moon",
            isRetrograde: natalRx,
          });
      const angleBadgeSvg = svgAspectAngleBadge(badgeKey, { size: 38 });
      const connectorAngle = toFiniteNumberOrNull(hit.angleDeg ?? reading.formula.connector.angleDeg);
      const connectorOrb = toFiniteNumberOrNull(hit.orbDeg ?? reading.formula.connector.orbDeg);
      const connectorDelta = toFiniteNumberOrNull(hit.eclDeltaDeg);
      const connectorSub = connectorAngle !== null
        ? `${connectorAngle}\u00b0${connectorOrb !== null ? ` \u00b7 ${connectorOrb.toFixed(1)}\u00b0 orb` : ""}${connectorDelta !== null ? ` \u00b7 \u0394\u03bb ${connectorDelta.toFixed(1)}\u00b0` : ""}`
        : "Inward Arc";

      const ascLonDeg = getAscLonDeg();
      const lookupNatalLonFromChart = (rawName) => {
        if (!rawName || !currentNatalChart) return null;
        const k = normalizeNatalLookupKey(rawName);
        if (!k) return null;
        if (k === "ascendant" || k === "rising" || k === "asc") return toFiniteNumberOrNull(currentNatalChart.risingSign?.eclLonDeg);
        if (k === "descendant" || k === "dsc" || k === "desc") return toFiniteNumberOrNull(currentNatalChart.descendantSign?.eclLonDeg);
        if (k === "midheaven" || k === "mc" || k === "mediumcoeli") return toFiniteNumberOrNull(currentNatalChart.mcSign?.eclLonDeg);
        if (k === "ic" || k === "imumcoeli") return toFiniteNumberOrNull(currentNatalChart.icSign?.eclLonDeg);
        if (k === "meannode" || k === "meannorthnode") return toFiniteNumberOrNull(currentNatalChart.meanNorthNodeSign?.eclLonDeg);
        if (k === "northnode" || k === "truenode" || k === "rahu") return toFiniteNumberOrNull(currentNatalChart.northNodeSign?.eclLonDeg);
        if (k === "southnode" || k === "ketu") return toFiniteNumberOrNull(currentNatalChart.southNodeSign?.eclLonDeg);
        if (k === "partoffortune" || k === "lotoffortune" || k === "fortune" || k === "pof") {
          return toFiniteNumberOrNull(currentNatalChart.partOfFortune?.eclLonDeg ?? currentNatalChart.lotOfFortune?.eclLonDeg);
        }
        const pl = lookupNatalPlacement(rawName);
        return toFiniteNumberOrNull(pl?.eclLonDeg);
      };
      const isNatalAspectHit = hit.kind === "natal_aspect" || hit.isTransit === false;
      const isFixedSingleNatalRx = hit.kind === "natal_retrograde";
      const rawTransitLon = toFiniteNumberOrNull(hit.transitLonDeg ?? hit.lonADeg);
      const transitLon = rawTransitLon !== null
        ? rawTransitLon
        : (resolvePlacementLonDeg(hit.transitSign, hit.transitDegFormatted, null)
            ?? (isNatalAspectHit ? lookupNatalLonFromChart(actorKey) : null));
      const rawNatalLon = toFiniteNumberOrNull(hit.natalLonDeg ?? hit.lonBDeg);
      const natalLon = isFixedSingleNatalRx
        ? null
        : (rawNatalLon !== null
            ? rawNatalLon
            : (resolvePlacementLonDeg(hit.natalSign, hit.natalDegFormatted, null)
                ?? lookupNatalLonFromChart(targetKey)));

      const deferDiagramsOnFullMobileSheet = deferDiagramsOnMobileSheet;
      const wheelSvg = (!deferDiagramsOnFullMobileSheet && transitLon != null)
        ? svgAspectGeometryWheel({
            transitBody: actorKey,
            transitLonDeg: transitLon,
            transitSign: hit.transitSign || "",
            natalLabel: reading.formula.target.name,
            natalBodyKey: targetKey,
            natalLonDeg: natalLon,
            natalSign: hit.natalSign || "",
            aspectName: hit.aspectName || "",
            angleDeg: toFiniteNumberOrNull(hit.angleDeg),
            orbDeg: toFiniteNumberOrNull(hit.orbDeg),
            isRetrograde: isRx,
            natalIsRetrograde: natalRx,
            isNatal: isFixedSingleNatalRx || isNatalAspectHit,
            isLive: !isFixedSingleNatalRx && !isNatalAspectHit,
            kind: isFixedSingleNatalRx ? "natal" : (isNatalAspectHit ? "natal_aspect" : "transit"),
            liveTransitSync: !isFixedSingleNatalRx && !isNatalAspectHit,
            peakTransitLonDeg: toFiniteNumberOrNull(hit.peakTransitLonDeg),
            allNatalPoints: getNatalWheelPoints(),
            ascLonDeg,
            size: 256,
          })
        : "";

      const rxDiagramSvg = (!deferDiagramsOnFullMobileSheet && isRx)
        ? svgRetrogradeLoopDiagram({
            planetName: reading.formula.actor.name,
            signName: hit.transitSign || "",
            degFormatted: hit.transitDegFormatted || "",
            width: 244,
            height: 110,
          })
        : "";

      const isAspectDemoActive = Boolean(
        currentDemoState?.kind === "transit_aspect"
        && (currentDemoState.hit === hit
            || (currentDemoState.hit?.headline && currentDemoState.hit.headline === hit?.headline))
      );
      const isRxDemoActive = Boolean(
        currentDemoState?.kind === "retrograde"
        && String(currentDemoState.planetName || "").toLowerCase() === String(reading.formula.actor.name || "").toLowerCase()
      );

      const aspectInactiveLabel = `Show ${hit.angleDeg != null ? `${hit.angleDeg}\u00b0 ${hit.aspectName || "Aspect"}` : "Aspect"} on Sky`;
      const rxInactiveLabel = `Watch ${reading.formula.actor.name} Retrograde Loop on Sky`;

      readingBodyEl.innerHTML = `
        <div class="reading-hero">
          <span class="reading-sigil">${svgBodyGlyph(actorKey, { size: 35, glowing: actorKey === "Sun" || actorKey === "Moon", isRetrograde: isRx })}</span>
          <div class="reading-head-copy">
            <div class="reading-title">${escHtml(reading.headline)}</div>
            <div class="reading-role" data-live-reading-slot="role">${escHtml(reading.formula.connector.label)} &middot; ${escHtml(connectorSub)}</div>
          </div>
        </div>

        <div class="reading-formula-strip" aria-label="Four-part reading formula">
          <div class="formula-node">
            <span class="formula-node-glyph">${actorSvg}</span>
            <span class="formula-node-name">${escHtml(reading.formula.actor.name)}</span>
            <span class="formula-node-role">${escHtml(reading.formula.actor.governs)}</span>
          </div>
          <div class="formula-connector">
            ${angleBadgeSvg}
            <span class="formula-connector-label">${escHtml(reading.formula.connector.label)}</span>
          </div>
          <div class="formula-node">
            <span class="formula-node-glyph">${targetSvg}</span>
            <span class="formula-node-name">${escHtml(reading.formula.target.name)}</span>
            <span class="formula-node-role">${escHtml(reading.formula.target.governs)}</span>
          </div>
        </div>

        ${transitLon != null ? `<div class="reading-wheel-wrap"${deferDiagramsOnFullMobileSheet ? ' data-deferred-wheel="1" style="min-height:256px"' : ""}>${wheelSvg}</div>` : ""}
        ${isRx ? `<div class="reading-rx-diagram-wrap"${deferDiagramsOnFullMobileSheet ? ' data-deferred-rx="1" style="min-height:110px"' : ""}>${rxDiagramSvg}</div>` : ""}

        <div class="reading-demo-actions">
          ${hit.kind !== "natal_retrograde" ? `
            <button type="button" class="tarot-demo-btn${isAspectDemoActive ? " is-active" : ""}" data-reading-demo="aspect" data-inactive-label="${escHtml(aspectInactiveLabel)}" aria-pressed="${isAspectDemoActive ? "true" : "false"}">
              ${isAspectDemoActive
                ? `<span>&#x2713; Showing on Sky &middot; Clear</span>`
                : `<span class="demo-play-tri" aria-hidden="true">&#x25B8;</span><span>${escHtml(aspectInactiveLabel)}</span>`}
            </button>
          ` : ""}
          ${isRx ? `
            <button type="button" class="tarot-demo-btn tarot-demo-btn--rx${isRxDemoActive ? " is-active" : ""}" data-reading-demo="retrograde" data-demo-planet="${escHtml(reading.formula.actor.name)}" data-inactive-label="${escHtml(rxInactiveLabel)}" aria-pressed="${isRxDemoActive ? "true" : "false"}">
              ${isRxDemoActive
                ? `<span>&#x2713; Showing on Sky &middot; Clear</span>`
                : `<span class="demo-play-tri" aria-hidden="true">&#x25B8;</span><span>${escHtml(rxInactiveLabel)}</span>`}
            </button>
          ` : ""}
        </div>

        <p class="reading-prose">${escHtml(reading.plainTheme)}</p>

        <div class="reading-section-label">HOW ASTROLOGERS DERIVE THIS</div>
        <p class="reading-detail-line" data-live-reading-slot="derived">${escHtml(reading.howDerived)}</p>

        ${reading.retrogradeNote ? `<p class="reading-detail-line reading-detail-line--rx"><strong>Retrograde Motion:</strong> ${escHtml(reading.retrogradeNote)}</p>` : ""}
        ${reading.skyNote ? `<p class="reading-sky-note" data-live-reading-slot="sky-note">${escHtml(reading.skyNote)}</p>` : ""}
      `;

      const aspectWhyEl = buildWhyDetailsEl(hit, { placement: "hero" });
      attachCollapsibleHero(readingBodyEl, reading.headline, { whyEl: aspectWhyEl });

      if (deferDiagramsOnFullMobileSheet) {
        const expectedCtx = activeReadingContext;
        const wheelWrapEl = readingBodyEl.querySelector('[data-deferred-wheel="1"]');
        const rxWrapEl = readingBodyEl.querySelector('[data-deferred-rx="1"]');
        requestAnimationFrame(() => {
          setTimeout(() => {
            if (activeReadingContext !== expectedCtx) return;
            let hydrated = false;
            if (wheelWrapEl && wheelWrapEl.isConnected && transitLon != null) {
              wheelWrapEl.innerHTML = svgAspectGeometryWheel({
                transitBody: actorKey,
                transitLonDeg: transitLon,
                transitSign: hit.transitSign || "",
                natalLabel: reading.formula.target.name,
                natalBodyKey: targetKey,
                natalLonDeg: natalLon,
                natalSign: hit.natalSign || "",
                aspectName: hit.aspectName || "",
                angleDeg: toFiniteNumberOrNull(hit.angleDeg),
                orbDeg: toFiniteNumberOrNull(hit.orbDeg),
                isRetrograde: isRx,
                natalIsRetrograde: natalRx,
                isNatal: isFixedSingleNatalRx || isNatalAspectHit,
                isLive: !isFixedSingleNatalRx && !isNatalAspectHit,
                kind: isFixedSingleNatalRx ? "natal" : (isNatalAspectHit ? "natal_aspect" : "transit"),
                liveTransitSync: !isFixedSingleNatalRx && !isNatalAspectHit,
                peakTransitLonDeg: toFiniteNumberOrNull(hit.peakTransitLonDeg),
                allNatalPoints: getNatalWheelPoints(),
                ascLonDeg,
                size: 256,
              });
              wheelWrapEl.style.minHeight = "";
              wheelWrapEl.removeAttribute("data-deferred-wheel");
              hydrated = true;
            }
            if (rxWrapEl && rxWrapEl.isConnected && isRx) {
              rxWrapEl.innerHTML = svgRetrogradeLoopDiagram({
                planetName: reading.formula.actor.name,
                signName: hit.transitSign || "",
                degFormatted: hit.transitDegFormatted || "",
                width: 244,
                height: 110,
              });
              rxWrapEl.style.minHeight = "";
              rxWrapEl.removeAttribute("data-deferred-rx");
              hydrated = true;
            }
            if (hydrated) notifySheetLayoutChanged();
          }, 0);
        });
      }

      const aspectDemoBtn = readingBodyEl.querySelector('[data-reading-demo="aspect"]');
      aspectDemoBtn?.addEventListener("click", () => {
        const liveActive = aspectDemoBtn.classList.contains("is-active") || Boolean(
          currentDemoState?.kind === "transit_aspect"
          && (currentDemoState.hit === hit
              || (currentDemoState.hit?.headline && currentDemoState.hit.headline === hit?.headline))
        );
        if (liveActive) {
          onClearSkyDemo?.();
        } else if (typeof onStartSkyDemo === "function") {
          onStartSkyDemo({ kind: "transit_aspect", hit });
        }
      });
      const rxDemoBtn = readingBodyEl.querySelector('[data-reading-demo="retrograde"]');
      rxDemoBtn?.addEventListener("click", () => {
        const liveActive = rxDemoBtn.classList.contains("is-active") || Boolean(
          currentDemoState?.kind === "retrograde"
          && String(currentDemoState.planetName || "").toLowerCase() === String(reading.formula.actor.name || "").toLowerCase()
        );
        if (liveActive) {
          onClearSkyDemo?.();
        } else if (typeof onStartSkyDemo === "function") {
          onStartSkyDemo({ kind: "retrograde", planetName: reading.formula.actor.name });
        }
      });

      if (readingFooterEl) readingFooterEl.hidden = false;
      if (deeperReadingBtn) deeperReadingBtn.textContent = leftExpanded ? "Quiet Margin" : "Deeper Reading";
      return;
    }

    // Priority 3: Retrograde Guide Context (Always renders Live Retrograde S-Loop Diagram + Toggle on Sky button!)
    if (activeReadingContext?.kind === "retrograde_guide") {
      const allSkyPlanets = getAllSkyPlanetsWithPluto(currentSkyState);
      const rxList = allSkyPlanets.filter((p) => p.isRetrograde);
      const requestedName = activeReadingContext.planetName || null;
      const leadRx = (requestedName && rxList.find((p) => p.name === requestedName))
        || (requestedName && allSkyPlanets.find((p) => p.name === requestedName))
        || rxList[0]
        || null;
      const demoPlanetName = requestedName || leadRx?.name || "Jupiter";
      const rxSummary = rxList.length > 0
        ? `Currently retrograde in the sky (${rxList.length}): ${rxList.map((p) => {
            const z = p.zodiac || resolveZodiacFromLonPure(p.eclLonDeg);
            return z?.name ? `${p.name} (${z.name})` : p.name;
          }).join(", ")}.`
        : "All planets are currently moving direct across this hour.";

      const isRxDemoActive = currentDemoState?.kind === "retrograde";

      const rxDiagramSvg = svgRetrogradeLoopDiagram({
        planetName: demoPlanetName,
        signName: leadRx?.zodiac?.name || resolveZodiacFromLonPure(leadRx?.eclLonDeg)?.name || "Apparent S-Loop",
        degFormatted: leadRx?.zodiac?.degFormatted || "",
        width: 244,
        height: 112,
      });

      const rxGuideInactiveLabel = `Watch ${demoPlanetName} Retrograde Loop on Sky`;

      readingBodyEl.innerHTML = `
        <div class="reading-hero">
          <span class="reading-sigil">${svgBodyGlyph("Retrograde", { size: 24 })}</span>
          <div class="reading-head-copy">
            <div class="reading-title">${escHtml(requestedName ? `${requestedName} Retrograde` : RETROGRADE_GUIDE.title)}</div>
            <div class="reading-role">Apparent Backward Drift &amp; Orbital Station</div>
          </div>
        </div>
        <div class="reading-rx-diagram-wrap">${rxDiagramSvg}</div>
        <div class="reading-demo-actions">
          <button type="button" class="tarot-demo-btn tarot-demo-btn--rx${isRxDemoActive ? " is-active" : ""}" data-reading-demo="retrograde" data-inactive-label="${escHtml(rxGuideInactiveLabel)}" aria-pressed="${isRxDemoActive ? "true" : "false"}">
            ${isRxDemoActive
              ? `<span>&#x2713; Showing on Sky &middot; Clear</span>`
              : `<span class="demo-play-tri" aria-hidden="true">&#x25B8;</span><span>${escHtml(rxGuideInactiveLabel)}</span>`}
          </button>
        </div>
        <p class="reading-prose">${escHtml(RETROGRADE_PLAIN_EXPLAINER)}</p>
        <p class="reading-sky-note">${escHtml(rxSummary)}</p>
        <div class="reading-section-label">WHY IT HAPPENS IN THE SKY</div>
        <p class="reading-detail-line">${escHtml(RETROGRADE_GUIDE.astronomy)}</p>
        <p class="reading-detail-line">${escHtml(RETROGRADE_GUIDE.esoteric)}</p>
      `;

      const rxGuideBtn = readingBodyEl.querySelector('[data-reading-demo="retrograde"]');
      rxGuideBtn?.addEventListener("click", () => {
        const liveActive = rxGuideBtn.classList.contains("is-active") || currentDemoState?.kind === "retrograde";
        if (liveActive) {
          onClearSkyDemo?.();
        } else if (typeof onStartSkyDemo === "function") {
          onStartSkyDemo({ kind: "retrograde", planetName: demoPlanetName });
        }
      });

      attachCollapsibleHero(readingBodyEl, requestedName ? `${requestedName} Retrograde` : RETROGRADE_GUIDE.title);
      if (readingFooterEl) readingFooterEl.hidden = false;
      if (deeperReadingBtn) deeperReadingBtn.textContent = leftExpanded ? "Quiet Margin" : "Deeper Reading";
      return;
    }

    // Priority 4: Active Selected Target on the Poster (Constellation, Planet, Sun, Moon, Feature)
    const activeDetail = currentStackDetails.find((d) => d.entityIndex === currentActiveEntity)
      || currentStackDetails[currentStackDetails.length - 1]
      || null;

    if (!activeDetail) {
      // Unboxed editorial 2-tab underline switcher: Personal (Natal Transits) <-> Sky Weather (General Astronomy)
      const modeTabsEl = document.createElement("div");
      modeTabsEl.className = "reading-mode-tabs";
      modeTabsEl.setAttribute("role", "tablist");
      modeTabsEl.setAttribute("aria-label", "Reading mode");

      const personalTab = document.createElement("button");
      personalTab.type = "button";
      personalTab.className = `reading-mode-tab${currentReadingMode === "personal" ? " is-active" : ""}`;
      personalTab.dataset.readingMode = "personal";
      personalTab.setAttribute("role", "tab");
      personalTab.setAttribute("aria-selected", String(currentReadingMode === "personal"));
      personalTab.textContent = "Personal";
      personalTab.addEventListener("click", () => setReadingMode("personal"));

      const globalTab = document.createElement("button");
      globalTab.type = "button";
      globalTab.className = `reading-mode-tab${currentReadingMode === "global" ? " is-active" : ""}`;
      globalTab.dataset.readingMode = "global";
      globalTab.setAttribute("role", "tab");
      globalTab.setAttribute("aria-selected", String(currentReadingMode === "global"));
      globalTab.textContent = "Sky Weather";
      globalTab.addEventListener("click", () => setReadingMode("global"));

      modeTabsEl.appendChild(personalTab);
      modeTabsEl.appendChild(globalTab);
      readingBodyEl.appendChild(modeTabsEl);
      renderReadingHorizonTabs(readingBodyEl);

      // Branch A: Global Sky Weather Mode (Calm Glance Default + Progressive Disclosure Drawers)
      if (currentReadingMode === "global") {
        const globalReading = getMultiHorizonReading({ mode: "global", horizon: currentReadingHorizon });
        const weather = computeGlobalSkyWeather(currentSkyState);
        const panel = document.createElement("div");
        panel.className = "sky-weather-panel";

        const weatherCtxNote = document.createElement("p");
        weatherCtxNote.className = "mobile-sheet-context-note";
        weatherCtxNote.textContent = "Live planetary movements, lunar phase, and sky events overhead right now.";
        panel.appendChild(weatherCtxNote);

        // Calm Glance Lead: Headline + 2-sentence plain-English overview
        const globalHeadP = document.createElement("p");
        globalHeadP.className = "now-feed-headline";
        globalHeadP.textContent = globalReading?.headline
          || (weather.lunar?.phaseName ? `${weather.lunar.phaseName} Overhead` : "Overhead Sky Weather");
        panel.appendChild(globalHeadP);

        const globalOverviewFallback = weather.lunar
          ? `The Moon is ${weather.lunar.phaseName || "overhead"}${weather.lunar.signName ? ` in ${weather.lunar.signName}` : ""}${weather.alignments.length > 0 ? ` with ${weather.alignments.length} active planetary alignment${weather.alignments.length === 1 ? "" : "s"} in orb.` : "."}`
          : "Live planetary alignments, lunar phase, and notable sky events calculated from the current sky.";
        const { preview: globalOverviewPreview, overflow: globalOverviewOverflow } = trimToCalmSentences(
          globalReading?.overview || globalOverviewFallback,
          2
        );
        const globalSumP = document.createElement("p");
        globalSumP.className = "now-feed-summary";
        globalSumP.textContent = globalOverviewPreview;
        panel.appendChild(globalSumP);

        const globalItemsPool = [
          ...(Array.isArray(globalReading?.items) ? globalReading.items : []),
          ...(Array.isArray(globalReading?.sections?.globalAspectPeaks) ? globalReading.sections.globalAspectPeaks : []),
        ];
        const buildAlignmentCard = (al) => {
          const card = document.createElement("div");
          card.className = "reading-item-card";
          const rowKey = makeReadingContextKey({ kind: "natal_aspect", hit: al, isGlobalAspect: true }, { isGlobalAspect: true });
          const isLit = Boolean(rowKey && getActiveReadingKey() === rowKey);
          const row = document.createElement("button");
          row.type = "button";
          row.className = `sky-weather-row${isLit ? " is-active" : ""}`;
          row.setAttribute("aria-expanded", String(isLit));
          const bSvg = svgBodyGlyph(al.bodyA, { size: 16, isRetrograde: Boolean(al.bodyARx) });
          const aSvg = svgAspectAngleBadge(al.aspectName, { size: 20 });
          row.innerHTML = `
            <span class="st-transit-badges" aria-hidden="true">${bSvg}${aSvg}</span>
            <span class="sky-weather-row-copy">
              <span class="sky-weather-row-top">
                <span class="sky-weather-row-title">${escHtml(al.headline)}</span>
                <span class="sky-weather-row-stat">${al.orbDeg.toFixed(1)}\u00b0 orb</span>
              </span>
              <span class="sky-weather-row-sub">${escHtml(`${al.angleDeg}\u00b0 ${al.aspectName} \u00b7 ${al.transitSign} ${al.transitDegFormatted} \u2194 ${al.natalSign} ${al.natalDegFormatted}`)}</span>
            </span>
            <span class="st-row-chev" aria-hidden="true">&#x25BE;</span>
          `;
          row.addEventListener("click", () => {
            // Unified single sky-demo handoff: focusNatalAspect checks collapse toggle guard FIRST,
            // then syncs Brass Compass (skipSkyDemo: true) and launches the single canonical overhead aspect visualization!
            const ids = [al.transitEntityId, al.natalEntityId].filter((x) => x != null);
            focusNatalAspect(al, ids, al.transitEntityId ?? al.natalEntityId ?? ids[0], { isGlobalAspect: true });
          });
          const matchedGlobal = matchGlobalAspectItem(al, globalItemsPool);
          const whyEl = buildWhyDetailsEl(matchedGlobal || al, { isGlobalAspect: true });
          appendCardRowWithWhy(card, row, whyEl);
          return card;
        };

        // Calm Glance Top 3 Highest-Signal Sky Items (Lunar lead + top 2 alignments, or top 3 lunations/alignments)
        const glanceList = document.createElement("div");
        glanceList.className = "sky-weather-list reading-glance-list";
        let glanceCount = 0;

        const renderDynamicLunarIcon = (lunarSpec, size = 20) => {
          let input = lunarSpec;
          if (lunarSpec && typeof lunarSpec === "object") {
            const rawElong = toFiniteNumberOrNull(lunarSpec.elongDeg ?? lunarSpec.elongationDeg ?? lunarSpec.phaseDeg);
            const rawPct = toFiniteNumberOrNull(lunarSpec.illumPct ?? lunarSpec.phasePct);
            const pName = String(lunarSpec.phaseName || "").toLowerCase();
            if (rawElong === null && rawPct === null && pName) {
              if (pName.includes("new")) input = 0;
              else if (pName.includes("first quarter")) input = 90;
              else if (pName.includes("full")) input = 180;
              else if (pName.includes("last quarter") || pName.includes("third quarter")) input = 270;
              else if (pName.includes("waxing gibbous")) input = 135;
              else if (pName.includes("waning gibbous")) input = 225;
              else if (pName.includes("waning crescent")) input = 315;
              else if (pName.includes("waxing crescent")) input = 45;
            } else {
              input = {
                elongationDeg: rawElong,
                phaseFrac: toFiniteNumberOrNull(lunarSpec.phaseFrac),
                phasePct: rawPct,
                waxing: typeof lunarSpec.waxing === "boolean" ? lunarSpec.waxing : undefined,
              };
            }
          }
          const glyph = formatLunarPhaseGlyph(input);
          return glyph.svg
            .replace('width="15" height="15"', `width="${size}" height="${size}"`)
            .replace('class="m-lunar-svg"', 'class="m-lunar-svg st-lunar-phase-svg"');
        };

        const horizonLunations = Array.isArray(globalReading?.sections?.lunations)
          ? globalReading.sections.lunations
          : [];
        const buildLunationCard = (lun) => {
          const card = document.createElement("div");
          card.className = "reading-item-card";
          const row = document.createElement("div");
          row.className = "sky-weather-row";
          row.innerHTML = `
            <span aria-hidden="true">${renderDynamicLunarIcon(lun, 19)}</span>
            <span class="sky-weather-row-copy">
              <span class="sky-weather-row-top">
                <span class="sky-weather-row-title">${escHtml(lun.headline || `${lun.phaseName} in ${lun.sign}`)}</span>
                <span class="sky-weather-row-stat">${escHtml(lun.timestamp?.dateTimeLabel || lun.dateLabel || "")}</span>
              </span>
              <span class="sky-weather-row-sub">${escHtml([lun.sign, lun.degFormatted].filter(Boolean).join(" "))}</span>
            </span>
          `;
          const whyEl = buildWhyDetailsEl(lun);
          appendCardRowWithWhy(card, row, whyEl);
          return card;
        };

        let extraLunations = [];
        if ((currentReadingHorizon === "7d" || currentReadingHorizon === "30d") && horizonLunations.length > 0) {
          glanceList.appendChild(buildLunationCard(horizonLunations[0]));
          glanceCount += 1;
          extraLunations = horizonLunations.slice(1);
        } else if (weather.lunar) {
          const lun = weather.lunar;
          const lunarBtn = document.createElement("button");
          lunarBtn.type = "button";
          lunarBtn.className = "sky-weather-lunar-btn";
          const signSvg = lun.signName ? svgZodiacGlyph(lun.signName, { size: 13 }) : "";
          const illumLabel = lun.illumPct !== null ? `${Math.round(lun.illumPct)}% illuminated` : "";
          const elongLabel = lun.elongDeg !== null ? `${Math.round(lun.elongDeg)}\u00b0 from Sun` : "";
          const horizonLabel = lun.aboveHorizon
            ? `Above horizon${lun.altDeg !== null ? ` \u00b7 Alt ${Math.round(lun.altDeg)}\u00b0` : ""}${lun.azBearing ? ` ${lun.azBearing}` : ""}`
            : `Below horizon${lun.altDeg !== null ? ` (${Math.round(lun.altDeg)}\u00b0)` : ""}`;

          lunarBtn.innerHTML = `
            <span aria-hidden="true">${renderDynamicLunarIcon(lun, 22)}</span>
            <span class="sky-weather-lunar-copy">
              <span class="sky-weather-lunar-title">${escHtml(lun.phaseName || "Moon")}${illumLabel ? ` \u00b7 ${escHtml(illumLabel)}` : ""}</span>
              <span class="sky-weather-lunar-meta">
                ${signSvg}<span>${escHtml([lun.signName, lun.degFormatted].filter(Boolean).join(" "))}</span>
                ${elongLabel ? `<span>&middot; ${escHtml(elongLabel)}</span>` : ""}
              </span>
              <span class="sky-weather-lunar-meta">
                <span class="ephem-vis-pip ${lun.aboveHorizon ? "ephem-vis-pip--up ephem-vis-pip--live-up" : ""}" aria-hidden="true"></span>
                <span>${escHtml(horizonLabel)}</span>
              </span>
            </span>
          `;
          lunarBtn.addEventListener("click", () => {
            if (typeof onSymbolClick === "function") {
              onSymbolClick({ key: "Moon", label: "Moon", entityIndex: ENTITY_SLOTS.PLANET_IDS.Moon }, { toggleMulti: false });
            }
          });
          glanceList.appendChild(lunarBtn);
          glanceCount += 1;
        }

        const alignmentsForGlance = weather.alignments.slice(0, Math.max(0, 3 - glanceCount));
        const extraAlignments = weather.alignments.slice(alignmentsForGlance.length, 6);
        for (const al of alignmentsForGlance) {
          glanceList.appendChild(buildAlignmentCard(al));
          glanceCount += 1;
        }
        if (glanceCount === 0) {
          const empty = document.createElement("p");
          empty.className = "sky-weather-empty";
          empty.textContent = "No major planet-to-planet alignments are within tight orb at this hour.";
          glanceList.appendChild(empty);
        }
        panel.appendChild(glanceList);

        // Drawer 1: More Alignments & Lunar Quarters (on demand)
        const moreGlobalCount = extraAlignments.length + extraLunations.length;
        if (moreGlobalCount > 0) {
          const { drawerEl, bodyEl } = buildReadingDrawer({
            id: "more-events",
            title: "More Alignments & Lunations",
            meta: `+${moreGlobalCount} more`,
          });
          const moreList = document.createElement("div");
          moreList.className = "sky-weather-list";
          for (const al of extraAlignments) moreList.appendChild(buildAlignmentCard(al));
          for (const lun of extraLunations) moreList.appendChild(buildLunationCard(lun));
          bodyEl.appendChild(moreList);
          panel.appendChild(drawerEl);
        }

        // Drawer 2: Retrogrades & Naked-Eye Planets Overhead (on demand)
        const { drawerEl: planetsDrawer, bodyEl: planetsBody } = buildReadingDrawer({
          id: "planets",
          title: "Retrogrades & Visible Planets",
          meta: `${weather.retrogrades.length} Rx \u00b7 ${weather.visibleNakedEye.length} visible`,
        });
        const rxSec = document.createElement("section");
        rxSec.className = "sky-weather-section";
        const rxHead = document.createElement("div");
        rxHead.className = "sky-weather-kicker-row";
        rxHead.innerHTML = `<span>RETROGRADE &amp; MOTION WEATHER</span><span class="sky-weather-kicker-sub">${weather.retrogrades.length} active</span>`;
        rxSec.appendChild(rxHead);

        const rxExplainer = document.createElement("p");
        rxExplainer.className = "sky-weather-rx-explainer";
        rxExplainer.textContent = RETROGRADE_PLAIN_EXPLAINER;
        rxSec.appendChild(rxExplainer);

        if (weather.retrogrades.length > 0) {
          const list = document.createElement("div");
          list.className = "sky-weather-list";
          for (const rx of weather.retrogrades) {
            const rxKey = makeReadingContextKey({ kind: "retrograde_guide", planetName: rx.name });
            const isLit = Boolean(rxKey && getActiveReadingKey() === rxKey);
            const row = document.createElement("button");
            row.type = "button";
            row.className = `sky-weather-row${isLit ? " is-active" : ""}`;
            row.setAttribute("aria-expanded", String(isLit));
            const visText = rx.aboveHorizon
              ? `Above horizon${rx.altDeg !== null ? ` \u00b7 Alt ${Math.round(rx.altDeg)}\u00b0` : ""}${rx.azBearing ? ` ${rx.azBearing}` : ""}`
              : `Below horizon${rx.altDeg !== null ? ` (${Math.round(rx.altDeg)}\u00b0)` : ""}`;
            row.innerHTML = `
              <span aria-hidden="true">${svgBodyGlyph(rx.name, { size: 17, isRetrograde: true })}</span>
              <span class="sky-weather-row-copy">
                <span class="sky-weather-row-top">
                  <span class="sky-weather-row-title">${escHtml(rx.name)} Retrograde</span>
                  <span class="sky-weather-row-stat">${escHtml([rx.signName, rx.degFormatted].filter(Boolean).join(" "))}</span>
                </span>
                <span class="sky-weather-row-sub">${escHtml(visText)} &middot; Select to trace orbital loop</span>
              </span>
              <span class="st-row-chev" aria-hidden="true">&#x25BE;</span>
            `;
            row.addEventListener("click", () => {
              if (showRetrogradeReading(rx.name) && typeof onStartSkyDemo === "function") {
                onStartSkyDemo({ kind: "retrograde", planetName: rx.name });
              }
            });
            list.appendChild(row);
          }
          rxSec.appendChild(list);
        } else {
          const empty = document.createElement("p");
          empty.className = "sky-weather-empty";
          empty.textContent = "All planets are moving direct (eastward against the fixed stars) at this hour.";
          rxSec.appendChild(empty);
        }
        planetsBody.appendChild(rxSec);

        const visSec = document.createElement("section");
        visSec.className = "sky-weather-section";
        const visHead = document.createElement("div");
        visHead.className = "sky-weather-kicker-row";
        visHead.innerHTML = `<span>NAKED-EYE PLANETS OVERHEAD</span><span class="sky-weather-kicker-sub">${weather.visibleNakedEye.length} above horizon</span>`;
        visSec.appendChild(visHead);

        if (weather.visibleNakedEye.length > 0) {
          const list = document.createElement("div");
          list.className = "sky-weather-list";
          for (const vp of weather.visibleNakedEye) {
            const row = document.createElement("button");
            row.type = "button";
            row.className = "sky-weather-row";
            const altStr = vp.altDeg !== null ? `Alt ${Math.round(vp.altDeg)}\u00b0` : "";
            const azStr = vp.azBearing ? `Az ${vp.azBearing}` : "";
            const magStr = vp.mag !== null ? `mag ${vp.mag >= 0 ? "+" : ""}${vp.mag.toFixed(1)}` : "";
            row.innerHTML = `
              <span aria-hidden="true">${svgBodyGlyph(vp.name, { size: 17, isRetrograde: vp.isRetrograde })}</span>
              <span class="sky-weather-row-copy">
                <span class="sky-weather-row-top">
                  <span class="sky-weather-row-title">${escHtml(vp.name)}${vp.isRetrograde ? " \u211E" : ""}</span>
                  <span class="sky-weather-row-stat">${escHtml([altStr, azStr].filter(Boolean).join(" \u00b7 "))}</span>
                </span>
                <span class="sky-weather-row-sub">${escHtml([vp.signName ? `${vp.signName} ${vp.degFormatted}`.trim() : "", magStr, vp.daytimeGlare ? "Daytime glare" : ""].filter(Boolean).join(" \u00b7 "))}</span>
              </span>
            `;
            row.addEventListener("click", () => {
              if (typeof onSymbolClick === "function") {
                onSymbolClick({ key: vp.name, label: vp.name, entityIndex: vp.entityIndex }, { toggleMulti: false });
              }
            });
            list.appendChild(row);
          }
          visSec.appendChild(list);
        } else {
          const empty = document.createElement("p");
          empty.className = "sky-weather-empty";
          empty.textContent = weather.isDaytimeSky
            ? "Any classical naked-eye planets above your horizon right now are obscured by daytime glare \u2014 scrub time forward toward dusk or dawn to observe them."
            : "No classical naked-eye planets are above your local horizon right now \u2014 scrub time forward toward dusk or dawn to see them rise.";
          visSec.appendChild(empty);
        }

        if (weather.visibleTelescopic.length > 0) {
          const teleP = document.createElement("p");
          teleP.className = "sky-weather-empty";
          teleP.textContent = `Telescopic above horizon: ${weather.visibleTelescopic.map((t) => `${t.name} (Alt ${Math.round(t.altDeg)}\u00b0${t.azBearing ? ` ${t.azBearing}` : ""})`).join(", ")}.`;
          visSec.appendChild(teleP);
        }
        planetsBody.appendChild(visSec);
        panel.appendChild(planetsDrawer);

        // Drawer 3: Notable Sky Events & Key Dates (on demand, deduplicated against timeline)
        const rawNotableEvents = Array.isArray(weather.notableEvents) ? weather.notableEvents : [];
        const normSkyEventKey = (raw) =>
          String(raw || "")
            .toLowerCase()
            .replace(/\(\s*near\s+peak\s*\)/g, "")
            .replace(/\b(peak|meteor\s+shower)\b/g, "")
            .replace(/[^a-z0-9]+/g, " ")
            .trim();
        const showSkyWeatherTimeline = currentReadingHorizon === "7d" || currentReadingHorizon === "30d";
        const timelineCoveredKeys = new Set();
        if (showSkyWeatherTimeline && Array.isArray(globalReading?.keyDatesTimeline)) {
          const renderedTimeline = globalReading.keyDatesTimeline.slice(0, 8);
          const renderedIds = new Set();
          const addKey = (val) => {
            const k = normSkyEventKey(val);
            if (k) timelineCoveredKeys.add(k);
          };
          for (const tl of renderedTimeline) {
            if (!tl) continue;
            if (tl.id) {
              renderedIds.add(tl.id);
              addKey(String(tl.id).replace(/^(?:meteor|season)_/, "").replace(/_\d+$/, ""));
            }
            addKey(tl.title || tl.label);
          }
          const sectionEvents = [
            ...(Array.isArray(globalReading?.sections?.meteorShowers) ? globalReading.sections.meteorShowers : []),
            ...(Array.isArray(globalReading?.sections?.seasonalMarkers) ? globalReading.sections.seasonalMarkers : []),
          ];
          for (const secEv of sectionEvents) {
            if (!secEv || (secEv.id && renderedIds.size > 0 && !renderedIds.has(secEv.id))) continue;
            addKey(secEv.name);
            addKey(secEv.displayName);
            addKey(secEv.northernName);
            addKey(secEv.southernName);
            addKey(secEv.title);
            addKey(secEv.showerId || secEv.markerId);
          }
        }
        const seenNotableKeys = new Set();
        const notableEvents = rawNotableEvents.filter((ev) => {
          if (!ev) return false;
          const candidateKeys = [
            normSkyEventKey(ev.name),
            normSkyEventKey(ev.alternateName),
            normSkyEventKey(ev.id),
          ].filter(Boolean);
          if (candidateKeys.some((k) => timelineCoveredKeys.has(k))) return false;
          const primaryKey = candidateKeys[0] || "";
          if (primaryKey && seenNotableKeys.has(primaryKey)) return false;
          if (primaryKey) seenNotableKeys.add(primaryKey);
          return true;
        });

        const keyDatesCount = showSkyWeatherTimeline && Array.isArray(globalReading?.keyDatesTimeline)
          ? Math.min(8, globalReading.keyDatesTimeline.length)
          : 0;
        const { drawerEl: eventsDrawer, bodyEl: eventsBody } = buildReadingDrawer({
          id: "key-dates",
          title: showSkyWeatherTimeline ? "Key Dates & Sky Events" : "Notable Sky Events",
          meta: `${notableEvents.length + keyDatesCount} item${notableEvents.length + keyDatesCount === 1 ? "" : "s"}`,
        });
        if (notableEvents.length > 0 || rawNotableEvents.length === 0) {
          const eventSec = document.createElement("section");
          eventSec.className = "sky-weather-section";
          const eventHead = document.createElement("div");
          eventHead.className = "sky-weather-kicker-row";
          eventHead.innerHTML = `<span>NOTABLE SKY EVENTS</span><span class="sky-weather-kicker-sub">${notableEvents.length > 0 ? `${notableEvents.length} active &amp; upcoming` : "IAU / IMO"}</span>`;
          eventSec.appendChild(eventHead);

          if (notableEvents.length > 0) {
            const list = document.createElement("div");
            list.className = "sky-weather-list";
            for (const ev of notableEvents) {
              const isShower = ev.category === "meteor_shower";
              const row = document.createElement("button");
              row.type = "button";
              row.className = "sky-weather-row";
              const iconHtml = isShower
                ? svgStarEmblem(17)
                : svgRadiantSun({ size: 17, glowing: true });
              const subLine = isShower
                ? `Peak ${ev.peakLabel} \u00b7 ZHR ${ev.zhrLabel} \u00b7 Radiant: ${ev.radiantName}${ev.parentBody ? ` \u00b7 ${ev.parentBody}` : ""}`
                : (ev.summary || `Sun at ${ev.targetSunLonDeg}\u00b0 (${ev.tropicalSign})`);
              row.innerHTML = `
                <span aria-hidden="true">${iconHtml}</span>
                <span class="sky-weather-row-copy">
                  <span class="sky-weather-row-top">
                    <span class="sky-weather-row-title">${escHtml(ev.name)}</span>
                    <span class="sky-weather-row-stat">${escHtml(ev.statusLabel || ev.peakLabel || "")}</span>
                  </span>
                  <span class="sky-weather-row-sub">${escHtml(subLine)}</span>
                </span>
              `;
              row.title = isShower
                ? `${ev.name} Meteor Shower (${ev.activeLabel}) \u2014 select to inspect radiant constellation ${ev.radiantName}`
                : `${ev.name} (${ev.dateLabel || ""}) \u2014 select to inspect the Sun`;
              row.addEventListener("click", () => {
                if (isShower && ev.iauCode) {
                  const conMeta = currentCatalogs?.constellationByCode?.get(String(ev.iauCode).toLowerCase()) || null;
                  if (conMeta?.entityIndex != null) {
                    if (typeof onClusterDetail === "function") {
                      onClusterDetail(conMeta.entityIndex);
                    } else if (typeof onClusterIsolate === "function") {
                      onClusterIsolate(conMeta.entityIndex);
                    } else if (typeof onAstroEntityClick === "function") {
                      onAstroEntityClick({ entityIds: [conMeta.entityIndex], primaryEntityId: conMeta.entityIndex, expand: false });
                    }
                  }
                } else if (!isShower && typeof onSymbolClick === "function") {
                  onSymbolClick({ key: "Sun", label: "Sun", entityIndex: ENTITY_SLOTS.PLANET_IDS.Sun }, { toggleMulti: false });
                }
              });
              list.appendChild(row);
            }
            eventSec.appendChild(list);
          } else {
            const empty = document.createElement("p");
            empty.className = "sky-weather-empty";
            empty.textContent = "No major annual meteor showers or seasonal markers fall within this window \u2014 switch to 30d to look further ahead.";
            eventSec.appendChild(empty);
          }
          eventsBody.appendChild(eventSec);
        }
        renderTimelineOutlookSection(eventsBody);
        if (showSkyWeatherTimeline) {
          renderReadingKeyDates(eventsBody, globalReading, "SKY WEATHER TIMELINE");
        }
        panel.appendChild(eventsDrawer);

        // Drawer 4: Framing Note & Scholar Sources (on demand)
        const globalCites = Array.isArray(globalReading?.provenance?.citations) ? globalReading.provenance.citations : [];
        if (globalReading?.framingNote || globalOverviewOverflow || globalCites.length > 0) {
          const { drawerEl: notesDrawer, bodyEl: notesBody } = buildReadingDrawer({
            id: "sources",
            title: "Notes & Scholar Sources",
            meta: globalCites.length > 0 ? `${globalCites.length} sources` : "Method",
          });
          if (globalOverviewOverflow) {
            const extraOv = document.createElement("p");
            extraOv.className = "now-feed-summary";
            extraOv.textContent = globalOverviewOverflow;
            notesBody.appendChild(extraOv);
          }
          if (globalReading?.framingNote) {
            const frameP = document.createElement("p");
            frameP.className = "reading-framing-note";
            frameP.textContent = globalReading.framingNote;
            notesBody.appendChild(frameP);
          }
          renderReadingProvenanceFoot(notesBody, globalReading);
          panel.appendChild(notesDrawer);
        }

        readingBodyEl.appendChild(panel);
        if (readingFooterEl) readingFooterEl.hidden = true;
        return;
      }

      // Branch B: Personal Reading Mode (Calm Glance Default + Progressive Disclosure Drawers)
      if (currentNatalChart && currentDailyBrief) {
        const isBirth = currentMode === "birth";
        const mhReading = isBirth
          ? null
          : getMultiHorizonReading({ mode: "personal", horizon: currentReadingHorizon });
        const synth = isBirth
          ? null
          : buildDailySkySynthesis(currentDailyBrief, currentSkyState, currentNatalChart);
        const highlights = isBirth
          ? (currentNatalChart.natalAspects || []).slice(0, 8)
          : (currentDailyBrief.highlights || []).slice(0, 8);
        const aspectsOn = typeof isMyAspectsVisible === "function" ? Boolean(isMyAspectsVisible()) : false;

        const leadWrap = document.createElement("div");
        leadWrap.className = "now-personal-feed";

        const ownerBadge = document.createElement("p");
        ownerBadge.className = "reading-owner-badge";
        ownerBadge.innerHTML = `<span class="reading-owner-badge-gem" aria-hidden="true">&#x25C6;</span><span>Birth Chart &middot; ${escHtml(computeBirthStampDisplay())}</span>`;
        leadWrap.appendChild(ownerBadge);

        const readingCtxNote = document.createElement("p");
        readingCtxNote.className = "mobile-sheet-context-note";
        readingCtxNote.textContent = isBirth
          ? "Your fixed birth sky at the moment you arrived \u2014 tap any placement to explore it."
          : "Your reading compares today\u2019s moving sky against your fixed birth chart.";
        leadWrap.appendChild(readingCtxNote);

        const headP = document.createElement("p");
        headP.className = "now-feed-headline";
        headP.textContent = isBirth
          ? `${currentNatalChart.sunSign?.name || ""} Sun \u00b7 ${currentNatalChart.moonSign?.name || ""} Moon${currentNatalChart.risingSign?.name && !currentNatalChart.timeUnknown ? ` \u00b7 ${currentNatalChart.risingSign.name} Rising` : ""}`
          : (synth?.headline || mhReading?.headline || "Your Sky Right Now");
        leadWrap.appendChild(headP);

        const rawOverview = isBirth
          ? "Permanent natal-to-natal aspects frozen at your exact birth minute. Select any aspect below to trace it on the sky."
          : (synth?.summary || mhReading?.overview || "Live planetary angles measured against your exact birth chart.");
        const { preview: calmOverview, overflow: overflowOverview } = trimToCalmSentences(rawOverview, 2);

        const sumP = document.createElement("p");
        sumP.className = "now-feed-summary";
        sumP.textContent = calmOverview;
        leadWrap.appendChild(sumP);

        if (isBirth && typeof onSwitchMode === "function") {
          const tonightCue = document.createElement("button");
          tonightCue.type = "button";
          tonightCue.className = "reading-tonight-cue-btn";
          tonightCue.textContent = "Switch to Today\u2019s Live Transit Reading \u2192";
          tonightCue.addEventListener("click", (ev) => {
            ev.stopPropagation();
            onSwitchMode("local");
          });
          leadWrap.appendChild(tonightCue);
        }

        if (!isBirth && mhReading?.headline && mhReading.headline !== headP.textContent) {
          const leadSpot = document.createElement("p");
          leadSpot.className = "now-feed-lead-transit";
          leadSpot.textContent = `Lead alignment: ${mhReading.headline.replace(/^Today:\s*/i, "")}`;
          leadWrap.appendChild(leadSpot);
        }

        // Compact quick actions (Show Aspects + Retrogrades)
        const rxSkyPlanets = getAllSkyPlanetsWithPluto(currentSkyState).filter((p) => p.isRetrograde);
        const actionRow = document.createElement("div");
        actionRow.className = "now-feed-actions";

        if (!isBirth) {
          const aspBtn = document.createElement("button");
          aspBtn.type = "button";
          aspBtn.className = `tarot-demo-btn now-aspects-btn${aspectsOn ? " is-active" : ""}`;
          aspBtn.setAttribute("aria-pressed", String(aspectsOn));
          aspBtn.innerHTML = aspectsOn
            ? `<span>&#x2726; Aspects On</span>`
            : `<span>&#x2726; Show Aspects</span>`;
          aspBtn.addEventListener("click", () => {
            onToggleMyAspects?.();
          });
          actionRow.appendChild(aspBtn);
        }

        const rxBtn = document.createElement("button");
        rxBtn.type = "button";
        const rxActive = currentDemoState?.kind === "retrograde";
        rxBtn.className = `tarot-demo-btn tarot-demo-btn--rx now-rx-btn${rxActive ? " is-active" : ""}`;
        rxBtn.setAttribute("aria-pressed", String(rxActive));
        rxBtn.innerHTML = rxSkyPlanets.length > 0
          ? `<span class="now-rx-glyph" aria-hidden="true">${svgUiGlyph("retrograde", { size: 13 })}</span><span>Retrogrades (${rxSkyPlanets.length})</span>`
          : `<span class="now-rx-glyph" aria-hidden="true">${svgUiGlyph("retrograde", { size: 13 })}</span><span>Retrogrades</span>`;
        rxBtn.addEventListener("click", () => {
          const leadName = rxSkyPlanets[0]?.name || "Jupiter";
          if (showRetrogradeReading(leadName) && typeof onStartSkyDemo === "function") {
            onStartSkyDemo({ kind: "retrograde", planetName: leadName });
          }
        });
        actionRow.appendChild(rxBtn);
        leadWrap.appendChild(actionRow);

        const buildPersonalItemCard = (it) => {
          const card = document.createElement("div");
          card.className = "reading-item-card";
          const bodyKey = it.transitPlanet || (it.kind === "lunation" ? "Moon" : "Sun");
          const isRx = it.kind === "station" || /℞|Retrograde/i.test(String(it.title || ""));
          const badgeSpec = resolveCardBadgeSpec(it, { size: 27 });
          const ids = Array.isArray(it.entityIds) && it.entityIds.length
            ? it.entityIds.filter((x) => x != null)
            : [it.transitEntityId, it.natalConEntityId].filter((x) => x != null);
          const bSvg = svgBodyGlyph(bodyKey, { size: 22, isRetrograde: isRx });
          const angleSvg = badgeSpec.svgHtml;
          const titleText = it.title || it.headline || "Celestial Event";
          const detailText = [it.subtitle, it.summary].filter(Boolean).join(" — ");

          const btn = document.createElement("button");
          btn.type = "button";
          const toneClass = badgeSpec.toneClass;
          const expandable = isExpandableReadingItem(it);
          const itemKey = getItemReadingKey(it);
          const isLit = Boolean(expandable && itemKey && getActiveReadingKey() === itemKey);
          btn.className = `st-transit-row st-transit-row--${toneClass}${isLit ? " is-active" : ""}`;
          if (expandable) btn.setAttribute("aria-expanded", String(isLit));
          btn.innerHTML = `
            <span class="st-transit-badges" aria-hidden="true">${bSvg}${angleSvg}</span>
            <span class="st-transit-copy">
              <span class="st-transit-title">${escHtml(titleText)}</span>
              <span class="st-transit-detail">${escHtml(it.subtitle || "")}</span>
              ${it.summary ? `<span class="st-transit-detail">${escHtml(it.summary)}</span>` : ""}
            </span>
            ${expandable ? `<span class="st-row-chev" aria-hidden="true">&#x25BE;</span>` : ""}
          `;
          btn.title = detailText;
          btn.addEventListener("click", () => {
            const action = resolveReadingRowAction(it);
            if (action?.type === "retrograde") {
              if (showRetrogradeReading(action.planet) && typeof onStartSkyDemo === "function") {
                onStartSkyDemo({ kind: "retrograde", planetName: action.planet });
              }
            } else if (action?.type === "aspect") {
              focusNatalAspect(it, ids, it.transitEntityId ?? it.natalConEntityId ?? ids[0], { isGlobalAspect: action.isGlobalAspect });
            } else if (ids.length && typeof onSymbolClick === "function") {
              onSymbolClick({ key: bodyKey, label: bodyKey, entityIndex: ids[0] }, { toggleMulti: false });
            }
          });
          const whyEl = buildWhyDetailsEl(it);
          appendCardRowWithWhy(card, btn, whyEl);
          return card;
        };

        const buildHighlightBtn = (h) => {
          const transparent = buildTransparentTransitReading(h, currentNatalChart, currentSkyState, currentCatalogs);
          const explained = describeNatalAspect(h);
          const bodyKey = h.transitBodyName || h.transitPlanet || h.bodyA || "Sun";
          const isRx = Boolean(h.isRetrograde || h.kind === "natal_retrograde");
          const badgeKey = h.kind === "natal_retrograde" ? "Retrograde" : (h.aspectName || "Conjunction");
          const ids = [h.transitEntityId, h.natalConEntityId].filter((x) => x != null);
          const bSvg = svgBodyGlyph(bodyKey, { size: 22, isRetrograde: isRx });
          const angleSvg = svgAspectAngleBadge(badgeKey, { size: 27 });
          const titleText = h.headline || transparent.headline || explained.headline || h.title || "Active Aspect";
          const detailText = transparent.plainTheme || explained.plainExplanation || h.detail || "";
          const itemKey = getItemReadingKey(h);
          const isLit = Boolean(itemKey && getActiveReadingKey() === itemKey);

          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = `st-transit-row st-transit-row--${h.tone || "flow"}${isLit ? " is-active" : ""}`;
          btn.setAttribute("aria-expanded", String(isLit));
          btn.innerHTML = `
            <span class="st-transit-badges" aria-hidden="true">${bSvg}${angleSvg}</span>
            <span class="st-transit-copy">
              <span class="st-transit-title">${escHtml(titleText)}</span>
              <span class="st-transit-detail">${escHtml(detailText)}</span>
            </span>
            <span class="st-row-chev" aria-hidden="true">&#x25BE;</span>
          `;
          btn.addEventListener("click", () => {
            focusNatalAspect(h, ids, h.transitEntityId ?? h.natalConEntityId ?? ids[0]);
          });
          return btn;
        };

        // Calm Glance: Top 3 Highest-Signal Items visible immediately; remaining items inside collapsible drawer
        const mhItems = (!isBirth && Array.isArray(mhReading?.items) && mhReading.items.length > 0)
          ? mhReading.items.slice(0, currentReadingHorizon === "30d" ? 8 : (currentReadingHorizon === "7d" ? 7 : 6))
          : null;

        if (mhItems) {
          const topListEl = document.createElement("div");
          topListEl.className = "st-transits-list now-transits-list reading-glance-list";
          for (const it of mhItems.slice(0, 3)) {
            topListEl.appendChild(buildPersonalItemCard(it));
          }
          leadWrap.appendChild(topListEl);

          if (mhItems.length > 3) {
            const extraItems = mhItems.slice(3);
            const { drawerEl, bodyEl } = buildReadingDrawer({
              id: "more-events",
              title: "More Active Signals",
              meta: `+${extraItems.length} more`,
            });
            const extraListEl = document.createElement("div");
            extraListEl.className = "st-transits-list now-transits-list";
            for (const it of extraItems) {
              extraListEl.appendChild(buildPersonalItemCard(it));
            }
            bodyEl.appendChild(extraListEl);
            leadWrap.appendChild(drawerEl);
          }
        } else if (highlights.length > 0) {
          const topListEl = document.createElement("div");
          topListEl.className = "st-transits-list now-transits-list reading-glance-list";
          for (const h of highlights.slice(0, 3)) {
            topListEl.appendChild(buildHighlightBtn(h));
          }
          leadWrap.appendChild(topListEl);

          if (highlights.length > 3) {
            const extraHighlights = highlights.slice(3);
            const { drawerEl, bodyEl } = buildReadingDrawer({
              id: "more-events",
              title: isBirth ? "More Natal Aspects" : "More Active Signals",
              meta: `+${extraHighlights.length} more`,
            });
            const extraListEl = document.createElement("div");
            extraListEl.className = "st-transits-list now-transits-list";
            for (const h of extraHighlights) {
              extraListEl.appendChild(buildHighlightBtn(h));
            }
            bodyEl.appendChild(extraListEl);
            leadWrap.appendChild(drawerEl);
          }
        }

        // Collapsible Drawer: 3-Arena Life Breakdown (`24h` personal)
        if (!isBirth && currentReadingHorizon === "24h" && mhReading?.arenas) {
          const arenaItems = ["career", "relationships", "inner"]
            .map((key) => ({ key, ar: mhReading.arenas[key] }))
            .filter(({ ar }) => ar && ar.summary);
          if (arenaItems.length > 0) {
            const { drawerEl, bodyEl } = buildReadingDrawer({
              id: "arenas",
              title: "Life Arenas",
              meta: "Career \u00b7 Heart \u00b7 Inner",
            });
            const arenaGrid = document.createElement("div");
            arenaGrid.className = "reading-arena-grid";
            for (const { key, ar } of arenaItems) {
              const arEl = document.createElement("div");
              arEl.className = "reading-arena-item";
              arEl.innerHTML = `
                <div class="reading-arena-head">
                  <span>${escHtml(ar.label || key)}</span>
                  ${ar.leadTitle ? `<span class="reading-arena-lead">${escHtml(ar.leadTitle)}</span>` : ""}
                </div>
                <p class="reading-arena-body">${escHtml(ar.summary)}</p>
              `;
              arenaGrid.appendChild(arEl);
            }
            bodyEl.appendChild(arenaGrid);
            leadWrap.appendChild(drawerEl);
          }
        }

        // Collapsible Drawer: Live Moment Telemetry (`now` horizon)
        if (!isBirth && currentReadingHorizon === "now" && mhReading?.liveMoment) {
          const lm = mhReading.liveMoment;
          const parts = [];
          if (lm.moon?.sign) {
            const moonSpeed = toFiniteNumberOrNull(lm.moon.motionPerHourDeg);
            parts.push(`<div><strong>Live Moon:</strong> ${escHtml([lm.moon.phaseName, lm.moon.sign, lm.moon.degFormatted].filter(Boolean).join(" "))}${moonSpeed !== null ? ` (~${moonSpeed.toFixed(2)}\u00b0/hr)` : ""}</div>`);
          }
          if (lm.observerAsc?.sign && lm.observerMc?.sign) {
            parts.push(`<div><strong>Local Horizon:</strong> ASC ${escHtml(lm.observerAsc.sign)} ${escHtml(lm.observerAsc.degFormatted || "")} &middot; MC ${escHtml(lm.observerMc.sign)} ${escHtml(lm.observerMc.degFormatted || "")}</div>`);
          }
          if (parts.length > 0) {
            const { drawerEl, bodyEl } = buildReadingDrawer({
              id: "live-moment",
              title: "Live Moment & Horizon",
              meta: lm.moon?.sign || "Live",
            });
            const liveStrip = document.createElement("div");
            liveStrip.className = "reading-live-strip";
            liveStrip.innerHTML = parts.join("");
            bodyEl.appendChild(liveStrip);
            leadWrap.appendChild(drawerEl);
          }
        }

        // Collapsible Drawer: Key Dates & Timeline Outlook (`7d`/`30d` horizon or timeline span)
        const hasKeyDates = !isBirth
          && (currentReadingHorizon === "7d" || currentReadingHorizon === "30d")
          && Array.isArray(mhReading?.keyDatesTimeline)
          && mhReading.keyDatesTimeline.length > 0;
        const hasTimelineOutlook = !isBirth && (currentTimelineSpan === "7d" || currentTimelineSpan === "30d");
        if (hasKeyDates || hasTimelineOutlook) {
          const kdCount = hasKeyDates ? Math.min(8, mhReading.keyDatesTimeline.length) : 0;
          const { drawerEl, bodyEl } = buildReadingDrawer({
            id: "key-dates",
            title: "Key Dates & Outlook",
            meta: kdCount > 0 ? `${kdCount} milestones` : currentTimelineSpan,
          });
          if (hasKeyDates) {
            renderReadingKeyDates(bodyEl, mhReading, "KEY DATES");
          }
          if (hasTimelineOutlook) {
            renderTimelineOutlookSection(bodyEl);
          }
          leadWrap.appendChild(drawerEl);
        }

        // Collapsible Drawer: Framing Note, Classical Context & Scholar Sources
        if (!isBirth && mhReading) {
          const classicalTags = [];
          if (!currentNatalChart.timeUnknown && mhReading?.sect?.label) {
            classicalTags.push(mhReading.sect.label);
          }
          if (!currentNatalChart.timeUnknown && mhReading?.profection?.available && mhReading.profection.yearLord) {
            classicalTags.push(`Year Lord: ${mhReading.profection.yearLord}`);
          }
          const cites = Array.isArray(mhReading?.provenance?.citations) ? mhReading.provenance.citations : [];
          if (classicalTags.length > 0 || mhReading.framingNote || overflowOverview || cites.length > 0) {
            const { drawerEl, bodyEl } = buildReadingDrawer({
              id: "sources",
              title: "Notes & Scholar Sources",
              meta: cites.length > 0 ? `${cites.length} sources` : "Method",
            });
            if (classicalTags.length > 0) {
              const tagsRow = document.createElement("div");
              tagsRow.className = "reading-classical-tags";
              tagsRow.innerHTML = classicalTags
                .map((t) => `<span class="reading-classical-tag">${escHtml(t)}</span>`)
                .join("");
              bodyEl.appendChild(tagsRow);
            }
            if (overflowOverview) {
              const extraOv = document.createElement("p");
              extraOv.className = "now-feed-summary";
              extraOv.textContent = overflowOverview;
              bodyEl.appendChild(extraOv);
            }
            if (mhReading.framingNote) {
              const frameP = document.createElement("p");
              frameP.className = "reading-framing-note";
              frameP.textContent = mhReading.framingNote;
              bodyEl.appendChild(frameP);
            }
            renderReadingProvenanceFoot(bodyEl, mhReading);
            leadWrap.appendChild(drawerEl);
          }
        }

        const hintP = document.createElement("p");
        hintP.className = "now-feed-whisper";
        hintP.textContent = "Tap any signal to trace it on the sky, tap its header again to close, or tap ? for geometry and sources.";
        leadWrap.appendChild(hintP);

        readingBodyEl.appendChild(leadWrap);
      } else {
        const emptyP = document.createElement("p");
        emptyP.className = "reading-empty";
        emptyP.textContent = UI_LEXICON.margins.fieldStudyEmpty;
        readingBodyEl.appendChild(emptyP);
      }
      if (readingFooterEl) readingFooterEl.hidden = true;
      return;
    }

    if (activeDetail.kind === "constellation") {
      const code = activeDetail.meta?.iauCode || "";
      const sigilSvg = svgStarEmblem(24);
      const topStars = (activeDetail.stars || []).filter((s) => s.hasProperName).slice(0, 4);
      const loreNote = activeDetail.lore?.note || "";
      const briefLore = !leftExpanded && loreNote.length > 210
        ? `${loreNote.slice(0, 206).replace(/\s+\S*$/, "")}\u2026`
        : loreNote;
      const conVec = activeDetail.meta?.centroidJ2000 || null;
      const liveHoriz = (conVec && currentSkyState?.skyMatrix)
        ? projectJ2000ToLiveAltAz(conVec, currentSkyState.skyMatrix)
        : null;
      const conAltNum = toFiniteNumberOrNull(liveHoriz?.altDeg);
      const conAzNum = toFiniteNumberOrNull(liveHoriz?.azDeg);
      const conSpanNum = toFiniteNumberOrNull(activeDetail.meta?.angularRadiusDeg);
      const conVisHtml = liveHoriz && conAltNum !== null
        ? (liveHoriz.aboveHorizon
            ? `<div class="reading-vis-pill reading-vis-pill--up"><span class="ephem-vis-pip ephem-vis-pip--up ephem-vis-pip--live-up" aria-hidden="true"></span><span>Above Horizon &middot; Alt ${Math.round(conAltNum)}\u00b0${conAzNum !== null ? ` &middot; Az ${Math.round(conAzNum)}\u00b0 ${escHtml(liveHoriz.compassDir || "")}` : ""}${conSpanNum !== null ? ` &middot; Span ${conSpanNum.toFixed(0)}\u00b0` : ""}</span></div>`
            : `<div class="reading-vis-pill reading-vis-pill--below">${svgUiGlyph("belowHorizon", { size: 13 })}<span>Below Horizon (${Math.round(conAltNum)}\u00b0)${conAzNum !== null ? ` &middot; Az ${Math.round(conAzNum)}\u00b0 ${escHtml(liveHoriz.compassDir || "")}` : ""}</span></div>`)
        : "";

      readingBodyEl.innerHTML = `
        <div class="reading-hero">
          <span class="reading-sigil">${sigilSvg}</span>
          <div class="reading-head-copy">
            <div class="reading-title">${escHtml(activeDetail.shortTitle || activeDetail.title)}${code ? ` <span class="reading-iau-tag">IAU ${escHtml(code)}</span>` : ""}</div>
            <div class="reading-role">${escHtml(activeDetail.meaning || "Fixed IAU Constellation")} &middot; Astronomy</div>
          </div>
        </div>
        ${conVisHtml}
        <p class="reading-prose">${escHtml(briefLore)}</p>
        ${!leftExpanded && topStars.length ? `<p class="reading-sky-note">Brightest stars: ${escHtml(topStars.map((s) => s.properName).join(", "))}</p>` : ""}
      `;

      if (leftExpanded) {
        const expWrap = document.createElement("div");
        expWrap.className = "reading-expanded";

        if (activeDetail.lore?.names?.length) {
          const namesP = document.createElement("p");
          namesP.className = "reading-cross-names";
          namesP.innerHTML = activeDetail.lore.names
            .map((n) => `<em>${escHtml(n.culture)}</em> ${escHtml(n.name)}`)
            .join(" \u00b7 ");
          expWrap.appendChild(namesP);
        }

        // Inline Tangent Star Figure Canvas
        if (typeof renderInlineConstellationCanvas === "function") {
          const figCanvas = document.createElement("canvas");
          figCanvas.className = "reading-inline-canvas";
          figCanvas.width = 280;
          figCanvas.height = 156;
          expWrap.appendChild(figCanvas);
          requestAnimationFrame(() => renderInlineConstellationCanvas(figCanvas, activeDetail));
        }

        // Bright Stars Table
        const starList = (activeDetail.stars || [])
          .filter((s) => s.hasProperName || s.hasDesignation)
          .slice(0, 8);
        if (starList.length > 0) {
          const heading = document.createElement("div");
          heading.className = "st-subhead st-subhead--mt";
          heading.innerHTML = `<span>PRINCIPAL STARS</span><span>${activeDetail.visibleStarCount} visible</span>`;
          expWrap.appendChild(heading);

          const listEl = document.createElement("div");
          listEl.className = "reading-stars-list";
          for (const st of starList) {
            const row = document.createElement("div");
            row.className = "reading-star-row";
            row.innerHTML = `
              <span class="reading-star-name">${escHtml(st.displayName)}</span>
              ${st.properName && st.bayer ? `<span class="reading-star-bayer">${escHtml(st.bayer)}</span>` : ""}
              <span class="reading-star-mag">m ${st.mag.toFixed(1)}</span>
            `;
            listEl.appendChild(row);
          }
          expWrap.appendChild(listEl);
        }

        readingBodyEl.appendChild(expWrap);
      }

      attachCollapsibleHero(readingBodyEl, activeDetail.shortTitle || activeDetail.title);
      if (readingFooterEl) readingFooterEl.hidden = false;
      if (deeperReadingBtn) deeperReadingBtn.textContent = leftExpanded ? "Quiet Margin" : "Deeper Reading";
      return;
    }

    if (activeDetail.kind === "body") {
      const pName = activeDetail.body?.name || activeDetail.shortTitle || "Sun";
      const isRx = Boolean(activeDetail.body?.isRetrograde);
      const isVis = pName === "Sun"
        ? Boolean(activeDetail.body?.visible && currentSkyState?.showSun)
        : Boolean(activeDetail.body?.visible);
      const bodyMeaning = activeDetail.bodyMeaning || getBodyMeaning(pName);
      const zod = activeDetail.body?.zodiac || resolveZodiacFromLon(activeDetail.body?.eclLonDeg);
      const sigilSvg = svgBodyGlyph(pName, {
        size: 26,
        glowing: pName === "Sun" || pName === "Moon",
        isRetrograde: isRx,
      });
      const signSvg = zod ? svgZodiacGlyph(zod.name, { size: 16 }) : "";
      const noteText = activeDetail.lore?.note || bodyMeaning?.plainIntro || "";
      const altNum = toFiniteNumberOrNull(activeDetail.body?.altDeg);
      const altVal = altNum !== null ? Math.round(altNum) : null;
      const visPillHtml = isVis
        ? `<div class="reading-vis-pill reading-vis-pill--up"><span class="ephem-vis-pip ephem-vis-pip--up ephem-vis-pip--live-up" aria-hidden="true"></span><span>Visible on Map${altVal != null ? ` \u00b7 ${altVal}\u00b0 alt` : ""}</span></div>`
        : `<div class="reading-vis-pill reading-vis-pill--below">${svgUiGlyph("belowHorizon", { size: 13 })}<span>Below Horizon \u00b7 Not in view right now${altVal != null ? ` (${altVal}\u00b0)` : ""}</span></div>`;
      const hostCon = activeDetail.hostConstellation || null;
      const backdropHtml = hostCon?.name
        ? `<div class="reading-backdrop-row"><span>Sky Backdrop:</span><button type="button" class="reading-backdrop-btn" data-host-con-id="${hostCon.entityIndex}" title="Inspect the ${escHtml(hostCon.name)} constellation on the sky">${escHtml(hostCon.name)} stars &#x2197;</button></div>`
        : "";

      readingBodyEl.innerHTML = `
        <div class="reading-hero">
          <span class="reading-sigil">${sigilSvg}</span>
          <div class="reading-head-copy">
            <div class="reading-title">${escHtml(pName)}${isRx ? " \u00b7 Retrograde" : ""}</div>
            <div class="reading-role">${signSvg}<span>${escHtml(activeDetail.meaning)}</span></div>
          </div>
        </div>
        ${visPillHtml}
        ${backdropHtml}
        <p class="reading-prose">${escHtml(noteText)}</p>
        ${!leftExpanded && activeDetail.summaryLine ? `<p class="reading-sky-note">${escHtml(activeDetail.summaryLine)}</p>` : ""}
        ${leftExpanded ? `
          <div class="reading-expanded">
            ${svgTarotDivider({ motif: "diamond", width: 220 })}
            ${(activeDetail.facts || []).length ? `
              <div class="reading-facts">
                ${activeDetail.facts.map((f) => `<div class="reading-fact-row"><span>${escHtml(f.key)}</span><span>${escHtml(f.val)}</span></div>`).join("")}
              </div>
            ` : ""}
            ${bodyMeaning?.astronomicalNote ? `<p class="reading-sky-note">${escHtml(bodyMeaning.astronomicalNote)}</p>` : ""}
            ${isRx ? `<p class="reading-detail-line reading-detail-line--rx"><strong>${escHtml(RETROGRADE_GUIDE.title)}:</strong> ${escHtml(RETROGRADE_PLAIN_EXPLAINER)} ${escHtml(RETROGRADE_GUIDE.esoteric)}</p>` : ""}
          </div>
        ` : ""}
      `;

      const backdropBtn = readingBodyEl.querySelector(".reading-backdrop-btn");
      if (backdropBtn && hostCon?.entityIndex != null) {
        backdropBtn.addEventListener("click", () => {
          if (typeof onConstellationClick === "function") {
            onConstellationClick(hostCon);
          } else if (typeof onClusterIsolate === "function") {
            onClusterIsolate(hostCon.entityIndex);
          }
        });
      }

      attachCollapsibleHero(readingBodyEl, pName);
      if (readingFooterEl) readingFooterEl.hidden = false;
      if (deeperReadingBtn) deeperReadingBtn.textContent = leftExpanded ? "Quiet Margin" : "Deeper Reading";
      return;
    }

    // Great Circle / Milky Way / Feature
    readingBodyEl.innerHTML = `
      <div class="reading-hero">
        <span class="reading-sigil">${svgStarEmblem(22)}</span>
        <div class="reading-head-copy">
          <div class="reading-title">${escHtml(activeDetail.shortTitle || activeDetail.title)}</div>
          <div class="reading-role">${escHtml(activeDetail.meaning)}</div>
        </div>
      </div>
      <p class="reading-prose">${escHtml(activeDetail.lore?.note || "")}</p>
    `;
    attachCollapsibleHero(readingBodyEl, activeDetail.shortTitle || activeDetail.title);
    if (readingFooterEl) readingFooterEl.hidden = true;
  }

  // Helper: ensure Pluto (entityIndex 109) is present alongside Sun..Neptune for Ephemeris & Celestial Key
  function getAllSkyPlanetsWithPluto(skyState) {
    // computeSolarSystem() / computeSkyState() natively includes all 10 canonical bodies including Pluto.
    return Array.isArray(skyState?.planets) ? skyState.planets : [];
  }

  // Pure Ephemeris Global Sky Weather computation (Astronomy-First, Laws 1-4 compliant)
  function computeGlobalSkyWeather(skyState = currentSkyState) {
    const skyPlanets = getAllSkyPlanetsWithPluto(skyState);
    const byName = new Map(skyPlanets.map((p) => [p?.name, p]));

    // 1. Lunar Phase & Illumination (delegated to ephemeris.js classifyLunarPhase + Law 2 guards)
    const sunBody = byName.get("Sun") || null;
    const moonBody = byName.get("Moon") || null;
    let lunar = null;
    if (moonBody) {
      const sunLon = toFiniteNumberOrNull(sunBody?.eclLonDeg);
      const moonLon = toFiniteNumberOrNull(moonBody?.eclLonDeg);
      const elongDeg = (sunLon !== null && moonLon !== null) ? mod360(moonLon - sunLon) : null;
      const bodyPhaseFrac = toFiniteNumberOrNull(moonBody?.phaseFrac);
      const bodyPhasePct = toFiniteNumberOrNull(moonBody?.phasePct);
      const phaseFrac = bodyPhaseFrac !== null
        ? bodyPhaseFrac
        : (bodyPhasePct !== null
            ? bodyPhasePct / 100
            : (elongDeg !== null ? (1 - Math.cos((elongDeg * Math.PI) / 180)) / 2 : null));
      const illumPct = bodyPhasePct !== null
        ? bodyPhasePct
        : (phaseFrac !== null ? phaseFrac * 100 : null);
      const waxing = typeof moonBody?.waxing === "boolean"
        ? moonBody.waxing
        : (typeof moonBody?.phaseWaxing === "boolean"
            ? moonBody.phaseWaxing
            : (elongDeg !== null ? elongDeg < 180 : null));
      const phaseName = moonBody?.phaseName
        || (phaseFrac !== null ? classifyLunarPhase(phaseFrac, waxing !== false) : null)
        || null;
      const moonZod = moonBody?.zodiac || resolveZodiacFromLonPure(moonLon);
      const altDeg = toFiniteNumberOrNull(moonBody?.altDeg);
      const azBearing = formatAzBearing(moonBody?.azDeg);
      const aboveHorizon = altDeg !== null ? altDeg >= 0 : Boolean(moonBody?.visible);
      lunar = {
        elongDeg,
        phaseFrac,
        illumPct,
        waxing,
        phaseName,
        signName: moonZod?.name || "",
        degFormatted: moonZod?.degFormatted || "",
        altDeg,
        azBearing,
        aboveHorizon,
      };
    }

    // 2. Live Overhead Planetary Alignments (major aspects via single compass-engine.js)
    const orderedBodies = [];
    for (const name of SKY_WEATHER_PLANET_ORDER) {
      const body = byName.get(name);
      if (!body) continue;
      const lon = toFiniteNumberOrNull(body.eclLonDeg);
      if (lon === null) continue;
      orderedBodies.push({ body, lon, zodiac: body.zodiac || resolveZodiacFromLonPure(lon) });
    }

    const alignments = [];
    for (let i = 0; i < orderedBodies.length; i++) {
      const a = orderedBodies[i];
      for (let j = i + 1; j < orderedBodies.length; j++) {
        const b = orderedBodies[j];
        const deltaDeg = computeEclipticDeltaDeg(a.lon, b.lon);
        if (deltaDeg === null) continue;
        const { match } = findCompassAspectForDelta(deltaDeg);
        if (!match || !match.major) continue;
        const orbNum = toFiniteNumberOrNull(match.orb);
        if (orbNum === null) continue;
        const tone = (match.name === "Square" || match.name === "Opposition")
          ? "tension"
          : (match.name === "Conjunction" ? "spark" : "flow");
        alignments.push({
          kind: "global_aspect",
          bodyA: a.body.name,
          bodyB: b.body.name,
          bodyARx: Boolean(a.body.isRetrograde),
          bodyBRx: Boolean(b.body.isRetrograde),
          transitBodyName: a.body.name,
          transitPlanet: a.body.name,
          transitLonDeg: a.lon,
          transitSign: a.zodiac?.name || "",
          transitDegFormatted: a.zodiac?.degFormatted || "",
          transitEntityId: a.body.entityIndex ?? ENTITY_SLOTS.PLANET_IDS[a.body.name] ?? null,
          natalBodyName: b.body.name,
          natalLabel: b.body.name,
          natalLonDeg: b.lon,
          natalSign: b.zodiac?.name || "",
          natalDegFormatted: b.zodiac?.degFormatted || "",
          natalEntityId: b.body.entityIndex ?? ENTITY_SLOTS.PLANET_IDS[b.body.name] ?? null,
          aspectName: match.name,
          aspectSymbol: match.symbol,
          angleDeg: match.angle,
          orbDeg: orbNum,
          eclDeltaDeg: deltaDeg,
          isRetrograde: Boolean(a.body.isRetrograde),
          tone,
          headline: `${a.body.name} ${match.name} ${b.body.name}`,
        });
      }
    }
    alignments.sort((x, y) => x.orbDeg - y.orbDeg);

    // 3. Active Retrograde & Motion Weather
    const retrogrades = [];
    for (const name of SKY_WEATHER_PLANET_ORDER) {
      const p = byName.get(name);
      if (!p || p.isRetrograde !== true) continue;
      const zod = p.zodiac || resolveZodiacFromLonPure(p.eclLonDeg);
      const altDeg = toFiniteNumberOrNull(p.altDeg);
      retrogrades.push({
        name: p.name,
        entityIndex: p.entityIndex ?? ENTITY_SLOTS.PLANET_IDS[p.name] ?? null,
        signName: zod?.name || "",
        degFormatted: zod?.degFormatted || "",
        altDeg,
        azBearing: formatAzBearing(p.azDeg),
        aboveHorizon: altDeg !== null ? altDeg >= 0 : Boolean(p.visible),
      });
    }

    // 4. Visible Naked-Eye & Telescopic Planets Overhead Right Now (altDeg >= 0, respecting solar twilight/daytime glare)
    const sunAltDegForVis = toFiniteNumberOrNull(sunBody?.altDeg);
    const isDaytimeSky = sunAltDegForVis !== null && sunAltDegForVis > -6.0;
    const visibleNakedEye = [];
    const visibleTelescopic = [];
    for (const name of SKY_WEATHER_PLANET_ORDER) {
      const p = byName.get(name);
      if (!p) continue;
      const altDeg = toFiniteNumberOrNull(p.altDeg);
      if (altDeg === null || altDeg < 0) continue;
      const zod = p.zodiac || resolveZodiacFromLonPure(p.eclLonDeg);
      const entry = {
        name: p.name,
        entityIndex: p.entityIndex ?? ENTITY_SLOTS.PLANET_IDS[p.name] ?? null,
        signName: zod?.name || "",
        degFormatted: zod?.degFormatted || "",
        altDeg,
        azBearing: formatAzBearing(p.azDeg),
        mag: toFiniteNumberOrNull(p.mag),
        isRetrograde: Boolean(p.isRetrograde),
        daytimeGlare: Boolean(isDaytimeSky && NAKED_EYE_PLANET_SET.has(name)),
      };
      if (NAKED_EYE_PLANET_SET.has(name)) {
        // Venus pierces early civil twilight (sunAlt < -1°), Jupiter in civil twilight (< -3°), fainter planets below -6°
        const sunLimit = name === "Venus" ? -1.0 : (name === "Jupiter" ? -3.0 : -6.0);
        if (sunAltDegForVis === null || sunAltDegForVis < sunLimit) {
          visibleNakedEye.push(entry);
        }
      } else if (TELESCOPIC_PLANET_SET.has(name)) {
        // Suppress Uranus/Neptune/Pluto in broad daylight & civil twilight (sunAlt > -6°)
        if (sunAltDegForVis === null || sunAltDegForVis <= -6.0) {
          visibleTelescopic.push(entry);
        }
      }
    }
    visibleNakedEye.sort((a, b) => b.altDeg - a.altDeg);
    visibleTelescopic.sort((a, b) => b.altDeg - a.altDeg);

    // 5. Verified IAU/IMO Meteor Showers & Ephemeris Solstices/Equinoxes
    const jdUtcForEvents = toFiniteNumberOrNull(skyState?.timeState?.jdUtc ?? skyState?.jdUtc);
    const obsDateForEvents = skyState?.timeState?.datetimeUtc
      ? new Date(skyState.timeState.datetimeUtc)
      : (jdUtcForEvents !== null ? new Date(Math.round((jdUtcForEvents - 2440587.5) * 86400000)) : new Date());
    const sunLonForEvents = toFiniteNumberOrNull(sunBody?.eclLonDeg);
    const eventWindowDays = currentTimelineSpan === "30d" ? 30 : 14;
    const notableEvents = getActiveAndUpcomingAstronomicalEvents(obsDateForEvents, {
      sunLonDeg: sunLonForEvents,
      windowDays: eventWindowDays,
    });

    return { lunar, alignments, retrogrades, visibleNakedEye, visibleTelescopic, notableEvents, isDaytimeSky };
  }

  // -------------------------------------------------------------------------
  // 3. Quiet Celestial Key (`CELESTIAL KEY` — Bespoke Glowing SVGs + Multi-Select!)
  // -------------------------------------------------------------------------
  function renderInteractiveLayerLegend(containerEl) {
    if (!containerEl) return;
    const layerState = typeof getSkyLayerState === "function"
      ? getSkyLayerState()
      : { showLivePlanets: true, showNatalGold: true };
    const liveOn = layerState?.showLivePlanets !== false;
    const natalOn = layerState?.showNatalGold !== false;
    containerEl.innerHTML = `
      <button type="button" class="st-legend-toggle st-legend-toggle--cyan${liveOn ? " is-active" : ""}" data-st-layer="tonight" aria-pressed="${liveOn}" title="Show or hide Cyan live planets on the sky">
        <span class="st-legend-pip" aria-hidden="true"></span>
        <span>&#x25CE; Live Planets</span>
      </button>
      <button type="button" class="st-legend-toggle st-legend-toggle--gold${natalOn ? " is-active" : ""}" data-st-layer="birth" aria-pressed="${natalOn}" title="Show or hide Gold natal birth icons on the sky">
        <span class="st-legend-pip" aria-hidden="true"></span>
        <span>&#x2609; Birth Natal</span>
      </button>
    `;
    containerEl.querySelectorAll("[data-st-layer]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const k = btn.dataset.stLayer;
        if (typeof onToggleSkyLayer === "function") {
          onToggleSkyLayer(k);
        }
        renderInteractiveLayerLegend(containerEl);
        const other = containerEl.id === "st-ephemeris-color-legend"
          ? document.getElementById("st-key-color-legend")
          : document.getElementById("st-ephemeris-color-legend");
        if (other && other !== containerEl) renderInteractiveLayerLegend(other);
      });
    });
  }

  let skyKeySubTab = "planets"; // "planets" | "constellations"

  function setSkyKeyHiddenState(el, shouldHide) {
    if (!el) return;
    el.hidden = Boolean(shouldHide);
    el.classList?.toggle?.("is-skykey-hidden", Boolean(shouldHide));
  }

  function resolveSkyKeyDomRefs() {
    const activeEphemPlateEl = ephemerisPlateEl
      || ephemerisGridEl?.closest?.("#st-ephemeris-plate")
      || (typeof document !== "undefined" ? document.getElementById("st-ephemeris-plate") : null);
    const keyPlateEl = symbolsGridEl?.closest?.("#st-key-plate")
      || (typeof document !== "undefined" ? document.getElementById("st-key-plate") : null);
    const isSharedMobileSlot = Boolean(
      activeEphemPlateEl && (
        activeEphemPlateEl.closest?.("#mobile-sheet-slot, #mobile-sheet")
        || (keyPlateEl && activeEphemPlateEl.parentElement && activeEphemPlateEl.parentElement === keyPlateEl.parentElement)
      )
    );
    return { activeEphemPlateEl, keyPlateEl, isSharedMobileSlot };
  }

  function resolveConstellationsHost({ activeEphemPlateEl, keyPlateEl, isSharedMobileSlot }) {
    if (isSharedMobileSlot && keyPlateEl) {
      return keyPlateEl.querySelector?.(".astro-nested-body") || keyPlateEl;
    }
    if (activeEphemPlateEl) return activeEphemPlateEl;
    if (keyPlateEl) return keyPlateEl.querySelector?.(".astro-nested-body") || keyPlateEl;
    return symbolsGridEl?.parentElement || null;
  }

  function mountConstellationsPickerInHost(refs) {
    if (!conPickerRootEl) return;
    const hostBody = resolveConstellationsHost(refs);
    if (!hostBody || conPickerRootEl.parentElement === hostBody) return;
    const tabBar = hostBody.querySelector?.("#st-skykey-subtabs");
    if (tabBar && tabBar.parentElement === hostBody && typeof tabBar.insertAdjacentElement === "function") {
      tabBar.insertAdjacentElement("afterend", conPickerRootEl);
    } else {
      const footerEl = hostBody.querySelector?.(".st-mini-footer");
      if (footerEl && footerEl.parentElement === hostBody && typeof hostBody.insertBefore === "function") {
        hostBody.insertBefore(conPickerRootEl, footerEl);
      } else {
        hostBody.appendChild?.(conPickerRootEl);
      }
    }
  }

  function syncSkyKeySubTabDom() {
    const refs = resolveSkyKeyDomRefs();
    const { activeEphemPlateEl, keyPlateEl, isSharedMobileSlot } = refs;
    if (!activeEphemPlateEl && !keyPlateEl) return;
    const isCon = skyKeySubTab === "constellations";

    if (activeEphemPlateEl) {
      activeEphemPlateEl.querySelectorAll?.("[data-skykey-tab]")?.forEach((b) => {
        const on = b.dataset.skykeyTab === skyKeySubTab;
        b.classList?.toggle?.("is-active", on);
        b.setAttribute?.("aria-selected", String(on));
      });
    }
    if (typeof document !== "undefined") {
      document.querySelectorAll?.("#mobile-sheet-head-controls [data-skykey-tab]")?.forEach((b) => {
        const on = b.dataset.skykeyTab === skyKeySubTab;
        b.classList?.toggle?.("is-active", on);
        b.setAttribute?.("aria-selected", String(on));
      });
    }

    if (conPickerRootEl) {
      mountConstellationsPickerInHost(refs);
    }

    const ephemLegendNote = activeEphemPlateEl?.querySelector?.(".ephemeris-legend-note") || null;
    const keyColorLegend = keyPlateEl?.querySelector?.("#st-key-color-legend") || null;
    const keyMiniFooter = keyPlateEl?.querySelector?.(".st-mini-footer") || null;

    if (isSharedMobileSlot) {
      // Mobile sheet mounts #st-ephemeris-plate AND #st-key-plate as siblings inside #mobile-sheet-slot:
      // - "planets": ONLY #st-ephemeris-plate (Planets table) is visible; #st-key-plate & constellations are hidden.
      // - "constellations": #st-ephemeris-plate is COMPLETELY hidden; #st-key-plate displays ONLY the Constellations picker!
      if (activeEphemPlateEl) {
        if (activeEphemPlateEl.dataset) activeEphemPlateEl.dataset.skykeyTab = skyKeySubTab;
        setSkyKeyHiddenState(activeEphemPlateEl, isCon);
      }
      setSkyKeyHiddenState(ephemerisBalanceEl, isCon);
      setSkyKeyHiddenState(ephemerisGridEl, isCon);
      setSkyKeyHiddenState(ephemLegendNote, isCon);

      if (keyPlateEl) {
        if (keyPlateEl.dataset) keyPlateEl.dataset.skykeyTab = skyKeySubTab;
        setSkyKeyHiddenState(keyPlateEl, !isCon);
        const keyDetails = keyPlateEl.querySelector?.("#st-key-details");
        if (keyDetails && isCon) keyDetails.open = true;
      }
      // Inside mobile #st-key-plate, hide the duplicate planet symbols grid & footer when viewing Constellations
      setSkyKeyHiddenState(symbolsGridEl, isCon);
      setSkyKeyHiddenState(keyColorLegend, isCon);
      setSkyKeyHiddenState(keyMiniFooter, isCon);
      setSkyKeyHiddenState(conPickerRootEl, !isCon);
    } else {
      // Desktop: keep #st-ephemeris-plate visible (so #st-skykey-subtabs stays clickable in right margin),
      // while strictly toggling Planets table vs Constellations picker inside it.
      if (activeEphemPlateEl) {
        if (activeEphemPlateEl.dataset) activeEphemPlateEl.dataset.skykeyTab = skyKeySubTab;
        setSkyKeyHiddenState(activeEphemPlateEl, false);
      }
      setSkyKeyHiddenState(ephemerisBalanceEl, isCon);
      setSkyKeyHiddenState(ephemerisGridEl, isCon);
      setSkyKeyHiddenState(ephemLegendNote, isCon);
      setSkyKeyHiddenState(conPickerRootEl, !isCon);

      // Keep desktop left-margin #st-key-plate intact when returning from mobile viewport
      if (keyPlateEl) {
        setSkyKeyHiddenState(keyPlateEl, false);
      }
      setSkyKeyHiddenState(symbolsGridEl, false);
      setSkyKeyHiddenState(keyColorLegend, false);
      setSkyKeyHiddenState(keyMiniFooter, false);
    }
  }

  function setSkyKeySubTab(nextTab) {
    const normalized = nextTab === "constellations" ? "constellations" : "planets";
    const changed = skyKeySubTab !== normalized;
    skyKeySubTab = normalized;
    if (skyKeySubTab === "constellations") {
      renderConstellationsPicker();
    }
    syncSkyKeySubTabDom();
    if (skyKeySubTab === "planets" && currentSkyState) {
      renderEphemerisGrid();
    }
    notifySheetLayoutChanged();
    if (changed) onSkyKeySubTabChange?.(skyKeySubTab);
    return skyKeySubTab;
  }

  function getSkyKeySubTab() {
    return skyKeySubTab;
  }

  function ensureSkyKeySubTabs() {
    const activeEphemPlateEl = ephemerisPlateEl
      || ephemerisGridEl?.closest("#st-ephemeris-plate")
      || null;
    if (!activeEphemPlateEl) return null;
    let tabBar = activeEphemPlateEl.querySelector("#st-skykey-subtabs");
    if (!tabBar) {
      tabBar = document.createElement("div");
      tabBar.id = "st-skykey-subtabs";
      tabBar.className = "st-skykey-tabs";
      tabBar.setAttribute("role", "tablist");
      tabBar.setAttribute("aria-label", "Sky Key sections");
      tabBar.innerHTML = `
        <button type="button" class="st-skykey-tab is-active" data-skykey-tab="planets" role="tab" aria-selected="true">Planets</button>
        <button type="button" class="st-skykey-tab" data-skykey-tab="constellations" role="tab" aria-selected="false">Constellations</button>
      `;
      const legendEl = activeEphemPlateEl.querySelector("#st-ephemeris-color-legend");
      if (legendEl && legendEl.parentElement === activeEphemPlateEl) {
        legendEl.insertAdjacentElement("afterend", tabBar);
      } else if (ephemerisBalanceEl && ephemerisBalanceEl.parentElement === activeEphemPlateEl) {
        activeEphemPlateEl.insertBefore(tabBar, ephemerisBalanceEl);
      } else {
        activeEphemPlateEl.appendChild(tabBar);
      }
      tabBar.querySelectorAll("[data-skykey-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
          setSkyKeySubTab(btn.dataset.skykeyTab || "planets");
        });
      });
    }
    return tabBar;
  }

  function renderSymbolsLegend() {
    if (!symbolsGridEl) return;
    symbolsGridEl.textContent = "";

    const skyPlanets = getAllSkyPlanetsWithPluto(currentSkyState);
    const rxBodies = skyPlanets.filter((p) => p.isRetrograde);

    // Ensure semantic color legend inside #st-key-plate (Gold = Birth Chart vs Cyan = Tonight's Live Planets)
    const keyPlateEl = symbolsGridEl.closest("#st-key-plate") || symbolsGridEl.parentElement;
    if (keyPlateEl) {
      let colorLegendEl = keyPlateEl.querySelector("#st-key-color-legend");
      if (!colorLegendEl) {
        colorLegendEl = document.createElement("p");
        colorLegendEl.id = "st-key-color-legend";
        colorLegendEl.className = "st-symbol-color-legend";
        symbolsGridEl.parentElement?.insertBefore(colorLegendEl, symbolsGridEl);
      }
      renderInteractiveLayerLegend(colorLegendEl);

      // Show subtle unboxed "Clear (N)" inside the Sky Key body (outside <summary> for valid HTML/a11y)
      const selectedPlanetIds = getSelectedSymbols();
      const clearHostEl = symbolsGridEl.parentElement || keyPlateEl;
      if (clearHostEl) {
        let clearBtn = keyPlateEl.querySelector("#btn-st-key-clear-multi");
        if (clearBtn && clearBtn.closest("summary")) {
          clearBtn.remove();
          clearBtn = null;
        }
        if (!clearBtn) {
          clearBtn = document.createElement("button");
          clearBtn.id = "btn-st-key-clear-multi";
          clearBtn.type = "button";
          clearBtn.className = "st-key-clear-btn";
          clearBtn.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            const prevIds = getSelectedSymbols();
            activeSymbolSet.clear();
            for (const id of Array.from(currentSelectedSet)) {
              if (PLANET_ENTITY_ID_SET.has(id)) currentSelectedSet.delete(id);
            }
            if (typeof onClearMultiSelect === "function") {
              onClearMultiSelect();
            } else if (typeof onAtlasEntryRemove === "function") {
              for (const id of prevIds) onAtlasEntryRemove(id);
            }
            renderSymbolsLegend();
            renderEphemerisGrid();
            syncEphemerisRowActiveStates();
          });
          clearHostEl.insertBefore(clearBtn, symbolsGridEl);
        }
        if (selectedPlanetIds.length >= 2) {
          clearBtn.hidden = false;
          clearBtn.textContent = `Clear (${selectedPlanetIds.length})`;
          clearBtn.title = `Clear ${selectedPlanetIds.length} selected planets`;
        } else {
          clearBtn.hidden = true;
        }
      }
    }

    for (const item of CELESTIAL_KEY_ITEMS) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "st-symbol-key";
      if (item.entityIndex != null) btn.dataset.entityIndex = String(item.entityIndex);

      let isLit = false;
      let isVisibleNow = false;
      let bodyIsRx = false;

      if (item.entityIndex != null) {
        isLit = isLiveSkyEntityHighlighted(item.entityIndex);
        const body = skyPlanets.find((p) => p.entityIndex === item.entityIndex);
        if (item.key === "Sun" && !currentSkyState?.showSun) isVisibleNow = false;
        else if (body) {
          isVisibleNow = Boolean(body.visible);
          bodyIsRx = Boolean(body.isRetrograde);
        }
      } else if (item.special === "retrograde") {
        isLit = activeReadingContext?.kind === "retrograde_guide"
          || (rxBodies.length > 0 && rxBodies.some((p) => isLiveSkyEntityHighlighted(p.entityIndex)));
        isVisibleNow = rxBodies.length > 0;
      } else {
        isVisibleNow = true;
      }

      if (isLit) btn.classList.add("is-active");
      if (!isVisibleNow) btn.classList.add("is-below");
      if (item.special === "retrograde" && rxBodies.length > 0) btn.classList.add("is-rx");
      btn.setAttribute("aria-pressed", String(isLit));

      const glyphHtml = item.key === "Sun"
        ? svgRadiantSun({ size: 20, glowing: true })
        : (item.key === "Moon"
            ? svgLuminousMoon({ size: 20, glowing: true })
            : svgBodyGlyph(item.key, { size: 18, glowing: false, isRetrograde: bodyIsRx }));

      const bodyMeta = getBodyMeaning(item.key);
      const roleTip = item.special === "retrograde"
        ? RETROGRADE_KEY_TOOLTIP
        : (bodyMeta?.shortRole || item.label);

      const visBadgeHtml = item.special === "retrograde"
        ? (rxBodies.length > 0 ? `<span class="st-symbol-vis st-symbol-vis--rx" aria-hidden="true">${rxBodies.length}</span>` : "")
        : (isVisibleNow
            ? `<span class="st-symbol-vis st-symbol-vis--up st-symbol-vis--live-up" title="Visible on map right now" aria-hidden="true"></span>`
            : `<span class="st-symbol-vis st-symbol-vis--below" title="Below horizon — not in view right now">${svgUiGlyph("belowHorizon", { size: 13 })}</span>`);

      const compassSel = typeof getCompassSelection === "function" ? getCompassSelection() : null;
      const isCompA = item.special !== "retrograde" && matchesCompassSlotPoint(compassSel?.pointA, item.label, { isNatal: false, entityIndex: item.entityIndex });
      const isCompB = item.special !== "retrograde" && matchesCompassSlotPoint(compassSel?.pointB, item.label, { isNatal: false, entityIndex: item.entityIndex });
      if (isCompA) btn.classList.add("is-compass-a");
      if (isCompB) btn.classList.add("is-compass-b");
      const symCompassBadge = isCompA
        ? `<span class="ephem-compass-badge">A</span>`
        : (isCompB ? `<span class="ephem-compass-badge">B</span>` : "");

      if (item.special === "retrograde") {
        const rxLabel = `${rxBodies.length} Rx \u00b7 Retrograde`;
        btn.title = RETROGRADE_KEY_TOOLTIP;
        btn.setAttribute("aria-label", `${rxLabel} \u2014 ${RETROGRADE_KEY_TOOLTIP}`);
        btn.innerHTML = `
          <span class="st-symbol-glyph">${glyphHtml}</span>
          <span class="st-symbol-name">${escHtml(rxLabel)}</span>
          ${visBadgeHtml}
        `;
      } else {
        btn.title = `${item.label}: ${roleTip}${!isVisibleNow ? " (Below horizon — not currently in view)" : ""}`;
        btn.innerHTML = `
          <span class="st-symbol-glyph">${glyphHtml}</span>
          <span class="st-symbol-name">${escHtml(item.label)}${symCompassBadge}</span>
          ${visBadgeHtml}
        `;
      }

      btn.addEventListener("click", () => {
        if (item.special !== "retrograde" && typeof isCompassMeasureActive === "function" && isCompassMeasureActive()) {
          const liveBody = skyPlanets.find((b) => b.name === item.label || b.entityIndex === item.entityIndex);
          onCompassPickBody?.({
            label: item.label,
            sourceKey: skySrcKey,
            entityIndex: item.entityIndex,
            body: liveBody || null,
          });
          return;
        }
        if (item.special === "retrograde") {
          const leadRx = rxBodies[0]?.name || "Jupiter";
          if (showRetrogradeReading(leadRx) && typeof onStartSkyDemo === "function") {
            onStartSkyDemo({ kind: "retrograde", planetName: leadRx });
          }
          return;
        }
        activeReadingContext = null;
        if (typeof onSymbolClick === "function") onSymbolClick(item, { toggleMulti: true });
      });
      symbolsGridEl.appendChild(btn);
    }

    renderConstellationsPicker();
  }

  // -------------------------------------------------------------------------
  // 3B. Sky Key Interactive Constellations Picker (Desktop & Mobile!)
  //     Allows direct selection of any of the 88 IAU constellations by visibility,
  //     Zodiac 12, or search — strictly Astronomy Domain (Law 3).
  // -------------------------------------------------------------------------
  const ZODIAC_IAU_TO_SIGN = Object.freeze({
    Ari: "Aries", Tau: "Taurus", Gem: "Gemini", Cnc: "Cancer",
    Leo: "Leo", Vir: "Virgo", Lib: "Libra", Sco: "Scorpio",
    Sgr: "Sagittarius", Cap: "Capricorn", Aqr: "Aquarius", Psc: "Pisces",
  });
  const ZODIAC_IAU_ORDER = Object.freeze([
    "Ari", "Tau", "Gem", "Cnc", "Leo", "Vir", "Lib", "Sco", "Sgr", "Cap", "Aqr", "Psc",
  ]);
  let conPickerFilter = "all"; // "zodiac" | "all" | "visible"
  let conPickerQuery = "";
  let conPickerRootEl = null;
  let conPickerMetaEl = null;
  let conPickerListEl = null;

  function syncConstellationFilterButtons() {
    if (!conPickerRootEl) return;
    conPickerRootEl.querySelectorAll?.("[data-con-filter]")?.forEach((b) => {
      const on = b.dataset.conFilter === conPickerFilter;
      b.classList?.toggle?.("is-active", on);
      b.setAttribute?.("aria-selected", String(on));
    });
  }

  function setConstellationFilter(nextFilter) {
    const normalized = (nextFilter === "zodiac" || nextFilter === "visible" || nextFilter === "all")
      ? nextFilter
      : "all";
    conPickerFilter = normalized;
    syncConstellationFilterButtons();
    renderConstellationsPickerList();
    return conPickerFilter;
  }

  function getConstellationFilter() {
    return conPickerFilter;
  }

  function renderConstellationsPicker() {
    const refs = resolveSkyKeyDomRefs();
    const hostBody = resolveConstellationsHost(refs);
    if (!hostBody) return;

    if (!conPickerRootEl) {
      conPickerRootEl = hostBody.querySelector?.("#st-constellations-picker")
        || (typeof document !== "undefined" ? document.getElementById("st-constellations-picker") : null);
      if (!conPickerRootEl) {
        conPickerRootEl = document.createElement("div");
        conPickerRootEl.id = "st-constellations-picker";
        conPickerRootEl.className = "st-con-picker st-constellations-pane";
        conPickerRootEl.innerHTML = `
          <div class="st-con-picker-head">
            <span class="st-con-picker-title">CONSTELLATIONS</span>
            <span class="st-con-picker-meta" id="st-con-picker-meta"></span>
          </div>
          <div class="st-con-picker-controls">
            <div class="st-con-filter-tabs" role="tablist" aria-label="Filter constellations">
              <button type="button" class="st-con-filter-btn" data-con-filter="zodiac" role="tab" aria-selected="false">12 Zodiac</button>
              <button type="button" class="st-con-filter-btn is-active" data-con-filter="all" role="tab" aria-selected="true">All 88</button>
              <button type="button" class="st-con-filter-btn" data-con-filter="visible" role="tab" aria-selected="false">Visible</button>
            </div>
            <input type="search" class="st-con-search" id="st-con-search-input" name="constellationSearch" placeholder="Find constellation\u2026" aria-label="Search constellations" autocomplete="off" />
          </div>
          <div class="st-con-list st-con-picker-list" id="st-con-picker-list" role="list"></div>
        `;

        conPickerRootEl.querySelectorAll?.("[data-con-filter]")?.forEach((fBtn) => {
          fBtn.addEventListener("click", () => {
            setConstellationFilter(fBtn.dataset.conFilter || "all");
          });
        });

        const searchEl = conPickerRootEl.querySelector?.("#st-con-search-input");
        if (searchEl) {
          searchEl.addEventListener("input", () => {
            conPickerQuery = String(searchEl.value || "").trim().toLowerCase();
            renderConstellationsPickerList();
          });
        }
      }
      conPickerMetaEl = conPickerRootEl.querySelector?.("#st-con-picker-meta") || null;
      conPickerListEl = conPickerRootEl.querySelector?.("#st-con-picker-list")
        || conPickerRootEl.querySelector?.("#st-con-list")
        || null;
    }

    mountConstellationsPickerInHost(refs);
    syncConstellationFilterButtons();
    renderConstellationsPickerList();
    syncSkyKeySubTabDom();
  }

  function renderConstellationsPickerList() {
    if (!conPickerListEl) return;
    const allCons = Array.isArray(currentCatalogs?.meta?.constellations)
      ? currentCatalogs.meta.constellations
      : [];
    if (!allCons.length) {
      conPickerListEl.innerHTML = `<div class="st-con-empty">Loading constellations\u2026</div>`;
      return;
    }

    const M = currentSkyState?.skyMatrix || null;
    const enriched = [];
    let visibleCount = 0;
    for (const c of allCons) {
      if (!c || !Number.isInteger(c.entityIndex)) continue;
      let isAbove = false;
      if (M && Array.isArray(c.centroidJ2000) && c.centroidJ2000.length >= 3) {
        const ez = M[2] * c.centroidJ2000[0] + M[5] * c.centroidJ2000[1] + M[8] * c.centroidJ2000[2];
        isAbove = ez > 0.0;
      }
      if (isAbove) visibleCount += 1;
      enriched.push({
        entityIndex: c.entityIndex,
        name: String(c.name || c.iauCode || ""),
        iauCode: String(c.iauCode || ""),
        centroidJ2000: c.centroidJ2000 || null,
        isAbove,
        isZodiac: Object.prototype.hasOwnProperty.call(ZODIAC_IAU_TO_SIGN, c.iauCode),
        zodiacSignName: ZODIAC_IAU_TO_SIGN[c.iauCode] || null,
      });
    }

    if (conPickerMetaEl) {
      conPickerMetaEl.textContent = conPickerFilter === "zodiac"
        ? "12 Zodiac"
        : `${visibleCount} above horizon`;
    }

    let list = enriched;
    if (conPickerQuery) {
      list = list.filter((c) => (
        c.name.toLowerCase().includes(conPickerQuery) ||
        c.iauCode.toLowerCase().includes(conPickerQuery) ||
        (c.zodiacSignName && c.zodiacSignName.toLowerCase().includes(conPickerQuery))
      ));
    } else if (conPickerFilter === "zodiac") {
      list = list.filter((c) => c.isZodiac);
    } else if (conPickerFilter === "visible") {
      list = list.filter((c) => c.isAbove);
    }

    if (conPickerFilter === "zodiac" && !conPickerQuery) {
      list.sort((a, b) => ZODIAC_IAU_ORDER.indexOf(a.iauCode) - ZODIAC_IAU_ORDER.indexOf(b.iauCode));
    } else {
      list.sort((a, b) => {
        if (a.isAbove !== b.isAbove) return a.isAbove ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
    }

    conPickerListEl.textContent = "";
    if (!list.length) {
      conPickerListEl.innerHTML = `<div class="st-con-empty">No matching constellations</div>`;
      return;
    }

    const compassActive = typeof isCompassMeasureActive === "function" && Boolean(isCompassMeasureActive());
    const compassSel = typeof getCompassSelection === "function" ? getCompassSelection() : null;

    for (const c of list) {
      const isLit = currentSelectedSet.has(c.entityIndex);
      const isCompA = Boolean(compassSel?.pointA?.kind === "constellation" && compassSel.pointA.entityIndex === c.entityIndex);
      const isCompB = Boolean(compassSel?.pointB?.kind === "constellation" && compassSel.pointB.entityIndex === c.entityIndex);

      const btn = document.createElement("button");
      btn.type = "button";
      btn.setAttribute("role", "listitem");
      btn.className = `st-con-chip${isLit ? " is-active" : ""}${!c.isAbove ? " is-below" : ""}${isCompA ? " is-compass-a" : ""}${isCompB ? " is-compass-b" : ""}`;
      btn.dataset.constellationEntity = String(c.entityIndex);
      btn.dataset.constellationCode = c.iauCode;
      btn.setAttribute("aria-pressed", String(isLit));
      btn.title = compassActive
        ? `Measure ${c.name} (${c.iauCode}) with Brass Compass`
        : `${c.name} (${c.iauCode}) \u2014 ${c.isAbove ? "Above horizon right now" : "Below horizon right now"}`;

      const badge = isCompA
        ? `<span class="ephem-compass-badge">A</span>`
        : (isCompB ? `<span class="ephem-compass-badge">B</span>` : "");
      const statusText = c.isAbove ? "Up" : "Below";

      btn.innerHTML = `
        <span class="st-con-chip-name">${escHtml(c.name)}${badge}</span>
        <span class="st-con-chip-status">${statusText}</span>
      `;

      btn.addEventListener("click", () => {
        if (typeof isCompassMeasureActive === "function" && isCompassMeasureActive()) {
          onCompassPickConstellation?.({
            entityIndex: c.entityIndex,
            name: c.name,
            iauCode: c.iauCode,
            vec: c.centroidJ2000,
          });
          return;
        }
        activeReadingContext = null;
        if (typeof onConstellationClick === "function") {
          onConstellationClick(c);
        } else if (typeof onClusterIsolate === "function") {
          onClusterIsolate(c.entityIndex);
        }
      });
      conPickerListEl.appendChild(btn);
    }
    notifySheetLayoutChanged();
  }

  // -------------------------------------------------------------------------
  // 4. Right `FIELD STUDY` (`INSET A`) — Fixed Andromeda & All 88 Constellations + Planets!
  // -------------------------------------------------------------------------
  function resolveClusterInsetSelection() {
    const activeDetail = currentStackDetails.find((d) => d.entityIndex === currentActiveEntity)
      || currentStackDetails[currentStackDetails.length - 1]
      || null;

    // Prioritize the live active target FIRST whenever the user has NOT manually clicked an inset tab since focusing it!
    if (!manualClusterCode && activeDetail) {
      if (activeDetail.kind === "constellation") {
        const code = activeDetail.meta?.iauCode;
        if (code && CLUSTER_PLATES[code]) {
          activeClusterCode = code;
          return {
            mode: "active_cluster",
            plate: CLUSTER_PLATES[code],
            fallbackConMeta: activeDetail.meta,
            bodyTarget: null,
          };
        }
        return {
          mode: "con_plate",
          plate: null,
          fallbackConMeta: activeDetail.meta,
          bodyTarget: null,
        };
      }

      if (activeDetail.kind === "body") {
        const pName = activeDetail.body?.name || activeDetail.shortTitle;
        const liveBody = getAllSkyPlanetsWithPluto(currentSkyState).find((b) => b.name === pName) || activeDetail.body;
        const hasJ2000 = Array.isArray(liveBody?.j2000Vec) && liveBody.j2000Vec.length >= 3;
        const hasEq = toFiniteNumberOrNull(liveBody?.raDeg) !== null && toFiniteNumberOrNull(liveBody?.decDeg) !== null;
        if (liveBody && (hasJ2000 || hasEq)) {
          return {
            mode: "body_plate",
            plate: null,
            fallbackConMeta: null,
            bodyTarget: liveBody,
          };
        }
        // Strict Law 3 fallback: resolve real astronomical IAU host constellation ONLY (never Tropical Zodiac sign!)
        const iauHit = hasJ2000 && currentCatalogs
          ? findIauConstellationForJ2000Vec(liveBody.j2000Vec, currentCatalogs)
          : null;
        const iauHostCode = liveBody?.iauHostCode || iauHit?.iauCode || null;
        const conMeta = iauHostCode ? currentCatalogs?.constellationByCode?.get(String(iauHostCode).toLowerCase()) : null;
        if (conMeta) {
          const plate = CLUSTER_PLATES[conMeta.iauCode] || null;
          return { mode: plate ? "active_cluster" : "con_plate", plate, fallbackConMeta: conMeta, bodyTarget: null };
        }
      }
    }

    if (manualClusterCode && CLUSTER_PLATES[manualClusterCode]) {
      activeClusterCode = manualClusterCode;
      return {
        mode: "manual_cluster",
        plate: CLUSTER_PLATES[manualClusterCode],
        fallbackConMeta: null,
        bodyTarget: null,
      };
    }

    const best = pickBestVisibleClusterCode(currentCatalogs, currentSkyState);
    activeClusterCode = best;
    return {
      mode: "featured_cluster",
      plate: CLUSTER_PLATES[best],
      fallbackConMeta: null,
      bodyTarget: null,
    };
  }

  function getNotableInsetCodes() {
    const out = [];
    for (const c of PREFERRED_INSET_TABS) {
      if (CLUSTER_PLATES[c] && !out.includes(c)) out.push(c);
    }
    for (const c of CLUSTER_CODES_ORDERED) {
      if (out.length >= 8) break;
      if (CLUSTER_PLATES[c] && !out.includes(c)) out.push(c);
    }
    return out;
  }

  function renderClusterInset() {
    if (!currentCatalogs) return;
    const sel = resolveClusterInsetSelection();

    if (clusterHeaderTitleEl) {
      if (sel.plate) {
        const tag = sel.plate.shortLabel.split("\u00b7")[0].trim();
        const conShort = sel.plate.conName.length <= 10 ? sel.plate.conName : tag;
        clusterHeaderTitleEl.textContent = `${conShort} \u25BE`;
      } else if (sel.bodyTarget) {
        clusterHeaderTitleEl.textContent = `${String(sel.bodyTarget.name || "Planet")} \u25BE`;
      } else if (sel.fallbackConMeta) {
        clusterHeaderTitleEl.textContent = `${sel.fallbackConMeta.name || sel.fallbackConMeta.iauCode} \u25BE`;
      } else {
        clusterHeaderTitleEl.textContent = "Star Field \u25BE";
      }
    }

    // Inline notable plate tabs when unfolded
    if (insetTabsEl && insetExpanded) {
      insetTabsEl.textContent = "";
      for (const code of getNotableInsetCodes()) {
        const p = CLUSTER_PLATES[code];
        if (!p) continue;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `st-tab-btn${sel.plate?.iauCode === code ? " is-active" : ""}`;
        btn.textContent = p.shortLabel;
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          manualClusterCode = code;
          activeClusterCode = code;
          renderClusterInset();
        });
        insetTabsEl.appendChild(btn);
      }
    }

    if (clusterCanvasEl) {
      const allLivePlanets = getAllSkyPlanetsWithPluto(currentSkyState);
      const insetLivePlanets = currentSkyState?.showSun === false
        ? allLivePlanets.filter((p) => p?.name !== "Sun")
        : allLivePlanets;
      renderClusterInsetCanvas(clusterCanvasEl, {
        plate: sel.plate,
        fallbackConMeta: sel.fallbackConMeta,
        bodyTarget: sel.bodyTarget,
        livePlanets: insetLivePlanets,
        catalogs: currentCatalogs,
        presetId: currentPresetId,
        zoomed: insetExpanded,
      });
    }

    if (clusterMetaEl) {
      clusterMetaEl.textContent = "";
      const titleLine = document.createElement("div");
      titleLine.className = "st-mini-inset-title";
      const cap = document.createElement("div");
      cap.className = "st-mini-inset-cap";

      if (sel.plate) {
        titleLine.textContent = sel.plate.title;
        cap.textContent = `${sel.plate.conName} \u00b7 ${sel.plate.catalog} \u00b7 ${sel.plate.distance}`;
      } else if (sel.bodyTarget) {
        titleLine.textContent = `${sel.bodyTarget.name} Starfield`;
        cap.textContent = sel.bodyTarget.isRetrograde ? "Sky neighborhood \u00b7 Retrograde" : "Live sky neighborhood";
      } else if (sel.fallbackConMeta) {
        titleLine.textContent = sel.fallbackConMeta.name;
        cap.textContent = `Star Field \u00b7 ${sel.fallbackConMeta.name}`;
      } else {
        titleLine.textContent = "Deep Sky Field Study";
        cap.textContent = "Sky Field";
      }

      clusterMetaEl.appendChild(titleLine);
      clusterMetaEl.appendChild(cap);

      if (insetExpanded && sel.plate?.note) {
        const noteP = document.createElement("p");
        noteP.className = "st-inset-expanded-note";
        noteP.textContent = sel.plate.note;
        clusterMetaEl.appendChild(noteP);
      }
    }

    // Wire inline expanded inset action buttons
    const targetCode = sel.plate?.iauCode || sel.fallbackConMeta?.iauCode;
    const conMeta = targetCode ? currentCatalogs.constellationByCode?.get(targetCode.toLowerCase()) : null;
    if (inlineInsetFocusBtn) {
      inlineInsetFocusBtn.hidden = !conMeta;
      inlineInsetFocusBtn.onclick = () => {
        if (conMeta && typeof onClusterIsolate === "function") onClusterIsolate(conMeta.entityIndex);
      };
    }
    if (inlineInsetReadingBtn) {
      inlineInsetReadingBtn.hidden = !conMeta;
      inlineInsetReadingBtn.onclick = () => {
        if (conMeta && typeof onClusterDetail === "function") {
          onClusterDetail(conMeta.entityIndex);
          if (canUseInlineLeft()) setLeftExpanded(true);
        }
      };
    }

    renderZoomClusterInset(sel);
  }

  function renderZoomClusterInset(selInput = null) {
    if (!currentCatalogs) return;
    const sel = selInput || resolveClusterInsetSelection();

    if (zoomInsetTitleEl) {
      zoomInsetTitleEl.textContent = sel.plate
        ? sel.plate.title.toUpperCase()
        : (sel.bodyTarget
            ? `${String(sel.bodyTarget.name || "PLANET").toUpperCase()} FIELD`
            : (sel.fallbackConMeta ? sel.fallbackConMeta.name.toUpperCase() : "FIELD STUDY"));
    }
    if (zoomInsetSubEl) {
      zoomInsetSubEl.textContent = sel.plate
        ? `${sel.plate.conName} \u00b7 ${sel.plate.catalog} \u00b7 ${sel.plate.distance} \u00b7 ${sel.plate.fovDeg}\u00b0 span`
        : (sel.fallbackConMeta ? `Star Field \u00b7 ${sel.fallbackConMeta.name}` : "Live Sky Neighborhood");
    }
    if (zoomInsetNoteEl) {
      zoomInsetNoteEl.textContent = sel.plate?.note || "Charted starfield centered on this region of the heavens.";
    }

    if (zoomClusterTabsEl) {
      zoomClusterTabsEl.textContent = "";
      for (const code of getNotableInsetCodes()) {
        const p = CLUSTER_PLATES[code];
        if (!p) continue;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `st-tab-btn${sel.plate?.iauCode === code ? " is-active" : ""}`;
        btn.textContent = p.shortLabel;
        btn.addEventListener("click", () => {
          manualClusterCode = code;
          activeClusterCode = code;
          renderClusterInset();
        });
        zoomClusterTabsEl.appendChild(btn);
      }
    }

    if (zoomClusterCanvasEl && !zoomClusterCanvasEl.closest("[hidden]")) {
      const allZoomPlanets = getAllSkyPlanetsWithPluto(currentSkyState);
      const zoomInsetPlanets = currentSkyState?.showSun === false
        ? allZoomPlanets.filter((p) => p?.name !== "Sun")
        : allZoomPlanets;
      renderClusterInsetCanvas(zoomClusterCanvasEl, {
        plate: sel.plate,
        fallbackConMeta: sel.fallbackConMeta,
        bodyTarget: sel.bodyTarget,
        livePlanets: zoomInsetPlanets,
        catalogs: currentCatalogs,
        presetId: currentPresetId,
        zoomed: true,
      });
    }

    const targetCode = sel.plate?.iauCode || sel.fallbackConMeta?.iauCode;
    const conMeta = targetCode ? currentCatalogs.constellationByCode?.get(targetCode.toLowerCase()) : null;

    if (zoomInsetFocusBtn) {
      zoomInsetFocusBtn.hidden = !conMeta;
      zoomInsetFocusBtn.onclick = () => {
        if (conMeta && typeof onClusterIsolate === "function") onClusterIsolate(conMeta.entityIndex);
      };
    }
    if (zoomInsetDossierBtn) {
      zoomInsetDossierBtn.hidden = !conMeta;
      zoomInsetDossierBtn.onclick = () => {
        if (conMeta && typeof onClusterDetail === "function") onClusterDetail(conMeta.entityIndex);
      };
    }
  }

  // -------------------------------------------------------------------------
  // 5. Right Complete Plain-English Natal Folio (`NATAL CHART`)
  // -------------------------------------------------------------------------
  function focusNatalPlacement({ bodyName, signName, degFormatted, eclLonDeg, houseNum, isRetrograde, entityIds, primaryEntityId, isLive = false, observationLabel = "", forceOpen = false, skipSkyDemo = false }) {
    const canonBodyName = normalizeCanonicalBodyName(bodyName) || bodyName;
    const resolvedLon = resolvePlacementLonDeg(signName, degFormatted, eclLonDeg);
    const nextCtx = {
      kind: "natal_placement",
      isLive: Boolean(isLive),
      observationLabel: String(observationLabel || ""),
      bodyName: canonBodyName,
      signName,
      degFormatted,
      eclLonDeg: resolvedLon,
      houseNum: isLive ? null : houseNum,
      isRetrograde: Boolean(isRetrograde),
    };
    const nextKey = makeReadingContextKey(nextCtx);
    // Re-tapping the currently focused placement collapses it cleanly back to the list (unless forceOpen from Wheel)!
    if (!forceOpen && activeReadingContext && makeReadingContextKey(activeReadingContext) === nextKey) {
      onCollapseFocusedReading?.();
      return;
    }

    activeReadingContext = nextCtx;
    if (canUseInlineLeft() && !document.body.classList.contains("is-mobile-broadsheet")) {
      leftExpanded = true;
      applyColumnWidths();
    }
    renderReadingInsert();
    // Switch mobile detail slot FIRST so `#mobile-sheet-slot` is marked hidden before checking renderNatalFolio(),
    // eliminating the ~150ms wasted synchronous Chart DOM rebuild on every mobile Chart placement tap!
    onReadingContextActivated?.({ kind: isLive ? "live_placement" : "natal_placement", bodyName, isLive: Boolean(isLive), itemKey: nextKey, label: `${isLive ? "Live " : ""}${bodyName} · ${signName} ${degFormatted || ""}`.trim() });
    if (!isElementParkedHiddenOnMobile(miniNatalStampEl)) {
      renderNatalFolio();
    }
    if (cachedMarginsWindowW >= 1040 && !document.body.classList.contains("is-mobile-broadsheet")) {
      leftMarginEl?.querySelector(".st-scroll")?.scrollTo({ top: 0, behavior: "smooth" });
    }

    const validIds = (entityIds || []).filter((x) => x != null);
    const runSkyPlacementSync = () => {
      inFocusTransition = true;
      try {
        if (validIds.length && typeof onAstroEntityClick === "function") {
          onAstroEntityClick({
            entityIds: validIds,
            primaryEntityId: primaryEntityId ?? validIds[0],
            expand: false,
          });
        } else if (typeof onClearAstroSelection === "function") {
          onClearAstroSelection();
        }
      } finally {
        inFocusTransition = false;
      }

      // Trigger calibrated 0° -> degInSign animated degree sweep (skipped behind opaque Standalone Wheel View!)
      if (!skipSkyDemo && Number.isFinite(resolvedLon) && typeof onStartSkyDemo === "function") {
        const signIdx = Math.floor((((resolvedLon % 360) + 360) % 360) / 30);
        const degInSign = (((resolvedLon % 360) + 360) % 360) - signIdx * 30;
        onStartSkyDemo({
          kind: "natal_placement",
          isLive: Boolean(isLive),
          bodyName,
          signName,
          targetLonDeg: resolvedLon,
          signIndex: signIdx,
          degreeInSign: degInSign,
          label: `${isLive ? "Live " : ""}${bodyName} · ${signName} ${degFormatted || `${Math.floor(degInSign)}°`}`,
          isRetrograde: Boolean(isRetrograde),
        });
      }
    };

    const isFullMobileSheet = Boolean(
      cachedMarginsWindowW < 1040
      && typeof document !== "undefined"
      && document.body?.classList?.contains("is-mobile-sheet-full")
    );
    const deferForMobileSheet = Boolean(
      cachedMarginsWindowW < 1040
      && typeof document !== "undefined"
      && typeof requestAnimationFrame === "function"
      && (isFullMobileSheet || document.body?.classList?.contains("has-mobile-sheet"))
    );
    if (deferForMobileSheet) {
      requestAnimationFrame(() => {
        setTimeout(() => {
          if (activeReadingContext && makeReadingContextKey(activeReadingContext) === nextKey) {
            runSkyPlacementSync();
          }
        }, 16);
      });
    } else {
      runSkyPlacementSync();
    }
  }

  function focusNatalAspect(hit, entityIds, primaryEntityId, { isGlobalAspect = false, forceOpen = false, skipSkyDemo = false } = {}) {
    const effectiveGlobal = Boolean(isGlobalAspect || hit?.kind === "global_aspect");
    const nextCtx = {
      kind: "natal_aspect",
      isGlobalAspect: effectiveGlobal,
      hit,
    };
    const nextKey = makeReadingContextKey(nextCtx, { isGlobalAspect: effectiveGlobal });
    // Re-tapping the same focused aspect/retrograde collapses it smoothly back down to the list (unless forceOpen from Wheel)!
    // Guard runs BEFORE syncing Brass Compass so collapsing never re-opens/corrupts the compass.
    if (!forceOpen && activeReadingContext && makeReadingContextKey(activeReadingContext) === nextKey) {
      onCollapseFocusedReading?.();
      return false;
    }

    const isTwoBodyAspect = Boolean(
      hit &&
      hit.kind !== "station" &&
      hit.kind !== "natal_retrograde" &&
      hit.kind !== "lunation" &&
      (
        (hit.bodyA && hit.bodyB) ||
        ((hit.transitPlanet || hit.transitBodyName || hit.bodyA) && (hit.natalLabel || hit.natalBodyName || hit.bodyB))
      )
    );
    const isFullMobileSheetAspect = Boolean(
      cachedMarginsWindowW < 1040
      && typeof document !== "undefined"
      && document.body?.classList?.contains("is-mobile-sheet-full")
    );
    const deferForFullSheet = Boolean(
      cachedMarginsWindowW < 1040
      && typeof document !== "undefined"
      && typeof requestAnimationFrame === "function"
      && (isFullMobileSheetAspect || document.body?.classList?.contains("has-mobile-sheet"))
    );
    const runSkyAspectSync = () => {
      if (isTwoBodyAspect) {
        const deferSkyDemo = typeof onStartSkyDemo === "function";
        if ((isGlobalAspect || hit.kind === "global_aspect") && typeof onGlobalAspectClick === "function") {
          onGlobalAspectClick(hit, { skipSkyDemo: deferSkyDemo });
        } else if (typeof onTransitClick === "function") {
          onTransitClick(hit, { skipSkyDemo: deferSkyDemo });
        }
      }
      const validIds = (entityIds || []).filter((x) => x != null);
      inFocusTransition = true;
      try {
        if (validIds.length && typeof onAstroEntityClick === "function") {
          onAstroEntityClick({
            entityIds: validIds,
            primaryEntityId: primaryEntityId ?? validIds[0],
            expand: false,
          });
        } else if (typeof onClearAstroSelection === "function") {
          onClearAstroSelection();
        }
      } finally {
        inFocusTransition = false;
      }
      if (!skipSkyDemo && typeof onStartSkyDemo === "function") {
        const demoReq = hit?.kind === "natal_retrograde"
          ? {
              kind: "retrograde",
              planetName: hit.transitBodyName || hit.transitPlanet || "Jupiter",
            }
          : { kind: "transit_aspect", hit };
        onStartSkyDemo(demoReq);
      }
    };

    if (!deferForFullSheet && isTwoBodyAspect) {
      const deferSkyDemo = typeof onStartSkyDemo === "function";
      if ((isGlobalAspect || hit.kind === "global_aspect") && typeof onGlobalAspectClick === "function") {
        onGlobalAspectClick(hit, { skipSkyDemo: deferSkyDemo });
      } else if (typeof onTransitClick === "function") {
        onTransitClick(hit, { skipSkyDemo: deferSkyDemo });
      }
    }

    activeReadingContext = nextCtx;
    if (canUseInlineLeft() && !document.body.classList.contains("is-mobile-broadsheet")) {
      leftExpanded = true;
      applyColumnWidths();
    }
    renderReadingInsert();
    onReadingContextActivated?.({ kind: "natal_aspect", itemKey: nextKey, label: hit?.headline || hit?.title || "Aspect" });
    if (!isElementParkedHiddenOnMobile(miniNatalStampEl)) {
      renderNatalFolio();
    }
    if (cachedMarginsWindowW >= 1040 && !document.body.classList.contains("is-mobile-broadsheet")) {
      leftMarginEl?.querySelector(".st-scroll")?.scrollTo({ top: 0, behavior: "smooth" });
    }

    if (deferForFullSheet) {
      requestAnimationFrame(() => {
        setTimeout(() => {
          if (activeReadingContext && makeReadingContextKey(activeReadingContext, { isGlobalAspect: effectiveGlobal }) === nextKey) {
            runSkyAspectSync();
          }
        }, 16);
      });
    } else {
      const validIds = (entityIds || []).filter((x) => x != null);
      inFocusTransition = true;
      try {
        if (validIds.length && typeof onAstroEntityClick === "function") {
          onAstroEntityClick({
            entityIds: validIds,
            primaryEntityId: primaryEntityId ?? validIds[0],
            expand: false,
          });
        } else if (typeof onClearAstroSelection === "function") {
          onClearAstroSelection();
        }
      } finally {
        inFocusTransition = false;
      }
      // Automatically project the live 3D Aspect Beam or Retrograde S-Loop onto the sky map (skipped behind opaque Standalone Wheel View!)
      if (!skipSkyDemo && typeof onStartSkyDemo === "function") {
        const demoReq = hit?.kind === "natal_retrograde"
          ? {
              kind: "retrograde",
              planetName: hit.transitBodyName || hit.transitPlanet || "Jupiter",
            }
          : { kind: "transit_aspect", hit };
        onStartSkyDemo(demoReq);
      }
    }
  }

  function showRetrogradeReading(planetName = null) {
    const nextCtx = { kind: "retrograde_guide", planetName };
    const nextKey = makeReadingContextKey(nextCtx);
    if (activeReadingContext && makeReadingContextKey(activeReadingContext) === nextKey) {
      onCollapseFocusedReading?.();
      return false;
    }
    activeReadingContext = nextCtx;
    if (canUseInlineLeft() && !document.body.classList.contains("is-mobile-broadsheet")) {
      leftExpanded = true;
      applyColumnWidths();
    }
    renderReadingInsert();
    renderNatalFolio();
    onReadingContextActivated?.({ kind: "retrograde_guide", itemKey: nextKey, label: planetName ? `${planetName} Retrograde` : "Retrogrades" });
    if (cachedMarginsWindowW >= 1040 && !document.body.classList.contains("is-mobile-broadsheet")) {
      leftMarginEl?.querySelector(".st-scroll")?.scrollTo({ top: 0, behavior: "smooth" });
    }
    return true;
  }

  function computeBirthStampDisplay() {
    if (currentIsSampleBirth) {
      return "Sample Chart \u00b7 Enter Birthdate";
    }
    const base = formatBirthStamp(currentBirthDateStr, currentBirthLocationLabel);
    const noonSuffix = currentNatalChart?.timeUnknown ? " \u00b7 Noon Chart" : "";
    return currentBirthFirstName
      ? `${currentBirthFirstName} \u00b7 ${base}${noonSuffix}`
      : `${base}${noonSuffix}`;
  }

  function renderNatalFolio() {
    if (!currentNatalChart) return;

    if (miniNatalStampEl) {
      miniNatalStampEl.textContent = computeBirthStampDisplay();
    }

    // Foundational subtitle pill at top of #st-natal-plate: unmistakably separates
    // Fixed Birth Chart (Gold) from Tonight's Live Sky (Cyan).
    const natalPlateEl = miniNatalTriadEl?.closest("#st-natal-plate")
      || miniNatalStampEl?.closest("#st-natal-plate")
      || (typeof document !== "undefined" ? document.getElementById("st-natal-plate") : null);
    if (natalPlateEl) {
      let foundPill = natalPlateEl.querySelector("#st-natal-foundation-pill");
      if (!foundPill) {
        foundPill = document.createElement("div");
        foundPill.id = "st-natal-foundation-pill";
        foundPill.className = "natal-foundation-pill";
        const headEl = natalPlateEl.querySelector(".tarot-plate-head");
        if (headEl && headEl.parentElement === natalPlateEl) {
          headEl.insertAdjacentElement("afterend", foundPill);
        } else {
          natalPlateEl.prepend(foundPill);
        }
      }
      const birthBaseStamp = formatBirthStamp(currentBirthDateStr, currentBirthLocationLabel);
      const noonTag = currentNatalChart?.timeUnknown ? " \u00b7 Noon Chart" : "";
      const firstPrefix = currentBirthFirstName ? `${currentBirthFirstName} \u00b7 ` : "";
      const mainLine = currentIsSampleBirth
        ? "&#x25C6; SAMPLE CHART &middot; CAST YOUR BIRTH SKY"
        : `&#x25C6; YOUR FIXED BIRTH CHART &middot; ${escHtml(firstPrefix)}${escHtml(birthBaseStamp)}${escHtml(noonTag)}`;
      foundPill.innerHTML = `
        <div class="natal-foundation-main">${mainLine}</div>
        <div class="natal-foundation-note">Gold markers show birth positions &middot; <span class="natal-foundation-cyan">&#x25CE; Cyan = Today&#x2019;s Sky</span></div>
      `;

      // Engraved Natal Wheel Launcher directly inside the Chart panel (1-click dedicated Wheel View!)
      let wheelLauncher = natalPlateEl.querySelector("#st-natal-wheel-launcher");
      if (!wheelLauncher) {
        wheelLauncher = document.createElement("div");
        wheelLauncher.id = "st-natal-wheel-launcher";
        wheelLauncher.className = "natal-wheel-launcher";
        foundPill.insertAdjacentElement("afterend", wheelLauncher);
      }
      const wState = typeof getWheelState === "function" ? getWheelState() : null;
      const isWheelViewActive = Boolean(wState?.isWheelView);
      const wheelSub = currentNatalChart?.timeUnknown
        ? "0\u00b0 Aries Anchor \u00b7 Aspects"
        : "Radix \u00b7 Bi-Wheel \u00b7 12 Houses";
      wheelLauncher.innerHTML = `
        <div class="natal-wheel-launcher-meta">
          <span class="natal-wheel-launcher-glyph" aria-hidden="true">${svgUiGlyph("wheel", { size: 21 })}</span>
          <div class="natal-wheel-launcher-copy">
            <span class="natal-wheel-launcher-title">Natal Wheel</span>
            <span class="natal-wheel-launcher-sub">${escHtml(wheelSub)}</span>
          </div>
        </div>
        <div class="natal-wheel-launcher-actions">
          <button type="button" class="natal-wheel-launch-btn${isWheelViewActive ? " is-active" : ""}" data-natal-wheel-action="view" aria-pressed="${isWheelViewActive ? "true" : "false"}" title="${isWheelViewActive ? "Return to Sky view" : "Open dedicated engraved Natal Wheel view"}">${isWheelViewActive ? "Close Wheel" : "Open Wheel"}</button>
        </div>
      `;
      wheelLauncher.querySelector('[data-natal-wheel-action="view"]')?.addEventListener("click", (e) => {
        e.stopPropagation();
        onOpenWheelView?.();
      });
    }

    const allAngles = resolveAllNatalAngles(currentNatalChart, currentCatalogs);
    const primaryAngles = allAngles.filter((a) => a.primary); // Sun, Moon, Ascendant, Midheaven
    const allPlanets = resolveNatalPlanetsAndNodes(currentNatalChart, currentCatalogs);
    const anyRx = allPlanets.some((p) => p.isRetrograde)
      || (currentDailyBrief?.highlights || []).some((h) => h.kind === "natal_retrograde");

    // Determine exact natal highlight scope via shared Domain-Separation helper:
    // - NEVER highlight Natal points for overhead `global_aspect` or `isLive: true` placements
    // - NEVER highlight Natal actor for live `isTransit` aspects
    // - Reserve `aria-expanded` strictly for direct placement collapse toggle (`aria-pressed` for linked highlights)
    const compassActive = typeof isCompassMeasureActive === "function" && Boolean(isCompassMeasureActive());
    const compassSel = typeof getCompassSelection === "function" ? getCompassSelection() : null;
    if (natalPlanetsHintEl) {
      natalPlanetsHintEl.textContent = compassActive
        ? (currentMode === "birth"
            ? "Compass active \u00b7 select any Natal placement to measure aspects across your Birth Sky"
            : "Compass active \u00b7 select any Natal placement to measure against Tonight\u2019s Sky or another natal point")
        : "Where each planet stood at birth \u00b7 select any to explore";
    }
    if (miniNatalTriadEl) {
      miniNatalTriadEl.textContent = "";
      for (const item of primaryAngles) {
        const conId = item.sign?.entityIndex ?? null;
        const canonBodyName = normalizeCanonicalBodyName(item.bodyName) || item.bodyName;
        const natalSrcKey = normalizeCanonicalTargetId(canonBodyName, "natal") || `natal:${canonBodyName}`;
        const isCompA = matchesCompassSlotPoint(compassSel?.pointA, canonBodyName, { isNatal: true });
        const isCompB = matchesCompassSlotPoint(compassSel?.pointB, canonBodyName, { isNatal: true });
        const { isLit, isDirectPlacement, isLinkedHighlight } = computeNatalHighlightState(
          activeReadingContext,
          canonBodyName
        );
        const degShort = formatShortDeg(item.sign?.degInSign, item.sign?.degFormatted);
        const angleDisplayName = NATAL_ANGLE_DISPLAY_NAMES[canonBodyName] || canonBodyName;

        const btn = document.createElement("button");
        btn.type = "button";
        btn.dataset.natalTarget = natalSrcKey;
        btn.className = `natal-triad-row natal-triad-row--labeled${isLit ? " is-active" : ""}${isCompA ? " is-compass-a" : ""}${isCompB ? " is-compass-b" : ""}`;
        btn.setAttribute("aria-expanded", String(isDirectPlacement));
        if (isLinkedHighlight) btn.setAttribute("aria-pressed", "true");
        btn.title = compassActive
          ? `Measure Natal ${angleDisplayName} (${item.sign.name} ${item.sign.degFormatted}) with Brass Compass`
          : `Natal ${angleDisplayName} \u00b7 ${item.role} (${item.shortRole}): ${item.sign.name} ${item.sign.degFormatted}`;

        const bodySvg = canonBodyName === "Sun"
          ? svgRadiantSun({ size: 28, glowing: true })
          : (canonBodyName === "Moon"
              ? svgLuminousMoon({ size: 28, glowing: true })
              : svgBodyGlyph(canonBodyName, { size: 25 }));
        const zodSvg = svgZodiacGlyph(item.sign.name, { size: 19 });
        const compassBadge = isCompA
          ? `<span class="ephem-compass-badge">A</span>`
          : (isCompB ? `<span class="ephem-compass-badge">B</span>` : "");

        btn.innerHTML = `
          <span class="natal-triad-icon">${bodySvg}</span>
          <span class="natal-triad-role"><span class="natal-triad-angle-name">${escHtml(angleDisplayName)}</span><span class="natal-triad-angle-sep" aria-hidden="true"> &middot; </span><span class="natal-triad-angle-sub">${escHtml(item.role)}</span>${compassBadge}</span>
          <span class="natal-triad-sign">${zodSvg}<span>${escHtml(item.sign.name)}</span></span>
          <span class="natal-triad-deg">${escHtml(degShort)}</span>
        `;

        btn.addEventListener("click", () => {
          if (typeof isCompassMeasureActive === "function" && isCompassMeasureActive()) {
            const resolvedLon = resolvePlacementLonDeg(item.sign.name, item.sign.degFormatted, item.sign.eclLonDeg);
            onCompassPickNatal?.({
              sourceKey: natalSrcKey,
              bodyName: canonBodyName,
              title: canonBodyName === "Ascendant" ? "Rising" : canonBodyName,
              signName: item.sign.name,
              degFormatted: item.sign.degFormatted || degShort,
              eclLonDeg: resolvedLon,
              constellationEntityIndex: conId,
            });
            return;
          }
          // In Tonight's Sky mode, focus the warm amber-gold natal medallion + tropical degree sweep
          // without highlighting a precessed constellation with a different name!
          const focusIds = currentMode === "birth" && item.planetEntityId != null ? [item.planetEntityId] : [];
          focusNatalPlacement({
            bodyName: canonBodyName,
            signName: item.sign.name,
            degFormatted: item.sign.degFormatted,
            eclLonDeg: item.sign.eclLonDeg,
            houseNum: item.houseNum,
            isRetrograde: false,
            entityIds: focusIds,
            primaryEntityId: focusIds[0] ?? null,
          });
        });
        miniNatalTriadEl.appendChild(btn);
      }
    }

    // B) Compact Bespoke SVG Planetary & Node Medallion Grid (resting state)
    if (natalPlanetsDividerEl) {
      natalPlanetsDividerEl.hidden = natalExpanded;
    }
    if (natalPlanetsHintEl) {
      natalPlanetsHintEl.hidden = natalExpanded;
    }
    if (miniNatalPlanetsEl) {
      miniNatalPlanetsEl.textContent = "";
      miniNatalPlanetsEl.hidden = natalExpanded;
      if (!natalExpanded) {
        for (const p of allPlanets) {
          const canonBodyName = normalizeCanonicalBodyName(p.bodyName) || p.bodyName;
          const isNode = canonBodyName === "North Node" || canonBodyName === "South Node";
          const showRxBadge = isNode ? p.isRetrograde === true : Boolean(p.isRetrograde);
          const { isLit, isDirectPlacement, isLinkedHighlight } = computeNatalHighlightState(
            activeReadingContext,
            canonBodyName
          );

          const natalSrcKey = normalizeCanonicalTargetId(canonBodyName, "natal") || `natal:${canonBodyName}`;
          const isCompA = matchesCompassSlotPoint(compassSel?.pointA, canonBodyName, { isNatal: true });
          const isCompB = matchesCompassSlotPoint(compassSel?.pointB, canonBodyName, { isNatal: true });
          const compassBadge = isCompA
            ? `<span class="ephem-compass-badge">A</span>`
            : (isCompB ? `<span class="ephem-compass-badge">B</span>` : "");

          const btn = document.createElement("button");
          btn.type = "button";
          btn.dataset.natalTarget = natalSrcKey;
          btn.className = `natal-planet-cell${isLit ? " is-active" : ""}${showRxBadge ? " is-rx" : ""}${isCompA ? " is-compass-a" : ""}${isCompB ? " is-compass-b" : ""}`;
          btn.setAttribute("aria-expanded", String(isDirectPlacement));
          if (isLinkedHighlight) btn.setAttribute("aria-pressed", "true");
          btn.title = compassActive
            ? `Measure Natal ${p.title} (${p.signName} ${p.degFormatted}) with Brass Compass`
            : `${p.title} in ${p.signName} \u00b7 ${p.shortRole}${showRxBadge ? " \u00b7 Retrograde" : ""}`;

          const pSvg = svgBodyGlyph(canonBodyName, { size: 23, isRetrograde: showRxBadge });
          const zSvg = svgZodiacGlyph(p.signName, { size: 18 });

          btn.innerHTML = `
            <span class="natal-planet-body">${pSvg}${compassBadge}</span>
            <span class="natal-planet-sign">${zSvg}<span class="natal-planet-code">${escHtml(p.iauCode.toUpperCase())}</span></span>
          `;

          btn.addEventListener("click", () => {
            if (typeof isCompassMeasureActive === "function" && isCompassMeasureActive()) {
              onCompassPickNatal?.({
                sourceKey: natalSrcKey,
                bodyName: canonBodyName,
                title: p.title,
                signName: p.signName,
                degFormatted: p.degFormatted || p.degShort,
                eclLonDeg: p.eclLonDeg,
                constellationEntityIndex: p.constellationEntityIndex,
              });
              return;
            }
            const focusIds = currentMode === "birth" && p.entityIndex != null ? [p.entityIndex] : [];
            focusNatalPlacement({
              bodyName: canonBodyName,
              signName: p.signName,
              degFormatted: p.degFormatted,
              eclLonDeg: p.eclLonDeg,
              houseNum: p.houseNum,
              isRetrograde: showRxBadge,
              entityIds: focusIds,
              primaryEntityId: focusIds[0] ?? null,
            });
          });
          miniNatalPlanetsEl.appendChild(btn);
        }
      }
    }

    // C) Inline Full Natal Reading Sections (shown when Full Reading is unfolded!)
    renderExpandedNatalSections(allAngles, allPlanets, anyRx);
    notifySheetLayoutChanged();
  }

  function renderExpandedNatalSections(allAngles, allPlanets, anyRx) {
    if (!currentNatalChart) return;

    // 1. Elemental Balance
    if (natalElementsEl) {
      const elem = describeElementBalance(currentNatalChart);
      const total = Math.max(1, Object.values(elem.counts).reduce((a, b) => a + b, 0));
      natalElementsEl.innerHTML = `
        <div class="st-subhead">
          <span>${escHtml(UI_LEXICON.reading.sectionElements)}</span>
          <span class="tarot-plate-kicker">${escHtml(elem.dominant)}</span>
        </div>
        <div class="elem-tally-grid">
          ${["Fire", "Earth", "Air", "Water"].map((k) => {
            const cnt = elem.counts[k] || 0;
            const pct = Math.round((cnt / total) * 100);
            return `
              <div class="elem-tally-item">
                <div class="elem-tally-row"><span>${k}</span><span>${cnt}</span></div>
                <div class="elem-bar-track"><span class="elem-bar-fill elem-bar-fill--${k.toLowerCase()}" style="width:${pct}%"></span></div>
              </div>
            `;
          }).join("")}
        </div>
        <p class="natal-elem-summary">${escHtml(elem.summary)}</p>
      `;
    }

    // 2. Categorized Full Placements (Remaining Angles, Personal Planets, Outer Spheres & Nodes)
    if (natalFullPlacementsEl) {
      natalFullPlacementsEl.textContent = "";

      const extraAngles = allAngles.filter((a) => !a.primary); // Descendant, Imum Coeli
      const personal = allPlanets.filter((p) => p.group === "personal");
      const socialOuter = allPlanets.filter((p) => p.group === "social" || p.group === "outer" || p.group === "nodes");

      const buildGroup = (headingText, rows) => {
        if (!rows.length) return;
        const head = document.createElement("div");
        head.className = "st-subhead st-subhead--mt";
        head.innerHTML = `<span>${escHtml(headingText)}</span>`;
        natalFullPlacementsEl.appendChild(head);

        const list = document.createElement("div");
        list.className = "natal-detail-list";

        for (const r of rows) {
          const canonBodyName = normalizeCanonicalBodyName(r.bodyName) || r.bodyName;
          const { isLit, isDirectPlacement, isLinkedHighlight } = computeNatalHighlightState(activeReadingContext, canonBodyName);
          const natalSrcKey = normalizeCanonicalTargetId(canonBodyName, "natal") || `natal:${canonBodyName}`;
          const compSelExp = typeof getCompassSelection === "function" ? getCompassSelection() : null;
          const isCompA = matchesCompassSlotPoint(compSelExp?.pointA, canonBodyName, { isNatal: true });
          const isCompB = matchesCompassSlotPoint(compSelExp?.pointB, canonBodyName, { isNatal: true });
          const compassBadge = isCompA
            ? `<span class="ephem-compass-badge">A</span>`
            : (isCompB ? `<span class="ephem-compass-badge">B</span>` : "");
          const houseMeta = getHouseMeaning(r.houseNum);
          const houseBadge = houseMeta ? `House ${houseMeta.numeral}` : "";

          const btn = document.createElement("button");
          btn.type = "button";
          btn.dataset.natalTarget = natalSrcKey;
          btn.className = `natal-detail-row${isLit ? " is-active" : ""}${r.isRetrograde ? " is-rx" : ""}${isCompA ? " is-compass-a" : ""}${isCompB ? " is-compass-b" : ""}`;
          btn.setAttribute("aria-expanded", String(isDirectPlacement));
          if (isLinkedHighlight) btn.setAttribute("aria-pressed", "true");

          const bSvg = svgBodyGlyph(canonBodyName, { size: 18, isRetrograde: r.isRetrograde });
          const zSvg = svgZodiacGlyph(r.signName, { size: 15 });

          btn.innerHTML = `
            <span class="natal-detail-glyph">${bSvg}</span>
            <span class="natal-detail-main">
              <span class="natal-detail-top">
                <span class="natal-detail-name">${escHtml(r.title)}${compassBadge}</span>
                <span class="natal-detail-pos">${zSvg} ${escHtml(r.signName)} ${escHtml(r.degFormatted)}</span>
              </span>
              <span class="natal-detail-sub">
                <span>${escHtml(r.shortRole)}</span>
                <span>${escHtml([houseBadge, r.isRetrograde ? "Retrograde" : ""].filter(Boolean).join(" \u00b7 "))}</span>
              </span>
            </span>
          `;

          btn.addEventListener("click", () => {
            if (typeof isCompassMeasureActive === "function" && isCompassMeasureActive()) {
              onCompassPickNatal?.({
                sourceKey: natalSrcKey,
                bodyName: canonBodyName,
                title: r.title,
                signName: r.signName,
                degFormatted: r.degFormatted,
                eclLonDeg: r.eclLonDeg,
                constellationEntityIndex: r.constellationEntityIndex ?? r.primaryId ?? null,
              });
              return;
            }
            const birthBodyId = canonBodyName ? (ENTITY_SLOTS.PLANET_IDS[canonBodyName] ?? null) : null;
            const focusIds = currentMode === "birth" && birthBodyId != null ? [birthBodyId] : [];
            focusNatalPlacement({
              bodyName: canonBodyName,
              signName: r.signName,
              degFormatted: r.degFormatted,
              eclLonDeg: r.eclLonDeg,
              houseNum: r.houseNum,
              isRetrograde: r.isRetrograde,
              entityIds: focusIds,
              primaryEntityId: focusIds[0] ?? null,
            });
          });
          list.appendChild(btn);
        }

        natalFullPlacementsEl.appendChild(list);
      };

      if (extraAngles.length) {
        buildGroup("WESTERN HORIZON & ROOTS", extraAngles.map((a) => ({
          bodyName: normalizeCanonicalBodyName(a.bodyName) || a.bodyName,
          title: getBodyMeaning(a.bodyName)?.title || a.bodyName,
          shortRole: a.shortRole,
          signName: a.sign.name,
          degFormatted: a.sign.degFormatted,
          eclLonDeg: a.sign.eclLonDeg,
          houseNum: a.houseNum,
          isRetrograde: false,
          ids: [a.sign.entityIndex].filter((x) => x != null),
          primaryId: a.sign.entityIndex,
        })));
      }

      buildGroup(UI_LEXICON.reading.sectionPersonal, personal.map((p) => ({
        ...p,
        ids: currentMode === "birth"
          ? [p.constellationEntityIndex, p.entityIndex].filter((x) => x != null)
          : [p.constellationEntityIndex].filter((x) => x != null),
        primaryId: p.constellationEntityIndex ?? p.entityIndex,
      })));

      buildGroup(UI_LEXICON.reading.sectionSocialOuter, socialOuter.map((p) => ({
        ...p,
        ids: currentMode === "birth"
          ? [p.constellationEntityIndex, p.entityIndex].filter((x) => x != null)
          : [p.constellationEntityIndex].filter((x) => x != null),
        primaryId: p.constellationEntityIndex ?? p.entityIndex,
      })));
    }

    // 2.5. Today's Celestial Climate Synthesis Card (powered by Deterministic Readings Engine!)
    if (dailyClimateEl) {
      if (currentMode !== "birth" && currentDailyBrief) {
        const mhClimate = getMultiHorizonReading({ mode: "personal", horizon: currentReadingHorizon });
        const synth = buildDailySkySynthesis(currentDailyBrief, currentSkyState, currentNatalChart);
        const climateHeadline = mhClimate?.headline || synth.headline;
        const climateSummary = mhClimate?.overview || synth.summary;
        const climateTags = [];
        if (!currentNatalChart.timeUnknown && mhClimate?.sect?.label) {
          climateTags.push(mhClimate.sect.label);
        }
        if (!currentNatalChart.timeUnknown && mhClimate?.profection?.available && mhClimate.profection.yearLord) {
          climateTags.push(`Year Lord: ${mhClimate.profection.yearLord}`);
        }
        const horizonLabel = READING_HORIZONS[currentReadingHorizon]?.shortLabel || "24h";
        dailyClimateEl.hidden = false;
        dailyClimateEl.innerHTML = `
          <div class="st-subhead">
            <span>TODAY&#x2019;S CELESTIAL CLIMATE</span>
            <span>${escHtml(horizonLabel)}</span>
          </div>
          <p class="daily-climate-headline">${escHtml(climateHeadline)}</p>
          <p class="daily-climate-summary">${escHtml(climateSummary)}</p>
          ${climateTags.length ? `<p class="daily-climate-formula">${escHtml(climateTags.join(" · "))}</p>` : ""}
          ${(synth.activeThemes || []).length ? `
            <div class="daily-climate-themes">
              ${synth.activeThemes.map((t) => `
                <span class="daily-climate-chip daily-climate-chip--${escHtml(t.tone || "flow")}">
                  ${svgBodyGlyph(t.bodyKey || "Sun", { size: 13 })}
                  <span>${escHtml(t.tag)}</span>
                </span>
              `).join("")}
            </div>
          ` : ""}
          ${!climateTags.length && synth.formulaCaption ? `<p class="daily-climate-formula">${escHtml(synth.formulaCaption)}</p>` : ""}
        `;
      } else {
        dailyClimateEl.hidden = true;
        dailyClimateEl.textContent = "";
      }
    }

    // 3. Plain-English Active Transits / Natal Aspects (zero raw ASCII `R` + bespoke body & aspect angle badges!)
    if (natalTransitsHeadEl) {
      natalTransitsHeadEl.textContent = currentMode === "birth"
        ? UI_LEXICON.reading.sectionAspectsBirth
        : UI_LEXICON.reading.sectionAspectsTonight;
    }

    if (natalTransitsEl) {
      natalTransitsEl.textContent = "";
      const mhChartReading = currentMode === "birth"
        ? null
        : getMultiHorizonReading({ mode: "personal", horizon: currentReadingHorizon });
      const mhChartItems = Array.isArray(mhChartReading?.items) && mhChartReading.items.length > 0
        ? mhChartReading.items.slice(0, 6)
        : null;
      const highlights = currentDailyBrief?.highlights || [];
      const fallbackAspects = (currentMode === "birth" && Array.isArray(currentNatalChart.natalAspects) && currentNatalChart.natalAspects.length > 0)
        ? currentNatalChart.natalAspects
        : highlights;

      if (mhChartItems && mhChartItems.length > 0) {
        for (const it of mhChartItems) {
          const card = document.createElement("div");
          card.className = "reading-item-card";
          const bodyKey = it.transitPlanet || (it.kind === "lunation" ? "Moon" : "Sun");
          const isRx = it.kind === "station" || /℞|Retrograde/i.test(String(it.title || ""));
          const badgeSpec = resolveCardBadgeSpec(it, { size: 27 });
          const ids = Array.isArray(it.entityIds) && it.entityIds.length
            ? it.entityIds.filter((x) => x != null)
            : [it.transitEntityId, it.natalConEntityId].filter((x) => x != null);
          const expandable = isExpandableReadingItem(it);
          const itemKey = getItemReadingKey(it);
          const isLit = Boolean(expandable && itemKey && getActiveReadingKey() === itemKey);
          const bSvg = svgBodyGlyph(bodyKey, { size: 22, isRetrograde: isRx });
          const angleSvg = badgeSpec.svgHtml;
          const titleText = it.title || it.headline || "Active Transit";
          const detailText = [it.subtitle, it.summary].filter(Boolean).join(" — ");
          const toneClass = badgeSpec.toneClass;

          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = `st-transit-row st-transit-row--${toneClass}${isLit ? " is-active" : ""}`;
          if (expandable) btn.setAttribute("aria-expanded", String(isLit));
          btn.innerHTML = `
            <span class="st-transit-badges" aria-hidden="true">${bSvg}${angleSvg}</span>
            <span class="st-transit-copy">
              <span class="st-transit-title">${escHtml(titleText)}</span>
              <span class="st-transit-detail">${escHtml(detailText)}</span>
            </span>
            ${expandable ? `<span class="st-row-chev" aria-hidden="true">&#x25BE;</span>` : ""}
          `;
          btn.addEventListener("click", () => {
            const action = resolveReadingRowAction(it);
            if (action?.type === "retrograde") {
              if (showRetrogradeReading(action.planet) && typeof onStartSkyDemo === "function") {
                onStartSkyDemo({ kind: "retrograde", planetName: action.planet });
              }
            } else if (action?.type === "aspect") {
              focusNatalAspect(it, ids, it.transitEntityId ?? it.natalConEntityId ?? ids[0], { isGlobalAspect: action.isGlobalAspect });
            } else if (ids.length && typeof onSymbolClick === "function") {
              onSymbolClick({ key: bodyKey, label: bodyKey, entityIndex: ids[0] }, { toggleMulti: false });
            }
          });
          const whyEl = buildWhyDetailsEl(it);
          appendCardRowWithWhy(card, btn, whyEl);
          natalTransitsEl.appendChild(card);
        }
      } else if (fallbackAspects.length === 0) {
        const p = document.createElement("p");
        p.className = "st-empty-note";
        p.textContent = currentMode === "birth"
          ? UI_LEXICON.reading.quietBirthAspects
          : UI_LEXICON.reading.quietTonightTransits;
        natalTransitsEl.appendChild(p);
      } else {
        for (let i = 0; i < Math.min(5, fallbackAspects.length); i++) {
          const h = fallbackAspects[i];
          const transparent = buildTransparentTransitReading(h, currentNatalChart, currentSkyState, currentCatalogs);
          const explained = describeNatalAspect(h);
          const bodyKey = h.transitBodyName || h.transitPlanet || h.bodyA || "Sun";
          const isRx = Boolean(h.isRetrograde || h.kind === "natal_retrograde");
          const badgeKey = h.kind === "natal_retrograde" ? "Retrograde" : (h.aspectName || "Conjunction");
          const ids = [h.transitEntityId, h.natalConEntityId].filter((x) => x != null);
          const itemKey = getItemReadingKey(h);
          const isLit = Boolean(itemKey && getActiveReadingKey() === itemKey);
          const bSvg = svgBodyGlyph(bodyKey, { size: 22, isRetrograde: isRx });
          const angleSvg = svgAspectAngleBadge(badgeKey, { size: 27 });
          const titleText = h.headline || transparent.headline || explained.headline || h.title;
          const detailText = transparent.plainTheme || explained.plainExplanation || h.detail;

          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = `st-transit-row st-transit-row--${h.tone || "flow"}${isLit ? " is-active" : ""}`;
          btn.setAttribute("aria-expanded", String(isLit));
          btn.innerHTML = `
            <span class="st-transit-badges" aria-hidden="true">${bSvg}${angleSvg}</span>
            <span class="st-transit-copy">
              <span class="st-transit-title">${escHtml(titleText)}</span>
              <span class="st-transit-detail">${escHtml(detailText)}</span>
            </span>
            <span class="st-row-chev" aria-hidden="true">&#x25BE;</span>
          `;
          btn.addEventListener("click", () => {
            focusNatalAspect(h, ids, h.transitEntityId ?? h.natalConEntityId ?? ids[0]);
          });
          natalTransitsEl.appendChild(btn);
        }
      }
    }

    // 4. Plain Retrograde Footnote
    if (natalRxFootnoteEl) {
      natalRxFootnoteEl.hidden = !anyRx;
      if (anyRx) {
        natalRxFootnoteEl.innerHTML = `
          <span class="natal-rx-icon">${svgBodyGlyph("Retrograde", { size: 16 })}</span>
          <span>${escHtml(RETROGRADE_GUIDE.shortNote)}</span>
        `;
      }
    }

    // 5. The Twelve Whole-Sign Houses (Strict Noon-Chart Honesty: never fabricate houses when timeUnknown)
    if (natalHousesEl) {
      natalHousesEl.textContent = "";
      if (currentNatalChart.timeUnknown || !currentNatalChart.risingSign) {
        const note = document.createElement("p");
        note.className = "natal-elem-summary";
        note.textContent = "Birth time unknown (Noon Chart) \u2014 Ascendant and Whole-Sign Houses require a known birth time.";
        natalHousesEl.appendChild(note);
      } else {
        const risingIdx = Number.isInteger(currentNatalChart.risingSign?.index)
          ? currentNatalChart.risingSign.index
          : ZODIAC_SIGNS.findIndex((z) => z.name === currentNatalChart.risingSign?.name);
        if (risingIdx >= 0) {
          const housesData = Array.isArray(currentNatalChart.houses) && currentNatalChart.houses.length === 12
            ? currentNatalChart.houses
            : Array.from({ length: 12 }, (_, idx) => ({
                number: idx + 1,
                sign: ZODIAC_SIGNS[(risingIdx + idx) % 12].name,
              }));

          for (const h of housesData) {
            const num = h.number ?? h.house ?? 1;
            const meta = HOUSE_MEANINGS[num];
            if (!meta) continue;
            const signName = h.sign || h.signName || ZODIAC_SIGNS[(risingIdx + num - 1) % 12].name;
            const row = document.createElement("div");
            row.className = "natal-house-row";
            row.innerHTML = `
              <div class="natal-house-top">
                <span class="natal-house-num">${escHtml(meta.numeral)}</span>
                <span class="natal-house-sphere">${escHtml(meta.sphere)}</span>
                <span class="natal-house-sign">${svgZodiacGlyph(signName, { size: 14 })} ${escHtml(signName)}</span>
              </div>
              <p class="natal-house-meaning">${escHtml(meta.plainMeaning)}</p>
            `;
            natalHousesEl.appendChild(row);
          }
        }
      }
    }
  }

  function renderZoomNatalMirror() {
    if (!zoomNatalMirrorEl || !currentNatalChart) return;
    const allAngles = resolveAllNatalAngles(currentNatalChart, currentCatalogs);
    const allPlanets = resolveNatalPlanetsAndNodes(currentNatalChart, currentCatalogs);
    const elem = describeElementBalance(currentNatalChart);
    const natalPts = getNatalWheelPoints();
    const ascLonDeg = toFiniteNumberOrNull(
      natalPts.find((p) => p.bodyKey === "Ascendant")?.lonDeg
      ?? currentNatalChart?.risingSign?.eclLonDeg
      ?? currentNatalChart?.ascendant?.eclLonDeg
    );
    const sunPt = natalPts.find((p) => p.bodyKey === "Sun" || p.name === "Sun" || p.bodyName === "Sun")
      || allAngles.find((a) => a.bodyName === "Sun")
      || null;
    const sunLonDeg = toFiniteNumberOrNull(
      sunPt?.lonDeg ?? sunPt?.eclLonDeg ?? currentNatalChart?.sun?.eclLonDeg ?? ascLonDeg
    );
    const zoomWheelSvg = sunLonDeg !== null
      ? svgAspectGeometryWheel({
          transitBody: "Sun",
          transitLonDeg: sunLonDeg,
          transitSign: sunPt?.sign?.name || sunPt?.signName || allAngles.find((a) => a.bodyName === "Sun")?.sign?.name || "",
          natalLonDeg: null,
          isRetrograde: false,
          isLive: false,
          isNatal: true,
          kind: "natal",
          liveTransitSync: false,
          allNatalPoints: natalPts,
          ascLonDeg,
          size: 224,
        })
      : "";

    zoomNatalMirrorEl.innerHTML = `
      <p class="zoom-subtitle">${escHtml(formatBirthStamp(currentBirthDateStr, currentBirthLocationLabel))}</p>
      ${zoomWheelSvg ? `<div class="reading-wheel-wrap zoom-natal-wheel-wrap">${zoomWheelSvg}</div>` : ""}
      <p class="natal-elem-summary">${escHtml(elem.summary)}</p>
      <div class="zoom-natal-grid">
        ${allAngles.map((a) => `
          <div class="zoom-natal-card">
            ${svgBodyGlyph(a.bodyName, { size: 22, glowing: a.bodyName === "Sun" || a.bodyName === "Moon" })}
            <div>
              <div class="natal-detail-name">${escHtml(getBodyMeaning(a.bodyName)?.title || a.bodyName)} \u00b7 ${escHtml(a.sign.name)} ${escHtml(a.sign.degFormatted)}</div>
              <div class="natal-detail-sub">${escHtml(a.shortRole)}</div>
            </div>
          </div>
        `).join("")}
        ${allPlanets.map((p) => `
          <div class="zoom-natal-card">
            ${svgBodyGlyph(p.bodyName, { size: 20, isRetrograde: p.isRetrograde })}
            <div>
              <div class="natal-detail-name">${escHtml(p.title)} \u00b7 ${escHtml(p.signName)} ${escHtml(p.degFormatted)}</div>
              <div class="natal-detail-sub">${escHtml(p.shortRole)}${p.isRetrograde ? " \u00b7 Retrograde" : ""}</div>
            </div>
          </div>
        `).join("")}
      </div>
    `;
  }

  function resolveZodiacFromLon(lonDeg) {
    return resolveZodiacFromLonPure(lonDeg);
  }

  function formatConsistentMoonPhase(moonBody) {
    if (!moonBody) return currentMode === "birth" ? "Natal Sky" : "Live Sky";
    const pct = toFiniteNumberOrNull(moonBody.phasePct);
    const frac = toFiniteNumberOrNull(moonBody.phaseFrac);
    const effFrac = frac !== null ? frac : (pct !== null ? pct / 100.0 : null);
    const waxing = (moonBody.phaseWaxing ?? moonBody.waxing) !== false;
    if (effFrac === null) return moonBody.phaseName || "Live Sky";
    const phaseLabel = classifyLunarPhase(effFrac, waxing);
    const pctRounded = Math.round(pct !== null ? pct : effFrac * 100.0);
    return phaseLabel ? `${phaseLabel} ${pctRounded}%` : (moonBody.phaseName || "Live Sky");
  }

  // -------------------------------------------------------------------------
  // 3B. Tasteful Right-Column Live Ephemeris Grid (`TONIGHT'S SKY · EPHEMERIS`)
  // -------------------------------------------------------------------------
  function renderEphemerisGrid() {
    if (!ephemerisGridEl || !currentSkyState) return;
    const planets = getAllSkyPlanetsWithPluto(currentSkyState);
    const moon = planets.find((p) => p.name === "Moon");
    const compassActive = typeof isCompassMeasureActive === "function" && Boolean(isCompassMeasureActive());

    const ephemTitleEl = document.getElementById("st-ephemeris-title");
    if (ephemTitleEl) {
      ephemTitleEl.textContent = currentMode === "birth"
        ? "BIRTH SKY \u00b7 EPHEMERIS"
        : "TODAY\u2019S SKY \u00b7 EPHEMERIS";
    }
    const ephemScopeEl = document.getElementById("st-ephemeris-scope");
    if (ephemScopeEl) {
      ephemScopeEl.textContent = compassActive
        ? (currentMode === "birth"
            ? "Compass active \u00b7 select any Birth planet, constellation, or sky point"
            : "Compass active \u00b7 select any Live planet, constellation, or Natal placement")
        : (currentMode === "birth"
            ? "Frozen sky at your exact birth minute"
            : "Live sky right now \u00b7 separate from Your Natal Chart");
    }

    if (ephemerisMetaEl) {
      ephemerisMetaEl.textContent = formatConsistentMoonPhase(moon);
    }

    // Ensure semantic color legend inside #st-ephemeris-plate (Cyan = Tonight's Live Planets vs Gold = Birth Chart)
    const activeEphemPlateEl = ephemerisPlateEl
      || ephemerisGridEl.closest("#st-ephemeris-plate")
      || ephemerisGridEl.parentElement;
    if (activeEphemPlateEl) {
      let ephemColorLegend = activeEphemPlateEl.querySelector("#st-ephemeris-color-legend");
      if (!ephemColorLegend) {
        ephemColorLegend = document.createElement("p");
        ephemColorLegend.id = "st-ephemeris-color-legend";
        ephemColorLegend.className = "st-symbol-color-legend";
        if (ephemerisBalanceEl && ephemerisBalanceEl.parentElement === activeEphemPlateEl) {
          activeEphemPlateEl.insertBefore(ephemColorLegend, ephemerisBalanceEl);
        } else {
          ephemerisGridEl.parentElement?.insertBefore(ephemColorLegend, ephemerisGridEl);
        }
      }
      renderInteractiveLayerLegend(ephemColorLegend);
      ensureSkyKeySubTabs();
      renderConstellationsPicker();
      syncSkyKeySubTabDom();

      const legendUpPip = activeEphemPlateEl.querySelector(".ephemeris-legend-note .ephem-vis-pip--up");
      if (legendUpPip) legendUpPip.classList.add("ephem-vis-pip--live-up");
    }

    // Tally sky elemental balance from live ecliptic longitudes across all planets with clear tooltips
    if (ephemerisBalanceEl) {
      const counts = { Fire: 0, Earth: 0, Air: 0, Water: 0 };
      for (const p of planets) {
        const z = p.zodiac || resolveZodiacFromLon(p.eclLonDeg);
        if (z?.element && Object.prototype.hasOwnProperty.call(counts, z.element)) {
          counts[z.element] += 1;
        }
      }
      const rxCount = planets.filter((p) => p.isRetrograde).length;
      const visCount = planets.filter((p) => p.visible && (p.name !== "Sun" || currentSkyState.showSun)).length;
      const skyPrefix = currentMode === "birth" ? "Birth sky\u2019s" : "Today\u2019s";
      const elemChipsHtml = ["Fire", "Earth", "Air", "Water"].map((el) =>
        `<span class="ephemeris-elem-chip" tabindex="0" title="${escHtml(ELEMENT_SIGNS_TOOLTIPS[el])}">${el} ${counts[el]}</span>`
      ).join(" &middot; ");
      ephemerisBalanceEl.classList.add("ephemeris-balance-line--explained");
      ephemerisBalanceEl.innerHTML = `${escHtml(skyPrefix)} ${planets.length} planets by element &mdash; ${elemChipsHtml} &middot; ${visCount}/${planets.length} above horizon &middot; ${rxCount} retrograde`;
    }

    ephemerisGridEl.textContent = "";
    const orderedNames = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"];
    const byName = new Map(planets.map((p) => [p.name, p]));

    for (const name of orderedNames) {
      const p = byName.get(name);
      if (!p) continue;
      const entIdx = p.entityIndex ?? ENTITY_SLOTS.PLANET_IDS[name];
      const isLit = entIdx != null && isLiveSkyEntityHighlighted(entIdx);
      const isVis = name === "Sun" ? Boolean(p.visible && currentSkyState.showSun) : Boolean(p.visible);
      const sunHiddenNightPlate = name === "Sun" && Boolean(p.visible) && !currentSkyState.showSun;
      const zod = resolveZodiacFromLonPure(p.eclLonDeg) || p.zodiac;
      const signName = zod?.name || "";
      const degText = zod?.degFormatted || formatDegMinInSign(zod?.degInSign);
      const altNum = toFiniteNumberOrNull(p.altDeg);
      const altStr = altNum !== null ? `${Math.round(altNum)}\u00b0` : "";

      const row = document.createElement("button");
      row.type = "button";
      row.setAttribute("role", "listitem");
      row.className = "ephem-row";
      if (entIdx != null) row.dataset.entityIndex = String(entIdx);
      if (isLit) row.classList.add("is-active");
      if (!isVis) row.classList.add("is-below");
      if (p.isRetrograde) row.classList.add("is-rx");
      row.setAttribute("aria-pressed", String(isLit));
      const visTitleText = isVis
        ? `Visible on map (alt ${altStr})`
        : (sunHiddenNightPlate
            ? "Above horizon (hidden in night-plate mode)"
            : `Below horizon (${altStr}) — not currently in view`);
      row.title = `${name} in ${signName} ${degText}${p.isRetrograde ? " (Retrograde — apparent backward drift)" : ""} — ${visTitleText}`;

      const bodyGlyph = name === "Sun"
        ? svgRadiantSun({ size: 17, glowing: true })
        : (name === "Moon"
            ? formatLunarPhaseGlyph(p).svg
                .replace('width="15" height="15"', 'width="17" height="17"')
                .replace('class="m-lunar-svg"', 'class="m-lunar-svg st-lunar-phase-svg"')
            : svgBodyGlyph(name, { size: 16, glowing: false, isRetrograde: Boolean(p.isRetrograde) }));
      const signGlyph = signName ? svgZodiacGlyph(signName, { size: 12 }) : "";
      const rxHtml = p.isRetrograde
        ? `<span class="ephem-rx-mark" title="${escHtml(RETROGRADE_PLAIN_EXPLAINER)}" aria-label="Retrograde">${svgUiGlyph("retrograde", { size: 11 })}</span>`
        : "";
      const visHtml = isVis
        ? `<span class="ephem-vis-pip ephem-vis-pip--up ephem-vis-pip--live-up" title="Visible on map (${altStr})"></span>`
        : (sunHiddenNightPlate
            ? `<span class="ephem-vis-below" title="Above horizon (hidden in night-plate mode)">${svgUiGlyph("belowHorizon", { size: 14 })}</span>`
            : `<span class="ephem-vis-below" title="Below horizon — not in view right now">${svgUiGlyph("belowHorizon", { size: 14 })}</span>`);

      const compassSel = typeof getCompassSelection === "function" ? getCompassSelection() : null;
      const skySrcKey = `sky:${name}`;
      const isCompA = matchesCompassSlotPoint(compassSel?.pointA, name, { isNatal: false, entityIndex: entIdx });
      const isCompB = matchesCompassSlotPoint(compassSel?.pointB, name, { isNatal: false, entityIndex: entIdx });
      if (isCompA) row.classList.add("is-compass-a");
      if (isCompB) row.classList.add("is-compass-b");
      const compassBadgeHtml = isCompA
        ? `<span class="ephem-compass-badge">A</span>`
        : (isCompB ? `<span class="ephem-compass-badge">B</span>` : "");

      row.innerHTML = `
        <span class="ephem-col-glyph" aria-hidden="true">${bodyGlyph}</span>
        <span class="ephem-col-name"><span>${escHtml(name)}</span>${rxHtml}${compassBadgeHtml}</span>
        <span class="ephem-col-pos"><span class="ephem-sign-glyph" aria-hidden="true">${signGlyph}</span><span class="ephem-sign-txt">${escHtml(signName.slice(0, 3))} ${escHtml(degText)}</span></span>
        <span class="ephem-col-vis">${visHtml}</span>
      `;

      row.addEventListener("click", () => {
        if (typeof isCompassMeasureActive === "function" && isCompassMeasureActive()) {
          onCompassPickBody?.({
            label: name,
            sourceKey: skySrcKey,
            entityIndex: entIdx,
            body: p,
          });
          return;
        }
        activeReadingContext = null;
        if (typeof onSymbolClick === "function") {
          onSymbolClick({ key: name, label: name, entityIndex: entIdx }, { toggleMulti: true });
        }
      });

      ephemerisGridEl.appendChild(row);
    }
  }

  // -------------------------------------------------------------------------
  // 3C. Dedicated Mobile Floating Sheet Aspects Pane (Focus Aspects Live on Sky!)
  // -------------------------------------------------------------------------
  function renderMobileAspectsPane(containerEl) {
    if (!containerEl) return;
    containerEl.textContent = "";
    if (!currentNatalChart) return;

    const aspectsOn = typeof isMyAspectsVisible === "function" ? Boolean(isMyAspectsVisible()) : false;
    const rxList = getAllSkyPlanetsWithPluto(currentSkyState).filter((p) => p.isRetrograde);
    const mhAspects = currentMode === "birth"
      ? null
      : getMultiHorizonReading({ mode: "personal", horizon: currentReadingHorizon });
    const mhItems = Array.isArray(mhAspects?.items) && mhAspects.items.length > 0
      ? mhAspects.items.slice(0, 8)
      : null;
    const highlights = currentMode === "birth"
      ? (currentNatalChart.natalAspects || []).slice(0, 8)
      : (currentDailyBrief?.highlights || []).slice(0, 8);

    const aspectsCtxNote = document.createElement("p");
    aspectsCtxNote.className = "mobile-sheet-context-note";
    aspectsCtxNote.hidden = true;
    aspectsCtxNote.textContent = currentMode === "birth"
      ? "Aspects are exact geometric angles between planets frozen in your fixed birth chart."
      : "Aspects are exact geometric angles between today\u2019s live planets and your fixed birth placements.";
    containerEl.appendChild(aspectsCtxNote);

    const headRow = document.createElement("div");
    headRow.className = "mobile-aspects-controls";
    if (typeof document !== "undefined" && document.getElementById("mobile-sheet-head-controls")) {
      headRow.hidden = true;
    }

    if (currentMode !== "birth") {
      const toggleBtn = document.createElement("button");
      toggleBtn.type = "button";
      toggleBtn.className = `tarot-demo-btn now-aspects-btn${aspectsOn ? " is-active" : ""}`;
      toggleBtn.setAttribute("aria-pressed", String(aspectsOn));
      toggleBtn.innerHTML = aspectsOn ? "<span>&#x2726; Beams On Sky</span>" : "<span>&#x2726; Show Beams</span>";
      toggleBtn.addEventListener("click", () => {
        onToggleMyAspects?.();
        renderMobileAspectsPane(containerEl);
      });
      headRow.appendChild(toggleBtn);
    }

    const rxBtn = document.createElement("button");
    rxBtn.type = "button";
    const rxActive = currentDemoState?.kind === "retrograde";
    rxBtn.className = `tarot-demo-btn tarot-demo-btn--rx now-rx-btn${rxActive ? " is-active" : ""}`;
    rxBtn.setAttribute("aria-pressed", String(rxActive));
    rxBtn.innerHTML = `<span aria-hidden="true">${svgUiGlyph("retrograde", { size: 12 })}</span><span>Retrogrades${rxList.length ? ` (${rxList.length})` : ""}</span>`;
    rxBtn.addEventListener("click", () => {
      const lead = rxList[0]?.name || "Jupiter";
      if (showRetrogradeReading(lead)) {
        onStartSkyDemo?.({ kind: "retrograde", planetName: lead });
      }
    });
    headRow.appendChild(rxBtn);
    containerEl.appendChild(headRow);

    if (mhItems && mhItems.length > 0) {
      const listEl = document.createElement("div");
      listEl.className = "st-transits-list mobile-aspects-list";
      for (const it of mhItems) {
        const card = document.createElement("div");
        card.className = "reading-item-card";
        const bodyKey = it.transitPlanet || (it.kind === "lunation" ? "Moon" : "Sun");
        const isRx = it.kind === "station" || /℞|Retrograde/i.test(String(it.title || ""));
        const badgeSpec = resolveCardBadgeSpec(it, { size: 27 });
        const ids = Array.isArray(it.entityIds) && it.entityIds.length
          ? it.entityIds.filter((x) => x != null)
          : [it.transitEntityId, it.natalConEntityId].filter((x) => x != null);
        const bSvg = svgBodyGlyph(bodyKey, { size: 22, isRetrograde: isRx });
        const angleSvg = badgeSpec.svgHtml;
        const titleText = it.title || it.headline || "Active Aspect";
        const detailText = [it.subtitle, it.summary].filter(Boolean).join(" — ");
        const toneClass = badgeSpec.toneClass;

        const expandable = isExpandableReadingItem(it);
        const itemKey = getItemReadingKey(it);
        const isLit = Boolean(expandable && itemKey && getActiveReadingKey() === itemKey);
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `st-transit-row st-transit-row--${toneClass}${isLit ? " is-active" : ""}`;
        if (expandable) btn.setAttribute("aria-expanded", String(isLit));
        btn.innerHTML = `
          <span class="st-transit-badges" aria-hidden="true">${bSvg}${angleSvg}</span>
          <span class="st-transit-copy">
            <span class="st-transit-title">${escHtml(titleText)}</span>
            <span class="st-transit-detail">${escHtml(detailText)}</span>
          </span>
          ${expandable ? `<span class="st-row-chev" aria-hidden="true">&#x25BE;</span>` : ""}
        `;
        btn.addEventListener("click", () => {
          const action = resolveReadingRowAction(it);
          if (action?.type === "retrograde") {
            if (showRetrogradeReading(action.planet) && typeof onStartSkyDemo === "function") {
              onStartSkyDemo({ kind: "retrograde", planetName: action.planet });
            }
          } else if (action?.type === "aspect") {
            focusNatalAspect(it, ids, it.transitEntityId ?? it.natalConEntityId ?? ids[0], { isGlobalAspect: action.isGlobalAspect });
          } else if (ids.length && typeof onSymbolClick === "function") {
            onSymbolClick({ key: bodyKey, label: bodyKey, entityIndex: ids[0] }, { toggleMulti: false });
          }
        });
        const whyEl = buildWhyDetailsEl(it);
        appendCardRowWithWhy(card, btn, whyEl);
        listEl.appendChild(card);
      }
      containerEl.appendChild(listEl);
      renderReadingProvenanceFoot(containerEl, mhAspects);
      notifySheetLayoutChanged();
      return;
    }

    if (highlights.length === 0) {
      const emptyP = document.createElement("p");
      emptyP.className = "now-feed-hint";
      emptyP.textContent = "No major aspects active at this hour. Scrub Time or select any planet on the sky.";
      containerEl.appendChild(emptyP);
      notifySheetLayoutChanged();
      return;
    }

    const listEl = document.createElement("div");
    listEl.className = "st-transits-list mobile-aspects-list";
    for (const h of highlights) {
      const transparent = buildTransparentTransitReading(h, currentNatalChart, currentSkyState, currentCatalogs);
      const explained = describeNatalAspect(h);
      const bodyKey = h.transitBodyName || h.transitPlanet || h.bodyA || "Sun";
      const isRx = Boolean(h.isRetrograde || h.kind === "natal_retrograde");
      const badgeKey = h.kind === "natal_retrograde" ? "Retrograde" : (h.aspectName || "Conjunction");
      const ids = [h.transitEntityId, h.natalConEntityId].filter((x) => x != null);
      const itemKey = getItemReadingKey(h);
      const isLit = Boolean(itemKey && getActiveReadingKey() === itemKey);
      const bSvg = svgBodyGlyph(bodyKey, { size: 17, isRetrograde: isRx });
      const angleSvg = svgAspectAngleBadge(badgeKey, { size: 22 });
      const titleText = h.headline || transparent.headline || explained.headline || h.title || "Active Aspect";
      const detailText = transparent.plainTheme || explained.plainExplanation || h.detail || "";

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `st-transit-row st-transit-row--${h.tone || "flow"}${isLit ? " is-active" : ""}`;
      btn.setAttribute("aria-expanded", String(isLit));
      btn.innerHTML = `
        <span class="st-transit-badges" aria-hidden="true">${bSvg}${angleSvg}</span>
        <span class="st-transit-copy">
          <span class="st-transit-title">${escHtml(titleText)}</span>
          <span class="st-transit-detail">${escHtml(detailText)}</span>
        </span>
        <span class="st-row-chev" aria-hidden="true">&#x25BE;</span>
      `;
      btn.addEventListener("click", () => {
        focusNatalAspect(h, ids, h.transitEntityId ?? h.natalConEntityId ?? ids[0]);
      });
      listEl.appendChild(btn);
    }
    containerEl.appendChild(listEl);
    notifySheetLayoutChanged();
  }

  let inFocusTransition = false;

  function isElementParkedHiddenOnMobile(el) {
    if (typeof window === "undefined" || cachedMarginsWindowW >= 1040) return false;
    if (!el) return true;
    if (el.closest?.("#mobile-folios")) return true;
    if (el.closest?.("[hidden]")) return true;
    const plate = el.closest?.(".st-plate, #st-reading-plate, #st-natal-plate, #st-ephemeris-plate, #st-key-plate, #st-mini-inset-plate");
    return Boolean(plate && plate.hidden);
  }

  function renderAll({ skipFocusPanels = false } = {}) {
    if (!skipFocusPanels && !isElementParkedHiddenOnMobile(readingBodyEl)) {
      renderReadingInsert();
    }
    if (!isElementParkedHiddenOnMobile(symbolsGridEl)) {
      renderSymbolsLegend();
    }
    if (!isElementParkedHiddenOnMobile(ephemerisGridEl)) {
      renderEphemerisGrid();
    }
    const insetPlateNode = typeof document !== "undefined" ? document.getElementById("st-mini-inset-plate") : null;
    if (!isElementParkedHiddenOnMobile(insetPlateNode)) {
      renderClusterInset();
    }
    if (!skipFocusPanels && !isElementParkedHiddenOnMobile(miniNatalStampEl)) {
      renderNatalFolio();
    }
    syncPanelLiveClocks();
  }

  function clearReadingContext({ skipRender = false } = {}) {
    activeReadingContext = null;
    leftExpanded = false;
    applyColumnWidths();
    syncReadingNestedNav();
    if (skipRender) return;
    if (!isElementParkedHiddenOnMobile(readingBodyEl)) {
      renderReadingInsert();
    }
    if (!isElementParkedHiddenOnMobile(miniNatalStampEl)) {
      renderNatalFolio();
    }
  }

  function getCollapsibleDetails() {
    return [
      document.getElementById("st-key-details"),
      document.getElementById("st-astronomy-details"),
      document.getElementById("st-place-details"),
      ...Array.from(document.querySelectorAll(".natal-houses-details")),
    ].filter(Boolean);
  }

  function isAnyPanelExpanded() {
    const anyDetailsOpen = getCollapsibleDetails().some((d) => d.open);
    return Boolean(
      leftExpanded || primerExpanded || placePanelExpanded || demoExpanded
      || insetExpanded || natalExpanded || birthEditorOpen || transitsExpanded
      || activeReadingContext || anyDetailsOpen
      || openWhyKeys.size > 0 || openDrawerIds.size > 0
    );
  }

  function collapseAllExpanded() {
    const hadAny = isAnyPanelExpanded();
    leftExpanded = false;
    primerExpanded = false;
    placePanelExpanded = false;
    demoExpanded = false;
    insetExpanded = false;
    natalExpanded = false;
    birthEditorOpen = false;
    transitsExpanded = false;
    activeReadingContext = null;

    for (const d of getCollapsibleDetails()) {
      d.open = false;
    }
    openWhyKeys.clear();
    openDrawerIds.clear();

    if (inlineBirthEditorEl) inlineBirthEditorEl.hidden = true;
    if (miniNatalStampEl) {
      miniNatalStampEl.setAttribute("aria-expanded", "false");
      miniNatalStampEl.classList.remove("is-active");
    }
    if (transitsPlateEl) transitsPlateEl.hidden = true;
    syncInsetUiChrome();
    syncNatalUiChrome();
    syncPrimerUiChrome();
    applyColumnWidths();
    renderReadingInsert();
    renderNatalFolio();
    return hadAny;
  }

  function isDiagramHostVisibleOnMobile(el) {
    if (!el) return false;
    if (typeof window === "undefined" || cachedMarginsWindowW > 1039) return true;
    if (el.closest?.("[hidden], #mobile-folios")) return false;
    return true;
  }

  function syncLiveDiagrams({ demoState = null, skyState = null, mode = null, nowSec = 0, latDeg = null } = {}) {
    const syncReading = Boolean(readingBodyEl && isDiagramHostVisibleOnMobile(readingBodyEl));
    const syncPrimer = Boolean(primerLessonsEl && isDiagramHostVisibleOnMobile(primerLessonsEl));
    if (!syncReading && !syncPrimer) return;
    const effMode = mode || currentMode;
    const effSky = skyState || currentSkyState;
    const isFixedBirthReading =
      effMode === "birth"
      || (activeReadingContext?.kind === "natal_placement" && !activeReadingContext?.isLive)
      || (activeReadingContext?.kind === "natal_aspect"
        && (activeReadingContext?.hit?.kind === "natal_aspect"
          || activeReadingContext?.hit?.kind === "natal_retrograde"
          || activeReadingContext?.hit?.isTransit === false));
    const syncCtx = {
      demoState,
      skyState: effSky,
      mode: effMode,
      nowSec,
      latDeg: toFiniteNumberOrNull(latDeg) ?? toFiniteNumberOrNull(effSky?.latDeg ?? effSky?.timeState?.latDeg),
      liveTransitSync: !isFixedBirthReading,
    };
    if (syncReading) syncReadingSvgInstruments(readingBodyEl, syncCtx);
    if (syncPrimer) syncReadingSvgInstruments(primerLessonsEl, syncCtx);
  }

  if (stateBus && typeof stateBus.subscribe === "function") {
    stateBus.subscribe((busState, action) => {
      if (!busState) return;
      const actType = action?.type || "";
      if (busState.theme && busState.theme !== currentPresetId) {
        currentPresetId = busState.theme;
        if (currentCatalogs) renderClusterInset();
      }
      if (actType === "SET_LAYERS" || actType === "SET_VEIL") {
        renderEphemerisGrid();
        renderSymbolsLegend();
        if (typeof document !== "undefined") {
          const keyLeg = document.getElementById("st-key-color-legend");
          if (keyLeg) renderInteractiveLayerLegend(keyLeg);
          const ephemLeg = document.getElementById("st-ephemeris-color-legend");
          if (ephemLeg) renderInteractiveLayerLegend(ephemLeg);
        }
        renderReadingInsert();
      }
      if (actType === "SET_PROFILE" || actType === "SELECT_PERSONA") {
        const prof = busState.activeProfile;
        if (prof) {
          const nextFirst = String(prof.firstName || "").trim();
          const nextDate = String(prof.dateStr || "").trim();
          const nextTime = String(prof.timeStr || "").trim();
          const nextTimeUnknown = Boolean(prof.timeUnknown);
          const nextLoc = String(prof.label || prof.locationName || "").trim();
          const nextNatal = busState.natalChart || null;
          const changed =
            nextFirst !== currentBirthFirstName ||
            nextDate !== currentBirthDateStr ||
            nextTime !== currentBirthTimeStr ||
            nextTimeUnknown !== currentBirthTimeUnknown ||
            nextLoc !== currentBirthLocationLabel ||
            (nextNatal !== null && nextNatal !== currentNatalChart);
          currentBirthFirstName = nextFirst;
          currentBirthDateStr = nextDate;
          currentBirthTimeStr = nextTime;
          currentBirthTimeUnknown = nextTimeUnknown;
          currentBirthLocationLabel = nextLoc;
          if (nextNatal) currentNatalChart = nextNatal;
          if (changed && currentCatalogs) {
            renderAll();
          }
        }
      }
    });
  }

  return {
    updateMarginBounds,
    renderReadingInsert,
    renderSymbolsLegend,
    renderEphemerisGrid,
    renderNatalFolio,
    renderMobileAspectsPane,
    syncLiveDiagrams,
    refreshFocusedReadingFromSky,
    clearReadingContext,
    collapseAllExpanded,
    isAnyPanelExpanded,
    renderClusterInset,
    renderZoomClusterInset,
    setLeftExpanded,
    setInsetExpanded,
    setNatalExpanded,
    setBirthEditorOpen,
    setTransitsExpanded,
    setPrimerExpanded,
    setPlacePanelExpanded,
    setDemoExpanded,
    setActiveDemoState,
    showRetrogradeReading,
    isLeftExpanded: () => leftExpanded,
    isPrimerExpanded: () => primerExpanded,
    isPlacePanelExpanded: () => placePanelExpanded,
    isInsetExpanded: () => insetExpanded,
    isNatalExpanded: () => natalExpanded,
    isBirthEditorOpen: () => birthEditorOpen,
    isTransitsExpanded: () => transitsExpanded,
    setPreset(presetId) {
      currentPresetId = presetId || "ASA_SMITH_1850";
      if (currentCatalogs) renderClusterInset();
    },
    setMode(mode) {
      currentMode = mode || "local";
      renderAll();
    },
    updateSky({ catalogs, skyState, natalChart, dailyBrief, mode, birthDateStr, birthTimeStr, birthTimeUnknown, birthLocationLabel, birthFirstName, isSampleBirthProfile, selectedEntityIndices = null, timelineSpan = null, outlookAlerts = null, clockText = null, isPlaybackTick = false }) {
      const prevMode = currentMode;
      const prevBrief = currentDailyBrief;
      const prevNatal = currentNatalChart;
      const prevBirthDate = currentBirthDateStr;
      const prevBirthTime = currentBirthTimeStr;
      const prevBirthTimeUnknown = currentBirthTimeUnknown;
      const prevBirthLoc = currentBirthLocationLabel;
      const prevBirthFirst = currentBirthFirstName;
      const prevCat = currentCatalogs;
      const prevSample = currentIsSampleBirth;
      const prevSpan = currentTimelineSpan;
      const prevAlerts = currentOutlookAlerts;

      currentCatalogs = catalogs;
      currentSkyState = skyState;
      currentNatalChart = natalChart;
      currentDailyBrief = dailyBrief;
      if (mode) currentMode = mode;
      if (typeof birthDateStr === "string") currentBirthDateStr = birthDateStr;
      if (typeof birthTimeStr === "string") currentBirthTimeStr = birthTimeStr.trim();
      if (typeof birthTimeUnknown === "boolean") {
        currentBirthTimeUnknown = birthTimeUnknown;
      } else if (natalChart && typeof natalChart.timeUnknown === "boolean") {
        currentBirthTimeUnknown = Boolean(natalChart.timeUnknown);
      }
      if (typeof birthLocationLabel === "string") currentBirthLocationLabel = birthLocationLabel;
      if (typeof birthFirstName === "string") currentBirthFirstName = birthFirstName.trim();
      if (typeof isSampleBirthProfile === "boolean") currentIsSampleBirth = isSampleBirthProfile;
      if (typeof clockText === "string") currentClockText = clockText;
      if (typeof timelineSpan === "string" && ["6h", "24h", "7d", "30d"].includes(timelineSpan)) {
        currentTimelineSpan = timelineSpan;
        currentReadingHorizon = normalizeReadingHorizon(timelineSpan === "6h" ? "now" : timelineSpan);
      }
      if (Array.isArray(outlookAlerts)) {
        currentOutlookAlerts = outlookAlerts;
      }
      if (selectedEntityIndices && typeof selectedEntityIndices[Symbol.iterator] === "function") {
        activeSymbolSet = new Set(Array.from(selectedEntityIndices).filter((id) => PLANET_ENTITY_ID_SET.has(id)));
      }

      const natalProfileChanged = Boolean(
        (prevNatal && prevNatal !== currentNatalChart) ||
        (prevNatal && prevBirthDate !== currentBirthDateStr) ||
        (prevNatal && prevBirthTime !== currentBirthTimeStr) ||
        (prevNatal && prevBirthTimeUnknown !== currentBirthTimeUnknown) ||
        (prevNatal && prevBirthLoc !== currentBirthLocationLabel) ||
        (prevNatal && prevBirthFirst !== currentBirthFirstName)
      );
      if (natalProfileChanged) {
        openWhyKeys.clear();
        openDrawerIds.clear();
      }
      if (
        natalProfileChanged &&
        activeReadingContext &&
        (activeReadingContext.kind === "natal_placement" ||
          (activeReadingContext.kind === "natal_aspect" && activeReadingContext.hit?.kind !== "global_aspect"))
      ) {
        activeReadingContext = null;
      }

      const sheetInteractivePlayback = Boolean(
        isPlaybackTick && typeof document !== "undefined" && document.body?.classList?.contains("has-mobile-sheet")
      );
      const structuralChanged =
        !isPlaybackTick ||
        prevCat !== currentCatalogs ||
        prevMode !== currentMode ||
        (!sheetInteractivePlayback && prevBrief !== currentDailyBrief) ||
        prevNatal !== currentNatalChart ||
        prevBirthDate !== currentBirthDateStr ||
        prevBirthTime !== currentBirthTimeStr ||
        (prevNatal && prevBirthTimeUnknown !== currentBirthTimeUnknown) ||
        prevBirthLoc !== currentBirthLocationLabel ||
        prevBirthFirst !== currentBirthFirstName ||
        prevSample !== currentIsSampleBirth ||
        prevSpan !== currentTimelineSpan ||
        (!sheetInteractivePlayback && prevAlerts !== currentOutlookAlerts);

      if (structuralChanged) {
        lastEphemSig = "";
        if (natalProfileChanged || prevCat !== currentCatalogs) {
          horizonReadingCache.clear();
        }
        renderAll();
        if (activeReadingContext) {
          refreshFocusedReadingFromSky(currentSkyState);
        }
      } else {
        // Lightweight live exact-minute clock sync across Reading, Chart & Sky Key headers
        syncPanelLiveClocks();
        // NEVER tear down Reading / Natal / Ephemeris DOM nodes while a mobile sheet is open
        // during playback ticks (prevents mid-tap DOM replacement swallowing touches on iOS!),
        // but lightly throttle (~150ms) in-place text updates so live degrees/orbs stay current!
        if (sheetInteractivePlayback) {
          const nowMs = typeof performance !== "undefined" ? performance.now() : Date.now();
          if (nowMs - lastMobilePlaybackSyncMs >= 150) {
            lastMobilePlaybackSyncMs = nowMs;
            syncEphemerisRowsInPlace(currentSkyState);
            if (activeReadingContext) {
              refreshFocusedReadingFromSky(currentSkyState);
            }
          }
          syncEphemerisRowActiveStates();
          return;
        }
        // Keep open focused Reading cards live across continuous time travel & multi-day jumps (zero scroll jump!)
        if (activeReadingContext) {
          refreshFocusedReadingFromSky(currentSkyState);
        }
        // During 360ms live playback ticks, NEVER tear down Reading / Natal / Ephemeris buttons
        // unless a planet's visible status or integer zodiac degree actually changed!
        const jdNow = toFiniteNumberOrNull(currentSkyState?.timeState?.jdUtc ?? currentSkyState?.jdUtc);
        const nowBucket = currentReadingHorizon === "now" && jdNow !== null ? Math.floor(jdNow * 288) : "";
        const ephemSig = `${nowBucket}|` + getAllSkyPlanetsWithPluto(currentSkyState)
          .map((p) => {
            const lonNum = toFiniteNumberOrNull(p.eclLonDeg);
            const degKey = lonNum !== null
              ? (currentReadingHorizon === "now" ? Math.round(lonNum * 4) : Math.floor(lonNum))
              : "na";
            return `${p.name}:${p.visible ? 1 : 0}:${degKey}:${p.isRetrograde ? 1 : 0}`;
          })
          .join("|");
        if (ephemSig !== lastEphemSig) {
          lastEphemSig = ephemSig;
          renderEphemerisGrid();
          renderSymbolsLegend();
          if (!hasActiveReadingContext() && (currentReadingMode === "global" || currentReadingHorizon === "now")) {
            renderReadingInsert();
          }
        } else {
          syncEphemerisRowActiveStates();
        }
      }
    },
    getSurfaceSummary() {
      const headlineEl = readingBodyEl?.querySelector(".reading-title");
      const headline = headlineEl ? String(headlineEl.textContent || "").trim() : "";
      return {
        headline,
        birthStamp: computeBirthStampDisplay(),
        targetKey: getActiveReadingKey(),
        timeUnknown: Boolean(currentNatalChart?.timeUnknown),
        activeEntityKey: currentActiveEntity != null ? String(currentActiveEntity) : null,
        readingMode: currentReadingMode,
      };
    },
    updateStack({ stackDetails, selectedSet, selectedEntityIndices = null, activeEntityIndex, preserveReadingContext = false }) {
      currentStackDetails = stackDetails || [];
      currentSelectedSet = new Set(selectedSet || []);
      if (selectedEntityIndices && typeof selectedEntityIndices[Symbol.iterator] === "function") {
        activeSymbolSet = new Set(Array.from(selectedEntityIndices).filter((id) => PLANET_ENTITY_ID_SET.has(id)));
      } else {
        activeSymbolSet = new Set(Array.from(currentSelectedSet).filter((id) => PLANET_ENTITY_ID_SET.has(id)));
      }
      const nextActive = activeEntityIndex ?? null;

      // CRITICAL FIX (Andromeda & All-88-Constellation Inset Sync):
      // Whenever the active focused entity changes, IMMEDIATELY clear any stale manualClusterCode!
      if (nextActive !== lastActiveEntity) {
        manualClusterCode = null;
        if (!preserveReadingContext) {
          activeReadingContext = null;
        }
        lastActiveEntity = nextActive;
      }

      if (currentStackDetails.length === 0 && !preserveReadingContext) {
        activeReadingContext = null;
      }

      currentActiveEntity = nextActive;
      renderAll({ skipFocusPanels: inFocusTransition });
    },
    selectClusterInset(code) {
      if (code && CLUSTER_PLATES[code]) {
        manualClusterCode = code;
        activeClusterCode = code;
        renderClusterInset();
      }
    },
    getReadingMode,
    setReadingMode,
    getReadingHorizon,
    setReadingHorizon,
    getSkyKeySubTab,
    setSkyKeySubTab,
    syncSkyKeySubTabDom,
    getConstellationFilter,
    setConstellationFilter,
    renderConstellationsPicker,
    getTimelineSpan,
    setTimelineSpan,
    syncPanelLiveClocks,
    getMultiHorizonReading,
    getSelectedSymbols,
    setSelectedSymbols,
    computeGlobalSkyWeather,
    hasActiveReadingContext,
    getActiveReadingKey,
    setReadingBackLabel,
    focusNatalPlacement,
    focusNatalAspect,
    renderEphemerisGrid,
    renderSymbolsLegend,
    getActiveClusterInset: () => activeClusterCode,
    hydrateTarotChrome() {
      document.querySelectorAll("[data-tarot-corners]").forEach((host) => {
        if (host.dataset.hydrated) return;
        const size = Number(host.dataset.tarotCorners) || 18;
        host.innerHTML = svgTarotFrameCorners({ size });
        host.dataset.hydrated = "1";
      });
      document.querySelectorAll("[data-tarot-divider]").forEach((host) => {
        if (host.dataset.hydrated) return;
        const motif = host.dataset.tarotDivider || "star";
        host.innerHTML = svgTarotDivider({ motif, width: 220 });
        host.dataset.hydrated = "1";
      });
      document.querySelectorAll("[data-ui-glyph]").forEach((host) => {
        const name = host.dataset.uiGlyph;
        if (!name || host.dataset.hydrated === name) return;
        const size = Number(host.dataset.uiGlyphSize) || 16;
        host.innerHTML = svgUiGlyph(name, { size });
        host.dataset.hydrated = name;
      });
    },
  };
}
