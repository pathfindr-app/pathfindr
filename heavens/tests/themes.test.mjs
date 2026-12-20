import assert from "node:assert/strict";
import {
  PRESETS,
  listPresetIds,
  resolvePresetState,
  lerpPresetState,
} from "../src/render/presets.js";
import { buildSheetFrame } from "../src/layout/frame-geometry.js";
import {
  CANOPUS_ARRAKIS_LORE,
  DUNE_RELEASE_SHOWTIMES,
  FEATURED_DUNE_THEATERS,
  searchFeaturedTheaters,
  formatDunePlateLeftTitle,
  formatDuneShowtimePill,
  parseDuneShowingFromUrl,
} from "../src/ui/dune-showing.js";
import {
  daysInMonth,
  parseIsoDate,
  formatIsoDate,
  parseTime24,
  formatTime24,
} from "../src/ui/celestial-date-picker.js";

console.log("=== Map of the Heavens — Expanded Themes, Dune Showing & Date Picker Verification ===");

// 1. Verify all 10 presets (Archival, Obsidian, Indigo, Archival Rose, Dune, Archival Sage, Cosmic Rose, Cosmic Emerald, Archival Sky, Archival Sun)
const ids = listPresetIds();
for (const req of [
  "ASA_SMITH_1850",
  "GILDED_OBSIDIAN",
  "AHSOKA_HOLO",
  "ROSE_AMETHYST",
  "DUNE_TAROT",
  "CELESTIAL_EMERALD",
  "COSMIC_ROSE",
  "COSMIC_EMERALD",
  "CELESTIAL_SKY",
  "ARCHIVAL_SUN",
]) {
  assert.ok(ids.includes(req), `Missing preset: ${req}`);
  const st = resolvePresetState(req);
  assert.equal(st.id, req);
  assert.equal(st.paper.baseRgb.length, 3);
  assert.equal(st.ink.primaryRgb.length, 3);
  assert.ok(st.paper.maxLum >= 0.12 && st.paper.maxLum <= 0.85, `paper.maxLum out of safe non-bloom range for ${req}`);
  assert.ok(st.holo.nebulaMaxLum >= 0.12 && st.holo.nebulaMaxLum <= 0.36, `nebulaMaxLum out of safe range for ${req}`);
}

// 2. Verify Archival Rose, Archival Sage, Archival Sky & Archival Sun are flat matte cotton-rag (holo.mode === 0) while Cosmic variants retain nebula mode
const rose = resolvePresetState("ROSE_AMETHYST");
const sage = resolvePresetState("CELESTIAL_EMERALD");
const sky = resolvePresetState("CELESTIAL_SKY");
const sun = resolvePresetState("ARCHIVAL_SUN");
const cosmicRose = resolvePresetState("COSMIC_ROSE");
const cosmicEmerald = resolvePresetState("COSMIC_EMERALD");
assert.equal(rose.holo.mode, 0.0, "Archival Rose must use flat matte cotton-rag substrate (holo.mode = 0)");
assert.equal(sage.holo.mode, 0.0, "Archival Sage must use flat matte cotton-rag substrate (holo.mode = 0)");
assert.equal(sky.holo.mode, 0.0, "Archival Sky must use flat matte cotton-rag substrate (holo.mode = 0)");
assert.equal(sun.holo.mode, 0.0, "Archival Sun must use flat matte cotton-rag substrate (holo.mode = 0)");
assert.ok(cosmicRose.holo.mode > 0.5, "Cosmic Rose must preserve cosmic nebula mode");
assert.ok(cosmicEmerald.holo.mode > 0.5, "Cosmic Emerald must preserve cosmic nebula mode");

const roseInkLum = 0.2126 * rose.ink.primaryRgb[0] + 0.7152 * rose.ink.primaryRgb[1] + 0.0722 * rose.ink.primaryRgb[2];
const skyInkLum = 0.2126 * sky.ink.primaryRgb[0] + 0.7152 * sky.ink.primaryRgb[1] + 0.0722 * sky.ink.primaryRgb[2];
const sunInkLum = 0.2126 * sun.ink.primaryRgb[0] + 0.7152 * sun.ink.primaryRgb[1] + 0.0722 * sun.ink.primaryRgb[2];
const sunPaperLum = 0.2126 * sun.paper.baseRgb[0] + 0.7152 * sun.paper.baseRgb[1] + 0.0722 * sun.paper.baseRgb[2];
assert.ok(roseInkLum > 0.90, `Archival Rose primary ink must be crisp pearl-ivory (>0.90 linear), got ${roseInkLum}`);
assert.ok(skyInkLum > 0.95, `Archival Sky primary ink must be crisp cloud-white (>0.95 linear), got ${skyInkLum}`);
assert.ok(sunPaperLum > 0.55 && sunInkLum < 0.04, `Archival Sun must pair light yellow paper (${sunPaperLum.toFixed(3)}) with deep espresso ink (${sunInkLum.toFixed(3)})`);
assert.ok(rose.paper.baseRgb[0] > rose.paper.baseRgb[1] * 1.4, "Archival Rose paper must read unmistakably dusty pink (R > G)");
assert.ok(sage.paper.baseRgb[1] > sage.paper.baseRgb[0] * 1.3, "Archival Sage paper must read unmistakably botanical green (G > R)");
assert.ok(sky.paper.baseRgb[2] > sky.paper.baseRgb[0] * 2.2, "Archival Sky paper must read unmistakably sky blue (B > R)");
assert.ok(sun.paper.baseRgb[0] > sun.paper.baseRgb[2] * 1.8 && sun.paper.baseRgb[1] > sun.paper.baseRgb[2] * 1.5, "Archival Sun paper must read unmistakably warm light yellow (R, G > B)");
console.log(`[PASS] 1. All 10 presets valid | Archival Rose, Sage, Sky & Sun flat matte (holo=0), Cosmic variants preserved`);

