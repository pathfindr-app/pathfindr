import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  computeBirthChart,
  computeDailyNatalBrief,
  scanOutlookAlerts,
} from "../src/ephemeris/astrology.js";
import {
  computeSkyState,
  computeTimeState,
} from "../src/ephemeris/ephemeris.js";
import {
  parseConstellationsBuffer,
  parseMilkyWayBuffer,
  parseStarsBuffer,
} from "../src/ephemeris/catalog-loader.js";
import { createEntitlementController } from "../src/ui/entitlements.js";
import {
  APP_TOUR_STEPS,
  DESKTOP_BASIC_INTRO_STEPS,
  MOBILE_BASIC_INTRO_STEPS,
  WELCOME_FEATURE_PILLARS,
  WELCOME_INTRO_AUDIO_URL,
  clearLocalBirthProfile,
  computeTourMobileMapFrame,
  createOnboardingTourController,
  formatTourThemesCue,
  isValidBirthDateStr,
  isWebKitAutoplayBlockedError,
  loadLocalBirthProfile,
  loadOnboardingState,
  normalizeBirthProfile,
  normalizeBirthTimeStr,
  resolveTourStartPlan,
  resolveTourStepBody,
  saveLocalBirthProfile,
  saveOnboardingState,
  shouldAutoLaunchOnboarding,
} from "../src/ui/onboarding-tour.js";
import {
  isWebKitAudioUnlocked,
  resetWebKitAudioUnlockStateForTests,
  unlockWebKitAudioSync,
} from "../src/ui/sound-engine.js";
import {
  CIRCULAR_SKY_INTRO_VERSION,
  mountCircularSkyIntro,
  renderCircularSkyIntroMarkup,
  renderCircularStarMapSvg,
} from "../src/ui/tarot-card-view.js";
import {
  LEDA_SESSION_MODES,
  SUPPORTED_COLLAR_MODES,
  SUPPORTED_DIAGRAM_KINDS,
  SUPPORTED_PORTAL_KINDS,
  buildDailyLedaLesson,
  buildMonthlyLedaLesson,
  buildNatalIntroLesson,
  computeAnonymousChartSignature,
  createPersonalizedLedaAdapter,
  isValidCameraFocus,
  isValidIsoTimestamp,
  validateGuidedLesson,
} from "../src/ui/leda-personalization.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, "../data");

// Load real astronomical catalogs (matching production app & astrology.test.mjs)
const meta = JSON.parse(fs.readFileSync(path.join(dataDir, "sky_meta.json"), "utf8"));
const catalogs = {
  stars: parseStarsBuffer(fs.readFileSync(path.join(dataDir, "stars.bin"))),
  constellations: parseConstellationsBuffer(fs.readFileSync(path.join(dataDir, "constellations.bin"))),
  milkyway: parseMilkyWayBuffer(fs.readFileSync(path.join(dataDir, "milkyway.bin"))),
  meta,
  constellationByEntity: new Map(meta.constellations.map((c) => [c.entityIndex, c])),
  constellationByCode: new Map(meta.constellations.map((c) => [c.iauCode.toLowerCase(), c])),
  namedStarByIndex: new Map(meta.namedStars.map((ns) => [ns.starIndex, ns])),
};

const NOW_DATE_STR = "2026-12-17";

const CUSTOM_PROFILES = [
  {
    id: "tokyo",
    displayName: "Kenji",
    birthProfile: {
      label: "Tokyo, Japan",
      locationName: "TOKYO, JAPAN",
      latDeg: 35.6762,
      lonDeg: 139.6503,
      dateStr: "1995-11-04",
      timeStr: "22:15:00",
      tzOffsetStr: "+09:00",
      tzLabel: "JST",
      timeUnknown: false,
    },
  },
  {
    id: "london_unknown_time",
    displayName: "Clara",
    birthProfile: {
      label: "London, UK",
      locationName: "LONDON, UK",
      latDeg: 51.5074,
      lonDeg: -0.1278,
      dateStr: "1988-03-19",
      timeStr: "",
      tzOffsetStr: "+00:00",
      tzLabel: "GMT",
      timeUnknown: true,
    },
  },
  {
    id: "honolulu",
    displayName: "Malia",
    birthProfile: {
      label: "Honolulu, Hawaii",
      locationName: "HONOLULU, HAWAII",
      latDeg: 21.3069,
      lonDeg: -157.8583,
      dateStr: "2001-08-12",
      timeStr: "06:45:00",
      tzOffsetStr: "-10:00",
      tzLabel: "HST",
      timeUnknown: false,
    },
  },
  {
    id: "unnamed_paris",
    displayName: "",
    birthProfile: {
      label: "Paris, France",
      locationName: "PARIS, FRANCE",
      latDeg: 48.8566,
      lonDeg: 2.3522,
      dateStr: "1999-01-27",
      timeStr: "14:20:00",
      tzOffsetStr: "+01:00",
      tzLabel: "CET",
      timeUnknown: false,
    },
  },
];

const KYLE_LEAK_PATTERNS = [
  /\bkyle\b/i,
  /1991-06-20/i,
  /june\s+20(?:th)?,?\s*1991/i,
  /jun\s+20,?\s*1991/i,
  /\bwinchester\b/i,
];

function assertNoKyleLeakage(obj, label) {
  const serialized = JSON.stringify(obj);
  for (const rx of KYLE_LEAK_PATTERNS) {
    assert.equal(
      rx.test(serialized),
      false,
      `${label} must NEVER leak Kyle default chart data (matched ${rx})`,
    );
  }
}

function assertStrictGuidedSchema(lesson, label) {
  const check = validateGuidedLesson(lesson);
  assert.equal(check.valid, true, `${label} failed schema validation: ${check.errors.join("; ")}`);

  for (let s = 0; s < lesson.steps.length; s++) {
    const step = lesson.steps[s];
    assert.ok(step.clipId && typeof step.clipId === "string", `${label} step ${s} needs clipId`);
    assert.ok(Number.isFinite(step.estSec) && step.estSec >= 8, `${label} step ${s} needs valid estSec`);
    assert.ok(step.title.length > 4, `${label} step ${s} needs title`);
    assert.ok(step.caption.length > 20, `${label} step ${s} needs caption`);
    assert.equal(step.narrationScript, step.caption, `${label} step ${s} narrationScript must match caption`);
    assert.ok(
      SUPPORTED_DIAGRAM_KINDS.includes(step.diagramKind),
      `${label} step ${s} unsupported diagramKind: ${step.diagramKind}`,
    );
    assert.ok(Array.isArray(step.legend) && step.legend.length >= 2, `${label} step ${s} needs legend`);
    assert.equal(step.audioSource?.kind, "on_demand_tts");
    assert.equal(step.audioSource?.endpoint, "/api/heavens-leda-narration");
    assert.equal(step.audioSource?.voiceId, "leda-v1");
    assert.equal(step.audioSource?.fallbackMode, "captioned_instrument");
    assert.ok(step.audioSource?.cacheKey?.startsWith("leda_"));

    assert.ok(Array.isArray(step.beats) && step.beats.length >= 2, `${label} step ${s} needs >= 2 beats`);
    assert.equal(step.beats[0].atFrac, 0, `${label} step ${s} first beat must start at 0`);

    let prevFrac = -1;
    let prevSec = -1;
    for (let b = 0; b < step.beats.length; b++) {
      const beat = step.beats[b];
      assert.ok(beat.atFrac >= 0 && beat.atFrac <= 1, `${label} step ${s} beat ${b} atFrac in [0,1]`);
      assert.ok(beat.atFrac > prevFrac, `${label} step ${s} beat ${b} atFrac strictly increasing`);
      assert.ok(beat.estSec >= prevSec && beat.estSec <= step.estSec + 0.05, `${label} step ${s} beat ${b} estSec monotonic`);
      prevFrac = beat.atFrac;
      prevSec = beat.estSec;

      assert.ok(isValidCameraFocus(beat.camera?.focus), `${label} step ${s} beat ${b} valid camera.focus (${beat.camera?.focus})`);
      assert.ok(
        beat.camera.zoom >= 1.0 && beat.camera.zoom <= 2.6,
        `${label} step ${s} beat ${b} zoom in [1.0, 2.6]`,
      );
      assert.ok(
        SUPPORTED_COLLAR_MODES.includes(beat.collar?.mode),
        `${label} step ${s} beat ${b} valid collar.mode (${beat.collar?.mode})`,
      );
      assert.ok(
        SUPPORTED_PORTAL_KINDS.includes(beat.portal?.kind),
        `${label} step ${s} beat ${b} valid portal.kind (${beat.portal?.kind})`,
      );
      assert.ok(typeof beat.chalk === "string" && beat.chalk.length > 0);
      assert.ok(typeof beat.formula === "string" && beat.formula.length > 0);

      if (beat.realDate != null) {
        assert.ok(
          isValidIsoTimestamp(beat.realDate.iso),
          `${label} step ${s} beat ${b} realDate.iso must be valid UTC ISO (${beat.realDate?.iso})`,
        );
        for (const reqKey of [
          "dateLabel",
          "liveBody",
          "aspectName",
          "headline",
          "subline",
          "natalLabel",
          "natalSub",
          "liveLabel",
          "liveSub",
          "natalShort",
        ]) {
          assert.ok(
            typeof beat.realDate[reqKey] === "string" && beat.realDate[reqKey].length > 0,
            `${label} step ${s} beat ${b} realDate.${reqKey} required by Stream 1 Guided Instrument hook`,
          );
        }
        assert.ok(Number.isFinite(beat.realDate.natalLon));
        assert.ok(Number.isFinite(beat.realDate.aspectAngle));
      }
      if (beat.pinnedCallouts != null) {
        assert.ok(Array.isArray(beat.pinnedCallouts));
        for (const pc of beat.pinnedCallouts) {
          assert.ok(Number.isFinite(pc.x) && Number.isFinite(pc.y));
          assert.ok(typeof pc.title === "string" && pc.title.length > 0);
          assert.ok(typeof pc.accent === "string" && pc.accent.length > 0);
        }
      }
    }
  }
}

