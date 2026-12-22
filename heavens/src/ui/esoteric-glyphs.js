/**
 * Map of the Heavens — Bespoke Tarot & 19th-Century Celestial Engraving Glyphs
 * ==============================================================================
 * Pure, zero-dependency ES module producing museum-grade inline SVGs for natal
 * luminaries, planetary sigils, all 12 zodiac signs, esoteric astrolabe tempo
 * wheel, sky-veil constellation toggles, engraved tarot dividers, and notched
 * 4-corner border filigree.
 *
 * Guarantees:
 *   - Zero OS Unicode fallback characters (`☉`, `☽`, `♊︎`) for primary glyphs.
 *   - Globally unique SVG `<defs>` IDs via monotonic counter so multiple SVGs
 *     rendered simultaneously on a page NEVER collide on `id=`.
 *   - Consistent gilded copperplate engraving stroke weights (`1.15–1.35` in
 *     24x24 viewBox) with delicate tarot serifs and luminous CSS-hookable classes.
 */

let _svgUidCounter = 0;
function uid(prefix) {
  _svgUidCounter += 1;
  return `eso-${prefix}-${_svgUidCounter}`;
}

function escAttr(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function joinClasses(...parts) {
  return parts.filter(Boolean).join(" ");
}

function normalizeKey(raw) {
  return String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\uFE0E\uFE0F]/g, "")
    .replace(/[\s_-]+/g, "");
}

// ---------------------------------------------------------------------------
// 1. Radiant Glowing Tarot Sun (`svgRadiantSun`)
//    Warm golden radial corona, luminous solar disc, engraved inner circumpunct,
//    8 long tapered straight solar spears alternating with 8 undulating baroque
//    tarot flame rays.
// ---------------------------------------------------------------------------
export function svgRadiantSun({ size = 24, glowing = true, className = "" } = {}) {
  const haloId = uid("sun-halo");
  const coreId = uid("sun-core");
  const spearId = uid("sun-spear");
  const flameId = uid("sun-flame");
  const glowFilterId = uid("sun-glow");

  const cardinals = [0, 90, 180, 270]
    .map(
      (deg) =>
        `<path d="M18 2.2 L19.15 10.1 L18 11.3 L16.85 10.1 Z" fill="url(#${spearId})" transform="rotate(${deg} 18 18)"/>`
    )
    .join("");

  const intercardinals = [45, 135, 225, 315]
    .map(
      (deg) =>
        `<path d="M18 3.9 L18.95 10.3 L18 11.3 L17.05 10.3 Z" fill="url(#${spearId})" opacity="0.92" transform="rotate(${deg} 18 18)"/>`
    )
    .join("");

  const wavyFlames = [22.5, 67.5, 112.5, 157.5, 202.5, 247.5, 292.5, 337.5]
    .map(
      (deg) =>
        `<path d="M18.52 11.05 C19.85 9.65 17.15 7.85 18.0 4.85 C16.55 7.45 18.75 9.35 17.48 11.05 Z" fill="url(#${flameId})" opacity="0.90" transform="rotate(${deg} 18 18)"/>`
    )
    .join("");

  const filterAttr = glowing ? ` filter="url(#${glowFilterId})"` : "";
  const cls = joinClasses("eso-glyph", "eso-glyph--sun", glowing && "eso-glyph--glow", className);

  return `<svg class="${escAttr(cls)}" viewBox="0 0 36 36" width="${size}" height="${size}" aria-hidden="true" focusable="false">
  <defs>
    <radialGradient id="${haloId}" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#fff6d4" stop-opacity="${glowing ? "0.46" : "0.18"}"/>
      <stop offset="38%" stop-color="#f6cc62" stop-opacity="${glowing ? "0.28" : "0.09"}"/>
      <stop offset="70%" stop-color="#d89428" stop-opacity="${glowing ? "0.09" : "0.02"}"/>
      <stop offset="100%" stop-color="#d89428" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="${coreId}" cx="42%" cy="38%" r="62%">
      <stop offset="0%" stop-color="#fffbe6"/>
      <stop offset="50%" stop-color="#fce08b"/>
      <stop offset="86%" stop-color="#e5ae3e"/>
      <stop offset="100%" stop-color="#bf801c"/>
    </radialGradient>
    <linearGradient id="${spearId}" x1="50%" y1="0%" x2="50%" y2="100%">
      <stop offset="0%" stop-color="#fff6d6"/>
      <stop offset="55%" stop-color="#f6cc62"/>
      <stop offset="100%" stop-color="#c98b24"/>
    </linearGradient>
    <linearGradient id="${flameId}" x1="50%" y1="0%" x2="50%" y2="100%">
      <stop offset="0%" stop-color="#ffeab0"/>
      <stop offset="100%" stop-color="#d9972c"/>
    </linearGradient>
    ${glowing ? `<filter id="${glowFilterId}" x="-28%" y="-28%" width="156%" height="156%">
      <feGaussianBlur stdDeviation="1.15" result="blur"/>
      <feMerge>
        <feMergeNode in="blur"/>
        <feMergeNode in="SourceGraphic"/>
      </feMerge>
    </filter>` : ""}
  </defs>
  <circle cx="18" cy="18" r="17" fill="url(#${haloId})"/>
  <g${filterAttr}>
    ${wavyFlames}
    ${intercardinals}
    ${cardinals}
    <circle cx="18" cy="18" r="5.35" fill="url(#${coreId})" stroke="#fff3c4" stroke-width="0.65"/>
    <circle cx="18" cy="18" r="3.25" fill="none" stroke="#804f0c" stroke-width="0.55" opacity="0.48"/>
    <circle cx="18" cy="18" r="0.95" fill="#fffbe8"/>
  </g>
</svg>`;
}

// ---------------------------------------------------------------------------
// 2. Luminous Engraved Crescent Moon (`svgLuminousMoon`)
//    Sculpted Renaissance/tarot crescent with subtle inner silver-gold rim,
//    cradling a crisp 4-point star & companion starlet in a soft lunar aureole.
// ---------------------------------------------------------------------------
export function svgLuminousMoon({ size = 24, glowing = true, className = "" } = {}) {
  const haloId = uid("moon-halo");
  const bodyId = uid("moon-body");
  const glowFilterId = uid("moon-glow");

  const filterAttr = glowing ? ` filter="url(#${glowFilterId})"` : "";
  const cls = joinClasses("eso-glyph", "eso-glyph--moon", glowing && "eso-glyph--glow", className);

  return `<svg class="${escAttr(cls)}" viewBox="0 0 36 36" width="${size}" height="${size}" aria-hidden="true" focusable="false">
  <defs>
    <radialGradient id="${haloId}" cx="48%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#fff8e8" stop-opacity="${glowing ? "0.32" : "0.10"}"/>
      <stop offset="46%" stop-color="#ebd294" stop-opacity="${glowing ? "0.18" : "0.05"}"/>
      <stop offset="78%" stop-color="#9fdbe8" stop-opacity="${glowing ? "0.06" : "0"}"/>
      <stop offset="100%" stop-color="#9fdbe8" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="${bodyId}" x1="18%" y1="12%" x2="82%" y2="88%">
      <stop offset="0%" stop-color="#fffaf0"/>
      <stop offset="48%" stop-color="#f2ddb0"/>
      <stop offset="100%" stop-color="#c9a354"/>
    </linearGradient>
    ${glowing ? `<filter id="${glowFilterId}" x="-28%" y="-28%" width="156%" height="156%">
      <feGaussianBlur stdDeviation="0.95" result="blur"/>
      <feMerge>
        <feMergeNode in="blur"/>
        <feMergeNode in="SourceGraphic"/>
      </feMerge>
    </filter>` : ""}
  </defs>
  <circle cx="18" cy="18" r="16.5" fill="url(#${haloId})"/>
  <g${filterAttr}>
    <!-- Crisp dark-limb full lunar disc outline matching the 3D sky map's sculpted Lunar Medal 1:1 -->
    <circle cx="18" cy="18" r="10.2" fill="currentColor" fill-opacity="0.08" stroke="currentColor" stroke-width="0.95" opacity="0.62"/>
    <path d="M18 7.8 A10.2 10.2 0 1 1 18 28.2 A6.2 10.2 0 1 0 18 7.8 Z"
          fill="url(#${bodyId})" stroke="currentColor" stroke-width="0.65" stroke-linejoin="round"/>
    <path d="M18.4 9.0 A9.1 9.1 0 0 1 18.4 27.0"
          fill="none" stroke="#fffbf0" stroke-width="0.65" stroke-linecap="round" opacity="0.72"/>
  </g>
</svg>`;
}

