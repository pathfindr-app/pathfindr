/**
 * Map of the Heavens — Dynamic Esoteric Tarot-Style Side Diagrams
 * ===============================================================
 * Pure ES module (zero DOM dependencies — runs identically in Browser & Node).
 *
 * Renders gallery-grade engraved esoteric Tarot plates for the Guided Instrument
 * Right Wing (beneath the Natal Magic Square) and compact Mobile stage.
 *
 * Design Language:
 *   - Archival tarot / alchemical copperplate engraving (NEVER dry clinical graphs!)
 *   - Double 1px hairline border + 4-corner star filigree + Roman Arcana header
 *   - Live animated geometry synced smoothly to `progressFrac` (0..1)
 *   - Cohesive dual-palette styling for BOTH dark obsidian/parchment AND
 *     `ARCHIVAL_SUN` light cotton-rag paper
 */

import { toFiniteNumberOrNull } from "../ephemeris/compass-engine.js";
import {
  ELEMENT_ALCHEMICAL_GLYPHS,
  ELEMENT_SIGNS,
  ELEMENT_TOKENS,
  ZODIAC_GLYPHS,
  getPlanetColor,
  getPlanetGlyph,
  getThemeVisualPalette,
  renderPlanetMedallionSvg,
} from "./celestial-rules.js";

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function clamp01(v) {
  const n = toFiniteNumberOrNull(v);
  if (n === null) return 0;
  return Math.max(0, Math.min(1, n));
}

function palette(isLightPaperOrPreset = false) {
  return getThemeVisualPalette(isLightPaperOrPreset);
}

/**
 * Shared Engraved Tarot Card Shell (260 × 214 viewBox) with double archival borders,
 * corner stars, moon-crest header, and Roman Arcana plate title.
 */
function tarotFrameSvg({ arcana = "ARCANA I", title = "CELESTIAL PLATE", subtitle = "", bodySvg = "", isLightPaper = false }) {
  const pal = palette(isLightPaper);
  const cornerStars = [
    [16, 16], [244, 16], [16, 198], [244, 198],
  ].map(([x, y]) =>
    `<path d="M${x} ${y - 4.2} L${x + 1.1} ${y - 1.1} L${x + 4.2} ${y} L${x + 1.1} ${y + 1.1} L${x} ${y + 4.2} L${x - 1.1} ${y + 1.1} L${x - 4.2} ${y} L${x - 1.1} ${y - 1.1} Z" fill="${pal.gold}" opacity="0.82"/>`
  ).join("");

  return `<svg class="esoteric-tarot-svg" viewBox="0 0 260 214" role="img" aria-label="${esc(title)}">
    <rect x="2" y="2" width="256" height="210" rx="2" fill="${pal.bg}" stroke="${pal.frame}" stroke-width="1"/>
    <rect x="7" y="7" width="246" height="200" rx="1" fill="${pal.bgInner}" stroke="${pal.hair}" stroke-width="0.75"/>
    ${cornerStars}
    <line x1="28" y1="26" x2="232" y2="26" stroke="${pal.hair}" stroke-width="0.7"/>
    <text x="130" y="21" text-anchor="middle" fill="${pal.gold}" font-family="'EB Garamond', Georgia, serif" font-size="8.5" letter-spacing="2.4">${esc(arcana)}</text>
    <g class="esoteric-tarot-body">
      ${bodySvg}
    </g>
    <line x1="28" y1="176" x2="232" y2="176" stroke="${pal.hair}" stroke-width="0.7"/>
    <text x="130" y="190" text-anchor="middle" fill="${pal.ink}" font-family="'EB Garamond', Georgia, serif" font-size="10.2" letter-spacing="1.4">${esc(title.toUpperCase())}</text>
    ${subtitle ? `<text x="130" y="201.5" text-anchor="middle" fill="${pal.inkSoft}" font-family="'EB Garamond', Georgia, serif" font-style="italic" font-size="8.6">${esc(subtitle)}</text>` : ""}
  </svg>`;
}

