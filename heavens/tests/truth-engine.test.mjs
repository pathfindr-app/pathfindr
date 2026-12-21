import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  DEFAULT_BIRTH_PROFILE,
  SHOWCASE_PERSONAS,
  computeBirthChart,
  eclipticLonToZodiac,
} from "../src/ephemeris/astrology.js";
import { eclipticLonLatToJ2000Vec } from "../src/ephemeris/ephemeris.js";
import {
  CONSENSUS_ASPECTS,
  CONSENSUS_BODIES,
  CONSENSUS_ELEMENTS,
  CONSENSUS_HOUSES,
  CONSENSUS_RETROGRADE,
  CONSENSUS_SIGNS,
} from "../src/data/astro-consensus-matrix.js";
import {
  auditTruthClaims,
  computeVerifiedTruthSnapshot,
  enforceTruthVeto,
  reconcileTropicalAndIau,
} from "../src/ephemeris/truth-engine.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, "../data");
const meta = JSON.parse(fs.readFileSync(path.join(dataDir, "sky_meta.json"), "utf8"));
const catalogs = {
  meta,
  constellationByEntity: new Map(meta.constellations.map((c) => [c.entityIndex, c])),
  constellationByCode: new Map(meta.constellations.map((c) => [c.iauCode.toLowerCase(), c])),
};

const OBS_DATE_ISO = "2026-12-18T21:00:00";

test("Canonical Consensus Matrix exposes enriched bodies, signs, aspects, houses, elements & retrograde mechanics", () => {
  assert.equal(Object.keys(CONSENSUS_BODIES).length, 16);
  for (const [name, b] of Object.entries(CONSENSUS_BODIES)) {
    assert.ok(b.shortRole && typeof b.shortRole === "string", `${name} needs shortRole`);
    assert.ok(b.domainSpoken && typeof b.domainSpoken === "string", `${name} needs domainSpoken`);
    assert.ok(b.paceSpoken && typeof b.paceSpoken === "string", `${name} needs paceSpoken`);
  }

  assert.equal(Object.keys(CONSENSUS_SIGNS).length, 12);
  for (const [name, s] of Object.entries(CONSENSUS_SIGNS)) {
    assert.ok(Number.isInteger(s.index) && s.index >= 0 && s.index <= 11, `${name} index`);
    assert.equal(s.startDeg, s.index * 30);
    assert.equal(s.endDeg, s.startDeg + 30);
    assert.ok(s.glyph && s.iauCode && s.styleTag && s.contrastSign && s.spokenPhrase, `${name} canonical fields`);
  }
  assert.equal(CONSENSUS_SIGNS.Gemini.styleTag, "AIR · CURIOUS");
  assert.equal(CONSENSUS_SIGNS.Aries.contrastSign, "Libra");

  assert.equal(Object.keys(CONSENSUS_ASPECTS).length, 5);
  for (const [name, a] of Object.entries(CONSENSUS_ASPECTS)) {
    assert.ok(a.symbol && Number.isInteger(a.divisor) && a.storyStage && a.accent, `${name} metadata`);
    assert.ok(a.shortVibe && a.fractionSpoken && a.meaningSpoken && a.actionCue, `${name} spoken fields`);
  }

  assert.equal(Object.keys(CONSENSUS_HOUSES).length, 12);
  for (let h = 1; h <= 12; h++) {
    const row = CONSENSUS_HOUSES[h];
    assert.equal(row.house, h);
    assert.ok(row.theme && row.shortLabel && row.spokenArena);
  }

  assert.deepEqual(Object.keys(CONSENSUS_ELEMENTS), ["Fire", "Earth", "Air", "Water"]);
  for (const elem of Object.values(CONSENSUS_ELEMENTS)) {
    assert.equal(elem.signs.length, 3);
    assert.equal(elem.indices.length, 3);
    assert.ok(elem.trait);
  }

  assert.ok(CONSENSUS_RETROGRADE.mechanics);
  assert.deepEqual(CONSENSUS_RETROGRADE.innerPlanets.planets, ["Mercury", "Venus"]);
  assert.ok(CONSENSUS_RETROGRADE.outerPlanets.planets.includes("Mars"));
  assert.ok(CONSENSUS_RETROGRADE.stationPhases.stationRetrograde && CONSENSUS_RETROGRADE.stationPhases.stationDirect);
});

