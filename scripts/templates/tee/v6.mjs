/**
 * Pathfindr Map of the Heavens — Pluggable Tee Template: V6 (Default Canonical)
 * ==============================================================================
 * Encapsulates the verified V6 aesthetic (V4 4x4 Arcane Magic Square Front +
 * V6 Live WebGL Constellation-Name Sky Disc without Figure Art + Arched Crown +
 * Borderless Open-Rule EPHEMERIS NATALIS Back) as a cleanly swappable template module.
 *
 * Future visual iterations (v7, v8, ...) can be added alongside this file and
 * registered in `scripts/templates/tee/index.mjs` without modifying personalization
 * parsing, geocoding, Printify API orchestration, or worker queues.
 */
import {
  ALCHEMY_ELEMENTS,
  buildConstellationSanctumSvg,
  sigil24,
  starPolygonSvgPoints,
  wrapStandaloneFontHtml,
} from "./shared.mjs";

export const TEMPLATE_ID = "v6";
export const TEMPLATE_VERSION = "6.0.0";

export function getPalette(theme) {
  return theme === "dark"
    ? {
        id: "dark",
        hi: "#fae08c",
        main: "#eecb72",
        art: "#e4bc62",
        artSec: "#c79e4d",
        rule: "#cca654",
        ruleDim: "#a48440",
        mid: "#cfa853",
        soft: "#9e7f3c",
        rx: "#f8ca72",
        archMain: "#fadd86",
        archSub: "#eec668",
      }
    : {
        id: "light",
        hi: "#171311",
        main: "#261f1a",
        art: "#2b2019",
        artSec: "#664820",
        rule: "#5a3f1c",
        ruleDim: "#815f31",
        mid: "#5c4322",
        soft: "#7c5e34",
        rx: "#6a3020",
        archMain: "#191412",
        archSub: "#4a3519",
      };
}

/**
 * 1. Front Left-Chest 4x4 Arcane Magic Square HTML/SVG (1600 x 1860 px @ 300 DPI)
 */