function renderAspectTarot(data = {}, frac = 0.5, isLightPaper = false) {
  const pal = palette(isLightPaper);
  const targetAng = toFiniteNumberOrNull(data.angleDeg) ?? 60;
  const fromAng = toFiniteNumberOrNull(data.fromAngleDeg) ?? targetAng;
  // Never freeze on stale `fromAng` at beat entry (e.g. `0° SEXTILE` / `60° SQUARE` / `90° TRINE`!):
  // use smooth eased sweep during live playback, and snap to `targetAng` when static/near-zero!
  const u = clamp01(frac);
  const effU = u <= 0.04 ? 1.0 : u;
  const curAng = fromAng + (targetAng - fromAng) * effU;
  const cx = 130, cy = 100, r = 52;
  const vernierRot = (u * 36).toFixed(1);

  const rad0 = -Math.PI / 2;
  const rad1 = rad0 + (curAng * Math.PI) / 180;
  const x0 = cx + Math.cos(rad0) * r;
  const y0 = cy + Math.sin(rad0) * r;
  const x1 = cx + Math.cos(rad1) * r;
  const y1 = cy + Math.sin(rad1) * r;

  // Degree ticks around outer astrolabe ring
  let ticks = "";
  for (let d = 0; d < 360; d += 15) {
    const a = ((d - 90) * Math.PI) / 180;
    const major = d % 30 === 0;
    const rIn = major ? r - 5 : r - 2.5;
    ticks += `<line x1="${(cx + Math.cos(a) * rIn).toFixed(1)}" y1="${(cy + Math.sin(a) * rIn).toFixed(1)}" x2="${(cx + Math.cos(a) * r).toFixed(1)}" y2="${(cy + Math.sin(a) * r).toFixed(1)}" stroke="${pal.gold}" stroke-width="${major ? 0.9 : 0.5}" opacity="${major ? 0.65 : 0.32}"/>`;
  }

  // Swept arc between 0° and curAng
  const largeArc = curAng > 180 ? 1 : 0;
  const rArc = 34;
  const ax0 = cx + Math.cos(rad0) * rArc;
  const ay0 = cy + Math.sin(rad0) * rArc;
  const ax1 = cx + Math.cos(rad1) * rArc;
  const ay1 = cy + Math.sin(rad1) * rArc;
  const tone = (Math.round(targetAng) === 90 || Math.round(targetAng) === 180) ? pal.ember : pal.cyan;

  const arcSvg = curAng > 2
    ? `<path d="M${ax0.toFixed(1)} ${ay0.toFixed(1)} A${rArc} ${rArc} 0 ${largeArc} 1 ${ax1.toFixed(1)} ${ay1.toFixed(1)}" fill="none" stroke="${tone}" stroke-width="1.8" opacity="0.9"/>`
    : `<circle cx="${x0.toFixed(1)}" cy="${y0.toFixed(1)}" r="12" fill="none" stroke="${pal.gold}" stroke-width="1.2" opacity="0.8"/>`;

  // Right-angle corner square glyph for 90°
  const squareMark = Math.abs(curAng - 90) < 8
    ? `<path d="M${cx} ${cy - 12} L${cx + 12} ${cy - 12} L${cx + 12} ${cy}" fill="none" stroke="${pal.ember}" stroke-width="1.1"/>`
    : "";

  const liveGlyph = data.fromBody ? getPlanetGlyph(data.fromBody) : "◎";
  const natalGlyph = data.toNatalBody ? getPlanetGlyph(data.toNatalBody) : "◆";
  const liveCol = data.fromBody ? getPlanetColor(data.fromBody, isLightPaper) : pal.cyan;
  const natalCol = data.toNatalBody ? getPlanetColor(data.toNatalBody, isLightPaper) : pal.gold;

  const natalMedallion = data.toNatalBody
    ? renderPlanetMedallionSvg(data.toNatalBody, { role: "natal", size: 17, cx: x0, cy: y0, isLightPaper: pal.isLightPaper, focused: true, inline: true })
    : `<polygon points="${x0.toFixed(1)},${(y0 - 6).toFixed(1)} ${(x0 + 6).toFixed(1)},${y0.toFixed(1)} ${x0.toFixed(1)},${(y0 + 6).toFixed(1)} ${(x0 - 6).toFixed(1)},${y0.toFixed(1)}" fill="${pal.bgInner}" stroke="${natalCol}" stroke-width="1.3"/>`;
  const liveMedallion = data.fromBody
    ? renderPlanetMedallionSvg(data.fromBody, { role: "live", size: 17, cx: x1, cy: y1, isLightPaper: pal.isLightPaper, focused: true, inline: true })
    : `<circle cx="${x1.toFixed(1)}" cy="${y1.toFixed(1)}" r="5.5" fill="${pal.bgInner}" stroke="${liveCol}" stroke-width="1.4"/>`;

  const safeOrb = toFiniteNumberOrNull(data.orbDeg);
  const orbFooterText = safeOrb !== null
    ? (safeOrb <= 0.5 ? `ORB ${safeOrb.toFixed(2)}° · EXACT` : `ORB ${safeOrb.toFixed(2)}°`)
    : `360° ÷ ${targetAng > 0 ? Math.round(360 / targetAng) : 1} = ${Math.round(curAng)}°`;
  const bodySvg = `
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${pal.frame}" stroke-width="1.05"/>
    <circle cx="${cx}" cy="${cy}" r="${r - 7}" fill="none" stroke="${pal.hair}" stroke-width="0.65" stroke-dasharray="2 3" transform="rotate(${vernierRot} ${cx} ${cy})"/>
    ${ticks}
    ${arcSvg}
    ${squareMark}
    <line x1="${cx}" y1="${cy}" x2="${x0.toFixed(1)}" y2="${y0.toFixed(1)}" stroke="${pal.gold}" stroke-width="1.35"/>
    <line x1="${cx}" y1="${cy}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" stroke="${tone}" stroke-width="1.35"/>
    <line x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" stroke="${tone}" stroke-width="0.9" stroke-dasharray="2.4 2.0" opacity="0.76"/>
    <circle cx="${cx}" cy="${cy}" r="4.0" fill="${pal.bgInner}" stroke="${pal.gold}" stroke-width="1.2"/>
    <circle cx="${cx}" cy="${cy}" r="1.4" fill="${pal.gold}"/>
    ${natalMedallion}
    ${liveMedallion}
    <text x="${cx}" y="${cy + r + 15}" text-anchor="middle" fill="${tone}" font-family="'EB Garamond', Georgia, serif" font-size="9.4" letter-spacing="1.2">${orbFooterText}</text>
  `;

  return tarotFrameSvg({
    arcana: "ARCANA III · THE COMPASS",
    title: data.title || `${Math.round(targetAng)}° ${data.aspectName || "Aspect"}`,
    subtitle: data.subtitle || (data.fromBody && data.toNatalBody ? `Live ${data.fromBody} → Birth ${data.toNatalBody}` : "Sacred Ecliptic Geometry"),
    bodySvg,
    isLightPaper,
  });
}

