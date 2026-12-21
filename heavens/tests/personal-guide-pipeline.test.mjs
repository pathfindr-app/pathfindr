import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

import {
  PERSONAL_TOUR_MODE,
  buildPersonalizedChartAndAppTour,
  applyAlignedBeatsToStep,
} from "../src/ui/personal-guide-compiler.js";
import { createPersonalGuideClient } from "../src/ui/personal-guide-client.js";
import {
  buildDailyLedaLesson,
  buildMonthlyLedaLesson,
  buildNatalIntroLesson,
  validateGuidedLesson,
} from "../src/ui/leda-personalization.js";

const require = createRequire(import.meta.url);
const { alignBeatsToWordTimings, parseDurationSec } = require("../server/beat-aligner.cjs");
const {
  GEMINI_API_REVISION,
  LOCKED_TTS_MODEL,
  LOCKED_VOICE_NAME,
  LOCKED_TRANSCRIBE_MODEL,
  DEFAULT_TTS_TIMEOUT_MS,
  DEFAULT_STT_TIMEOUT_MS,
  MAX_STEP_SYNTH_BUDGET_MS,
  parseWavMetrics,
  extractWordTimingsFromInteraction,
  synthesizeLedaSpeech,
  transcribeWordTimings,
  polishPersonalizedScript,
  hasVerifiableChartFacts,
  validateScriptAgainstChartFacts,
} = require("../server/gemini-audio.cjs");
const {
  runFourLevelGuideQA,
  extractNatalBodySignClaims,
  extractLiveBodySignClaims,
} = require("../server/guide-qa-gate.cjs");
const {
  createSupabaseDeliveryStore,
  createMemoryDeliveryStore,
  DEFAULT_AI_QUOTA_BY_TIER,
  sanitizeStorageSegment,
  isValidCacheKey,
} = require("../server/guide-delivery-store.cjs");
const { createNarrationHandler } = require("../../api/heavens-leda-narration.js");
const { createPersonalGuideHandler, verifyChartFactsAstronomically } = require("../../api/heavens-personal-guide.js");

function makeTestWavBuffer({ durationSec = 14.0, sampleRate = 24000, amplitude = 0.25 } = {}) {
  const numSamples = Math.floor(durationSec * sampleRate);
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write("RIFF", 0, "ascii");
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write("WAVE", 8, "ascii");
  buf.write("fmt ", 12, "ascii");
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36, "ascii");
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < numSamples; i++) {
    const val = Math.round(Math.sin((2 * Math.PI * 220 * i) / sampleRate) * amplitude * 32767);
    buf.writeInt16LE(val, 44 + i * 2);
  }
  return buf;
}

function makeMockRes() {
  const headers = {};
  let bodyStr = "";
  return {
    statusCode: 200,
    headers,
    setHeader(k, v) {
      headers[k.toLowerCase()] = v;
    },
    end(chunk = "") {
      bodyStr += String(chunk || "");
    },
    json() {
      return bodyStr ? JSON.parse(bodyStr) : null;
    },
  };
}

// ---------------------------------------------------------------------------
// 1. Multi-Persona Compiler (incl. Unicode, Honorifics, Noon Chart, Kyle Smith)
// ---------------------------------------------------------------------------

test("buildPersonalizedChartAndAppTour compiles valid, fast, Zero-PII 7-chapter (19-step) full modular tours across 8 diverse personas", () => {
  const personas = [
    { displayName: "Reese", birthProfile: { dateStr: "1993-12-10", timeStr: "07:30:00", tzOffsetStr: "-05:00", latDeg: 38.8951, lonDeg: -77.0364, timeUnknown: false } },
    { displayName: "Maya Sato", birthProfile: { dateStr: "1994-03-14", timeStr: "06:45:00", tzOffsetStr: "+09:00", latDeg: 35.6762, lonDeg: 139.6503, timeUnknown: false } },
    { displayName: "Elena", birthProfile: { dateStr: "1989-08-22", timeStr: "", tzOffsetStr: "+01:00", latDeg: 51.5074, lonDeg: -0.1278, timeUnknown: true } },
    { displayName: "Jordan", birthProfile: { dateStr: "1997-12-09", timeStr: "21:15:00", tzOffsetStr: "+11:00", latDeg: -33.8688, lonDeg: 151.2093, timeUnknown: false } },
    { displayName: "Chris", birthProfile: { dateStr: "1988-11-03", timeStr: "14:20:00", tzOffsetStr: "-05:00", latDeg: 40.7128, lonDeg: -74.006, timeUnknown: false } },
    { displayName: "José García", birthProfile: { dateStr: "1992-05-19", timeStr: "10:15:00", tzOffsetStr: "-05:00", latDeg: 19.4326, lonDeg: -99.1332, timeUnknown: false } },
    { displayName: "美咲", birthProfile: { dateStr: "1996-07-02", timeStr: "18:30:00", tzOffsetStr: "+09:00", latDeg: 34.6937, lonDeg: 135.5023, timeUnknown: false } },
    { displayName: "Dr. Patel", birthProfile: { dateStr: "1985-01-25", timeStr: "09:10:00", tzOffsetStr: "+05:30", latDeg: 19.076, lonDeg: 72.8777, timeUnknown: false } },
  ];

  const t0 = performance.now();
  for (const p of personas) {
    const tour = buildPersonalizedChartAndAppTour({
      displayName: p.displayName,
      birthProfile: p.birthProfile,
      nowDateStr: "2026-12-17",
    });

    assert.equal(tour.mode, PERSONAL_TOUR_MODE);
    assert.equal(tour.lessonCount, 7);
    assert.equal(tour.stepCount, 19);
    assert.ok(tour.chartSignature.startsWith("leda_"));

    for (const lesson of tour.lessons) {
      // Every personalized chapter MUST use kind: "natal_transits" to prevent V1 Kyle hijacks
      assert.equal(lesson.kind, "natal_transits");
      const schema = validateGuidedLesson(lesson);
      assert.equal(schema.valid, true, `Schema errors for ${p.displayName}: ${schema.errors.join("; ")}`);
    }

    // Zero raw birthdate year in serialized tour manifest (Zero-DB-PII!)
    const birthYear = p.birthProfile.dateStr.slice(0, 4);
    assert.equal(JSON.stringify(tour.lessons).includes(birthYear), false, `Birth year ${birthYear} leaked into manifest for ${p.displayName}`);

    // Honorific check
    if (p.displayName === "Dr. Patel") {
      assert.equal(tour.displayName, "Dr. Patel");
      assert.ok(tour.lessons[0].steps[0].narrationScript.includes("Hey Dr. Patel"));
    }
    // Possessive grammar check
    if (p.displayName === "Chris") {
      assert.ok(tour.lessons[0].steps[0].narrationScript.includes("Chris\u2019"));
      assert.ok(!tour.lessons[0].steps[0].narrationScript.includes("Chris\u2019s"));
    }
    // Noon-chart honest 10-planet tally check
    if (p.birthProfile.timeUnknown) {
      const tallySum = Object.values(tour.chartFacts.elementTally).reduce((a, b) => a + b, 0);
      assert.equal(tallySum, 10, "Noon chart elementTally must sum to 10 planets (excluding fake Noon ASC/MC)");
    }
    // Chapter VII (App Tour) 30-day timeline must cite a date within 30 days (Moon Return)
    assert.ok(
      tour.lessons[6].steps[0].narrationScript.includes(tour.showcaseTransits.moonReturn.dateSpoken),
      `Chapter VII 30-day timeline should cite < 30d Moon Return date for ${p.displayName}`
    );
    // Chapter III covers all 5 major aspects, Chapter V covers Precession (Signs vs Stars)
    assert.equal(tour.lessons[2].steps.length, 5);
    assert.equal(tour.lessons[4].steps[0].diagramKind, "precession_wobble");

    // Full 4-Level Runtime QA Gate MUST PASS
    const qa = runFourLevelGuideQA(tour);
    assert.equal(
      qa.verdict,
      "PASS",
      `4-Level QA failed for ${p.displayName}: ${JSON.stringify(qa.tiers.map((t) => ({ tier: t.tier, defects: t.defects })))}`
    );
  }
  const avgMs = (performance.now() - t0) / personas.length;
  assert.ok(avgMs < 250, `Expected fast precomputed ephemeris scan (< 250ms avg), got ${avgMs.toFixed(1)}ms`);
});

// ---------------------------------------------------------------------------
// 2. 4-Level Runtime QA Gate VETO Proof (Hardened Against All Tier 1+2 Bypasses)
// ---------------------------------------------------------------------------

test("runFourLevelGuideQA catches & VETOs every defect & bypass loophole across ALL 4 tiers", () => {
  const cleanTour = buildPersonalizedChartAndAppTour({
    displayName: "Maya",
    birthProfile: { dateStr: "1994-03-14", timeStr: "06:45:00", tzOffsetStr: "+09:00", latDeg: 35.6762, lonDeg: 139.6503 },
    nowDateStr: "2026-12-17",
  });

  // Tier 1 VETO: Kyle leak inside beat.chalk, invalid camera zoom, raw birth date in manifest, path traversal cacheKey
  const t1Bad = structuredClone(cleanTour);
  t1Bad.lessons[0].steps[0].beats[0].chalk = "Kyle's June 20, 1991 chart";
  t1Bad.lessons[0].steps[0].beats[0].camera.zoom = 4.2;
  t1Bad.lessons[0].steps[0].audioSource.cacheKey = "leda_deadbeef:..:..:escape";
  t1Bad.lessons[2].steps[0].beats[1].realDate.natalSub = "MAR 14, 1994";
  const r1 = runFourLevelGuideQA(t1Bad);
  assert.equal(r1.verdict, "VETO");
  assert.equal(r1.tiers[0].pass, false);
  assert.ok(r1.tiers[0].defects.some((d) => /Kyle/i.test(d)));
  assert.ok(r1.tiers[0].defects.some((d) => /zoom/i.test(d)));
  assert.ok(r1.tiers[0].defects.some((d) => /cacheKey/i.test(d)));
  assert.ok(r1.tiers[0].defects.some((d) => /Zero-DB-PII/i.test(d)));

  // Tier 2 VETO: Empty verifiedDates MUST FAIL CLOSED (cannot bypass forged realDate!)
  const t2Empty = structuredClone(cleanTour);
  t2Empty.chartFacts.verifiedDates = [];
  const r2Empty = runFourLevelGuideQA(t2Empty);
  assert.equal(r2Empty.verdict, "VETO");
  assert.equal(r2Empty.tiers[1].pass, false);

  // Tier 2 VETO: Noon chart falsely using houses_dial + fabricated House 5 claim
  const noonTour = buildPersonalizedChartAndAppTour({
    displayName: "Elena",
    birthProfile: { dateStr: "1989-08-22", timeUnknown: true, latDeg: 51.5, lonDeg: -0.1 },
    nowDateStr: "2026-12-17",
  });
  noonTour.lessons[0].steps[2].beats[0].collar.mode = "houses_dial";
  noonTour.lessons[0].steps[2].narrationScript += " Your Sun lands in House 5.";
  const r2Noon = runFourLevelGuideQA(noonTour);
  assert.equal(r2Noon.verdict, "VETO");
  assert.ok(r2Noon.tiers[1].defects.some((d) => /houses_dial/i.test(d)));
  assert.ok(r2Noon.tiers[1].defects.some((d) => /House number/i.test(d)));

  // Tier 3 VETO: voice="Kore" even when voiceId="leda-v1", silent WAV, AND empty alignedBeats!
  const r3 = runFourLevelGuideQA(cleanTour, {
    audioArtifacts: [
      {
        clipId: "personal_m1_1",
        voice: "Kore",
        voiceId: "leda-v1",
        durationSec: 18.2,
        wavMetrics: parseWavMetrics(makeTestWavBuffer({ durationSec: 10, amplitude: 0 })),
        alignedBeats: [],
      },
    ],
  });
  assert.equal(r3.verdict, "VETO");
  assert.equal(r3.tiers[2].pass, false);
  assert.ok(r3.tiers[2].defects.some((d) => /voice drift/i.test(d)));
  assert.ok(r3.tiers[2].defects.some((d) => /silent|integrity/i.test(d)));
  assert.ok(r3.tiers[2].defects.some((d) => /missing alignedBeats/i.test(d)));

  // Tier 4 VETO: Banned jargon + missing app tour guidance
  const t4Bad = structuredClone(cleanTour);
  t4Bad.lessons[6].steps[0].narrationScript = "Here is an IAU J2000 ephemeris summary with zero app tips.";
  t4Bad.lessons[6].steps[1].narrationScript = "Finished.";
  const r4 = runFourLevelGuideQA(t4Bad);
  assert.equal(r4.verdict, "VETO");
  assert.equal(r4.tiers[3].pass, false);
  assert.ok(r4.tiers[3].defects.some((d) => /Brass Compass/i.test(d)));
  assert.ok(r4.tiers[3].defects.some((d) => /J2000/i.test(d)));

  // User literally named "Kyle Smith" must NOT trigger false Kyle leakage veto
  const kyleSmith = buildPersonalizedChartAndAppTour({
    displayName: "Kyle Smith",
    birthProfile: { dateStr: "1995-04-10", timeStr: "10:00:00", tzOffsetStr: "-04:00", latDeg: 40.7, lonDeg: -74.0 },
    nowDateStr: "2026-12-17",
  });
  assert.equal(runFourLevelGuideQA(kyleSmith).verdict, "PASS");
});

