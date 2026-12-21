import test from "node:test";
import assert from "node:assert/strict";

import {
  EARLY_ACCESS_MAX_BIRTH_CHARTS,
  FREE_MAX_BIRTH_CHARTS,
  HEAVENS_PRICING,
  createEntitlementController,
  getMaxSavedBirthCharts,
} from "../src/ui/entitlements.js";
import {
  BIRTH_PROFILE_STORAGE_KEY,
  SAVED_CLIENTS_STORAGE_KEY,
  clearAllSavedBirthCharts,
  clearLocalBirthProfile,
  deleteSavedBirthChart,
  loadLocalBirthProfile,
  loadSavedBirthCharts,
  saveLocalBirthProfile,
  upsertSavedBirthChart,
} from "../src/ui/onboarding-tour.js";

function createMockStorage() {
  const mem = new Map();
  return {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => {
      mem.set(k, String(v));
    },
    removeItem: (k) => {
      mem.delete(k);
    },
    dump: () => Object.fromEntries(mem.entries()),
  };
}

function makeChart(idx, overrides = {}) {
  const day = String(((idx - 1) % 28) + 1).padStart(2, "0");
  const month = String(((idx - 1) % 12) + 1).padStart(2, "0");
  return {
    firstName: `Person ${idx}`,
    dateStr: `199${idx % 10}-${month}-${day}`,
    timeStr: `${String((8 + idx) % 24).padStart(2, "0")}:15:00`,
    timeUnknown: false,
    label: "Seattle, Washington",
    locationName: "SEATTLE, WASHINGTON",
    titleLocation: "SEATTLE",
    latDeg: 47.6062,
    lonDeg: -122.3321,
    ianaTz: "America/Los_Angeles",
    tzOffsetStr: "-08:00",
    tzLabel: "PST",
    isSample: false,
    ...overrides,
  };
}

test("getMaxSavedBirthCharts returns 1 for Free and 10 for Early Access / Daily Oracle", () => {
  assert.equal(FREE_MAX_BIRTH_CHARTS, 1);
  assert.equal(EARLY_ACCESS_MAX_BIRTH_CHARTS, 10);
  assert.match(HEAVENS_PRICING.tiers.full_folio.summary, /up to 10 saved birth charts/i);

  const freeEnt = createEntitlementController({ enforceGate: true });
  freeEnt.setTier("free", { unlockedVia: "test" });
  assert.equal(getMaxSavedBirthCharts(freeEnt), 1);
  assert.equal(getMaxSavedBirthCharts((feat) => freeEnt.hasFeature(feat)), 1);
  assert.equal(getMaxSavedBirthCharts({ tier: "free" }), 1);

  const earlyEnt = createEntitlementController({ enforceGate: true });
  earlyEnt.setTier("full_folio", { unlockedVia: "test" });
  assert.equal(getMaxSavedBirthCharts(earlyEnt), 10);
  assert.equal(getMaxSavedBirthCharts((feat) => earlyEnt.hasFeature(feat)), 10);
  assert.equal(getMaxSavedBirthCharts({ tier: "full_folio" }), 10);

  const oracleEnt = createEntitlementController({ enforceGate: true });
  oracleEnt.setTier("daily_oracle", { unlockedVia: "test" });
  assert.equal(getMaxSavedBirthCharts(oracleEnt), 10);

  // Syncing from a free server profile must authoritatively downgrade a cached paid tier back to 1
  earlyEnt.syncFromServerProfile({ heavens_full_folio: false, has_purchased: false });
  assert.equal(getMaxSavedBirthCharts(earlyEnt), 1);
});