function renderRetrogradeTarot(data = {}, frac = 0.5, isLightPaper = false) {
  const pal = palette(isLightPaper);
  const pName = data.planet || "Jupiter";
  const sign = data.sign || "Leo";
  const isStationDir = Boolean(data.isStationDirect);
  const pGlyph = getPlanetGlyph(pName);
  const pCol = getPlanetColor(pName, isLightPaper);
  const u = clamp01(frac);

  // Enlarged dramatic S-loop curve across the Tarot plate (x: 34 -> 226)
  // Prograde in: (34, 128) -> (184, 82) [Station Rx]
  // Retrograde back: (184, 82) -> (82, 114) [Station Direct]
  // Prograde out: (82, 114) -> (226, 70)
  let px, py, phaseTxt, phaseCol;
  if (isStationDir) {
    // Pause at Station Direct (82, 114) -> glide forward cleanly to (226, 70)
    const t = Math.max(0, (u - 0.14) / 0.86);
    px = 82 + (226 - 82) * t;
    py = 114 + (70 - 114) * t - Math.sin(t * Math.PI) * 8;
    phaseTxt = u < 0.18 ? "STATION DIRECT · PAUSE" : "PROGRADE RESUMED →";
    phaseCol = pal.cyan;
  } else {
    // Animate visibly backward from Station Rx (184, 82) -> Station Direct (82, 114)
    px = 184 + (82 - 184) * u;
    py = 82 + (114 - 82) * u - Math.sin(u * Math.PI) * 14;
    phaseTxt = "← RETROGRADE LOOP (℞)";
    phaseCol = pal.ember;
  }

  const bodySvg = `
    <ellipse cx="130" cy="100" rx="94" ry="52" fill="none" stroke="${pal.hair}" stroke-width="0.7" stroke-dasharray="2 3.5"/>
    <path d="M 34 128 Q 124 98 184 82" fill="none" stroke="${pal.gold}" stroke-width="1.3" opacity="${isStationDir ? 0.35 : 0.72}"/>
    <path d="M 184 82 Q 134 80 82 114" fill="none" stroke="${pal.ember}" stroke-width="${isStationDir ? 1.4 : 2.6}" opacity="${isStationDir ? 0.45 : 0.98}"/>
    <path d="M 82 114 Q 152 96 226 70" fill="none" stroke="${isStationDir ? pal.cyan : pal.gold}" stroke-width="${isStationDir ? 2.5 : 1.3}" opacity="${isStationDir ? 0.98 : 0.55}"/>
    <polygon points="184,76 190,82 184,88 178,82" fill="${pal.bgInner}" stroke="${pal.ember}" stroke-width="1.4"/>
    <text x="184" y="69" text-anchor="middle" fill="${pal.ember}" font-family="'EB Garamond', Georgia, serif" font-size="8.2" letter-spacing="0.9">STATION ℞</text>
    <polygon points="82,108 88,114 82,120 76,114" fill="${pal.bgInner}" stroke="${pal.cyan}" stroke-width="1.4"/>
    <text x="82" y="133" text-anchor="middle" fill="${pal.cyan}" font-family="'EB Garamond', Georgia, serif" font-size="8.2" letter-spacing="0.9">STATION DIRECT</text>
    ${renderPlanetMedallionSvg(pName, { role: "live", size: 22, cx: px, cy: py, isLightPaper: pal.isLightPaper, isRetrograde: !isStationDir, focused: true, inline: true })}
    <text x="130" y="159" text-anchor="middle" fill="${phaseCol}" font-family="'EB Garamond', Georgia, serif" font-size="9.2" letter-spacing="1.4">${esc(phaseTxt)}</text>
  `;

  return tarotFrameSvg({
    arcana: isStationDir ? "ARCANA IV · RESUMPTION" : "ARCANA IV · THE LOOP",
    title: isStationDir ? `${pName} Station Direct` : `${pName} Retrograde ℞`,
    subtitle: `${sign} · ${data.dateLabel || "Passing-Lane S-Loop"}`,
    bodySvg,
    isLightPaper,
  });
}

function renderPrecessionTarot(data = {}, frac = 0.5, isLightPaper = false) {
  const pal = palette(isLightPaper);
  const driftDeg = toFiniteNumberOrNull(data.driftDeg) ?? (clamp01(frac) * 30.4);
  const precessionYearSpan = Math.max(2026, new Date().getUTCFullYear()) - (-150);
  const rawYear = toFiniteNumberOrNull(data.currentYear) ?? Math.round(-150 + clamp01(frac) * precessionYearSpan);
  // Historical BCE/CE skips year 0 (1 BCE -> 1 CE, never "0 CE")
  const roundedYear = Math.round(rawYear);
  const yearVal = roundedYear === 0 ? 1 : roundedYear;
  const yearLabel = yearVal < 0 ? `${Math.abs(yearVal)} BCE` : `${yearVal} CE`;
  const cx = 130, cy = 102, r = 52;
  const radEq = -Math.PI / 2;
  // Relative to the westward-precessing vernal equinox (0° Aries), the fixed stars of Aries sit ~driftDeg eastward
  const radStar = radEq - (driftDeg * Math.PI) / 180;
  const sx = cx + Math.cos(radStar) * r;
  const sy = cy + Math.sin(radStar) * r;
  const ringSpin = (clamp01(frac) * 24).toFixed(1);
  const wobbleTilt = (-23.4 + Math.sin(clamp01(frac) * Math.PI * 2) * 3.5).toFixed(1);
  const equinoxLabel = driftDeg >= 10
    ? "0° \u2648\uFE0E EQUINOX (\u2653\uFE0E)"
    : "0° \u2648\uFE0E EQUINOX";

  const bodySvg = `
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${pal.frame}" stroke-width="1.1"/>
    <circle cx="${cx}" cy="${cy}" r="${r - 12}" fill="none" stroke="${pal.hair}" stroke-width="0.7" stroke-dasharray="2 3" transform="rotate(${ringSpin} ${cx} ${cy})"/>
    <line x1="${cx}" y1="${cy - r - 6}" x2="${cx}" y2="${cy}" stroke="${pal.gold}" stroke-width="1.4"/>
    <text x="${cx + 6}" y="${cy - r - 6}" fill="${pal.gold}" font-family="'EB Garamond', 'Apple Symbols', Georgia, serif" font-size="8.4" letter-spacing="0.6">${equinoxLabel}</text>
    <line x1="${cx}" y1="${cy}" x2="${sx.toFixed(1)}" y2="${sy.toFixed(1)}" stroke="${pal.cyan}" stroke-width="1.5"/>
    <path d="M${cx} ${cy - r} A${r} ${r} 0 0 0 ${sx.toFixed(1)} ${sy.toFixed(1)}" fill="none" stroke="${pal.cyan}" stroke-width="2.4"/>
    <circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="4.5" fill="${pal.bgInner}" stroke="${pal.cyan}" stroke-width="1.4"/>
    <text x="${(sx - 10).toFixed(1)}" y="${(sy - 8).toFixed(1)}" text-anchor="end" fill="${pal.cyan}" font-family="'EB Garamond', 'Apple Symbols', Georgia, serif" font-size="8.6">\u2648\uFE0E STARS</text>
    <ellipse cx="${cx}" cy="${cy + 4}" rx="16" ry="7" fill="none" stroke="${pal.gold}" stroke-width="0.9" transform="rotate(${wobbleTilt} ${cx} ${cy + 4})"/>
    <circle cx="${cx}" cy="${cy + 4}" r="3.2" fill="${pal.gold}"/>
    <text x="${cx}" y="${cy + r + 15}" text-anchor="middle" fill="${pal.cyan}" font-family="'EB Garamond', Georgia, serif" font-size="9.5" letter-spacing="1.2">${esc(yearLabel)} · DRIFT +${driftDeg.toFixed(1)}°</text>
  `;

  return tarotFrameSvg({
    arcana: "ARCANA V · THE GREAT YEAR",
    title: "26,000-Year Precession",
    subtitle: "Seasonal 0° Aries vs Drifting Stars",
    bodySvg,
    isLightPaper,
  });
}

