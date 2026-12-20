'use strict';
/**
 * Map of the Heavens — Automated 4-Level Runtime QA & Prompt Adherence Gate
 * =========================================================================
 * Runs before ANY personalized guide is marked `ready` and delivered to a
 * user's account (`public.personalized_guides`):
 *
 *   - Tier 1 (`tier1_schema_and_leak`):
 *       Validates V3 Guided Instrument Engine schema (`camera.zoom` in [1.0, 2.6],
 *       valid `camera.focus`, valid `collar.mode`, valid `portal.kind`, strictly
 *       monotonic `atFrac`, strict anonymous `cacheKey` regex, zero hardcoded
 *       Kyle/Winchester/June 20 1991 leakage across ALL text + beat fields, and
 *       Zero-DB-PII audit ensuring zero raw historical birthdates in manifest!).
 *   - Tier 2 (`tier2_astronomical_fact_lock`):
 *       Independently audits astronomical accuracy: every spoken placement matches
 *       `chartFacts`, `timeUnknown === true` NEVER fabricates a Rising sign, House
 *       placement, or `houses_dial`, `realDate` beats are strictly backed by
 *       `chartFacts.verifiedDates` (empty array fails closed!) with `orbDeg <= 0.65°`,
 *       and Retrograde orbital physics never claim Earth is on the inner lane for
 *       inferior planets (Mercury/Venus).
 *   - Tier 3 (`tier3_audio_and_beat_sync`):
 *       Enforces audio integrity & beat-lock quality: locked `Leda` / `leda-v1`
 *       voice (checks BOTH fields), non-silent WAV metrics, duration bounds,
 *       strictly monotonic non-empty `alignedBeats`, and `>= 0.60` beat alignment.
 *   - Tier 4 (`tier4_prompt_overseer`):
 *       Executive Prompt Adherence & Quality Control Overseer sitting ABOVE
 *       Tiers 1–3: Unicode-safe name check (`José`, `美咲`, `Chris`, etc.), full
 *       app-usage guidance verification, plain-English pedagogy check, and zero
 *       unresolved Tier 1–3 VETOs. Holds binding final `PASS` / `VETO` authority.
 */

const SUPPORTED_COLLAR_MODES = new Set([
  'dual_layer', 'degree_tracker', 'houses_dial', 'aspect_vernier',
  'pace_compare', 'precession_dial', 'element_triad',
]);
const SUPPORTED_PORTAL_KINDS = new Set(['off', 'planetary_pace', 'aspect_hinge', 'retrograde']);
const VALID_PLANETS = new Set([
  'Sun', 'Moon', 'Mercury', 'Venus', 'Mars',
  'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto',
]);
const VALID_SIGNS = new Set([
  'Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo',
  'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces',
]);
const STATIC_FOCUS_TOKENS = new Set([
  'center', 'natal_core', 'live_planets', 'transit_beam', 'moon',
  'outer_pair', 'horizon:east', 'aspect_hinge', 'aspect_pair', 'precession_wedge',
]);

const STRICT_CACHE_KEY_RE = /^leda_[a-f0-9]{8,32}:[a-zA-Z0-9_-]{2,40}:[a-zA-Z0-9_-]{2,40}:[a-zA-Z0-9_-]{2,64}$/;
const STRICT_SIGNATURE_RE = /^leda_[a-f0-9]{8,32}$/;

function isValidFocus(focus) {
  if (typeof focus !== 'string' || !focus.trim()) return false;
  if (STATIC_FOCUS_TOKENS.has(focus)) return true;
  if (focus.startsWith('planet:')) return VALID_PLANETS.has(focus.slice(7));
  if (focus.startsWith('sign:')) return VALID_SIGNS.has(focus.slice(5));
  if (focus.startsWith('sign_slice:')) return VALID_SIGNS.has(focus.slice(11));
  return false;
}

function isIsoUtc(iso) {
  return typeof iso === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(iso) && Number.isFinite(Date.parse(iso));
}