test("Free tier enforces 1-chart cap while allowing edit-in-place without duplicates", () => {
  const storage = createMockStorage();

  // First chart succeeds
  const first = upsertSavedBirthChart(makeChart(1, { firstName: "Maya" }), {
    maxCharts: FREE_MAX_BIRTH_CHARTS,
    storage,
  });
  assert.equal(first.ok, true);
  assert.equal(first.reason, "created");
  assert.ok(first.chart.chartId);
  assert.equal(first.charts.length, 1);

  // Attempting to add a second distinct chart on Free tier is cleanly rejected
  const second = upsertSavedBirthChart(makeChart(2, { firstName: "Liam" }), {
    maxCharts: FREE_MAX_BIRTH_CHARTS,
    storage,
  });
  assert.equal(second.ok, false);
  assert.equal(second.reason, "limit_reached");
  assert.equal(second.chart, null);
  assert.equal(second.charts.length, 1);
  assert.equal(second.charts[0].firstName, "Maya");

  // Editing the existing chart in-place (changing name, date, time & city) updates in-place with ZERO duplicates
  const edited = upsertSavedBirthChart(
    makeChart(1, {
      firstName: "Maya Lin",
      dateStr: "1994-09-22",
      timeStr: "06:30:00",
      label: "Honolulu, Hawaii",
      locationName: "HONOLULU, HAWAII",
      latDeg: 21.3069,
      lonDeg: -157.8583,
      ianaTz: "Pacific/Honolulu",
      tzOffsetStr: "-10:00",
      tzLabel: "HST",
    }),
    {
      maxCharts: FREE_MAX_BIRTH_CHARTS,
      activeChartId: first.chart.chartId,
      storage,
    }
  );
  assert.equal(edited.ok, true);
  assert.equal(edited.reason, "updated");
  assert.equal(edited.chart.chartId, first.chart.chartId);
  assert.equal(edited.charts.length, 1);
  assert.equal(edited.charts[0].firstName, "Maya Lin");
  assert.equal(edited.charts[0].dateStr, "1994-09-22");
  assert.equal(loadLocalBirthProfile(storage)?.firstName, "Maya Lin");
  assert.equal(loadSavedBirthCharts(storage).length, 1);
});

test("Early Access allows up to 10 saved charts and cleanly rejects the 11th with limit_reached", () => {
  const storage = createMockStorage();

  const savedIds = [];
  for (let i = 1; i <= EARLY_ACCESS_MAX_BIRTH_CHARTS; i++) {
    const res = upsertSavedBirthChart(makeChart(i), {
      maxCharts: EARLY_ACCESS_MAX_BIRTH_CHARTS,
      storage,
    });
    assert.equal(res.ok, true, `Chart #${i} should save cleanly`);
    assert.equal(res.reason, "created");
    assert.equal(res.charts.length, i);
    savedIds.push(res.chart.chartId);
  }

  assert.equal(new Set(savedIds).size, 10, "All 10 saved charts must receive unique stable chartIds");
  assert.equal(loadSavedBirthCharts(storage).length, 10);

  // 11th distinct chart must be cleanly rejected without truncating existing 10
  const eleventh = upsertSavedBirthChart(makeChart(11, { firstName: "Eleventh", dateStr: "1985-05-05" }), {
    maxCharts: EARLY_ACCESS_MAX_BIRTH_CHARTS,
    storage,
  });
  assert.equal(eleventh.ok, false);
  assert.equal(eleventh.reason, "limit_reached");
  assert.equal(eleventh.chart, null);
  assert.equal(eleventh.charts.length, 10);
  assert.equal(loadSavedBirthCharts(storage).length, 10);

  // Editing an existing chart while at 10/10 still works cleanly in-place
  const updatedFifth = upsertSavedBirthChart(
    makeChart(5, { firstName: "Person 5 Edited", dateStr: "1995-12-12" }),
    {
      maxCharts: EARLY_ACCESS_MAX_BIRTH_CHARTS,
      activeChartId: savedIds[4],
      storage,
    }
  );
  assert.equal(updatedFifth.ok, true);
  assert.equal(updatedFifth.reason, "updated");
  assert.equal(updatedFifth.charts.length, 10);
  assert.equal(updatedFifth.charts[4].firstName, "Person 5 Edited");
});