function renderElementsTarot(data = {}, frac = 0.5, isLightPaper = false) {
  const pal = palette(isLightPaper);
  const activeEl = data.element || "Water";
  const signs = ELEMENT_SIGNS[activeEl] || ["Cancer", "Scorpio", "Pisces"];
  const placements = Array.isArray(data.placements) ? data.placements : [];
  const elTok = ELEMENT_TOKENS[activeEl];
  const elColor = elTok ? (pal.isLightPaper ? elTok.lightHex : elTok.darkHex) : pal.gold;
  const cx = 130, cy = 98, r = 46;

  // Equilateral Grand Trine triangle vertices
  const verts = [0, 1, 2].map((i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 3;
    return {
      x: cx + Math.cos(a) * r,
      y: cy + Math.sin(a) * r,
      sign: signs[i],
      glyph: ZODIAC_GLYPHS[signs[i]] || "",
    };
  });
  const ptsStr = verts.map((v) => `${v.x.toFixed(1)},${v.y.toFixed(1)}`).join(" ");

  const placementRow = placements.slice(0, 6).map((p, idx) => {
    const px = placements.length === 1 ? 130 : (42 + idx * (176 / Math.max(1, Math.min(6, placements.length) - 1)));
    return renderPlanetMedallionSvg(p.name, { role: "natal", size: 18, cx: px, cy: 160, isLightPaper: pal.isLightPaper, focused: true, inline: true });
  }).join("");

  const ringRot = (clamp01(frac) * 30).toFixed(1);
  const bodySvg = `
    <circle cx="${cx}" cy="${cy}" r="${r + 6}" fill="none" stroke="${pal.hair}" stroke-width="0.75" stroke-dasharray="2 3" transform="rotate(${ringRot} ${cx} ${cy})"/>
    <polygon points="${ptsStr}" fill="${elColor}" fill-opacity="0.10" stroke="${elColor}" stroke-width="1.6"/>
    <text x="${cx}" y="${cy + 6}" text-anchor="middle" fill="${elColor}" font-family="'EB Garamond', Georgia, serif" font-size="22">${esc(ELEMENT_ALCHEMICAL_GLYPHS[activeEl] || "✦")}</text>
    ${verts.map((v, i) => `
      <circle cx="${v.x.toFixed(1)}" cy="${v.y.toFixed(1)}" r="10" fill="${pal.bgInner}" stroke="${elColor}" stroke-width="1.2"/>
      <text x="${v.x.toFixed(1)}" y="${(v.y + 3.8).toFixed(1)}" text-anchor="middle" fill="${pal.ink}" font-family="'EB Garamond', Georgia, serif" font-size="11">${esc(v.glyph)}</text>
      <text x="${v.x.toFixed(1)}" y="${(i === 0 ? v.y - 13 : v.y + 18).toFixed(1)}" text-anchor="middle" fill="${pal.inkSoft}" font-family="'EB Garamond', Georgia, serif" font-size="7.6" letter-spacing="1.0">${esc(v.sign.toUpperCase())}</text>
    `).join("")}
    ${placementRow}
  `;

  return tarotFrameSvg({
    arcana: "ARCANA VI · THE TRIPLICITY",
    title: `${activeEl} Element (${placements.length})`,
    subtitle: signs.join(" · "),
    bodySvg,
    isLightPaper,
  });
}