// ---------------------------------------------------------------------------
// 3. Engraved Celestial Body & Angle Sigils (`svgBodyGlyph`)
//    All paths crafted in uniform 24x24 viewBox (`stroke-width: 1.25`),
//    gilded engraving terminals, optional luminous halo & retrograde badge.
// ---------------------------------------------------------------------------
const BODY_ALIASES = Object.freeze({
  sun: "Sun",
  sol: "Sun",
  moon: "Moon",
  luna: "Moon",
  asc: "Ascendant",
  ascendant: "Ascendant",
  rising: "Ascendant",
  mc: "Midheaven",
  midheaven: "Midheaven",
  mediumcoeli: "Midheaven",
  dsc: "Descendant",
  desc: "Descendant",
  descendant: "Descendant",
  ic: "ImumCoeli",
  imumcoeli: "ImumCoeli",
  nadir: "ImumCoeli",
  mercury: "Mercury",
  merc: "Mercury",
  venus: "Venus",
  ven: "Venus",
  mars: "Mars",
  jupiter: "Jupiter",
  jup: "Jupiter",
  saturn: "Saturn",
  sat: "Saturn",
  uranus: "Uranus",
  ura: "Uranus",
  neptune: "Neptune",
  nep: "Neptune",
  pluto: "Pluto",
  plu: "Pluto",
  northnode: "NorthNode",
  nn: "NorthNode",
  truenode: "NorthNode",
  meannode: "NorthNode",
  rahu: "NorthNode",
  southnode: "SouthNode",
  sn: "SouthNode",
  ketu: "SouthNode",
  retrograde: "Retrograde",
  retro: "Retrograde",
  rx: "Retrograde",
});

const BODY_PATHS_24 = Object.freeze({
  Ascendant: `
    <line x1="2.8" y1="16.4" x2="21.2" y2="16.4" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
    <polygon points="2.8,16.4 4.0,15.5 5.2,16.4 4.0,17.3" fill="currentColor" opacity="0.72"/>
    <polygon points="18.8,16.4 20.0,15.5 21.2,16.4 20.0,17.3" fill="currentColor" opacity="0.72"/>
    <path d="M7.6 16.4 A4.4 4.4 0 0 1 16.4 16.4" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.25"/>
    <line x1="12" y1="5.0" x2="12" y2="9.6" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
    <polyline points="9.9,7.1 12,4.8 14.1,7.1" fill="none" stroke="currentColor" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round"/>
    <line x1="6.4" y1="9.2" x2="8.2" y2="11.2" stroke="currentColor" stroke-width="1.05" stroke-linecap="round" opacity="0.82"/>
    <line x1="17.6" y1="9.2" x2="15.8" y2="11.2" stroke="currentColor" stroke-width="1.05" stroke-linecap="round" opacity="0.82"/>
    <circle cx="12" cy="14.6" r="1.0" fill="currentColor"/>
  `,
  Midheaven: `
    <line x1="12" y1="4.4" x2="12" y2="19.6" stroke="currentColor" stroke-width="1.15" stroke-linecap="round"/>
    <path d="M12 2.4 Q12.3 5.2 15.0 5.5 Q12.3 5.8 12 8.6 Q11.7 5.8 9.0 5.5 Q11.7 5.2 12 2.4 Z" fill="currentColor"/>
    <path d="M5.2 14.4 L8.6 9.6 L12 13.4 L15.4 9.6 L18.8 14.4" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/>
    <line x1="6.4" y1="18.2" x2="17.6" y2="18.2" stroke="currentColor" stroke-width="1.0" stroke-linecap="round" opacity="0.72"/>
    <circle cx="12" cy="19.8" r="0.95" fill="currentColor"/>
  `,
  Descendant: `
    <line x1="2.8" y1="9.2" x2="21.2" y2="9.2" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
    <polygon points="2.8,9.2 4.0,8.3 5.2,9.2 4.0,10.1" fill="currentColor" opacity="0.72"/>
    <polygon points="18.8,9.2 20.0,8.3 21.2,9.2 20.0,10.1" fill="currentColor" opacity="0.72"/>
    <path d="M7.6 9.2 A4.4 4.4 0 0 0 16.4 9.2" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="1.25"/>
    <line x1="12" y1="15.4" x2="12" y2="19.8" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
    <polyline points="9.9,17.7 12,20.0 14.1,17.7" fill="none" stroke="currentColor" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="12" cy="11.1" r="0.95" fill="currentColor"/>
  `,
  ImumCoeli: `
    <line x1="6.2" y1="5.8" x2="17.8" y2="5.8" stroke="currentColor" stroke-width="1.05" stroke-linecap="round" opacity="0.75"/>
    <line x1="12" y1="4.4" x2="12" y2="16.2" stroke="currentColor" stroke-width="1.15" stroke-linecap="round"/>
    <path d="M6.4 9.8 L12 15.2 L17.6 9.8" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M12 15.4 Q12.3 18.2 15.0 18.5 Q12.3 18.8 12 21.6 Q11.7 18.8 9.0 18.5 Q11.7 18.2 12 15.4 Z" fill="currentColor"/>
  `,
  Mercury: `
    <path d="M8.3 4.2 C8.5 6.8 10.1 7.6 12 7.6 C13.9 7.6 15.5 6.8 15.7 4.2" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>
    <circle cx="12" cy="11.4" r="3.75" fill="none" stroke="currentColor" stroke-width="1.25"/>
    <line x1="12" y1="15.2" x2="12" y2="20.6" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>
    <line x1="8.6" y1="18.0" x2="15.4" y2="18.0" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
    <circle cx="12" cy="11.4" r="0.7" fill="currentColor" opacity="0.65"/>
  `,
  Venus: `
    <circle cx="12" cy="9.2" r="4.4" fill="none" stroke="currentColor" stroke-width="1.25"/>
    <line x1="12" y1="13.6" x2="12" y2="20.6" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>
    <line x1="8.3" y1="17.3" x2="15.7" y2="17.3" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>
    <circle cx="12" cy="9.2" r="0.7" fill="currentColor" opacity="0.58"/>
  `,
  Mars: `
    <circle cx="9.8" cy="14.2" r="4.5" fill="none" stroke="currentColor" stroke-width="1.25"/>
    <line x1="13.0" y1="11.0" x2="19.1" y2="4.9" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>
    <polyline points="14.4,4.9 19.1,4.9 19.1,9.6" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="9.8" cy="14.2" r="0.7" fill="currentColor" opacity="0.55"/>
  `,
  Jupiter: `
    <path d="M6.4 7.6 C7.4 5.2 10.7 4.8 11.7 7.1 C12.5 9.0 11.0 11.6 7.0 14.3 L18.4 14.3" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/>
    <line x1="14.9" y1="5.0" x2="14.9" y2="20.0" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>
    <line x1="13.5" y1="20.0" x2="16.3" y2="20.0" stroke="currentColor" stroke-width="1.0" stroke-linecap="round" opacity="0.8"/>
  `,
  Saturn: `
    <line x1="8.4" y1="4.4" x2="8.4" y2="17.8" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>
    <line x1="5.6" y1="7.2" x2="11.6" y2="7.2" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
    <path d="M8.4 12.2 C10.4 9.5 14.6 9.3 15.5 12.0 C16.3 14.3 13.7 16.7 14.6 18.6 C15.2 19.8 17.2 20.0 18.5 18.6" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>
    <circle cx="18.6" cy="18.4" r="0.75" fill="currentColor"/>
  `,
  Uranus: `
    <line x1="12" y1="5.2" x2="12" y2="14.4" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
    <line x1="6.4" y1="9.8" x2="17.6" y2="9.8" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
    <path d="M6.4 5.4 L6.4 14.2" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>
    <path d="M17.6 5.4 L17.6 14.2" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>
    <circle cx="12" cy="17.4" r="3.0" fill="none" stroke="currentColor" stroke-width="1.25"/>
    <circle cx="12" cy="17.4" r="0.75" fill="currentColor"/>
  `,
  Neptune: `
    <line x1="12" y1="4.4" x2="12" y2="20.4" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>
    <polyline points="10.2,6.3 12,4.2 13.8,6.3" fill="none" stroke="currentColor" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M6.2 6.6 C6.2 11.6 8.4 13.8 12 13.8 C15.6 13.8 17.8 11.6 17.8 6.6" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>
    <polyline points="4.8,8.1 6.2,6.2 7.7,8.1" fill="none" stroke="currentColor" stroke-width="1.05" stroke-linecap="round" stroke-linejoin="round"/>
    <polyline points="16.3,8.1 17.8,6.2 19.2,8.1" fill="none" stroke="currentColor" stroke-width="1.05" stroke-linecap="round" stroke-linejoin="round"/>
    <line x1="8.4" y1="17.4" x2="15.6" y2="17.4" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
  `,
  Pluto: `
    <circle cx="12" cy="6.7" r="2.55" fill="none" stroke="currentColor" stroke-width="1.2"/>
    <circle cx="12" cy="6.7" r="0.65" fill="currentColor" opacity="0.8"/>
    <path d="M6.8 8.2 A5.2 5.2 0 0 0 17.2 8.2" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>
    <line x1="12" y1="13.4" x2="12" y2="20.6" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>
    <line x1="8.5" y1="17.2" x2="15.5" y2="17.2" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
  `,
  NorthNode: `
    <path d="M7.5 14.8 C5.6 10.6 7.5 5.4 12 5.4 C16.5 5.4 18.4 10.6 16.5 14.8" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>
    <circle cx="6.6" cy="16.8" r="2.15" fill="none" stroke="currentColor" stroke-width="1.2"/>
    <circle cx="17.4" cy="16.8" r="2.15" fill="none" stroke="currentColor" stroke-width="1.2"/>
    <circle cx="6.6" cy="16.8" r="0.55" fill="currentColor"/>
    <circle cx="17.4" cy="16.8" r="0.55" fill="currentColor"/>
  `,
  SouthNode: `
    <path d="M7.5 9.2 C5.6 13.4 7.5 18.6 12 18.6 C16.5 18.6 18.4 13.4 16.5 9.2" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>
    <circle cx="6.6" cy="7.2" r="2.15" fill="none" stroke="currentColor" stroke-width="1.2"/>
    <circle cx="17.4" cy="7.2" r="2.15" fill="none" stroke="currentColor" stroke-width="1.2"/>
    <circle cx="6.6" cy="7.2" r="0.55" fill="currentColor"/>
    <circle cx="17.4" cy="7.2" r="0.55" fill="currentColor"/>
  `,
  Retrograde: `
    <line x1="6.4" y1="5.0" x2="6.4" y2="18.2" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>
    <line x1="4.8" y1="5.0" x2="8.0" y2="5.0" stroke="currentColor" stroke-width="1.0" stroke-linecap="round"/>
    <line x1="4.8" y1="18.2" x2="8.0" y2="18.2" stroke="currentColor" stroke-width="1.0" stroke-linecap="round"/>
    <path d="M6.4 5.2 L12.0 5.2 C14.9 5.2 16.0 6.8 16.0 8.8 C16.0 10.8 14.5 12.2 11.8 12.2 L6.4 12.2" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linejoin="round"/>
    <path d="M10.4 12.2 L18.4 19.6" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>
    <line x1="13.2" y1="18.8" x2="18.8" y2="13.6" stroke="currentColor" stroke-width="1.15" stroke-linecap="round"/>
    <circle cx="18.8" cy="13.6" r="0.7" fill="currentColor"/>
  `,
});

