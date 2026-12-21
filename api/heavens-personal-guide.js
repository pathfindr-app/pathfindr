'use strict';
/**
 * Vercel Serverless API — GET / POST / DELETE /api/heavens-personal-guide
 * =======================================================================
 * Full account-level Personalized Chart & App Guided Tour delivery API:
 *   - `GET`    — List all personalized guides delivered to the signed-in user's
 *                Map of the Heavens account (re-signing all audio URLs fresh!).
 *   - `POST`   — Validate via 4-Level Runtime QA Gate, synthesize requested
 *                steps (deduplicated, max 1 per call), re-verify Tier 3 & 4
 *                post-audio QA, and persist to `public.personalized_guides`
 *                (preview-key requests return an ephemeral receipt without
 *                touching FK-bound `auth.users` rows).
 *   - `DELETE` — Delete a specific delivered personalized guide from the account.
 */

const path = require('node:path');
const { pathToFileURL } = require('node:url');
const {
  LOCKED_VOICE_NAME,
  LOCKED_LEDA_STYLE,
  DEFAULT_TTS_TIMEOUT_MS,
  DEFAULT_STT_TIMEOUT_MS,
  MAX_STEP_SYNTH_BUDGET_MS,
  synthesizeLedaSpeech,
  transcribeWordTimings,
} = require('../heavens/server/gemini-audio.cjs');
const { alignBeatsToWordTimings } = require('../heavens/server/beat-aligner.cjs');
const { runFourLevelGuideQA, toFiniteNumberOrNull } = require('../heavens/server/guide-qa-gate.cjs');
const {
  isValidCacheKey,
  isValidChartSignature,
  sha256Hex,
  estimateAiCostMicrocents,
  createSingleFlightCoalescer,
  createSupabaseDeliveryStore,
} = require('../heavens/server/guide-delivery-store.cjs');

const MAX_BODY_BYTES = 500000;
const MAX_SCRIPT_CHARS = 2400;
const MAX_SYNC_SYNTH_STEPS = 1;
const ALLOWED_GUIDE_MODES = new Set([
  'personal_chart_and_app_tour',
  'first_sky_interactive',
  'houses_vs_constellations',
  'daily_leda',
  'monthly_leda',
  'natal_intro',
]);
const VERIFIABLE_TRANSIT_PLANETS = new Set([
  'Sun', 'Moon', 'Mercury', 'Venus', 'Mars',
  'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto',
]);
const TIME_UNKNOWN_FORBIDDEN_FIELDS = Object.freeze([
  'risingSign', 'risingDeg', 'mcSign', 'mcDeg', 'sunHouse', 'moonHouse',
]);
const CANONICAL_ZODIAC_SIGNS = new Set([
  'Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo',
  'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces',
]);