function escapeRegExp(str) {
  return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsUnicodeWord(haystack, needle) {
  const clean = String(needle || '').trim();
  if (!clean) return true;
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(clean)}(?![\\p{L}\\p{N}])`, 'iu');
  return re.test(String(haystack || ''));
}

function collectAllStepText(step) {
  const parts = [step?.title, step?.caption, step?.narrationScript];
  for (const leg of (step?.legend || [])) {
    parts.push(leg?.label, leg?.meaning);
  }
  for (const b of (step?.beats || [])) {
    parts.push(b?.chalk, b?.formula, b?.collar?.badge, b?.collar?.birthLabel, b?.collar?.liveLabel);
    for (const c of (b?.pinnedCallouts || [])) {
      parts.push(c?.title, c?.sub);
    }
    if (b?.realDate) {
      parts.push(
        b.realDate.headline, b.realDate.subline, b.realDate.natalLabel,
        b.realDate.natalSub, b.realDate.liveLabel, b.realDate.liveSub, b.realDate.chartOwnerLabel
      );
    }
  }
  return parts.filter(Boolean).join(' ');
}

function runTier1SchemaAndLeakAudit(tour) {
  const defects = [];
  const lessons = Array.isArray(tour?.lessons) ? tour.lessons : [];
  if (!lessons.length) {
    defects.push('Tour contains zero lessons.');
    return { tier: 1, name: 'Schema, Engine Contract & Zero-Leakage Auditor', pass: false, defects };
  }

  if (tour?.chartSignature && !STRICT_SIGNATURE_RE.test(String(tour.chartSignature))) {
    defects.push(`Invalid chartSignature format "${tour.chartSignature}".`);
  }

  const userName = String(tour?.displayName || '').trim();
  const isActuallyKyle = /^kyle\b/i.test(userName);

  // Reference session year to catch raw historical birthdates accidentally embedded in manifest (Zero-DB-PII)
  const sessionYear = Number(String(tour?.dateStr || new Date().toISOString().slice(0, 4)).slice(0, 4)) || 2026;
  const historicalYearRe = /\b(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC|January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2}(?:st|nd|rd|th)?,\s*(19\d{2}|20[01]\d|202[0-4])\b/i;

  let stepCount = 0;
  let beatCount = 0;

  for (let lIdx = 0; lIdx < lessons.length; lIdx++) {
    const lesson = lessons[lIdx];
    const steps = Array.isArray(lesson?.steps) ? lesson.steps : [];
    if (!steps.length) {
      defects.push(`lesson[${lIdx}] has no steps.`);
      continue;
    }

    // Personalized lessons MUST use kind "natal_transits" so V1 Kyle "formula"/"elements" hijacks never fire
    if (lesson?.personalized && lesson.kind !== 'natal_transits') {
      defects.push(`lesson[${lIdx}] (${lesson.id}): personalized lesson must use kind "natal_transits" (found "${lesson.kind}").`);
    }

    for (let sIdx = 0; sIdx < steps.length; sIdx++) {
      stepCount++;
      const step = steps[sIdx];
      const tag = `L${lIdx + 1}S${sIdx + 1} (${step?.clipId || 'unnamed'})`;
      if (!step?.clipId) defects.push(`${tag}: missing clipId.`);
      if (!step?.narrationScript || String(step.narrationScript).trim().length < 25) {
        defects.push(`${tag}: narrationScript missing or too short.`);
      }
      if (!Number.isFinite(Number(step?.estSec)) || Number(step.estSec) < 5) {
        defects.push(`${tag}: invalid estSec (${step?.estSec}).`);
      }

      // Strict Zero-PII & path-safe cacheKey check
      const ck = String(step?.audioSource?.cacheKey || '');
      if (!STRICT_CACHE_KEY_RE.test(ck)) {
        defects.push(`${tag}: audioSource.cacheKey failed strict anonymous path-safe regex ("${ck}").`);
      }
      if (ck.includes('..') || ck.includes('/')) {
        defects.push(`${tag}: audioSource.cacheKey contains unsafe path traversal characters.`);
      }

      // Scan ALL step + beat strings for Kyle sample leakage & Zero-DB-PII historical birthdate leaks
      const combinedText = collectAllStepText(step);
      if (!isActuallyKyle && /\bkyle\b/i.test(combinedText)) {
        defects.push(`${tag}: Kyle sample name leaked into personalized tour for "${userName || 'guest'}".`);
      }
      if (/\bwinchester\b|\bjune 20(?:th)?,?\s*1991\b/i.test(combinedText)) {
        defects.push(`${tag}: Hardcoded Kyle sample birth data leaked into personalized tour.`);
      }
      const birthLeak = combinedText.match(historicalYearRe);
      if (birthLeak && Number(birthLeak[1]) < sessionYear - 1) {
        defects.push(`${tag}: Zero-DB-PII violation — raw historical birth date "${birthLeak[0]}" embedded in manifest.`);
      }

      const beats = Array.isArray(step?.beats) ? step.beats : [];
      if (!beats.length) {
        defects.push(`${tag}: missing beats[].`);
        continue;
      }

      let prevFrac = -1;
      for (let bIdx = 0; bIdx < beats.length; bIdx++) {
        beatCount++;
        const beat = beats[bIdx];
        const bTag = `${tag}.beat[${bIdx}]`;
        if (!Number.isFinite(Number(beat?.atFrac)) || beat.atFrac < 0 || beat.atFrac > 0.96) {
          defects.push(`${bTag}: atFrac out of [0, 0.96] (${beat?.atFrac}).`);
        } else if (beat.atFrac <= prevFrac) {
          defects.push(`${bTag}: atFrac not strictly increasing (${beat.atFrac} <= ${prevFrac}).`);
        }
        prevFrac = Number(beat?.atFrac);

        if (!beat?.camera || !isValidFocus(beat.camera.focus)) {
          defects.push(`${bTag}: invalid camera.focus "${beat?.camera?.focus}".`);
        }
        const zoom = Number(beat?.camera?.zoom);
        if (!Number.isFinite(zoom) || zoom < 1.0 || zoom > 2.6) {
          defects.push(`${bTag}: camera.zoom out of [1.0, 2.6] (${beat?.camera?.zoom}).`);
        }
        if (!beat?.collar || !SUPPORTED_COLLAR_MODES.has(beat.collar.mode)) {
          defects.push(`${bTag}: invalid collar.mode "${beat?.collar?.mode}".`);
        }
        if (!beat?.portal || !SUPPORTED_PORTAL_KINDS.has(beat.portal.kind)) {
          defects.push(`${bTag}: invalid portal.kind "${beat?.portal?.kind}".`);
        }
        if (beat?.realDate != null) {
          if (!isIsoUtc(beat.realDate.iso)) {
            defects.push(`${bTag}: invalid realDate.iso "${beat.realDate?.iso}".`);
          }
          if (beat.realDate.liveBody && !VALID_PLANETS.has(beat.realDate.liveBody)) {
            defects.push(`${bTag}: invalid realDate.liveBody "${beat.realDate.liveBody}".`);
          }
        }
      }
    }
  }

  return {
    tier: 1,
    name: 'Schema, Engine Contract & Zero-Leakage Auditor',
    pass: defects.length === 0,
    metrics: { lessonCount: lessons.length, stepCount, beatCount },
    defects,
  };
}

function runTier2AstronomicalFactLockAudit(tour) {
  const defects = [];
  const facts = tour?.chartFacts || null;
  const lessons = Array.isArray(tour?.lessons) ? tour.lessons : [];
  const allSteps = lessons.flatMap((l) => (Array.isArray(l?.steps) ? l.steps : []));
  const fullNarration = allSteps.map((s) => s.narrationScript || '').join('\n');

  if (!facts || !VALID_SIGNS.has(facts.sunSign) || !VALID_SIGNS.has(facts.moonSign)) {
    defects.push('Missing or invalid chartFacts (sunSign/moonSign required for astronomical fact-lock).');
    return { tier: 2, name: 'Astronomical Ephemeris & Fact-Lock Meta-Auditor', pass: false, defects };
  }

  if (!new RegExp(`\\b${facts.sunSign}\\b`, 'i').test(fullNarration)) {
    defects.push(`Narration never references user's verified Sun sign (${facts.sunSign}).`);
  }
  if (!new RegExp(`\\b${facts.moonSign}\\b`, 'i').test(fullNarration)) {
    defects.push(`Narration never references user's verified Moon sign (${facts.moonSign}).`);
  }

  // Noon-chart honesty: if timeUnknown === true, must NEVER assert a Rising sign, Sun/Moon house, or houses_dial
  if (facts.timeUnknown) {
    const signAlt = [...VALID_SIGNS].join('|');
    const namePat = escapeRegExp(String(tour?.displayName || '').trim());
    const ownerAlt = namePat ? `your|${namePat}['\u2019]?s?` : 'your';
    const falseRisingRe = new RegExp(`\\b(?:${ownerAlt})\\s+(?:\\d+\u00b0\\s+)?(?:${signAlt})\\s+Rising\\b`, 'i');
    const falseHorizonRe = new RegExp(`\\blocked\\s+\\d+\u00b0\\s+(?:${signAlt})\\s+on the Eastern horizon`, 'i');
    const falseHouseClaimRe = /\b(?:lands|rests|sits|inside your)\s+(?:in\s+)?House\s+(?:[1-9]|1[0-2])\b/i;

    if (falseRisingRe.test(fullNarration) || falseHorizonRe.test(fullNarration)) {
      defects.push('timeUnknown=true chart falsely claimed a specific Rising sign on the Eastern horizon.');
    }
    if (falseHouseClaimRe.test(fullNarration)) {
      defects.push('timeUnknown=true chart falsely asserted a specific natal House number.');
    }
    if (!/\bNoon chart\b/i.test(fullNarration)) {
      defects.push('timeUnknown=true chart did not honestly explain Noon-chart handling.');
    }
    for (const s of allSteps) {
      for (const b of (s.beats || [])) {
        if (b?.collar?.mode === 'houses_dial') {
          defects.push(`${s.clipId}: emitted houses_dial collar mode even though timeUnknown=true.`);
        }
      }
    }
    // Check elementTally sums to 10 real planets (not 12 with fabricated Noon ASC/MC)
    if (facts.elementTally) {
      const sum = Object.values(facts.elementTally).reduce((a, b) => a + (Number(b) || 0), 0);
      if (sum > 10) {
        defects.push(`timeUnknown=true elementTally sums to ${sum} (> 10 planets), indicating fabricated Noon ASC/MC inclusion.`);
      }
    }
  } else if (facts.risingSign && VALID_SIGNS.has(facts.risingSign)) {
    if (!new RegExp(`\\b${facts.risingSign}\\b`, 'i').test(fullNarration)) {
      defects.push(`Exact birth-time chart never mentions user's verified Rising sign (${facts.risingSign}).`);
    }
  }

  // Orbital mechanics fact-lock: Earth is NOT on the inner lane relative to Mercury or Venus
  if (/Earth and (?:Mercury|Venus)[\s\S]{0,120}Earth zips past in the faster inner lane/i.test(fullNarration)) {
    defects.push('Orbital mechanics error: claimed Earth overtakes inferior planet (Mercury/Venus) on the inner lane.');
  }

  // Verify realDate beats strictly against chartFacts.verifiedDates (empty array FAILS CLOSED!)
  const verifiedDates = Array.isArray(facts.verifiedDates) ? facts.verifiedDates : [];
  let realDateBeatCount = 0;
  for (const s of allSteps) {
    for (const b of (s.beats || [])) {
      if (b?.realDate) {
        realDateBeatCount++;
        const isoDate = String(b.realDate.iso || '').slice(0, 10);
        const match = verifiedDates.find((vd) => vd.isoDate === isoDate && vd.transitPlanet === b.realDate.liveBody);
        if (!match) {
          defects.push(`${s.clipId}: realDate (${isoDate} / ${b.realDate.liveBody}) is not backed by chartFacts.verifiedDates.`);
        } else if (Number(match.orbDeg) > 0.65) {
          defects.push(`${s.clipId}: transit orb too loose (${match.orbDeg} deg > 0.65 deg) on ${isoDate}.`);
        }
      }
    }
  }

  if (tour?.mode === 'personal_chart_and_app_tour' && realDateBeatCount < 3) {
    defects.push(`Full personalized tour must include >= 3 realDate star-map jumps (found ${realDateBeatCount}).`);
  }

  return {
    tier: 2,
    name: 'Astronomical Ephemeris & Fact-Lock Meta-Auditor',
    pass: defects.length === 0,
    metrics: {
      sunSign: facts.sunSign,
      moonSign: facts.moonSign,
      risingSign: facts.risingSign,
      timeUnknown: Boolean(facts.timeUnknown),
      realDateBeatCount,
    },
    defects,
  };
}

