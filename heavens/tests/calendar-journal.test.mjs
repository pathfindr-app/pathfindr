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
  DEFAULT_CALENDAR_LEGEND,
  addCustomLegendSymbol,
  deleteDayJournalNote,
  loadCalendarJournalStore,
  removeCustomLegendSymbol,
  renameLegendSymbol,
  renderMajorPhaseSvg,
  saveCalendarJournalStore,
  saveDayJournalEntry,
  toggleDayLegendMark,
} from "../src/ui/calendar-journal.js";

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
});