test("Law 2 null guards: eclipticLonToZodiac & reconcileTropicalAndIau never coerce invalid values to 0° Aries", () => {
  const badInputs = [null, undefined, "", "   ", false, true, NaN, Infinity, -Infinity, {}, []];
  for (const bad of badInputs) {
    assert.equal(eclipticLonToZodiac(bad, catalogs), null, `eclipticLonToZodiac(${String(bad)}) must return null`);
    assert.equal(
      reconcileTropicalAndIau({ eclLonDeg: bad, catalogs }),
      null,
      `reconcileTropicalAndIau(${String(bad)}) must return null`
    );
  }

  // Legitimate 0° Aries IS preserved
  const zeroZod = eclipticLonToZodiac(0, catalogs);
  assert.equal(zeroZod.name, "Aries");
  assert.equal(zeroZod.eclLonDeg, 0);
  assert.deepEqual(zeroZod.tropicalWedge, { startDeg: 0, endDeg: 30 });

  const zeroRec = reconcileTropicalAndIau({ eclLonDeg: "0", jdUtc: 2461393.5, catalogs });
  assert.equal(zeroRec.tropical.signName, "Aries");
  assert.equal(zeroRec.tropical.eclLonDeg, 0);
  assert.equal(zeroRec.astronomical.iauCode, "Psc");
  assert.equal(zeroRec.precessionReconciliation.isOffset, true);
});

test("Precession honesty: Tropical Scorpio wedge (210°–240°) separates cleanly from true IAU host constellations", () => {
  // 214° = Tropical Scorpio 4° -> inside real IAU Virgo (Vir spans ~174°..218.5° along ecliptic), NOT Sco!
  const sco4 = reconcileTropicalAndIau({ eclLonDeg: 214, jdUtc: 2461393.5, catalogs });
  assert.equal(sco4.tropical.signName, "Scorpio");
  assert.equal(sco4.tropical.startDeg, 210);
  assert.equal(sco4.tropical.endDeg, 240);
  assert.equal(Math.floor(sco4.tropical.degInSign), 4);
  assert.notEqual(sco4.astronomical.iauCode, "Sco");
  assert.equal(sco4.astronomical.iauCode, "Vir");
  assert.equal(sco4.precessionReconciliation.isOffset, true);

  // 225° = Tropical Scorpio 15° -> inside real IAU Libra (Lib spans ~219°..240°), NOT Sco!
  const sco15 = reconcileTropicalAndIau({ eclLonDeg: 225, jdUtc: 2461393.5, catalogs });
  assert.equal(sco15.tropical.signName, "Scorpio");
  assert.equal(sco15.tropical.startDeg, 210);
  assert.equal(sco15.tropical.endDeg, 240);
  assert.equal(sco15.astronomical.iauCode, "Lib");
  assert.equal(sco15.astronomical.iauName, "Libra");
  assert.equal(sco15.precessionReconciliation.isOffset, true);

  // 255° = Tropical Sagittarius 15° -> inside real IAU Ophiuchus (Oph), NOT Sgr!
  const sgr15 = reconcileTropicalAndIau({ eclLonDeg: 255, jdUtc: 2461393.5, catalogs });
  assert.equal(sgr15.tropical.signName, "Sagittarius");
  assert.equal(sgr15.astronomical.iauCode, "Oph");
  assert.equal(sgr15.precessionReconciliation.isOffset, true);

  // eclipticLonToZodiac without j2000Vec NEVER fabricates namesake constellation as IAU host
  const noVec = eclipticLonToZodiac(225, catalogs);
  assert.equal(noVec.name, "Scorpio");
  assert.equal(noVec.tropicalCode, "Sco");
  assert.deepEqual(noVec.tropicalWedge, { startDeg: 210, endDeg: 240 });
  assert.equal(noVec.iauHostCode, null);
  assert.equal(noVec.entityIndex, null);
  assert.equal(noVec.constellationName, null);

  // eclipticLonToZodiac WITH real j2000Vec resolves true IAU Libra
  const vec225 = eclipticLonLatToJ2000Vec(225, 0, 2461393.5);
  const withVec = eclipticLonToZodiac(225, catalogs, { j2000Vec: vec225 });
  assert.equal(withVec.tropicalCode, "Sco");
  assert.equal(withVec.iauHostCode, "Lib");
  assert.equal(withVec.iauHostName, "Libra");
  assert.equal(withVec.isPrecessionOffset, true);
});