function runTier3AudioAndSyncAudit(tour, audioArtifacts = []) {
  const defects = [];
  const clips = Array.isArray(audioArtifacts) ? audioArtifacts : [];
  const allSteps = (tour?.lessons || []).flatMap((l) => l.steps || []);
  const stepByClipId = new Map(allSteps.map((s) => [s.clipId, s]));

  // Tier 3 Visual-to-Script Stage Choreography Audit (Ensures every referenced sky element ACTUALLY happens on screen!)
  let missingStageCount = 0;
  for (const s of allSteps) {
    for (let bi = 0; bi < (s.beats || []).length; bi++) {
      const b = s.beats[bi];
      const hasPortal = b?.portal?.kind && b.portal.kind !== 'off';
      const hasRealDate = Boolean(b?.realDate);
      if (tour?.mode === 'personal_chart_and_app_tour' && !hasPortal && !hasRealDate) {
        if (!b.stage || typeof b.stage !== 'object') {
          missingStageCount++;
          defects.push(`${s.clipId} beat ${bi}: missing declarative stage object for non-portal sky choreography.`);
        } else {
          const chalkLower = String(b.chalk || '').toLowerCase();
          if (/\bblue rings?\b|\bcyan\b/i.test(chalkLower) && (!b.stage.forceCyanRings || Number(b.stage.revealStage ?? 0) < 2)) {
            defects.push(`${s.clipId} beat ${bi}: script/chalk references glowing blue rings without stage.forceCyanRings=true & revealStage>=2.`);
          }
          if (/\bgold diamonds? lock\b/i.test(chalkLower) && (Number(b.stage.revealStage) !== 1 || !b.stage.natalIgnitePulse)) {
            defects.push(`${s.clipId} beat ${bi}: gold-diamonds-only beat must lock revealStage=1 & natalIgnitePulse=true.`);
          }
        }
      }
    }
  }

  if (!clips.length) {
    let missingAnchors = 0;
    for (const s of allSteps) {
      for (const b of (s.beats || [])) {
        if (!b.anchorPhrase || !String(b.anchorPhrase).trim()) missingAnchors++;
      }
    }
    if (missingAnchors > 0) {
      defects.push(`${missingAnchors} beat(s) missing anchorPhrase required for gemini-transcribe-1 word-level sync.`);
    }
    return {
      tier: 3,
      name: 'Audio Integrity, Visual-Stage & Beat-Sync Enforcer',
      pass: defects.length === 0,
      metrics: { clipsAudited: 0, mode: 'pre_synthesis_anchors', missingAnchors, missingStageCount },
      defects,
    };
  }

  for (const clip of clips) {
    const id = clip?.clipId || 'unknown';
    // Strict voice lock: BOTH voice and voiceId (when present) MUST match Leda / leda-v1
    if ((clip.voice && clip.voice !== 'Leda') || (clip.voiceId && clip.voiceId !== 'leda-v1')) {
      defects.push(`${id}: voice drift detected (voice="${clip.voice}", voiceId="${clip.voiceId}"); must stay locked to Leda / leda-v1.`);
    }
    if (!Number.isFinite(Number(clip.durationSec)) || Number(clip.durationSec) < 4.0) {
      defects.push(`${id}: invalid or truncated audio duration (${clip.durationSec}s).`);
    }
    if (clip.wavMetrics && (clip.wavMetrics.isSilent || !clip.wavMetrics.valid)) {
      defects.push(`${id}: synthesized WAV failed audio energy/integrity check.`);
    }

    const matchingStep = stepByClipId.get(id);
    const expectedBeats = Array.isArray(matchingStep?.beats) ? matchingStep.beats.length : 0;
    const aligned = Array.isArray(clip.alignedBeats) ? clip.alignedBeats : [];

    if (expectedBeats > 0 && aligned.length === 0) {
      defects.push(`${id}: missing alignedBeats for synthesized clip (expected ${expectedBeats} aligned beats).`);
    } else if (aligned.length > 0) {
      let prev = -1;
      let matched = 0;
      for (const ab of aligned) {
        if (!Number.isFinite(Number(ab.atFrac)) || ab.atFrac <= prev || ab.atFrac > 0.95) {
          defects.push(`${id}: alignedBeats monotonicity/range violation at beat ${ab.index} (${ab.atFrac}).`);
        }
        if (ab.matched) matched++;
        prev = Number(ab.atFrac);
      }
      const ratio = matched / aligned.length;
      if (ratio < 0.6) {
        defects.push(`${id}: poor audio-to-beat alignment (${matched}/${aligned.length} beats matched, ratio ${ratio.toFixed(2)} < 0.60).`);
      }
    }
  }

  return {
    tier: 3,
    name: 'Audio Integrity & Beat-Sync Enforcer',
    pass: defects.length === 0,
    metrics: { clipsAudited: clips.length, mode: 'post_synthesis_audio' },
    defects,
  };
}