function wrapEngraved24(innerMarkup, { size = 20, glowing = false, isRetrograde = false, kindClass = "", className = "" } = {}) {
  const glowFilterId = glowing ? uid("sigil-glow") : null;
  const filterAttr = glowing ? ` filter="url(#${glowFilterId})"` : "";
  const cls = joinClasses(
    "eso-glyph",
    kindClass,
    glowing && "eso-glyph--glow",
    isRetrograde && "eso-glyph--rx",
    className
  );

  const rxBadge = isRetrograde
    ? `<g class="eso-rx-badge" stroke="var(--ink-rx, #e86b58)" fill="none" stroke-linecap="round">
        <path d="M17.2 15.6 L17.2 21.2 M17.2 15.6 L19.6 15.6 C20.8 15.6 21.2 16.4 21.2 17.2 C21.2 18.0 20.5 18.6 19.4 18.6 L17.2 18.6 M18.8 18.6 L22.0 21.6" stroke-width="1.05"/>
        <line x1="19.6" y1="21.4" x2="22.1" y2="19.1" stroke-width="0.95"/>
      </g>`
    : "";

  const defs = glowing
    ? `<defs>
        <filter id="${glowFilterId}" x="-28%" y="-28%" width="156%" height="156%">
          <feGaussianBlur stdDeviation="0.95" result="blur"/>
          <feMerge>
            <feMergeNode in="blur"/>
            <feMergeNode in="SourceGraphic"/>
          </feMerge>
        </filter>
      </defs>`
    : "";

  return `<svg class="${escAttr(cls)}" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" focusable="false">
  ${defs}
  <g${filterAttr}>${innerMarkup}</g>
  ${rxBadge}
</svg>`;
}

const NEUTRAL_STAR_DOT_24 = `
  <circle cx="12" cy="12" r="2.1" fill="none" stroke="currentColor" stroke-width="1.15" opacity="0.65"/>
  <circle cx="12" cy="12" r="0.65" fill="currentColor" opacity="0.75"/>
`;

export function svgBodyGlyph(bodyName, { size = 20, glowing, isRetrograde = false, className = "" } = {}) {
  if (bodyName == null || String(bodyName).trim() === "") {
    return "";
  }
  const key = BODY_ALIASES[normalizeKey(bodyName)] || null;
  if (!key) {
    return wrapEngraved24(NEUTRAL_STAR_DOT_24, {
      size,
      glowing: false,
      isRetrograde: false,
      kindClass: "eso-glyph--body eso-glyph--unknown",
      className,
    });
  }

  if (key === "Sun") {
    return svgRadiantSun({ size, glowing: glowing ?? true, className });
  }
  if (key === "Moon") {
    return svgLuminousMoon({ size, glowing: glowing ?? true, className });
  }

  const paths = BODY_PATHS_24[key] || NEUTRAL_STAR_DOT_24;
  const applyRx = isRetrograde && key !== "Retrograde";
  return wrapEngraved24(paths, {
    size,
    glowing: Boolean(glowing),
    isRetrograde: applyRx,
    kindClass: `eso-glyph--body eso-glyph--${key.toLowerCase()}`,
    className,
  });
}

// ---------------------------------------------------------------------------
// 4. All 12 Engraved Zodiac Sign Sigils (`svgZodiacGlyph`)
//    Unified fine-line copperplate tarot engraving (24x24, stroke 1.25).
// ---------------------------------------------------------------------------
const ZODIAC_ALIASES = Object.freeze({
  aries: "Aries", ari: "Aries", "\u2648": "Aries",
  taurus: "Taurus", tau: "Taurus", "\u2649": "Taurus",
  gemini: "Gemini", gem: "Gemini", "\u264a": "Gemini",
  cancer: "Cancer", cnc: "Cancer", "\u264b": "Cancer",
  leo: "Leo", "\u264c": "Leo",
  virgo: "Virgo", vir: "Virgo", "\u264d": "Virgo",
  libra: "Libra", lib: "Libra", "\u264e": "Libra",
  scorpio: "Scorpio", scorpius: "Scorpio", sco: "Scorpio", "\u264f": "Scorpio",
  sagittarius: "Sagittarius", sgr: "Sagittarius", "\u2650": "Sagittarius",
  capricorn: "Capricorn", capricornus: "Capricorn", cap: "Capricorn", "\u2651": "Capricorn",
  aquarius: "Aquarius", aqr: "Aquarius", "\u2652": "Aquarius",
  pisces: "Pisces", psc: "Pisces", "\u2653": "Pisces",
});

