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
const NON_IAU_ZODIAC_MAP = Object.freeze({
  Scorpio: 'Scorpius',
  Capricorn: 'Capricornus',
});
const SIGN_ALT = [...VALID_SIGNS].join('|');
const VALID_NATAL_FOCUS_BODIES = new Set([
  ...VALID_PLANETS,
  'Rising', 'Ascendant', 'Descendant', 'MC', 'Midheaven', 'IC', 'North Node', 'South Node',
]);
const ASPECT_MAX_ORB_LOWER = Object.freeze({
  conjunction: 8.0,
  opposition: 8.0,
  trine: 7.0,
  square: 7.0,
  sextile: 6.0,
});

const STATIC_FOCUS_TOKENS = new Set([
  'center', 'natal_core', 'live_planets', 'transit_beam', 'moon',
  'outer_pair', 'horizon:east', 'aspect_hinge', 'aspect_pair', 'precession_wedge',
]);

const STRICT_CACHE_KEY_RE = /^leda_[a-f0-9]{8,32}:[a-zA-Z0-9_-]{2,40}:[a-zA-Z0-9_-]{2,40}:[a-zA-Z0-9_-]{2,64}$/;
const STRICT_SIGNATURE_RE = /^leda_[a-f0-9]{8,32}$/;

/**
 * Law 2 strict numeric parser: never coerces null, undefined, booleans,
 * empty strings, or objects to 0.
 */
function toFiniteNumberOrNull(value) {
  if (value === null || value === undefined || typeof value === 'boolean' || typeof value === 'object') {
    return null;
  }
  if (typeof value === 'string' && value.trim() === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? (Object.is(n, -0) ? 0 : n) : null;
}

function parseWholeDegOrNull(raw) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? Math.floor(raw) : null;
  }
  const m = String(raw).trim().match(/^(\d{1,2})\s*(?:\u00b0|deg(?:ree)?s?)?/i);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) ? n : null;
}