function renderCuspTarot(data = {}, frac = 0.5, isLightPaper = false) {
  const pal = palette(isLightPaper);
  const cusp = data.cusp || {};
  const body = cusp.body || "Mars";
  const sign = cusp.sign || "Pisces";
  const neighbor = cusp.neighborSign || "Aquarius";
  const isEntering = cusp.side !== "exiting";
  const leftSign = isEntering ? neighbor : sign;
  const rightSign = isEntering ? sign : neighbor;
  const pCol = getPlanetColor(body, isLightPaper);
  const pGlyph = getPlanetGlyph(body);
  const px = isEntering ? 148 : 112;
  const pulseR = (14.5 + 2.5 * Math.sin(clamp01(frac) * Math.PI * 2)).toFixed(1);

  const bodySvg = `
    <path d="M 48 144 A 82 82 0 0 1 212 144" fill="none" stroke="${pal.frame}" stroke-width="1.2"/>
    <line x1="130" y1="42" x2="130" y2="152" stroke="${pal.gold}" stroke-width="1.8" stroke-dasharray="4 2.5"/>
    <text x="130" y="38" text-anchor="middle" fill="${pal.gold}" font-family="'EB Garamond', Georgia, serif" font-size="8.4" letter-spacing="1.2">0°00' BOUNDARY GATE</text>
    <text x="76" y="88" text-anchor="middle" fill="${isEntering ? pal.inkSoft : pal.gold}" font-family="'EB Garamond', Georgia, serif" font-size="18">${esc(ZODIAC_GLYPHS[leftSign] || "")}</text>
    <text x="76" y="104" text-anchor="middle" fill="${pal.inkSoft}" font-family="'EB Garamond', Georgia, serif" font-size="8.4" letter-spacing="1.1">${esc(leftSign.toUpperCase())}</text>
    <text x="184" y="88" text-anchor="middle" fill="${isEntering ? pal.gold : pal.inkSoft}" font-family="'EB Garamond', Georgia, serif" font-size="18">${esc(ZODIAC_GLYPHS[rightSign] || "")}</text>
    <text x="184" y="104" text-anchor="middle" fill="${pal.inkSoft}" font-family="'EB Garamond', Georgia, serif" font-size="8.4" letter-spacing="1.1">${esc(rightSign.toUpperCase())}</text>
    <circle cx="${px}" cy="116" r="${pulseR}" fill="none" stroke="${pCol}" stroke-width="0.85" opacity="0.55"/>
    ${renderPlanetMedallionSvg(body, { role: "natal", size: 22, cx: px, cy: 116, isLightPaper: pal.isLightPaper, focused: true, inline: true })}
    <text x="130" y="164" text-anchor="middle" fill="${pCol}" font-family="'EB Garamond', Georgia, serif" font-size="9.4" letter-spacing="1.0">${esc(`${body} · ${cusp.degFormatted || "0°00'"} ${sign}`)}</text>
  `;

  return tarotFrameSvg({
    arcana: "ARCANA VIII · THE THRESHOLD",
    title: cusp.cuspPairLabel || `${leftSign}–${rightSign} Cusp`,
    subtitle: "Exact Degree Proves One True Sign",
    bodySvg,
    isLightPaper,
  });
}

function renderHousesTarot(data = {}, frac = 0.5, isLightPaper = false) {
  const pal = palette(isLightPaper);
  const parsedHouse = toFiniteNumberOrNull(data.activeHouse);
  const isNoon = Boolean(data.timeUnknown || data.isNoon || parsedHouse === null);
  const cx = 130, cy = 102, r = 54;
  let spokes = "";
  for (let h = 0; h < 12; h++) {
    const a = Math.PI - (h * Math.PI) / 6;
    spokes += `<line x1="${cx}" y1="${cy}" x2="${(cx + Math.cos(a) * r).toFixed(1)}" y2="${(cy + Math.sin(a) * r).toFixed(1)}" stroke="${pal.hair}" stroke-width="${h % 3 === 0 ? 1.1 : 0.6}"${isNoon ? ' stroke-dasharray="2 3" opacity="0.55"' : ""}/>`;
  }

  const hRot = (clamp01(frac) * 18).toFixed(1);
  if (isNoon) {
    const bodySvg = `
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${pal.frame}" stroke-width="1.05" stroke-dasharray="3 2.5" opacity="0.72"/>
      <circle cx="${cx}" cy="${cy}" r="${r - 5}" fill="none" stroke="${pal.hair}" stroke-width="0.6" stroke-dasharray="2 3" transform="rotate(${hRot} ${cx} ${cy})"/>
      ${spokes}
      <circle cx="${cx}" cy="${cy}" r="22" fill="${pal.bgInner}" stroke="${pal.gold}" stroke-width="0.9" stroke-dasharray="2 2"/>
      <text x="${cx}" y="${cy - 2}" text-anchor="middle" fill="${pal.gold}" font-family="'EB Garamond', Georgia, serif" font-size="8.2" letter-spacing="1.0">NOON</text>
      <text x="${cx}" y="${cy + 9}" text-anchor="middle" fill="${pal.inkSoft}" font-family="'EB Garamond', Georgia, serif" font-size="7.4" letter-spacing="0.8">CHART</text>
      <text x="${cx}" y="${cy + r + 13}" text-anchor="middle" fill="${pal.cyan}" font-family="'EB Garamond', Georgia, serif" font-size="7.1" letter-spacing="0.75">NOON CHART · ADD BIRTH TIME TO UNLOCK HOUSES</text>
    `;
    return tarotFrameSvg({
      arcana: "ARCANA I · NOON CHART",
      title: "NOON CHART · ADD BIRTH TIME TO UNLOCK HOUSES",
      subtitle: "Sun, Moon & Planets Stay Exact Without Houses",
      bodySvg,
      isLightPaper,
    });
  }

  const activeHouse = parsedHouse;
  // Highlight wedge for activeHouse (House 1 starts at left/ASC = 180°, counter-clockwise downward)
  const a0 = Math.PI - ((activeHouse - 1) * Math.PI) / 6;
  const a1 = Math.PI - (activeHouse * Math.PI) / 6;
  const wx0 = cx + Math.cos(a0) * r;
  const wy0 = cy + Math.sin(a0) * r;
  const wx1 = cx + Math.cos(a1) * r;
  const wy1 = cy + Math.sin(a1) * r;

  const bodySvg = `
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${pal.frame}" stroke-width="1.2"/>
    <circle cx="${cx}" cy="${cy}" r="${r - 5}" fill="none" stroke="${pal.hair}" stroke-width="0.6" stroke-dasharray="2 3" transform="rotate(${hRot} ${cx} ${cy})"/>
    <circle cx="${cx}" cy="${cy}" r="18" fill="${pal.bgInner}" stroke="${pal.gold}" stroke-width="0.9"/>
    ${spokes}
    <path d="M${cx} ${cy} L${wx0.toFixed(1)} ${wy0.toFixed(1)} A${r} ${r} 0 0 0 ${wx1.toFixed(1)} ${wy1.toFixed(1)} Z" fill="${pal.gold}" fill-opacity="0.24" stroke="${pal.gold}" stroke-width="1.4"/>
    <text x="${cx - r - 12}" y="${cy + 3}" text-anchor="middle" fill="${pal.gold}" font-family="'EB Garamond', Georgia, serif" font-size="8.2">ASC</text>
    <text x="${cx + r + 12}" y="${cy + 3}" text-anchor="middle" fill="${pal.inkSoft}" font-family="'EB Garamond', Georgia, serif" font-size="8.2">DSC</text>
    <text x="${cx}" y="${cy - r - 6}" text-anchor="middle" fill="${pal.inkSoft}" font-family="'EB Garamond', Georgia, serif" font-size="8.2">MC</text>
    <text x="${cx}" y="${cy + r + 11}" text-anchor="middle" fill="${pal.inkSoft}" font-family="'EB Garamond', Georgia, serif" font-size="8.2">IC</text>
    <text x="${cx}" y="${cy + 4}" text-anchor="middle" fill="${pal.gold}" font-family="'EB Garamond', Georgia, serif" font-size="11">H${Math.round(activeHouse)}</text>
  `;

  return tarotFrameSvg({
    arcana: "ARCANA I · THE TWELVE HOUSES",
    title: data.title || `House ${Math.round(activeHouse)}`,
    subtitle: data.subtitle || "Anchored to Your Eastern Horizon",
    bodySvg,
    isLightPaper,
  });
}