function parseSignDegreeInRange(raw) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw >= 0 && raw < 30 ? raw : NaN;
  }
  const s = String(raw).trim();
  if (!s) return NaN;
  const m = s.match(/^(-?\d+(?:\.\d+)?)\s*(?:\u00b0(?:\s*\d{1,2}['\u2032]?)?|deg(?:ree)?s?)?$/i);
  if (!m) return NaN;
  const n = toFiniteNumberOrNull(m[1]);
  if (n === null || n < 0 || n >= 30) return NaN;
  return n;
}

function isValidIsoCalendarDate(str) {
  const m = String(str || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

/**
 * Lightweight server-side astronomical sanity validation on `tour.chartFacts`
 * before spending Gemini TTS/STT quota.
 */
function validateChartFactsSanity(chartFacts, birthProfile = null) {
  const errors = [];
  if (!chartFacts || typeof chartFacts !== 'object') {
    return { valid: true, errors };
  }

  if (chartFacts.birthDate != null && !isValidIsoCalendarDate(chartFacts.birthDate)) {
    errors.push(`Invalid chartFacts.birthDate "${chartFacts.birthDate}" (expected valid YYYY-MM-DD).`);
  }
  if (chartFacts.sunSign != null && !CANONICAL_ZODIAC_SIGNS.has(chartFacts.sunSign)) {
    errors.push(`Invalid chartFacts.sunSign "${chartFacts.sunSign}".`);
  }
  if (chartFacts.moonSign != null && !CANONICAL_ZODIAC_SIGNS.has(chartFacts.moonSign)) {
    errors.push(`Invalid chartFacts.moonSign "${chartFacts.moonSign}".`);
  }
  if (chartFacts.sunDeg != null && Number.isNaN(parseSignDegreeInRange(chartFacts.sunDeg))) {
    errors.push(`Invalid chartFacts.sunDeg "${chartFacts.sunDeg}" (expected 0..29\u00b0).`);
  }
  if (chartFacts.moonDeg != null && Number.isNaN(parseSignDegreeInRange(chartFacts.moonDeg))) {
    errors.push(`Invalid chartFacts.moonDeg "${chartFacts.moonDeg}" (expected 0..29\u00b0).`);
  }

  const isTimeUnknown = chartFacts.timeUnknown === true || birthProfile?.timeUnknown === true;
  if (isTimeUnknown) {
    for (const forbiddenKey of TIME_UNKNOWN_FORBIDDEN_FIELDS) {
      const val = chartFacts[forbiddenKey];
      if (val !== null && val !== undefined && String(val).trim() !== '') {
        errors.push(
          `timeUnknown=true chart cannot include fabricated chartFacts.${forbiddenKey} ("${val}").`
        );
      }
    }
  } else if (chartFacts.timeUnknown === false) {
    if (chartFacts.birthDate != null && !CANONICAL_ZODIAC_SIGNS.has(chartFacts.risingSign)) {
      errors.push(`Exact-time chart with birthDate requires a valid canonical chartFacts.risingSign (found "${chartFacts.risingSign}").`);
    } else if (chartFacts.risingSign != null && !CANONICAL_ZODIAC_SIGNS.has(chartFacts.risingSign)) {
      errors.push(`Invalid chartFacts.risingSign "${chartFacts.risingSign}".`);
    }
    if (chartFacts.risingDeg != null && Number.isNaN(parseSignDegreeInRange(chartFacts.risingDeg))) {
      errors.push(`Invalid chartFacts.risingDeg "${chartFacts.risingDeg}" (expected 0..29\u00b0).`);
    }
    for (const hKey of ['sunHouse', 'moonHouse']) {
      if (chartFacts[hKey] != null) {
        const hVal = toFiniteNumberOrNull(chartFacts[hKey]);
        if (hVal === null || !Number.isInteger(hVal) || hVal < 1 || hVal > 12) {
          errors.push(`Invalid chartFacts.${hKey} "${chartFacts[hKey]}" (expected integer 1..12).`);
        }
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

let _heavensAstroModulesPromise = null;
async function loadHeavensAstroModules() {
  if (!_heavensAstroModulesPromise) {
    const ephUrl = pathToFileURL(path.resolve(__dirname, '../heavens/src/ephemeris/ephemeris.js')).href;
    const astUrl = pathToFileURL(path.resolve(__dirname, '../heavens/src/ephemeris/astrology.js')).href;
    _heavensAstroModulesPromise = Promise.all([import(ephUrl), import(astUrl)]).then(([eph, ast]) => ({
      ...eph,
      ...ast,
    }));
  }
  return _heavensAstroModulesPromise;
}

function splitTimeAndInlineOffset(rawTimeStr) {
  const s = String(rawTimeStr || '').trim();
  if (!s) return { timeStr: '', inlineTz: null };
  const zMatch = s.match(/^(\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?)\s*Z$/i);
  if (zMatch) return { timeStr: zMatch[1], inlineTz: '+00:00' };
  const offMatch = s.match(/^(\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?)\s*([+-]\d{1,2}(?::?\d{2})?)$/);
  if (offMatch) return { timeStr: offMatch[1], inlineTz: offMatch[2] };
  return { timeStr: s, inlineTz: null };
}

/**
 * Real server-side astronomical cross-verification of `tour.chartFacts` against
 * analytical ephemeris (`ephemeris.js` + `astrology.js`) before QA/TTS spend.
 * Fails closed (returns `{ valid: false, errors }`) on forged/contradictory birth charts
 * and forged transit dates.
 */
async function verifyChartFactsAstronomically(chartFacts, birthProfile = null, tourDateStr = null) {
  const errors = [];
  let reason = null;
  if (!chartFacts || typeof chartFacts !== 'object') {
    return { valid: true, errors };
  }

  const explicitTimeUnknown = chartFacts.timeUnknown === true || birthProfile?.timeUnknown === true;
  if (explicitTimeUnknown) {
    for (const forbiddenKey of TIME_UNKNOWN_FORBIDDEN_FIELDS) {
      const val = chartFacts[forbiddenKey];
      if (val !== null && val !== undefined && String(val).trim() !== '') {
        errors.push(
          `timeUnknown=true chart cannot include fabricated chartFacts.${forbiddenKey} ("${val}").`
        );
      }
    }
  }

  const rawBirthDate = chartFacts.birthDate || birthProfile?.dateStr || null;
  const hasValidBirthDate = Boolean(rawBirthDate && isValidIsoCalendarDate(rawBirthDate));
  const verifiedDates = Array.isArray(chartFacts.verifiedDates) ? chartFacts.verifiedDates : [];
  const hasLiveSkyEntries = Boolean(
    chartFacts.liveSky &&
    typeof chartFacts.liveSky === 'object' &&
    Object.keys(chartFacts.liveSky).length > 0
  );
  const candidateLiveDate =
    (typeof chartFacts.dateStr === 'string' && isValidIsoCalendarDate(chartFacts.dateStr.trim()) ? chartFacts.dateStr.trim() : null) ||
    (typeof chartFacts.observationIso === 'string' && isValidIsoCalendarDate(chartFacts.observationIso.trim().slice(0, 10))
      ? chartFacts.observationIso.trim().slice(0, 10)
      : null) ||
    (typeof tourDateStr === 'string' && isValidIsoCalendarDate(tourDateStr.trim()) ? tourDateStr.trim() : null);

  if (hasLiveSkyEntries && !candidateLiveDate) {
    reason = 'LIVE_SKY_MISSING_DATE';
    errors.push(
      'LIVE_SKY_MISSING_DATE: chartFacts.liveSky supplied without a valid ISO observation date (chartFacts.dateStr, chartFacts.observationIso, or tour.dateStr required).'
    );
  }
  const hasLiveSky = Boolean(hasLiveSkyEntries && candidateLiveDate);
  if (!hasValidBirthDate && verifiedDates.length === 0 && !hasLiveSky) {
    return { valid: errors.length === 0, ...(reason ? { reason } : {}), errors };
  }

  const mods = await loadHeavensAstroModules();

  if (hasValidBirthDate) {
    const dateStr = String(rawBirthDate).trim();
    const rawTimeStr = String(birthProfile?.timeStr || chartFacts.birthTime || '').trim();
    const { timeStr, inlineTz } = splitTimeAndInlineOffset(rawTimeStr);
    const explicitTzRaw = String(birthProfile?.tzOffsetStr || chartFacts.tzOffsetStr || inlineTz || '').trim();
    const hasExplicitTz = explicitTzRaw.length > 0;
    const tzOffsetStr = hasExplicitTz ? explicitTzRaw : '+00:00';
    const latDeg = toFiniteNumberOrNull(birthProfile?.latDeg ?? chartFacts.latDeg);
    const lonDeg = toFiniteNumberOrNull(birthProfile?.lonDeg ?? chartFacts.lonDeg);
    const timeUnknown = Boolean(explicitTimeUnknown || !timeStr);

    // Case A: Full birth timestamp + coordinates supplied -> exact birth chart verification
    if (!timeUnknown && latDeg !== null && lonDeg !== null) {
      const verifiedChart = mods.computeBirthChart({
        dateStr,
        timeStr,
        tzOffsetStr,
        latDeg,
        lonDeg,
        timeUnknown: false,
      });
      if (chartFacts.sunSign && verifiedChart?.sunSign?.name && chartFacts.sunSign !== verifiedChart.sunSign.name) {
        errors.push(
          `Forged or mismatched chartFacts.sunSign "${chartFacts.sunSign}" for ${dateStr} ${timeStr} ${tzOffsetStr} (ephemeris verified: ${verifiedChart.sunSign.name}).`
        );
      }
      if (chartFacts.moonSign && verifiedChart?.moonSign?.name && chartFacts.moonSign !== verifiedChart.moonSign.name) {
        errors.push(
          `Forged or mismatched chartFacts.moonSign "${chartFacts.moonSign}" for ${dateStr} ${timeStr} ${tzOffsetStr} (ephemeris verified: ${verifiedChart.moonSign.name}).`
        );
      }
      if (chartFacts.risingSign && verifiedChart?.risingSign?.name && chartFacts.risingSign !== verifiedChart.risingSign.name) {
        errors.push(
          `Forged or mismatched chartFacts.risingSign "${chartFacts.risingSign}" for ${dateStr} ${timeStr} ${tzOffsetStr} at (${latDeg}, ${lonDeg}) (ephemeris verified: ${verifiedChart.risingSign.name}).`
        );
      }
    } else if (!timeUnknown && timeStr) {
      // Case B1: Exact birth time supplied WITHOUT lat/lon -> NEVER overwrite timeStr to 12:00:00!
      if (hasExplicitTz) {
        const jdUtc = mods.dateToJdUtc(dateStr, timeStr, tzOffsetStr);
        const dtSec = toFiniteNumberOrNull(mods.computeDeltaTSec(jdUtc)) ?? 69.2;
        const jdTt = jdUtc + dtSec / 86400.0;
        if (chartFacts.sunSign && CANONICAL_ZODIAC_SIGNS.has(chartFacts.sunSign)) {
          const sunLon = mods.computeBodyEclipticLonDeg('Sun', jdTt);
          const verifiedSun = mods.eclipticLonToZodiac(sunLon)?.name;
          if (verifiedSun && chartFacts.sunSign !== verifiedSun) {
            errors.push(
              `Forged or mismatched chartFacts.sunSign "${chartFacts.sunSign}" for ${dateStr} ${timeStr} ${tzOffsetStr} (ephemeris verified: ${verifiedSun}).`
            );
          }
        }
        if (chartFacts.moonSign && CANONICAL_ZODIAC_SIGNS.has(chartFacts.moonSign)) {
          const moonLon = mods.computeBodyEclipticLonDeg('Moon', jdTt);
          const verifiedMoon = mods.eclipticLonToZodiac(moonLon)?.name;
          if (verifiedMoon && chartFacts.moonSign !== verifiedMoon) {
            errors.push(
              `Forged or mismatched chartFacts.moonSign "${chartFacts.moonSign}" for ${dateStr} ${timeStr} ${tzOffsetStr} (ephemeris verified: ${verifiedMoon}).`
            );
          }
        }
      } else {
        // Exact local time without timezone offset -> sweep UTC+14..-12 around that local time
        const jdLocalAsUtc = mods.dateToJdUtc(dateStr, timeStr, '+00:00');
        const validSunSigns = new Set();
        const validMoonSigns = new Set();
        for (let hrOff = -14; hrOff <= 14; hrOff += 1) {
          const jdUtc = jdLocalAsUtc + hrOff / 24.0;
          const dtSec = toFiniteNumberOrNull(mods.computeDeltaTSec(jdUtc)) ?? 69.2;
          const jdTt = jdUtc + dtSec / 86400.0;
          const sunLon = mods.computeBodyEclipticLonDeg('Sun', jdTt);
          const moonLon = mods.computeBodyEclipticLonDeg('Moon', jdTt);
          for (const pad of [-0.1, 0, 0.1]) {
            const zs = mods.eclipticLonToZodiac(sunLon + pad);
            if (zs?.name) validSunSigns.add(zs.name);
            const zm = mods.eclipticLonToZodiac(moonLon + pad);
            if (zm?.name) validMoonSigns.add(zm.name);
          }
        }
        if (chartFacts.sunSign && CANONICAL_ZODIAC_SIGNS.has(chartFacts.sunSign) && !validSunSigns.has(chartFacts.sunSign)) {
          errors.push(
            `Forged or mismatched chartFacts.sunSign "${chartFacts.sunSign}" for ${dateStr} ${timeStr} (ephemeris valid Sun sign(s): ${[...validSunSigns].join('/')}).`
          );
        }
        if (chartFacts.moonSign && CANONICAL_ZODIAC_SIGNS.has(chartFacts.moonSign) && !validMoonSigns.has(chartFacts.moonSign)) {
          errors.push(
            `Forged or mismatched chartFacts.moonSign "${chartFacts.moonSign}" for ${dateStr} ${timeStr} (ephemeris valid Moon sign(s): ${[...validMoonSigns].join('/')}).`
          );
        }
      }
    } else {
      // Case B2: Date-only birthDate (timeUnknown=true or no timeStr)
      if (chartFacts.sunSign && CANONICAL_ZODIAC_SIGNS.has(chartFacts.sunSign)) {
        const jdNoon = mods.dateToJdUtc(dateStr, '12:00:00', '+00:00');
        const validSunSigns = new Set();
        // Sample UTC-14h..UTC+12h around the full 24h calendar date plus ±1.5° boundary tolerance
        for (const dOff of [-1.25, -0.5, 0, 0.5, 1.25]) {
          const jdUtc = jdNoon + dOff;
          const dtSec = toFiniteNumberOrNull(mods.computeDeltaTSec(jdUtc)) ?? 69.2;
          const lon = mods.computeBodyEclipticLonDeg('Sun', jdUtc + dtSec / 86400.0);
          for (const pad of [-1.5, 0, 1.5]) {
            const z = mods.eclipticLonToZodiac(lon + pad);
            if (z?.name) validSunSigns.add(z.name);
          }
        }
        if (validSunSigns.size > 0 && !validSunSigns.has(chartFacts.sunSign)) {
          errors.push(
            `Forged or astronomically impossible chartFacts.sunSign "${chartFacts.sunSign}" for birthDate ${dateStr} (ephemeris valid Sun sign(s): ${[...validSunSigns].join('/')}).`
          );
        }
      }

      // Sweep Moon longitude across the birth date (exact local midnight-to-midnight if tz is known,
      // or 00:00Z..23:59Z with ±14h global timezone margin if tz is unknown)
      if (chartFacts.moonSign && CANONICAL_ZODIAC_SIGNS.has(chartFacts.moonSign)) {
        const validMoonSigns = new Set();
        const jdStart = hasExplicitTz
          ? mods.dateToJdUtc(dateStr, '00:00:00', tzOffsetStr)
          : mods.dateToJdUtc(dateStr, '00:00:00', '+00:00');
        const startHr = hasExplicitTz ? 0 : -14;
        const endHr = hasExplicitTz ? 24 : 38;
        for (let hr = startHr; hr <= endHr; hr += 2) {
          const jdUtc = jdStart + hr / 24.0;
          const dtSec = toFiniteNumberOrNull(mods.computeDeltaTSec(jdUtc)) ?? 69.2;
          const moonLon = mods.computeBodyEclipticLonDeg('Moon', jdUtc + dtSec / 86400.0);
          for (const pad of [-0.25, 0, 0.25]) {
            const zm = mods.eclipticLonToZodiac(moonLon + pad);
            if (zm?.name) validMoonSigns.add(zm.name);
          }
        }
        if (validMoonSigns.size > 0 && !validMoonSigns.has(chartFacts.moonSign)) {
          errors.push(
            `Forged or astronomically impossible chartFacts.moonSign "${chartFacts.moonSign}" for birthDate ${dateStr} (ephemeris valid Moon sign(s): ${[...validMoonSigns].join('/')}).`
          );
        }
      }
    }
  }

  // Always verify transit planet signs & degrees inside chartFacts.verifiedDates against live ephemeris
  // (runs even on Zero-PII tours without birthDate — NEVER skips unverified transit claims!)
  for (const vd of verifiedDates) {
    if (!vd || typeof vd !== 'object') continue;
    const isoDate = String(vd.isoDate || '').trim();
    const transitPlanet = String(vd.transitPlanet || '').trim();
    const transitSign = vd.transitSign != null ? String(vd.transitSign).trim() : '';
    const transitDeg = toFiniteNumberOrNull(vd.transitDeg);
    if (!isoDate || !isValidIsoCalendarDate(isoDate)) {
      errors.push(`Invalid or missing verifiedDates isoDate "${vd.isoDate}" for ${transitPlanet || 'unknown'}.`);
      continue;
    }
    if (!VERIFIABLE_TRANSIT_PLANETS.has(transitPlanet)) {
      errors.push(`Unverifiable verifiedDates transitPlanet "${transitPlanet}" on ${isoDate}.`);
      continue;
    }
    if (!transitSign) {
      errors.push(`Unverified verifiedDates entry missing transitSign for ${transitPlanet} on ${isoDate}.`);
      continue;
    }
    if (!CANONICAL_ZODIAC_SIGNS.has(transitSign)) {
      errors.push(`Invalid verifiedDates transitSign "${transitSign}" for ${transitPlanet} on ${isoDate}.`);
      continue;
    }
    const jdStart = mods.dateToJdUtc(isoDate, '00:00:00', '+00:00');
    const validSigns = new Set();
    let minLonDiffDeg = Infinity;
    const expectedSignIdx = [...CANONICAL_ZODIAC_SIGNS].indexOf(transitSign);
    const expectedLonApprox = transitDeg !== null && expectedSignIdx >= 0 ? expectedSignIdx * 30 + transitDeg + 0.5 : null;
    for (const hr of [-14, -6, 0, 6, 12, 18, 24, 30, 38]) {
      const jdUtc = jdStart + hr / 24.0;
      const dtSec = toFiniteNumberOrNull(mods.computeDeltaTSec(jdUtc)) ?? 69.2;
      const lon = mods.computeBodyEclipticLonDeg(transitPlanet, jdUtc + dtSec / 86400.0);
      if (lon === null) continue;
      if (expectedLonApprox !== null) {
        let diff = Math.abs((((lon - expectedLonApprox) % 360) + 540) % 360 - 180);
        if (diff < minLonDiffDeg) minLonDiffDeg = diff;
      }
      for (const pad of [-0.25, 0, 0.25]) {
        const z = mods.eclipticLonToZodiac(lon + pad);
        if (z?.name) validSigns.add(z.name);
      }
    }
    if (validSigns.size > 0 && !validSigns.has(transitSign)) {
      errors.push(
        `Forged or astronomically impossible verifiedDates transitSign "${transitSign}" for ${transitPlanet} on ${isoDate} (ephemeris verified: ${[...validSigns].join('/')}).`
      );
    } else if (expectedLonApprox !== null && Number.isFinite(minLonDiffDeg)) {
      // Allow wider sweep tolerance for fast-moving Moon (~15°/day across global timezones) vs planets (~3°)
      const maxDegTol = transitPlanet === 'Moon' ? 16.0 : 4.0;
      if (minLonDiffDeg > maxDegTol) {
        errors.push(
          `Forged or impossible verifiedDates transitDeg (${transitDeg}\u00b0 ${transitSign}) for ${transitPlanet} on ${isoDate} (min ephemeris delta ${minLonDiffDeg.toFixed(1)}\u00b0 > ${maxDegTol}\u00b0).`
        );
      }
    }
  }

  // Also verify liveSky claims against live ephemeris on Zero-PII tours using resolved live date
  if (hasLiveSky) {
    const liveDate = candidateLiveDate;
    const jdStart = mods.dateToJdUtc(liveDate, '00:00:00', '+00:00');
    for (const [bodyName, rec] of Object.entries(chartFacts.liveSky)) {
      if (!VERIFIABLE_TRANSIT_PLANETS.has(bodyName) || !rec || typeof rec !== 'object') continue;
      const claimedSign = typeof rec.sign === 'string' ? rec.sign.trim() : '';
      if (!claimedSign) continue;
      if (!CANONICAL_ZODIAC_SIGNS.has(claimedSign)) {
        errors.push(`Invalid chartFacts.liveSky.${bodyName}.sign "${claimedSign}".`);
        continue;
      }
      const validSigns = new Set();
      for (const hr of [-14, 0, 12, 24, 38]) {
        const jdUtc = jdStart + hr / 24.0;
        const dtSec = toFiniteNumberOrNull(mods.computeDeltaTSec(jdUtc)) ?? 69.2;
        const lon = mods.computeBodyEclipticLonDeg(bodyName, jdUtc + dtSec / 86400.0);
        if (lon === null) continue;
        for (const pad of [-0.25, 0, 0.25]) {
          const z = mods.eclipticLonToZodiac(lon + pad);
          if (z?.name) validSigns.add(z.name);
        }
      }
      if (validSigns.size > 0 && !validSigns.has(claimedSign)) {
        errors.push(
          `Forged or impossible chartFacts.liveSky.${bodyName}.sign "${claimedSign}" for ${liveDate} (ephemeris verified: ${[...validSigns].join('/')}).`
        );
      }
    }
  }

  return { valid: errors.length === 0, ...(reason ? { reason } : {}), errors };
}

function isOriginAllowed(origin) {
  if (!origin) return true;
  const defaults = [
    'https://www.pathfindr.world',
    'https://pathfindr.world',
    'capacitor://localhost',
    'https://localhost',
    'http://localhost',
    'http://127.0.0.1',
  ];
  const extra = String(process.env.HEAVENS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if ([...defaults, ...extra].includes(origin)) return true;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) return true;
  return false;
}

function applyCors(req, res) {
  const origin = req.headers?.origin || '';
  if (origin && isOriginAllowed(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Heavens-Preview-Key');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}

function extractQueryParam(req, key) {
  if (req?.query && req.query[key] != null) return String(req.query[key]).trim();
  if (req?.url) {
    try {
      const u = new URL(req.url, 'http://localhost');
      return String(u.searchParams.get(key) || '').trim();
    } catch {
      return '';
    }
  }
  return '';
}

let cachedDefaultStore = null;
function getDefaultStore() {
  if (cachedDefaultStore) return cachedDefaultStore;
  const url = process.env.HEAVENS_SUPABASE_URL;
  const key = process.env.HEAVENS_SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  const { createClient } = require('@supabase/supabase-js');
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  cachedDefaultStore = createSupabaseDeliveryStore({ db });
  return cachedDefaultStore;
}

function createPersonalGuideHandler(deps = {}) {
  const synthFn = deps.synthesizeLedaSpeech || synthesizeLedaSpeech;
  const transcribeFn = deps.transcribeWordTimings || transcribeWordTimings;
  const resolveStore = deps.getStore || getDefaultStore;
  const singleFlight = deps.singleFlight || createSingleFlightCoalescer();
  const synthBudgetMs = Number.isFinite(Number(deps.synthBudgetMs))
    ? Math.max(5000, Math.min(MAX_STEP_SYNTH_BUDGET_MS, Number(deps.synthBudgetMs)))
    : MAX_STEP_SYNTH_BUDGET_MS;

  return async function heavensPersonalGuideHandler(req, res) {
    applyCors(req, res);
    const reply = (status, data) => {
      res.statusCode = status;
      res.end(JSON.stringify(data));
    };

    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return;
    }
    if (req.headers?.origin && !isOriginAllowed(req.headers.origin)) {
      return reply(403, { ok: false, error: 'Origin not allowed.' });
    }

    const store = resolveStore();
    if (!store) {
      return reply(503, {
        ok: false,
        code: 'HEAVENS_DB_NOT_CONFIGURED',
        error: 'Map of the Heavens account delivery store is not configured on this environment.',
      });
    }

    try {
      const authCtx = await store.authorizeRequest({
        authHeader: req.headers?.authorization,
        previewHeader: req.headers?.['x-heavens-preview-key'],
      });

      if (req.method === 'GET') {
        if (!authCtx?.user?.id) {
          return reply(401, { ok: false, error: 'Sign in with a user account to list saved guides.' });
        }
        const guides = await store.listPersonalizedGuides(authCtx.user.id);
        return reply(200, { ok: true, userId: authCtx.user.id, count: guides.length, guides });
      }

      if (req.method === 'DELETE') {
        if (!authCtx?.user?.id) {
          return reply(401, { ok: false, error: 'Sign in with a user account to delete saved guides.' });
        }
        const guideId = extractQueryParam(req, 'id');
        if (!guideId) return reply(400, { ok: false, error: 'Missing guide id.' });
        const deleted = await store.deletePersonalizedGuide(authCtx.user.id, guideId);
        return reply(deleted ? 200 : 404, { ok: deleted, deleted });
      }

      if (req.method !== 'POST') {
        return reply(405, { ok: false, error: 'Use GET, POST, or DELETE.' });
      }

      if (Number(req.headers?.['content-length'] || 0) > MAX_BODY_BYTES) {
        return reply(413, { ok: false, error: 'Tour manifest payload too large.' });
      }

      let body = req.body;
      if (typeof body === 'string') {
        if (Buffer.byteLength(body, 'utf8') > MAX_BODY_BYTES) {
          return reply(413, { ok: false, error: 'Tour manifest payload too large.' });
        }
        try {
          body = JSON.parse(body);
        } catch {
          return reply(400, { ok: false, error: 'Invalid JSON body.' });
        }
      }
      if (!body || typeof body !== 'object') {
        return reply(400, { ok: false, error: 'Invalid JSON body.' });
      }
      if (Buffer.byteLength(JSON.stringify(body), 'utf8') > MAX_BODY_BYTES) {
        return reply(413, { ok: false, error: 'Tour manifest payload too large.' });
      }

      const tour = body.tour;
      if (!tour || !Array.isArray(tour.lessons) || !isValidChartSignature(tour.chartSignature)) {
        return reply(400, { ok: false, error: 'Missing compiled tour manifest or invalid chartSignature.' });
      }
      const tourMode = String(tour.mode || 'personal_chart_and_app_tour').trim();
      if (!ALLOWED_GUIDE_MODES.has(tourMode)) {
        return reply(400, { ok: false, error: `Unsupported tour mode "${tourMode}".` });
      }

      store.assertCanGenerate(authCtx, tourMode);

      // 0. Server-side astronomical sanity & ephemeris cross-check on chartFacts BEFORE running QA / spending TTS quota
      const reqBirthProfile = body.birthProfile || tour.birthProfile || null;
      const factsSanity = validateChartFactsSanity(tour.chartFacts, reqBirthProfile);
      if (!factsSanity.valid) {
        return reply(400, {
          ok: false,
          code: 'INVALID_CHART_FACTS',
          error: `Malformed or impossible astronomical chartFacts: ${factsSanity.errors[0]}`,
          details: factsSanity.errors,
        });
      }
      const astroCheck = await verifyChartFactsAstronomically(
        tour.chartFacts,
        reqBirthProfile,
        tour.dateStr || null
      );
      if (!astroCheck.valid) {
        return reply(422, {
          ok: false,
          code: 'CHART_FACTS_EPHEMERIS_MISMATCH',
          ...(astroCheck.reason ? { reason: astroCheck.reason } : {}),
          error: `Astronomical ephemeris verification failed: ${astroCheck.errors[0]}`,
          details: astroCheck.errors,
        });
      }

      // 1. Pre-synthesis 4-Level QA Gate (blocks malformed, leaked, PII-containing, or inaccurate tours)
      const preQA = runFourLevelGuideQA(tour);
      if (!preQA.passed) {
        return reply(422, {
          ok: false,
          code: 'QA_GATE_VETO',
          error: 'Personalized guide failed 4-Level Quality Assurance Gate and was blocked from delivery.',
          qa: preQA,
        });
      }

      // 2. Cap synchronous synthesis strictly to 1 step per request (<45s budget inside 60s Vercel limit)
      const allSteps = tour.lessons.flatMap((l) => l.steps || []);
      const requestedIndices = Array.isArray(body.synthesizeSteps)
        ? [...new Set(body.synthesizeSteps.filter((n) => Number.isInteger(n) && n >= 0 && n < allSteps.length))]
        : [];
      const synthIndices = requestedIndices.slice(0, MAX_SYNC_SYNTH_STEPS);
      const deferredSteps = requestedIndices.slice(MAX_SYNC_SYNTH_STEPS);

      // Validate per-step script bounds and cacheKey mode consistency before spending TTS credits
      for (const idx of synthIndices) {
        const step = allSteps[idx];
        const scriptStr = String(step?.narrationScript || '').trim();
        if (!scriptStr || scriptStr.length > MAX_SCRIPT_CHARS) {
          return reply(400, { ok: false, error: `Step ${step?.clipId || idx} narrationScript exceeds ${MAX_SCRIPT_CHARS} character cap.` });
        }
        const fallbackBucket = String(tour.dateStr || '2026-12').slice(0, 7);
        const ck = String(step.audioSource?.cacheKey || `${tour.chartSignature}:${fallbackBucket}:${tourMode}:${step.clipId}`);
        if (!isValidCacheKey(ck) || ck.split(':')[2] !== tourMode) {
          return reply(400, { ok: false, error: `Invalid or mismatched cacheKey mode for ${step?.clipId || idx}.` });
        }
      }

      const audioClips = {};
      const audioArtifacts = [];
      const consumeAllowanceFn = deps.consumeAiAllowance || (
        typeof store.consumeAiAllowance === 'function' ? store.consumeAiAllowance : null
      );

      for (const idx of synthIndices) {
        const step = allSteps[idx];
        const fallbackBucket = String(tour.dateStr || '2026-12').slice(0, 7);
        const cacheKey = String(
          step.audioSource?.cacheKey ||
          `${tour.chartSignature}:${fallbackBucket}:${tourMode}:${step.clipId}`
        );
        const scriptHash = sha256Hex(`${LOCKED_VOICE_NAME}\n${LOCKED_LEDA_STYLE}\n${step.narrationScript}`);
        const requireAlignedBeats = Array.isArray(step.beats) && step.beats.length > 0;

        let clipResult = await store.lookupAudioCache({
          cacheKey,
          scriptHash,
          voiceId: 'leda-v1',
          requireAlignedBeats,
        });

        if (!clipResult) {
          const flightKey = `${cacheKey}|${scriptHash}|leda-v1|${requireAlignedBeats ? 'aligned' : 'raw'}`;
          const { value: sfResult, coalesced } = await singleFlight.run(flightKey, async () => {
            const lateHit = await store.lookupAudioCache({
              cacheKey,
              scriptHash,
              voiceId: 'leda-v1',
              requireAlignedBeats,
            });
            if (lateHit) return lateHit;

            // Enforce per-user daily call limit & monthly spend cap BEFORE cold Gemini TTS/STT spend
            if (!consumeAllowanceFn && !authCtx?.isPreviewKey) {
              const err = new Error('AI quota verification service is currently unavailable.');
              err.status = 503;
              err.code = 'AI_QUOTA_UNAVAILABLE';
              throw err;
            }
            if (consumeAllowanceFn) {
              await consumeAllowanceFn({
                authCtx,
                endpoint: 'heavens-personal-guide',
                mode: tourMode,
                units: 1,
                costMicrocents: estimateAiCostMicrocents({
                  scriptChars: String(step.narrationScript || '').length,
                  alignBeats: true,
                  polish: false,
                }),
              });
            }

            const tStart = Date.now();
            const ttsTimeoutMs = Math.min(DEFAULT_TTS_TIMEOUT_MS, Math.max(8000, synthBudgetMs - 14000));
            const synth = await synthFn({
              script: step.narrationScript,
              voice: LOCKED_VOICE_NAME,
              style: LOCKED_LEDA_STYLE,
              timeoutMs: ttsTimeoutMs,
              apiKey: deps.apiKey,
              fetchImpl: deps.fetchImpl,
            });
            let wordTimings = [];
            const remainingMs = synthBudgetMs - (Date.now() - tStart);
            const sttTimeoutMs = Math.min(DEFAULT_STT_TIMEOUT_MS, remainingMs - 2000);
            if (sttTimeoutMs >= 3000) {
              try {
                const stt = await transcribeFn({
                  audioBuffer: synth.audioBuffer,
                  mimeType: synth.mimeType,
                  timeoutMs: sttTimeoutMs,
                  apiKey: deps.apiKey,
                  fetchImpl: deps.fetchImpl,
                });
                wordTimings = stt.wordTimings || [];
              } catch {
                wordTimings = [];
              }
            }
            const beatAnchors = (step.beats || []).map((b, bIdx) => ({
              index: bIdx,
              anchorPhrase: b.anchorPhrase || '',
              fallbackAtFrac: b.atFrac,
            }));
            const aligned = alignBeatsToWordTimings({
              beatAnchors,
              wordTimings,
              durationSec: synth.durationSec || step.estSec,
            });

            // Guard T3-B1: NEVER poison 30-day cache with a failed-STT / low-alignment clip!
            const alignmentHealthy = !requireAlignedBeats || aligned.alignmentRatio >= 0.6;
            if (alignmentHealthy) {
              const stored = await store.storeAudioAndCache({
                cacheKey,
                scriptHash,
                voiceId: 'leda-v1',
                audioBuffer: synth.audioBuffer,
                mimeType: synth.mimeType,
                durationSec: aligned.durationSec,
                wordTimings,
                alignedBeats: aligned.alignedBeats,
              });
              return {
                cacheHit: false,
                audioUrl: stored.audioUrl,
                storagePath: stored.storagePath,
                mimeType: stored.mimeType,
                durationSec: aligned.durationSec,
                alignedBeats: aligned.alignedBeats,
                expiresAt: stored.expiresAt,
                wavMetrics: synth.wavMetrics,
              };
            }
            return {
              cacheHit: false,
              audioUrl: null,
              storagePath: null,
              mimeType: synth.mimeType,
              durationSec: aligned.durationSec,
              alignedBeats: aligned.alignedBeats,
              expiresAt: null,
              wavMetrics: synth.wavMetrics,
            };
          });
          clipResult = { ...sfResult, coalesced: Boolean(coalesced) };
        }

        if (Array.isArray(clipResult.alignedBeats) && clipResult.alignedBeats.length === (step.beats || []).length) {
          step.estSec = clipResult.durationSec || step.estSec;
          clipResult.alignedBeats.forEach((ab, bIdx) => {
            step.beats[bIdx].atFrac = ab.atFrac;
            step.beats[bIdx].estSec = ab.estSec;
            step.beats[bIdx].audioSynced = Boolean(ab.matched);
          });
        }

        audioClips[step.clipId] = {
          audioUrl: clipResult.audioUrl,
          storagePath: clipResult.storagePath,
          mimeType: clipResult.mimeType,
          durationSec: clipResult.durationSec,
          expiresAt: clipResult.expiresAt || null,
          cacheHit: Boolean(clipResult.cacheHit),
          coalesced: Boolean(clipResult.coalesced),
        };
        audioArtifacts.push({
          clipId: step.clipId,
          voice: LOCKED_VOICE_NAME,
          voiceId: 'leda-v1',
          durationSec: clipResult.durationSec,
          wavMetrics: clipResult.wavMetrics || null,
          alignedBeats: clipResult.alignedBeats || [],
        });
      }

      // 3. Final post-synthesis 4-Level QA Gate
      const finalQA = runFourLevelGuideQA(tour, { audioArtifacts });
      if (!finalQA.passed) {
        return reply(422, {
          ok: false,
          code: 'QA_GATE_VETO_POST_AUDIO',
          error: 'Synthesized audio failed post-synthesis 4-Level QA Gate.',
          qa: finalQA,
        });
      }

      // 4. Owner Preview Key skips FK-bound DB insert and returns clean ephemeral preview receipt
      if (authCtx.isPreviewKey || !authCtx.user?.id) {
        return reply(200, {
          ok: true,
          delivered: false,
          previewMode: true,
          chartSignature: tour.chartSignature,
          qa: finalQA,
          audioClips,
          deferredSteps,
        });
      }

      // 5. Deliver verified personalized guide to signed-in user's Supabase account
      const saved = await store.savePersonalizedGuide({
        userId: authCtx.user.id,
        chartSignature: tour.chartSignature,
        mode: tour.mode || 'personal_chart_and_app_tour',
        displayName: tour.displayName || authCtx.user.displayName || null,
        manifest: tour,
        qaReport: finalQA,
        audioClips,
        status: 'ready',
      });

      return reply(200, {
        ok: true,
        delivered: true,
        guideId: saved.id,
        status: saved.status,
        chartSignature: saved.chart_signature,
        qa: finalQA,
        audioClips,
        deferredSteps,
        expiresAt: saved.expires_at,
      });
    } catch (err) {
      const status = err?.status && err.status >= 400 && err.status < 600 ? err.status : 500;
      if (status === 429 && err?.code === 'QUOTA_EXCEEDED') {
        return reply(429, {
          ok: false,
          error: 'QUOTA_EXCEEDED',
          code: 'QUOTA_EXCEEDED',
          message: err.message,
          reason: err.quota?.reason || 'daily_quota_exceeded',
          dayUsed: err.quota?.dayUsed ?? null,
          dailyLimit: err.quota?.dailyLimit ?? null,
          resetAt: err.quota?.resetAt ?? null,
          monthCostMicrocents: err.quota?.monthCostMicrocents ?? null,
          monthlyCapMicrocents: err.quota?.monthlyCapMicrocents ?? null,
        });
      }
      return reply(status, {
        ok: false,
        code: err?.code || 'GUIDE_DELIVERY_FAILED',
        error: err?.status ? err.message : 'Unable to process personalized guide request right now.',
      });
    }
  };
}

const handler = createPersonalGuideHandler();
module.exports = handler;
module.exports.createPersonalGuideHandler = createPersonalGuideHandler;
module.exports.validateChartFactsSanity = validateChartFactsSanity;
module.exports.verifyChartFactsAstronomically = verifyChartFactsAstronomically;