// ---------------------------------------------------------------------------
// 3. Beat Aligner: Ordinals, Unicode, Empty Timestamp & No Beat-0 False Positive
// ---------------------------------------------------------------------------

test("alignBeatsToWordTimings handles ordinals, Unicode, MM:SS.xx, empty strings, and honest Beat 0", () => {
  assert.equal(parseDurationSec(""), null);
  assert.equal(parseDurationSec("   "), null);
  assert.equal(parseDurationSec("12.450s"), 12.45);
  assert.equal(parseDurationSec("00:19.24"), 19.24);
  assert.equal(parseDurationSec("01:02:03.5"), 3723.5);

  // Ordinal mismatch: "April 14th" MUST match STT "April 14" AND "April fourteenth"!
  const ord1 = alignBeatsToWordTimings({
    beatAnchors: [
      { index: 0, anchorPhrase: "Conjunction" },
      { index: 1, anchorPhrase: "April 14th" },
    ],
    wordTimings: [
      { word: "Conjunction", startSec: 1.0, endSec: 1.7 },
      { word: "April", startSec: 8.2, endSec: 8.6 },
      { word: "14", startSec: 8.65, endSec: 9.1 },
    ],
    durationSec: 18.0,
  });
  assert.equal(ord1.matchedBeats, 2);
  assert.equal(ord1.alignmentRatio, 1);
  assert.equal(ord1.alignedBeats[1].matched, true);

  const ord2 = alignBeatsToWordTimings({
    beatAnchors: [
      { index: 0, anchorPhrase: "José" },
      { index: 1, anchorPhrase: "April 14th" },
    ],
    wordTimings: [
      { word: "Jose", startSec: 0.3, endSec: 0.7 },
      { word: "April", startSec: 9.0, endSec: 9.4 },
      { word: "fourteenth", startSec: 9.45, endSec: 10.0 },
    ],
    durationSec: 20.0,
  });
  assert.equal(ord2.matchedBeats, 2);
  assert.equal(ord2.alignedBeats[0].matched, true);
  assert.equal(ord2.alignedBeats[1].matched, true);

  // Honest Beat 0: missing anchor MUST report matched: false (never inflated!)
  const miss0 = alignBeatsToWordTimings({
    beatAnchors: [{ index: 0, anchorPhrase: "nonexistent phrase" }],
    wordTimings: [{ word: "hello", startSec: 0.1, endSec: 0.4 }],
    durationSec: 10.0,
  });
  assert.equal(miss0.matchedBeats, 0);
  assert.equal(miss0.alignedBeats[0].matched, false);
});

// ---------------------------------------------------------------------------
// 4. Gemini REST Wire Contract (stream:false, Api-Revision, UTF-8 byte offsets)
// ---------------------------------------------------------------------------

test("gemini-audio.cjs enforces stream:false, Api-Revision, UTF-8 word_info offsets, outputs[] & AbortError no-retry", async () => {
  const validWav = makeTestWavBuffer({ durationSec: 12.5, amplitude: 0.22 });
  assert.equal(parseWavMetrics(validWav).valid, true);
  assert.equal(parseWavMetrics(validWav).isSilent, false);

  // UTF-8 byte-offset extraction (when ann.text is omitted!) + outputs[] shape
  const utf8Parsed = extractWordTimingsFromInteraction({
    steps: [
      {
        type: "model_output",
        content: [
          {
            type: "text",
            text: "Hey José",
            annotations: [
              { type: "word_info", start_index: 0, end_index: 3, start_offset: "0.1s", end_offset: "0.3s" },
              { type: "word_info", start_index: 4, end_index: 9, start_offset: "0.35s", end_offset: "0.8s" },
            ],
          },
        ],
      },
    ],
  });
  assert.deepEqual(utf8Parsed.wordTimings.map((w) => w.word), ["Hey", "José"]);

  const outputsParsed = extractWordTimingsFromInteraction({
    outputs: [
      {
        type: "text",
        text: "Hey Maya",
        annotations: [{ type: "word_info", text: "Hey", start_offset: "0.1s", end_offset: "0.3s" }],
      },
    ],
  });
  assert.equal(outputsParsed.wordTimings.length, 1);

  const calls = [];
  const mockFetch = async (url, init) => {
    const body = JSON.parse(init.body);
    calls.push({ url, headers: init.headers, body });
    if (body.model === LOCKED_TTS_MODEL) {
      return {
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({
            steps: [{ type: "model_output", content: [{ type: "audio", mime_type: "audio/wav", data: validWav.toString("base64") }] }],
          }),
      };
    }
    if (body.model === LOCKED_TRANSCRIBE_MODEL) {
      return {
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({
            steps: [
              {
                type: "model_output",
                content: [
                  {
                    type: "text",
                    text: "Hey Maya",
                    annotations: [
                      { type: "word_info", start_index: 0, end_index: 3, start_offset: "0.1s", end_offset: "0.3s" },
                      { type: "word_info", start_index: 4, end_index: 8, start_offset: "0.35s", end_offset: "0.7s" },
                    ],
                  },
                ],
              },
            ],
          }),
      };
    }
    return { ok: true, status: 200, text: async () => JSON.stringify({ outputs: [{ type: "text", text: "Hey friend welcome!" }] }) };
  };

  await synthesizeLedaSpeech({ script: "Hey Maya, welcome.", apiKey: "k", fetchImpl: mockFetch });
  assert.equal(calls[0].headers["Api-Revision"], GEMINI_API_REVISION);
  assert.equal(calls[0].body.stream, false);
  assert.equal(calls[0].body.store, false);

  const stt = await transcribeWordTimings({ audioBuffer: validWav, apiKey: "k", fetchImpl: mockFetch });
  assert.equal(calls[1].body.stream, false);
  assert.equal(stt.wordTimings.length, 2);

  // Polish drops locked phrase -> must revert!
  const pol = await polishPersonalizedScript({
    script: "Hey Maya, your 23° Pisces Sun shines.",
    chartFacts: { displayName: "Maya", sunSign: "Pisces", sunDeg: "23°" },
    anchorPhrases: ["Maya"],
    apiKey: "k",
    fetchImpl: mockFetch,
  });
  assert.equal(pol.polished, false);

  // AbortError must NOT retry 3x!
  let abortAttempts = 0;
  await assert.rejects(
    () =>
      synthesizeLedaSpeech({
        script: "Test timeout",
        apiKey: "k",
        fetchImpl: async () => {
          abortAttempts++;
          const e = new Error("Aborted");
          e.name = "AbortError";
          throw e;
        },
      }),
    (err) => err.code === "GEMINI_TIMEOUT"
  );
  assert.equal(abortAttempts, 1, "AbortError must not retry paid TTS synthesis");
});

// ---------------------------------------------------------------------------
// 5. Security, Storage Hygiene, Cache-Poisoning Prevention & Account Delivery
// ---------------------------------------------------------------------------