function renderRimBeaconTarot(data = {}, frac = 0.5, isLightPaper = false) {
  const pal = palette(isLightPaper);
  const b = data.beacon || {};
  const name = b.bodyName || "Jupiter";
  const col = getPlanetColor(name, isLightPaper);
  const glyph = getPlanetGlyph(name);
  const alt = toFiniteNumberOrNull(b.altDeg);
  const bPulse = (14 + 2.8 * Math.sin(clamp01(frac) * Math.PI * 2)).toFixed(1);
  const bodySvg = `
    <circle cx="130" cy="100" r="52" fill="none" stroke="${pal.frame}" stroke-width="1.1"/>
    <line x1="66" y1="100" x2="194" y2="100" stroke="${pal.gold}" stroke-width="1.1" stroke-dasharray="3 2.5"/>
    <text x="130" y="80" text-anchor="middle" fill="${pal.inkSoft}" font-family="'EB Garamond', Georgia, serif" font-size="7.2" letter-spacing="0.9">VISIBLE SKY ABOVE</text>
    <text x="130" y="122" text-anchor="middle" fill="${pal.inkSoft}" font-family="'EB Garamond', Georgia, serif" font-size="7.2" letter-spacing="0.9">BENEATH HORIZON</text>
    <path d="M 96 140 A 52 52 0 0 0 164 140" fill="none" stroke="${col}" stroke-width="2.2" opacity="0.88"/>
    <circle cx="130" cy="152" r="${bPulse}" fill="none" stroke="${col}" stroke-width="0.85" opacity="0.55"/>
    ${renderPlanetMedallionSvg(name, { role: b.role === "natal" ? "natal" : "live", size: 20, cx: 130, cy: 152, isLightPaper: pal.isLightPaper, focused: true, inline: true })}
    <text x="130" y="42" text-anchor="middle" fill="${col}" font-family="'EB Garamond', Georgia, serif" font-size="8.8" letter-spacing="1.1">${esc(`${name.toUpperCase()} · ${alt !== null ? `${alt.toFixed(0)}° ALT` : "BELOW RIM"}`)}</text>
  `;
  return tarotFrameSvg({
    arcana: "ARCANA VII · RIM BEACON",
    title: `${name} Below Horizon`,
    subtitle: "Emissive Bearing Track on Outer Rim",
    bodySvg,
    isLightPaper,
  });
}