export const ZODIAC_PATHS_24 = Object.freeze({
  Aries: `
    <path d="M5.4 9.2 C4.6 6.2 7.2 4.6 9.4 5.8 C11.1 6.7 11.8 9.2 12 19.4" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>
    <path d="M18.6 9.2 C19.4 6.2 16.8 4.6 14.6 5.8 C12.9 6.7 12.2 9.2 12 19.4" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>
    <circle cx="5.6" cy="9.4" r="0.7" fill="currentColor" opacity="0.75"/>
    <circle cx="18.4" cy="9.4" r="0.7" fill="currentColor" opacity="0.75"/>
  `,
  Taurus: `
    <path d="M5.6 5.2 C5.9 9.0 8.5 10.0 12 10.0 C15.5 10.0 18.1 9.0 18.4 5.2" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>
    <circle cx="12" cy="14.7" r="4.6" fill="none" stroke="currentColor" stroke-width="1.25"/>
    <circle cx="12" cy="14.7" r="0.65" fill="currentColor" opacity="0.52"/>
  `,
  Gemini: `
    <path d="M5.2 5.8 Q12 8.2 18.8 5.8" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>
    <path d="M5.2 18.2 Q12 15.8 18.8 18.2" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>
    <line x1="9.3" y1="6.9" x2="9.3" y2="17.1" stroke="currentColor" stroke-width="1.25"/>
    <line x1="14.7" y1="6.9" x2="14.7" y2="17.1" stroke="currentColor" stroke-width="1.25"/>
  `,
  Cancer: `
    <circle cx="7.4" cy="9.4" r="2.35" fill="none" stroke="currentColor" stroke-width="1.2"/>
    <path d="M6.8 7.1 C9.8 4.8 15.6 5.6 18.8 9.8" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>
    <circle cx="16.6" cy="14.6" r="2.35" fill="none" stroke="currentColor" stroke-width="1.2"/>
    <path d="M17.2 16.9 C14.2 19.2 8.4 18.4 5.2 14.2" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>
  `,
  Leo: `
    <circle cx="7.4" cy="14.6" r="2.55" fill="none" stroke="currentColor" stroke-width="1.25"/>
    <path d="M8.8 12.4 C8.2 7.2 12.6 4.4 15.6 6.8 C18.0 8.7 16.5 13.0 15.1 15.6 C14.1 17.4 15.6 19.4 17.6 19.0 C18.8 18.7 19.4 17.6 19.2 16.6" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>
  `,
  Virgo: `
    <path d="M4.6 7.4 C5.4 6.2 6.8 6.4 6.8 8.4 L6.8 16.8" fill="none" stroke="currentColor" stroke-width="1.22" stroke-linecap="round"/>
    <path d="M6.8 8.8 C7.7 6.4 10.6 6.2 10.8 8.8 L10.8 16.8" fill="none" stroke="currentColor" stroke-width="1.22" stroke-linecap="round"/>
    <path d="M10.8 8.8 C11.7 6.4 14.6 6.2 14.8 8.8 L14.8 16.4 C14.8 18.6 16.4 19.8 18.6 19.2" fill="none" stroke="currentColor" stroke-width="1.22" stroke-linecap="round"/>
    <path d="M14.8 9.8 C16.6 8.2 19.2 9.0 18.6 12.0 C18.0 15.0 15.0 17.6 12.2 19.4" fill="none" stroke="currentColor" stroke-width="1.22" stroke-linecap="round"/>
  `,
  Libra: `
    <line x1="4.4" y1="17.8" x2="19.6" y2="17.8" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>
    <path d="M4.4 14.0 L8.3 14.0 A3.7 3.7 0 1 1 15.7 14.0 L19.6 14.0" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="12" cy="13.8" r="0.7" fill="currentColor" opacity="0.65"/>
  `,
  Scorpio: `
    <path d="M4.4 7.4 C5.2 6.2 6.6 6.4 6.6 8.4 L6.6 16.6" fill="none" stroke="currentColor" stroke-width="1.22" stroke-linecap="round"/>
    <path d="M6.6 8.8 C7.6 6.4 10.4 6.2 10.6 8.8 L10.6 16.6" fill="none" stroke="currentColor" stroke-width="1.22" stroke-linecap="round"/>
    <path d="M10.6 8.8 C11.6 6.4 14.4 6.2 14.6 8.8 L14.6 16.2 C14.6 18.4 17.0 19.0 19.2 16.8" fill="none" stroke="currentColor" stroke-width="1.22" stroke-linecap="round"/>
    <polyline points="16.8,16.6 19.5,16.4 19.0,19.1" fill="none" stroke="currentColor" stroke-width="1.18" stroke-linecap="round" stroke-linejoin="round"/>
  `,
  Sagittarius: `
    <line x1="5.4" y1="18.6" x2="18.6" y2="5.4" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>
    <polyline points="12.6,5.4 18.6,5.4 18.6,11.4" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/>
    <line x1="7.2" y1="11.6" x2="12.4" y2="16.8" stroke="currentColor" stroke-width="1.22" stroke-linecap="round"/>
  `,
  Capricorn: `
    <path d="M4.8 7.4 L6.4 7.4 L9.2 15.6 L12.0 8.2 C13.2 5.4 16.4 6.2 15.8 9.6 C15.2 13.0 13.0 15.6 13.4 17.8 C13.8 19.6 16.4 20.0 18.2 18.2 C19.8 16.6 19.2 13.4 16.8 13.4 C14.6 13.4 13.8 15.6 14.2 17.2" fill="none" stroke="currentColor" stroke-width="1.22" stroke-linecap="round" stroke-linejoin="round"/>
  `,
  Aquarius: `
    <polyline points="4.0,10.2 6.8,7.4 9.4,10.2 12.0,7.4 14.6,10.2 17.2,7.4 20.0,10.2" fill="none" stroke="currentColor" stroke-width="1.22" stroke-linecap="round" stroke-linejoin="round"/>
    <polyline points="4.0,16.2 6.8,13.4 9.4,16.2 12.0,13.4 14.6,16.2 17.2,13.4 20.0,16.2" fill="none" stroke="currentColor" stroke-width="1.22" stroke-linecap="round" stroke-linejoin="round"/>
  `,
  Pisces: `
    <path d="M6.4 5.2 Q10.6 12.0 6.4 18.8" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>
    <path d="M17.6 5.2 Q13.4 12.0 17.6 18.8" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>
    <line x1="5.0" y1="12.0" x2="19.0" y2="12.0" stroke="currentColor" stroke-width="1.22" stroke-linecap="round"/>
    <circle cx="5.0" cy="12.0" r="0.6" fill="currentColor" opacity="0.75"/>
    <circle cx="19.0" cy="12.0" r="0.6" fill="currentColor" opacity="0.75"/>
  `,
});

export function svgZodiacGlyph(signName, { size = 18, glowing = false, className = "" } = {}) {
  if (signName == null || String(signName).trim() === "") {
    return "";
  }
  const key = ZODIAC_ALIASES[normalizeKey(signName)] || null;
  if (!key) {
    return wrapEngraved24(NEUTRAL_STAR_DOT_24, {
      size,
      glowing: false,
      isRetrograde: false,
      kindClass: "eso-glyph--zodiac eso-glyph--unknown",
      className,
    });
  }
  const paths = ZODIAC_PATHS_24[key] || NEUTRAL_STAR_DOT_24;
  return wrapEngraved24(paths, {
    size,
    glowing: Boolean(glowing),
    isRetrograde: false,
    kindClass: `eso-glyph--zodiac eso-glyph--${key.toLowerCase()}`,
    className,
  });
}

// ---------------------------------------------------------------------------
// 5. Esoteric Armillary / Celestial Astrolabe Tempo Wheel (`svgTempoAstrolabe`)
//    ZERO speedometer ticks or car-dashboard needles!
//    Concentric engraved gilded orbital rings, tilted ecliptic armillary ellipse,
//    cardinal celestial finials, central subtle 8-point compass rose, and
//    orbiting lunar-solar phase markers that illuminate cleanly with tempo.
// ---------------------------------------------------------------------------
export function svgTempoAstrolabe({
  stepIndex = 1,
  totalSteps = 5,
  isPlaying = false,
  size = 40,
  className = "",
} = {}) {
  const count = Math.max(3, Math.min(8, Number(totalSteps) || 5));
  const clampedIdx = Math.max(0, Math.min(count - 1, Number(stepIndex) || 0));
  const haloId = uid("astro-halo");

  // Distribute phase nodes evenly around the orbital ring starting at top (-90 deg)
  const cx = 22;
  const cy = 22;
  const orbitR = 16.4;
  const phaseNodes = [];

  for (let i = 0; i < count; i += 1) {
    const angleDeg = -90 + (i * 360) / count;
    const rad = (angleDeg * Math.PI) / 180;
    const px = Number((cx + orbitR * Math.cos(rad)).toFixed(2));
    const py = Number((cy + orbitR * Math.sin(rad)).toFixed(2));
    const isCurrent = i === clampedIdx;
    const isLit = i <= clampedIdx;

    if (isCurrent) {
      phaseNodes.push(
        `<g class="eso-tempo-node is-current" data-speed-idx="${i}">
          <circle cx="${px}" cy="${py}" r="3.6" fill="url(#${haloId})"/>
          <path d="M${px} ${(py - 2.6).toFixed(2)} Q${(px + 0.35).toFixed(2)} ${(py - 0.35).toFixed(2)} ${(px + 2.6).toFixed(2)} ${py} Q${(px + 0.35).toFixed(2)} ${(py + 0.35).toFixed(2)} ${px} ${(py + 2.6).toFixed(2)} Q${(px - 0.35).toFixed(2)} ${(py + 0.35).toFixed(2)} ${(px - 2.6).toFixed(2)} ${py} Q${(px - 0.35).toFixed(2)} ${(py - 0.35).toFixed(2)} ${px} ${(py - 2.6).toFixed(2)} Z" fill="var(--ink-cyan, #7ceeff)"/>
        </g>`
      );
    } else if (isLit) {
      phaseNodes.push(
        `<circle class="eso-tempo-node is-lit" data-speed-idx="${i}" cx="${px}" cy="${py}" r="1.35" fill="var(--ink-gold, #e8c468)" opacity="0.92"/>`
      );
    } else {
      phaseNodes.push(
        `<circle class="eso-tempo-node" data-speed-idx="${i}" cx="${px}" cy="${py}" r="1.15" fill="var(--bg-gallery, #040b11)" stroke="currentColor" stroke-width="0.75" opacity="0.52"/>`
      );
    }
  }

  const cls = joinClasses(
    "eso-glyph",
    "eso-tempo-astrolabe",
    isPlaying && "is-playing",
    className
  );

  return `<svg class="${escAttr(cls)}" viewBox="0 0 44 44" width="${size}" height="${size}" aria-hidden="true" focusable="false">
  <defs>
    <radialGradient id="${haloId}" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#7ceeff" stop-opacity="0.72"/>
      <stop offset="55%" stop-color="#f6cc62" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#7ceeff" stop-opacity="0"/>
    </radialGradient>
  </defs>

  <!-- Subtle central 8-point celestial rose behind tempo numeral -->
  <g stroke="currentColor" stroke-width="0.5" opacity="0.22">
    <line x1="22" y1="11.5" x2="22" y2="32.5"/>
    <line x1="11.5" y1="22" x2="32.5" y2="22"/>
    <line x1="15.0" y1="15.0" x2="29.0" y2="29.0"/>
    <line x1="29.0" y1="15.0" x2="15.0" y2="29.0"/>
  </g>

  <!-- Outer engraved celestial rim + delicate cardinal hairlines -->
  <circle cx="22" cy="22" r="19.6" fill="none" stroke="currentColor" stroke-width="0.65" opacity="0.46"/>
  <circle cx="22" cy="22" r="16.4" fill="none" stroke="currentColor" stroke-width="0.75" opacity="0.72"/>
  <circle cx="22" cy="22" r="12.6" fill="none" stroke="currentColor" stroke-width="0.45" stroke-dasharray="1.4 2.2" opacity="0.42"/>

  <!-- Cardinal astrolabe finials (N/E/S/W) -->
  <g fill="currentColor" opacity="0.68">
    <polygon points="22,0.8 23.1,2.3 22,3.8 20.9,2.3"/>
    <polygon points="22,40.2 23.1,41.7 22,43.2 20.9,41.7"/>
    <line x1="1.0" y1="22" x2="3.4" y2="22" stroke="currentColor" stroke-width="0.75"/>
    <line x1="40.6" y1="22" x2="43.0" y2="22" stroke="currentColor" stroke-width="0.75"/>
  </g>

  <!-- Tilted armillary ecliptic ring (rotates subtly when playing via CSS) -->
  <g class="eso-astrolabe-orbit">
    <ellipse cx="22" cy="22" rx="16.2" ry="6.2" fill="none" stroke="currentColor" stroke-width="0.55" opacity="0.34" transform="rotate(-24 22 22)"/>
    <!-- Tiny waxing crescent crest riding the armillary rim -->
    <path d="M34.6 13.6 A2.1 2.1 0 1 0 34.6 17.2 A1.7 1.7 0 1 1 34.6 13.6 Z" fill="var(--ink-gold, #e8c468)" opacity="0.78"/>
  </g>

  <!-- Midnight-vellum medallion backing behind tempo numeral so compass rays never clash -->
  <circle cx="22" cy="22" r="9.5" fill="var(--bg-gallery, #040b11)" fill-opacity="0.86" stroke="currentColor" stroke-width="0.45" stroke-opacity="0.30"/>

  <!-- Orbiting tempo phase markers -->
  <g class="eso-astrolabe-phases">
    ${phaseNodes.join("")}
  </g>
</svg>`;
}