export function buildFrontHtml(model, theme, { fontBaseUrl } = {}) {
  const P = getPalette(theme);
  const gx0 = 128, gy0 = 258, cell = 336, gSize = cell * 4;
  const sx0 = gx0 + cell, sy0 = gy0 + cell, sSize = cell * 2;

  const cellsSvg = model.magicSquareCells
    .map((item) => {
      const x = gx0 + item.col * cell;
      const y = gy0 + item.row * cell;
      const cx = x + cell * 0.5;
      const houseMarkup = item.house
        ? `<text x="${x + 26}" y="${y + 54}" fill="${P.rule}" font-family="EB Garamond, Georgia, serif" font-size="40" letter-spacing="2">${item.house}</text>`
        : "";
      const rxMarkup = item.rx
        ? `<g transform="translate(${x + cell - 68}, ${y + 20}) scale(2.2)" color="${P.rx}">${sigil24("body", "Retrograde", 1.55)}</g>`
        : "";
      const lumRing = item.isLuminary
        ? `<rect x="${x + 12}" y="${y + 12}" width="${cell - 24}" height="${cell - 24}" fill="none" stroke="${P.ruleDim}" stroke-width="3.4" stroke-dasharray="6 8"/>`
        : "";
      return `
      <g>
        ${lumRing}
        ${houseMarkup}
        ${rxMarkup}
        <g transform="translate(${cx - 122}, ${y + 78}) scale(4.7)" color="${P.hi}">${sigil24("body", item.body, 1.72)}</g>
        <polygon points="${cx},${y + 130} ${cx + 8},${y + 138} ${cx},${y + 146} ${cx - 8},${y + 138}" fill="${P.rule}"/>
        <g transform="translate(${cx + 12}, ${y + 80}) scale(4.55)" color="${P.main}">${sigil24("sign", item.sign, 1.72)}</g>
        <text x="${cx}" y="${y + 296}" text-anchor="middle" fill="${P.hi}" font-family="EB Garamond, Georgia, serif" font-size="65" font-weight="500" letter-spacing="2.5">${item.deg}</text>
      </g>`;
    })
    .join("\n");

  const gridLines = `
    <line x1="${gx0}" y1="${gy0 + cell}" x2="${gx0 + gSize}" y2="${gy0 + cell}" stroke="${P.rule}" stroke-width="5.0"/>
    <line x1="${gx0}" y1="${gy0 + cell * 3}" x2="${gx0 + gSize}" y2="${gy0 + cell * 3}" stroke="${P.rule}" stroke-width="5.0"/>
    <line x1="${gx0}" y1="${gy0 + cell * 2}" x2="${sx0}" y2="${gy0 + cell * 2}" stroke="${P.rule}" stroke-width="5.0"/>
    <line x1="${sx0 + sSize}" y1="${gy0 + cell * 2}" x2="${gx0 + gSize}" y2="${gy0 + cell * 2}" stroke="${P.rule}" stroke-width="5.0"/>
    <line x1="${gx0 + cell}" y1="${gy0}" x2="${gx0 + cell}" y2="${gy0 + gSize}" stroke="${P.rule}" stroke-width="5.0"/>
    <line x1="${gx0 + cell * 3}" y1="${gy0}" x2="${gx0 + cell * 3}" y2="${gy0 + gSize}" stroke="${P.rule}" stroke-width="5.0"/>
    <line x1="${gx0 + cell * 2}" y1="${gy0}" x2="${gx0 + cell * 2}" y2="${sy0}" stroke="${P.rule}" stroke-width="5.0"/>
    <line x1="${gx0 + cell * 2}" y1="${sy0 + sSize}" x2="${gx0 + cell * 2}" y2="${gy0 + gSize}" stroke="${P.rule}" stroke-width="5.0"/>
    <rect x="${sx0 + 14}" y="${sy0 + 14}" width="${sSize - 28}" height="${sSize - 28}" fill="none" stroke="${P.ruleDim}" stroke-width="3.6"/>
    <circle cx="${sx0 + sSize / 2}" cy="${sy0 + sSize / 2}" r="${sSize * 0.44}" fill="none" stroke="${P.ruleDim}" stroke-width="3.1" stroke-dasharray="10 10"/>
  `;

  const sanctumSvg = buildConstellationSanctumSvg(
    model.sunSign,
    sx0 + 24,
    sy0 + 20,
    sSize - 48,
    sSize - 40,
    P,
    "front-v6"
  );
  const corners = [
    [100, 230],
    [1500, 230],
    [100, 1630],
    [1500, 1630],
  ]
    .map(([x, y]) => `<polygon points="${starPolygonSvgPoints(4, x, y, 22)}" fill="${P.hi}"/>`)
    .join("\n");

  const epochLen = model.romanEpoch.length;
  const epochSize = epochLen > 22 ? 60 : epochLen > 18 ? 66 : 72;
  const epochTrack = epochLen > 22 ? 9 : epochLen > 18 ? 11 : 14;

  const footerLen = model.frontFooterCipher.length;
  const footerSize = footerLen > 27 ? 54 : 60;
  const footerTrack = footerLen > 27 ? 7 : 9;

  const svg = `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1860" width="1600" height="1860">
    <text x="800" y="132" text-anchor="middle" fill="${P.hi}" font-family="EB Garamond, Georgia, serif" font-size="${epochSize}" letter-spacing="${epochTrack}">${model.romanEpoch}</text>
    <line x1="210" y1="180" x2="735" y2="180" stroke="${P.rule}" stroke-width="4.4"/>
    <polygon points="${starPolygonSvgPoints(4, 800, 180, 19)}" fill="${P.hi}"/>
    <line x1="865" y1="180" x2="1390" y2="180" stroke="${P.rule}" stroke-width="4.4"/>

    <rect x="100" y="230" width="1400" height="1400" fill="none" stroke="${P.main}" stroke-width="7.0"/>
    <rect x="128" y="258" width="1344" height="1344" fill="none" stroke="${P.rule}" stroke-width="4.4"/>
    ${corners}
    ${gridLines}
    ${sanctumSvg}
    ${cellsSvg}

    <line x1="210" y1="1684" x2="735" y2="1684" stroke="${P.rule}" stroke-width="4.4"/>
    <polygon points="${starPolygonSvgPoints(4, 800, 1684, 19)}" fill="${P.hi}"/>
    <line x1="865" y1="1684" x2="1390" y2="1684" stroke="${P.rule}" stroke-width="4.4"/>
    <text x="800" y="1774" text-anchor="middle" fill="${P.main}" font-family="EB Garamond, Georgia, serif" font-size="${footerSize}" letter-spacing="${footerTrack}">${model.frontFooterCipher}</text>
  </svg>`;

  return wrapStandaloneFontHtml(svg, 1600, 1860, fontBaseUrl);
}

/**
 * 2. Back Arched Coordinate & Epoch Crown HTML/SVG (2600 x 2600 px)
 */
