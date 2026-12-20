import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  clampMapCamera,
  decodeTopoJsonToSvgPaths,
  parseDirectCoordinates,
  MAP_ZOOM_MIN,
  MAP_ZOOM_MAX,
} from "../src/ui/world-location-picker.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..", "..");
const HEAVENS_DIR = path.resolve(__dirname, "..");

test("clampMapCamera enforces zoom bounds [1..36] and keeps viewBox inside world bounds", () => {
  const full = clampMapCamera(180, 90, 0.2);
  assert.equal(full.zoom, MAP_ZOOM_MIN);
  assert.equal(full.vx, 0);
  assert.equal(full.vy, 0);
  assert.equal(full.vw, 360);
  assert.equal(full.vh, 180);

  // Zoom into Central City, South Dakota (44.3658N, -103.7724W -> x=76.2276, y=45.6342)
  const sd = clampMapCamera(76.2276, 45.6342, 12);
  assert.equal(sd.zoom, 12);
  assert.equal(sd.vw, 30);
  assert.equal(sd.vh, 15);
  assert.ok(sd.vx >= 0 && sd.vx + sd.vw <= 360);
  assert.ok(sd.vy >= 0 && sd.vy + sd.vh <= 180);
  assert.ok(Math.abs(sd.cx - 76.2276) < 0.01);
  assert.ok(Math.abs(sd.cy - 45.6342) < 0.01);

  // Clamp beyond max zoom and edge panning
  const edge = clampMapCamera(-50, 999, 999);
  assert.equal(edge.zoom, MAP_ZOOM_MAX);
  assert.equal(edge.vx, 0);
  assert.ok(Math.abs(edge.vy + edge.vh - 180) < 1e-6);
});

test("decodeTopoJsonToSvgPaths decodes real Natural Earth data/countries-110m.json into 150+ country paths", () => {
  const topoPath = path.join(ROOT_DIR, "data", "countries-110m.json");
  const topo = JSON.parse(fs.readFileSync(topoPath, "utf8"));
  const paths = decodeTopoJsonToSvgPaths(topo, "countries");
  assert.ok(paths.length >= 150, `Expected >= 150 decoded country paths, got ${paths.length}`);
  assert.ok(paths.every((d) => typeof d === "string" && d.startsWith("M") && d.endsWith("Z")));
});

test("parseDirectCoordinates handles South Dakota decimal and N/W coordinates", () => {
  const dec = parseDirectCoordinates("44.3658, -103.7724");
  assert.ok(dec);
  assert.ok(Math.abs(dec.latDeg - 44.3658) < 1e-4);
  assert.ok(Math.abs(dec.lonDeg - (-103.7724)) < 1e-4);

  const hemi = parseDirectCoordinates("44.37N 103.77W");
  assert.ok(hemi);
  assert.ok(Math.abs(hemi.latDeg - 44.37) < 1e-4);
  assert.ok(Math.abs(hemi.lonDeg - (-103.77)) < 1e-4);
});

test("Top readout never switches Tonight/Birth mode on screen; Tonight details open timeline & Birth details open birth editor", () => {
  const mobileSrc = fs.readFileSync(path.join(HEAVENS_DIR, "src/ui/mobile-instruments.js"), "utf8");
  const desktopSrc = fs.readFileSync(path.join(HEAVENS_DIR, "src/ui/desktop-instruments.js"), "utf8");
  const mobileCss = fs.readFileSync(path.join(HEAVENS_DIR, "mobile-ui.css"), "utf8");

  // Mode toggle must NOT be wired on the top readout title in mobile or desktop
  assert.equal(mobileSrc.includes('data-m-top-action="toggle-mode"'), false, "Mobile top readout must not toggle Tonight/Birth mode");
  assert.ok(mobileSrc.includes('data-m-top-action="${actionKey}"'), "Mobile top readout details must dispatch timeline/birth-edit");
  assert.ok(mobileSrc.includes("deps.onOpenTimeline"), "Tonight details must invoke deps.onOpenTimeline");
  assert.ok(mobileSrc.includes("deps.onOpenBirthEditor"), "Birth details must invoke deps.onOpenBirthEditor");

  // Desktop sky context strip badge is a non-interactive span, not a mode toggle button
  assert.equal(desktopSrc.includes('<button type="button" class="scs-mode-badge'), false, "Desktop context strip title must not toggle Tonight/Birth mode");
  assert.ok(desktopSrc.includes("deps.onOpenBirthEditor"), "Desktop Birth details must invoke deps.onOpenBirthEditor");

  // Mobile CSS prevents wrapping overlap, strips reading chrome from Timeline/Location sheets, and unhides Location popover
  assert.ok(mobileCss.includes('#mobile-sheet[data-panel="time"] #btn-mobile-text-dec'), "Mobile Timeline sheet must hide A-/A+/Compass/Sources/Copy");
  assert.ok(mobileCss.includes('body.is-fullscreen #mobile-sheet-slot #place-finish-popover:not([hidden])'), "Mobile Location sheet must override fullscreen display:none");
});

test("api/heavens-geocode.js supports comma-less US state splitting, Photon fallback, reverse geocoding, and never caches empty results", () => {
  const geocodeSrc = fs.readFileSync(path.join(ROOT_DIR, "api/heavens-geocode.js"), "utf8");
  assert.ok(geocodeSrc.includes("US_STATE_FULL_NAMES"), "Geocoder must split trailing full US state names without commas");
  assert.ok(geocodeSrc.includes("photon.komoot.io/api"), "Geocoder must include Photon OSM fallback");
  assert.ok(geocodeSrc.includes("photon.komoot.io/reverse"), "Geocoder must support reverse geocoding for map taps");
  assert.ok(geocodeSrc.includes("if (!val || (Array.isArray(val) && val.length === 0)) return;"), "Geocoder must never cache empty arrays");
});