test("APIs fail closed (503/401/403), block traversal & cache poisoning, support preview key, re-sign URLs & delete", async () => {
  // Path sanitizer strips traversal segments
  assert.equal(sanitizeStorageSegment("leda_deadbeef:..:..:ephemeral:escape"), "leda_deadbeef/ephemeral/escape");
  assert.equal(isValidCacheKey("leda_deadbeef:..:..:escape"), false);
  assert.equal(isValidCacheKey("leda_deadbeef1234:2026-12:personal_chart_and_app_tour:personal_m1_1"), true);

  // Fail-closed 503 when store is null (zero Gemini spend!)
  let spentWhenUnconfigured = false;
  const unconfiguredHandler = createNarrationHandler({
    getStore: () => null,
    synthesizeLedaSpeech: async () => { spentWhenUnconfigured = true; },
  });
  const res503 = makeMockRes();
  await unconfiguredHandler(
    {
      method: "POST",
      headers: { origin: "https://www.pathfindr.world" },
      body: {
        voiceId: "leda-v1",
        cacheKey: "leda_deadbeef1234:2026-12:personal_chart_and_app_tour:personal_m1_1",
        script: "Hello world test script.",
      },
    },
    res503
  );
  assert.equal(res503.statusCode, 503);
  assert.equal(spentWhenUnconfigured, false);

  const store = createMemoryDeliveryStore({
    enforcePaidEntitlement: true,
    previewKey: "owner-preview-secret-key-9999",
    usersByToken: {
      "free-jwt": { id: "u-free", email: "free@e.com", profile: { has_purchased: false, heavens_full_folio: false } },
      "oracle-jwt": {
        id: "u-maya",
        email: "maya@e.com",
        displayName: "Maya",
        profile: { has_purchased: true, heavens_full_folio: true, heavens_daily_oracle_expires_at: new Date(Date.now() + 864000000).toISOString() },
      },
    },
  });

  const wavBuf = makeTestWavBuffer({ durationSec: 18.0, amplitude: 0.25 });
  let synthCalls = 0;
  const mockSynth = async () => {
    synthCalls++;
    return { model: LOCKED_TTS_MODEL, voice: LOCKED_VOICE_NAME, mimeType: "audio/wav", audioBuffer: wavBuf, byteLength: wavBuf.length, durationSec: 18.0, wavMetrics: parseWavMetrics(wavBuf) };
  };
  const mockTranscribe = async () => ({
    text: "Hey Maya gold diamonds freeze Glowing blue rings",
    wordTimings: [
      { word: "Hey", startSec: 0.1, endSec: 0.3 },
      { word: "Maya", startSec: 0.35, endSec: 0.7 },
      { word: "gold", startSec: 5.4, endSec: 5.7 },
      { word: "diamonds", startSec: 5.75, endSec: 6.1 },
      { word: "freeze", startSec: 6.15, endSec: 6.5 },
      { word: "Glowing", startSec: 11.4, endSec: 11.8 },
      { word: "blue", startSec: 11.85, endSec: 12.1 },
      { word: "rings", startSec: 12.15, endSec: 12.5 },
    ],
  });

  const narrationHandler = createNarrationHandler({ getStore: () => store, synthesizeLedaSpeech: mockSynth, transcribeWordTimings: mockTranscribe });
  const personalGuideHandler = createPersonalGuideHandler({ getStore: () => store, synthesizeLedaSpeech: mockSynth, transcribeWordTimings: mockTranscribe });

  const tour = buildPersonalizedChartAndAppTour({
    displayName: "Maya",
    birthProfile: { dateStr: "1994-03-14", timeStr: "06:45:00", tzOffsetStr: "+09:00", latDeg: 35.6762, lonDeg: 139.6503 },
    nowDateStr: "2026-12-17",
  });
  const step0 = tour.lessons[0].steps[0];

  // Cache-poisoning test: call with alignBeats=false first, then alignBeats=true -> MUST NOT return poisoned empty alignedBeats!
  const resNoAlign = makeMockRes();
  await narrationHandler(
    {
      method: "POST",
      headers: { origin: "https://www.pathfindr.world", authorization: "Bearer oracle-jwt" },
      body: { voiceId: "leda-v1", cacheKey: step0.audioSource.cacheKey, clipId: step0.clipId, script: step0.narrationScript, alignBeats: false },
    },
    resNoAlign
  );
  assert.equal(resNoAlign.statusCode, 200);
  assert.equal(synthCalls, 1);

  const client = createPersonalGuideClient({
    getAuthToken: async () => "oracle-jwt",
    narrationEndpoint: "/api/heavens-leda-narration",
    guideEndpoint: "/api/heavens-personal-guide",
    fetchImpl: async (url, init) => {
      const mRes = makeMockRes();
      const reqObj = {
        method: init.method || "GET",
        url,
        headers: { origin: "https://www.pathfindr.world", ...Object.fromEntries(Object.entries(init.headers || {}).map(([k, v]) => [k.toLowerCase(), v])) },
        body: init.body,
      };
      if (url.includes("heavens-leda-narration")) await narrationHandler(reqObj, mRes);
      else await personalGuideHandler(reqObj, mRes);
      return { ok: mRes.statusCode >= 200 && mRes.statusCode < 300, status: mRes.statusCode, json: async () => mRes.json() };
    },
  });

  // Aligned request MUST bypass unaligned cache and produce 4 aligned beats (Sun zoom, Gold Diamonds, Blue Rings, Live Beam)
  const alignedRes = await client.requestStepNarration(step0);
  assert.equal(alignedRes.ok, true);
  assert.equal(alignedRes.alignedBeats.length, 4);
  assert.equal(synthCalls, 2);

  // Zero-City-As-Name regression: Detroit passed via birthProfile.label MUST NOT become user's name
  const detroitProfile = {
    dateStr: "1992-07-11",
    timeStr: "09:15:00",
    latDeg: 42.3314,
    lonDeg: -83.0458,
    tzOffsetStr: "-04:00",
    label: "Detroit, Michigan",
    locationName: "DETROIT, MICHIGAN",
    titleLocation: "DETROIT",
    timeUnknown: false,
  };
  const detroitTour = buildPersonalizedChartAndAppTour({
    displayName: "Detroit",
    birthProfile: detroitProfile,
  });
  assert.equal(detroitTour.displayName, "");
  assert.ok(!/Detroit['’]s birth/i.test(detroitTour.lessons[0].steps[0].narrationScript));
  const m1s1 = detroitTour.lessons[0].steps[0];
  // Law 3 honesty: without catalogs, tropical wedge lights Cancer while highlightConstellations stays [] (never equates sign with IAU constellation!)
  assert.ok(m1s1.beats[0].sceneDirective.tropicalWedges.some((w) => w.signName === "Cancer"));
  assert.deepEqual(m1s1.beats[0].stage.highlightConstellations, []);
  assert.equal(m1s1.beats[1].stage.revealStage, 1);
  assert.equal(m1s1.beats[1].stage.natalIgnitePulse, true);
  assert.equal(m1s1.beats[2].stage.forceCyanRings, true);
  assert.equal(m1s1.beats[2].stage.revealStage, 2);
  assert.equal(m1s1.beats[3].stage.revealStage, 3);
  assert.equal(m1s1.beats[3].stage.animateBeams, true);

  // Deliver to Maya's account with duplicate synthesizeSteps [0, 0] -> deduplicated & reuses aligned cache!
  const del = await client.deliverTourToAccount(tour, { synthesizeSteps: [0, 0] });
  assert.equal(del.ok, true);
  assert.equal(del.delivered, true);
  assert.equal(del.audioClips[step0.clipId].cacheHit, true);
  assert.equal(synthCalls, 2);

  // List returns fresh re-signed audioUrl + expiresAt
  const listed = await client.listAccountGuides();
  assert.equal(listed.count, 1);
  assert.ok(listed.guides[0].audio_clips_json[step0.clipId].audioUrl);
  assert.ok(listed.guides[0].audio_clips_json[step0.clipId].expiresAt);

  // Delete via URL query string works cleanly
  const delRes = await client.deleteAccountGuide(del.guideId);
  assert.equal(delRes.ok, true);
  assert.equal(delRes.deleted, true);
  assert.equal((await client.listAccountGuides()).count, 0);

  // Preview key skips FK DB insert and returns clean ephemeral previewMode receipt
  const prevRes = makeMockRes();
  await personalGuideHandler(
    {
      method: "POST",
      headers: { origin: "https://www.pathfindr.world", "x-heavens-preview-key": "owner-preview-secret-key-9999" },
      body: { tour, synthesizeSteps: [0] },
    },
    prevRes
  );
  assert.equal(prevRes.statusCode, 200);
  assert.equal(prevRes.json().previewMode, true);
  assert.equal(prevRes.json().delivered, false);

  // T3-B1 regression: transient STT failure on attempt 1 MUST NOT poison attempt 2!
  const retryStore = createMemoryDeliveryStore({
    enforcePaidEntitlement: true,
    usersByToken: {
      "oracle-jwt": {
        id: "u-maya",
        email: "maya@e.com",
        displayName: "Maya",
        profile: { has_purchased: true, heavens_full_folio: true, heavens_daily_oracle_expires_at: new Date(Date.now() + 864000000).toISOString() },
      },
    },
  });
  let sttAttempt = 0;
  const flakyHandler = createPersonalGuideHandler({
    getStore: () => retryStore,
    synthesizeLedaSpeech: mockSynth,
    transcribeWordTimings: async () => {
      sttAttempt++;
      if (sttAttempt === 1) throw new Error("Transient 503 STT");
      return mockTranscribe();
    },
  });
  const attempt1 = makeMockRes();
  await flakyHandler(
    { method: "POST", headers: { origin: "https://www.pathfindr.world", authorization: "Bearer oracle-jwt" }, body: { tour: structuredClone(tour), synthesizeSteps: [0] } },
    attempt1
  );
  assert.equal(attempt1.statusCode, 422, "Failed STT attempt 1 should be vetoed by Tier 3 QA");
  const attempt2 = makeMockRes();
  await flakyHandler(
    { method: "POST", headers: { origin: "https://www.pathfindr.world", authorization: "Bearer oracle-jwt" }, body: { tour: structuredClone(tour), synthesizeSteps: [0] } },
    attempt2
  );
  assert.equal(attempt2.statusCode, 200, "Retry attempt 2 MUST recover cleanly without 30-day cache poisoning");
  assert.equal(sttAttempt, 2);

  // T3-B2 regression: invalid tour.mode -> 400; oversized narrationScript -> 400
  const badModeTour = structuredClone(tour);
  badModeTour.mode = "bypass_entitlement";
  const resBadMode = makeMockRes();
  await personalGuideHandler(
    { method: "POST", headers: { origin: "https://www.pathfindr.world", authorization: "Bearer oracle-jwt" }, body: { tour: badModeTour, synthesizeSteps: [] } },
    resBadMode
  );
  assert.equal(resBadMode.statusCode, 400);

  const hugeScriptTour = structuredClone(tour);
  hugeScriptTour.lessons[0].steps[0].narrationScript = "A".repeat(2600);
  const resHuge = makeMockRes();
  await personalGuideHandler(
    { method: "POST", headers: { origin: "https://www.pathfindr.world", authorization: "Bearer oracle-jwt" }, body: { tour: hugeScriptTour, synthesizeSteps: [0] } },
    resHuge
  );
  assert.equal(resHuge.statusCode, 400);
});

// ---------------------------------------------------------------------------
// 6. P0-1 Regression: 11/11 Daily Leda & 8/8 Monthly Leda anchorPhrase + 2nd Playback Cache Hit
// ---------------------------------------------------------------------------

function buildSyntheticWordTimings(script, durationSec = 20.0) {
  const tokens = String(script || "").trim().split(/\s+/).filter(Boolean);
  const stepSec = durationSec / Math.max(1, tokens.length);
  return tokens.map((word, idx) => ({
    word,
    startSec: Number((idx * stepSec).toFixed(3)),
    endSec: Number(((idx + 0.85) * stepSec).toFixed(3)),
  }));
}

test("P0-1: 11/11 daily_leda beats & 8/8 monthly_leda beats emit valid anchorPhrase; 2nd playback hits leda_audio_cache with 0 Gemini API calls", async () => {
  const birthProfile = {
    dateStr: "1994-03-14",
    timeStr: "06:45:00",
    tzOffsetStr: "+09:00",
    latDeg: 35.6762,
    lonDeg: 139.6503,
    timeUnknown: false,
  };
  const daily = buildDailyLedaLesson({
    birthProfile,
    nowDateStr: "2026-12-20",
    displayName: "Maya",
  });
  const monthly = buildMonthlyLedaLesson({
    birthProfile,
    nowDateStr: "2026-12-20",
    displayName: "Maya",
  });
  const natal = buildNatalIntroLesson({
    birthProfile,
    nowDateStr: "2026-12-20",
    displayName: "Maya",
  });

  const dailyBeats = daily.steps.flatMap((s) => s.beats);
  const monthlyBeats = monthly.steps.flatMap((s) => s.beats);
  const natalBeats = natal.steps.flatMap((s) => s.beats);
  assert.equal(dailyBeats.length, 11, "daily_leda must have 11 total beats");
  assert.equal(monthlyBeats.length, 8, "monthly_leda must have 8 total beats");
  assert.equal(natalBeats.length, 6, "natal_intro must have 6 total beats");

  for (const [label, lesson] of [["daily_leda", daily], ["monthly_leda", monthly], ["natal_intro", natal]]) {
    for (const step of lesson.steps) {
      let cursor = 0;
      const lower = step.narrationScript.toLowerCase();
      for (let bIdx = 0; bIdx < step.beats.length; bIdx++) {
        const anchor = String(step.beats[bIdx].anchorPhrase || "").trim();
        assert.ok(anchor.length >= 4, `${label} ${step.clipId} beat[${bIdx}] must emit valid anchorPhrase`);
        const pos = lower.indexOf(anchor.toLowerCase(), cursor);
        assert.ok(
          pos >= cursor,
          `${label} ${step.clipId} beat[${bIdx}] anchorPhrase "${anchor}" not found sequentially in script`
        );
        cursor = pos + anchor.length;
      }
    }
  }

  // Full end-to-end 2-playback cache hit proof via /api/heavens-leda-narration
  const store = createMemoryDeliveryStore({
    enforcePaidEntitlement: true,
    usersByToken: {
      "oracle-jwt": {
        id: "u-maya",
        email: "maya@e.com",
        displayName: "Maya",
        profile: {
          has_purchased: true,
          heavens_full_folio: true,
          heavens_daily_oracle_expires_at: new Date(Date.now() + 864000000).toISOString(),
        },
      },
    },
  });

  const wavBuf = makeTestWavBuffer({ durationSec: 20.0, amplitude: 0.24 });
  let ttsCalls = 0;
  let sttCalls = 0;
  let lastScript = "";
  const narrationHandler = createNarrationHandler({
    getStore: () => store,
    synthesizeLedaSpeech: async ({ script }) => {
      ttsCalls++;
      lastScript = script;
      return {
        model: LOCKED_TTS_MODEL,
        voice: LOCKED_VOICE_NAME,
        mimeType: "audio/wav",
        audioBuffer: wavBuf,
        byteLength: wavBuf.length,
        durationSec: 20.0,
        wavMetrics: parseWavMetrics(wavBuf),
      };
    },
    transcribeWordTimings: async () => {
      sttCalls++;
      return {
        text: lastScript,
        wordTimings: buildSyntheticWordTimings(lastScript, 20.0),
      };
    },
  });

  const makeClient = () =>
    createPersonalGuideClient({
      getAuthToken: async () => "oracle-jwt",
      narrationEndpoint: "/api/heavens-leda-narration",
      fetchImpl: async (url, init) => {
        const mRes = makeMockRes();
        await narrationHandler(
          {
            method: init.method || "POST",
            url,
            headers: {
              origin: "https://www.pathfindr.world",
              ...Object.fromEntries(Object.entries(init.headers || {}).map(([k, v]) => [k.toLowerCase(), v])),
            },
            body: init.body,
          },
          mRes
        );
        return { ok: mRes.statusCode >= 200 && mRes.statusCode < 300, status: mRes.statusCode, json: async () => mRes.json() };
      },
    });

  // Playback 1 (cold cache): synthesizes & aligns every daily_leda + monthly_leda step once
  const client1 = makeClient();
  const allSteps = [...daily.steps, ...monthly.steps];
  for (const step of allSteps) {
    const r1 = await client1.requestStepNarration(structuredClone(step));
    assert.equal(r1.ok, true, `${step.clipId} playback 1 failed`);
    assert.equal(r1.cacheHit, false, `${step.clipId} playback 1 should be cold miss`);
    assert.equal(r1.alignedBeats.length, step.beats.length);
    assert.equal(
      r1.alignedBeats.every((b) => b.matched),
      true,
      `${step.clipId} must match 100% of beats`
    );
  }
  assert.equal(ttsCalls, allSteps.length);
  assert.equal(sttCalls, allSteps.length);

  // Playback 2 (brand new client -> empty client memory cache -> MUST hit server leda_audio_cache with 0 Gemini calls!)
  const client2 = makeClient();
  for (const step of allSteps) {
    const r2 = await client2.requestStepNarration(structuredClone(step));
    assert.equal(r2.ok, true, `${step.clipId} playback 2 failed`);
    assert.equal(r2.cacheHit, true, `${step.clipId} playback 2 MUST hit leda_audio_cache`);
    assert.equal(r2.alignedBeats.length, step.beats.length);
  }
  assert.equal(ttsCalls, allSteps.length, "2nd playback must make 0 additional Gemini TTS calls");
  assert.equal(sttCalls, allSteps.length, "2nd playback must make 0 additional Gemini STT calls");
});

// ---------------------------------------------------------------------------
// 7. P0-4 Regression: 1-Step Sync Cap (<45s Budget) & Single-Flight Coalescing
// ---------------------------------------------------------------------------

test("P0-4: Caps sync synthesis to 1 step per request (<45s budget) and coalesces duplicate in-flight keys across both APIs", async () => {
  // Verify <45s worst-case single-step budget
  assert.ok(MAX_STEP_SYNTH_BUDGET_MS < 45000, `MAX_STEP_SYNTH_BUDGET_MS (${MAX_STEP_SYNTH_BUDGET_MS}) must be < 45000`);
  assert.ok(
    DEFAULT_TTS_TIMEOUT_MS + DEFAULT_STT_TIMEOUT_MS < 45000,
    `TTS (${DEFAULT_TTS_TIMEOUT_MS}) + STT (${DEFAULT_STT_TIMEOUT_MS}) must fit inside <45s budget`
  );

  const store = createMemoryDeliveryStore({
    enforcePaidEntitlement: true,
    usersByToken: {
      "oracle-jwt": {
        id: "u-maya",
        email: "maya@e.com",
        displayName: "Maya",
        profile: {
          has_purchased: true,
          heavens_full_folio: true,
          heavens_daily_oracle_expires_at: new Date(Date.now() + 864000000).toISOString(),
        },
      },
    },
  });

  const wavBuf = makeTestWavBuffer({ durationSec: 18.0, amplitude: 0.25 });
  const observedTimeouts = { tts: [], stt: [] };
  let ttsCalls = 0;
  let sttCalls = 0;

  const tour = buildPersonalizedChartAndAppTour({
    displayName: "Maya",
    birthProfile: { dateStr: "1994-03-14", timeStr: "06:45:00", tzOffsetStr: "+09:00", latDeg: 35.6762, lonDeg: 139.6503 },
    nowDateStr: "2026-12-20",
  });
  const step0 = tour.lessons[0].steps[0];

  const slowSynth = async ({ script, timeoutMs }) => {
    ttsCalls++;
    observedTimeouts.tts.push(timeoutMs);
    await new Promise((r) => setTimeout(r, 40));
    return {
      model: LOCKED_TTS_MODEL,
      voice: LOCKED_VOICE_NAME,
      mimeType: "audio/wav",
      audioBuffer: wavBuf,
      byteLength: wavBuf.length,
      durationSec: 18.0,
      wavMetrics: parseWavMetrics(wavBuf),
      _script: script,
    };
  };
  const slowTranscribe = async ({ timeoutMs }) => {
    sttCalls++;
    observedTimeouts.stt.push(timeoutMs);
    await new Promise((r) => setTimeout(r, 25));
    return {
      text: step0.narrationScript,
      wordTimings: buildSyntheticWordTimings(step0.narrationScript, 18.0),
    };
  };

  // A. Single-flight coalescing on /api/heavens-leda-narration: 3 concurrent identical requests -> 1 TTS + 1 STT
  const narrationHandler = createNarrationHandler({
    getStore: () => store,
    synthesizeLedaSpeech: slowSynth,
    transcribeWordTimings: slowTranscribe,
  });

  const reqBody = {
    voiceId: "leda-v1",
    cacheKey: step0.audioSource.cacheKey,
    clipId: step0.clipId,
    script: step0.narrationScript,
    alignBeats: true,
    beatAnchors: step0.beats.map((b, i) => ({ index: i, anchorPhrase: b.anchorPhrase, fallbackAtFrac: b.atFrac })),
  };
  const [nRes1, nRes2, nRes3] = [makeMockRes(), makeMockRes(), makeMockRes()];
  await Promise.all([
    narrationHandler({ method: "POST", headers: { origin: "https://www.pathfindr.world", authorization: "Bearer oracle-jwt" }, body: structuredClone(reqBody) }, nRes1),
    narrationHandler({ method: "POST", headers: { origin: "https://www.pathfindr.world", authorization: "Bearer oracle-jwt" }, body: structuredClone(reqBody) }, nRes2),
    narrationHandler({ method: "POST", headers: { origin: "https://www.pathfindr.world", authorization: "Bearer oracle-jwt" }, body: structuredClone(reqBody) }, nRes3),
  ]);

  assert.equal(nRes1.statusCode, 200);
  assert.equal(nRes2.statusCode, 200);
  assert.equal(nRes3.statusCode, 200);
  assert.equal(ttsCalls, 1, "3 concurrent narration requests must coalesce into 1 Gemini TTS call");
  assert.equal(sttCalls, 1, "3 concurrent narration requests must coalesce into 1 Gemini STT call");
  assert.equal([nRes1.json(), nRes2.json(), nRes3.json()].filter((r) => r.coalesced).length, 2, "2 followers must report coalesced:true");
  assert.ok(observedTimeouts.tts[0] <= DEFAULT_TTS_TIMEOUT_MS, "TTS timeout must stay within budget");
  assert.ok(observedTimeouts.stt[0] <= DEFAULT_STT_TIMEOUT_MS, "STT timeout must stay within budget");

  // B. 1-step sync cap + single-flight coalescing on /api/heavens-personal-guide
  const step1 = tour.lessons[0].steps[1];
  const step1Dur = Math.max(24.0, Number(step1.estSec) || 28.0);
  const step1Wav = makeTestWavBuffer({ durationSec: step1Dur, amplitude: 0.25 });
  let guideTtsCalls = 0;
  let guideSttCalls = 0;
  const guideHandler = createPersonalGuideHandler({
    getStore: () => store,
    synthesizeLedaSpeech: async ({ timeoutMs }) => {
      guideTtsCalls++;
      assert.ok(timeoutMs <= DEFAULT_TTS_TIMEOUT_MS);
      await new Promise((r) => setTimeout(r, 40));
      return {
        model: LOCKED_TTS_MODEL,
        voice: LOCKED_VOICE_NAME,
        mimeType: "audio/wav",
        audioBuffer: step1Wav,
        byteLength: step1Wav.length,
        durationSec: step1Dur,
        wavMetrics: parseWavMetrics(step1Wav),
      };
    },
    transcribeWordTimings: async ({ timeoutMs }) => {
      guideSttCalls++;
      assert.ok(timeoutMs <= DEFAULT_STT_TIMEOUT_MS);
      await new Promise((r) => setTimeout(r, 25));
      return {
        text: step1.narrationScript,
        wordTimings: buildSyntheticWordTimings(step1.narrationScript, step1Dur),
      };
    },
  });

  // Request synthesizeSteps: [1, 2, 3] concurrently from 2 callers -> capped at 1 step ([1]), deferred [2, 3], coalesced into 1 TTS + 1 STT!
  const [gRes1, gRes2] = [makeMockRes(), makeMockRes()];
  await Promise.all([
    guideHandler(
      { method: "POST", headers: { origin: "https://www.pathfindr.world", authorization: "Bearer oracle-jwt" }, body: { tour: structuredClone(tour), synthesizeSteps: [1, 2, 3] } },
      gRes1
    ),
    guideHandler(
      { method: "POST", headers: { origin: "https://www.pathfindr.world", authorization: "Bearer oracle-jwt" }, body: { tour: structuredClone(tour), synthesizeSteps: [1, 2, 3] } },
      gRes2
    ),
  ]);

  assert.equal(gRes1.statusCode, 200);
  assert.equal(gRes2.statusCode, 200);
  assert.equal(Object.keys(gRes1.json().audioClips).length, 1, "Sync synthesis must be strictly capped to 1 step per request");
  assert.deepEqual(gRes1.json().deferredSteps, [2, 3], "Extra requested steps must be returned in deferredSteps");
  assert.equal(guideTtsCalls, 1, "Concurrent duplicate personal-guide step synthesis must coalesce into 1 TTS call");
  assert.equal(guideSttCalls, 1, "Concurrent duplicate personal-guide step synthesis must coalesce into 1 STT call");
});

// ---------------------------------------------------------------------------
// 8. M3 Security: Per-User AI Quota (No Charge on Cache Hits, 429 on Cold Limit, Fail-Closed RPC)
// ---------------------------------------------------------------------------

test("M3 AI Quota: cache hits never consume quota, cold synthesis exceeding quota returns 429 with 0 Gemini calls, and Supabase RPC fails closed", async () => {
  const birthProfile = {
    dateStr: "1994-03-14",
    timeStr: "06:45:00",
    tzOffsetStr: "+09:00",
    latDeg: 35.6762,
    lonDeg: 139.6503,
    timeUnknown: false,
  };
  const tour = buildPersonalizedChartAndAppTour({
    displayName: "Maya",
    birthProfile,
    nowDateStr: "2026-12-20",
  });
  const step1 = tour.lessons[0].steps[1];
  const step2 = tour.lessons[0].steps[2];

  const store = createMemoryDeliveryStore({
    enforcePaidEntitlement: true,
    quotaLimitsByTier: {
      daily_oracle: { dailyLimit: 1, monthlyCapMicrocents: 2500000 },
      full_folio: { dailyLimit: 1, monthlyCapMicrocents: 350000 },
    },
    usersByToken: {
      "oracle-jwt": {
        id: "u-quota-oracle",
        email: "quota-oracle@e.com",
        displayName: "Maya",
        profile: {
          has_purchased: true,
          heavens_full_folio: true,
          heavens_daily_oracle_expires_at: new Date(Date.now() + 864000000).toISOString(),
        },
      },
      "folio-jwt": {
        id: "u-quota-folio",
        email: "quota-folio@e.com",
        displayName: "Maya",
        profile: {
          has_purchased: true,
          heavens_full_folio: true,
          heavens_daily_oracle_expires_at: null,
        },
      },
    },
  });

  const step1Dur = Math.max(24.0, Number(step1.estSec) || 28.0);
  const wavBuf = makeTestWavBuffer({ durationSec: step1Dur, amplitude: 0.25 });
  let ttsCalls = 0;
  let sttCalls = 0;
  let lastScript = "";
  const mockSynth = async ({ script }) => {
    ttsCalls++;
    lastScript = script;
    return {
      model: LOCKED_TTS_MODEL,
      voice: LOCKED_VOICE_NAME,
      mimeType: "audio/wav",
      audioBuffer: wavBuf,
      byteLength: wavBuf.length,
      durationSec: step1Dur,
      wavMetrics: parseWavMetrics(wavBuf),
    };
  };
  const mockTranscribe = async () => {
    sttCalls++;
    return {
      text: lastScript,
      wordTimings: buildSyntheticWordTimings(lastScript, step1Dur),
    };
  };

  const narrationHandler = createNarrationHandler({
    getStore: () => store,
    synthesizeLedaSpeech: mockSynth,
    transcribeWordTimings: mockTranscribe,
  });
  const guideHandler = createPersonalGuideHandler({
    getStore: () => store,
    synthesizeLedaSpeech: mockSynth,
    transcribeWordTimings: mockTranscribe,
  });

  // 1. Cold narration on step1 succeeds and consumes exactly 1 quota unit (hitting dailyLimit=1)
  const coldRes = makeMockRes();
  await narrationHandler(
    {
      method: "POST",
      headers: { origin: "https://www.pathfindr.world", authorization: "Bearer oracle-jwt" },
      body: {
        voiceId: "leda-v1",
        cacheKey: step1.audioSource.cacheKey,
        clipId: step1.clipId,
        script: step1.narrationScript,
        alignBeats: true,
        beatAnchors: step1.beats.map((b, i) => ({ index: i, anchorPhrase: b.anchorPhrase, fallbackAtFrac: b.atFrac })),
      },
    },
    coldRes
  );
  assert.equal(coldRes.statusCode, 200);
  assert.equal(coldRes.json().cacheHit, false);
  assert.equal(ttsCalls, 1);
  assert.equal(sttCalls, 1);
  assert.equal(store._aiUsageLedger.length, 1);

  // 2. Cache hit on step1 (even though dailyLimit=1 is now exhausted!) MUST return 200 with 0 quota & 0 Gemini calls
  const hitNarration = makeMockRes();
  await narrationHandler(
    {
      method: "POST",
      headers: { origin: "https://www.pathfindr.world", authorization: "Bearer oracle-jwt" },
      body: {
        voiceId: "leda-v1",
        cacheKey: step1.audioSource.cacheKey,
        clipId: step1.clipId,
        script: step1.narrationScript,
        alignBeats: true,
        beatAnchors: step1.beats.map((b, i) => ({ index: i, anchorPhrase: b.anchorPhrase, fallbackAtFrac: b.atFrac })),
      },
    },
    hitNarration
  );
  assert.equal(hitNarration.statusCode, 200);
  assert.equal(hitNarration.json().cacheHit, true);
  assert.equal(ttsCalls, 1, "Cache hit on narration API must make 0 Gemini TTS calls");
  assert.equal(sttCalls, 1, "Cache hit on narration API must make 0 Gemini STT calls");
  assert.equal(store._aiUsageLedger.length, 1, "Cache hit on narration API must NOT consume AI quota");

  // 3. Cache hit on /api/heavens-personal-guide for step1 MUST ALSO succeed with 0 quota & 0 Gemini calls
  const hitGuide = makeMockRes();
  await guideHandler(
    {
      method: "POST",
      headers: { origin: "https://www.pathfindr.world", authorization: "Bearer oracle-jwt" },
      body: { tour: structuredClone(tour), synthesizeSteps: [1] },
    },
    hitGuide
  );
  assert.equal(hitGuide.statusCode, 200);
  assert.equal(hitGuide.json().audioClips[step1.clipId].cacheHit, true);
  assert.equal(ttsCalls, 1, "Cache hit on personal-guide API must make 0 Gemini TTS calls");
  assert.equal(sttCalls, 1, "Cache hit on personal-guide API must make 0 Gemini STT calls");
  assert.equal(store._aiUsageLedger.length, 1, "Cache hit on personal-guide API must NOT consume AI quota");

  // 4. Cold synthesis on step2 exceeding daily quota on /api/heavens-leda-narration -> HTTP 429 QUOTA_EXCEEDED, 0 Gemini calls
  const overQuotaNarration = makeMockRes();
  await narrationHandler(
    {
      method: "POST",
      headers: { origin: "https://www.pathfindr.world", authorization: "Bearer oracle-jwt" },
      body: {
        voiceId: "leda-v1",
        cacheKey: step2.audioSource.cacheKey,
        clipId: step2.clipId,
        script: step2.narrationScript,
        alignBeats: true,
        beatAnchors: step2.beats.map((b, i) => ({ index: i, anchorPhrase: b.anchorPhrase, fallbackAtFrac: b.atFrac })),
      },
    },
    overQuotaNarration
  );
  assert.equal(overQuotaNarration.statusCode, 429);
  assert.equal(overQuotaNarration.json().error, "QUOTA_EXCEEDED");
  assert.equal(overQuotaNarration.json().code, "QUOTA_EXCEEDED");
  assert.equal(ttsCalls, 1, "Quota-exceeded narration request must trigger 0 Gemini TTS calls");
  assert.equal(sttCalls, 1, "Quota-exceeded narration request must trigger 0 Gemini STT calls");

  // 5. Cold synthesis on step2 exceeding daily quota on /api/heavens-personal-guide -> HTTP 429 QUOTA_EXCEEDED, 0 Gemini calls
  const overQuotaGuide = makeMockRes();
  await guideHandler(
    {
      method: "POST",
      headers: { origin: "https://www.pathfindr.world", authorization: "Bearer oracle-jwt" },
      body: { tour: structuredClone(tour), synthesizeSteps: [2] },
    },
    overQuotaGuide
  );
  assert.equal(overQuotaGuide.statusCode, 429);
  assert.equal(overQuotaGuide.json().error, "QUOTA_EXCEEDED");
  assert.equal(overQuotaGuide.json().code, "QUOTA_EXCEEDED");
  assert.equal(ttsCalls, 1, "Quota-exceeded personal-guide request must trigger 0 Gemini TTS calls");
  assert.equal(sttCalls, 1, "Quota-exceeded personal-guide request must trigger 0 Gemini STT calls");

  // 6. Monthly spend cap exceeded -> HTTP 429 QUOTA_EXCEEDED, 0 Gemini calls
  const capStore = createMemoryDeliveryStore({
    enforcePaidEntitlement: true,
    quotaLimitsByTier: {
      daily_oracle: { dailyLimit: 15, monthlyCapMicrocents: 5000 },
    },
    usersByToken: {
      "cap-jwt": {
        id: "u-monthly-cap",
        email: "cap@e.com",
        profile: {
          has_purchased: true,
          heavens_full_folio: true,
          heavens_daily_oracle_expires_at: new Date(Date.now() + 864000000).toISOString(),
        },
      },
    },
  });
  let capTts = 0;
  const capHandler = createNarrationHandler({
    getStore: () => capStore,
    synthesizeLedaSpeech: async () => { capTts++; return mockSynth({ script: step2.narrationScript }); },
    transcribeWordTimings: mockTranscribe,
  });
  const capRes = makeMockRes();
  await capHandler(
    {
      method: "POST",
      headers: { origin: "https://www.pathfindr.world", authorization: "Bearer cap-jwt" },
      body: {
        voiceId: "leda-v1",
        cacheKey: step2.audioSource.cacheKey,
        clipId: step2.clipId,
        script: step2.narrationScript,
        alignBeats: true,
      },
    },
    capRes
  );
  assert.equal(capRes.statusCode, 429);
  assert.equal(capRes.json().error, "QUOTA_EXCEEDED");
  assert.equal(capRes.json().code, "QUOTA_EXCEEDED");
  assert.equal(capRes.json().reason, "monthly_spend_cap_exceeded");
  assert.equal(capTts, 0, "Monthly spend cap breach must trigger 0 Gemini TTS calls");

  // 7. Supabase store calls exact `consume_heavens_ai_allowance` RPC signature & fails CLOSED (503) on RPC error/missing
  const rpcCalls = [];
  const supaStoreOk = createSupabaseDeliveryStore({
    db: {
      rpc: async (fnName, params) => {
        rpcCalls.push({ fnName, params });
        return {
          data: {
            allowed: true,
            day_used: 1,
            daily_limit: params.p_daily_limit,
            month_cost_microcents: params.p_cost_microcents,
            monthly_cap_microcents: params.p_monthly_cap_microcents,
          },
          error: null,
        };
      },
    },
  });
  await supaStoreOk.consumeAiAllowance({
    authCtx: {
      isPreviewKey: false,
      user: { id: "11111111-1111-4111-8111-111111111111" },
      entitlement: { tier: "full_folio", hasFullFolio: true, hasDailyOracle: false },
    },
    endpoint: "heavens-leda-narration",
    mode: "natal_intro",
    units: 1,
    costMicrocents: 10000,
  });
  assert.equal(rpcCalls.length, 1);
  assert.equal(rpcCalls[0].fnName, "consume_heavens_ai_allowance");
  assert.deepEqual(rpcCalls[0].params, {
    p_user_id: "11111111-1111-4111-8111-111111111111",
    p_endpoint: "heavens-leda-narration",
    p_mode: "natal_intro",
    p_units: 1,
    p_cost_microcents: 10000,
    p_daily_limit: DEFAULT_AI_QUOTA_BY_TIER.full_folio.dailyLimit,
    p_monthly_cap_microcents: DEFAULT_AI_QUOTA_BY_TIER.full_folio.monthlyCapMicrocents,
  });

  const supaStoreRpcErr = createSupabaseDeliveryStore({
    db: {
      rpc: async () => ({ data: null, error: { message: "function consume_heavens_ai_allowance does not exist" } }),
    },
  });
  await assert.rejects(
    () =>
      supaStoreRpcErr.consumeAiAllowance({
        authCtx: {
          isPreviewKey: false,
          user: { id: "11111111-1111-4111-8111-111111111111" },
          entitlement: { tier: "daily_oracle", hasFullFolio: true, hasDailyOracle: true },
        },
        endpoint: "heavens-leda-narration",
        mode: "daily_leda",
      }),
    (err) => err.status === 503 && err.code === "AI_QUOTA_UNAVAILABLE"
  );
});

// ---------------------------------------------------------------------------
// 9. M3 Security: Close `cacheKey` Tier-Escalation Bypass for `full_folio`
// ---------------------------------------------------------------------------

test("M3 Tier Escalation: full_folio user attempting polish:true or daily/monthly smuggling under natal_intro is rejected with 403 and 0 Gemini calls", async () => {
  const birthProfile = {
    dateStr: "1994-03-14",
    timeStr: "06:45:00",
    tzOffsetStr: "+09:00",
    latDeg: 35.6762,
    lonDeg: 139.6503,
    timeUnknown: false,
  };
  const natalLesson = buildNatalIntroLesson({ displayName: "Maya", birthProfile, nowDateStr: "2026-12-20" });
  const dailyLesson = buildDailyLedaLesson({ displayName: "Maya", birthProfile, nowDateStr: "2026-12-20" });
  const monthlyLesson = buildMonthlyLedaLesson({ displayName: "Maya", birthProfile, nowDateStr: "2026-12-20" });
  const natalStep = natalLesson.steps[0];
  const dailyStep = dailyLesson.steps[1];
  const monthlyStep = monthlyLesson.steps[0];

  const store = createMemoryDeliveryStore({
    enforcePaidEntitlement: true,
    usersByToken: {
      "folio-jwt": {
        id: "u-folio-only",
        email: "folio@e.com",
        displayName: "Maya",
        profile: {
          has_purchased: true,
          heavens_full_folio: true,
          heavens_daily_oracle_expires_at: null,
        },
      },
    },
  });

  const wavBuf = makeTestWavBuffer({ durationSec: 16.0, amplitude: 0.24 });
  let ttsCalls = 0;
  let sttCalls = 0;
  let polishCalls = 0;
  let lastScript = "";

  const narrationHandler = createNarrationHandler({
    getStore: () => store,
    polishPersonalizedScript: async ({ script }) => {
      polishCalls++;
      return { polished: true, script };
    },
    synthesizeLedaSpeech: async ({ script }) => {
      ttsCalls++;
      lastScript = script;
      return {
        model: LOCKED_TTS_MODEL,
        voice: LOCKED_VOICE_NAME,
        mimeType: "audio/wav",
        audioBuffer: wavBuf,
        byteLength: wavBuf.length,
        durationSec: 16.0,
        wavMetrics: parseWavMetrics(wavBuf),
      };
    },
    transcribeWordTimings: async () => {
      sttCalls++;
      return {
        text: lastScript,
        wordTimings: buildSyntheticWordTimings(lastScript, 16.0),
      };
    },
  });

  const postAsFolio = async (body) => {
    const res = makeMockRes();
    await narrationHandler(
      {
        method: "POST",
        headers: { origin: "https://www.pathfindr.world", authorization: "Bearer folio-jwt" },
        body,
      },
      res
    );
    return res;
  };

  // Attack 1: full_folio sends valid natal_intro cacheKey with polish: true -> 403
  const rPolish = await postAsFolio({
    voiceId: "leda-v1",
    cacheKey: natalStep.audioSource.cacheKey,
    clipId: natalStep.clipId,
    script: natalStep.narrationScript,
    polish: true,
  });
  assert.equal(rPolish.statusCode, 403, "full_folio must be rejected with 403 when requesting polish:true");
  assert.equal(rPolish.json().code, "POLISH_TIER_REQUIRED");

  // Attack 2: full_folio sends natal_intro cacheKey with mismatched explicit mode="daily_leda" -> 403
  const rModeMismatch = await postAsFolio({
    voiceId: "leda-v1",
    mode: "daily_leda",
    cacheKey: natalStep.audioSource.cacheKey,
    clipId: natalStep.clipId,
    script: natalStep.narrationScript,
  });
  assert.equal(rModeMismatch.statusCode, 403, "Mismatched explicit mode vs cacheKey must be rejected with 403");
  assert.equal(rModeMismatch.json().code, "TIER_ESCALATION_BLOCKED");

  // Attack 3: full_folio spoofs clipId ("daily_leda_1") inside a natal_intro cacheKey -> 403
  const spoofedKey = natalStep.audioSource.cacheKey.replace(/:natal_intro_1$/, ":daily_leda_1");
  const rSpoofClip = await postAsFolio({
    voiceId: "leda-v1",
    cacheKey: spoofedKey,
    clipId: "daily_leda_1",
    script: natalStep.narrationScript,
  });
  assert.equal(rSpoofClip.statusCode, 403, "Spoofed daily_leda clipId under natal_intro mode must be rejected with 403");
  assert.equal(rSpoofClip.json().code, "TIER_ESCALATION_BLOCKED");

  // Attack 4: full_folio sends mismatched body.clipId vs cacheKey clip segment -> 403
  const rClipMismatch = await postAsFolio({
    voiceId: "leda-v1",
    cacheKey: natalStep.audioSource.cacheKey,
    clipId: "daily_leda_2",
    script: natalStep.narrationScript,
  });
  assert.equal(rClipMismatch.statusCode, 403, "Mismatched body.clipId vs cacheKey clip segment must be rejected with 403");

  // Attack 5: full_folio smuggles an actual Daily Leda brief script under a valid natal_intro key -> 403
  const rDailySmuggle = await postAsFolio({
    voiceId: "leda-v1",
    cacheKey: natalStep.audioSource.cacheKey,
    clipId: natalStep.clipId,
    script: dailyStep.narrationScript,
  });
  assert.equal(rDailySmuggle.statusCode, 403, "Daily Leda script smuggled under natal_intro cacheKey must be rejected with 403");
  assert.equal(rDailySmuggle.json().code, "TIER_ESCALATION_BLOCKED");

  // Attack 6: full_folio smuggles an actual Monthly Leda brief script under a valid natal_intro key -> 403
  const rMonthlySmuggle = await postAsFolio({
    voiceId: "leda-v1",
    cacheKey: natalStep.audioSource.cacheKey,
    clipId: natalStep.clipId,
    script: monthlyStep.narrationScript,
  });
  assert.equal(rMonthlySmuggle.statusCode, 403, "Monthly Leda script smuggled under natal_intro cacheKey must be rejected with 403");
  assert.equal(rMonthlySmuggle.json().code, "TIER_ESCALATION_BLOCKED");

  // Attack 7: full_folio attempts arbitrary oversized script under natal_intro (>900 chars) -> 403
  const rOversized = await postAsFolio({
    voiceId: "leda-v1",
    cacheKey: natalStep.audioSource.cacheKey,
    clipId: natalStep.clipId,
    script: `${natalStep.narrationScript} ${"Extra arbitrary prompt text. ".repeat(40)}`,
  });
  assert.equal(rOversized.statusCode, 403, "Oversized arbitrary script under natal_intro must be rejected with 403");

  // Zero Gemini calls & zero quota ledger writes across ALL 7 rejected attacks!
  assert.equal(polishCalls, 0);
  assert.equal(ttsCalls, 0);
  assert.equal(sttCalls, 0);
  assert.equal(store._aiUsageLedger.length, 0);

  // Legitimate full_folio request for authentic natal_intro succeeds (200) under full_folio tier quota
  const rLegit = await postAsFolio({
    voiceId: "leda-v1",
    mode: "natal_intro",
    cacheKey: natalStep.audioSource.cacheKey,
    clipId: natalStep.clipId,
    script: natalStep.narrationScript,
    alignBeats: true,
    beatAnchors: natalStep.beats.map((b, i) => ({ index: i, anchorPhrase: b.anchorPhrase, fallbackAtFrac: b.atFrac })),
  });
  assert.equal(rLegit.statusCode, 200);
  assert.equal(rLegit.json().ok, true);
  assert.equal(ttsCalls, 1);
  assert.equal(sttCalls, 1);
  assert.equal(store._aiUsageLedger.length, 1);
  assert.equal(store._aiUsageLedger[0].tier, "full_folio");
  assert.equal(store._aiUsageLedger[0].dailyLimit, DEFAULT_AI_QUOTA_BY_TIER.full_folio.dailyLimit);
  assert.equal(store._aiUsageLedger[0].monthlyCapMicrocents, DEFAULT_AI_QUOTA_BY_TIER.full_folio.monthlyCapMicrocents);
});

// ---------------------------------------------------------------------------
// 9. Track 3 QA Bypass Closures: 10-Planet Fact-Lock, Zero-PII Transit Audits,
//    Missing-chartFacts Polish Skip, Non-IAU VETO, Today/Birth Sky Check
// ---------------------------------------------------------------------------

test("Track 3 QA Gates: closes polish bypass without chartFacts, audits all 10 planets + houses + retrogrades + Zero-PII transits, and VETOs non-IAU constellations", async () => {
  const birthProfile = {
    dateStr: "1994-03-14",
    timeStr: "06:45:00",
    tzOffsetStr: "+09:00",
    latDeg: 35.6762,
    lonDeg: 139.6503,
    timeUnknown: false,
  };
  const tour = buildPersonalizedChartAndAppTour({
    displayName: "Maya Sato",
    birthProfile,
    nowDateStr: "2026-12-17",
  });

  // 1. All 10 natal bodies + liveSky + verifiedDates.transitSign/transitDeg present on chartFacts
  for (const body of ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"]) {
    assert.ok(tour.chartFacts.natalBodies?.[body]?.sign, `Missing natalBodies.${body}.sign`);
    assert.ok(tour.chartFacts.liveSky?.[body]?.sign, `Missing liveSky.${body}.sign`);
  }
  assert.ok(tour.chartFacts.verifiedDates.length >= 5);
  for (const vd of tour.chartFacts.verifiedDates) {
    assert.ok(typeof vd.transitSign === "string" && vd.transitSign.length > 0, `verifiedDates missing transitSign for ${vd.transitPlanet}`);
  }

  // 2. validateScriptAgainstChartFacts catches outer planet sign swap (Pluto), wrong House, & false retrograde
  const wrongPluto = validateScriptAgainstChartFacts(
    `Maya Sato, your natal Pluto in Leo guides deep transformation.`,
    { original: "", chartFacts: tour.chartFacts, factTokens: [], checkLengthDrift: false }
  );
  assert.equal(wrongPluto.ok, false);
  assert.match(wrongPluto.reason, /body_sign_mismatch_reverted:Pluto/);

  const wrongHouseNum = ((tour.chartFacts.sunHouse || 1) % 12) + 1;
  const wrongHouse = validateScriptAgainstChartFacts(
    `Your Sun sits in House ${wrongHouseNum}.`,
    { original: "", chartFacts: tour.chartFacts, factTokens: [], checkLengthDrift: false }
  );
  assert.equal(wrongHouse.ok, false);
  assert.match(wrongHouse.reason, /body_house_mismatch_reverted:Sun/);

  const nonRxPlanet = ["Mercury", "Venus", "Mars", "Jupiter", "Saturn"].find(
    (p) => !(tour.chartFacts.natalRetrogrades || []).includes(p)
  );
  if (nonRxPlanet) {
    const falseRx = validateScriptAgainstChartFacts(
      `Your natal ${nonRxPlanet} is retrograde in your chart.`,
      { original: "", chartFacts: tour.chartFacts, factTokens: [], checkLengthDrift: false }
    );
    assert.equal(falseRx.ok, false);
    assert.match(falseRx.reason, new RegExp(`retrograde_mismatch_reverted:natal:${nonRxPlanet}`));
  }

  // 3. Non-IAU constellation ("Scorpio" / "Capricorn") in stage.highlightConstellations is a blocking VETO
  const nonIauTour = structuredClone(tour);
  nonIauTour.lessons[0].steps[0].beats[0].stage.highlightConstellations = ["Scorpio"];
  const qaNonIau = runFourLevelGuideQA(nonIauTour);
  assert.equal(qaNonIau.verdict, "VETO");
  assert.ok(qaNonIau.tiers[3].defects.some((d) => /Law 3 VETO.*Scorpio/i.test(d)));

  // 4. "Today ... Birth Sky" copy (b811e27) passes Tier 4 without false VETO
  const todayTour = structuredClone(tour);
  for (const l of todayTour.lessons) {
    for (const s of l.steps) {
      s.narrationScript = s.narrationScript.replace(/\bTonight\b/g, "Today");
    }
  }
  const qaToday = runFourLevelGuideQA(todayTour);
  assert.equal(qaToday.verdict, "PASS", `Today/Birth Sky copy must PASS QA: ${JSON.stringify(qaToday.tiers.map((t) => t.defects))}`);

  // 5. /api/heavens-leda-narration skips AI polish when chartFacts is omitted on astrological script
  let polishCalls = 0;
  const store = createMemoryDeliveryStore({
    enforcePaidEntitlement: true,
    usersByToken: {
      "oracle-jwt": {
        id: "u-oracle",
        email: "oracle@example.com",
        displayName: "Maya",
        profile: {
          has_purchased: true,
          heavens_full_folio: true,
          heavens_daily_oracle_expires_at: new Date(Date.now() + 864000000).toISOString(),
        },
      },
    },
  });
  const wavBuf = makeTestWavBuffer({ durationSec: 12.0 });
  const narrationHandler = createNarrationHandler({
    getStore: () => store,
    apiKey: "test-key",
    allowPolish: true,
    polishPersonalizedScript: async ({ script }) => {
      polishCalls++;
      return { polished: true, script: `${script} (forged Aquarius Sun)` };
    },
    synthesizeLedaSpeech: async () => ({
      audioBuffer: wavBuf,
      mimeType: "audio/wav",
      durationSec: 12.0,
    }),
    transcribeWordTimings: async () => ({ wordTimings: [], durationSec: 12.0 }),
  });

  const daily = buildDailyLedaLesson({ birthProfile, nowDateStr: "2026-12-17", displayName: "Maya" });
  const step0 = daily.steps[0];
  const resNoFacts = makeMockRes();
  await narrationHandler(
    {
      method: "POST",
      headers: { authorization: "Bearer oracle-jwt" },
      body: {
        voiceId: "leda-v1",
        mode: "daily_leda",
        cacheKey: step0.audioSource.cacheKey,
        clipId: step0.clipId,
        script: step0.narrationScript,
        polish: true,
        alignBeats: false,
      },
    },
    resNoFacts
  );
  assert.equal(resNoFacts.statusCode, 200);
  assert.equal(polishCalls, 0, "Missing chartFacts MUST skip AI polish and make 0 polish calls");
  assert.equal(resNoFacts.json().polished, false);
  assert.equal(resNoFacts.json().finalScript, step0.narrationScript);

  // 6. Zero-PII verifyChartFactsAstronomically (NO birthDate) rejects forged & missing transitSign + forged liveSky!
  const zeroPiiValid = await verifyChartFactsAstronomically(tour.chartFacts);
  assert.equal(zeroPiiValid.valid, true, `Valid Zero-PII chartFacts must pass: ${zeroPiiValid.errors.join("; ")}`);

  const zeroPiiMissingSign = await verifyChartFactsAstronomically({
    sunSign: "Pisces",
    moonSign: "Aries",
    verifiedDates: [{ isoDate: "2026-12-20", transitPlanet: "Saturn" }],
  });
  assert.equal(zeroPiiMissingSign.valid, false, "Missing transitSign must fail closed");
  assert.ok(zeroPiiMissingSign.errors.some((e) => /missing transitSign/i.test(e)));

  const zeroPiiForgedTransit = await verifyChartFactsAstronomically({
    sunSign: "Pisces",
    moonSign: "Aries",
    verifiedDates: [{ isoDate: "2026-12-20", transitPlanet: "Saturn", transitSign: "Scorpio" }],
  });
  assert.equal(zeroPiiForgedTransit.valid, false, "Forged Saturn sign on 2026-12-20 (actually Aries) must fail closed");

  const zeroPiiForgedLiveSky = await verifyChartFactsAstronomically({
    dateStr: "2026-12-20",
    liveSky: { Pluto: { sign: "Leo" } },
  });
  assert.equal(zeroPiiForgedLiveSky.valid, false, "Forged liveSky Pluto in Leo on 2026-12-20 (actually Aquarius) must fail closed");
});

// ---------------------------------------------------------------------------
// 10. Red-Team QA #3 Adversarial Regression Proofs (Blockers 1, 3, 4, 5)
// ---------------------------------------------------------------------------

test("Red-Team QA #3 Blocker 1: Tier 1 PII VETO blocks recent birthdates (2025-05-10), same-year birth phrases, and prior-year ISO dates", () => {
  const tour = buildPersonalizedChartAndAppTour({
    displayName: "Maya Sato",
    birthProfile: {
      dateStr: "1994-03-14",
      timeStr: "06:45:00",
      tzOffsetStr: "+09:00",
      latDeg: 35.6762,
      lonDeg: 139.6503,
      timeUnknown: false,
    },
    nowDateStr: "2026-12-17",
  });
  assert.equal(runFourLevelGuideQA(tour).verdict, "PASS", "Baseline clean tour must PASS");

  const piiAttackLines = [
    "Born on 2025-05-10 under clear skies.",
    "Born on 2026-05-10 under clear skies.",
    "Your birthday 2025 shines bright.",
    "Her birthdate is May 10, 2026.",
    "On December 17, 2026 we recall 2025-05-10 in the sky.",
  ];
  for (const line of piiAttackLines) {
    const poisoned = structuredClone(tour);
    poisoned.lessons[0].steps[0].narrationScript += ` ${line}`;
    const qa = runFourLevelGuideQA(poisoned);
    assert.equal(qa.verdict, "VETO", `PII leak "${line}" MUST trigger Tier 1 VETO`);
    assert.equal(qa.tiers[0].pass, false, `Tier 1 must fail for "${line}"`);
    assert.ok(
      qa.tiers[0].defects.some((d) => /Zero-DB-PII/i.test(d)),
      `Tier 1 defect must report Zero-DB-PII for "${line}", got: ${JSON.stringify(qa.tiers[0].defects)}`
    );
  }
});

test("Red-Team QA #3 Blocker 3: Explicit natal prefixes + temporal cues and live temporal cues have zero blind spots in both validateScriptAgainstChartFacts & runFourLevelGuideQA", () => {
  // Rowan's natal Mars is in Scorpio (1992-10-14); live Mars on 2026-12-17 is in Virgo (neither is Pisces!)
  const birthProfile = {
    dateStr: "1992-10-14",
    timeStr: "07:30:00",
    tzOffsetStr: "-04:00",
    latDeg: 40.7128,
    lonDeg: -74.006,
    timeUnknown: false,
  };
  const tour = buildPersonalizedChartAndAppTour({
    displayName: "Rowan",
    birthProfile,
    nowDateStr: "2026-12-17",
  });
  assert.notEqual(tour.chartFacts.natalBodies.Mars.sign, "Pisces", "Test precondition: natal Mars must not be Pisces");
  assert.notEqual(tour.chartFacts.liveSky.Mars.sign, "Pisces", "Test precondition: live Mars must not be Pisces");

  // 1. Explicit natal prefixes WITH "today" MUST NOT be skipped by extractNatalBodySignClaims!
  for (const attack of [
    "Your natal Mars in Pisces today.",
    "Your chart carries Mars in Pisces today.",
  ]) {
    const natClaims = extractNatalBodySignClaims(attack);
    assert.ok(
      natClaims.some((c) => c.body === "Mars" && c.sign === "Pisces"),
      `extractNatalBodySignClaims must capture "${attack}"`
    );

    const val = validateScriptAgainstChartFacts(attack, {
      original: "",
      chartFacts: tour.chartFacts,
      factTokens: [],
      checkLengthDrift: false,
    });
    assert.equal(val.ok, false, `validateScriptAgainstChartFacts must block "${attack}"`);
    assert.match(val.reason, /body_sign_mismatch_reverted:Mars:Pisces/);

    const poisonedTour = structuredClone(tour);
    poisonedTour.lessons[0].steps[0].narrationScript += ` ${attack}`;
    const qa = runFourLevelGuideQA(poisonedTour);
    assert.equal(qa.verdict, "VETO", `runFourLevelGuideQA must VETO "${attack}"`);
    assert.equal(qa.tiers[1].pass, false, `Tier 2 must fail for "${attack}"`);
  }

  // 2. Temporal cue WITHOUT explicit natal prefix ("Mars in Pisces today.") MUST be captured by extractLiveBodySignClaims
  //    and verified against chartFacts.liveSky in BOTH validateScriptAgainstChartFacts and runFourLevelGuideQA!
  const liveTemporalAttack = "Mars in Pisces today.";
  const liveClaims = extractLiveBodySignClaims(liveTemporalAttack);
  assert.ok(
    liveClaims.some((c) => c.body === "Mars" && c.sign === "Pisces"),
    `extractLiveBodySignClaims must capture "${liveTemporalAttack}"`
  );

  const liveVal = validateScriptAgainstChartFacts(liveTemporalAttack, {
    original: "",
    chartFacts: tour.chartFacts,
    factTokens: [],
    checkLengthDrift: false,
  });
  assert.equal(liveVal.ok, false, `validateScriptAgainstChartFacts must block live mismatch "${liveTemporalAttack}"`);
  assert.match(liveVal.reason, /live_body_sign_mismatch_reverted:Mars:Pisces/);

  const poisonedLiveTour = structuredClone(tour);
  poisonedLiveTour.lessons[0].steps[0].narrationScript += ` ${liveTemporalAttack}`;
  const liveQa = runFourLevelGuideQA(poisonedLiveTour);
  assert.equal(liveQa.verdict, "VETO", `runFourLevelGuideQA must VETO live mismatch "${liveTemporalAttack}"`);
  assert.equal(liveQa.tiers[1].pass, false, `Tier 2 must fail for live mismatch "${liveTemporalAttack}"`);
});

test("Red-Team QA #3 Blocker 4: buildLessonChartFacts includes dateStr + observationIso; /api/heavens-personal-guide falls back to tour.dateStr and fails closed (422) on missing date or forged liveSky", async () => {
  const birthProfile = {
    dateStr: "1994-03-14",
    timeStr: "06:45:00",
    tzOffsetStr: "+09:00",
    latDeg: 35.6762,
    lonDeg: 139.6503,
    timeUnknown: false,
  };

  // 1. Daily, Monthly, and Natal lessons all emit chartFacts.dateStr + chartFacts.observationIso
  const daily = buildDailyLedaLesson({ birthProfile, nowDateStr: "2026-12-20", displayName: "Maya" });
  const monthly = buildMonthlyLedaLesson({ birthProfile, nowDateStr: "2026-12-20", displayName: "Maya" });
  const natal = buildNatalIntroLesson({ birthProfile, nowDateStr: "2026-12-20", displayName: "Maya" });
  for (const [label, lesson] of [["daily", daily], ["monthly", monthly], ["natal", natal]]) {
    assert.equal(lesson.chartFacts.dateStr, "2026-12-20", `${label}.chartFacts.dateStr must match nowDateStr`);
    assert.match(
      String(lesson.chartFacts.observationIso || ""),
      /^2026-12-20T\d{2}:\d{2}:\d{2}Z$/,
      `${label}.chartFacts.observationIso must be a valid ISO UTC timestamp`
    );
  }

  // 2. Direct verifyChartFactsAstronomically fails closed with LIVE_SKY_MISSING_DATE when no date is supplied anywhere
  const missingDateCheck = await verifyChartFactsAstronomically({
    sunSign: "Pisces",
    moonSign: "Aries",
    liveSky: { Sun: { sign: "Gemini" } },
  });
  assert.equal(missingDateCheck.valid, false);
  assert.equal(missingDateCheck.reason, "LIVE_SKY_MISSING_DATE");

  // 3. Direct verifyChartFactsAstronomically falls back to tourDateStr and catches forged liveSky Sun in Gemini on 2026-12-20
  const fallbackDateCheck = await verifyChartFactsAstronomically(
    {
      sunSign: "Pisces",
      moonSign: "Aries",
      liveSky: { Sun: { sign: "Gemini" } },
    },
    null,
    "2026-12-20"
  );
  assert.equal(fallbackDateCheck.valid, false);
  assert.ok(fallbackDateCheck.errors.some((e) => /liveSky\.Sun\.sign.*Gemini/i.test(e)));

  // 4. Full HTTP POST to /api/heavens-personal-guide: Zero-PII tour with tour.dateStr="2026-12-20",
  //    chartFacts.dateStr omitted, and forged chartFacts.liveSky.Sun.sign="Gemini" -> HTTP 422!
  const tour = buildPersonalizedChartAndAppTour({
    displayName: "Maya",
    birthProfile,
    nowDateStr: "2026-12-20",
  });
  const forgedTour = structuredClone(tour);
  forgedTour.dateStr = "2026-12-20";
  delete forgedTour.chartFacts.dateStr;
  delete forgedTour.chartFacts.observationIso;
  forgedTour.chartFacts.liveSky.Sun = { sign: "Gemini", deg: "10°", isRetrograde: false };

  const store = createMemoryDeliveryStore({ previewKey: "owner-preview-secret" });
  const handler = createPersonalGuideHandler({ getStore: () => store });
  const resForged = makeMockRes();
  await handler(
    {
      method: "POST",
      headers: { "x-heavens-preview-key": "owner-preview-secret" },
      body: { tour: forgedTour, synthesizeSteps: [] },
    },
    resForged
  );
  assert.equal(resForged.statusCode, 422, `Forged Zero-PII liveSky with tour.dateStr fallback must return HTTP 422, got ${resForged.statusCode}`);
  assert.equal(resForged.json().code, "CHART_FACTS_EPHEMERIS_MISMATCH");

  // 5. Full HTTP POST with Zero-PII tour where BOTH tour.dateStr AND chartFacts.dateStr are omitted -> HTTP 422 LIVE_SKY_MISSING_DATE!
  const noDateTour = structuredClone(forgedTour);
  delete noDateTour.dateStr;
  const resNoDate = makeMockRes();
  await handler(
    {
      method: "POST",
      headers: { "x-heavens-preview-key": "owner-preview-secret" },
      body: { tour: noDateTour, synthesizeSteps: [] },
    },
    resNoDate
  );
  assert.equal(resNoDate.statusCode, 422, "liveSky without any valid ISO date must fail closed with HTTP 422");
  assert.equal(resNoDate.json().reason, "LIVE_SKY_MISSING_DATE");
});

test("Red-Team QA #3 Blocker 5: stub chartFacts ({ displayName: 'Maya' }) skips AI polish completely and NEVER ships hallucinated 'Aries Sun'", async () => {
  // 1. Unit contract on hasVerifiableChartFacts
  assert.equal(hasVerifiableChartFacts(null), false);
  assert.equal(hasVerifiableChartFacts({}), false);
  assert.equal(hasVerifiableChartFacts({ displayName: "Maya" }), false);
  assert.equal(hasVerifiableChartFacts({ sunSign: "NotASign" }), false);
  assert.equal(hasVerifiableChartFacts({ sunSign: "Libra" }), true);
  assert.equal(hasVerifiableChartFacts({ moonSign: "Scorpio" }), true);
  assert.equal(hasVerifiableChartFacts({ natalBodies: { Sun: { sign: "Libra" } } }), true);
  assert.equal(hasVerifiableChartFacts({ liveSky: { Mars: { sign: "Virgo" } } }), true);

  // 2. Defense-in-depth: validateScriptAgainstChartFacts rejects hallucinated "Aries Sun" even on stub chartFacts
  const rawScript = "Your Libra Sun glows in House 1 today.";
  const hallucinatedScript = "Your Aries Sun glows in House 1 today.";
  const directCheck = validateScriptAgainstChartFacts(hallucinatedScript, {
    original: rawScript,
    chartFacts: { displayName: "Maya" },
    checkLengthDrift: true,
  });
  assert.equal(directCheck.ok, false);
  assert.match(directCheck.reason, /unverified_body_sign_drift_reverted:Sun:Aries/);

  // 3. Full HTTP POST to /api/heavens-leda-narration WITH owner preview key (so allowPolish === true!)
  //    and stub chartFacts { displayName: "Maya" } -> polishFn MUST NOT BE CALLED (0 calls), finalScript stays "Libra Sun"!
  let polishCalls = 0;
  const store = createMemoryDeliveryStore({ previewKey: "owner-preview-secret" });
  const wavBuf = makeTestWavBuffer({ durationSec: 10.0 });
  const narrationHandler = createNarrationHandler({
    getStore: () => store,
    apiKey: "test-key",
    polishPersonalizedScript: async () => {
      polishCalls++;
      return { polished: true, script: hallucinatedScript };
    },
    synthesizeLedaSpeech: async () => ({
      audioBuffer: wavBuf,
      mimeType: "audio/wav",
      durationSec: 10.0,
    }),
    transcribeWordTimings: async () => ({ wordTimings: [], durationSec: 10.0 }),
  });

  const resStub = makeMockRes();
  await narrationHandler(
    {
      method: "POST",
      headers: { "x-heavens-preview-key": "owner-preview-secret" },
      body: {
        voiceId: "leda-v1",
        mode: "daily_leda",
        cacheKey: "leda_11223344aabbccdd:2026-12-20:daily_leda:daily_leda_1",
        clipId: "daily_leda_1",
        script: rawScript,
        chartFacts: { displayName: "Maya" },
        polish: true,
        alignBeats: false,
      },
    },
    resStub
  );
  assert.equal(resStub.statusCode, 200);
  assert.equal(polishCalls, 0, "Stub chartFacts { displayName: 'Maya' } MUST skip AI polish completely (0 polish calls)");
  assert.equal(resStub.json().polished, false);
  assert.equal(resStub.json().finalScript, rawScript);
  assert.equal(/Aries\s+Sun/i.test(resStub.json().finalScript), false, "Hallucinated 'Aries Sun' must NEVER ship");

  // 4. Control: with valid verifiable chartFacts, polish IS called AND hallucinated "Aries Sun" is caught & reverted!
  const resValidFacts = makeMockRes();
  await narrationHandler(
    {
      method: "POST",
      headers: { "x-heavens-preview-key": "owner-preview-secret" },
      body: {
        voiceId: "leda-v1",
        mode: "daily_leda",
        cacheKey: "leda_11223344aabbccdd:2026-12-20:daily_leda:daily_leda_2",
        clipId: "daily_leda_2",
        script: rawScript,
        chartFacts: { displayName: "Maya", sunSign: "Libra", sunHouse: 1 },
        polish: true,
        alignBeats: false,
      },
    },
    resValidFacts
  );
  assert.equal(resValidFacts.statusCode, 200);
  assert.equal(polishCalls, 1, "Verifiable chartFacts allows polish invocation");
  assert.equal(resValidFacts.json().polished, false, "Hallucinated Aries Sun must be reverted by QA fact-lock");
  assert.equal(resValidFacts.json().finalScript, rawScript);
});
