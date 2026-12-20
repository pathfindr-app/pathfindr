#!/usr/bin/env node
/**
 * Pathfindr Celestial Store — Automated Product Mockup Dimension & Scale Verification
 * ====================================================================================
 * Verifies with code that every product mockup scene (Bedside 5×7 Tarot, Gallery Wall
 * Prints 8×10..24×36, and Heavyweight Tee Front Magic Square + Back Sky) matches real
 * physical dimensions, preserves canonical aspect ratios (< 1.2% drift), and keeps
 * realistic proportions relative to surrounding furniture/garment anchors.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  MOCKUP_CALIBRATION,
  PRINT_SIZE_INCHES,
  computeBedsideTarotRect,
  computeTeePrintRect,
  computeWallPrintRect,
} from "../prints/celestial-mockup-compositor.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

function assertDriftUnder(actual, expected, maxPct, label) {
  const driftPct = (Math.abs(actual - expected) / expected) * 100;
  assert.ok(
    driftPct <= maxPct,
    `${label}: aspect/scale drift ${driftPct.toFixed(2)}% exceeds ${maxPct}% (actual=${actual.toFixed(4)}, expected=${expected.toFixed(4)})`
  );
  return driftPct;
}

const report = { verifiedAt: new Date().toISOString(), scenes: {} };

// 1. Verify all scene asset files exist and are non-empty
for (const [sceneId, cal] of Object.entries(MOCKUP_CALIBRATION)) {
  const absPath = path.join(ROOT, cal.src.replace(/^\//, ""));
  assert.ok(fs.existsSync(absPath), `Missing mockup scene file: ${absPath}`);
  const stat = fs.statSync(absPath);
  assert.ok(stat.size > 20000, `Mockup scene file unexpectedly small (${stat.size} B): ${absPath}`);
  report.scenes[sceneId] = { file: cal.src, bytes: stat.size, pxPerInch: Number(cal.pxPerInch.toFixed(3)) };
}

// 2. Verify Blender 4.2 Cycles 5×7 Gold-Foil Tarot Card scale & brass stand fit
const tarotRect = computeBedsideTarotRect("foil-400");
const tarotDrift = assertDriftUnder(tarotRect.aspectActual, 5 / 7, 1.0, "Blender 5x7 Tarot aspect");
assert.ok(
  tarotRect.x >= MOCKUP_CALIBRATION.bedside_tarot.standSlotMinX &&
    tarotRect.x + tarotRect.w <= MOCKUP_CALIBRATION.bedside_tarot.standSlotMaxX,
  `5x7 Tarot card x=[${tarotRect.x}..${tarotRect.x + tarotRect.w}] overflows brass stand slot [${MOCKUP_CALIBRATION.bedside_tarot.standSlotMinX}..${MOCKUP_CALIBRATION.bedside_tarot.standSlotMaxX}]`
);
assert.ok(tarotRect.y > 40, `5x7 Tarot card clips top of frame (y=${tarotRect.y})`);
// Brass stand is 138 mm (5.433 in) wide -> 5.0 in card is 92.0% of stand width
const cardToStandRatio = tarotRect.widthIn / MOCKUP_CALIBRATION.bedside_tarot.anchorInches;
assert.ok(cardToStandRatio > 0.88 && cardToStandRatio < 0.96, `Unexpected tarot-to-stand ratio: ${cardToStandRatio}`);
report.scenes.bedside_tarot.verified = {
  rectPx: { x: tarotRect.x, y: tarotRect.y, w: tarotRect.w, h: tarotRect.h },
  physicalIn: "5.0 × 7.0 in (127.0 × 177.8 mm)",
  aspectDriftPct: Number(tarotDrift.toFixed(3)),
  cardToStandWidthPct: Number((cardToStandRatio * 100).toFixed(1)),
  standLipY: tarotRect.standLipY,
};

// 3. Verify Gallery Wall Print scale across all 5 sizes (8×10 through 24×36, unframed + framed)
report.scenes.wall_print.sizes = {};
let prevArea = 0;
for (const sizeKey of ["8x10", "12x16", "16x20", "18x24", "24x36"]) {
  const dims = PRINT_SIZE_INCHES[sizeKey];
  const unframed = computeWallPrintRect(sizeKey, { framed: false });
  const framed = computeWallPrintRect(sizeKey, { framed: true });
  const drift = assertDriftUnder(unframed.aspectActual, dims.w / dims.h, 1.2, `Wall print ${sizeKey} aspect`);
  assert.ok(framed.artW === unframed.artW && framed.artH === unframed.artH, `${sizeKey} framed art area must match unframed`);
  assert.ok(framed.clearanceAboveCredenzaIn >= 7.0, `${sizeKey} framed print too close to credenza (${framed.clearanceAboveCredenzaIn} in)`);
  assert.ok(framed.y >= 40, `${sizeKey} framed print clips top of wall (y=${framed.y})`);
  const area = unframed.artW * unframed.artH;
  assert.ok(area > prevArea, `Print size ${sizeKey} must render physically larger than previous size`);
  prevArea = area;
  report.scenes.wall_print.sizes[sizeKey] = {
    artPx: `${unframed.artW}×${unframed.artH}`,
    framedPx: `${framed.totalW}×${framed.totalH}`,
    frameProfilePx: framed.framePx,
    aspectDriftPct: Number(drift.toFixed(3)),
    widthPctOf84InCredenza: Number(((dims.w / 84) * 100).toFixed(1)),
    clearanceAboveCredenzaIn: framed.clearanceAboveCredenzaIn,
  };
}

// 4. Verify Heavyweight Tee Front (3.30×3.84" left chest Magic Square) & Back (11.33×14.03" Sky)
for (const side of ["front", "back"]) {
  const r = computeTeePrintRect(side);
  const drift = assertDriftUnder(r.aspectActual, r.aspectExpected, 1.2, `Tee ${side} print aspect`);
  assert.ok(
    r.x >= r.torsoMinX + 18 && r.x + r.w <= r.torsoMaxX - 18,
    `Tee ${side} print x=[${r.x}..${r.x + r.w}] approaches torso seam [${r.torsoMinX}..${r.torsoMaxX}]`
  );
  assert.ok(
    r.y >= r.collarY + 30 && r.y + r.h <= r.hemY - 40,
    `Tee ${side} print y=[${r.y}..${r.y + r.h}] clips collar (${r.collarY}) or hem (${r.hemY})`
  );
  report.scenes[`tee_${side}`].verified = {
    rectPx: { x: r.x, y: r.y, w: r.w, h: r.h },
    physicalIn: `${r.widthIn} × ${r.heightIn} in`,
    aspectDriftPct: Number(drift.toFixed(3)),
    widthPctOf22InGarment: Number(((r.widthIn / 22) * 100).toFixed(1)),
  };
}

console.log(JSON.stringify({ ok: true, ...report }, null, 2));