function renderPaceTarot(data = {}, frac = 0.5, isLightPaper = false) {
  const pal = palette(isLightPaper);
  const u = clamp01(frac);
  const focus = String(data.focus || "both").toLowerCase();
  const cx = 130, cy = 98;
  const focusOuter = focus === "outer" || focus === "jupiter" || focus === "saturn";
  const focusMoon = focus === "moon";

  const earthAng = -Math.PI / 3 + u * 0.45;
  const ex = cx + Math.cos(earthAng) * 24;
  const ey = cy + Math.sin(earthAng) * 24;
  const moonAng = u * Math.PI * 4.5;
  const mx = ex + Math.cos(moonAng) * 9.5;
  const my = ey + Math.sin(moonAng) * 9.5;
  const jupAng = -2.25 + u * 0.14;
  const jx = cx + Math.cos(jupAng) * 43;
  const jy = cy + Math.sin(jupAng) * 43;
  const satAng = 0.72 + u * 0.06;
  const sx = cx + Math.cos(satAng) * 57;
  const sy = cy + Math.sin(satAng) * 57;

  const bodySvg = `
    <circle cx="${cx}" cy="${cy}" r="24" fill="none" stroke="${pal.hair}" stroke-width="0.7" stroke-dasharray="2 2.5"/>
    <circle cx="${cx}" cy="${cy}" r="34" fill="none" stroke="${pal.hair}" stroke-width="0.55" stroke-dasharray="1 3" opacity="0.65"/>
    <circle cx="${cx}" cy="${cy}" r="43" fill="none" stroke="${focusOuter ? pal.gold : pal.frame}" stroke-width="${focusOuter ? 1.3 : 0.85}" opacity="${focusOuter ? 0.92 : 0.52}"/>
    <circle cx="${cx}" cy="${cy}" r="57" fill="none" stroke="${focusOuter ? pal.gold : pal.frame}" stroke-width="${focusOuter ? 1.3 : 0.85}" opacity="${focusOuter ? 0.92 : 0.52}"/>
    <circle cx="${ex.toFixed(1)}" cy="${ey.toFixed(1)}" r="9.5" fill="none" stroke="${focusMoon ? pal.cyan : pal.hair}" stroke-width="${focusMoon ? 1.15 : 0.65}" stroke-dasharray="1.5 2"/>
    <circle cx="${ex.toFixed(1)}" cy="${ey.toFixed(1)}" r="2.8" fill="${pal.cyan}" opacity="0.85"/>
    ${renderPlanetMedallionSvg("Sun", { role: "neutral", size: 15, cx, cy, isLightPaper: pal.isLightPaper, inline: true })}
    ${renderPlanetMedallionSvg("Moon", { role: "live", size: focusMoon ? 17 : 14, cx: mx, cy: my, isLightPaper: pal.isLightPaper, focused: focusMoon, inline: true })}
    ${renderPlanetMedallionSvg("Jupiter", { role: "live", size: focusOuter ? 19 : 15, cx: jx, cy: jy, isLightPaper: pal.isLightPaper, focused: focusOuter, inline: true })}
    ${renderPlanetMedallionSvg("Saturn", { role: "live", size: focusOuter ? 19 : 15, cx: sx, cy: sy, isLightPaper: pal.isLightPaper, focused: focusOuter, inline: true })}
    <text x="130" y="167" text-anchor="middle" fill="${focusOuter ? pal.gold : pal.cyan}" font-family="'EB Garamond', Georgia, serif" font-size="8.6" letter-spacing="1.1">${focusOuter ? "JUPITER 12Y · SATURN 29Y · LONG CHAPTERS" : "MOON 27D (6–24H) · JUPITER 12Y · SATURN 29Y"}</text>
  `;

  return tarotFrameSvg({
    arcana: focusOuter ? "ARCANA II · SLOW GIANTS" : "ARCANA II · ORBITAL PACE",
    title: focusOuter ? "Slow Outer Chapters" : "Fast Moon vs. Slow Giants",
    subtitle: "Simultaneous Heliocentric Scale",
    bodySvg,
    isLightPaper,
  });
}

function renderThreeWheelsTarot(data = {}, frac = 0.5, isLightPaper = false) {
  const pal = palette(isLightPaper);
  const u = clamp01(frac);
  const activeRing = String(data.activeRing || "all").toLowerCase();
  const cx = 130, cy = 99;
  const rStars = 56;
  const rSigns = 41;
  const rHouses = 25;
  const houseSpin = activeRing === "houses_spin" ? (u * 360) : (u * 14);
  const precessionShift = toFiniteNumberOrNull(data.precessionShiftDeg) ?? (activeRing === "precession_split" ? 24 : 18);

  let starTicks = "";
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI * 2) / 16;
    const x = cx + Math.cos(a) * (rStars - 3);
    const y = cy + Math.sin(a) * (rStars - 3);
    starTicks += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${i % 3 === 0 ? 1.3 : 0.8}" fill="${activeRing === "constellations" || activeRing === "precession_split" ? pal.cyan : pal.inkSoft}"/>`;
  }
  let signDivs = "";
  for (let i = 0; i < 12; i++) {
    const a = ((i * 30 - 90) * Math.PI) / 180;
    signDivs += `<line x1="${(cx + Math.cos(a) * (rSigns - 6)).toFixed(1)}" y1="${(cy + Math.sin(a) * (rSigns - 6)).toFixed(1)}" x2="${(cx + Math.cos(a) * rSigns).toFixed(1)}" y2="${(cy + Math.sin(a) * rSigns).toFixed(1)}" stroke="${activeRing === "signs" || activeRing === "precession_split" ? pal.gold : pal.hair}" stroke-width="0.9"/>`;
  }
  let houseSpokes = "";
  for (let i = 0; i < 12; i++) {
    const a = ((i * 30 + houseSpin) * Math.PI) / 180;
    houseSpokes += `<line x1="${cx}" y1="${cy}" x2="${(cx + Math.cos(a) * rHouses).toFixed(1)}" y2="${(cy + Math.sin(a) * rHouses).toFixed(1)}" stroke="${activeRing.startsWith("houses") ? pal.ember : pal.hair}" stroke-width="${i % 3 === 0 ? 1.05 : 0.55}"/>`;
  }

  const labelMap = {
    constellations: "OUTER · 88 FIXED IAU STAR REGIONS",
    signs: "MIDDLE · 12 EQUAL 30° SEASONAL SIGNS",
    precession_split: `${String(data.tropicalSign || "SIGN").toUpperCase()} WEDGE ↔ ${String(data.iauName || "IAU STARS").toUpperCase()} (~${precessionShift}°)`,
    houses_spin: "INNER · 12 LOCAL HOUSES (24H EARTH SPIN)",
    houses_locked: data.isNoon ? "HOUSES REQUIRE EXACT BIRTH MINUTE" : `ASC LOCKED · HOUSE ${data.activeHouse || 1} ILLUMINATED`,
  };

  const bodySvg = `
    <circle cx="${cx}" cy="${cy}" r="${rStars}" fill="none" stroke="${activeRing === "constellations" || activeRing === "precession_split" ? pal.cyan : pal.frame}" stroke-width="${activeRing === "constellations" ? 1.55 : 0.9}" stroke-dasharray="2 2.5"/>
    ${starTicks}
    <circle cx="${cx}" cy="${cy}" r="${rSigns}" fill="none" stroke="${activeRing === "signs" || activeRing === "precession_split" ? pal.gold : pal.frame}" stroke-width="${activeRing === "signs" || activeRing === "precession_split" ? 1.6 : 0.95}"/>
    ${signDivs}
    <circle cx="${cx}" cy="${cy}" r="${rHouses}" fill="${pal.bgInner}" stroke="${activeRing.startsWith("houses") ? pal.ember : pal.hair}" stroke-width="${activeRing.startsWith("houses") ? 1.45 : 0.85}"/>
    ${houseSpokes}
    <circle cx="${cx}" cy="${cy}" r="5.5" fill="${pal.bg}" stroke="${pal.gold}" stroke-width="1.0"/>
    <text x="${cx}" y="${cy + 2.5}" text-anchor="middle" fill="${pal.gold}" font-family="'EB Garamond', Georgia, serif" font-size="6.8">⊕</text>
    <text x="130" y="168" text-anchor="middle" fill="${pal.ink}" font-family="'EB Garamond', Georgia, serif" font-size="8.3" letter-spacing="0.9">${esc(labelMap[activeRing] || "88 STARS · 12 SIGNS · 12 LOCAL HOUSES")}</text>
  `;

  return tarotFrameSvg({
    arcana: "ARCANA IX · THREE WHEELS",
    title: data.title || "Houses · Signs · Constellations",
    subtitle: data.subtitle || "Spin · Seasons · Deep-Space Stars",
    bodySvg,
    isLightPaper,
  });
}