test("All 5 Showcase Personas compile verified multi-tier Truth Snapshots with real sky_meta.json", () => {
  assert.equal(DEFAULT_BIRTH_PROFILE.id, "rowan");
  assert.deepEqual(Object.keys(SHOWCASE_PERSONAS), ["rowan", "elena", "soren", "maren", "kenji"]);

  const expected = {
    rowan: { sun: "Libra", moon: "Aquarius", rising: "Scorpio", risingIau: "Lib", hemisphere: "Northern", timeUnknown: false },
    elena: { sun: "Aries", moon: "Aquarius", rising: "Libra", risingIau: "Vir", hemisphere: "Northern", timeUnknown: false },
    soren: { sun: "Cancer", moon: "Taurus", rising: "Leo", risingIau: "Leo", hemisphere: "Northern", timeUnknown: false },
    maren: { sun: "Sagittarius", moon: "Virgo", rising: "Gemini", risingIau: "Tau", hemisphere: "Southern", timeUnknown: false },
    kenji: { sun: "Aquarius", moon: "Taurus", rising: null, risingIau: null, hemisphere: "Northern", timeUnknown: true },
  };

  for (const [id, exp] of Object.entries(expected)) {
    const snap = computeVerifiedTruthSnapshot({
      birthProfile: SHOWCASE_PERSONAS[id],
      observationDate: OBS_DATE_ISO,
      catalogs,
    });

    assert.equal(snap.timeUnknown, exp.timeUnknown, `${id} timeUnknown`);
    assert.equal(snap.observation.hemisphere, exp.hemisphere, `${id} hemisphere`);
    assert.equal(snap.natalByName.Sun.tropical.signName, exp.sun, `${id} Sun sign`);
    assert.equal(snap.natalByName.Moon.tropical.signName, exp.moon, `${id} Moon sign`);
    assert.ok(snap.natalByName.Sun.astronomical.iauCode, `${id} Sun must carry verified IAU host`);
    assert.ok(snap.natalByName.Sun.consensusBody && snap.natalByName.Sun.consensusSign, `${id} Tier 3 consensus`);

    // All 10 live bodies (Sun..Pluto) carry Alt/Az + stereographic disc + IAU host + Tier 3
    assert.equal(snap.livePlacements.length, 10, `${id} live Sun..Pluto`);
    for (const lp of snap.livePlacements) {
      assert.ok(lp.horizontal && Number.isFinite(lp.horizontal.altDeg) && Number.isFinite(lp.horizontal.azDeg));
      assert.ok(lp.disc && Number.isFinite(lp.disc.discU) && Number.isFinite(lp.disc.discV) && Number.isFinite(lp.disc.discR));
      assert.equal(lp.disc.aboveHorizon, lp.horizontal.aboveHorizon);
      assert.ok(lp.astronomical.iauCode, `${id} live ${lp.name} needs verified IAU host`);
      assert.ok(lp.consensusBody && lp.consensusSign);
    }

    assert.ok(snap.activeTransits.length > 0, `${id} must compute active live-to-natal aspects`);
    for (const t of snap.activeTransits) {
      assert.equal(t.measurement.mode, "astrological_aspect");
      assert.ok(t.directionality && t.directionality.motionState && t.directionality.cyclePhase);
      assert.ok(t.formulaBreakdown && t.formulaBreakdown.domain === "astrology");
    }

    if (exp.timeUnknown) {
      assert.equal(snap.natalChart.risingSign, null);
      assert.equal(snap.natalChart.descendantSign, null);
      assert.equal(snap.natalChart.mcSign, null);
      assert.equal(snap.natalChart.icSign, null);
      assert.equal(snap.natalChart.houses.length, 0);
      assert.equal(snap.natalByName.Ascendant, undefined);
      assert.equal(snap.natalByName.Midheaven, undefined);
    } else {
      assert.equal(snap.natalByName.Ascendant.tropical.signName, exp.rising, `${id} Rising sign`);
      assert.equal(snap.natalByName.Ascendant.astronomical.iauCode, exp.risingIau, `${id} Rising IAU host`);
      assert.equal(snap.natalChart.houses.length, 12, `${id} must have 12 Whole-Sign Houses`);
      assert.equal(snap.natalByName.Sun.consensusHouse.house, snap.natalByName.Sun.house);
    }
  }
});