function computeLiveProfileBundle(entry) {
  const natalChart = computeBirthChart(entry.birthProfile, catalogs);
  const nowTs = computeTimeState(
    NOW_DATE_STR,
    "21:00:00",
    entry.birthProfile.tzOffsetStr,
    entry.birthProfile.lonDeg,
  );
  const skyState = computeSkyState(
    {
      latDeg: entry.birthProfile.latDeg,
      lonDeg: entry.birthProfile.lonDeg,
      jdUtc: nowTs.jdUtc,
      tzOffsetStr: entry.birthProfile.tzOffsetStr,
      skipStarCounts: true,
    },
    catalogs,
  );
  const dailyBrief = computeDailyNatalBrief(skyState, natalChart, catalogs);
  const alerts = scanOutlookAlerts(nowTs.jdUtc, 30, catalogs, natalChart);
  return {
    natalChart,
    skyState,
    dailyBrief,
    outlook: { alerts, rangeDays: 30 },
  };
}

// ---------------------------------------------------------------------------
// 1. Anonymous Chart Signature (Determinism + Non-Reversible Zero-PII)
// ---------------------------------------------------------------------------
test("computeAnonymousChartSignature is deterministic, distinct, and zero-PII", () => {
  const tokyo = CUSTOM_PROFILES[0].birthProfile;
  const london = CUSTOM_PROFILES[1].birthProfile;
  const honolulu = CUSTOM_PROFILES[2].birthProfile;

  const sigTokyoA = computeAnonymousChartSignature(tokyo);
  const sigTokyoB = computeAnonymousChartSignature({ ...tokyo });
  const sigTokyoNoon = computeAnonymousChartSignature({ ...tokyo, timeUnknown: true });
  const sigLondon = computeAnonymousChartSignature(london);
  const sigHonolulu = computeAnonymousChartSignature(honolulu);

  assert.equal(sigTokyoA, sigTokyoB, "Identical profiles must hash identically");
  assert.match(sigTokyoA, /^leda_[0-9a-f]{16}$/, "Signature must be fixed 16-hex token");
  assert.notEqual(sigTokyoA, sigTokyoNoon, "timeUnknown flag must alter signature bucket");
  assert.notEqual(sigTokyoA, sigLondon);
  assert.notEqual(sigTokyoA, sigHonolulu);
  assert.notEqual(sigLondon, sigHonolulu);

  // Ensure zero raw PII substrings appear in signature
  for (const bad of ["1995", "11-04", "tokyo", "Tokyo", "Kenji", "139.65"]) {
    assert.equal(sigTokyoA.includes(bad), false, `Signature must never contain raw PII "${bad}"`);
  }
});

// ---------------------------------------------------------------------------
// 2. Daily Leda Compiler across Real Custom Profiles (Zero Kyle Leakage!)
// ---------------------------------------------------------------------------
test("buildDailyLedaLesson compiles valid 4-step lessons for Tokyo, London (timeUnknown), Honolulu & Unnamed charts with ZERO Kyle leakage", () => {
  for (const entry of CUSTOM_PROFILES) {
    const { natalChart, dailyBrief } = computeLiveProfileBundle(entry);

    // Sanity check real ephemeris signs before compiling
    if (entry.id === "tokyo") {
      assert.equal(natalChart.sunSign.name, "Scorpio", "1995-11-04 Sun must be Scorpio");
    } else if (entry.id === "london_unknown_time") {
      assert.equal(natalChart.sunSign.name, "Pisces", "1988-03-19 Sun must be Pisces");
    } else if (entry.id === "honolulu") {
      assert.equal(natalChart.sunSign.name, "Leo", "2001-08-12 Sun must be Leo");
    }

    const daily = buildDailyLedaLesson({
      birthProfile: entry.birthProfile,
      natalChart,
      dailyBrief,
      nowDateStr: NOW_DATE_STR,
      displayName: entry.displayName,
    });

    assert.equal(daily.mode, LEDA_SESSION_MODES.DAILY_LEDA);
    assert.equal(daily.steps.length, 4, `${entry.id} Daily Leda must have exactly 4 steps`);
    assert.equal(daily.timeUnknown, Boolean(entry.birthProfile.timeUnknown));
    assertStrictGuidedSchema(daily, `DailyLeda:${entry.id}`);
    assertNoKyleLeakage(daily, `DailyLeda:${entry.id}`);

    // Step 1: Birth Sky Foundation uses user's real Sun & Moon and dual_layer collar
    const s1 = daily.steps[0];
    assert.ok(s1.narrationScript.includes(natalChart.sunSign.name), `${entry.id} step 1 mentions real Sun sign`);
    assert.ok(s1.narrationScript.includes(natalChart.moonSign.name), `${entry.id} step 1 mentions real Moon sign`);
    assert.equal(s1.beats[0].collar.mode, "dual_layer");

    if (entry.birthProfile.timeUnknown) {
      assert.match(s1.narrationScript, /Noon chart/i, "timeUnknown profile must explicitly explain Noon chart");
      assert.match(s1.narrationScript, /birth minute/i, "timeUnknown profile must invite adding birth time for Rising/Houses");
    } else {
      assert.ok(
        s1.narrationScript.includes(natalChart.risingSign.name),
        `${entry.id} step 1 must mention exact computed Rising sign (${natalChart.risingSign.name})`,
      );
    }

    // Step 2: Today's Tightest Live Transit uses aspect_vernier + exact top transit planet
    const s2 = daily.steps[1];
    const topHit = dailyBrief.highlights[0];
    if (topHit) {
      assert.ok(
        s2.narrationScript.includes(topHit.transitPlanet),
        `${entry.id} step 2 must narrate actual top transit planet (${topHit.transitPlanet})`,
      );
      assert.ok(
        s2.beats.some((b) => b.camera.focus === `planet:${topHit.transitPlanet}`),
        `${entry.id} step 2 must focus camera on planet:${topHit.transitPlanet}`,
      );
    }
    assert.ok(s2.beats.some((b) => b.collar.mode === "aspect_vernier"), `${entry.id} step 2 must use aspect_vernier`);

    // Step 3: Secondary Active Aspect / Lunar Mood uses pace_compare or degree_tracker
    const s3 = daily.steps[2];
    assert.ok(
      s3.beats.some((b) => b.collar.mode === "pace_compare" || b.collar.mode === "degree_tracker"),
      `${entry.id} step 3 must use pace_compare or degree_tracker`,
    );

    // Step 4: Actionable Daily Takeaway uses dual_layer
    const s4 = daily.steps[3];
    assert.equal(s4.beats[0].collar.mode, "dual_layer");

    // Zero raw birthdate inside any TTS narrationScript (Zero-DB-PII TTS rule!)
    for (const st of daily.steps) {
      assert.equal(
        st.narrationScript.includes(entry.birthProfile.dateStr),
        false,
        `${entry.id} narrationScript must not embed raw ISO birth date`,
      );
    }
  }
});