// ---------------------------------------------------------------------------
// 6. Sky Veil / Constellation Visibility Sigils (`svgSkyVeilGlyph`)
//    Modes:
//      - "figures": Illuminated constellation star-web & mythological figure arc
//      - "veiled":  Half-eclipsed constellation lattice parted by crescent veil
//      - "stars":   Pure radiant 8-point starlight cluster (no constellation lines)
// ---------------------------------------------------------------------------
export function svgSkyVeilGlyph(mode = "figures", { size = 16, className = "" } = {}) {
  const m = normalizeKey(mode);
  let inner = "";
  let variant = "figures";

  if (m === "veiled" || m === "dim" || m === "dimmed") {
    variant = "veiled";
    inner = `
      <path d="M4.6 15.8 L9.8 8.2 L16.2 10.6 L19.4 6.2" fill="none" stroke="currentColor" stroke-width="0.9" stroke-dasharray="1.8 1.8" opacity="0.52"/>
      <circle cx="4.6" cy="15.8" r="1.2" fill="currentColor" opacity="0.55"/>
      <circle cx="9.8" cy="8.2" r="1.45" fill="currentColor" opacity="0.72"/>
      <circle cx="19.4" cy="6.2" r="1.15" fill="currentColor" opacity="0.55"/>
      <path d="M18.6 12.2 A5.2 5.2 0 1 0 18.6 20.6 A4.2 4.2 0 1 1 18.6 12.2 Z" fill="currentColor" opacity="0.92"/>
      <line x1="4.0" y1="20.0" x2="20.0" y2="4.0" stroke="currentColor" stroke-width="0.75" opacity="0.38"/>
    `;
  } else if (m === "planets" || m === "planetary") {
    variant = "planets";
    inner = `
      <circle cx="12.0" cy="12.0" r="4.1" fill="none" stroke="currentColor" stroke-width="1.25"/>
      <ellipse cx="12.0" cy="12.0" rx="9.2" ry="3.2" transform="rotate(-24 12 12)" fill="none" stroke="currentColor" stroke-width="0.95" opacity="0.88"/>
      <circle cx="12.0" cy="12.0" r="1.4" fill="currentColor"/>
      <circle cx="18.6" cy="7.2" r="1.2" fill="currentColor" opacity="0.9"/>
    `;
  } else if (m === "stars" || m === "starsonly" || m === "pure") {
    variant = "stars";
    inner = `
      <path d="M12.0 3.2 Q12.5 11.4 20.8 12.0 Q12.5 12.6 12.0 20.8 Q11.5 12.6 3.2 12.0 Q11.5 11.4 12.0 3.2 Z" fill="currentColor"/>
      <line x1="7.4" y1="7.4" x2="16.6" y2="16.6" stroke="currentColor" stroke-width="0.75" opacity="0.72"/>
      <line x1="16.6" y1="7.4" x2="7.4" y2="16.6" stroke="currentColor" stroke-width="0.75" opacity="0.72"/>
      <circle cx="5.2" cy="5.8" r="1.05" fill="currentColor" opacity="0.85"/>
      <circle cx="18.8" cy="6.2" r="0.85" fill="currentColor" opacity="0.75"/>
      <circle cx="18.2" cy="18.6" r="1.15" fill="currentColor" opacity="0.88"/>
      <circle cx="5.8" cy="18.0" r="0.75" fill="currentColor" opacity="0.65"/>
    `;
  } else {
    variant = "figures";
    inner = `
      <path d="M4.2 14.8 C7.8 5.2 16.4 4.8 19.8 14.4" fill="none" stroke="currentColor" stroke-width="0.75" stroke-dasharray="1.3 1.5" opacity="0.48"/>
      <polyline points="4.8,16.8 9.2,9.2 14.6,11.6 19.2,6.4" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round"/>
      <line x1="9.2" y1="9.2" x2="11.8" y2="18.2" stroke="currentColor" stroke-width="0.95" opacity="0.82"/>
      <path d="M9.2 6.6 Q9.45 8.95 11.8 9.2 Q9.45 9.45 9.2 11.8 Q8.95 9.45 6.6 9.2 Q8.95 8.95 9.2 6.6 Z" fill="currentColor"/>
      <circle cx="4.8" cy="16.8" r="1.35" fill="currentColor"/>
      <circle cx="14.6" cy="11.6" r="1.35" fill="currentColor"/>
      <circle cx="19.2" cy="6.4" r="1.45" fill="currentColor"/>
      <circle cx="11.8" cy="18.2" r="1.1" fill="currentColor" opacity="0.85"/>
    `;
  }

  return wrapEngraved24(inner, {
    size,
    glowing: false,
    kindClass: `eso-glyph--veil eso-glyph--veil-${variant}`,
    className,
  });
}

// ---------------------------------------------------------------------------
// 7. Engraved Horizontal Tarot Divider (`svgTarotDivider`)
//    Fine-line horizontal rule with tapered ends & centered celestial motif
//    (`star`, `crescent`, `diamond`, `sun`).
// ---------------------------------------------------------------------------
export function svgTarotDivider({ motif = "star", width = 180, className = "" } = {}) {
  const m = normalizeKey(motif);
  const gradL = uid("div-l");
  const gradR = uid("div-r");
  const cls = joinClasses("eso-divider", `eso-divider--${m || "star"}`, className);

  let centerOrnament = "";
  if (m === "crescent") {
    centerOrnament = `
      <path d="M84.4 4.2 A3.6 3.6 0 1 0 84.4 11.8 A2.9 2.9 0 1 1 84.4 4.2 Z" fill="currentColor" opacity="0.85"/>
      <polygon points="90,4.6 92.6,8 90,11.4 87.4,8" fill="none" stroke="currentColor" stroke-width="0.85"/>
      <circle cx="90" cy="8" r="0.9" fill="currentColor"/>
      <path d="M95.6 4.2 A3.6 3.6 0 1 1 95.6 11.8 A2.9 2.9 0 1 0 95.6 4.2 Z" fill="currentColor" opacity="0.85"/>
    `;
  } else if (m === "diamond") {
    centerOrnament = `
      <polygon points="90,3.2 95.2,8 90,12.8 84.8,8" fill="none" stroke="currentColor" stroke-width="0.85"/>
      <polygon points="90,5.6 92.4,8 90,10.4 87.6,8" fill="currentColor" opacity="0.85"/>
      <circle cx="79.5" cy="8" r="0.8" fill="currentColor" opacity="0.65"/>
      <circle cx="100.5" cy="8" r="0.8" fill="currentColor" opacity="0.65"/>
    `;
  } else if (m === "sun") {
    centerOrnament = `
      <circle cx="90" cy="8" r="2.2" fill="currentColor"/>
      <g stroke="currentColor" stroke-width="0.75" stroke-linecap="round">
        <line x1="90" y1="2.4" x2="90" y2="4.4"/>
        <line x1="90" y1="11.6" x2="90" y2="13.6"/>
        <line x1="84.4" y1="8" x2="86.4" y2="8"/>
        <line x1="93.6" y1="8" x2="95.6" y2="8"/>
        <line x1="86.2" y1="4.2" x2="87.4" y2="5.4"/>
        <line x1="92.6" y1="10.6" x2="93.8" y2="11.8"/>
        <line x1="93.8" y1="4.2" x2="92.6" y2="5.4"/>
        <line x1="87.4" y1="10.6" x2="86.2" y2="11.8"/>
      </g>
    `;
  } else {
    centerOrnament = `
      <path d="M90 2.2 Q90.5 7.4 95.8 8 Q90.5 8.6 90 13.8 Q89.5 8.6 84.2 8 Q89.5 7.4 90 2.2 Z" fill="currentColor"/>
      <circle cx="80.2" cy="8" r="0.9" fill="currentColor" opacity="0.7"/>
      <circle cx="99.8" cy="8" r="0.9" fill="currentColor" opacity="0.7"/>
    `;
  }

  return `<svg class="${escAttr(cls)}" viewBox="0 0 180 16" width="${width}" height="16" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="${gradL}" gradientUnits="userSpaceOnUse" x1="4" y1="8" x2="75" y2="8">
      <stop offset="0%" stop-color="currentColor" stop-opacity="0.06"/>
      <stop offset="35%" stop-color="currentColor" stop-opacity="0.54"/>
      <stop offset="100%" stop-color="currentColor" stop-opacity="0.86"/>
    </linearGradient>
    <linearGradient id="${gradR}" gradientUnits="userSpaceOnUse" x1="105" y1="8" x2="176" y2="8">
      <stop offset="0%" stop-color="currentColor" stop-opacity="0.86"/>
      <stop offset="65%" stop-color="currentColor" stop-opacity="0.54"/>
      <stop offset="100%" stop-color="currentColor" stop-opacity="0.06"/>
    </linearGradient>
  </defs>
  <rect x="4" y="7.55" width="71" height="0.9" fill="url(#${gradL})"/>
  <rect x="105" y="7.55" width="71" height="0.9" fill="url(#${gradR})"/>
  <line x1="4" y1="5.6" x2="4" y2="10.4" stroke="currentColor" stroke-width="0.7" opacity="0.46"/>
  <line x1="176" y1="5.6" x2="176" y2="10.4" stroke="currentColor" stroke-width="0.7" opacity="0.46"/>
  ${centerOrnament}
</svg>`;
}