test("loadSavedBirthCharts auto-migrates and deduplicates legacy BIRTH_PROFILE_STORAGE_KEY + SAVED_CLIENTS_STORAGE_KEY", () => {
  const storage = createMockStorage();
  const legacyActive = makeChart(1, { firstName: "Aria", dateStr: "1992-04-10", timeStr: "09:20:00" });
  const legacyClient = makeChart(2, { firstName: "Noah", dateStr: "1996-07-18", timeStr: "18:40:00" });

  // Simulate legacy pre-chartId storage with a duplicate entry
  saveLocalBirthProfile(legacyActive, storage);
  storage.setItem(SAVED_CLIENTS_STORAGE_KEY, JSON.stringify([legacyActive, legacyClient, { ...legacyClient }]));

  const migrated = loadSavedBirthCharts(storage);
  assert.equal(migrated.length, 2);
  assert.ok(migrated.every((c) => typeof c.chartId === "string" && c.chartId.startsWith("chart_")));
  assert.equal(migrated[0].firstName, "Aria");
  assert.equal(migrated[1].firstName, "Noah");
  // Active local birth profile should also have received its migrated stable chartId
  assert.equal(loadLocalBirthProfile(storage)?.chartId, migrated[0].chartId);
});

test("Deleting the active saved chart falls back cleanly to the next remaining chart or null", () => {
  const storage = createMockStorage();

  const a = upsertSavedBirthChart(makeChart(1, { firstName: "Alpha" }), { maxCharts: 10, storage });
  const b = upsertSavedBirthChart(makeChart(2, { firstName: "Beta" }), { maxCharts: 10, storage });
  const c = upsertSavedBirthChart(makeChart(3, { firstName: "Gamma" }), { maxCharts: 10, storage });

  // Active local chart is currently Gamma (last upserted)
  assert.equal(loadLocalBirthProfile(storage)?.chartId, c.chart.chartId);

  // Delete active chart (Gamma) -> should fall back to first remaining chart (Alpha)
  const del1 = deleteSavedBirthChart(c.chart.chartId, storage);
  assert.equal(del1.removed, true);
  assert.equal(del1.charts.length, 2);
  assert.equal(del1.nextActive?.chartId, a.chart.chartId);
  assert.equal(loadLocalBirthProfile(storage)?.chartId, a.chart.chartId);

  // Delete non-active chart (Beta) -> active remains Alpha
  const del2 = deleteSavedBirthChart(b.chart.chartId, storage);
  assert.equal(del2.removed, true);
  assert.equal(del2.charts.length, 1);
  assert.equal(del2.nextActive?.chartId, a.chart.chartId);
  assert.equal(loadLocalBirthProfile(storage)?.chartId, a.chart.chartId);

  // Delete final remaining chart (Alpha) -> nextActive is null and storage keys are empty
  const del3 = deleteSavedBirthChart(a.chart.chartId, storage);
  assert.equal(del3.removed, true);
  assert.equal(del3.charts.length, 0);
  assert.equal(del3.nextActive, null);
  assert.equal(loadLocalBirthProfile(storage), null);
  assert.equal(loadSavedBirthCharts(storage).length, 0);
});

test("clearAllSavedBirthCharts and clearLocalBirthProfile remove both storage keys", () => {
  const storage = createMockStorage();
  upsertSavedBirthChart(makeChart(1, { firstName: "One" }), { maxCharts: 10, storage });
  upsertSavedBirthChart(makeChart(2, { firstName: "Two" }), { maxCharts: 10, storage });

  assert.ok(storage.getItem(BIRTH_PROFILE_STORAGE_KEY));
  assert.ok(storage.getItem(SAVED_CLIENTS_STORAGE_KEY));

  assert.equal(clearAllSavedBirthCharts(storage), true);
  assert.equal(storage.getItem(BIRTH_PROFILE_STORAGE_KEY), null);
  assert.equal(storage.getItem(SAVED_CLIENTS_STORAGE_KEY), null);
  assert.equal(loadSavedBirthCharts(storage).length, 0);

  // Re-populate and verify clearLocalBirthProfile also erases SAVED_CLIENTS_STORAGE_KEY
  upsertSavedBirthChart(makeChart(3, { firstName: "Three" }), { maxCharts: 10, storage });
  assert.ok(storage.getItem(SAVED_CLIENTS_STORAGE_KEY));
  assert.equal(clearLocalBirthProfile(storage), true);
  assert.equal(storage.getItem(BIRTH_PROFILE_STORAGE_KEY), null);
  assert.equal(storage.getItem(SAVED_CLIENTS_STORAGE_KEY), null);
});