// ---------------------------------------------------------------------------
// 3. Monthly Leda Compiler (Real-Date Time-Travel + Zero Kyle Leakage)
// ---------------------------------------------------------------------------
test("buildMonthlyLedaLesson compiles 4 real-date time-travel steps within the 30-day window across custom profiles", () => {
  const windowStartMs = Date.parse(`${NOW_DATE_STR}T00:00:00Z`);
  const windowEndMs = windowStartMs + 32 * 86400000;

  for (const entry of CUSTOM_PROFILES) {
    const { natalChart, outlook } = computeLiveProfileBundle(entry);

    const monthly = buildMonthlyLedaLesson({
      birthProfile: entry.birthProfile,
      natalChart,
      outlook,
      nowDateStr: NOW_DATE_STR,
      displayName: entry.displayName,
    });

    assert.equal(monthly.mode, LEDA_SESSION_MODES.MONTHLY_LEDA);
    assert.equal(monthly.steps.length, 4, `${entry.id} Monthly Leda must have exactly 4 steps`);
    assertStrictGuidedSchema(monthly, `MonthlyLeda:${entry.id}`);
    assertNoKyleLeakage(monthly, `MonthlyLeda:${entry.id}`);

    // Every step in Monthly Leda must carry at least one realDate jump inside the 30-day window!
    for (let i = 0; i < monthly.steps.length; i++) {
      const rdBeats = monthly.steps[i].beats.filter((b) => b.realDate != null);
      assert.ok(
        rdBeats.length >= 1,
        `${entry.id} Monthly step ${i + 1} must include beat.realDate so the 3D star map time-travels`,
      );
      for (const b of rdBeats) {
        const ms = Date.parse(b.realDate.iso);
        assert.ok(
          ms >= windowStartMs - 86400000 && ms <= windowEndMs,
          `${entry.id} Monthly step ${i + 1} realDate ${b.realDate.iso} must sit within the 30-day outlook window`,
        );
      }
    }

    // Also validate Natal Intro mode for each custom profile
    const natalIntro = buildNatalIntroLesson({
      birthProfile: entry.birthProfile,
      natalChart,
      nowDateStr: NOW_DATE_STR,
      displayName: entry.displayName,
    });
    assert.equal(natalIntro.mode, LEDA_SESSION_MODES.NATAL_INTRO);
    assert.equal(natalIntro.steps.length, 3);
    assertStrictGuidedSchema(natalIntro, `NatalIntro:${entry.id}`);
    assertNoKyleLeakage(natalIntro, `NatalIntro:${entry.id}`);
  }
});

// ---------------------------------------------------------------------------
// 4. Adapter Entitlement Gating, Track Catalog & Graceful Narration Fallback
// ---------------------------------------------------------------------------
test("createPersonalizedLedaAdapter enforces Daily Oracle entitlements, supports owner preview, and handles narration fallback cleanly", async () => {
  const entry = CUSTOM_PROFILES[0]; // Tokyo (Kenji)
  const bundle = computeLiveProfileBundle(entry);

  // A. Free user with strict paywall gate enforced
  const freeEnt = createEntitlementController({ enforceGate: true });
  const lockedAdapter = createPersonalizedLedaAdapter({
    entitlements: freeEnt,
    getBirthProfile: () => entry.birthProfile,
    getNatalChart: () => bundle.natalChart,
    getDailyBrief: () => bundle.dailyBrief,
    getMonthlyOutlook: () => bundle.outlook,
    getDisplayName: () => entry.displayName,
    previewUnlocked: false,
  });

  assert.equal(lockedAdapter.canAccessMode(LEDA_SESSION_MODES.COURSE_V1).allowed, true);
  assert.equal(lockedAdapter.canAccessMode(LEDA_SESSION_MODES.DAILY_LEDA).allowed, false);
  assert.equal(lockedAdapter.canAccessMode(LEDA_SESSION_MODES.DAILY_LEDA).requiredTier, "daily_oracle");
  assert.equal(lockedAdapter.canAccessMode(LEDA_SESSION_MODES.MONTHLY_LEDA).locked, true);

  assert.throws(
    () => lockedAdapter.compileTrack(LEDA_SESSION_MODES.DAILY_LEDA, { enforceEntitlement: true }),
    (err) => err.code === "ENTITLEMENT_REQUIRED" && err.requiredTier === "daily_oracle",
  );

  // B. Owner preview flag allows proving out custom charts immediately on Free tier
  const previewAdapter = createPersonalizedLedaAdapter({
    entitlements: freeEnt,
    getBirthProfile: () => entry.birthProfile,
    getNatalChart: () => bundle.natalChart,
    getDailyBrief: () => bundle.dailyBrief,
    getMonthlyOutlook: () => bundle.outlook,
    getDisplayName: () => entry.displayName,
    previewUnlocked: true,
  });

  const previewAccess = previewAdapter.canAccessMode(LEDA_SESSION_MODES.DAILY_LEDA);
  assert.equal(previewAccess.allowed, true);
  assert.equal(previewAccess.preview, true);

  const tracks = previewAdapter.getAvailableTracks({ nowDateStr: NOW_DATE_STR });
  assert.equal(tracks.length, 4);
  assert.ok(tracks.some((t) => t.mode === LEDA_SESSION_MODES.COURSE_V1));
  assert.ok(tracks.some((t) => t.mode === LEDA_SESSION_MODES.DAILY_LEDA && t.chartSummary.includes("Scorpio Sun")));
  assert.ok(tracks.some((t) => t.mode === LEDA_SESSION_MODES.MONTHLY_LEDA && t.estTotalSec > 40));

  // C. Daily Oracle subscriber unlocks all tracks natively with preview === false
  const oracleEnt = createEntitlementController({ enforceGate: true });
  oracleEnt.setTier("daily_oracle", { unlockedVia: "test_subscription" });
  const oracleAdapter = createPersonalizedLedaAdapter({
    entitlements: oracleEnt,
    getBirthProfile: () => entry.birthProfile,
    getNatalChart: () => bundle.natalChart,
    getDailyBrief: () => bundle.dailyBrief,
    getMonthlyOutlook: () => bundle.outlook,
    getDisplayName: () => entry.displayName,
    previewUnlocked: false,
  });

  assert.equal(oracleAdapter.canAccessMode(LEDA_SESSION_MODES.DAILY_LEDA).allowed, true);
  assert.equal(oracleAdapter.canAccessMode(LEDA_SESSION_MODES.DAILY_LEDA).preview, false);
  assert.equal(oracleAdapter.canAccessMode(LEDA_SESSION_MODES.MONTHLY_LEDA).allowed, true);

  const compiledDaily = oracleAdapter.compileTrack(LEDA_SESSION_MODES.DAILY_LEDA, {
    nowDateStr: NOW_DATE_STR,
    enforceEntitlement: true,
  });
  assertStrictGuidedSchema(compiledDaily, "Adapter:DailyLeda");
  assertNoKyleLeakage(compiledDaily, "Adapter:DailyLeda");

  const compiledCourse = oracleAdapter.compileTrack(LEDA_SESSION_MODES.COURSE_V1, { lessonIdx: 0 });
  assert.equal(compiledCourse.id, "basics");
  assert.equal(compiledCourse.mode, LEDA_SESSION_MODES.COURSE_V1);

  // D. requestNarrationAudio graceful fallback on 404 & network error + Zero-PII payload audit
  const capturedBodies = [];
  const res404 = await oracleAdapter.requestNarrationAudio(compiledDaily.steps[0], {
    fetchImpl: async (url, init) => {
      assert.equal(url, "/api/heavens-leda-narration");
      capturedBodies.push(JSON.parse(init.body));
      return { ok: false, status: 404, json: async () => ({}) };
    },
  });
  assert.equal(res404.ok, false);
  assert.equal(res404.mode, "captioned_instrument");
  assert.equal(res404.status, 404);

  // Verify zero raw PII was transmitted in the TTS request body!
  const sentBodyStr = JSON.stringify(capturedBodies[0]);
  assert.equal(sentBodyStr.includes("1995-11-04"), false, "TTS request must NEVER transmit raw birth date");
  assert.equal(sentBodyStr.includes("Tokyo"), false, "TTS request must NEVER transmit birth city");
  assert.equal(sentBodyStr.includes("139.65"), false, "TTS request must NEVER transmit birth coordinates");
  assert.equal(capturedBodies[0].voiceId, "leda-v1");

  const resNetErr = await oracleAdapter.requestNarrationAudio(compiledDaily.steps[1], {
    fetchImpl: async () => {
      throw new Error("ECONNREFUSED");
    },
  });
  assert.equal(resNetErr.ok, false);
  assert.equal(resNetErr.mode, "captioned_instrument");
  assert.equal(resNetErr.reason, "network_fallback");

  // Happy path when endpoint is live
  const resOk = await oracleAdapter.requestNarrationAudio(compiledDaily.steps[1], {
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        audioUrl: "https://cdn.pathfindr.world/ephemeral/leda_clip.mp3",
        durationSec: 21.4,
        wordTimings: [{ word: "Today’s", startSec: 0.0 }],
      }),
    }),
  });
  assert.equal(resOk.ok, true);
  assert.equal(resOk.mode, "voiced_instrument");
  assert.equal(resOk.audioUrl, "https://cdn.pathfindr.world/ephemeral/leda_clip.mp3");
  assert.equal(resOk.durationSec, 21.4);
});