// ---------------------------------------------------------------------------
// 8. Notched Engraved Tarot Frame Corners (`svgTarotCorner`, `svgTarotFrameCorners`)
//    Each corner is a fixed-aspect 22x22 SVG anchored cleanly to its plate
//    corner so double-hairline notches & 4-point corner stars NEVER stretch.
// ---------------------------------------------------------------------------
const CORNER_TRANSFORMS = Object.freeze({
  tl: "",
  tr: "translate(24 0) scale(-1 1)",
  bl: "translate(0 24) scale(1 -1)",
  br: "translate(24 24) scale(-1 -1)",
});

export function svgTarotCorner(pos = "tl", { size = 20, className = "" } = {}) {
  const key = CORNER_TRANSFORMS[pos] !== undefined ? pos : "tl";
  const xform = CORNER_TRANSFORMS[key] ? ` transform="${CORNER_TRANSFORMS[key]}"` : "";
  const cls = joinClasses("tarot-corner-svg", `tarot-corner-svg--${key}`, className);

  return `<svg class="${escAttr(cls)}" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" focusable="false">
  <g${xform}>
    <!-- Outer engraved miter bracket -->
    <polyline points="1,19 1,1 19,1" fill="none" stroke="currentColor" stroke-width="1.05" opacity="0.88"/>
    <!-- Inner stepped tarot notch hairline -->
    <path d="M4.5,19 L4.5,8.5 L8.5,8.5 L8.5,4.5 L19,4.5" fill="none" stroke="currentColor" stroke-width="0.72" opacity="0.62"/>
    <!-- Tiny 4-point corner star nestled inside the notch -->
    <path d="M4.6,2.1 Q4.85,4.35 7.1,4.6 Q4.85,4.85 4.6,7.1 Q4.35,4.85 2.1,4.6 Q4.35,4.35 4.6,2.1 Z" fill="currentColor" opacity="0.92"/>
    <!-- Micro finial dots terminating inner rules -->
    <circle cx="19.5" cy="4.5" r="0.65" fill="currentColor" opacity="0.58"/>
    <circle cx="4.5" cy="19.5" r="0.65" fill="currentColor" opacity="0.58"/>
  </g>
</svg>`;
}

export function svgTarotFrameCorners({ size = 20, className = "" } = {}) {
  const cls = joinClasses("tarot-frame-corners", className);
  return `<span class="${escAttr(cls)}" aria-hidden="true">${svgTarotCorner("tl", { size })}${svgTarotCorner("tr", { size })}${svgTarotCorner("bl", { size })}${svgTarotCorner("br", { size })}</span>`;
}

// ---------------------------------------------------------------------------
// 9. Minimal 19th-Century Copperplate UI Glyphs (`svgUiGlyph`, `UI_GLYPH_NAMES`)
//    Uniform 20x20 viewBox, crisp hairline strokes (1.05–1.25), strictly
//    `currentColor` with zero hardcoded colors so Indigo, Gilded Obsidian, and
//    Archival Rag palettes harmonize automatically.
// ---------------------------------------------------------------------------
export const UI_GLYPH_NAMES = Object.freeze([
  "tarot",
  "sky",
  "relief3d",
  "reading",
  "aspects",
  "chart",
  "wheel",
  "ephemeris",
  "retrograde",
  "belowHorizon",
  "time",
  "guide",
  "soundOn",
  "soundOff",
  "share",
  "theme",
  "fullscreen",
  "hideUi",
]);

const UI_GLYPH_ALIASES = Object.freeze({
  tarot: "tarot",
  card: "tarot",
  intro: "tarot",
  sky: "sky",
  explorer: "sky",
  planisphere: "sky",
  relief3d: "relief3d",
  "3d": "relief3d",
  relief: "relief3d",
  reading: "reading",
  scroll: "reading",
  daily: "reading",
  oracle: "reading",
  saved: "saved",
  keepsake: "saved",
  bookmark: "saved",
  aspects: "aspects",
  aspect: "aspects",
  chart: "chart",
  natal: "chart",
  mychart: "chart",
  wheel: "wheel",
  natalwheel: "wheel",
  radix: "wheel",
  biwheel: "wheel",
  astrolabe: "wheel",
  ephemeris: "ephemeris",
  ledger: "ephemeris",
  table: "ephemeris",
  retrograde: "retrograde",
  rx: "retrograde",
  belowhorizon: "belowHorizon",
  nadir: "belowHorizon",
  hidden: "belowHorizon",
  time: "time",
  timeline: "time",
  chronometer: "time",
  guide: "guide",
  tour: "guide",
  play: "guide",
  soundon: "soundOn",
  audioon: "soundOn",
  chime: "soundOn",
  soundoff: "soundOff",
  audiooff: "soundOff",
  muted: "soundOff",
  share: "share",
  export: "share",
  theme: "theme",
  finish: "theme",
  palette: "theme",
  fullscreen: "fullscreen",
  expand: "fullscreen",
  hideui: "hideUi",
  eye: "hideUi",
  clean: "hideUi",
});