test("Kenji (timeUnknown: true) emits zero fake Rising/Houses and Tier 5 VETO blocks fabricated Rising or House claims", () => {
  const kenjiChart = computeBirthChart(SHOWCASE_PERSONAS.kenji, catalogs);
  assert.equal(kenjiChart.timeUnknown, true);
  assert.equal(kenjiChart.risingSign, null);
  assert.equal(kenjiChart.houses.length, 0);
  for (const p of kenjiChart.placements) {
    assert.equal(p.house, null, `Kenji ${p.name} house must be null`);
  }

  const snap = computeVerifiedTruthSnapshot({
    birthProfile: SHOWCASE_PERSONAS.kenji,
    observationDate: OBS_DATE_ISO,
    catalogs,
  });

  // Zero transits or natal aspects may touch Ascendant/Descendant/MC/IC
  for (const t of snap.activeTransits) {
    assert.equal(["Ascendant", "Descendant", "Midheaven", "IC"].includes(t.natalBody), false);
  }

  // Honest claims PASS Tier 4 + Tier 5
  const honestClaims = [
    { kind: "placement", body: "Sun", isNatal: true, claimedSign: "Aquarius", claimedDeg: 15.1 },
    { kind: "placement", body: "Moon", isNatal: true, claimedSign: "Taurus", claimedDeg: 17.3 },
    { kind: "constellation", body: "Sun", isNatal: true, claimedIauCode: "Cap" },
    { kind: "copy", text: "Noon chart anchored to Aquarius Sun and Taurus Moon — add your birth minute to unlock Rising and twelve Houses." },
  ];
  const honestAudit = auditTruthClaims(honestClaims, snap);
  const honestVeto = enforceTruthVeto(honestAudit);
  assert.equal(honestVeto.verdict, "PASS", `Honest Kenji claims should PASS: ${JSON.stringify(honestVeto)}`);

  // Fabricated Rising claim -> VETO
  const fakeRisingVeto = enforceTruthVeto(
    auditTruthClaims([{ kind: "placement", body: "Rising", isNatal: true, claimedSign: "Gemini" }], snap)
  );
  assert.equal(fakeRisingVeto.verdict, "VETO");
  assert.ok(fakeRisingVeto.blockingDefects.some((d) => d.code === "FAKE_ANGLE_TIME_UNKNOWN"));

  // Fabricated House claim -> VETO
  const fakeHouseVeto = enforceTruthVeto(
    auditTruthClaims([{ kind: "house", body: "Sun", isNatal: true, claimedHouse: 10 }], snap)
  );
  assert.equal(fakeHouseVeto.verdict, "VETO");
  assert.ok(fakeHouseVeto.blockingDefects.some((d) => d.code === "FAKE_HOUSE_TIME_UNKNOWN"));

  // Fabricated Rising/House in prose copy -> VETO
  const fakeCopyVeto = enforceTruthVeto(
    auditTruthClaims([{ kind: "copy", text: "Kenji has Taurus Rising with Sun in House 10." }], snap)
  );
  assert.equal(fakeCopyVeto.verdict, "VETO");
  assert.ok(fakeCopyVeto.blockingDefects.some((d) => d.code === "FAKE_RISING_OR_HOUSE_COPY_TIME_UNKNOWN"));
});