// ---------------------------------------------------------------------------
// 5. Onboarding Pure Storage & Auto-Launch Gate Helpers (`onboarding-tour.js`)
// ---------------------------------------------------------------------------
test("onboarding-tour.js pure local storage, date/time validators & auto-launch gate helpers work cleanly without DOM", () => {
  // Date & time pure validators
  assert.equal(isValidBirthDateStr("1995-11-04"), true);
  assert.equal(isValidBirthDateStr("2000-02-29"), true);
  assert.equal(isValidBirthDateStr("1999-02-29"), false);
  assert.equal(isValidBirthDateStr("1799-01-01"), false);
  assert.equal(isValidBirthDateStr("not-a-date"), false);

  assert.equal(normalizeBirthTimeStr("6:45"), "06:45:00");
  assert.equal(normalizeBirthTimeStr("22:15:30"), "22:15:30");
  assert.equal(normalizeBirthTimeStr("22:15:30", true), "12:00:00");
  assert.equal(normalizeBirthTimeStr("", false), "12:00:00");

  // In-memory mock Storage (strictly local-only, zero DOM required)
  const mem = new Map();
  const mockStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => { mem.set(k, String(v)); },
    removeItem: (k) => { mem.delete(k); },
  };

  // Fresh first-time user should auto-launch onboarding (unless suppressed by ?qa=1 / ?benchmark=1 / ?onboarding=0)
  assert.equal(shouldAutoLaunchOnboarding({ searchParams: "", storage: mockStorage }), true);
  assert.equal(shouldAutoLaunchOnboarding({ searchParams: "?qa=1", storage: mockStorage }), false);
  assert.equal(shouldAutoLaunchOnboarding({ searchParams: "?benchmark=1", storage: mockStorage }), false);
  assert.equal(shouldAutoLaunchOnboarding({ searchParams: "?onboarding=0", storage: mockStorage }), false);
  assert.equal(shouldAutoLaunchOnboarding({ searchParams: "", storage: mockStorage, isBenchmarkMode: true }), false);

  // Save custom Tokyo profile & verify round-trip normalization + returning-user suppression
  const saved = saveLocalBirthProfile(CUSTOM_PROFILES[0].birthProfile, mockStorage);
  assert.equal(saved.dateStr, "1995-11-04");
  assert.equal(saved.timeStr, "22:15:00");
  assert.equal(saved.isSample, false);
  const loaded = loadLocalBirthProfile(mockStorage);
  assert.equal(loaded.dateStr, "1995-11-04");
  assert.equal(loaded.tzOffsetStr, "+09:00");
  assert.equal(shouldAutoLaunchOnboarding({ searchParams: "", storage: mockStorage }), false);
  assert.equal(shouldAutoLaunchOnboarding({ searchParams: "?onboarding=1", storage: mockStorage }), true);

  // Unknown birth time normalizes cleanly to 12:00:00 noon chart
  const noonNorm = normalizeBirthProfile(CUSTOM_PROFILES[1].birthProfile);
  assert.equal(noonNorm.timeUnknown, true);
  assert.equal(noonNorm.timeStr, "12:00:00");

  // Save & clear onboarding state + profile
  saveOnboardingState({ completed: true, skipped: false, mode: "personal" }, mockStorage);
  assert.equal(loadOnboardingState(mockStorage)?.completed, true);
  assert.equal(clearLocalBirthProfile(mockStorage), true);
  assert.equal(loadLocalBirthProfile(mockStorage), null);
  assert.equal(loadOnboardingState(mockStorage), null);
  assert.equal(shouldAutoLaunchOnboarding({ searchParams: "", storage: mockStorage }), true);
});

// ---------------------------------------------------------------------------
// 6. Edge-Case Resilience (Quiet Sky Day, Retrograde Top Hit, Null Outlook, Abort)
// ---------------------------------------------------------------------------
test("edge cases: quiet sky day, natal_retrograde null fields, null/array outlook, and AbortError fallback", async () => {
  const honolulu = CUSTOM_PROFILES[2];
  const natalChart = computeBirthChart(honolulu.birthProfile, catalogs);

  // Quiet sky day with empty highlights[]
  const quietDaily = buildDailyLedaLesson({
    birthProfile: honolulu.birthProfile,
    natalChart,
    dailyBrief: { highlights: [] },
    nowDateStr: NOW_DATE_STR,
    displayName: "Lucas",
  });
  assertStrictGuidedSchema(quietDaily, "Edge:QuietDaily");
  assertNoKyleLeakage(quietDaily, "Edge:QuietDaily");
  assert.ok(quietDaily.steps[0].title.includes("LUCAS’"), "Names ending in 's' use clean possessive");

  // Retrograde headline hit with null angleDeg / natalLonDeg must NOT coerce null -> 0 deg Aries
  const rxDaily = buildDailyLedaLesson({
    birthProfile: honolulu.birthProfile,
    natalChart,
    dailyBrief: {
      highlights: [
        {
          kind: "natal_retrograde",
          aspectName: "Retrograde",
          angleDeg: null,
          orbDeg: 0,
          transitPlanet: "Jupiter",
          transitSign: "Leo",
          natalBodyName: null,
          natalLonDeg: null,
          natalSign: "Leo",
          natalHouse: 1,
        },
      ],
    },
    nowDateStr: NOW_DATE_STR,
    displayName: honolulu.displayName,
  });
  assertStrictGuidedSchema(rxDaily, "Edge:RxTopHit");
  assertNoKyleLeakage(rxDaily, "Edge:RxTopHit");
  const rxRealDateBeat = rxDaily.steps[1].beats.find((b) => b.realDate != null);
  assert.ok(
    Math.abs(rxRealDateBeat.realDate.natalLon - natalChart.sunSign.eclLonDeg) < 0.01,
    "Null natalLonDeg on natal_retrograde must fall back to user's real Sun longitude, not 0° Aries",
  );

  // Monthly Leda with null outlook computes scanOutlookAlerts internally
  const monthlyFromNull = buildMonthlyLedaLesson({
    birthProfile: honolulu.birthProfile,
    natalChart,
    outlook: null,
    nowDateStr: NOW_DATE_STR,
    displayName: honolulu.displayName,
  });
  assertStrictGuidedSchema(monthlyFromNull, "Edge:MonthlyNullOutlook");
  assertNoKyleLeakage(monthlyFromNull, "Edge:MonthlyNullOutlook");

  // AbortError returns clean captioned_instrument fallback
  const adapter = createPersonalizedLedaAdapter({
    getBirthProfile: () => honolulu.birthProfile,
    getNatalChart: () => natalChart,
    previewUnlocked: true,
  });
  const resAbort = await adapter.requestNarrationAudio(quietDaily.steps[0], {
    fetchImpl: async () => {
      const e = new Error("Aborted");
      e.name = "AbortError";
      throw e;
    },
  });
  assert.equal(resAbort.ok, false);
  assert.equal(resAbort.mode, "captioned_instrument");
  assert.equal(resAbort.reason, "aborted");
});