export function buildBackArchHtml(model, theme, { fontBaseUrl } = {}) {
  const P = getPalette(theme);
  const cx = 1300, cy = 1340, r = 1185;
  const pt = (deg) => {
    const a = (deg * Math.PI) / 180;
    return [cx + r * Math.cos(a), cy - r * Math.sin(a)];
  };
  // Generous 68-degree track arcs (~1405 px) centered cleanly on upper-left & upper-right shoulders
  // while startOffset="50%" anchors text symmetrically at ~129 deg and ~51 deg with zero clipping!
  const [lx0, ly0] = pt(163);
  const [lx1, ly1] = pt(95);
  const [rx0, ry0] = pt(85);
  const [rx1, ry1] = pt(17);

  function fitArchText(text, maxArcPx = 1040, baseSize = 68, baseTrack = 10) {
    const len = Math.max(1, text.length);
    // Conservative uppercase serif advance ~0.68 em + letter-spacing
    let size = baseSize;
    let track = baseTrack;
    const estWidth = (sz, tr) => len * (sz * 0.68) + Math.max(0, len - 1) * tr;
    if (estWidth(size, track) > maxArcPx) {
      track = Math.max(4, Math.round(baseTrack * 0.6));
      if (estWidth(size, track) > maxArcPx) {
        size = Math.max(48, Math.floor((maxArcPx - Math.max(0, len - 1) * track) / (len * 0.68)));
      }
    }
    return { size, track };
  }

  const leftText = model.archCoords;
  const rightText = model.archEpoch.length > 27 ? model.archEpoch.replace(/\s{2,}/g, " ") : model.archEpoch;
  const leftFit = fitArchText(leftText, 1020, 68, 11);
  const rightFit = fitArchText(rightText, 1060, 68, 10);

  const svg = `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2600 2600" width="2600" height="2600">
    <defs>
      <path id="arcL" d="M ${lx0.toFixed(1)} ${ly0.toFixed(1)} A ${r} ${r} 0 0 1 ${lx1.toFixed(1)} ${ly1.toFixed(1)}"/>
      <path id="arcR" d="M ${rx0.toFixed(1)} ${ry0.toFixed(1)} A ${r} ${r} 0 0 1 ${rx1.toFixed(1)} ${ry1.toFixed(1)}"/>
    </defs>
    <text fill="${P.archMain}" font-family="EB Garamond, Georgia, serif" font-size="${leftFit.size}" font-weight="500" letter-spacing="${leftFit.track}">
      <textPath href="#arcL" startOffset="50%" text-anchor="middle">${leftText}</textPath>
    </text>
    <text fill="${P.archSub}" font-family="EB Garamond, Georgia, serif" font-size="${rightFit.size}" font-weight="500" letter-spacing="${rightFit.track}">
      <textPath href="#arcR" startOffset="50%" text-anchor="middle">${rightText}</textPath>
    </text>
  </svg>`;

  return wrapStandaloneFontHtml(svg, 2600, 2600, fontBaseUrl);
}

/**
 * 3. Back Borderless Open-Rule EPHEMERIS NATALIS HTML/SVG (2600 x 670 px)
 *    Extracted cleanly from verified V5/V6 proportions (zero outer box walls!)
 */