test("Tier 4 Auditor & Tier 5 VETO catch wrong sign, degree error, wrong aspect, precession conflation, Law 3 & PII leakage", () => {
  const rowanSnap = computeVerifiedTruthSnapshot({
    birthProfile: SHOWCASE_PERSONAS.rowan,
    observationDate: OBS_DATE_ISO,
    catalogs,
  });

  // 1. Valid claims PASS
  const topTransit = rowanSnap.activeTransits[0];
  const validClaims = [
    { kind: "placement", body: "Sun", isNatal: true, claimedSign: "Libra", claimedDeg: 21.1, claimedHouse: 12 },
    { kind: "placement", body: "Rising", isNatal: true, claimedSign: "Scorpio", claimedDeg: 15.5, claimedHouse: 1 },
    { kind: "constellation", body: "Rising", isNatal: true, claimedIauCode: "Lib", claimedIauName: "Libra" },
    {
      kind: "aspect",
      body: topTransit.liveBody,
      isNatal: false,
      bodyB: topTransit.natalBody,
      isNatalB: true,
      claimedAspect: topTransit.aspectName,
    },
  ];
  const validVeto = enforceTruthVeto(auditTruthClaims(validClaims, rowanSnap));
  assert.equal(validVeto.verdict, "PASS", `Valid Rowan claims must PASS: ${JSON.stringify(validVeto)}`);

  // 2. Wrong sign -> VETO
  const wrongSignVeto = enforceTruthVeto(
    auditTruthClaims([{ kind: "placement", body: "Sun", isNatal: true, claimedSign: "Scorpio" }], rowanSnap)
  );
  assert.equal(wrongSignVeto.verdict, "VETO");
  assert.ok(wrongSignVeto.blockingDefects.some((d) => d.code === "SIGN_MISMATCH"));

  // 3. Degree error > 1.5° -> VETO
  const wrongDegVeto = enforceTruthVeto(
    auditTruthClaims([{ kind: "placement", body: "Sun", isNatal: true, claimedSign: "Libra", claimedDeg: 26.0 }], rowanSnap)
  );
  assert.equal(wrongDegVeto.verdict, "VETO");
  assert.ok(wrongDegVeto.blockingDefects.some((d) => d.code === "DEGREE_MISMATCH"));

  // 4. Wrong aspect -> VETO (Rowan Natal Sun Libra ~201° vs Natal Moon Aquarius ~326.5° -> Δλ ~125.4°, NOT Opposition!)
  const wrongAspectVeto = enforceTruthVeto(
    auditTruthClaims(
      [{ kind: "aspect", body: "Sun", isNatal: true, bodyB: "Moon", isNatalB: true, claimedAspect: "Opposition" }],
      rowanSnap
    )
  );
  assert.equal(wrongAspectVeto.verdict, "VETO");
  assert.ok(wrongAspectVeto.blockingDefects.some((d) => d.code === "ASPECT_MISMATCH"));

  // 5. Law 3: Astrological aspect applied to a constellation or fixed star -> VETO
  const law3ConVeto = enforceTruthVeto(
    auditTruthClaims(
      [{ kind: "aspect", body: "Mars", isNatal: false, bodyB: "Hercules", isNatalB: false, claimedAspect: "Trine" }],
      rowanSnap
    )
  );
  assert.equal(law3ConVeto.verdict, "VETO");
  assert.ok(law3ConVeto.blockingDefects.some((d) => d.code === "LAW3_CONSTELLATION_OR_STAR_ASPECT"));

  const law3StarVeto = enforceTruthVeto(
    auditTruthClaims(
      [{ kind: "aspect", body: "Sirius", targetKind: "fixed_star", bodyB: "Sun", claimedAspect: "Conjunction" }],
      rowanSnap
    )
  );
  assert.equal(law3StarVeto.verdict, "VETO");
  assert.ok(law3StarVeto.blockingDefects.some((d) => d.code === "LAW3_CONSTELLATION_OR_STAR_ASPECT"));

  // 6. Precession conflation: claiming Rowan's Scorpio Rising sits in IAU Scorpius instead of Libra -> VETO
  const precVeto = enforceTruthVeto(
    auditTruthClaims(
      [{ kind: "constellation", body: "Rising", isNatal: true, claimedIauCode: "Sco", claimedIauName: "Scorpius" }],
      rowanSnap
    )
  );
  assert.equal(precVeto.verdict, "VETO");
  assert.ok(precVeto.blockingDefects.some((d) => d.code === "PRECESSION_CONFLATION"));

  // 7. Kyle / Winchester / 1991-06-20 PII leakage -> VETO
  const piiVeto = enforceTruthVeto(
    auditTruthClaims(
      [{ kind: "copy", text: "Kyle's chart from Winchester on 1991-06-20 shows Gemini Sun." }],
      rowanSnap
    )
  );
  assert.equal(piiVeto.verdict, "VETO");
  assert.ok(piiVeto.blockingDefects.some((d) => d.code === "PII_LEAKAGE"));

  // 8. Null-to-zero coercion artifact -> VETO
  const coercionVeto = enforceTruthVeto(
    auditTruthClaims(
      [{ kind: "placement", body: "Sun", isNatal: true, claimedSign: "Aries", claimedDeg: 0, rawValue: null }],
      rowanSnap
    )
  );
  assert.equal(coercionVeto.verdict, "VETO");
  assert.ok(coercionVeto.blockingDefects.some((d) => d.code === "NULL_TO_ZERO_COERCION"));

  // 9. Fail-closed Tier 5 on malformed auditResult
  assert.equal(enforceTruthVeto(null).verdict, "VETO");
});