// 3. Verify Dune Tarot ornament flag & smooth cross-fade interpolation
const dune = resolvePresetState("DUNE_TAROT");
const archival = resolvePresetState("ASA_SMITH_1850");
assert.equal(dune.duneOrnament, 1.0);
assert.equal(archival.duneOrnament, 0.0);
const mid = lerpPresetState(archival, dune, 0.5);
assert.ok(Math.abs(mid.duneOrnament - 0.5) < 1e-6);
assert.equal(CANOPUS_ARRAKIS_LORE.starName, "Canopus");
assert.equal(CANOPUS_ARRAKIS_LORE.moons.length, 2);
console.log("[PASS] 2. Dune Tarot ornament cross-fade & Canopus/Arrakis lore verified");

// 4. Verify custom Dune arched plate header reads "CELESTIAL SKY OVER MY DUNE SHOWING" + date + movie theater colophon
const duneFrame = buildSheetFrame({
  locationName: "AMC LINCOLN SQUARE",
  titleLocation: "NEW YORK",
  latDeg: 40.7749,
  lonDeg: -73.9819,
  dateStr: "2026-12-18",
  timeStr: "19:00:00",
  tzLabel: "EST",
  customLeftTitle: formatDunePlateLeftTitle("AMC Lincoln Square", "New York, NY"),
  customRightPrefix: null,
});
assert.equal(duneFrame.archedTitle[0].text, "CELESTIAL SKY OVER MY DUNE SHOWING");
assert.equal(duneFrame.archedTitle[1].text, "DECEMBER 18TH, 2026  \u00b7  19:00 EST");
assert.equal(duneFrame.colophon[0].text, "AMC LINCOLN SQUARE");
assert.ok((duneFrame.metrics?.mirrorSymmetryErrDeg ?? duneFrame.mirrorSymmetryErrDeg ?? 0) <= 0.01, `Mirror symmetry error too large`);
assert.equal(duneFrame.metrics?.insetAsymmetryMm ?? duneFrame.neatline?.insetAsymmetryMm ?? 0, 0);
console.log(`[PASS] 3. Dune Showing 3D arched header: "${duneFrame.archedTitle[0].text}" | "${duneFrame.archedTitle[1].text}" | theater="${duneFrame.colophon[0].text}"`);

// 5. Verify theater search & URL deep-link round-trip
assert.ok(FEATURED_DUNE_THEATERS.length >= 25);
assert.ok(DUNE_RELEASE_SHOWTIMES.length >= 5);
const mauiHits = searchFeaturedTheaters("maui");
assert.ok(mauiHits.some((t) => t.name.includes("Maui")), "Expected Maui theater match");
const nyHits = searchFeaturedTheaters("lincoln square");
assert.equal(nyHits[0].name, "AMC Lincoln Square");

const parsed = parseDuneShowingFromUrl(
  new URLSearchParams("preset=DUNE_TAROT&theater=TCL+Chinese+Theatre&city=Hollywood,+CA&lat=34.102&lon=-118.3409&date=2026-12-18&time=19:00&ianaTz=America/Los_Angeles")
);
assert.equal(parsed.theaterName, "TCL Chinese Theatre");
assert.equal(parsed.tzLabel, "PST");
assert.equal(parsed.dateStr, "2026-12-18");
assert.equal(parsed.timeStr, "19:00:00");
const pill = formatDuneShowtimePill(parsed.dateStr, parsed.timeStr, parsed.tzLabel);
assert.equal(pill, "Dec 18, 2026 \u00b7 7:00 PM PST");
console.log(`[PASS] 4. Theater search (${FEATURED_DUNE_THEATERS.length} featured) & deep-link parsing verified (${pill})`);

// 6. Verify branded Celestial Date & Time picker pure calendar math (including leap years)
assert.equal(daysInMonth(2024, 2), 29);
assert.equal(daysInMonth(2026, 2), 28);
assert.deepEqual(parseIsoDate("2026-02-31"), { year: 2026, month: 2, day: 28 });
assert.equal(formatIsoDate({ year: 1991, month: 6, day: 20 }), "1991-06-20");
assert.deepEqual(parseTime24("19:45"), { hour24: 19, minute: 45 });
assert.equal(formatTime24({ hour24: 8, minute: 5 }), "08:05");
console.log("[PASS] 5. Branded Celestial Date & Time slider calendar helpers verified");
console.log("\nALL THEME, DUNE SHOWING & DATE PICKER UNIT TESTS PASSED!");