export function buildBackEphemerisHtml(model, theme, { fontBaseUrl } = {}) {
  const P = getPalette(theme);
  const W = 2600, H = 670;
  const cx = 1300;
  const epX0 = 440, epX1 = 2160;
  const epTopY = 25;

  const colXs = [472, 912, 1352, 1792];
  const rowYs = [218, 346, 468];

  const epGridSvg = model.ephemerisRows
    .map((row, rIdx) => {
      const y = rowYs[rIdx];
      return row
        .map((it, cIdx) => {
          const x = colXs[cIdx];
          const rightTag = it.rx
            ? `<g transform="translate(${x + 308}, ${y - 42}) scale(1.8)" color="${P.rx}">${sigil24("body", "Retrograde", 1.55)}</g>`
            : it.house
              ? `<text x="${x + 314}" y="${y - 6}" fill="${P.mid}" font-family="EB Garamond, Georgia, serif" font-size="28" letter-spacing="2">${it.house}</text>`
              : "";
          return `
        <g>
          <g transform="translate(${x}, ${y - 52}) scale(${it.big ? 2.65 : 2.45})" color="${P.hi}">${sigil24("body", it.body, 1.72)}</g>
          <g transform="translate(${x + 70}, ${y - 50}) scale(${it.big ? 2.45 : 2.3})" color="${P.main}">${sigil24("sign", it.sign, 1.72)}</g>
          <text x="${x + 144}" y="${y - 2}" fill="${P.hi}" font-family="EB Garamond, Georgia, serif" font-size="${it.big ? 50 : 46}" font-weight="${it.big ? 500 : 400}" letter-spacing="1.5">${it.deg}</text>
          ${rightTag}
        </g>`;
        })
        .join("\n");
    })
    .join("\n");

  const elemsSvg = [
    { k: "Fire", n: model.elementTally.Fire, dx: 0 },
    { k: "Air", n: model.elementTally.Air, dx: 108 },
    { k: "Earth", n: model.elementTally.Earth, dx: 216 },
    { k: "Water", n: model.elementTally.Water, dx: 324 },
  ]
    .map(
      (e) => `
    <g transform="translate(${epX0 + 30 + e.dx}, 548) scale(2.05)" color="${P.main}">${ALCHEMY_ELEMENTS[e.k]}</g>
    <text x="${epX0 + 86 + e.dx}" y="588" fill="${P.hi}" font-family="EB Garamond, Georgia, serif" font-size="40" font-weight="500">${e.n}</text>`
    )
    .join("\n");

  const midLen = model.romanHeaderEpoch.length;
  const midSize = midLen > 31 ? 30 : midLen > 27 ? 32 : 35;
  const midTrack = midLen > 31 ? 4.5 : midLen > 27 ? 5.5 : 7.5;

  const svg = `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
    <line x1="${epX0}" y1="${epTopY}" x2="${cx - 48}" y2="${epTopY}" stroke="${P.main}" stroke-width="4.2"/>
    <polygon points="${starPolygonSvgPoints(4, cx, epTopY, 17)}" fill="${P.hi}"/>
    <line x1="${cx + 48}" y1="${epTopY}" x2="${epX1}" y2="${epTopY}" stroke="${P.main}" stroke-width="4.2"/>

    <text x="${epX0 + 10}" y="${epTopY + 68}" fill="${P.mid}" font-family="EB Garamond, Georgia, serif" font-size="31" letter-spacing="6">EPHEMERIS NATALIS</text>
    <text x="${cx + 38}" y="${epTopY + 68}" text-anchor="middle" fill="${P.hi}" font-family="EB Garamond, Georgia, serif" font-size="${midSize}" letter-spacing="${midTrack}">${model.romanHeaderEpoch}</text>
    <text x="${epX1 - 10}" y="${epTopY + 68}" text-anchor="end" fill="${P.mid}" font-family="EB Garamond, Georgia, serif" font-size="30" letter-spacing="5.5">${model.lstHeader}</text>
    <line x1="${epX0}" y1="${epTopY + 96}" x2="${epX1}" y2="${epTopY + 96}" stroke="${P.mid}" stroke-width="2.4"/>

    ${epGridSvg}
    <line x1="${epX0 + 18}" y1="258" x2="${epX1 - 18}" y2="258" stroke="${P.soft}" stroke-width="2.0"/>
    <line x1="${epX0 + 18}" y1="382" x2="${epX1 - 18}" y2="382" stroke="${P.soft}" stroke-width="1.8" stroke-dasharray="6 10"/>

    <line x1="${epX0}" y1="516" x2="${epX1}" y2="516" stroke="${P.mid}" stroke-width="2.6"/>
    ${elemsSvg}
    <text x="${epX1 - 10}" y="586" text-anchor="end" fill="${P.main}" font-family="EB Garamond, Georgia, serif" font-size="33" letter-spacing="5.5">${model.colophonText}</text>
    <line x1="${epX0}" y1="632" x2="${epX1}" y2="632" stroke="${P.main}" stroke-width="4.2"/>
  </svg>`;

  return wrapStandaloneFontHtml(svg, W, H, fontBaseUrl);
}

export function getWebGlCaptureSpec(theme) {
  return {
    preset: theme === "dark" ? "GILDED_OBSIDIAN" : "ASA_SMITH_1850",
    width: 2400,
    height: 3000,
    hideConstellationFigureArt: true,
    showPlanets: true,
    showNatal: false,
  };
}

export const V6_COMPOSITION_SPEC = Object.freeze({
  backCanvasW: 2600,
  backCanvasH: 3220,
  discDiameterPx: 2220,
  discCenterX: 1300,
  discCenterY: 1300,
  archOffsetX: 0,
  archOffsetY: -40,
  ephemerisOffsetX: 0,
  ephemerisOffsetY: 2480,
  frontCanvasW: 1600,
  frontCanvasH: 1860,
  // Printify Comfort Colors 1717 (Blueprint 706 / Monster Digital US) 4500x5400 @ 300 DPI placements
  printifyCanvasW: 4500,
  printifyCanvasH: 5400,
  // Left-chest ~3.3" wide (990 px), centered at wearer's left chest (viewer right-upper x=0.635, y=0.225)
  printifyFrontPlacement: { targetWidthPx: 990, centerXNorm: 0.635, centerYNorm: 0.225 },
  // Upper-back ~11.33" wide (3400 px), centered cleanly high on shoulder blades (x=0.50, y=0.415)
  printifyBackPlacement: { targetWidthPx: 3400, centerXNorm: 0.50, centerYNorm: 0.415 },
});

export default {
  id: TEMPLATE_ID,
  version: TEMPLATE_VERSION,
  getPalette,
  buildFrontHtml,
  buildBackArchHtml,
  buildBackEphemerisHtml,
  getWebGlCaptureSpec,
  compositionSpec: V6_COMPOSITION_SPEC,
};