function runTier4ExecutivePromptOverseer(tour, tier1, tier2, tier3) {
  const defects = [];
  const lessons = Array.isArray(tour?.lessons) ? tour.lessons : [];
  const allSteps = lessons.flatMap((l) => l.steps || []);
  const fullText = allSteps.map((s) => s.narrationScript || '').join('\n');

  if (!tier1.pass) defects.push(`Tier 1 VETO unresolved (${tier1.defects.length} defect(s)).`);
  if (!tier2.pass) defects.push(`Tier 2 VETO unresolved (${tier2.defects.length} defect(s)).`);
  if (!tier3.pass) defects.push(`Tier 3 VETO unresolved (${tier3.defects.length} defect(s)).`);

  // Unicode-safe name adherence check (handles José, 美咲, Dr. Patel, Chris, etc.)
  const name = String(tour?.displayName || '').trim();
  if (name && !containsUnicodeWord(fullText, name)) {
    defects.push(`Prompt Adherence Failure: User name "${name}" was provided but never spoken in narration.`);
  }

  if (tour?.mode === 'personal_chart_and_app_tour') {
    const appChecks = [
      { key: 'Tonight / Birth Sky toggle', re: /\bTonight\b.*\bBirth Sky\b/i },
      { key: 'Daily Reading & 30-Day Outlook/Timeline', re: /\bDaily Reading\b|\b30\s*Days?\b|\bMonthly Outlook\b/i },
      { key: 'Brass Compass / Sky Veils / Themes', re: /\bBrass Compass\b/i },
      { key: 'On-Device Privacy Shield', re: /\bprivately on your device\b|\bon your device\b/i },
    ];
    for (const chk of appChecks) {
      if (!chk.re.test(fullText)) {
        defects.push(`Prompt Adherence Failure: Missing app-usage instruction for "${chk.key}".`);
      }
    }
  }

  const bannedJargon = [/\bIAU\b/, /\bJ2000\b/, /\bephemeris\b/i, /\bFOV\b/, /\borb\b/i];
  for (const re of bannedJargon) {
    if (re.test(fullText)) {
      defects.push(`Pedagogy Quality Failure: Unintroduced technical jargon matched ${re} in spoken narration.`);
    }
  }

  // Verify visual-to-script stage contracts across ALL modular chapters (including Elements, Precession & App Tour!)
  const m1s1 = allSteps.find((s) => s.clipId === 'personal_m1_1');
  const m1s3 = allSteps.find((s) => s.clipId === 'personal_m1_3');
  const elemStep = allSteps.find((s) => s.diagramKind === 'elements_triad');
  const precStep = allSteps.find((s) => s.diagramKind === 'precession_wobble');
  const appToolsStep = allSteps.find((s) => s.focusHint === 'app_walkthrough_tools');
  const sunSign = tour?.chartFacts?.sunSign;
  const moonSign = tour?.chartFacts?.moonSign;
  if (m1s1 && sunSign) {
    const b0 = m1s1.beats?.[0];
    const b1 = m1s1.beats?.[1];
    const b2 = m1s1.beats?.[2];
    const b3 = m1s1.beats?.[3];
    if (!b0?.stage?.highlightConstellations?.includes(sunSign)) {
      defects.push(`personal_m1_1 beat 0 fails to light up user's Sun constellation (${sunSign}) when narrating ${sunSign} horoscope.`);
    }
    if (!b1?.stage?.highlightConstellations?.includes(sunSign) || (moonSign && !b1?.stage?.highlightConstellations?.includes(moonSign))) {
      defects.push(`personal_m1_1 beat 1 fails to light up Sun/Moon constellations (${sunSign}/${moonSign}) during gold-diamonds snapshot.`);
    }
    if (b1?.stage?.revealStage !== 1 || !b1?.stage?.natalIgnitePulse) {
      defects.push(`personal_m1_1 beat 1 must isolate pulsing gold diamonds only (revealStage=1, natalIgnitePulse=true).`);
    }
    if (!b2?.stage?.forceCyanRings || !b2?.stage?.rotateToLivePlanets || Number(b2?.stage?.revealStage) < 2) {
      defects.push(`personal_m1_1 beat 2 must rotate live planets above horizon and force glowing cyan rings (forceCyanRings=true, rotateToLivePlanets=true, revealStage>=2).`);
    }
    if (!b3?.stage?.useDailyTransitBeam || Number(b3?.stage?.revealStage) < 3) {
      defects.push(`personal_m1_1 beat 3 must animate a real live transit beam (useDailyTransitBeam=true, revealStage>=3).`);
    }
  }
  if (m1s3 && !tour?.timeUnknown && !tour?.chartFacts?.timeUnknown) {
    if (!m1s3.beats?.[0]?.stage?.risingOnEast) {
      defects.push('personal_m1_3 beat 0 must set stage.risingOnEast=true so Rising sign sits on Eastern Horizon.');
    }
  }
  if (elemStep) {
    if (elemStep.beats?.[0]?.stage?.mode !== 'elements' || (elemStep.beats?.[0]?.camera?.zoom ?? 1) > 1.05) {
      defects.push(`${elemStep.clipId} beat 0 must zoom out (zoom<=1.0) and render 3D elements triad (mode="elements").`);
    }
  }
  if (tour?.mode === 'personal_chart_and_app_tour' && !precStep) {
    defects.push('Full personalized tour is missing Signs vs. Stars (Precession) module.');
  }
  if (appToolsStep) {
    if (appToolsStep.beats?.[0]?.stage?.mode !== 'aspect') {
      defects.push(`${appToolsStep.clipId} beat 0 must render real Brass Compass geometry (stage.mode="aspect").`);
    }
  }

  // Micro-duration & aspect_hinge stage completeness audit across ALL personalized steps
  if (tour?.mode === 'personal_chart_and_app_tour') {
    for (const s of allSteps) {
      const bs = Array.isArray(s.beats) ? s.beats : [];
      const dur = Number(s.estSec) || 0;
      for (let bi = 0; bi < bs.length; bi++) {
        const startF = Number(bs[bi].atFrac ?? 0);
        const endF = bi + 1 < bs.length ? Number(bs[bi + 1].atFrac ?? 1) : 1.0;
        const spanF = endF - startF;
        const spanSec = dur > 0 ? spanF * dur : 99;
        const minSpanF = bs.length > 8 ? 0.04 : 0.055;
        if (spanF < minSpanF || spanSec < 2.1) {
          defects.push(`${s.clipId} beat ${bi}: micro-duration (${spanSec.toFixed(2)}s / ${(spanF * 100).toFixed(1)}%) — beat is barely on screen.`);
        }
      }
      const scriptLower = String(s.narrationScript || '').toLowerCase();
      const hasHinge = bs.some((b) => b?.portal?.kind === 'aspect_hinge');
      if (hasHinge && scriptLower.includes('blue hand') && !bs.some((b) => b?.portal?.storyStage === 'blue_arm')) {
        defects.push(`${s.clipId}: narration references "blue hand" on Sky Compass without storyStage="blue_arm".`);
      }
      if (hasHinge && scriptLower.includes('glide clockwise') && !bs.some((b) => b?.portal?.storyStage === 'arc_chords')) {
        defects.push(`${s.clipId}: narration references "glide clockwise" on Sky Compass without storyStage="arc_chords".`);
      }
    }
  }

  return {
    tier: 4,
    name: 'Executive Prompt-Adherence, Accuracy & Quality Overseer',
    pass: defects.length === 0,
    verdict: defects.length === 0 ? 'PASS' : 'VETO',
    defects,
  };
}

function runFourLevelGuideQA(tour, { audioArtifacts = [] } = {}) {
  const tier1 = runTier1SchemaAndLeakAudit(tour);
  const tier2 = runTier2AstronomicalFactLockAudit(tour);
  const tier3 = runTier3AudioAndSyncAudit(tour, audioArtifacts);
  const tier4 = runTier4ExecutivePromptOverseer(tour, tier1, tier2, tier3);

  const allPassed = tier1.pass && tier2.pass && tier3.pass && tier4.pass;
  return {
    verdict: allPassed ? 'PASS' : 'VETO',
    passed: allPassed,
    auditedAt: new Date().toISOString(),
    tiers: [tier1, tier2, tier3, tier4],
    totalDefects: tier1.defects.length + tier2.defects.length + tier3.defects.length + tier4.defects.length,
  };
}

module.exports = {
  STRICT_CACHE_KEY_RE,
  STRICT_SIGNATURE_RE,
  runTier1SchemaAndLeakAudit,
  runTier2AstronomicalFactLockAudit,
  runTier3AudioAndSyncAudit,
  runTier4ExecutivePromptOverseer,
  runFourLevelGuideQA,
};