// ---------------------------------------------------------------------------
// 7. First-Time Welcome Pillars & 7-Stop Interactive Tour Schema & DOM Audit
// ---------------------------------------------------------------------------
test("WELCOME_FEATURE_PILLARS & APP_TOUR_STEPS cover all major features, reference real heavens/index.html targets, and obey Law 3", () => {
  assert.equal(WELCOME_FEATURE_PILLARS.length, 6, "Welcome plate must highlight all 6 major pillars");
  const pillarIds = new Set(WELCOME_FEATURE_PILLARS.map((p) => p.id));
  for (const req of ["birth-sky", "daily-reading", "time-travel", "compass-sight", "themes-3d", "leda-guide"]) {
    assert.ok(pillarIds.has(req), `Welcome pillars must include ${req}`);
  }

  assert.equal(APP_TOUR_STEPS.length, 7, "Interactive tour must cover all 7 major feature stops");
  const stepIds = APP_TOUR_STEPS.map((s) => s.id);
  assert.deepEqual(stepIds, [
    "your-sky",
    "daily-reading",
    "monthly-outlook",
    "compass-astronomy",
    "themes-veils",
    "skysight-print",
    "leda-guide",
  ]);

  assertNoKyleLeakage(WELCOME_FEATURE_PILLARS, "WELCOME_FEATURE_PILLARS");
  assertNoKyleLeakage(APP_TOUR_STEPS, "APP_TOUR_STEPS");

  const indexHtml = fs.readFileSync(path.resolve(__dirname, "../index.html"), "utf8");
  for (const step of APP_TOUR_STEPS) {
    assert.ok(step.kicker && step.title && step.body, `Step ${step.id} requires kicker, title, body`);
    assert.ok(Array.isArray(step.desktopSelectors) && step.desktopSelectors.length > 0, `Step ${step.id} needs desktopSelectors`);
    assert.ok(Array.isArray(step.mobileSelectors) && step.mobileSelectors.length > 0, `Step ${step.id} needs mobileSelectors`);

    // Every #id selector in desktopSelectors & mobileSelectors must exist in heavens/index.html
    for (const sel of [
      ...step.desktopSelectors,
      ...(step.desktopSecondarySelectors || []),
      ...step.mobileSelectors,
      ...(step.mobileSecondarySelectors || []),
    ]) {
      const idMatch = sel.match(/#([a-zA-Z0-9_-]+)/);
      if (idMatch) {
        const targetId = idMatch[1];
        assert.ok(
          indexHtml.includes(`id="${targetId}"`),
          `Step "${step.id}" selector "${sel}" references missing id="${targetId}" in heavens/index.html`,
        );
      }
    }
  }

  // Law 3 check: Compass step distinguishes planetary aspects vs astronomical constellation arcs
  const compassStep = APP_TOUR_STEPS.find((s) => s.id === "compass-astronomy");
  assert.match(compassStep.body, /88 IAU constellations/i);
  assert.match(compassStep.body, /astronomical/i);
  assert.match(compassStep.body, /astrological aspects/i);

  // Themes step reflects 10 themes (not outdated 6 and obeying AGENTS.md Rule 4: never "Plate Themes")
  const themesStep = APP_TOUR_STEPS.find((s) => s.id === "themes-veils");
  assert.match(themesStep.title, /10 Themes/i);
  assert.equal(/\bplate\b/i.test(themesStep.title), false, "Themes title must not call themes 'plate themes'");
  assert.equal(themesStep.body.includes("6 antique"), false, "Themes copy must not claim outdated 6 themes");

  // Final step has isFinal === true and mentions live Leda guide (not 'upcoming')
  const finalStep = APP_TOUR_STEPS[APP_TOUR_STEPS.length - 1];
  assert.equal(finalStep.isFinal, true);
  assert.equal(/\bupcoming\b/i.test(finalStep.body), false, "Leda step must reflect live personalized guide");

  // Every onboarding tour stop carries a real, non-empty pre-baked Leda MP3 clip
  for (const step of APP_TOUR_STEPS) {
    assert.ok(typeof step.audioUrl === "string" && step.audioUrl.endsWith(".mp3"), `Step ${step.id} requires Leda MP3 audioUrl`);
    const absMp3 = path.resolve(__dirname, "..", step.audioUrl.replace(/^\.\//, ""));
    assert.equal(fs.existsSync(absMp3), true, `Missing Leda onboarding MP3 on disk: ${absMp3}`);
    assert.ok(fs.statSync(absMp3).size > 50000, `Leda onboarding MP3 too small/empty: ${absMp3}`);
  }

  // Track 3 Copy Sync: Today's Sky & 5 Sky Veils
  const yourSkyStep = APP_TOUR_STEPS.find((s) => s.id === "your-sky");
  assert.match(yourSkyStep.body, /Today’s Sky/i);
  assert.match(themesStep.body, /5 Sky Veils \(All · Veiled · Stars · Planets · Focus\)/);

  // Track 3 Legacy PII Audio Purge: 0 legacy Kyle MP3s in assets/audio/guide/, ambient_yoga.mp3 kept, manifest clean
  const guideAudioDir = path.resolve(__dirname, "../assets/audio/guide");
  const audioFiles = fs.readdirSync(guideAudioDir);
  assert.ok(audioFiles.includes("ambient_yoga.mp3"), "ambient_yoga.mp3 must be preserved");
  assert.equal(
    audioFiles.filter((f) => f.endsWith(".mp3") && f !== "ambient_yoga.mp3").length,
    0,
    `Legacy owner-PII MP3s must be purged from assets/audio/guide/ (found: ${audioFiles.join(", ")})`
  );
  const manifest = JSON.parse(fs.readFileSync(path.join(guideAudioDir, "manifest.json"), "utf8"));
  assert.equal(manifest.ambient_music, "ambient_yoga.mp3");
  assert.deepEqual(manifest.clips, {});
});

test("Track 3 Leda Live Sky Sync: adapter forwards skyState & catalogs and requestNarrationAudio always sends Zero-PII 10-planet chartFacts", async () => {
  const tokyo = CUSTOM_PROFILES[0];
  const liveSky = computeSkyState({
    dateStr: NOW_DATE_STR,
    timeStr: "21:30:00",
    tzOffsetStr: "+09:00",
    latDeg: tokyo.birthProfile.latDeg,
    lonDeg: tokyo.birthProfile.lonDeg,
  }, catalogs);

  const liveEnt = createEntitlementController({ enforceGate: true });
  liveEnt.setTier("daily_oracle", { unlockedVia: "test_subscription" });
  const adapter = createPersonalizedLedaAdapter({
    entitlements: liveEnt,
    getBirthProfile: () => tokyo.birthProfile,
    getDisplayName: () => tokyo.displayName,
    getSkyState: () => liveSky,
    getCatalogs: () => catalogs,
  });

  const compiledDaily = adapter.compileTrack(LEDA_SESSION_MODES.DAILY_LEDA, { enforceEntitlement: true });
  assert.equal(compiledDaily.dateStr, NOW_DATE_STR);
  assert.ok(compiledDaily.chartFacts?.natalBodies?.Pluto?.sign, "chartFacts must include Pluto");
  assert.ok(compiledDaily.chartFacts?.liveSky?.Pluto?.sign, "chartFacts.liveSky must include Pluto");

  const captured = [];
  await adapter.requestNarrationAudio(compiledDaily.steps[0], {
    fetchImpl: async (_url, init) => {
      captured.push(JSON.parse(init.body));
      return { ok: false, status: 503, json: async () => ({}) };
    },
  });
  assert.equal(captured.length, 1);
  assert.ok(captured[0].chartFacts && typeof captured[0].chartFacts === "object", "requestNarrationAudio must send structured chartFacts");
  assert.ok(captured[0].chartFacts.natalBodies?.Pluto?.sign, "transmitted chartFacts must include all 10 natal bodies including Pluto");
  assert.ok(captured[0].chartFacts.liveSky?.Pluto?.sign, "transmitted chartFacts must include liveSky Pluto");
  const serialized = JSON.stringify(captured[0]);
  assert.equal(serialized.includes("1995-11-04"), false, "chartFacts must remain strictly Zero-PII");
  assert.equal(serialized.includes("Tokyo"), false, "chartFacts must remain strictly Zero-PII");
});

test("Desktop & Mobile Instrument Walkthrough: every stop (including Calendar & Journal addendum) carries a real pre-baked Leda MP3 and valid live DOM selectors", () => {
  const indexHtml = fs.readFileSync(path.resolve(__dirname, "../index.html"), "utf8");

  assert.ok(typeof WELCOME_INTRO_AUDIO_URL === "string" && WELCOME_INTRO_AUDIO_URL.endsWith(".mp3"));
  const absWelcome = path.resolve(__dirname, "..", WELCOME_INTRO_AUDIO_URL.replace(/^\.\//, ""));
  assert.equal(fs.existsSync(absWelcome), true, `Missing welcome Leda MP3 on disk: ${absWelcome}`);
  assert.ok(fs.statSync(absWelcome).size > 50000, `Welcome Leda MP3 too small: ${absWelcome}`);

  assert.equal(DESKTOP_BASIC_INTRO_STEPS.length, 7, "Desktop walkthrough must include 7 stops (6 core + Calendar & Journal addendum)");
  assert.equal(MOBILE_BASIC_INTRO_STEPS.length, 7, "Mobile walkthrough must include 7 stops (6 core + Calendar & Journal addendum)");

  for (const steps of [DESKTOP_BASIC_INTRO_STEPS, MOBILE_BASIC_INTRO_STEPS]) {
    const finalStep = steps[steps.length - 1];
    assert.equal(finalStep.id, "calendar-journal", `${finalStep.platform} final addendum step must be calendar-journal`);
    assert.equal(finalStep.isFinal, true);
    assert.equal(steps.filter((s) => s.isFinal).length, 1, "Exactly one step may be marked isFinal");
    assert.match(finalStep.body, /calendar/i, "Calendar & Journal addendum must describe the astronomical calendar");
    assert.match(finalStep.body, /moon phases/i, "Calendar & Journal addendum must mention moon phases");
    assert.match(finalStep.body, /sunrise/i, "Calendar & Journal addendum must mention sunrise/sunset");
    assert.match(finalStep.body, /private|device/i, "Calendar & Journal addendum must state on-device privacy");
    for (const step of steps) {
      assert.equal(step.body.includes("\u2014"), false, `Step ${step.platform}/${step.id} copy must not contain em dashes`);
      assert.ok(typeof step.audioUrl === "string" && step.audioUrl.endsWith(".mp3"), `Intro step ${step.platform}/${step.id} requires Leda MP3 audioUrl`);
      const absMp3 = path.resolve(__dirname, "..", step.audioUrl.replace(/^\.\//, ""));
      assert.equal(fs.existsSync(absMp3), true, `Missing Leda intro MP3 on disk: ${absMp3}`);
      assert.ok(fs.statSync(absMp3).size > 50000, `Leda intro MP3 too small: ${absMp3}`);

      const selectors = [
        ...(step.desktopSelectors || []),
        ...(step.desktopSecondarySelectors || []),
        ...(step.mobileSelectors || []),
        ...(step.mobileSecondarySelectors || []),
      ];
      for (const sel of selectors) {
        const idMatch = sel.match(/#([a-zA-Z0-9_-]+)/);
        if (idMatch) {
          assert.ok(
            indexHtml.includes(`id="${idMatch[1]}"`),
            `Intro step "${step.platform}/${step.id}" selector "${sel}" references missing id="${idMatch[1]}" in heavens/index.html`,
          );
        }
      }
    }
  }

  // Verify Desktop Step 7 opens right-side drawer while docking card left; Mobile Step 7 opens bottom journal sheet with card anchored top
  const desktopJournalStep = DESKTOP_BASIC_INTRO_STEPS[6];
  assert.equal(desktopJournalStep.desktopPreferSide, "left");
  assert.ok(desktopJournalStep.desktopSelectors.includes("#desktop-calendar-journal-drawer"));
  assert.ok(desktopJournalStep.desktopSelectors.includes("#desktop-calendar-trigger"));

  const mobileJournalStep = MOBILE_BASIC_INTRO_STEPS[6];
  assert.equal(mobileJournalStep.mobileOpensPanel, "journal");
  assert.equal(mobileJournalStep.mobileCardAnchor, "top");
  assert.ok(mobileJournalStep.mobileSelectors.includes("#mobile-sheet"));
});

test("Dissolving Choreography Tour regressions: clean copy (no 1850-2050, somehow, or folio), Next destination nav, no Skip chrome, non-overlapping progress segments, and staged Compass demo", () => {
  const onboardingSrc = fs.readFileSync(path.resolve(__dirname, "../src/ui/onboarding-tour.js"), "utf8");
  const cssSrc = fs.readFileSync(path.resolve(__dirname, "../onboarding-tour.css"), "utf8");
  const appSrc = fs.readFileSync(path.resolve(__dirname, "../src/app.js"), "utf8");

  for (const steps of [DESKTOP_BASIC_INTRO_STEPS, MOBILE_BASIC_INTRO_STEPS]) {
    for (const step of steps) {
      const combined = `${step.title} ${step.body} ${step.navLabel || ""}`;
      assert.equal(/1850\s*(?:to|[-–—])\s*2050/i.test(combined), false, `${step.platform}/${step.id} must drop '1850 to 2050'`);
      assert.equal(/\bsomehow\b/i.test(combined), false, `${step.platform}/${step.id} must not use filler 'somehow'`);
      assert.equal(/\bfolio\b/i.test(combined), false, `${step.platform}/${step.id} must not use 'folio'`);
      if (!step.isFinal) {
        assert.ok(typeof step.navLabel === "string" && step.navLabel.trim().length > 0, `${step.platform}/${step.id} requires navLabel`);
        assert.ok(typeof step.navGlyph === "string" && step.navGlyph.trim().length > 0, `${step.platform}/${step.id} requires navGlyph`);
      }
    }
    const compass = steps.find((s) => s.id === "compass-explore");
    assert.ok(compass, "Walkthrough must include compass-explore");
    assert.match(compass.body, /two targets/i);
  }

  const mobileCompass = MOBILE_BASIC_INTRO_STEPS.find((s) => s.id === "compass-explore");
  assert.equal(mobileCompass.mobilePrimaryUnion, false, "Mobile compass step must focus the Compass icon first, not union-box unrelated orbs");
  assert.equal(mobileCompass.mobileSelectors[0], "#btn-mobile-compass-orb");

  // No old Skip button in tour chrome, non-overlapping .ob-tour-seg buttons, staged Compass wired
  assert.equal(onboardingSrc.includes("Skip &times;"), false, "Tour chrome must replace Skip with Next destination + subtle Close");
  assert.equal(onboardingSrc.includes("Skip &#x00D7;"), false, "Tour chrome must replace Skip with Next destination + subtle Close");
  assert.ok(onboardingSrc.includes("ob-tour-seg"), "Tour progress bar must use non-overlapping .ob-tour-seg buttons");
  assert.ok(onboardingSrc.includes('stage: "open"') && onboardingSrc.includes('stage: "pickA"') && onboardingSrc.includes('stage: "pickB"'), "Compass choreography must stage open -> pickA -> pickB");
  assert.ok(appSrc.includes("getCompassDemoTargets"), "app.js must wire getCompassDemoTargets for live screen coordinates");
  assert.ok(appSrc.includes("hit?.match?.orb"), "app.js must retain hit?.match?.orb check in resolveTourCompassPair");
  assert.ok(cssSrc.includes(".ob-tour-bar[data-tour-stage=\"choreo\"]"), "onboarding-tour.css must dissolve intro body into slim rail");
  assert.ok(cssSrc.includes("body.is-onboarding-tour-paused .ob-tour-demo-pulse"), "Pause must freeze glowing element pulse too");
  // Stage 1 Red Team & QA regression guards
  const indexHtml = fs.readFileSync(path.resolve(__dirname, "../index.html"), "utf8");
  assert.equal(onboardingSrc.includes(".fs-panel-body"), false, "Desktop scroller must use real #fs-floating-body (never nonexistent .fs-panel-body)");
  assert.ok(onboardingSrc.includes("fs-floating-body") && indexHtml.includes('id="fs-floating-body"'), "#fs-floating-body must exist in index.html and onboarding-tour.js");
  assert.equal(onboardingSrc.includes("#btn-edit-birth"), false, "Must not reference nonexistent #btn-edit-birth");
  assert.equal(onboardingSrc.includes(".m-edge-play\""), false, "Must target real .m-edge-inline-play / .m-edge-play-btn");
  assert.equal(/folio\s+log/i.test(indexHtml), false, "index.html must not expose 'Folio Log' copy");
  assert.ok(onboardingSrc.includes("tourRailNextBtnEl?.focus") || onboardingSrc.includes("(tourRailNextBtnEl || tourNextBtnEl)?.focus"), "Initial tour focus must target visible rail Next button");
});

// ---------------------------------------------------------------------------
// 8. WebKit Guided Tour Pre-Flight Sound Unlock & Zero-Skip NotAllowedError Guard
// ---------------------------------------------------------------------------
test("WebKit Guided Tour Pre-Flight Welcome prompt, synchronous audio unlock, and NotAllowedError zero-skip guards", () => {
  // 1. resolveTourStartPlan always enforces Pre-Flight "Welcome to Pathfindr" beat on Step 0 unless explicitly bypassed AND unlocked
  assert.deepEqual(resolveTourStartPlan({ startStep: 0 }), {
    initialStage: "preflight",
    stepIndex: 0,
    requiresVoiceUnlock: true,
  });
  assert.deepEqual(resolveTourStartPlan({ startStep: 0, skipPreflight: true, audioUnlocked: false }), {
    initialStage: "preflight",
    stepIndex: 0,
    requiresVoiceUnlock: true,
  });
  assert.deepEqual(resolveTourStartPlan({ startStep: 0, skipPreflight: true, audioUnlocked: true }), {
    initialStage: "step",
    stepIndex: 0,
    requiresVoiceUnlock: false,
  });
  assert.deepEqual(resolveTourStartPlan({ startStep: 3, skipPreflight: false, audioUnlocked: false }), {
    initialStage: "step",
    stepIndex: 3,
    requiresVoiceUnlock: false,
  });

  // 2. isWebKitAutoplayBlockedError catches Safari/WKWebView NotAllowedError & user-agent refusal
  const notAllowed = Object.assign(new Error("The request is not allowed by the user agent"), { name: "NotAllowedError" });
  const gestureErr = new Error("play() failed because the user didn't interact with the document first");
  const networkErr = Object.assign(new Error("Network offline"), { name: "AbortError" });
  assert.equal(isWebKitAutoplayBlockedError(notAllowed), true);
  assert.equal(isWebKitAutoplayBlockedError(gestureErr), true);
  assert.equal(isWebKitAutoplayBlockedError(networkErr), false);
  assert.equal(isWebKitAutoplayBlockedError(null), false);

  // 3. unlockWebKitAudioSync synchronously unlocks soundEngine, speechSynthesis, and HTMLAudioElement inside a gesture
  resetWebKitAudioUnlockStateForTests();
  assert.equal(isWebKitAudioUnlocked(), false);

  let soundEngineUnlocked = false;
  let audioPlayedSync = false;
  let audioPlayedSrc = "";
  const fakeAudio = {
    src: "",
    currentSrc: "",
    muted: true,
    volume: 0,
    pause() {},
    play() {
      audioPlayedSync = true;
      audioPlayedSrc = this.src;
      return Promise.resolve();
    },
  };

  const unlockRes = unlockWebKitAudioSync({
    soundEngine: {
      unlock() {
        soundEngineUnlocked = true;
        return true;
      },
    },
    audioEl: fakeAudio,
    targetSrc: "https://www.pathfindr.world/heavens/assets/audio/onboarding/intro_welcome.mp3",
  });

  assert.equal(soundEngineUnlocked, true, "unlockWebKitAudioSync must synchronously invoke soundEngine.unlock()");
  assert.equal(audioPlayedSync, true, "unlockWebKitAudioSync must synchronously invoke audioEl.play() inside the gesture");
  assert.equal(audioPlayedSrc.endsWith("intro_welcome.mp3"), true);
  assert.equal(fakeAudio.muted, false);
  assert.equal(unlockRes.unlockedWebAudio, true);
  assert.equal(unlockRes.gestureUnlocked, true);
  assert.equal(isWebKitAudioUnlocked(), true);
  resetWebKitAudioUnlockStateForTests();

  // 4. Static regression checks on onboarding-tour.js & onboarding-tour.css
  const onboardingSrc = fs.readFileSync(path.resolve(__dirname, "../src/ui/onboarding-tour.js"), "utf8");
  const cssSrc = fs.readFileSync(path.resolve(__dirname, "../onboarding-tour.css"), "utf8");

  assert.ok(onboardingSrc.includes('data-tour-preflight="voice"'), "Tour pre-flight must provide 'Begin with Leda's Voice' button");
  assert.ok(onboardingSrc.includes('data-tour-preflight="quiet"'), "Tour pre-flight must provide 'Continue Quietly' option");
  assert.ok(onboardingSrc.includes('data-tour-preflight="exit"'), "Tour pre-flight must provide Exit control");
  assert.ok(onboardingSrc.includes("Begin with Leda"), "Pre-flight CTA copy must invite Leda's voice");
  assert.ok(onboardingSrc.includes("Continue Quietly"), "Pre-flight secondary CTA must offer 'Continue Quietly'");
  assert.ok(onboardingSrc.includes("Welcome to Pathfindr"), "Pre-flight beat must display 'Welcome to Pathfindr'");
  assert.ok(onboardingSrc.includes('tourStage === "welcome-playing"'), "Tour must play welcome beat before advancing to Step 1");
  assert.ok(onboardingSrc.includes("enterTourPreflight({ reason: \"autoplay-blocked\" })"), "NotAllowedError must recover to tap-to-unlock pre-flight instead of skipping Step 1");
  assert.ok(onboardingSrc.includes("Math.max(effectiveSafeTop + 48, crownBottom + 5)"), "Dynamic Island top-rail safe-area clearance must be preserved");
  assert.equal(/\bfolio\b/i.test(onboardingSrc), false, "onboarding-tour.js must never use 'Folio' in copy");
  assert.ok(cssSrc.includes('.ob-tour-bar[data-tour-stage="preflight"]'), "CSS must style preflight stage cleanly");
  assert.ok(cssSrc.includes('.ob-tour-bar[data-tour-stage="welcome-playing"]'), "CSS must style welcome-playing stage cleanly");
  // Ensure new preflight & circular sky intro sections have zero backdrop-filter blur traps
  const preflightCssIdx = cssSrc.indexOf("9. PRE-FLIGHT");
  assert.ok(preflightCssIdx > 0, "onboarding-tour.css must include Section 9 pre-flight & Section 10 circular intro styles");
  assert.equal(
    /backdrop-filter/i.test(cssSrc.slice(preflightCssIdx)),
    false,
    "New pre-flight and circular sky intro styles must avoid mobile WebKit backdrop-filter blur traps",
  );
});

// ---------------------------------------------------------------------------
// 9. Authentic Engraved Circular Star Map SVG & Direct Location Permission Prompt
// ---------------------------------------------------------------------------
test("renderCircularStarMapSvg, renderCircularSkyIntroMarkup & mountCircularSkyIntro build authentic circular sky intro with Allow Location", async () => {
  assert.equal(CIRCULAR_SKY_INTRO_VERSION, "heavens.circular-sky-intro.v1");

  // 1. Engraved Circular Star Map SVG anatomy
  const svg = renderCircularStarMapSvg({ size: 280 });
  assert.ok(svg.includes('data-circular-sky-map="archival-v1"'));
  assert.ok(svg.includes('data-ring-ticks="72"'));
  assert.ok(svg.includes('data-ecliptic-arc="true"'));
  assert.ok(svg.includes('data-constellations="true"'));
  assert.ok(svg.includes('class="sky-intro-celestial-wheel"'));
  for (const cardinal of ["N", "E", "S", "W"]) {
    assert.ok(svg.includes(`data-cardinal="${cardinal}"`), `Circular star map must include cardinal ${cardinal}`);
  }
  // Verify exact 72 graduation ticks in the aperture rim group (plus 4 outer cardinal hairlines = 76 lines inside aperture rim)
  const rimBlock = svg.slice(svg.indexOf('data-ring-ticks="72"'), svg.indexOf('class="sky-intro-cardinals"'));
  const rimLines = rimBlock.match(/<line\b/g) || [];
  assert.equal(rimLines.length, 76, "Aperture rim must render 72 exact 5-degree ticks + 4 cardinal pointers");
  assert.equal(/<filter\b/i.test(svg), false, "Circular star map SVG must avoid expensive SVG blur filters");
  assert.equal(/https?:\/\//i.test(svg), false, "Circular star map SVG must be 100% zero-network");
  assertNoKyleLeakage({ svg }, "CircularStarMapSvg");

  // 2. Complete Circular Sky Intro markup states
  const idleHtml = renderCircularSkyIntroMarkup();
  assert.ok(idleHtml.includes("Loading your sky\u2026"));
  assert.ok(idleHtml.includes('data-intro-action="allow-location"'));
  assert.ok(idleHtml.includes("Allow Location"));
  assert.ok(idleHtml.includes('data-intro-action="continue-without-location"'));
  assert.ok(idleHtml.includes("Continue without location"));
  assert.equal(/\bfolio\b/i.test(idleHtml), false, "Circular intro markup must never use 'Folio'");
  assertNoKyleLeakage({ idleHtml }, "CircularSkyIntroMarkup");

  const alignedHtml = renderCircularSkyIntroMarkup({ locationState: "aligned", locationCity: "Honolulu" });
  assert.ok(alignedHtml.includes("Sky aligned to Honolulu"));
  assert.ok(alignedHtml.includes('data-location-state="aligned"'));

  // 3. Live controller mountCircularSkyIntro state transitions (Allow Location -> Locating -> Aligned, and Denied -> Fallback)
  const makeStubButton = () => {
    const handlers = new Map();
    const classes = new Set();
    const attrs = new Map();
    const labelEl = { textContent: "" };
    return {
      disabled: false,
      hidden: false,
      textContent: "",
      dataset: {},
      classList: {
        add: (c) => classes.add(c),
        remove: (c) => classes.delete(c),
        toggle: (c, force) => (force ? classes.add(c) : classes.delete(c)),
        contains: (c) => classes.has(c),
      },
      setAttribute: (k, v) => attrs.set(k, String(v)),
      getAttribute: (k) => attrs.get(k) ?? null,
      querySelector: (sel) => (sel === ".sky-intro-loc-label" ? labelEl : null),
      addEventListener: (ev, fn) => handlers.set(ev, fn),
      removeEventListener: (ev) => handlers.delete(ev),
      click: () => handlers.get("click")?.({ stopPropagation() {} }),
      _labelEl: labelEl,
    };
  };

  const statusEl = { textContent: "" };
  const allowBtn = makeStubButton();
  const fallbackBtn = makeStubButton();
  const stageEl = { dataset: { locationState: "idle" } };
  const containerClasses = new Set();
  const containerEl = {
    innerHTML: "",
    classList: {
      add: (c) => containerClasses.add(c),
      contains: (c) => containerClasses.has(c),
    },
    querySelector(sel) {
      if (sel === "[data-circular-sky-intro]") return stageEl;
      if (sel === "[data-intro-status]") return statusEl;
      if (sel === '[data-intro-action="allow-location"]') return allowBtn;
      if (sel === '[data-intro-action="continue-without-location"]') return fallbackBtn;
      return null;
    },
  };

  let continuedWithoutLoc = false;
  let nextGeoResponse = { ok: true, city: "Honolulu" };
  const introCtrl = mountCircularSkyIntro(containerEl, {
    onRequestLocation: async () => nextGeoResponse,
    onContinueWithoutLocation: () => {
      continuedWithoutLoc = true;
    },
  });

  assert.equal(containerClasses.has("is-circular-sky-intro"), true);
  assert.equal(statusEl.textContent, "Loading your sky\u2026");
  assert.equal(allowBtn._labelEl.textContent, "Allow Location");
  assert.equal(fallbackBtn.hidden, true);

  // Success path: Allow Location -> Sky aligned to Honolulu
  const okRes = await introCtrl.triggerAllowLocation();
  assert.equal(okRes.ok, true);
  assert.equal(okRes.city, "Honolulu");
  assert.equal(stageEl.dataset.locationState, "aligned");
  assert.equal(statusEl.textContent, "Sky aligned to Honolulu");
  assert.equal(allowBtn._labelEl.textContent, "Aligned \u00b7 Honolulu");
  assert.equal(fallbackBtn.hidden, true);

  // Failure/denial path: Allow Location denied -> graceful "Continue without location" fallback
  nextGeoResponse = { ok: false, reason: "denied" };
  const denyRes = await introCtrl.triggerAllowLocation();
  assert.equal(denyRes.ok, false);
  assert.equal(stageEl.dataset.locationState, "fallback");
  assert.equal(allowBtn._labelEl.textContent, "Try Location Again");
  assert.equal(fallbackBtn.hidden, false);

  fallbackBtn.click();
  assert.equal(continuedWithoutLoc, true);
  introCtrl.destroy();
});

// ---------------------------------------------------------------------------
// 10. Guided Tour Mobile Circular Sky Map Scaling & Upgraded Choreography
// ---------------------------------------------------------------------------
test("computeTourMobileMapFrame scales the circular sky map cleanly above bottom cards, below top cards, and yields to open bottom sheets", () => {
  // Desktop always returns null (never shrinks desktop circle)
  assert.equal(
    computeTourMobileMapFrame({
      isMobile: false,
      anchor: "bottom",
      cardRect: { top: 520, bottom: 720 },
      topSafePx: 108,
      dockTop: 770,
    }),
    null,
  );

  // Missing or zero-height cardRect returns null
  assert.equal(computeTourMobileMapFrame({ isMobile: true, anchor: "top", cardRect: null }), null);
  assert.equal(
    computeTourMobileMapFrame({ isMobile: true, anchor: "top", cardRect: { top: 120, bottom: 120 } }),
    null,
  );

  // Bottom-anchored tour card scales circle into clear window ABOVE card
  assert.deepEqual(
    computeTourMobileMapFrame({
      isMobile: true,
      anchor: "bottom",
      cardRect: { top: 530, bottom: 760 },
      topSafePx: 112,
      dockTop: 772,
    }),
    { topSafePx: 112, bottomEdgePx: 522 },
  );

  // Bottom-anchored tall card clamps aperture minimum to topSafePx + 124
  assert.deepEqual(
    computeTourMobileMapFrame({
      isMobile: true,
      anchor: "bottom",
      cardRect: { top: 180, bottom: 760 },
      topSafePx: 112,
      dockTop: 772,
    }),
    { topSafePx: 112, bottomEdgePx: 236 },
  );

  // Top-anchored tour card (e.g., Welcome Pre-Flight or Step 6 before Compass opens) scales circle BELOW card
  assert.deepEqual(
    computeTourMobileMapFrame({
      isMobile: true,
      anchor: "top",
      cardRect: { top: 108, bottom: 318 },
      topSafePx: 108,
      dockTop: 770,
      sheetOpen: false,
    }),
    { topSafePx: 326, bottomEdgePx: 762 },
  );

  // Top-anchored card yields to an open portrait bottom sheet already driving the dynamic frame
  assert.equal(
    computeTourMobileMapFrame({
      isMobile: true,
      anchor: "top",
      cardRect: { top: 108, bottom: 162 },
      topSafePx: 108,
      dockTop: 770,
      sheetOpen: true,
      isRightDockedSheet: false,
    }),
    null,
  );

  // Top-anchored card with open mobile compass stage clears BOTH top card and bottom compass stage
  assert.deepEqual(
    computeTourMobileMapFrame({
      isMobile: true,
      anchor: "top",
      cardRect: { top: 108, bottom: 162 },
      topSafePx: 108,
      dockTop: 770,
      sheetOpen: false,
      compassStageOpen: true,
      compassStageRect: { top: 610, bottom: 764 },
    }),
    { topSafePx: 170, bottomEdgePx: 602 },
  );

  // Controller close() ALWAYS invokes onTourMapFrame(null) to restore full resting circle
  const frameCalls = [];
  const ctrl = createOnboardingTourController({
    onTourMapFrame: (frame) => frameCalls.push(frame),
  });
  ctrl.close();
  assert.deepEqual(frameCalls, [null], "close() must always emit onTourMapFrame(null)");
  ctrl.destroy();
});

test("Guided Tour upgraded choreography hooks, concise narration, Save-Your-Sky Journal tie-in, and Apple Guideline 2.1/2.2 native iOS gating", () => {
  const onboardingSrc = fs.readFileSync(path.resolve(__dirname, "../src/ui/onboarding-tour.js"), "utf8");
  const cssSrc = fs.readFileSync(path.resolve(__dirname, "../onboarding-tour.css"), "utf8");

  // 1. Apple Guideline 2.1/2.2: zero 'Coming Soon' leaks on native iOS; web keeps 'more coming soon'
  const webCue = formatTourThemesCue({ nativeIOS: false });
  const iosCue = formatTourThemesCue({ nativeIOS: true });
  assert.match(webCue, /more coming soon/i);
  assert.equal(webCue.includes("\u2014"), false);
  assert.equal(/coming\s+soon/i.test(iosCue), false, "Native iOS themes cue must never contain 'coming soon'");
  assert.match(iosCue, /ten sky themes/i);

  for (const steps of [DESKTOP_BASIC_INTRO_STEPS, MOBILE_BASIC_INTRO_STEPS]) {
    for (const step of steps) {
      const iosResolved = resolveTourStepBody(step, {
        mobile: step.platform === "mobile",
        nativeIOS: true,
      });
      assert.equal(/coming\s+soon/i.test(iosResolved), false, `Native iOS step ${step.platform}/${step.id} must never show 'coming soon'`);
      assert.equal(/\bfolio\b/i.test(iosResolved), false, `Native iOS step ${step.platform}/${step.id} must never show 'folio'`);
      assert.equal(/\bsomehow\b/i.test(iosResolved), false, `Native iOS step ${step.platform}/${step.id} must never show 'somehow'`);
      assert.equal(/1850\s*(?:to|[-–—])\s*2050/i.test(iosResolved), false, `Native iOS step ${step.platform}/${step.id} must not use '1850 to 2050'`);
      assert.equal(iosResolved.includes("\u2014"), false, `Native iOS step ${step.platform}/${step.id} must not use em dashes`);
      assert.equal(/\bnot just\b|\bseamlessly\b/i.test(iosResolved), false, `Step ${step.platform}/${step.id} must avoid AI-slop phrasing`);
    }

    // Step 1: Living Sky + View toggles + Pinch/Zoom/Spin/North
    const s1 = steps.find((s) => s.id === "your-sky");
    assert.match(s1.body, /View/i);
    assert.match(s1.body, /cyan/i);
    assert.match(s1.body, /gold/i);
    assert.match(s1.body, /North/i);

    // Step 6: Compass + View Layers + Map Text Size + Themes + Natal Wheel + 3D Tarot + Merch
    const s6 = steps.find((s) => s.id === "compass-explore");
    assert.match(s6.body, /two targets/i);
    assert.match(s6.body, /Stars/i);
    assert.match(s6.body, /Veiled/i);
    assert.match(s6.body, /Deep Sky/i);
    assert.match(s6.body, /Map Text Size/i);
    assert.match(s6.body, /Natal Wheel/i);
    assert.match(s6.body, /3D Tarot/i);
    assert.match(s6.body, /merch store/i);
    assert.match(s6.body, /wall art, tees, and tarot cards/i);
    assert.match(s6.body, /more coming soon/i);
    assert.equal(/coming\s+soon/i.test(s6.iosBody), false, "Step 6 iosBody must omit 'coming soon'");
    assert.match(s6.iosBody, /ten sky themes/i);

    // Step 7: Journal + Save Your Sky + Double-Tap Tie-In
    const s7 = steps.find((s) => s.id === "calendar-journal");
    assert.match(s7.body, /Any sky you save/i);
    assert.match(s7.body, /zoom and view/i);
    assert.match(s7.body, /Double-tap any day to jump right in/i);
  }

  // 2. All Wave 2 host choreography callback hooks wired cleanly in onboarding-tour.js
  for (const hookName of [
    "onTourMapFrame",
    "onOpenViewMenu",
    "onCloseViewMenu",
    "onToggleViewLayer",
    "onPreviewThemes",
    "onRestoreTheme",
    "onDemoTarotCamera",
    "onRestoreSkyView",
    "onDemoZoomSpinReset",
  ]) {
    assert.ok(onboardingSrc.includes(`${hookName} = null`), `createOnboardingTourController must accept ${hookName}`);
  }

  // 3. Layer keys + cues + 3D Tarot ~2.5s linger + dual toggle glow CSS
  for (const layerKey of ['"planets"', '"natal"', '"stars"', '"veiled"', '"deepSky"']) {
    assert.ok(onboardingSrc.includes(`toggleTourViewLayer(${layerKey}`), `Tour choreography must demonstrate layer ${layerKey}`);
  }
  assert.ok(onboardingSrc.includes("Slide here to increase map text size"), "Tour must spotlight Map Text Size slider copy");
  assert.ok(onboardingSrc.includes("Take any of these designs into our merch store"), "Tour must showcase merch store line");
  assert.ok(onboardingSrc.includes("Zoom in, spin the sky around, and tap North to snap right back."), "Tour must showcase pinch/zoom/spin/North copy");
  assert.ok(onboardingSrc.includes("waitMs: 2600"), "3D/Tarot merch beat must linger ~2.5s before restoring sky view");
  assert.ok(cssSrc.includes(".ob-tour-toggle-glow"), "CSS must style simultaneous View toggle glow");
  assert.ok(cssSrc.includes("body.is-onboarding-tour-paused .ob-tour-toggle-glow"), "Pause must freeze View toggle glow too");
});