test("Adversarial QA regression suite: closes Noon-Chart aspect bypass, all-76-constellation Law 3 copy, colon Rising, empty claims, recursive PII & activeTransits breakdown", () => {
  const kenjiSnap = computeVerifiedTruthSnapshot({
    birthProfile: SHOWCASE_PERSONAS.kenji,
    observationDate: OBS_DATE_ISO,
    catalogs,
  });
  const rowanSnap = computeVerifiedTruthSnapshot({
    birthProfile: SHOWCASE_PERSONAS.rowan,
    observationDate: OBS_DATE_ISO,
    catalogs,
  });

  // 1. Live -> Natal Ascendant / Midheaven aspect bypass on Kenji MUST VETO with FAKE_ANGLE_TIME_UNKNOWN
  const jupAscVeto = enforceTruthVeto(
    auditTruthClaims(
      [{ kind: "aspect", body: "Jupiter", isNatal: false, bodyB: "Ascendant", isNatalB: true, claimedAspect: "Trine" }],
      kenjiSnap
    )
  );
  assert.equal(jupAscVeto.verdict, "VETO");
  assert.ok(jupAscVeto.blockingDefects.some((d) => d.code === "FAKE_ANGLE_TIME_UNKNOWN"));

  const sunMcVeto = enforceTruthVeto(
    auditTruthClaims(
      [{ kind: "aspect", body: "Sun", isNatal: false, bodyB: "Midheaven", isNatalB: true, claimedAspect: "Conjunction" }],
      kenjiSnap
    )
  );
  assert.equal(sunMcVeto.verdict, "VETO");
  assert.ok(sunMcVeto.blockingDefects.some((d) => d.code === "FAKE_ANGLE_TIME_UNKNOWN"));

  // 2. Colon & abbreviation Rising/MC assertions on timeUnknown Noon chart MUST VETO
  for (const sneakyCopy of [
    "Rising: Taurus",
    "Ascendant: Gemini 12°",
    "ASC Scorpio",
    "MC: Pisces",
  ]) {
    const v = enforceTruthVeto(auditTruthClaims([{ kind: "copy", text: sneakyCopy }], kenjiSnap));
    assert.equal(v.verdict, "VETO", `Expected VETO for "${sneakyCopy}"`);
    assert.ok(
      v.blockingDefects.some((d) => d.code === "FAKE_RISING_OR_HOUSE_COPY_TIME_UNKNOWN"),
      `Expected FAKE_RISING_OR_HOUSE_COPY_TIME_UNKNOWN for "${sneakyCopy}"`
    );
  }

  // 3. Law 3 copy bypass: Puppis Square, Sirius Conjunction, and ALL 76 non-zodiac IAU constellations from sky_meta.json
  const puppisVeto = enforceTruthVeto(
    auditTruthClaims([{ kind: "copy", text: "Live Mars forms a sharp Square with Puppis tonight." }], rowanSnap)
  );
  assert.equal(puppisVeto.verdict, "VETO");
  assert.ok(puppisVeto.blockingDefects.some((d) => d.code === "LAW3_CONSTELLATION_OR_STAR_ASPECT"));

  const siriusVeto = enforceTruthVeto(
    auditTruthClaims([{ kind: "copy", text: "Sun makes an exact Conjunction to Sirius." }], rowanSnap)
  );
  assert.equal(siriusVeto.verdict, "VETO");
  assert.ok(siriusVeto.blockingDefects.some((d) => d.code === "LAW3_CONSTELLATION_OR_STAR_ASPECT"));

  const zodiacCodes = new Set(["Ari", "Tau", "Gem", "Cnc", "Leo", "Vir", "Lib", "Sco", "Sgr", "Cap", "Aqr", "Psc"]);
  const allNonZodiac = meta.constellations.filter((c) => !zodiacCodes.has(c.iauCode));
  assert.equal(allNonZodiac.length, 76);
  for (const con of allNonZodiac) {
    const v = enforceTruthVeto(
      auditTruthClaims([{ kind: "copy", text: `Venus forms a Trine with ${con.name}.` }], rowanSnap)
    );
    assert.equal(v.verdict, "VETO", `Law 3 copy check missed IAU constellation ${con.name}`);
    assert.ok(v.blockingDefects.some((d) => d.code === "LAW3_CONSTELLATION_OR_STAR_ASPECT"));
  }

  // 4. Empty structured claims MUST VETO with MISSING_CLAIM_ASSERTION
  const emptyConstellationVeto = enforceTruthVeto(
    auditTruthClaims([{ kind: "constellation", body: "Sun", isNatal: true }], rowanSnap)
  );
  assert.equal(emptyConstellationVeto.verdict, "VETO");
  assert.ok(emptyConstellationVeto.blockingDefects.some((d) => d.code === "MISSING_CLAIM_ASSERTION"));

  const emptyAspectVeto = enforceTruthVeto(
    auditTruthClaims([{ kind: "aspect", body: "Sun", isNatal: true, bodyB: "Moon", isNatalB: true }], rowanSnap)
  );
  assert.equal(emptyAspectVeto.verdict, "VETO");
  assert.ok(emptyAspectVeto.blockingDefects.some((d) => d.code === "MISSING_CLAIM_ASSERTION"));

  const emptyPlacementVeto = enforceTruthVeto(
    auditTruthClaims([{ kind: "placement", body: "Sun", isNatal: true }], rowanSnap)
  );
  assert.equal(emptyPlacementVeto.verdict, "VETO");
  assert.ok(emptyPlacementVeto.blockingDefects.some((d) => d.code === "MISSING_CLAIM_ASSERTION"));

  // 5. Recursive PII scan catches leakage in caption, narrationScript, and nested fields (and handles cycles safely)
  const captionPiiVeto = enforceTruthVeto(
    auditTruthClaims([{ kind: "copy", caption: "Welcome back, Kyle — here is your sky." }], rowanSnap)
  );
  assert.equal(captionPiiVeto.verdict, "VETO");
  assert.ok(captionPiiVeto.blockingDefects.some((d) => d.code === "PII_LEAKAGE"));

  const cyclicClaim = { kind: "copy", meta: { narrationScript: "Born in Winchester on 1991-06-20." } };
  cyclicClaim.self = cyclicClaim;
  const cyclicPiiVeto = enforceTruthVeto(auditTruthClaims([cyclicClaim], rowanSnap));
  assert.equal(cyclicPiiVeto.verdict, "VETO");
  assert.ok(cyclicPiiVeto.blockingDefects.some((d) => d.code === "PII_LEAKAGE"));

  // 6. activeTransits formulaBreakdown NEVER claims "Outside major Ptolemaic aspect orb" (both majorOnly true & false)
  for (const majorOnly of [true, false]) {
    const snap = computeVerifiedTruthSnapshot({
      birthProfile: SHOWCASE_PERSONAS.rowan,
      observationDate: OBS_DATE_ISO,
      catalogs,
      majorOnly,
    });
    assert.ok(snap.activeTransits.length > 0);
    for (const t of snap.activeTransits) {
      if (majorOnly) assert.equal(t.major, true);
      const serialized = JSON.stringify(t.formulaBreakdown);
      assert.equal(
        /Outside major Ptolemaic aspect orb|outside major aspect orbs/i.test(serialized),
        false,
        `Active transit ${t.liveBody} ${t.aspectName} Natal ${t.natalBody} (majorOnly=${majorOnly}) had contradictory formulaBreakdown`
      );
    }
  }
});