function renderDualSkyTarot(data = {}, frac = 0.5, isLightPaper = false) {
  const pal = palette(isLightPaper);
  const u = clamp01(frac);
  const pulse = 0.5 + 0.5 * Math.sin(u * Math.PI * 2);
  const orbitDeg = (u * 360).toFixed(1);
  const bodies = Array.isArray(data.bodies) ? data.bodies.slice(0, 4) : [];
  const medallionRow = bodies.length
    ? bodies.map((b, i) => {
        const mx = bodies.length === 1 ? 130 : (92 + i * (76 / Math.max(1, bodies.length - 1)));
        return renderPlanetMedallionSvg(b, { role: "natal", size: 15, cx: mx, cy: 44, isLightPaper: pal.isLightPaper, inline: true });
      }).join("")
    : "";
  const bodySvg = `
    <circle cx="98" cy="102" r="40" fill="none" stroke="${pal.gold}" stroke-width="1.25"/>
    <circle cx="162" cy="102" r="40" fill="none" stroke="${pal.cyan}" stroke-width="1.25" stroke-dasharray="2.4 2.0" transform="rotate(${orbitDeg} 162 102)"/>
    ${renderPlanetMedallionSvg(bodies[0] || "Sun", { role: "natal", size: 22, cx: 98, cy: 102, isLightPaper: pal.isLightPaper, focused: true, inline: true })}
    <circle cx="162" cy="102" r="${(13 + pulse * 2.5).toFixed(1)}" fill="none" stroke="${pal.cyan}" stroke-width="0.9" opacity="0.55"/>
    ${renderPlanetMedallionSvg(bodies[1] || "Moon", { role: "live", size: 20, cx: 162, cy: 102, isLightPaper: pal.isLightPaper, focused: true, inline: true })}
    <text x="98" y="157" text-anchor="middle" fill="${pal.gold}" font-family="'EB Garamond', Georgia, serif" font-size="8.4" letter-spacing="1.2">◆ BIRTH SKY</text>
    <text x="162" y="157" text-anchor="middle" fill="${pal.cyan}" font-family="'EB Garamond', Georgia, serif" font-size="8.4" letter-spacing="1.2">◎ LIVE SKY</text>
    ${medallionRow}
  `;
  return tarotFrameSvg({
    arcana: data.arcana || "ARCANA I · TWIN SPHERES",
    title: data.title || "Birth Sky & Live Sky",
    subtitle: data.subtitle || "Frozen Diamonds Meet Moving Transits",
    bodySvg,
    isLightPaper,
  });
}

/**
 * Render the active beat's Esoteric Tarot-Style Dynamic Plate HTML/SVG.
 */
export function renderEsotericTarotPlateHtml(diagramSpec = {}, { progressFrac = 0.5, isLightPaper = false, presetId = null } = {}) {
  const kind = String(diagramSpec?.kind || "dual_sky").toLowerCase();
  const data = diagramSpec?.data || {};
  const themeArg = presetId || isLightPaper;
  let svg = "";
  switch (kind) {
    case "aspect_arcana":
      svg = renderAspectTarot(data, progressFrac, themeArg);
      break;
    case "retrograde_arcana":
      svg = renderRetrogradeTarot(data, progressFrac, themeArg);
      break;
    case "precession_arcana":
      svg = renderPrecessionTarot(data, progressFrac, themeArg);
      break;
    case "elements_arcana":
      svg = renderElementsTarot(data, progressFrac, themeArg);
      break;
    case "cusp_arcana":
      svg = renderCuspTarot(data, progressFrac, themeArg);
      break;
    case "houses_arcana":
      svg = renderHousesTarot(data, progressFrac, themeArg);
      break;
    case "rim_beacon_arcana":
      svg = renderRimBeaconTarot(data, progressFrac, themeArg);
      break;
    case "pace_arcana":
      svg = renderPaceTarot(data, progressFrac, themeArg);
      break;
    case "three_wheels_arcana":
      svg = renderThreeWheelsTarot(data, progressFrac, themeArg);
      break;
    default:
      svg = renderDualSkyTarot(data, progressFrac, themeArg);
      break;
  }
  return `<div class="esoteric-tarot-plate" data-tarot-kind="${esc(kind)}">${svg}</div>`;
}