function isExplicitNatalPrefix(prefix) {
  if (/(?:today|tonight|month|sky|earth|week|year)['\u2019]s\s+(?:live\s+)?$/i.test(prefix)) {
    return false;
  }
  if (/\b(?:live|transiting|tonight['\u2019]s|today['\u2019]s|current(?:ly)?|upcoming)\b[^.!?;]{0,48}\bchart\s+is\s+$/i.test(prefix)) {
    return false;
  }
  return /\b(?:natal|birth|your)\s+(?:chart['\u2019]s\s+)?$/i.test(prefix) ||
    /\b(?:your|natal|birth)\s+(?:(?:birth|natal)\s+)?(?:chart|sky)\s+(?:carries|holds|has|places|features|anchors|keeps|contains|shows)\s+$/i.test(prefix) ||
    /(?:['\u2019]s)\s+(?:natal\s+|birth\s+)?$/i.test(prefix);
}

function isTransitOrHypotheticalPrefix(text, matchIndex) {
  const prefix = text.slice(Math.max(0, matchIndex - 56), matchIndex);
  if (isExplicitNatalPrefix(prefix)) {
    return false;
  }
  // Explicit live/transit/lunation/hypothetical prefix
  if (/\b(?:live|transiting|tonight['\u2019]s(?:\s+live)?|today['\u2019]s(?:\s+live)?|current(?:ly)?|upcoming|new|full|first\s+quarter|last\s+quarter|quarter|waxing|waning|crescent|gibbous|hypothetical|same|exact\s+same|imagine(?:\s+sliding|\s+moving)?|sliding|moving|move|if|gliding|passing|watch|slow\s+outer(?:\s+giant)?|outer\s+giant|overhead|for\s+example|say\s+a|like\s+a)\s+(?:the\s+|a\s+|an\s+|that\s+|exact\s+|same\s+)*$/i.test(prefix)) {
    return true;
  }
  // Live/ambient clause like "and the Moon in Taurus", "while the Sun glides in Capricorn", "with the Moon in Pisces"
  if (/\b(?:and|while|with|as|when)\s+the\s+$/i.test(prefix)) {
    return true;
  }
  // Standalone "<Body> in <Sign>" right after a live/today/tonight/month/date/sky context within the same clause
  if (/(?:live|today|tonight|this\s+month|right\s+now|next\s+month|glides|moves|shifts|stations?|retrograde|overhead|throughout|step\s+outside|sky\s+for|slow\s+outer\s+planets|fast\s+inner\s+planets|outer\s+planets\s+like|moving\s+planets|on\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2})[^.!?;]{0,68}$/i.test(prefix)) {
    return true;
  }
  return false;
}

const CLAIM_BODY_ALT = 'Sun|Moon|Mercury|Venus|Mars|Jupiter|Saturn|Uranus|Neptune|Pluto|Rising|Ascendant|Midheaven';
const ORDINAL_TO_HOUSE = Object.freeze({
  '1st': 1, first: 1,
  '2nd': 2, second: 2,
  '3rd': 3, third: 3,
  '4th': 4, fourth: 4,
  '5th': 5, fifth: 5,
  '6th': 6, sixth: 6,
  '7th': 7, seventh: 7,
  '8th': 8, eighth: 8,
  '9th': 9, ninth: 9,
  '10th': 10, tenth: 10,
  '11th': 11, eleventh: 11,
  '12th': 12, twelfth: 12,
});

function canonicalClaimBody(raw) {
  const lower = String(raw || '').trim().toLowerCase();
  if (lower === 'ascendant' || lower === 'rising') return 'Rising';
  if (lower === 'midheaven' || lower === 'mc') return 'Midheaven';
  if (!lower) return '';
  return lower[0].toUpperCase() + lower.slice(1);
}

/**
 * Extract natal body-to-sign (and optional explicit degree) claims from spoken
 * narration across ALL 10 planets (Sun..Pluto) + Rising/Ascendant + Midheaven,
 * while ignoring live transit / lunation / hypothetical comparisons.
 */
function extractNatalBodySignClaims(text) {
  const src = String(text || '');
  const claims = [];
  const signCanon = new Map([...VALID_SIGNS].map((s) => [s.toLowerCase(), s]));

  // Pattern A: "[23°] <Sign> <Sun|Moon|...|Pluto|Rising|Ascendant|Midheaven>"
  const reBefore = new RegExp(`(?:(\\d{1,2})\\s*\\u00b0\\s+)?\\b(${SIGN_ALT})\\s+(${CLAIM_BODY_ALT})\\b`, 'gi');
  let m;
  while ((m = reBefore.exec(src)) !== null) {
    if (isTransitOrHypotheticalPrefix(src, m.index)) continue;
    const deg = m[1] != null ? toFiniteNumberOrNull(m[1]) : null;
    const sign = signCanon.get(m[2].toLowerCase());
    const body = canonicalClaimBody(m[3]);
    claims.push({ body, sign, deg, snippet: m[0] });
  }

  // Pattern B: "<Body> [sign] [verb] (in|at) [23°] <Sign>"
  const reAfter = new RegExp(
    `\\b(${CLAIM_BODY_ALT})(?:\\s+sign)?\\s+(?:(?:shines|glows|sits|lands|rests|stands|is|lies|holds|burns|moves)\\s+)?(?:in|at)\\s+(?:(\\d{1,2})\\s*\\u00b0\\s+)?(${SIGN_ALT})\\b`,
    'gi'
  );
  while ((m = reAfter.exec(src)) !== null) {
    const prefix = src.slice(Math.max(0, m.index - 56), m.index);
    const explicitNatal = isExplicitNatalPrefix(prefix);
    if (!explicitNatal && isTransitOrHypotheticalPrefix(src, m.index)) continue;
    const afterClause = src.slice(Math.max(0, m.index - 24), m.index + m[0].length + 34);
    if (!explicitNatal && /\b(?:currently|right\s+now|today|tonight|forming\s+a|locks?\s+into|stations?|turns?\s+direct)\b/i.test(afterClause)) continue;
    const body = canonicalClaimBody(m[1]);
    const deg = m[2] != null ? toFiniteNumberOrNull(m[2]) : null;
    const sign = signCanon.get(m[3].toLowerCase());
    claims.push({ body, sign, deg, snippet: m[0] });
  }

  // Pattern C: "(Rising sign|Ascendant|Midheaven) is [11°] <Sign>"
  const reAngleIs = new RegExp(`\\b(Rising\\s+sign|Ascendant|Midheaven)\\s+is\\s+(?:(\\d{1,2})\\s*\\u00b0\\s+)?(${SIGN_ALT})\\b`, 'gi');
  while ((m = reAngleIs.exec(src)) !== null) {
    if (isTransitOrHypotheticalPrefix(src, m.index)) continue;
    const body = /midheaven/i.test(m[1]) ? 'Midheaven' : 'Rising';
    const deg = m[2] != null ? toFiniteNumberOrNull(m[2]) : null;
    const sign = signCanon.get(m[3].toLowerCase());
    claims.push({ body, sign, deg, snippet: m[0] });
  }

  // Pattern D: "locked [11°] <Sign> on the Eastern horizon"
  const reHorizon = new RegExp(`\\blocked\\s+(?:(\\d{1,2})\\s*\\u00b0\\s+)?(${SIGN_ALT})\\s+on\\s+the\\s+Eastern\\s+horizon\\b`, 'gi');
  while ((m = reHorizon.exec(src)) !== null) {
    const deg = m[1] != null ? toFiniteNumberOrNull(m[1]) : null;
    const sign = signCanon.get(m[2].toLowerCase());
    claims.push({ body: 'Rising', sign, deg, snippet: m[0] });
  }

  // Pattern E: "[11°] <Sign> (rises|rose|stood) on the Eastern horizon"
  const reRisesHorizon = new RegExp(`(?:(\\d{1,2})\\s*\\u00b0\\s+)?\\b(${SIGN_ALT})\\s+(?:rises|rose|stood)\\s+on\\s+the\\s+eastern\\s+horizon\\b`, 'gi');
  while ((m = reRisesHorizon.exec(src)) !== null) {
    if (isTransitOrHypotheticalPrefix(src, m.index)) continue;
    const deg = m[1] != null ? toFiniteNumberOrNull(m[1]) : null;
    const sign = signCanon.get(m[2].toLowerCase());
    claims.push({ body: 'Rising', sign, deg, snippet: m[0] });
  }

  return claims;
}

/**
 * Extract live-sky transit body-to-sign claims:
 *   1. Explicit live prefix: "Live <Body> in <Sign>", "Tonight's live <Body> in <Sign>"
 *   2. Temporal-cue clause without an explicit natal prefix or hypothetical/future cue:
 *      "Mars in Pisces today", "Currently Mars sits in Pisces", "Mars glows in Pisces right now"
 */
function extractLiveBodySignClaims(text) {
  const src = String(text || '');
  const claims = [];
  const seenSpans = new Set();
  const signCanon = new Map([...VALID_SIGNS].map((s) => [s.toLowerCase(), s]));
  const planetAlt = [...VALID_PLANETS].join('|');

  // Pattern 1: Explicit live/transiting prefix
  const reLive = new RegExp(
    `\\b(?:live|transiting|tonight['\\u2019]s(?:\\s+live)?|today['\\u2019]s(?:\\s+live)?)\\s+(${planetAlt})\\s+(?:(?:shines|glows|sits|lands|rests|stands|is|glides|moves)\\s+)?(?:in|at)\\s+(?:(\\d{1,2})\\s*\\u00b0\\s+)?(${SIGN_ALT})\\b`,
    'gi'
  );
  let m;
  while ((m = reLive.exec(src)) !== null) {
    const body = canonicalClaimBody(m[1]);
    const deg = m[2] != null ? toFiniteNumberOrNull(m[2]) : null;
    const sign = signCanon.get(m[3].toLowerCase());
    const bodyStart = m.index + m[0].toLowerCase().indexOf(m[1].toLowerCase());
    const spanKey = `${bodyStart}:${body}:${sign}`;
    seenSpans.add(spanKey);
    claims.push({ body, sign, deg, snippet: m[0] });
  }

  // Pattern 2: Temporal-cue clause ("today", "tonight", "currently", "right now") without explicit natal prefix
  const reTemporal = new RegExp(
    `\\b(${planetAlt})\\s+(?:(?:shines|glows|sits|lands|rests|stands|is|glides|moves)\\s+)?(?:in|at)\\s+(?:(\\d{1,2})\\s*\\u00b0\\s+)?(${SIGN_ALT})\\b`,
    'gi'
  );
  const hypotheticalOrFutureRe = /\b(?:imagine|sliding|hypothetical|if|say\s+a|like\s+a|for\s+example|suppose|next\s+month|next\s+week|upcoming|in\s+the\s+coming|on\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2})\b/i;
  const temporalCueRe = /\b(?:today|tonight|currently|right\s+now)\b/i;
  while ((m = reTemporal.exec(src)) !== null) {
    const prefix = src.slice(Math.max(0, m.index - 56), m.index);
    if (isExplicitNatalPrefix(prefix)) continue;
    const body = canonicalClaimBody(m[1]);
    const deg = m[2] != null ? toFiniteNumberOrNull(m[2]) : null;
    const sign = signCanon.get(m[3].toLowerCase());
    const spanKey = `${m.index}:${body}:${sign}`;
    if (seenSpans.has(spanKey)) continue;

    // Inspect same-sentence clause before & after the match (stops at sentence punctuation)
    const rawBefore = src.slice(Math.max(0, m.index - 56), m.index);
    const clauseBefore = rawBefore.split(/[.!?;]/).pop() || '';
    const rawAfter = src.slice(m.index + m[0].length, m.index + m[0].length + 40);
    const clauseAfter = rawAfter.split(/[.!?;]/)[0] || '';
    if (hypotheticalOrFutureRe.test(clauseBefore) || hypotheticalOrFutureRe.test(clauseAfter)) continue;
    if (!temporalCueRe.test(clauseBefore) && !temporalCueRe.test(clauseAfter)) continue;

    seenSpans.add(spanKey);
    claims.push({ body, sign, deg, snippet: m[0] });
  }

  return claims;
}

/**
 * Extract timed-chart natal House number claims for specific bodies
 * (e.g. "your Sun in House 4", "natal Moon in the 7th house").
 */
function extractNatalHouseClaims(text) {
  const src = String(text || '');
  const claims = [];
  const planetAlt = [...VALID_PLANETS].join('|');
  const reHouse = new RegExp(
    `\\b(${planetAlt})(?:\\s+(?:in|at)\\s+(?:\\d{1,2}\\s*\\u00b0\\s+)?(?:${SIGN_ALT}))?\\s+(?:(?:shines|glows|sits|lands|rests|stands|is|lies|holds|burns|falls)\\s+)?in\\s+(?:your\\s+|the\\s+)?(?:House\\s+(1[0-2]|[1-9])|(1st|2nd|3rd|[4-9]th|1[0-2]th|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth)\\s+house)\\b`,
    'gi'
  );
  let m;
  while ((m = reHouse.exec(src)) !== null) {
    const prefix = src.slice(Math.max(0, m.index - 44), m.index);
    if (/\b(?:live|transiting|tonight['\u2019]s|today['\u2019]s|moving|gliding|activating|passing|hypothetical|if)\s*$/i.test(prefix)) {
      continue;
    }
    const body = canonicalClaimBody(m[1]);
    const house = m[2] ? Number(m[2]) : ORDINAL_TO_HOUSE[String(m[3] || '').toLowerCase()] || null;
    if (house !== null) {
      claims.push({ body, house, snippet: m[0] });
    }
  }
  return claims;
}

/**
 * Extract retrograde status claims ("natal Mercury is retrograde", "your retrograde Saturn",
 * "live Jupiter is retrograde") while ignoring negated statements ("not retrograde", "direct").
 */
function extractRetrogradeClaims(text) {
  const src = String(text || '');
  const claims = [];
  const planetAlt = 'Mercury|Venus|Mars|Jupiter|Saturn|Uranus|Neptune|Pluto';

  // Natal retrograde claims: "(natal|birth|your) <Planet> [is|was|sits] retrograde" OR "(natal|birth|your) retrograde <Planet>"
  const reNatalRx1 = new RegExp(
    `\\b(?:natal|birth|your)\\s+(${planetAlt})\\s+(?:is|was|sits|rests)?\\s*retrograde\\b`,
    'gi'
  );
  let m;
  while ((m = reNatalRx1.exec(src)) !== null) {
    if (/\b(?:not|never|no|isn['\u2019]t|wasn['\u2019]t)\s+retrograde\b/i.test(m[0])) continue;
    claims.push({ scope: 'natal', body: canonicalClaimBody(m[1]), snippet: m[0] });
  }
  const reNatalRx2 = new RegExp(
    `\\b(?:natal|birth|your)\\s+retrograde\\s+(${planetAlt})\\b`,
    'gi'
  );
  while ((m = reNatalRx2.exec(src)) !== null) {
    claims.push({ scope: 'natal', body: canonicalClaimBody(m[1]), snippet: m[0] });
  }

  // Live retrograde claims: "(live|currently|right now|today|tonight) ... <Planet> is retrograde"
  const reLiveRx = new RegExp(
    `\\b(?:live|currently|right\\s+now|today|tonight)\\s+(${planetAlt})\\s+(?:is|gliding|moving)\\s+retrograde\\b`,
    'gi'
  );
  while ((m = reLiveRx.exec(src)) !== null) {
    claims.push({ scope: 'live', body: canonicalClaimBody(m[1]), snippet: m[0] });
  }
  return claims;
}

function resolveExpectedNatalBody(facts, body) {
  if (!facts || typeof facts !== 'object') return null;
  const nb = facts.natalBodies && typeof facts.natalBodies === 'object' ? facts.natalBodies[body] : null;
  const lower = body.toLowerCase();
  const signKey = body === 'Rising' ? 'risingSign' : (body === 'Midheaven' ? 'mcSign' : `${lower}Sign`);
  const degKey = body === 'Rising' ? 'risingDeg' : (body === 'Midheaven' ? 'mcDeg' : `${lower}Deg`);
  const houseKey = body === 'Sun' ? 'sunHouse' : (body === 'Moon' ? 'moonHouse' : `${lower}House`);
  const sign = (nb && typeof nb.sign === 'string' && nb.sign.trim()) || (typeof facts[signKey] === 'string' && facts[signKey].trim()) || null;
  const deg = parseWholeDegOrNull(nb?.deg ?? facts[degKey]);
  const house = toFiniteNumberOrNull(nb?.house ?? facts[houseKey]);
  if (!sign && deg === null && house === null) return null;
  return { sign, deg, house: house !== null ? Math.round(house) : null };
}

function isValidFocus(focus) {
  if (typeof focus !== 'string' || !focus.trim()) return false;
  if (STATIC_FOCUS_TOKENS.has(focus)) return true;
  if (focus.startsWith('planet:')) return VALID_PLANETS.has(focus.slice(7));
  if (focus.startsWith('natal:')) return VALID_NATAL_FOCUS_BODIES.has(focus.slice(6));
  if (focus.startsWith('constellation:')) return /^[A-Za-z][A-Za-z0-9\s-]{1,40}$/.test(focus.slice(14).trim());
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
  const sessionYear = toFiniteNumberOrNull(String(tour?.dateStr || new Date().toISOString().slice(0, 4)).slice(0, 4)) || 2026;
  const monthAlt = 'JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC|January|February|March|April|May|June|July|August|September|October|November|December';
  const yearCapture = '(18\\d{2}|19\\d{2}|20\\d{2})';
  const explicitBirthDatePatterns = [
    new RegExp(
      `\\b(?:born\\s+(?:on|in)?|birth\\s*date|birthdate|birthday|date\\s+of\\s+birth|dob)\\s*(?:is|was|:|of|on)?\\s*(?:(?:${monthAlt})\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s*${yearCapture}|\\d{1,2}(?:st|nd|rd|th)?\\s+(?:${monthAlt}),?\\s+${yearCapture}|${yearCapture}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\\d|3[01])|${yearCapture})\\b`,
      'gi'
    ),
  ];
  const historicalDatePatterns = [
    new RegExp(`\\b(?:${monthAlt})\\s+\\d{1,2}(?:st|nd|rd|th)?,\\s*${yearCapture}\\b`, 'gi'),
    new RegExp(`\\b\\d{1,2}(?:st|nd|rd|th)?\\s+(?:${monthAlt}),?\\s+${yearCapture}\\b`, 'gi'),
    new RegExp(`\\b${yearCapture}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\\d|3[01])\\b`, 'g'),
  ];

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
      const estSecNum = toFiniteNumberOrNull(step?.estSec);
      if (estSecNum === null || estSecNum < 5) {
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
      let foundBirthDatePii = false;
      for (const birthCtxRe of explicitBirthDatePatterns) {
        for (const birthLeak of combinedText.matchAll(birthCtxRe)) {
          const leakedYear = toFiniteNumberOrNull(birthLeak[1] || birthLeak[2] || birthLeak[3] || birthLeak[4]);
          if (leakedYear !== null && leakedYear <= sessionYear) {
            defects.push(`${tag}: Zero-DB-PII violation — explicit birth date phrase "${birthLeak[0]}" embedded in manifest.`);
            foundBirthDatePii = true;
            break;
          }
        }
        if (foundBirthDatePii) break;
      }
      if (!foundBirthDatePii) {
        for (const histRe of historicalDatePatterns) {
          for (const birthLeak of combinedText.matchAll(histRe)) {
            const leakedYear = toFiniteNumberOrNull(birthLeak[1]);
            if (leakedYear !== null && leakedYear <= sessionYear - 1) {
              defects.push(`${tag}: Zero-DB-PII violation — raw historical birth date "${birthLeak[0]}" embedded in manifest.`);
              foundBirthDatePii = true;
              break;
            }
          }
          if (foundBirthDatePii) break;
        }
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
        const atFracNum = toFiniteNumberOrNull(beat?.atFrac);
        if (atFracNum === null || atFracNum < 0 || atFracNum > 0.96) {
          defects.push(`${bTag}: atFrac out of [0, 0.96] (${beat?.atFrac}).`);
        } else if (atFracNum <= prevFrac) {
          defects.push(`${bTag}: atFrac not strictly increasing (${beat.atFrac} <= ${prevFrac}).`);
        }
        if (atFracNum !== null) prevFrac = atFracNum;

        if (!beat?.camera || !isValidFocus(beat.camera.focus)) {
          defects.push(`${bTag}: invalid camera.focus "${beat?.camera?.focus}".`);
        }
        const zoom = toFiniteNumberOrNull(beat?.camera?.zoom);
        if (zoom === null || zoom < 1.0 || zoom > 2.6) {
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

  const natalClaims = extractNatalBodySignClaims(fullNarration);
  const sunClaims = natalClaims.filter((c) => c.body === 'Sun');
  const moonClaims = natalClaims.filter((c) => c.body === 'Moon');
  const risingClaims = natalClaims.filter((c) => c.body === 'Rising');

  const expectedSunDeg = parseWholeDegOrNull(facts.sunDeg);
  const expectedMoonDeg = parseWholeDegOrNull(facts.moonDeg);
  const expectedRisingDeg = parseWholeDegOrNull(facts.risingDeg);

  // Paired body-to-sign presence & swap/contradiction verification
  if (!sunClaims.some((c) => c.sign === facts.sunSign)) {
    defects.push(`Narration never pairs user's Sun with verified Sun sign (${facts.sunSign}).`);
  }
  for (const sc of sunClaims) {
    if (sc.sign !== facts.sunSign) {
      defects.push(`Narration contradicted verified Sun sign (${facts.sunSign}) with "${sc.snippet}".`);
    }
    if (sc.deg !== null && expectedSunDeg !== null && sc.deg !== expectedSunDeg) {
      defects.push(`Narration stated wrong Sun degree (${sc.deg}\u00b0 vs verified ${expectedSunDeg}\u00b0) in "${sc.snippet}".`);
    }
  }

  if (!moonClaims.some((c) => c.sign === facts.moonSign)) {
    defects.push(`Narration never pairs user's Moon with verified Moon sign (${facts.moonSign}).`);
  }
  for (const mc of moonClaims) {
    if (mc.sign !== facts.moonSign) {
      defects.push(`Narration contradicted verified Moon sign (${facts.moonSign}) with "${mc.snippet}".`);
    }
    if (mc.deg !== null && expectedMoonDeg !== null && mc.deg !== expectedMoonDeg) {
      defects.push(`Narration stated wrong Moon degree (${mc.deg}\u00b0 vs verified ${expectedMoonDeg}\u00b0) in "${mc.snippet}".`);
    }
  }

  // Noon-chart honesty: if timeUnknown === true, must NEVER assert a Rising sign, Sun/Moon house, or houses_dial
  if (facts.timeUnknown) {
    for (const forbiddenKey of ['risingSign', 'risingDeg', 'mcSign', 'mcDeg', 'sunHouse', 'moonHouse']) {
      const val = facts[forbiddenKey];
      if (val !== null && val !== undefined && String(val).trim() !== '') {
        defects.push(`timeUnknown=true chartFacts illegally contains ${forbiddenKey} ("${val}").`);
      }
    }
    const namePat = escapeRegExp(String(tour?.displayName || '').trim());
    const ownerAlt = namePat ? `your|${namePat}['\u2019]?s?` : 'your';
    const falseRisingRe = new RegExp(`\\b(?:(?:${ownerAlt})\\s+(?:\\d+\\u00b0\\s+)?)?(?:${SIGN_ALT})\\s+(?:Rising|Ascendant)\\b`, 'i');
    const falseRisingAfterRe = new RegExp(`\\b(?:Ascendant|Rising(?:\\s+sign)?)\\s+(?:is|in)\\s+(?:\\d+\\u00b0\\s+)?(?:${SIGN_ALT})\\b`, 'i');
    const falseHorizonRe = new RegExp(`\\blocked\\s+(?:\\d+\\u00b0\\s+)?(?:${SIGN_ALT})\\s+on\\s+the\\s+Eastern\\s+horizon`, 'i');
    const falseHouseClaimRe = /\b(?:House\s+(?:1[0-2]|[1-9])|(?:1st|2nd|3rd|[4-9]th|1[0-2]th|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth)\s+house)\b/i;

    if (falseRisingRe.test(fullNarration) || falseRisingAfterRe.test(fullNarration) || falseHorizonRe.test(fullNarration) || risingClaims.length > 0) {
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
      const sum = Object.values(facts.elementTally).reduce((a, b) => a + (toFiniteNumberOrNull(b) ?? 0), 0);
      if (sum > 10) {
        defects.push(`timeUnknown=true elementTally sums to ${sum} (> 10 planets), indicating fabricated Noon ASC/MC inclusion.`);
      }
    }
  } else if (facts.risingSign && VALID_SIGNS.has(facts.risingSign)) {
    if (!risingClaims.some((c) => c.sign === facts.risingSign)) {
      defects.push(`Exact birth-time chart never pairs user's Rising/Ascendant with verified Rising sign (${facts.risingSign}).`);
    }
    for (const rc of risingClaims) {
      if (rc.sign !== facts.risingSign) {
        defects.push(`Narration contradicted verified Rising sign (${facts.risingSign}) with "${rc.snippet}".`);
      }
      if (rc.deg !== null && expectedRisingDeg !== null && rc.deg !== expectedRisingDeg) {
        defects.push(`Narration stated wrong Rising degree (${rc.deg}\u00b0 vs verified ${expectedRisingDeg}\u00b0) in "${rc.snippet}".`);
      }
    }
  }

  // Verify ALL other natal planet & Midheaven claims (Mercury..Pluto + Midheaven) when provided in chartFacts
  for (const c of natalClaims) {
    if (c.body === 'Sun' || c.body === 'Moon' || c.body === 'Rising') continue;
    if (c.body === 'Midheaven' && facts.timeUnknown) {
      defects.push(`timeUnknown=true chart falsely claimed a Midheaven placement ("${c.snippet}").`);
      continue;
    }
    const exp = resolveExpectedNatalBody(facts, c.body);
    if (!exp) continue;
    if (exp.sign && VALID_SIGNS.has(exp.sign) && c.sign !== exp.sign) {
      defects.push(`Narration contradicted verified ${c.body} sign (${exp.sign}) with "${c.snippet}".`);
    }
    if (c.deg !== null && exp.deg !== null && c.deg !== exp.deg) {
      defects.push(`Narration stated wrong ${c.body} degree (${c.deg}\u00b0 vs verified ${exp.deg}\u00b0) in "${c.snippet}".`);
    }
  }

  // Verify timed-chart natal House claims against verified house numbers
  if (!facts.timeUnknown) {
    const houseClaims = extractNatalHouseClaims(fullNarration);
    for (const hc of houseClaims) {
      const exp = resolveExpectedNatalBody(facts, hc.body);
      if (exp && exp.house !== null && hc.house !== exp.house) {
        defects.push(`Narration stated wrong natal House for ${hc.body} (House ${hc.house} vs verified House ${exp.house}) in "${hc.snippet}".`);
      }
    }
  }

  // Verify live-sky transit body-to-sign claims against chartFacts.liveSky (zero blind spot on temporal cues!)
  if (facts.liveSky && typeof facts.liveSky === 'object') {
    const tourDateStr = typeof tour?.dateStr === 'string' ? tour.dateStr.trim().slice(0, 10) : '';
    const vDates = Array.isArray(facts.verifiedDates) ? facts.verifiedDates : [];
    for (const s of allSteps) {
      const stepText = String(s?.narrationScript || '');
      if (!stepText) continue;
      const stepLiveClaims = extractLiveBodySignClaims(stepText);
      if (!stepLiveClaims.length) continue;

      const stepFutureDates = new Set(
        (s.beats || [])
          .map((b) => (b?.realDate?.iso ? String(b.realDate.iso).slice(0, 10) : null))
          .filter((iso) => iso && iso !== tourDateStr)
      );

      for (const lc of stepLiveClaims) {
        const liveRec = facts.liveSky[lc.body];
        if (!liveRec || typeof liveRec !== 'object') continue;
        const matchesLiveToday = !liveRec.sign || lc.sign === liveRec.sign;
        const matchesFutureVerified = stepFutureDates.size > 0 && vDates.some(
          (vd) => stepFutureDates.has(vd.isoDate) && vd.transitPlanet === lc.body && vd.transitSign === lc.sign
        );
        if (!matchesLiveToday && !matchesFutureVerified) {
          defects.push(
            `${s.clipId || 'step'}: Narration contradicted verified live ${lc.body} sign (${liveRec.sign}) with "${lc.snippet}".`
          );
        } else if (matchesLiveToday && stepFutureDates.size === 0) {
          const expDeg = parseWholeDegOrNull(liveRec.deg);
          if (lc.deg !== null && expDeg !== null && lc.deg !== expDeg) {
            defects.push(
              `${s.clipId || 'step'}: Narration stated wrong live ${lc.body} degree (${lc.deg}\u00b0 vs verified ${expDeg}\u00b0) in "${lc.snippet}".`
            );
          }
        }
      }
    }
  }

  // Verify natal & live retrograde claims when provided in chartFacts
  const rxClaims = extractRetrogradeClaims(fullNarration);
  if (Array.isArray(facts.natalRetrogrades)) {
    const natRxSet = new Set(facts.natalRetrogrades.map((x) => canonicalClaimBody(x)));
    for (const rc of rxClaims) {
      if (rc.scope === 'natal' && !natRxSet.has(rc.body)) {
        defects.push(`Narration falsely claimed natal ${rc.body} is retrograde ("${rc.snippet}") when verified natalRetrogrades=[${[...natRxSet].join(', ')}].`);
      }
    }
  }
  if (Array.isArray(facts.liveRetrogrades)) {
    const liveRxSet = new Set(facts.liveRetrogrades.map((x) => canonicalClaimBody(x)));
    const tourDateStr = typeof tour?.dateStr === 'string' ? tour.dateStr.trim().slice(0, 10) : '';
    const vDates = Array.isArray(facts.verifiedDates) ? facts.verifiedDates : [];
    for (const s of allSteps) {
      const stepText = String(s?.narrationScript || '');
      if (!stepText) continue;
      const stepRxClaims = extractRetrogradeClaims(stepText).filter((rc) => rc.scope === 'live');
      if (!stepRxClaims.length) continue;
      const stepFutureDates = new Set(
        (s.beats || [])
          .map((b) => (b?.realDate?.iso ? String(b.realDate.iso).slice(0, 10) : null))
          .filter((iso) => iso && iso !== tourDateStr)
      );
      for (const rc of stepRxClaims) {
        if (liveRxSet.has(rc.body)) continue;
        const matchesFutureRx = stepFutureDates.size > 0 && vDates.some(
          (vd) => stepFutureDates.has(vd.isoDate) && canonicalClaimBody(vd.transitPlanet) === rc.body
        );
        if (!matchesFutureRx) {
          defects.push(
            `${s.clipId || 'step'}: Narration falsely claimed live ${rc.body} is retrograde ("${rc.snippet}") when verified liveRetrogrades=[${[...liveRxSet].join(', ')}].`
          );
        }
      }
    }
  }

  // Orbital mechanics fact-lock:
  // 1) Venus & Uranus DO spin backward (retrograde rotation) — never claim planets never "spin backward"!
  if (/\b(?:never|don['\u2019]t|do\s+not)\s+(?:actually\s+)?(?:spin|spinning)\s+backward\b|\b(?:spin|spinning)\s+backward\b/i.test(fullNarration)) {
    defects.push('Orbital mechanics error: narration used "spin/spinning backward" instead of orbital reversal (Venus & Uranus genuinely rotate retrograde).');
  }
  // 2) Earth is NOT on the inner lane relative to inferior planets (Mercury or Venus)
  if (
    /(?:Earth\s+and\s+(?:Mercury|Venus)|(?:Mercury|Venus)\s+and\s+Earth)[\s\S]{0,140}Earth\s+(?:zips\s+past|drives|moves|orbits|races)\s+in\s+the\s+(?:faster\s+)?inner\s+lane/i.test(fullNarration) ||
    /(?:Mercury|Venus)[\s\S]{0,100}(?:slower\s+outside|outer\s+lane\s+outside\s+Earth|outside\s+Earth['\u2019]s\s+orbit)/i.test(fullNarration) ||
    /Earth[\s\S]{0,80}(?:faster\s+inner\s+lane|overtakes?|zips\s+past)[\s\S]{0,60}(?:Mercury|Venus)/i.test(fullNarration)
  ) {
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
        const candidates = verifiedDates.filter((vd) => vd.isoDate === isoDate && vd.transitPlanet === b.realDate.liveBody);
        const beatAspectLower = typeof b.realDate.aspectName === 'string' ? b.realDate.aspectName.trim().toLowerCase() : '';
        const match =
          (beatAspectLower && candidates.find((vd) => String(vd.aspectName || '').trim().toLowerCase() === beatAspectLower)) ||
          candidates[0] ||
          null;
        if (!match) {
          defects.push(`${s.clipId}: realDate (${isoDate} / ${b.realDate.liveBody}) is not backed by chartFacts.verifiedDates.`);
        } else {
          const matchAspectLower = String(match.aspectName || '').trim().toLowerCase();
          if (beatAspectLower && matchAspectLower && beatAspectLower !== matchAspectLower) {
            defects.push(`${s.clipId}: realDate aspectName ("${b.realDate.aspectName}") does not match verifiedDates ("${match.aspectName}") on ${isoDate}.`);
          }
          const isStationEvent = Boolean(
            match.isStationEvent === true ||
            b.realDate.isStationEvent === true ||
            ((matchAspectLower === 'retrograde' || matchAspectLower === 'direct') && match.natalBodyName == null)
          );
          const beatAngle = toFiniteNumberOrNull(b.realDate.aspectAngle);
          const matchAngle = toFiniteNumberOrNull(match.angleDeg);
          if (!isStationEvent && beatAngle !== null && matchAngle !== null && beatAngle !== matchAngle) {
            defects.push(`${s.clipId}: realDate aspectAngle (${beatAngle}\u00b0) does not match verifiedDates (${matchAngle}\u00b0) on ${isoDate}.`);
          }
          if (!isStationEvent) {
            const isExactPeakClaim = Boolean(
              match.isExactPeak === true ||
              b.realDate.isExactPeak === true ||
              b.realDate.exact === true ||
              (tour?.mode === 'personal_chart_and_app_tour' && match.isExactPeak !== false && b.realDate.isExactPeak !== false)
            );
            const aspectOrbLimit = ASPECT_MAX_ORB_LOWER[matchAspectLower || beatAspectLower] ?? 8.0;
            const maxOrbAllowed = isExactPeakClaim ? 0.65 : aspectOrbLimit;
            const matchOrb = toFiniteNumberOrNull(match.orbDeg);
            if (matchOrb === null) {
              defects.push(`${s.clipId}: INVALID_OR_NULL_ORB — transit orb is missing or non-finite (${match.orbDeg}) on ${isoDate}.`);
            } else if (matchOrb < 0 || matchOrb > maxOrbAllowed) {
              defects.push(`${s.clipId}: transit orb too loose (${matchOrb} deg > ${maxOrbAllowed} deg) on ${isoDate}.`);
            }
            if (b.realDate.orbDeg !== undefined && b.realDate.orbDeg !== null) {
              const beatOrb = toFiniteNumberOrNull(b.realDate.orbDeg);
              if (beatOrb === null || beatOrb < 0 || beatOrb > maxOrbAllowed) {
                defects.push(`${s.clipId}: INVALID_OR_NULL_ORB — realDate.orbDeg invalid or > ${maxOrbAllowed} deg (${b.realDate.orbDeg}) on ${isoDate}.`);
              }
            }
          }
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
    // Strict voice lock: BOTH voice and voiceId (when present) MUST match Leda / leda-v1,
    // and any synthesized clip carrying audioUrl MUST include at least one verified voice lock field.
    const hasVoice = typeof clip?.voice === 'string' && clip.voice.trim().length > 0;
    const hasVoiceId = typeof clip?.voiceId === 'string' && clip.voiceId.trim().length > 0;
    if (clip?.audioUrl && !hasVoice && !hasVoiceId) {
      defects.push(`${id}: synthesized clip with audioUrl is missing both voice and voiceId (must verify lock to Leda / leda-v1).`);
    }
    if ((hasVoice && clip.voice !== 'Leda') || (hasVoiceId && clip.voiceId !== 'leda-v1')) {
      defects.push(`${id}: voice drift detected (voice="${clip.voice}", voiceId="${clip.voiceId}"); must stay locked to Leda / leda-v1.`);
    }
    const durNum = toFiniteNumberOrNull(clip?.durationSec);
    if (durNum === null || durNum < 4.0) {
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
        const abFrac = toFiniteNumberOrNull(ab?.atFrac);
        if (abFrac === null || abFrac <= prev || abFrac > 0.95) {
          defects.push(`${id}: alignedBeats monotonicity/range violation at beat ${ab.index} (${ab.atFrac}).`);
        }
        if (ab.matched) matched++;
        if (abFrac !== null) prev = abFrac;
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
  const warnings = [];
  const lessons = Array.isArray(tour?.lessons) ? tour.lessons : [];
  const allSteps = lessons.flatMap((l) => l.steps || []);
  const fullText = allSteps.map((s) => s.narrationScript || '').join('\n');

  if (!tier1.pass) defects.push(`Tier 1 VETO unresolved (${tier1.defects.length} defect(s)).`);
  if (!tier2.pass) defects.push(`Tier 2 VETO unresolved (${tier2.defects.length} defect(s)).`);
  if (!tier3.pass) defects.push(`Tier 3 VETO unresolved (${tier3.defects.length} defect(s)).`);

  // Unicode-safe name adherence check (handles José, 美咲, Dr. Patel, Chris, etc.)
  // `first_sky_interactive` intentionally supports generic/second-person "self" mode without forcing spoken name.
  const name = String(tour?.displayName || '').trim();
  const skipSpokenNameCheck = tour?.mode === 'first_sky_interactive' && tour?.readingFor !== 'other';
  if (name && !skipSpokenNameCheck && !containsUnicodeWord(fullText, name)) {
    defects.push(`Prompt Adherence Failure: User name "${name}" was provided but never spoken in narration.`);
  }

  if (tour?.mode === 'personal_chart_and_app_tour') {
    const appChecks = [
      { key: 'Today / Tonight / Birth Sky toggle', re: /\b(Tonight|Today)\b.*\bBirth Sky\b/i },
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
  const sunIauHost = typeof tour?.chartFacts?.sunIauHost === 'string' && tour.chartFacts.sunIauHost.trim()
    ? tour.chartFacts.sunIauHost.trim()
    : null;
  const moonIauHost = typeof tour?.chartFacts?.moonIauHost === 'string' && tour.chartFacts.moonIauHost.trim()
    ? tour.chartFacts.moonIauHost.trim()
    : null;

  // Law 3 audit: BLOCK (VETO) invalid non-IAU constellation names ("Scorpio", "Capricorn")
  // placed inside stage.highlightConstellations across any step/beat.
  for (const s of allSteps) {
    for (let bi = 0; bi < (s.beats || []).length; bi++) {
      const hcs = s.beats[bi]?.stage?.highlightConstellations;
      if (!Array.isArray(hcs)) continue;
      for (const hc of hcs) {
        if (Object.prototype.hasOwnProperty.call(NON_IAU_ZODIAC_MAP, hc)) {
          defects.push(
            `${s.clipId} beat ${bi}: Law 3 VETO — non-IAU constellation name "${hc}" in stage.highlightConstellations (use IAU "${NON_IAU_ZODIAC_MAP[hc]}" or verified IAU host constellation).`
          );
        }
      }
    }
  }

  if (m1s1 && sunSign) {
    const b0 = m1s1.beats?.[0];
    const b1 = m1s1.beats?.[1];
    const b2 = m1s1.beats?.[2];
    const b3 = m1s1.beats?.[3];

    // Law 3 compliant highlight check: accept verified IAU host constellation
    // (`sunIauHost`/`moonIauHost`) OR the sign's verified tropical wedge (`sceneDirective.tropicalWedges`).
    // Never require a fabricated IAU constellation when catalogs are absent!
    const b0List = Array.isArray(b0?.stage?.highlightConstellations) ? b0.stage.highlightConstellations : [];
    const b1List = Array.isArray(b1?.stage?.highlightConstellations) ? b1.stage.highlightConstellations : [];
    const b0Wedges = new Set((b0?.sceneDirective?.tropicalWedges || []).map((w) => w?.signName).filter(Boolean));
    const b1Wedges = new Set((b1?.sceneDirective?.tropicalWedges || []).map((w) => w?.signName).filter(Boolean));
    const sunHighlights = new Set([sunIauHost, ...(sunIauHost ? [] : [sunSign, NON_IAU_ZODIAC_MAP[sunSign]])].filter(Boolean));
    const moonHighlights = moonSign
      ? new Set([moonIauHost, ...(moonIauHost ? [] : [moonSign, NON_IAU_ZODIAC_MAP[moonSign]])].filter(Boolean))
      : null;

    const hasSunB0 = b0List.some((h) => sunHighlights.has(h)) || b0Wedges.has(sunSign);
    const hasSunB1 = b1List.some((h) => sunHighlights.has(h)) || b1Wedges.has(sunSign);
    const hasMoonB1 = !moonHighlights || b1List.some((h) => moonHighlights.has(h)) || b1Wedges.has(moonSign);

    if (!hasSunB0) {
      defects.push(`personal_m1_1 beat 0 fails to light up user's Sun sky host / tropical wedge (${sunIauHost || sunSign}) when narrating ${sunSign} horoscope.`);
    }
    if (!hasSunB1 || !hasMoonB1) {
      defects.push(`personal_m1_1 beat 1 fails to light up user's Sun/Moon sky host / tropical wedge (${sunIauHost || sunSign}/${moonIauHost || moonSign}) during gold-diamonds snapshot.`);
    }
    if (b1?.stage?.revealStage !== 1 || !b1?.stage?.natalIgnitePulse) {
      defects.push(`personal_m1_1 beat 1 must isolate pulsing gold diamonds only (revealStage=1, natalIgnitePulse=true).`);
    }
    if (!b2?.stage?.forceCyanRings || !b2?.stage?.rotateToLivePlanets || (toFiniteNumberOrNull(b2?.stage?.revealStage) ?? 0) < 2) {
      defects.push(`personal_m1_1 beat 2 must rotate live planets above horizon and force glowing cyan rings (forceCyanRings=true, rotateToLivePlanets=true, revealStage>=2).`);
    }
    if (!b3?.stage?.useDailyTransitBeam || (toFiniteNumberOrNull(b3?.stage?.revealStage) ?? 0) < 3) {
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
    warnings,
  };
}

function runFourLevelGuideQA(tour, { audioArtifacts = [] } = {}) {
  const tier1 = runTier1SchemaAndLeakAudit(tour);
  const tier2 = runTier2AstronomicalFactLockAudit(tour);
  const tier3 = runTier3AudioAndSyncAudit(tour, audioArtifacts);
  const tier4 = runTier4ExecutivePromptOverseer(tour, tier1, tier2, tier3);

  const allPassed = tier1.pass && tier2.pass && tier3.pass && tier4.pass;
  const warnings = Array.isArray(tier4.warnings) ? tier4.warnings : [];
  return {
    verdict: allPassed ? 'PASS' : 'VETO',
    passed: allPassed,
    auditedAt: new Date().toISOString(),
    tiers: [tier1, tier2, tier3, tier4],
    totalDefects: tier1.defects.length + tier2.defects.length + tier3.defects.length + tier4.defects.length,
    warnings,
  };
}

module.exports = {
  STRICT_CACHE_KEY_RE,
  STRICT_SIGNATURE_RE,
  toFiniteNumberOrNull,
  extractNatalBodySignClaims,
  extractLiveBodySignClaims,
  extractNatalHouseClaims,
  extractRetrogradeClaims,
  resolveExpectedNatalBody,
  runTier1SchemaAndLeakAudit,
  runTier2AstronomicalFactLockAudit,
  runTier3AudioAndSyncAudit,
  runTier4ExecutivePromptOverseer,
  runFourLevelGuideQA,
};
