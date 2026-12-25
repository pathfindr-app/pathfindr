import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  SUNRISE_ALTITUDE_DEG,
  computeMonthMajorMoonPhases,
  computeMoonSnapshotForDate,
  computeSolarTimesForDate,
} from "../src/ephemeris/solar-lunar-calendar.js";
import {
  CALENDAR_JOURNAL_STORAGE_KEY,
  CALENDAR_MARK_COLORS,
  DEFAULT_CALENDAR_LEGEND,
  DOUBLE_TAP_WINDOW_MS,
  SAVED_MOMENTS_LEGACY_KEY,
  SAVED_MOMENTS_STORAGE_KEY,
  addCustomLegendSymbol,
  createCalendarJournalController,
  deleteDayJournalNote,
  getSavedMomentsForDateFromStorage,
  loadCalendarJournalStore,
  removeCustomLegendSymbol,
  renameLegendSymbol,
  renderMajorPhaseSvg,
  saveCalendarJournalStore,
  saveDayJournalEntry,
  setLegendSymbolColor,
  toggleDayLegendMark,
} from "../src/ui/calendar-journal.js";
import { createStearnsMargins } from "../src/ui/stearns-margins.js";
import { createSoundEngine, STARGAZER_UNLOCK_SPEC } from "../src/ui/sound-engine.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HEAVENS_ROOT = path.resolve(__dirname, "..");

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(String(k), String(v)); },
    removeItem: (k) => { map.delete(String(k)); },
    clear: () => map.clear(),
  };
}

test("computeSolarTimesForDate enforces Law 2 null guards and computes accurate sunrise/sunset worldwide", () => {
  assert.equal(SUNRISE_ALTITUDE_DEG, -0.833);

  // Law 2: null / empty / invalid coordinates must NEVER coerce to 0°,0°
  for (const bad of [null, undefined, "", "  ", false, {}, [], NaN]) {
    const res = computeSolarTimesForDate({ dateStr: "2026-12-23", latDeg: bad, lonDeg: -156.3319, ianaTz: "Pacific/Honolulu" });
    assert.equal(res.valid, false, `Expected invalid for latDeg=${JSON.stringify(bad)}`);
    assert.equal(res.sunriseIso, null);
    assert.equal(res.sunsetIso, null);
  }

  // Maui winter solstice period (Dec 23, 2026): sunrise ~6:58 AM HST, sunset ~5:53 PM HST (~10h 55m daylight)
  const maui = computeSolarTimesForDate({
    dateStr: "2026-12-23",
    latDeg: 20.7984,
    lonDeg: -156.3319,
    ianaTz: "Pacific/Honolulu",
  });
  assert.equal(maui.valid, true);
  assert.equal(maui.status, "normal");
  assert.match(maui.sunriseLabel, /^(6:5\d|7:0\d)\s*AM$/i, `Unexpected Maui sunrise: ${maui.sunriseLabel}`);
  assert.match(maui.sunsetLabel, /^5:5\d\s*PM$/i, `Unexpected Maui sunset: ${maui.sunsetLabel}`);
  assert.ok(maui.daylightMin >= 645 && maui.daylightMin <= 665, `Unexpected Maui daylight: ${maui.daylightMin}m`);

  // London summer solstice (Jun 21, 2026): long daylight ~16h 38m (BST)
  const londonSummer = computeSolarTimesForDate({
    dateStr: "2026-06-21",
    latDeg: 51.5074,
    lonDeg: -0.1278,
    ianaTz: "Europe/London",
  });
  assert.equal(londonSummer.valid, true);
  assert.equal(londonSummer.status, "normal");
  assert.ok(londonSummer.daylightMin >= 985 && londonSummer.daylightMin <= 1010, `Unexpected London summer daylight: ${londonSummer.daylightMin}m`);

  // Tromso Arctic polar night (Dec 21, 2026) & midnight sun (Jun 21, 2026)
  const arcticWinter = computeSolarTimesForDate({
    dateStr: "2026-12-21",
    latDeg: 69.6492,
    lonDeg: 18.9553,
    ianaTz: "Europe/Oslo",
  });
  assert.equal(arcticWinter.valid, true);
  assert.equal(arcticWinter.status, "polar_night");
  assert.equal(arcticWinter.sunriseIso, null);

  const arcticSummer = computeSolarTimesForDate({
    dateStr: "2026-06-21",
    latDeg: 69.6492,
    lonDeg: 18.9553,
    ianaTz: "Europe/Oslo",
  });
  assert.equal(arcticSummer.valid, true);
  assert.equal(arcticSummer.status, "polar_day");
  assert.equal(arcticSummer.daylightMin, 1440);

  // Malformed tzOffsetStr must NEVER throw an uncaught RangeError
  const malformedTz = computeSolarTimesForDate({
    dateStr: "2026-12-23",
    latDeg: 20.7984,
    lonDeg: -156.3319,
    tzOffsetStr: "garbage-tz",
  });
  assert.equal(malformedTz.valid, true);

  // High-latitude Reykjavik summer midnight-straddling day: daylightMin must still be finite (~20-22h)
  const reykjavik = computeSolarTimesForDate({
    dateStr: "2026-06-21",
    latDeg: 64.1466,
    lonDeg: -21.9426,
    ianaTz: "Atlantic/Reykjavik",
  });
  assert.equal(reykjavik.valid, true);
  assert.ok(reykjavik.daylightMin >= 1200 && reykjavik.daylightMin <= 1320, `Unexpected Reykjavik solstice daylight: ${reykjavik.daylightMin}m`);

  // Grazing high-latitude Svalbard day (Feb 16): brief daylight crossing must resolve as normal (NOT polar_night)
  const svalbard = computeSolarTimesForDate({
    dateStr: "2026-02-16",
    latDeg: 78.2232,
    lonDeg: 15.6267,
    ianaTz: "Arctic/Longyearbyen",
  });
  assert.equal(svalbard.valid, true);
  assert.equal(svalbard.status, "normal");
  assert.ok(svalbard.sunriseLabel && svalbard.sunsetLabel, "Svalbard Feb 16 must compute both sunrise and sunset");
  assert.ok(svalbard.daylightMin > 60 && svalbard.daylightMin < 180, `Unexpected Svalbard Feb 16 daylight: ${svalbard.daylightMin}m`);

  // IDL skipped civil dates (Kwajalein 1993-08-20 & Apia 2011-12-30) must return skipped_date (never phantom daylight or polar_night)
  const kwajalein = computeSolarTimesForDate({
    dateStr: "1993-08-20",
    latDeg: 8.7167,
    lonDeg: 167.7333,
    ianaTz: "Pacific/Kwajalein",
  });
  assert.equal(kwajalein.valid, false);
  assert.equal(kwajalein.status, "skipped_date");

  const apia = computeSolarTimesForDate({
    dateStr: "2011-12-30",
    latDeg: -13.8333,
    lonDeg: -171.7667,
    ianaTz: "Pacific/Apia",
  });
  assert.equal(apia.valid, false);
  assert.equal(apia.status, "skipped_date");

  // Out-of-range / invalid instantUtcMs must return null cleanly without throwing RangeError
  assert.equal(computeMoonSnapshotForDate({ dateStr: "2026-12-23", instantUtcMs: 1e20 }), null);
  assert.equal(computeMoonSnapshotForDate({ dateStr: "2026-12-23", instantUtcMs: NaN }), null);
  assert.equal(computeMoonSnapshotForDate({ dateStr: "2026-12-23", instantUtcMs: "invalid" }), null);
});