test("Static Law 2 guardrail: Module 1A files contain zero unguarded Number.isFinite(Number(...)) or Number(eclLonDeg) || 0", () => {
  const files = [
    path.resolve(__dirname, "../src/data/astro-consensus-matrix.js"),
    path.resolve(__dirname, "../src/ephemeris/astrology.js"),
    path.resolve(__dirname, "../src/ephemeris/truth-engine.js"),
  ];
  for (const fp of files) {
    const src = fs.readFileSync(fp, "utf8");
    assert.equal(/Number\.isFinite\s*\(\s*Number\s*\(/.test(src), false, `Unguarded Number.isFinite(Number()) in ${fp}`);
    assert.equal(/Number\s*\(\s*eclLonDeg\s*\)\s*\|\|\s*0/.test(src), false, `Null-to-zero coercion on eclLonDeg in ${fp}`);
  }
});

test("QA #1 Blocker 3: contrast-conjunction clause split + present-tense anchor never exempt live sign hallucinations", () => {
  const rowanSnap = computeVerifiedTruthSnapshot({
    birthProfile: SHOWCASE_PERSONAS.rowan,
    observationDate: OBS_DATE_ISO,
    catalogs,
  });
  // Verify live Sun on OBS_DATE_ISO (2026-12-19) is Sagittarius (not Leo)
  assert.equal(rowanSnap.liveByName.Sun.tropical.signName, "Sagittarius");

  const adversarialCopies = [
    "By March 15, 2028 Mars enters Aries, while tonight's Leo Sun blazes overhead.",
    "On March 15, 2028 Mars enters Aries while tonight live Sun is in Leo.",
    "On March 15, 2028 Mars enters Aries, but currently Sun is in Leo.",
  ];
  for (const text of adversarialCopies) {
    const audit = auditTruthClaims([{ kind: "copy", text }], rowanSnap);
    assert.equal(audit.passed, false, `Expected COPY_SIGN_MISMATCH failure for: "${text}"`);
    assert.ok(
      audit.defects.some(
        (d) =>
          d.code === "COPY_SIGN_MISMATCH" &&
          d.body === "Sun" &&
          d.actual === "Leo" &&
          /Sagittarius/.test(String(d.expected || ""))
      ),
      `Expected COPY_SIGN_MISMATCH(Sun=Leo, expected Sagittarius) for "${text}", got ${JSON.stringify(audit.defects)}`
    );
    const veto = enforceTruthVeto(audit);
    assert.equal(veto.verdict, "VETO");
  }

  // Legitimate multi-clause future forecast WITHOUT a present-tense anchor must remain exempt
  const legitFuture = auditTruthClaims(
    [{ kind: "copy", text: "On March 15, 2028 Mars is in Aries, while Jupiter is in Cancer." }],
    rowanSnap
  );
  assert.equal(
    legitFuture.passed,
    true,
    `Legitimate future-dated multi-clause copy should pass, got ${JSON.stringify(legitFuture.defects)}`
  );
});