const UI_GLYPH_PATHS_20 = Object.freeze({
  tarot: `
    <path d="M5.4 2.0 L14.6 2.0 L16.2 3.6 L16.2 16.4 L14.6 18.0 L5.4 18.0 L3.8 16.4 L3.8 3.6 Z" fill="none" stroke="currentColor" stroke-width="1.15" stroke-linejoin="round"/>
    <circle cx="5.7" cy="3.9" r="0.55" fill="currentColor" opacity="0.65"/>
    <circle cx="14.3" cy="3.9" r="0.55" fill="currentColor" opacity="0.65"/>
    <circle cx="5.7" cy="16.1" r="0.55" fill="currentColor" opacity="0.65"/>
    <circle cx="14.3" cy="16.1" r="0.55" fill="currentColor" opacity="0.65"/>
    <path d="M10.0 5.0 Q10.35 7.85 13.1 8.2 Q10.35 8.55 10.0 11.4 Q9.65 8.55 6.9 8.2 Q9.65 7.85 10.0 5.0 Z" fill="currentColor"/>
    <path d="M7.5 13.2 A2.7 2.7 0 0 0 12.5 13.2 A2.35 2.35 0 0 1 7.5 13.2 Z" fill="currentColor" opacity="0.88"/>
  `,
  sky: `
    <circle cx="10" cy="10" r="7.4" fill="none" stroke="currentColor" stroke-width="1.15"/>
    <line x1="10" y1="1.6" x2="10" y2="5.1" stroke="currentColor" stroke-width="1.05" stroke-linecap="round"/>
    <line x1="10" y1="14.9" x2="10" y2="18.4" stroke="currentColor" stroke-width="1.05" stroke-linecap="round"/>
    <line x1="1.6" y1="10" x2="5.1" y2="10" stroke="currentColor" stroke-width="1.05" stroke-linecap="round"/>
    <line x1="14.9" y1="10" x2="18.4" y2="10" stroke="currentColor" stroke-width="1.05" stroke-linecap="round"/>
    <path d="M10 6.2 Q10.4 9.6 13.8 10 Q10.4 10.4 10 13.8 Q9.6 10.4 6.2 10 Q9.6 9.6 10 6.2 Z" fill="currentColor"/>
    <circle cx="6.2" cy="6.2" r="0.65" fill="currentColor" opacity="0.72"/>
    <circle cx="13.9" cy="13.8" r="0.55" fill="currentColor" opacity="0.65"/>
  `,
  relief3d: `
    <ellipse cx="10" cy="10.4" rx="7.9" ry="4.0" fill="none" stroke="currentColor" stroke-width="1.18"/>
    <path d="M2.2 10.8 L2.2 12.5 A7.8 3.9 0 0 0 17.8 12.5 L17.8 10.8" fill="none" stroke="currentColor" stroke-width="1.05" stroke-linecap="round" opacity="0.68"/>
    <ellipse cx="10" cy="10.1" rx="4.4" ry="2.0" fill="none" stroke="currentColor" stroke-width="1.05" opacity="0.80"/>
    <line x1="10" y1="3.4" x2="10" y2="10.1" stroke="currentColor" stroke-width="1.05" stroke-linecap="round" opacity="0.75"/>
    <line x1="10" y1="14.6" x2="10" y2="17.4" stroke="currentColor" stroke-width="1.05" stroke-linecap="round" opacity="0.54"/>
    <path d="M10 1.4 Q10.28 2.92 11.8 3.2 Q10.28 3.48 10 5.0 Q9.72 3.48 8.2 3.2 Q9.72 2.92 10 1.4 Z" fill="currentColor"/>
    <circle cx="10" cy="10.1" r="0.85" fill="currentColor"/>
  `,
  reading: `
    <path d="M5.2 3.2 H14.8 C16.2 3.2 17.2 4.1 17.2 5.3 C17.2 6.5 16.2 7.3 14.8 7.3 H14.2 V14.6 C14.2 16.0 13.3 17.0 11.9 17.0 H4.6 C3.4 17.0 2.6 16.1 2.6 15.0 C2.6 13.9 3.4 13.1 4.6 13.1 H5.4 V5.4 C5.4 4.1 6.2 3.2 7.4 3.2" fill="currentColor" fill-opacity="0.10" stroke="currentColor" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M5.2 3.2 C3.9 3.2 3.1 4.1 3.1 5.3 C3.1 6.4 3.9 7.2 5.2 7.2 H5.4" fill="none" stroke="currentColor" stroke-width="1.15" stroke-linecap="round"/>
    <line x1="7.4" y1="7.4" x2="12.2" y2="7.4" stroke="currentColor" stroke-width="1.05" stroke-linecap="round" opacity="0.82"/>
    <line x1="7.4" y1="10.0" x2="12.2" y2="10.0" stroke="currentColor" stroke-width="1.05" stroke-linecap="round" opacity="0.68"/>
    <line x1="7.4" y1="12.6" x2="10.8" y2="12.6" stroke="currentColor" stroke-width="1.05" stroke-linecap="round" opacity="0.54"/>
    <circle cx="15.0" cy="5.2" r="0.65" fill="currentColor" opacity="0.8"/>
  `,
  saved: `
    <path d="M5.2 2.8 H14.8 V17.2 L10 13.6 L5.2 17.2 Z" fill="currentColor" fill-opacity="0.12" stroke="currentColor" stroke-width="1.18" stroke-linejoin="round"/>
    <path d="M10 5.6 L10.7 7.6 L12.7 8.3 L10.7 9.0 L10 11.0 L9.3 9.0 L7.3 8.3 L9.3 7.6 Z" fill="currentColor"/>
  `,
  aspects: `
    <circle cx="10" cy="10" r="7.8" fill="none" stroke="currentColor" stroke-width="1.15"/>
    <polygon points="10,2.2 16.75,6.1 16.75,13.9 10,17.8 3.25,13.9 3.25,6.1" fill="none" stroke="currentColor" stroke-width="1.05" stroke-linejoin="round" opacity="0.56"/>
    <polygon points="10,2.2 16.75,13.9 3.25,13.9" fill="currentColor" fill-opacity="0.10" stroke="currentColor" stroke-width="1.18" stroke-linejoin="round"/>
    <circle cx="10" cy="2.2" r="1.05" fill="currentColor"/>
    <circle cx="16.75" cy="13.9" r="1.05" fill="currentColor"/>
    <circle cx="3.25" cy="13.9" r="1.05" fill="currentColor"/>
  `,
  chart: `
    <circle cx="10" cy="10" r="7.8" fill="none" stroke="currentColor" stroke-width="1.15"/>
    <circle cx="10" cy="10" r="4.9" fill="none" stroke="currentColor" stroke-width="1.05" opacity="0.62"/>
    <line x1="10" y1="2.2" x2="10" y2="5.1" stroke="currentColor" stroke-width="1.1" stroke-linecap="round"/>
    <line x1="10" y1="14.9" x2="10" y2="17.8" stroke="currentColor" stroke-width="1.1" stroke-linecap="round"/>
    <line x1="2.2" y1="10" x2="5.1" y2="10" stroke="currentColor" stroke-width="1.1" stroke-linecap="round"/>
    <line x1="14.9" y1="10" x2="17.8" y2="10" stroke="currentColor" stroke-width="1.1" stroke-linecap="round"/>
    <line x1="4.5" y1="4.5" x2="6.4" y2="6.4" stroke="currentColor" stroke-width="1.05" stroke-linecap="round" opacity="0.52"/>
    <line x1="15.5" y1="4.5" x2="13.6" y2="6.4" stroke="currentColor" stroke-width="1.05" stroke-linecap="round" opacity="0.52"/>
    <line x1="4.5" y1="15.5" x2="6.4" y2="13.6" stroke="currentColor" stroke-width="1.05" stroke-linecap="round" opacity="0.52"/>
    <line x1="15.5" y1="15.5" x2="13.6" y2="13.6" stroke="currentColor" stroke-width="1.05" stroke-linecap="round" opacity="0.52"/>
    <circle cx="10" cy="10" r="2.15" fill="none" stroke="currentColor" stroke-width="1.15"/>
    <circle cx="10" cy="10" r="0.9" fill="currentColor"/>
  `,
  wheel: `
    <circle cx="10" cy="10" r="8.2" fill="none" stroke="currentColor" stroke-width="1.15"/>
    <circle cx="10" cy="10" r="5.6" fill="none" stroke="currentColor" stroke-width="0.95" opacity="0.72"/>
    <line x1="1.8" y1="10" x2="4.4" y2="10" stroke="currentColor" stroke-width="1.15" stroke-linecap="round"/>
    <line x1="15.6" y1="10" x2="18.2" y2="10" stroke="currentColor" stroke-width="1.15" stroke-linecap="round"/>
    <line x1="10" y1="1.8" x2="10" y2="4.4" stroke="currentColor" stroke-width="1.05" stroke-linecap="round"/>
    <line x1="10" y1="15.6" x2="10" y2="18.2" stroke="currentColor" stroke-width="1.05" stroke-linecap="round"/>
    <polygon points="10,4.6 14.7,12.7 5.3,12.7" fill="none" stroke="currentColor" stroke-width="0.95" stroke-linejoin="round" opacity="0.88"/>
    <line x1="5.2" y1="7.2" x2="14.8" y2="12.8" stroke="currentColor" stroke-width="0.85" stroke-dasharray="1.6 1.4" opacity="0.72"/>
    <circle cx="10" cy="10" r="1.25" fill="currentColor"/>
  `,
  ephemeris: `
    <rect x="2.6" y="2.6" width="14.8" height="14.8" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.15"/>
    <line x1="2.6" y1="6.4" x2="17.4" y2="6.4" stroke="currentColor" stroke-width="1.05" opacity="0.82"/>
    <line x1="7.8" y1="6.4" x2="7.8" y2="17.4" stroke="currentColor" stroke-width="1.05" opacity="0.52"/>
    <line x1="2.6" y1="10.2" x2="17.4" y2="10.2" stroke="currentColor" stroke-width="1.05" opacity="0.36"/>
    <line x1="2.6" y1="13.8" x2="17.4" y2="13.8" stroke="currentColor" stroke-width="1.05" opacity="0.36"/>
    <circle cx="5.2" cy="4.5" r="0.7" fill="currentColor" opacity="0.82"/>
    <line x1="9.6" y1="4.5" x2="15.0" y2="4.5" stroke="currentColor" stroke-width="1.05" stroke-linecap="round" opacity="0.72"/>
    <path d="M9.6 15.4 C11.4 13.0 13.0 11.4 15.4 9.0" fill="none" stroke="currentColor" stroke-width="1.05" stroke-linecap="round" opacity="0.72"/>
    <circle cx="12.6" cy="11.9" r="1.4" fill="currentColor"/>
  `,
  retrograde: `
    <path d="M2.2 14.6 C6.0 14.6 12.8 13.8 14.4 10.6 C15.6 8.2 13.6 5.2 10.0 5.2 C6.8 5.2 5.4 8.0 6.8 10.4 C8.4 13.1 12.6 14.6 17.6 14.6" fill="none" stroke="currentColor" stroke-width="1.18" stroke-linecap="round"/>
    <polyline points="11.5,3.4 9.1,5.2 11.5,7.0" fill="none" stroke="currentColor" stroke-width="1.12" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="14.4" cy="10.4" r="1.2" fill="currentColor"/>
    <circle cx="6.4" cy="9.6" r="0.65" fill="currentColor" opacity="0.70"/>
  `,
  belowHorizon: `
    <path d="M6.4 7.0 A4.4 4.4 0 0 1 13.6 7.0" fill="none" stroke="currentColor" stroke-width="1.05" stroke-dasharray="1.4 1.8" stroke-linecap="round" opacity="0.38"/>
    <line x1="2.2" y1="8.8" x2="17.8" y2="8.8" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
    <circle cx="2.2" cy="8.8" r="0.65" fill="currentColor" opacity="0.72"/>
    <circle cx="17.8" cy="8.8" r="0.65" fill="currentColor" opacity="0.72"/>
    <path d="M5.6 8.8 A4.4 4.4 0 0 0 14.4 8.8" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
    <circle cx="10" cy="10.9" r="0.85" fill="currentColor" opacity="0.85"/>
    <line x1="10" y1="14.8" x2="10" y2="17.6" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" opacity="0.82"/>
    <line x1="6.3" y1="13.6" x2="4.6" y2="15.8" stroke="currentColor" stroke-width="1.05" stroke-linecap="round" opacity="0.64"/>
    <line x1="13.7" y1="13.6" x2="15.4" y2="15.8" stroke="currentColor" stroke-width="1.05" stroke-linecap="round" opacity="0.64"/>
  `,
  time: `
    <circle cx="10" cy="10.4" r="7.3" fill="none" stroke="currentColor" stroke-width="1.15"/>
    <line x1="8.2" y1="1.8" x2="11.8" y2="1.8" stroke="currentColor" stroke-width="1.12" stroke-linecap="round"/>
    <line x1="10" y1="1.8" x2="10" y2="3.1" stroke="currentColor" stroke-width="1.05" stroke-linecap="round"/>
    <line x1="2.7" y1="10.4" x2="4.1" y2="10.4" stroke="currentColor" stroke-width="1.05" stroke-linecap="round" opacity="0.60"/>
    <line x1="15.9" y1="10.4" x2="17.3" y2="10.4" stroke="currentColor" stroke-width="1.05" stroke-linecap="round" opacity="0.60"/>
    <path d="M6.8 6.4 L13.2 6.4 L10 10.4 L13.2 14.4 L6.8 14.4 L10 10.4 Z" fill="currentColor" fill-opacity="0.12" stroke="currentColor" stroke-width="1.12" stroke-linejoin="round"/>
    <circle cx="10" cy="10.4" r="0.85" fill="currentColor"/>
  `,
  guide: `
    <circle cx="10" cy="10" r="7.7" fill="none" stroke="currentColor" stroke-width="1.12" opacity="0.88"/>
    <circle cx="10" cy="2.3" r="0.95" fill="currentColor"/>
    <line x1="17.7" y1="10" x2="16.3" y2="10" stroke="currentColor" stroke-width="1.05" stroke-linecap="round" opacity="0.52"/>
    <line x1="10" y1="17.7" x2="10" y2="16.3" stroke="currentColor" stroke-width="1.05" stroke-linecap="round" opacity="0.52"/>
    <line x1="2.3" y1="10" x2="3.7" y2="10" stroke="currentColor" stroke-width="1.05" stroke-linecap="round" opacity="0.52"/>
    <polygon points="8.0,6.4 14.2,10.0 8.0,13.6" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.18" stroke-linejoin="round"/>
  `,
  soundOn: `
    <circle cx="7.0" cy="10.0" r="3.9" fill="currentColor" fill-opacity="0.12" stroke="currentColor" stroke-width="1.18"/>
    <circle cx="7.0" cy="10.0" r="1.05" fill="currentColor"/>
    <line x1="7.0" y1="4.0" x2="7.0" y2="6.1" stroke="currentColor" stroke-width="1.05" stroke-linecap="round" opacity="0.72"/>
    <path d="M12.9 7.2 A4.2 4.2 0 0 1 12.9 12.8" fill="none" stroke="currentColor" stroke-width="1.12" stroke-linecap="round"/>
    <path d="M15.4 4.8 A7.2 7.2 0 0 1 15.4 15.2" fill="none" stroke="currentColor" stroke-width="1.08" stroke-linecap="round" opacity="0.78"/>
  `,
  soundOff: `
    <circle cx="8.2" cy="10.0" r="3.9" fill="none" stroke="currentColor" stroke-width="1.15" opacity="0.76"/>
    <circle cx="8.2" cy="10.0" r="0.95" fill="currentColor" opacity="0.60"/>
    <line x1="8.2" y1="4.0" x2="8.2" y2="6.1" stroke="currentColor" stroke-width="1.05" stroke-linecap="round" opacity="0.58"/>
    <path d="M14.0 7.5 A3.9 3.9 0 0 1 14.0 12.5" fill="none" stroke="currentColor" stroke-width="1.05" stroke-linecap="round" opacity="0.34"/>
    <line x1="3.0" y1="16.6" x2="16.8" y2="3.4" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
  `,
  share: `
    <line x1="10" y1="14.2" x2="10" y2="3.2" stroke="currentColor" stroke-width="1.18" stroke-linecap="round"/>
    <polyline points="6.6,6.6 10,3.0 13.4,6.6" fill="none" stroke="currentColor" stroke-width="1.18" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M4.2 12.4 L4.2 15.6 C4.2 16.4 4.8 17.0 5.6 17.0 L14.4 17.0 C15.2 17.0 15.8 16.4 15.8 15.6 L15.8 12.4" fill="none" stroke="currentColor" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="4.2" cy="10.4" r="0.75" fill="currentColor" opacity="0.78"/>
    <circle cx="15.8" cy="10.4" r="0.75" fill="currentColor" opacity="0.78"/>
  `,
  theme: `
    <circle cx="10" cy="10" r="4.8" fill="none" stroke="currentColor" stroke-width="1.18"/>
    <path d="M10 5.2 A4.8 4.8 0 0 1 10 14.8 Z" fill="currentColor" fill-opacity="0.82"/>
    <path d="M4.0 6.6 A4.6 4.6 0 0 0 4.0 13.4" fill="none" stroke="currentColor" stroke-width="1.08" stroke-linecap="round" opacity="0.68"/>
    <path d="M16.0 6.6 A4.6 4.6 0 0 1 16.0 13.4" fill="none" stroke="currentColor" stroke-width="1.08" stroke-linecap="round" opacity="0.68"/>
    <circle cx="10" cy="2.6" r="0.7" fill="currentColor" opacity="0.72"/>
    <circle cx="10" cy="17.4" r="0.7" fill="currentColor" opacity="0.72"/>
  `,
  fullscreen: `
    <polyline points="2.8,7.2 2.8,2.8 7.2,2.8" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>
    <polyline points="12.8,2.8 17.2,2.8 17.2,7.2" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>
    <polyline points="17.2,12.8 17.2,17.2 12.8,17.2" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>
    <polyline points="7.2,17.2 2.8,17.2 2.8,12.8" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="10" cy="10" r="0.85" fill="currentColor" opacity="0.65"/>
  `,
  hideUi: `
    <path d="M2.0 10.0 C4.4 6.0 7.2 5.2 10.0 5.2 C12.8 5.2 15.6 6.0 18.0 10.0 C15.6 14.0 12.8 14.8 10.0 14.8 C7.2 14.8 4.4 14.0 2.0 10.0 Z" fill="none" stroke="currentColor" stroke-width="1.18" stroke-linejoin="round"/>
    <circle cx="10" cy="10" r="2.9" fill="none" stroke="currentColor" stroke-width="1.12"/>
    <circle cx="10" cy="10" r="1.15" fill="currentColor"/>
    <line x1="10" y1="2.2" x2="10" y2="3.6" stroke="currentColor" stroke-width="1.05" stroke-linecap="round" opacity="0.72"/>
    <line x1="6.4" y1="3.1" x2="7.1" y2="4.3" stroke="currentColor" stroke-width="1.05" stroke-linecap="round" opacity="0.56"/>
    <line x1="13.6" y1="3.1" x2="12.9" y2="4.3" stroke="currentColor" stroke-width="1.05" stroke-linecap="round" opacity="0.56"/>
    <line x1="10" y1="16.4" x2="10" y2="17.8" stroke="currentColor" stroke-width="1.05" stroke-linecap="round" opacity="0.56"/>
  `,
});

export function svgUiGlyph(name, { size = 16, className = "" } = {}) {
  const key = UI_GLYPH_ALIASES[normalizeKey(name)] || "sky";
  const slug = key.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
  const paths = UI_GLYPH_PATHS_20[key] || UI_GLYPH_PATHS_20.sky;
  const cls = joinClasses("eso-glyph", "eso-ui-glyph", `eso-ui-glyph--${slug}`, className);

  return `<svg class="${escAttr(cls)}" viewBox="0 0 20 20" width="${size}" height="${size}" aria-hidden="true" focusable="false">${paths}</svg>`;
}

// ---------------------------------------------------------------------------
// Ergonomic Aliases (supporting both canonical & shorthand imports)
// ---------------------------------------------------------------------------
export const svgSunGlow = svgRadiantSun;
export const svgMoonLuminous = svgLuminousMoon;
export const svgPlanetGlyph = svgBodyGlyph;
export const svgAngleGlyph = svgBodyGlyph;
export const svgTempoWheel = svgTempoAstrolabe;
export const svgDividerOrnament = svgTarotDivider;