test("computeMonthMajorMoonPhases locates exact analytical major phases for December 2026", () => {
  const phases = computeMonthMajorMoonPhases({
    year: 2026,
    month: 12,
    ianaTz: "UTC",
  });
  // Dec 2026 UTC contains 5 major lunar phases (two Last Quarters: Dec 1 & Dec 30!)
  assert.equal(phases.length, 5, `Expected 5 major phases in Dec 2026 UTC, got ${phases.length}`);
  assert.deepEqual(
    phases.map((p) => [p.dateStr, p.phaseKey]),
    [
      ["2026-12-01", "last_quarter"],
      ["2026-12-09", "new"],
      ["2026-12-17", "first_quarter"],
      ["2026-12-24", "full"],
      ["2026-12-30", "last_quarter"],
    ]
  );

  for (const key of ["new", "first_quarter", "full", "last_quarter"]) {
    const svg = renderMajorPhaseSvg(key, 11);
    assert.ok(svg.includes("<svg"), `Expected valid SVG for ${key}`);
  }

  const snap = computeMoonSnapshotForDate({
    dateStr: "2026-12-24",
    latDeg: 20.7984,
    lonDeg: -156.3319,
    ianaTz: "Pacific/Honolulu",
  });
  assert.ok(snap && snap.illumPct >= 97, `Expected near-Full illumination on Dec 24, 2026, got ${snap?.illumPct}%`);
  assert.equal(snap.topocentric, false, "Moon snapshot must truthfully report geocentric frame");
  assert.equal(
    computeMoonSnapshotForDate({ dateStr: "2026-12-24", latDeg: 95, lonDeg: 0 }),
    null,
    "Out-of-range latitude must fail closed to null"
  );
});

test("Calendar & Journal store supports legend marks, custom symbols, journal notes, and persistence", () => {
  const storage = createMemoryStorage();
  let store = loadCalendarJournalStore(storage);
  assert.equal(store.legend.length, DEFAULT_CALENDAR_LEGEND.length);

  // Stamp built-in symbol on a date
  store = toggleDayLegendMark(store, "2026-12-23", "notable");
  assert.deepEqual(store.days["2026-12-23"].marks, ["notable"]);

  // Add custom symbol & stamp it
  const added = addCustomLegendSymbol(store, { glyph: "\u2605", label: "Surf Dawn" });
  assert.equal(added.ok, true);
  assert.equal(added.item.custom, true);
  store = toggleDayLegendMark(added.store, "2026-12-23", added.item.id);
  assert.equal(store.days["2026-12-23"].marks.length, 2);

  // Save journal note
  store = saveDayJournalEntry(store, "2026-12-23", {
    title: "Solstice Clear Sky",
    body: "Watched Jupiter rise before twilight.",
  });
  saveCalendarJournalStore(store, storage);

  // Reload from storage and verify full fidelity
  const reloaded = loadCalendarJournalStore(storage);
  assert.equal(reloaded.days["2026-12-23"].title, "Solstice Clear Sky");
  assert.equal(reloaded.days["2026-12-23"].body, "Watched Jupiter rise before twilight.");
  assert.ok(reloaded.legend.some((item) => item.label === "Surf Dawn" && item.custom));

  // Rename legend symbol label cleanly
  const renamed = renameLegendSymbol(reloaded, added.item.id, "Dawn Patrol");
  assert.ok(renamed.legend.some((item) => item.id === added.item.id && item.label === "Dawn Patrol"));

  // SanitizeStore must preserve custom symbol IDs > 24 chars without orphaning day marks
  const longIdStore = {
    version: 1,
    legend: [...DEFAULT_CALENDAR_LEGEND, { id: "custom_1798015017864_abcdef12", glyph: "\u2605", label: "Long ID", custom: true }],
    days: {
      "2026-12-25": { marks: ["custom_1798015017864_abcdef12"], title: "", body: "", updatedAt: "2026-12-25T00:00:00Z" },
    },
  };
  saveCalendarJournalStore(longIdStore, storage);
  const reloadedLong = loadCalendarJournalStore(storage);
  assert.deepEqual(reloadedLong.days["2026-12-25"].marks, ["custom_1798015017864_abcdef12"]);

  // Removing custom symbol cleans day marks cleanly while preserving note
  const afterRemoveSym = removeCustomLegendSymbol(renamed, added.item.id);
  assert.equal(afterRemoveSym.days["2026-12-23"].marks.includes(added.item.id), false);
  assert.equal(afterRemoveSym.days["2026-12-23"].title, "Solstice Clear Sky");

  // Clearing note keeps remaining day marks intact
  const afterClearNote = deleteDayJournalNote(afterRemoveSym, "2026-12-23");
  assert.equal(afterClearNote.days["2026-12-23"].title, "");
  assert.deepEqual(afterClearNote.days["2026-12-23"].marks, ["notable"]);
  assert.ok(CALENDAR_JOURNAL_STORAGE_KEY.startsWith("pathfindr."));
});

test("Mobile cleanup, Desktop right-side Calendar/Journal, and Birth Chart guardrails are enforced in markup & code", () => {
  const indexHtml = fs.readFileSync(path.join(HEAVENS_ROOT, "index.html"), "utf8");
  const mobileJs = fs.readFileSync(path.join(HEAVENS_ROOT, "src/ui/mobile-instruments.js"), "utf8");
  const appJs = fs.readFileSync(path.join(HEAVENS_ROOT, "src/app.js"), "utf8");
  const cjCss = fs.readFileSync(path.join(HEAVENS_ROOT, "calendar-journal.css"), "utf8");

  // 1. Mobile undo & mobile fullscreen triggers removed
  assert.equal(indexHtml.includes('id="btn-mobile-undo"'), false, "#btn-mobile-undo must be removed");
  assert.equal(indexHtml.includes('id="btn-mobile-fullscreen"'), false, "#btn-mobile-fullscreen must be removed");

  // 2. Mobile bottom dock replaces Guide with Calendar & Journal using custom Nano Banana icon
  const dockMatch = indexHtml.match(/<nav id="mobile-glyph-dock"[\s\S]*?<\/nav>/);
  assert.ok(dockMatch, "#mobile-glyph-dock must exist");
  assert.equal(dockMatch[0].includes('data-dock-panel="guide"'), false, "Guide must be replaced in mobile bottom dock");
  assert.ok(dockMatch[0].includes('data-dock-panel="journal"'), "Calendar & Journal must live in mobile bottom dock");
  assert.ok(dockMatch[0].includes("cj-icon-mask"), "Mobile dock must use CSS-masked custom Nano Banana icon");
  assert.ok(cjCss.includes("./assets/icons/calendar-journal.png"), "calendar-journal.css must reference custom Nano Banana icon");
  assert.ok(fs.existsSync(path.join(HEAVENS_ROOT, "assets/icons/calendar-journal.png")), "Custom Nano Banana icon PNG must exist");

  // 3. Desktop trigger & right-side drawer exist
  assert.ok(indexHtml.includes('id="desktop-calendar-trigger"'), "Desktop Calendar & Journal trigger must exist");
  assert.ok(indexHtml.includes('id="desktop-calendar-journal-drawer"'), "Desktop right-side drawer must exist");

  // 4. Print Keepsake removed from mobile menu & moments drawer; Share Card & Privacy preserved
  assert.equal(/Print Keepsake/i.test(mobileJs), false, "Print Keepsake must be removed from mobile-instruments.js");
  assert.ok(mobileJs.includes('data-m-log-action="share-card"'), "Share Card must remain in mobile menu");
  assert.ok(mobileJs.includes('data-m-log-action="privacy"'), "Privacy Settings must remain in mobile menu");
  assert.ok(mobileJs.includes('data-m-log-action="manage-charts"'), "Manage Saved Charts must exist in mobile menu");

  // 5. Chart tab contains zero hardcoded Rowan/Elena/Soren/Maren/Kenji showcase buttons & zero inline × delete on chips or modal
  const natalStripMatch = indexHtml.match(/<div id="natal-showcase-strip"[\s\S]*?<\/div>/);
  assert.ok(natalStripMatch, "#natal-showcase-strip must exist");
  for (const persona of ["rowan", "elena", "soren", "maren", "kenji"]) {
    assert.equal(
      natalStripMatch[0].includes(`data-showcase-persona="${persona}"`),
      false,
      `Hardcoded showcase persona "${persona}" must not clutter Chart strip`
    );
  }
  const onboardingJs = fs.readFileSync(path.join(HEAVENS_ROOT, "src/ui/onboarding-tour.js"), "utf8");
  assert.equal(onboardingJs.includes("ob-chart-chip-del"), false, "One-tap delete button must not exist in birth modal");
  assert.equal(onboardingJs.includes('id="ob-erase-local"'), false, "Destructive Erase Local Data button must not exist inside birth modal");
  assert.equal(indexHtml.includes('id="btn-inline-erase-birth"'), false, "Inline erase button must be removed from chart tab");
  assert.equal(indexHtml.includes('value="Rowan"'), false, "Inline birth editor must not prefill Rowan");
  const stearnsSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/ui/stearns-margins.js"), "utf8");
  assert.match(
    stearnsSrc,
    /if\s*\(currentIsSampleBirth\)\s*\{\s*return\s*"Sample Chart/,
    "computeBirthStampDisplay must guard sample birth so Rowan never leaks"
  );
  assert.ok(indexHtml.includes('id="account-saved-charts-list"'), "Safe chart deletion list must live in Account menu");
  assert.equal(appJs.includes('delBtn.className = "saved-client-chip-del"'), false, "Accidental inline delete button must be removed from chart chips");

  // 6. Anti-AI-Slop CSS check: zero pill badges (`border-radius: 999px`) in calendar-journal.css
  assert.equal(/border-radius:\s*(999|50%|1\d|2\d)/i.test(cjCss), false, "calendar-journal.css must not use rounded pills or card boxes");

  // 7. Upgrade veil theme ordering: Cosmic Rose & Cosmic Emerald MUST appear after Archival Sun
  const sunIdx = indexHtml.indexOf('data-veil-preset="ARCHIVAL_SUN"');
  const cosmicRoseIdx = indexHtml.indexOf('data-veil-preset="COSMIC_ROSE"');
  const cosmicEmeraldIdx = indexHtml.indexOf('data-veil-preset="COSMIC_EMERALD"');
  assert.ok(sunIdx > 0 && cosmicRoseIdx > sunIdx && cosmicEmeraldIdx > cosmicRoseIdx, "Cosmic themes must appear at the very end");

  // 8. Guardrail: calendar-journal.css preserves live 10-theme cascade (body, .cj-root) and zero mobile backdrop-filter
  assert.match(cjCss, /body,\s*\r?\n\.cj-root\s*\{/, "calendar-journal.css must preserve body, .cj-root 10-theme cascade");
  const mobileMediaBlocks = cjCss.match(/@media\s*\(max-width:\s*(?:1039|390)px\)\s*\{[\s\S]*?\n\}/g) || [];
  for (const blk of mobileMediaBlocks) {
    assert.equal(/backdrop-filter/i.test(blk), false, "calendar-journal.css must never apply backdrop-filter on mobile (<1040px)");
  }
});

// Lightweight interactive mock DOM helper for Calendar/Journal & Sky Key unit tests
function createMockEventHost() {
  const listeners = new Map();
  let html = "";
  const host = {
    hidden: false,
    dataset: {},
    innerHTML: "",
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    dispatch(type, eventObj) {
      for (const fn of listeners.get(type) || []) fn(eventObj);
    },
    contains: () => true,
    closest: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
  };
  Object.defineProperty(host, "innerHTML", {
    get: () => html,
    set: (v) => { html = String(v); },
  });
  return host;
}

function makeMockButton(dataset = {}, classes = []) {
  const classSet = new Set(classes);
  const btn = {
    tagName: "BUTTON",
    dataset: { ...dataset },
    classList: {
      contains: (c) => classSet.has(c),
      add: (c) => classSet.add(c),
      remove: (c) => classSet.delete(c),
      toggle: (c, f) => (f === undefined ? (classSet.has(c) ? classSet.delete(c) : classSet.add(c)) : (f ? classSet.add(c) : classSet.delete(c))),
    },
    closest: (sel) => {
      if (sel === "button" || sel === "[data-cj-date]") {
        return sel === "[data-cj-date]" && !btn.dataset.cjDate ? null : btn;
      }
      return null;
    },
    focus: () => {},
  };
  return btn;
}

test("Calendar double-tap opens that day's clean Journal entry without conflicting with single-tap preview or scroll drag", () => {
  const storage = createMemoryStorage();
  const mobileHost = createMockEventHost();
  let clock = 1000;

  const ctrl = createCalendarJournalController({
    storage,
    nowMs: () => clock,
    getObserverContext: () => ({
      latDeg: 20.7984,
      lonDeg: -156.3319,
      ianaTz: "Pacific/Honolulu",
      locationLabel: "Maui, HI",
    }),
  });
  ctrl.mountMobile(mobileHost);
  ctrl.renderMobile({ view: "calendar", resetScroll: true });
  assert.equal(ctrl.getView(), "calendar");
  assert.equal(DOUBLE_TAP_WINDOW_MS, 320);

  const dec24Btn = makeMockButton({ cjDate: "2026-12-24" }, ["cj-cell"]);
  const dec25Btn = makeMockButton({ cjDate: "2026-12-25" }, ["cj-cell"]);

  // 1. Single tap selects date and stays in calendar preview
  mobileHost.dispatch("click", { target: dec24Btn });
  assert.equal(ctrl.getState().selectedDateStr, "2026-12-24");
  assert.equal(ctrl.getView(), "calendar");

  // 2. Slow second tap (> 320ms) stays in calendar view
  clock += 450;
  mobileHost.dispatch("click", { target: dec24Btn });
  assert.equal(ctrl.getView(), "calendar");

  // 3. Fast tap on a DIFFERENT date stays in calendar view
  clock += 120;
  mobileHost.dispatch("click", { target: dec25Btn });
  assert.equal(ctrl.getState().selectedDateStr, "2026-12-25");
  assert.equal(ctrl.getView(), "calendar");

  // 4. Scroll-drag (> 10px pointermove) within 150ms must NOT trigger double-tap jump
  clock += 150;
  mobileHost.dispatch("pointerdown", { target: dec25Btn, clientX: 100, clientY: 200 });
  mobileHost.dispatch("pointermove", { target: dec25Btn, clientX: 100, clientY: 235 });
  mobileHost.dispatch("click", { target: dec25Btn });
  assert.equal(ctrl.getView(), "calendar", "Dragged scroll gesture must never trigger double-tap");

  // 5. Crisp double-tap (<= 320ms) on the SAME date immediately opens clean Journal entry
  clock += 500;
  mobileHost.dispatch("pointerdown", { target: dec24Btn, clientX: 80, clientY: 160 });
  mobileHost.dispatch("click", { target: dec24Btn });
  assert.equal(ctrl.getView(), "calendar");
  clock += 180;
  mobileHost.dispatch("pointerdown", { target: dec24Btn, clientX: 81, clientY: 161 });
  mobileHost.dispatch("click", { target: dec24Btn });
  assert.equal(ctrl.getView(), "journal", "Second tap within 320ms on same day must open Journal");
  assert.equal(ctrl.getState().selectedDateStr, "2026-12-24");
  assert.equal(ctrl.getState().marksOpen, false, "Double-tap Journal view must open cleanly with Marks drawer closed");
});

test("Dedicated Marks toggle button & per-mark custom colors persist and render live across Calendar and Journal", () => {
  const storage = createMemoryStorage();
  const mobileHost = createMockEventHost();

  // Verify curated 7-color palette hexes & sun contrast variants
  assert.deepEqual(
    CALENDAR_MARK_COLORS.map((c) => c.hex),
    ["#e8c77a", "#6fd8e6", "#e49bb6", "#6fd1a4", "#b39ddb", "#e59872", "#f2e6cc"]
  );
  for (const swatch of CALENDAR_MARK_COLORS) {
    assert.match(swatch.sunHex, /^#[0-9a-f]{6}$/i, `Swatch ${swatch.id} must define high-contrast sunHex`);
  }

  // Pure store color persistence on both default and custom marks
  let store = loadCalendarJournalStore(storage);
  store = setLegendSymbolColor(store, "notable", "#6fd8e6");
  const added = addCustomLegendSymbol(store, { glyph: "\u2605", label: "Comet Sighting", color: "#e49bb6" });
  assert.equal(added.ok, true);
  assert.equal(added.item.color, "#e49bb6");
  store = toggleDayLegendMark(added.store, "2026-12-24", "notable");
  store = toggleDayLegendMark(store, "2026-12-24", added.item.id);
  saveCalendarJournalStore(store, storage);

  const reloaded = loadCalendarJournalStore(storage);
  assert.equal(reloaded.legend.find((l) => l.id === "notable")?.color, "#6fd8e6");
  assert.equal(reloaded.legend.find((l) => l.id === added.item.id)?.color, "#e49bb6");

  // Controller UI: Marks panel closed by default in Journal, opened by dedicated [data-cj-action="toggle-marks"]
  const ctrl = createCalendarJournalController({
    storage,
    getObserverContext: () => ({
      latDeg: 20.7984,
      lonDeg: -156.3319,
      ianaTz: "Pacific/Honolulu",
      locationLabel: "Maui, HI",
    }),
  });
  ctrl.mountMobile(mobileHost);
  ctrl.selectDate("2026-12-24", { syncMonth: true });
  ctrl.setView("journal", { resetScroll: true });

  assert.match(mobileHost.innerHTML, /data-cj-action="toggle-marks"[^>]*aria-expanded="false"/, "Journal must render dedicated Marks button closed by default");
  assert.equal(mobileHost.innerHTML.includes('data-cj-marks-panel="true"'), false, "Marks picker grid must stay hidden until Marks button is tapped");
  assert.match(mobileHost.innerHTML, /--cj-mark-dark:#6fd8e6;--cj-mark-sun:#0c6278;/, "Selected-day mark badge must render custom Cyan color tokens");
  assert.match(mobileHost.innerHTML, /--cj-mark-dark:#e49bb6;--cj-mark-sun:#963458;/, "Custom symbol mark badge must render custom Rose color tokens");

  // Tap dedicated Marks button -> expands Marks panel
  mobileHost.dispatch("click", { target: makeMockButton({ cjAction: "toggle-marks" }) });
  assert.equal(ctrl.getState().marksOpen, true);
  assert.match(mobileHost.innerHTML, /data-cj-action="toggle-marks"[^>]*aria-expanded="true"/);
  assert.ok(mobileHost.innerHTML.includes('data-cj-marks-panel="true"'), "Marks panel must open when Marks button is clicked");

  // Open color picker for "notable" and switch color to Emerald #6fd1a4
  mobileHost.dispatch("click", { target: makeMockButton({ cjPickColorFor: "notable" }) });
  assert.ok(mobileHost.innerHTML.includes('data-cj-color-row="notable"'));
  mobileHost.dispatch("click", { target: makeMockButton({ cjColorTarget: "notable", cjSetColor: "#6fd1a4" }) });

  const afterColorReload = loadCalendarJournalStore(storage);
  assert.equal(afterColorReload.legend.find((l) => l.id === "notable")?.color, "#6fd1a4");

  // Calendar grid cells also render live mark color tokens
  ctrl.setView("calendar", { resetScroll: true });
  assert.match(mobileHost.innerHTML, /cj-cell-mark cj-mark-colored" style="--cj-mark-dark:#6fd1a4;--cj-mark-sun:#176b48;/);
});

test("Saved Skies for This Day filters YYYY-MM-DD from storage/deps, displays zoom badge > 1.05x, and invokes restore callback", () => {
  const storage = createMemoryStorage();
  const canonicalMoment = {
    id: "mom_dec24_zoomed",
    title: "Orion Over Haleakala",
    dateStr: "2026-12-24",
    timeStr: "21:30",
    zoom: 2.4,
    cameraX: 0.18,
    cameraY: -0.12,
    savedAtIso: "2026-12-24T21:30:00.000Z",
  };
  const legacyMoment = {
    id: "mom_dec24_wide",
    label: "Sunset Horizon",
    dateStr: "2026-12-24",
    timeStr: "18:05",
    zoom: 1.0,
    savedAtIso: "2026-12-24T18:05:00.000Z",
  };
  const otherDayMoment = {
    id: "mom_dec25_other",
    title: "Christmas Dawn",
    dateStr: "2026-12-25",
    timeStr: "06:15",
    zoom: 3.1,
    savedAtIso: "2026-12-25T06:15:00.000Z",
  };

  storage.setItem(SAVED_MOMENTS_STORAGE_KEY, JSON.stringify([canonicalMoment, otherDayMoment]));
  storage.setItem(SAVED_MOMENTS_LEGACY_KEY, JSON.stringify([legacyMoment, canonicalMoment]));

  // Pure storage helper filters strictly by dateStr and deduplicates across both keys
  const dec24Moments = getSavedMomentsForDateFromStorage("2026-12-24", storage);
  assert.equal(dec24Moments.length, 2);
  assert.deepEqual(dec24Moments.map((m) => m.id), ["mom_dec24_zoomed", "mom_dec24_wide"]);

  const mobileHost = createMockEventHost();
  const restored = [];
  const savedTriggers = [];
  const ctrl = createCalendarJournalController({
    storage,
    onRestoreSavedMoment: (m) => restored.push(m),
    onSaveCurrentSky: (ctx) => savedTriggers.push(ctx),
    getObserverContext: () => ({
      latDeg: 20.7984,
      lonDeg: -156.3319,
      ianaTz: "Pacific/Honolulu",
      locationLabel: "Maui, HI",
    }),
  });
  ctrl.mountMobile(mobileHost);
  ctrl.selectDate("2026-12-24", { syncMonth: true });
  ctrl.setView("journal", { resetScroll: true });

  assert.ok(mobileHost.innerHTML.includes("SAVED SKIES FOR THIS DAY"));
  assert.ok(mobileHost.innerHTML.includes("Orion Over Haleakala"));
  assert.ok(mobileHost.innerHTML.includes("Sunset Horizon"));
  assert.equal(mobileHost.innerHTML.includes("Christmas Dawn"), false, "Other dates must not bleed into Dec 24 Journal");
  assert.match(mobileHost.innerHTML, /data-cj-zoom-badge="true">2\.4&times;<\/span>/, "Zoom > 1.05x must display zoom badge");
  assert.equal((mobileHost.innerHTML.match(/data-cj-zoom-badge="true"/g) || []).length, 1, "1.0x sky must not show zoom badge");
  assert.ok(mobileHost.innerHTML.includes('data-cj-action="save-current-sky"'), "Save Current Sky shortcut must appear when callback is provided");

  // Tap first saved sky -> invokes onRestoreSavedMoment with exact moment object
  mobileHost.dispatch("click", { target: makeMockButton({ cjRestoreMoment: "0" }) });
  assert.equal(restored.length, 1);
  assert.equal(restored[0].id, "mom_dec24_zoomed");
  assert.equal(restored[0].zoom, 2.4);
  assert.equal(restored[0].cameraX, 0.18);

  // Tap Save Current Sky shortcut
  mobileHost.dispatch("click", { target: makeMockButton({ cjAction: "save-current-sky" }) });
  assert.equal(savedTriggers.length, 1);
  assert.equal(savedTriggers[0].dateStr, "2026-12-24");
});

test("Calendar red-team fixes: WebKit/Android click safety, local-tz moments, exact lunar phase day readout, brush/filter/edit marks & month jump", () => {
  const storage = createMemoryStorage();
  const mobileHost = createMockEventHost();
  const skyCalls = [];
  const deletedMoments = [];

  // 1. Legacy saved moment without dateStr must resolve in observer's local IANA timezone (Hawaii 8pm Dec 24 != Dec 25 UTC)
  storage.setItem(SAVED_MOMENTS_STORAGE_KEY, JSON.stringify([
    {
      id: "mom_maui_eve",
      title: "Maui Evening Sky",
      timestampIso: "2026-12-25T06:00:00.000Z",
      ianaTz: "Pacific/Honolulu",
      zoom: 1.8,
    },
  ]));
  assert.equal(getSavedMomentsForDateFromStorage("2026-12-24", storage).length, 1, "8pm HST Dec 24 must resolve to Dec 24");
  assert.equal(getSavedMomentsForDateFromStorage("2026-12-25", storage).length, 0, "8pm HST Dec 24 must not bleed into Dec 25 UTC");

  const ctrl = createCalendarJournalController({
    storage,
    onSelectSkyDate: (dateStr, opts) => skyCalls.push({ dateStr, opts }),
    onDeleteSavedMoment: (id) => deletedMoments.push(id),
    getObserverContext: () => ({
      latDeg: 40.7128,
      lonDeg: -74.006,
      ianaTz: "America/New_York",
      locationLabel: "New York, NY",
      activeSkyDateStr: "2026-12-25",
      activeMode: "local",
    }),
  });
  ctrl.mountMobile(mobileHost);
  ctrl.renderMobile({ view: "calendar", resetScroll: true });

  // 2. Exact lunar phase day readout matches grid phase icon & displays exact local time (Dec 17 2026 NYC = First Quarter 12:43 AM)
  ctrl.selectDate("2026-12-17", { syncMonth: true });
  assert.ok(mobileHost.innerHTML.includes("First Quarter"), "First Quarter day detail must display First Quarter (not contradictory Waxing Gibbous)");
  assert.match(mobileHost.innerHTML, /12:43\s*AM/i, "First Quarter day detail must display exact local phase time");

  // 3. Live Sky button only appears when sky is actually off live (never when sky is already live on today)
  assert.equal(mobileHost.innerHTML.includes('data-cj-action="return-live"'), false, "Live Sky must not appear when sky is already live today");

  // 4. Jump Sky vs Daily Reading split
  mobileHost.dispatch("click", { target: makeMockButton({ cjAction: "jump-sky-only" }) });
  assert.equal(skyCalls.length, 1);
  assert.equal(skyCalls[0].dateStr, "2026-12-17");
  assert.equal(skyCalls[0].opts.openReading, false);

  // 5. Right-click pointerdown/pointerup must NEVER synthesize a mark click (no fastBtnTap ghost-click hack!)
  let syntheticClicks = 0;
  const markBtn = makeMockButton({ cjMark: "notable" });
  markBtn.isConnected = true;
  markBtn.click = () => { syntheticClicks += 1; };
  mobileHost.dispatch("pointerdown", { target: markBtn, pointerId: 1, pointerType: "mouse", button: 2, clientX: 40, clientY: 40 });
  mobileHost.dispatch("pointerup", { target: markBtn, pointerId: 1, pointerType: "mouse", button: 2, clientX: 40, clientY: 40 });
  assert.equal(syntheticClicks, 0, "pointerup must never synthesize btn.click() on marks");

  // 6. Month step keeps selectedDateStr inside the viewed month, and inline Month/Year picker jumps cleanly
  mobileHost.dispatch("click", { target: makeMockButton({ cjMonthStep: "1" }) });
  assert.equal(ctrl.getState().year, 2027);
  assert.equal(ctrl.getState().month, 1);
  assert.ok(ctrl.getState().selectedDateStr.startsWith("2027-01-"), "Stepping month must keep selectedDateStr inside the viewed month");

  mobileHost.dispatch("click", { target: makeMockButton({ cjAction: "toggle-month-picker" }) });
  assert.equal(ctrl.getState().monthPickerOpen, true);
  mobileHost.dispatch("click", { target: makeMockButton({ cjPickerYearStep: "-1" }) });
  mobileHost.dispatch("click", { target: makeMockButton({ cjPickMonth: "12" }) });
  assert.equal(ctrl.getState().year, 2026);
  assert.equal(ctrl.getState().month, 12);
  assert.equal(ctrl.getState().monthPickerOpen, false);

  // 7. Multi-day Stamp Brush mode stamps multiple calendar days in 1 tap each & Icon Filter highlights matching days
  mobileHost.dispatch("click", { target: makeMockButton({ cjAction: "toggle-marks" }) });
  mobileHost.dispatch("click", { target: makeMockButton({ cjAction: "toggle-brush" }) });
  assert.ok(ctrl.getState().stampBrushSymbolId, "Brush mode must activate a stamp brush symbol");
  const brushId = ctrl.getState().stampBrushSymbolId;
  mobileHost.dispatch("click", { target: makeMockButton({ cjDate: "2026-12-10" }, ["cj-cell"]) });
  mobileHost.dispatch("click", { target: makeMockButton({ cjDate: "2026-12-11" }, ["cj-cell"]) });
  assert.equal(ctrl.getView(), "calendar", "Brush taps must stay in Calendar view");
  assert.ok(ctrl.getState().store.days["2026-12-10"]?.marks.includes(brushId));
  assert.ok(ctrl.getState().store.days["2026-12-11"]?.marks.includes(brushId));
  mobileHost.dispatch("click", { target: makeMockButton({ cjAction: "clear-brush" }) });

  // Icon filter highlights matching days and dims non-matching days
  mobileHost.dispatch("click", { target: makeMockButton({ cjFilterSymbol: brushId }) });
  assert.ok(mobileHost.innerHTML.includes("is-filter-match"));
  assert.ok(mobileHost.innerHTML.includes("is-filter-dim"));
  mobileHost.dispatch("click", { target: makeMockButton({ cjAction: "clear-filter" }) });

  // 8. 8-mark cap gives clear user feedback instead of silently dropping the 9th mark
  ctrl.selectDate("2026-12-20", { syncMonth: true });
  for (const sym of DEFAULT_CALENDAR_LEGEND) {
    mobileHost.dispatch("click", { target: makeMockButton({ cjMark: sym.id }) });
  }
  assert.equal(ctrl.getState().store.days["2026-12-20"].marks.length, 8);
  const addedExtra = addCustomLegendSymbol(ctrl.getState().store, { glyph: "\u2605", label: "Ninth" });
  saveCalendarJournalStore(addedExtra.store, storage);
  ctrl.reloadFromStorage();
  mobileHost.dispatch("click", { target: makeMockButton({ cjMark: addedExtra.item.id }) });
  assert.match(ctrl.getState().marksFeedback, /Up to 8 marks per day/i, "9th mark must surface clear limit feedback");

  // 9. Edit Marks mode switches to 1-column edit layout & supports resetting color to Theme Default
  mobileHost.dispatch("click", { target: makeMockButton({ cjAction: "toggle-edit-marks" }) });
  assert.ok(mobileHost.innerHTML.includes("cj-legend-grid--edit"));
  mobileHost.dispatch("click", { target: makeMockButton({ cjPickColorFor: "notable" }) });
  mobileHost.dispatch("click", { target: makeMockButton({ cjColorTarget: "notable", cjSetColor: "#6fd8e6" }) });
  assert.equal(loadCalendarJournalStore(storage).legend.find((l) => l.id === "notable")?.color, "#6fd8e6");
  mobileHost.dispatch("click", { target: makeMockButton({ cjPickColorFor: "notable" }) });
  mobileHost.dispatch("click", { target: makeMockButton({ cjColorTarget: "notable", cjSetColor: "" }) });
  assert.equal(loadCalendarJournalStore(storage).legend.find((l) => l.id === "notable")?.color, undefined, "Empty color swatch must reset to theme default");

  // 10. Journal Saved Skies 2-tap delete & Saved Sky indicator on Calendar grid
  assert.ok(mobileHost.innerHTML.includes("cj-cell-sky-dot"), "Calendar grid must indicate days with saved skies");
  ctrl.selectDate("2026-12-24", { syncMonth: true });
  ctrl.setView("journal", { resetScroll: true });
  mobileHost.dispatch("click", { target: makeMockButton({ cjDeleteMoment: "mom_maui_eve" }) });
  assert.equal(deletedMoments.length, 0, "First delete tap must arm confirmation");
  mobileHost.dispatch("click", { target: makeMockButton({ cjDeleteMoment: "mom_maui_eve" }) });
  assert.deepEqual(deletedMoments, ["mom_maui_eve"], "Second delete tap must invoke onDeleteSavedMoment");

  // 11. Default glyphs never collide with New Moon circle or color-emoji codepoints
  assert.equal(DEFAULT_CALENDAR_LEGEND.some((s) => s.glyph === "\u25CB" || s.glyph === "\u26A1"), false);
});

// Minimal DOM tree node for testing Sky Key Planets vs Constellations strict separation
function createMockTreeEl(tag = "DIV", { id = "", classes = [], attrs = {} } = {}) {
  const classSet = new Set(classes);
  const children = [];
  const listeners = new Map();
  let _innerHTML = "";
  let _textContent = "";

  const el = {
    tagName: tag.toUpperCase(),
    id,
    hidden: false,
    open: false,
    dataset: {},
    parentElement: null,
    children,
    classList: {
      add: (...cs) => cs.forEach((c) => classSet.add(c)),
      remove: (...cs) => cs.forEach((c) => classSet.delete(c)),
      contains: (c) => classSet.has(c),
      toggle: (c, force) => {
        const next = force === undefined ? !classSet.has(c) : Boolean(force);
        if (next) classSet.add(c);
        else classSet.delete(c);
        return next;
      },
    },
    setAttribute(k, v) { attrs[k] = String(v); },
    getAttribute(k) { return attrs[k] ?? null; },
    addEventListener(t, fn) {
      if (!listeners.has(t)) listeners.set(t, []);
      listeners.get(t).push(fn);
    },
    click() {
      for (const fn of listeners.get("click") || []) fn({ target: el, preventDefault() {}, stopPropagation() {} });
    },
    appendChild(child) {
      if (child.parentElement && child.parentElement !== el) {
        const idx = child.parentElement.children.indexOf(child);
        if (idx >= 0) child.parentElement.children.splice(idx, 1);
      }
      child.parentElement = el;
      children.push(child);
      return child;
    },
    insertBefore(child, ref) {
      if (child.parentElement && child.parentElement !== el) {
        const idx = child.parentElement.children.indexOf(child);
        if (idx >= 0) child.parentElement.children.splice(idx, 1);
      }
      child.parentElement = el;
      const refIdx = children.indexOf(ref);
      if (refIdx >= 0) children.splice(refIdx, 0, child);
      else children.push(child);
      return child;
    },
    insertAdjacentElement(pos, child) {
      if (pos === "afterend" && el.parentElement) {
        const p = el.parentElement;
        const idx = p.children.indexOf(el);
        child.parentElement = p;
        p.children.splice(idx + 1, 0, child);
      }
      return child;
    },
    contains(node) {
      let cur = node;
      while (cur) {
        if (cur === el) return true;
        cur = cur.parentElement;
      }
      return false;
    },
    matches(sel) {
      return sel.split(",").map((s) => s.trim()).some((part) => {
        if (part.startsWith("#")) return el.id === part.slice(1);
        if (part.startsWith(".")) return classSet.has(part.slice(1));
        if (part === "[hidden]") return Boolean(el.hidden);
        if (part === "[data-con-filter]") return "conFilter" in el.dataset;
        if (part === "[data-skykey-tab]") return "skykeyTab" in el.dataset;
        return false;
      });
    },
    closest(sel) {
      let cur = el;
      while (cur) {
        if (cur.matches(sel)) return cur;
        cur = cur.parentElement;
      }
      return null;
    },
    querySelectorAll(sel) {
      const out = [];
      const walk = (node) => {
        for (const ch of node.children) {
          if (ch.matches(sel)) out.push(ch);
          walk(ch);
        }
      };
      walk(el);
      return out;
    },
    querySelector(sel) {
      return el.querySelectorAll(sel)[0] || null;
    },
  };

  Object.defineProperty(el, "className", {
    get: () => Array.from(classSet).join(" "),
    set: (v) => {
      classSet.clear();
      String(v || "").split(/\s+/).filter(Boolean).forEach((c) => classSet.add(c));
    },
  });
  Object.defineProperty(el, "textContent", {
    get: () => _textContent,
    set: (v) => {
      _textContent = String(v ?? "");
      if (_textContent === "") children.length = 0;
    },
  });
  Object.defineProperty(el, "innerHTML", {
    get: () => _innerHTML,
    set: (v) => {
      _innerHTML = String(v ?? "");
      // Hydrate structured constellation picker markup for real DOM traversal in Node tests
      if (_innerHTML.includes('id="st-con-picker-list"')) {
        children.length = 0;
        const meta = createMockTreeEl("SPAN", { id: "st-con-picker-meta", classes: ["st-con-picker-meta"] });
        const list = createMockTreeEl("DIV", { id: "st-con-picker-list", classes: ["st-con-list", "st-con-picker-list"] });
        const btnZodiac = createMockTreeEl("BUTTON", { classes: ["st-con-filter-btn"] });
        btnZodiac.dataset.conFilter = "zodiac";
        const btnAll = createMockTreeEl("BUTTON", { classes: ["st-con-filter-btn", "is-active"] });
        btnAll.dataset.conFilter = "all";
        const btnVis = createMockTreeEl("BUTTON", { classes: ["st-con-filter-btn"] });
        btnVis.dataset.conFilter = "visible";
        const search = createMockTreeEl("INPUT", { id: "st-con-search-input", classes: ["st-con-search"] });
        el.appendChild(meta);
        el.appendChild(btnZodiac);
        el.appendChild(btnAll);
        el.appendChild(btnVis);
        el.appendChild(search);
        el.appendChild(list);
      }
    },
  });
  return el;
}

test("Sky Key strictly separates Planets vs Constellations DOM on mobile & desktop with 12 Zodiac / All 88 filter", () => {
  const skyMeta = JSON.parse(fs.readFileSync(path.join(HEAVENS_ROOT, "data/sky_meta.json"), "utf8"));
  assert.equal(skyMeta.constellations.length, 88);

  const mobileSheetSlot = createMockTreeEl("DIV", { id: "mobile-sheet-slot" });
  const ephemPlate = createMockTreeEl("SECTION", { id: "st-ephemeris-plate", classes: ["tarot-plate"] });
  const ephemBalance = createMockTreeEl("P", { id: "st-ephemeris-balance", classes: ["ephemeris-balance-line"] });
  const ephemGrid = createMockTreeEl("DIV", { id: "st-ephemeris-grid", classes: ["ephemeris-ledger-grid"] });
  const ephemLegend = createMockTreeEl("DIV", { classes: ["ephemeris-legend-note"] });
  ephemPlate.appendChild(ephemBalance);
  ephemPlate.appendChild(ephemGrid);
  ephemPlate.appendChild(ephemLegend);

  const keyPlate = createMockTreeEl("SECTION", { id: "st-key-plate", classes: ["tarot-plate"] });
  const keyDetails = createMockTreeEl("DETAILS", { id: "st-key-details" });
  const keyBody = createMockTreeEl("DIV", { classes: ["astro-nested-body"] });
  const symbolsGrid = createMockTreeEl("DIV", { id: "st-symbols-grid", classes: ["st-symbols-grid"] });
  const miniFooter = createMockTreeEl("FOOTER", { classes: ["st-mini-footer"] });
  keyBody.appendChild(symbolsGrid);
  keyBody.appendChild(miniFooter);
  keyDetails.appendChild(keyBody);
  keyPlate.appendChild(keyDetails);

  mobileSheetSlot.appendChild(ephemPlate);
  mobileSheetSlot.appendChild(keyPlate);

  const byId = new Map([
    ["mobile-sheet-slot", mobileSheetSlot],
    ["st-ephemeris-plate", ephemPlate],
    ["st-ephemeris-balance", ephemBalance],
    ["st-ephemeris-grid", ephemGrid],
    ["st-key-plate", keyPlate],
    ["st-key-details", keyDetails],
    ["st-symbols-grid", symbolsGrid],
  ]);

  const prevDoc = globalThis.document;
  try {
    globalThis.document = {
      head: { appendChild: () => {} },
      body: { classList: { contains: () => false } },
      getElementById: (id) => byId.get(id) || mobileSheetSlot.querySelector(`#${id}`) || null,
      createElement: (tag) => createMockTreeEl(tag),
      querySelectorAll: () => [],
    };

    const ctrl = createStearnsMargins({
      symbolsGridEl: symbolsGrid,
      ephemerisPlateEl: ephemPlate,
      ephemerisGridEl: ephemGrid,
      ephemerisBalanceEl: ephemBalance,
    });
    ctrl.updateSky({
      catalogs: { meta: skyMeta },
      mode: "local",
      skyState: {
        skyMatrix: [1, 0, 0, 0, 1, 0, 0, 0, 1],
        planets: [
          { name: "Sun", entityIndex: 101, eclLonDeg: 272.5, altDeg: 18, visible: true },
          { name: "Moon", entityIndex: 102, eclLonDeg: 94.1, altDeg: 32, visible: true },
        ],
        showSun: true,
      },
    });

    // 1. Planets tab on mobile: #st-ephemeris-plate visible, #st-key-plate & constellations strictly hidden!
    ctrl.setSkyKeySubTab("planets");
    assert.equal(ctrl.getSkyKeySubTab(), "planets");
    assert.equal(ephemPlate.hidden, false, "Planets tab must show #st-ephemeris-plate");
    assert.equal(ephemPlate.classList.contains("is-skykey-hidden"), false);
    assert.equal(ephemGrid.hidden, false, "Planets tab must show #st-ephemeris-grid");
    assert.equal(keyPlate.hidden, true, "Mobile Planets tab must hide #st-key-plate to prevent duplicate planet grids");
    const conPaneOnPlanets = mobileSheetSlot.querySelector("#st-constellations-picker");
    if (conPaneOnPlanets) {
      assert.equal(conPaneOnPlanets.hidden, true, "Constellations picker must be hidden on Planets tab");
    }

    // 2. Constellations tab on mobile: #st-ephemeris-plate COMPLETELY hidden, #st-key-plate shows ONLY Constellations picker!
    ctrl.setSkyKeySubTab("constellations");
    assert.equal(ctrl.getSkyKeySubTab(), "constellations");
    assert.equal(ephemPlate.hidden, true, "Constellations tab must completely hide #st-ephemeris-plate");
    assert.equal(ephemPlate.classList.contains("is-skykey-hidden"), true, "Must apply is-skykey-hidden class to beat !important grid CSS");
    assert.equal(ephemGrid.hidden, true);
    assert.equal(keyPlate.hidden, false, "Constellations tab must reveal #st-key-plate");
    assert.equal(keyDetails.open, true, "#st-key-details must be open when showing Constellations");
    assert.equal(symbolsGrid.hidden, true, "Planet symbols grid inside #st-key-plate must be hidden on Constellations tab");

    const conPane = keyPlate.querySelector("#st-constellations-picker");
    assert.ok(conPane, "Constellations picker must mount inside #st-key-plate on mobile");
    assert.equal(conPane.hidden, false);
    const conList = conPane.querySelector("#st-con-picker-list");
    assert.ok(conList, "#st-con-picker-list must exist");
    assert.equal(conList.children.length, 88, "Default scannable All 88 list must render all 88 IAU constellations");
    // Verify clean text labels with NO tiny pip symbols
    assert.equal(conList.children.some((c) => c.innerHTML.includes("st-con-chip-pip")), false, "Constellation list must use clean text labels, zero tiny pip dots");

    // 3. 12 Zodiac quick filter toggle narrows cleanly to the 12 Zodiac constellations in canonical order!
    ctrl.setConstellationFilter("zodiac");
    assert.equal(ctrl.getConstellationFilter(), "zodiac");
    assert.equal(conList.children.length, 12, "12 Zodiac filter must render strictly 12 Zodiac constellations");
    assert.deepEqual(
      conList.children.map((c) => c.dataset.constellationCode),
      ["Ari", "Tau", "Gem", "Cnc", "Leo", "Vir", "Lib", "Sco", "Sgr", "Cap", "Aqr", "Psc"]
    );

    // 4. All 88 restores all 88 IAU constellations
    ctrl.setConstellationFilter("all");
    assert.equal(conList.children.length, 88);

    // 5. Switching back to Planets restores #st-ephemeris-plate and hides constellations cleanly
    ctrl.setSkyKeySubTab("planets");
    assert.equal(ephemPlate.hidden, false);
    assert.equal(ephemPlate.classList.contains("is-skykey-hidden"), false);
    assert.equal(keyPlate.hidden, true);
    assert.equal(conPane.hidden, true);

    // 6. Desktop layout (separate #stearns-right & #stearns-left margins): keeps #st-ephemeris-plate visible for subtabs, hides #st-ephemeris-grid on Constellations
    const desktopRight = createMockTreeEl("ASIDE", { id: "stearns-right" });
    const desktopLeft = createMockTreeEl("ASIDE", { id: "stearns-left" });
    desktopRight.appendChild(ephemPlate);
    desktopLeft.appendChild(keyPlate);

    ctrl.setSkyKeySubTab("constellations");
    assert.equal(ephemPlate.hidden, false, "Desktop must keep #st-ephemeris-plate visible so sub-tabs remain clickable");
    assert.equal(ephemGrid.hidden, true, "Desktop Constellations tab must hide #st-ephemeris-grid");
    assert.equal(ephemGrid.classList.contains("is-skykey-hidden"), true);
    assert.equal(conPane.hidden, false, "Desktop Constellations tab must show constellations picker");
    assert.equal(conPane.parentElement, ephemPlate, "Desktop constellations picker must mount cleanly in right margin ephemeris plate");
    assert.equal(keyPlate.hidden, false, "Desktop left-margin #st-key-plate must stay intact");
    assert.equal(symbolsGrid.hidden, false, "Desktop left-margin #st-symbols-grid must stay intact");

    ctrl.setSkyKeySubTab("planets");
    assert.equal(ephemGrid.hidden, false, "Desktop Planets tab must restore #st-ephemeris-grid");
    assert.equal(conPane.hidden, true, "Desktop Planets tab must hide constellations picker");
  } finally {
    globalThis.document = prevDoc;
  }
});

test("soundEngine.play('stargazerUnlock') synthesizes subtle 12-18 grain shimmer safely and respects mute & headless guards", () => {
  // 1. Headless Node guard (no window/AudioContext): must return false cleanly without throwing
  const headlessEngine = createSoundEngine({ storageKey: "test_stargazer_headless", throttleMs: 0 });
  assert.doesNotThrow(() => {
    assert.equal(headlessEngine.play("stargazerUnlock"), false);
  });

  // 2. Mock WebKit/Web Audio graph verification
  const createdOscs = [];
  const createdGains = [];
  const createdNoiseSources = [];

  function makeParam(initial = 0) {
    const events = [];
    return {
      value: initial,
      events,
      setValueAtTime(v, t) { this.value = v; events.push(["set", v, t]); },
      linearRampToValueAtTime(v, t) { this.value = v; events.push(["lin", v, t]); },
      exponentialRampToValueAtTime(v, t) { this.value = v; events.push(["exp", v, t]); },
      cancelScheduledValues(t) { events.push(["cancel", t]); },
    };
  }

  class MockAudioContext {
    constructor() {
      this.state = "running";
      this.currentTime = 1.0;
      this.sampleRate = 44100;
      this.destination = { id: "dest" };
    }
    createGain() {
      const g = { gain: makeParam(1), connect() {}, disconnect() {} };
      createdGains.push(g);
      return g;
    }
    createBiquadFilter() {
      return {
        type: "lowpass",
        frequency: makeParam(4200),
        Q: makeParam(0.7),
        connect() {},
        disconnect() {},
      };
    }
    createOscillator() {
      const osc = {
        type: "sine",
        frequency: makeParam(440),
        detune: makeParam(0),
        startedAt: null,
        stoppedAt: null,
        connect() {},
        disconnect() {},
        start(t) { this.startedAt = t; },
        stop(t) { this.stoppedAt = t; },
      };
      createdOscs.push(osc);
      return osc;
    }
    createBuffer(_ch, len, sr) {
      return { duration: len / sr, getChannelData: () => new Float32Array(len) };
    }
    createBufferSource() {
      const src = {
        buffer: null,
        loop: false,
        startedAt: null,
        connect() {},
        disconnect() {},
        start(t) { this.startedAt = t; },
      };
      createdNoiseSources.push(src);
      return src;
    }
  }

  const prevWindow = globalThis.window;
  try {
    globalThis.window = {
      AudioContext: MockAudioContext,
      localStorage: createMemoryStorage(),
    };
    const engine = createSoundEngine({ storageKey: "test_stargazer_audio", throttleMs: 0 });
    assert.equal(engine.play("stargazerUnlock"), true);

    // Spec check: 12-18 staggered micro-grains + harmonic bed + tail voice
    assert.ok(STARGAZER_UNLOCK_SPEC.grainCount >= 12 && STARGAZER_UNLOCK_SPEC.grainCount <= 18);
    assert.ok(createdOscs.length >= STARGAZER_UNLOCK_SPEC.grainCount + 3, `Expected granular cloud + bed oscillators, got ${createdOscs.length}`);
    assert.ok(createdNoiseSources.length >= 1, "Expected soft filtered air shimmer buffer source");

    // Cue sub-bus gain set gently to ~0.09
    assert.ok(
      createdGains.some((g) => g.gain.events.some(([op, val]) => op === "set" && Math.abs(val - 0.09) < 0.005)),
      "stargazerUnlock must route through a gentle ~0.09 gain sub-bus"
    );

    // Tail finishes gracefully around ~1.1s
    const maxTailSec = Math.max(...createdOscs.map((o) => (o.stoppedAt ?? 1.0) - 1.0));
    assert.ok(maxTailSec >= 1.0 && maxTailSec <= 1.25, `Expected ~1.1s shimmer tail, got ${maxTailSec.toFixed(3)}s`);

    // Muted engine must never schedule any oscillators
    const oscCountBeforeMute = createdOscs.length;
    engine.setMuted(true);
    assert.equal(engine.play("stargazerUnlock"), false);
    assert.equal(createdOscs.length, oscCountBeforeMute, "Muted soundEngine must not schedule grains");
  } finally {
    globalThis.window = prevWindow;
  }
});
