'use strict';

/**
 * Pathfindr Map of the Heavens — Buyer Personalization Parser & Geocoder
 * ======================================================================
 * Parses real-world TikTok Shop US Personalization strings & structured web inputs
 * (e.g. "June 20 1991, 8:30am, Winchester VA", "10/31/1995 Chicago IL",
 * "1988-03-14 23:15 Tokyo, Japan") into validated astronomical birth profiles
 * compatible with `heavens/src/ephemeris/astrology.js` (`computeBirthChart`).
 *
 * Features:
 *   - Robust date parsing (ISO, Month-Name Day Year, Day Month-Name Year, MM/DD/YYYY,
 *     auto-detected DD/MM/YYYY when day > 12, leap-year calendar validation).
 *   - Flexible 12h/24h time parsing, noon/midnight, and graceful Solar Noon (`12:00:00`)
 *     fallback with `timeKnown: false` when birth time is omitted or marked unknown.
 *   - Commercial-safe geocoding powered by Pathfindr's bundled `WORLD_CITIES` gazetteer
 *     + direct lat/lon coordinate parsing + optional configured fallback geocoder hook.
 *   - Historical DST-accurate timezone resolution via Node ICU `Intl.DateTimeFormat`
 *     with clean archival zone abbreviations (EDT/EST, CST/CDT, HST, JST, GMT/BST, etc.).
 *   - Strict validation & structured `needsClarification` states for unparseable notes.
 */

const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..', '..');

let _heavensModulesPromise = null;
async function loadHeavensModules() {
  if (!_heavensModulesPromise) {
    _heavensModulesPromise = Promise.all([
      import(pathToFileURL(path.join(ROOT, 'heavens/src/data/world-cities.js')).href),
      import(pathToFileURL(path.join(ROOT, 'heavens/src/ui/world-location-picker.js')).href),
    ]).then(([citiesMod, pickerMod]) => ({
      WORLD_CITIES: citiesMod.WORLD_CITIES,
      US_STATE_ABBR: citiesMod.US_STATE_ABBR,
      normalizeLocationSearchText: citiesMod.normalizeLocationSearchText,
      resolveTimezoneForDate: pickerMod.resolveTimezoneForDate,
      inferNearestIanaTz: pickerMod.inferNearestIanaTz,
      parseDirectCoordinates: pickerMod.parseDirectCoordinates,
      buildLocationProfile: pickerMod.buildLocationProfile,
      searchWorldwideLocations: pickerMod.searchWorldwideLocations,
    }));
  }
  return _heavensModulesPromise;
}

const MONTHS = Object.freeze({
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
});

const MONTH_PATTERN =
  'january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec';

const TZ_TOKEN_RE =
  /^(?:UTC|GMT|EST|EDT|CST|CDT|MST|MDT|PST|PDT|HST|HAST|HADT|AKST|AKDT|BST|CET|CEST|EET|EEST|JST|KST|IST|SGT|HKT|AEST|AEDT|ACST|ACDT|AWST|NZST|NZDT)$/i;

const EXPLICIT_TZ_OFFSETS = Object.freeze({
  UTC: '+00:00', GMT: '+00:00',
  EST: '-05:00', EDT: '-04:00',
  CST: '-06:00', CDT: '-05:00',
  MST: '-07:00', MDT: '-06:00',
  PST: '-08:00', PDT: '-07:00',
  HST: '-10:00', HAST: '-10:00', HADT: '-09:00',
  AKST: '-09:00', AKDT: '-08:00',
  BST: '+01:00',
  CET: '+01:00', CEST: '+02:00',
  EET: '+02:00', EEST: '+03:00',
  JST: '+09:00', KST: '+09:00',
  IST: '+05:30',
  SGT: '+08:00', HKT: '+08:00',
  AEST: '+10:00', AEDT: '+11:00',
  ACST: '+09:30', ACDT: '+10:30',
  AWST: '+08:00',
  NZST: '+12:00', NZDT: '+13:00',
});

function resolveExplicitTzHint(tzHint, ianaTz = null) {
  if (!tzHint) return null;
  const code = String(tzHint).trim().toUpperCase();
  if (!Object.hasOwn(EXPLICIT_TZ_OFFSETS, code)) return null;
  if (code === 'CST' && (ianaTz === 'Asia/Shanghai' || ianaTz === 'Asia/Taipei')) {
    return { tzOffsetStr: '+08:00', tzLabel: 'CST' };
  }
  if (code === 'IST' && ianaTz === 'Europe/Dublin') {
    return { tzOffsetStr: '+01:00', tzLabel: 'IST' };
  }
  return { tzOffsetStr: EXPLICIT_TZ_OFFSETS[code], tzLabel: code };
}

/**
 * Strict Law 2 numeric validator — rejects null, undefined, empty strings, booleans,
 * objects, arrays, NaN, and Infinity so missing coords NEVER coerce to Null Island (0, 0).
 */
function toFiniteNumberOrNull(value) {
  if (value === null || value === undefined || typeof value === 'boolean' || typeof value === 'object') {
    return null;
  }
  if (typeof value === 'string' && value.trim() === '') {
    return null;
  }
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return Object.is(n, -0) ? 0 : n;
}

const KNOWN_IANA_LABELS = Object.freeze({
  'Asia/Tokyo': { std: 'JST', dst: 'JST', stdOffsetMin: 540, dstOffsetMin: 540 },
  'Asia/Seoul': { std: 'KST', dst: 'KST', stdOffsetMin: 540, dstOffsetMin: 540 },
  'Asia/Singapore': { std: 'SGT', dst: 'SGT', stdOffsetMin: 480, dstOffsetMin: 480 },
  'Asia/Hong_Kong': { std: 'HKT', dst: 'HKT', stdOffsetMin: 480, dstOffsetMin: 480 },
  'Asia/Shanghai': { std: 'CST', dst: 'CST', stdOffsetMin: 480, dstOffsetMin: 480 },
  'Asia/Taipei': { std: 'CST', dst: 'CST', stdOffsetMin: 480, dstOffsetMin: 480 },
  'Asia/Kolkata': { std: 'IST', dst: 'IST', stdOffsetMin: 330, dstOffsetMin: 330 },
  'Asia/Dubai': { std: 'GST', dst: 'GST', stdOffsetMin: 240, dstOffsetMin: 240 },
  'Europe/London': { std: 'GMT', dst: 'BST', stdOffsetMin: 0, dstOffsetMin: 60 },
  'Europe/Dublin': { std: 'GMT', dst: 'IST', stdOffsetMin: 0, dstOffsetMin: 60 },
  'Europe/Paris': { std: 'CET', dst: 'CEST', stdOffsetMin: 60, dstOffsetMin: 120 },
  'Europe/Berlin': { std: 'CET', dst: 'CEST', stdOffsetMin: 60, dstOffsetMin: 120 },
  'Europe/Rome': { std: 'CET', dst: 'CEST', stdOffsetMin: 60, dstOffsetMin: 120 },
  'Europe/Madrid': { std: 'CET', dst: 'CEST', stdOffsetMin: 60, dstOffsetMin: 120 },
  'Europe/Amsterdam': { std: 'CET', dst: 'CEST', stdOffsetMin: 60, dstOffsetMin: 120 },
  'Europe/Brussels': { std: 'CET', dst: 'CEST', stdOffsetMin: 60, dstOffsetMin: 120 },
  'Europe/Zurich': { std: 'CET', dst: 'CEST', stdOffsetMin: 60, dstOffsetMin: 120 },
  'Europe/Vienna': { std: 'CET', dst: 'CEST', stdOffsetMin: 60, dstOffsetMin: 120 },
  'Europe/Stockholm': { std: 'CET', dst: 'CEST', stdOffsetMin: 60, dstOffsetMin: 120 },
  'Europe/Oslo': { std: 'CET', dst: 'CEST', stdOffsetMin: 60, dstOffsetMin: 120 },
  'Europe/Copenhagen': { std: 'CET', dst: 'CEST', stdOffsetMin: 60, dstOffsetMin: 120 },
  'Europe/Prague': { std: 'CET', dst: 'CEST', stdOffsetMin: 60, dstOffsetMin: 120 },
  'Europe/Warsaw': { std: 'CET', dst: 'CEST', stdOffsetMin: 60, dstOffsetMin: 120 },
  'Europe/Athens': { std: 'EET', dst: 'EEST', stdOffsetMin: 120, dstOffsetMin: 180 },
  'Europe/Lisbon': { std: 'WET', dst: 'WEST', stdOffsetMin: 0, dstOffsetMin: 60 },
  'Australia/Sydney': { std: 'AEST', dst: 'AEDT', stdOffsetMin: 600, dstOffsetMin: 660 },
  'Australia/Melbourne': { std: 'AEST', dst: 'AEDT', stdOffsetMin: 600, dstOffsetMin: 660 },
  'Australia/Brisbane': { std: 'AEST', dst: 'AEST', stdOffsetMin: 600, dstOffsetMin: 600 },
  'Australia/Perth': { std: 'AWST', dst: 'AWST', stdOffsetMin: 480, dstOffsetMin: 480 },
  'Pacific/Auckland': { std: 'NZST', dst: 'NZDT', stdOffsetMin: 720, dstOffsetMin: 780 },
  'Pacific/Honolulu': { std: 'HST', dst: 'HST', stdOffsetMin: -600, dstOffsetMin: -600 },
  'America/Phoenix': { std: 'MST', dst: 'MST', stdOffsetMin: -420, dstOffsetMin: -420 },
});

function pad2(n) {
  return String(Math.trunc(Number(n) || 0)).padStart(2, '0');
}

function isValidCalendarDate(year, month, day) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (year < 1850 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() + 1 === month &&
    d.getUTCDate() === day
  );
}

function expandTwoDigitYear(yy, referenceYear = new Date().getUTCFullYear()) {
  const num = Number(yy);
  if (!Number.isInteger(num) || num < 0 || num > 99) return null;
  const pivot = referenceYear % 100;
  return num <= pivot ? 2000 + num : 1900 + num;
}

function formatDateIso(year, month, day) {
  return `${String(year).padStart(4, '0')}-${pad2(month)}-${pad2(day)}`;
}

/**
 * Normalize historical timezone abbreviation for display (`JST`, `BST`, `EDT`, `CST`, etc.)
 * without altering the exact ICU historical UTC offset.
 */
function normalizeTzDisplayLabel(ianaTz, dateStr, tzOffsetStr, rawLabel) {
  if (rawLabel && !/^UTC(?:[+-]|$)/i.test(rawLabel) && !/^GMT(?:[+-]|$)/i.test(rawLabel)) {
    return rawLabel;
  }
  const entry = ianaTz ? KNOWN_IANA_LABELS[ianaTz] : null;
  if (entry && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    try {
      const [y] = dateStr.split('-').map(Number);
      const janFmt = new Intl.DateTimeFormat('en-US', { timeZone: ianaTz, timeZoneName: 'shortOffset' });
      const julFmt = new Intl.DateTimeFormat('en-US', { timeZone: ianaTz, timeZoneName: 'shortOffset' });
      const janOff = janFmt.formatToParts(new Date(Date.UTC(y, 0, 15, 12))).find((p) => p.type === 'timeZoneName')?.value || '';
      const julOff = julFmt.formatToParts(new Date(Date.UTC(y, 6, 15, 12))).find((p) => p.type === 'timeZoneName')?.value || '';
      const parseGmt = (s) => {
        const m = s.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
        if (!m) return 0;
        return (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] || 0));
      };
      const curMatch = String(tzOffsetStr || '').match(/^([+-])(\d{2}):(\d{2})$/);
      const curMin = curMatch
        ? (curMatch[1] === '-' ? -1 : 1) * (Number(curMatch[2]) * 60 + Number(curMatch[3]))
        : 0;
      if (janOff === julOff) {
        // Handle historical year-round DST (e.g. UK 1968–1971 British Standard Time at +01:00)
        if (entry.dst !== entry.std && Number.isFinite(entry.dstOffsetMin) && curMin === entry.dstOffsetMin) {
          return entry.dst;
        }
        if (Number.isFinite(entry.stdOffsetMin) && curMin > entry.stdOffsetMin) {
          return entry.dst;
        }
        return entry.std;
      }
      // Compare current offset minutes vs Jan & Jul offsets to determine DST vs Standard
      const stdMin = Math.min(parseGmt(janOff), parseGmt(julOff));
      return curMin > stdMin ? entry.dst : entry.std;
    } catch {
      return entry.std;
    }
  }
  return rawLabel || (tzOffsetStr === '+00:00' ? 'UTC' : `UTC${tzOffsetStr}`);
}

function makeClarificationError(code, message, missingFields = [], partial = {}) {
  return {
    ok: false,
    needsClarification: true,
    code,
    message,
    missingFields,
    partial,
  };
}

/**
 * Extract date string (YYYY-MM-DD) from raw personalization text and return remaining text.
 */
function extractDatePart(rawText, options = {}) {
  const refYear = options.referenceYear || new Date().getUTCFullYear();
  let text = String(rawText || '').trim();

  // 1. ISO YYYY-MM-DD / YYYY/MM/DD / YYYY.MM.DD
  const isoRe = /\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/;
  let m = text.match(isoRe);
  if (m) {
    const year = Number(m[1]);
    const month = Number(m[2]);
    const day = Number(m[3]);
    if (!isValidCalendarDate(year, month, day)) {
      return { error: makeClarificationError('INVALID_DATE', `Invalid calendar date "${m[0]}". Please confirm birth month, day, and year.`, ['birthDate']) };
    }
    return {
      dateStr: formatDateIso(year, month, day),
      matched: m[0],
      remainder: (text.slice(0, m.index) + ' ' + text.slice(m.index + m[0].length)).trim(),
      assumedDateOrder: null,
    };
  }

  // 2. Month-name first: "June 20 1991", "Oct 12, 1990", "December 1st, 2001", "May 5 '92"
  const mdyTextRe = new RegExp(
    `\\b(${MONTH_PATTERN})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,|\\s)+(?:'?(\\d{2}|\\d{4}))\\b`,
    'i'
  );
  m = text.match(mdyTextRe);
  if (m) {
    const month = MONTHS[m[1].toLowerCase()];
    const day = Number(m[2]);
    const yearRaw = m[3];
    const year = yearRaw.length === 2 ? expandTwoDigitYear(yearRaw, refYear) : Number(yearRaw);
    if (!isValidCalendarDate(year, month, day)) {
      return { error: makeClarificationError('INVALID_DATE', `Invalid calendar date "${m[0]}". Please verify the day and year.`, ['birthDate']) };
    }
    return {
      dateStr: formatDateIso(year, month, day),
      matched: m[0],
      remainder: (text.slice(0, m.index) + ' ' + text.slice(m.index + m[0].length)).trim(),
      assumedDateOrder: null,
    };
  }

  // 3. Day-first with month name: "20 Aug 1985", "20th June, 1991"
  const dmyTextRe = new RegExp(
    `\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTH_PATTERN})\\.?(?:,|\\s)+(?:'?(\\d{2}|\\d{4}))\\b`,
    'i'
  );
  m = text.match(dmyTextRe);
  if (m) {
    const day = Number(m[1]);
    const month = MONTHS[m[2].toLowerCase()];
    const yearRaw = m[3];
    const year = yearRaw.length === 2 ? expandTwoDigitYear(yearRaw, refYear) : Number(yearRaw);
    if (!isValidCalendarDate(year, month, day)) {
      return { error: makeClarificationError('INVALID_DATE', `Invalid calendar date "${m[0]}". Please verify the day and year.`, ['birthDate']) };
    }
    return {
      dateStr: formatDateIso(year, month, day),
      matched: m[0],
      remainder: (text.slice(0, m.index) + ' ' + text.slice(m.index + m[0].length)).trim(),
      assumedDateOrder: null,
    };
  }

  // 4. Numeric MM/DD/YYYY or MM-DD-YYYY or DD/MM/YYYY
  const numDateRe = /\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})\b/;
  m = text.match(numDateRe);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    const yearRaw = m[3];
    const year = yearRaw.length === 2 ? expandTwoDigitYear(yearRaw, refYear) : Number(yearRaw);
    let month;
    let day;
    let assumedDateOrder = null;

    if (options.dateOrder === 'DMY' || (a > 12 && b <= 12)) {
      day = a;
      month = b;
      assumedDateOrder = a > 12 ? 'auto_dmy' : 'configured_dmy';
    } else {
      month = a;
      day = b;
      if (a <= 12 && b <= 12 && a !== b) {
        assumedDateOrder = 'assumed_mdy';
      }
    }

    if (!isValidCalendarDate(year, month, day)) {
      return { error: makeClarificationError('INVALID_DATE', `Invalid calendar date "${m[0]}". Use Month Day Year or MM/DD/YYYY.`, ['birthDate']) };
    }
    return {
      dateStr: formatDateIso(year, month, day),
      matched: m[0],
      remainder: (text.slice(0, m.index) + ' ' + text.slice(m.index + m[0].length)).trim(),
      assumedDateOrder,
    };
  }

  return {
    error: makeClarificationError(
      'MISSING_DATE',
      'Could not find a valid birth date (include Month Day Year, e.g. "June 20 1991" or "10/31/1995").',
      ['birthDate']
    ),
  };
}

/**
 * Extract time string (`HH:MM:SS`) and `timeKnown` boolean from text remaining after date extraction.
 * Falls back cleanly to Solar Noon (`12:00:00`, `timeKnown: false`) when missing or marked unknown.
 */
function extractTimePart(textAfterDate) {
  const text = String(textAfterDate || '');

  // 1. Explicit unknown-time phrases
  const unknownRe =
    /(?:^|[\s,;|•·\n])(?:time\s*(?:is\s*)?unknown|unknown\s*(?:birth\s*)?time|birth\s*time\s*unknown|no\s*(?:birth\s*)?time|don'?t\s*know(?:\s*time)?|do\s*not\s*know(?:\s*time)?|not\s*sure(?:\s*of\s*time)?|unsure(?:\s*of\s*time)?|idk|tbd|n\/a)(?=$|[\s,;|•·\n])/i;
  let m = text.match(unknownRe);
  if (m) {
    const idx = m.index;
    return {
      timeStr: '12:00:00',
      timeKnown: false,
      timeSource: 'unknown_phrase',
      remainder: (text.slice(0, idx) + ' ' + text.slice(idx + m[0].length)).trim(),
    };
  }

  // 2. Solar noon explicitly marked -> Solar Noon fallback (no exact birth time)
  const solarNoonRe = /(?:^|[\s,;|•·\n])solar\s*noon(?=$|[\s,;|•·\n])/i;
  m = text.match(solarNoonRe);
  if (m) {
    const idx = m.index;
    return {
      timeStr: '12:00:00',
      timeKnown: false,
      timeSource: 'solar_noon_phrase',
      remainder: (text.slice(0, idx) + ' ' + text.slice(idx + m[0].length)).trim(),
    };
  }

  // 3. Colon-separated time: "8:30am", "23:15", "08:30:15", "11:55 p.m.", "08:30 EDT"
  const colonTimeRe =
    /(?:\b(?:at|@)\s+)?\b(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(a\.?\s*m\.?|p\.?\s*m\.?)?(?:\s+([A-Z]{2,5}))?(?=$|[\s,;|•·\n])/i;
  m = text.match(colonTimeRe);
  if (m) {
    let hh = Number(m[1]);
    const mm = Number(m[2]);
    const ss = m[3] ? Number(m[3]) : 0;
    const ampmRaw = m[4] ? m[4].replace(/[.\s]/g, '').toLowerCase() : '';
    const tzHint = m[5] && TZ_TOKEN_RE.test(m[5]) ? m[5].toUpperCase() : null;

    if (mm < 0 || mm > 59 || ss < 0 || ss > 59) {
      return {
        error: makeClarificationError('INVALID_TIME', `Invalid birth time "${m[0].trim()}". Minutes/seconds must be 00–59.`, ['birthTime']),
      };
    }
    if (ampmRaw) {
      if (hh < 1 || hh > 12) {
        return {
          error: makeClarificationError('INVALID_TIME', `Invalid 12-hour birth time "${m[0].trim()}".`, ['birthTime']),
        };
      }
      if (ampmRaw === 'am') {
        hh = hh === 12 ? 0 : hh;
      } else if (ampmRaw === 'pm') {
        hh = hh === 12 ? 12 : hh + 12;
      }
    } else if (hh < 0 || hh > 23) {
      return {
        error: makeClarificationError('INVALID_TIME', `Invalid 24-hour birth time "${m[0].trim()}". Hour must be 0–23.`, ['birthTime']),
      };
    }

    // Consume timezone hint ONLY if it matched TZ_TOKEN_RE, otherwise keep it for city matching!
    const consumeLen = tzHint
      ? m[0].length
      : m[5]
        ? m[0].length - m[5].length
        : m[0].length;

    return {
      timeStr: `${pad2(hh)}:${pad2(mm)}:${pad2(ss)}`,
      timeKnown: true,
      timeSource: ampmRaw ? 'explicit_12h' : 'explicit_24h',
      tzHint,
      remainder: (text.slice(0, m.index) + ' ' + text.slice(m.index + consumeLen)).trim(),
    };
  }

  // 4. Hour-only 12h time with am/pm: "9pm", "8 am", "12 p.m."
  const hourAmPmRe =
    /(?:\b(?:at|@)\s+)?\b(\d{1,2})\s*(a\.?\s*m\.?|p\.?\s*m\.?)(?:\s+([A-Z]{2,5}))?(?=$|[\s,;|•·\n])/i;
  m = text.match(hourAmPmRe);
  if (m) {
    let hh = Number(m[1]);
    const ampmRaw = m[2].replace(/[.\s]/g, '').toLowerCase();
    const tzHint = m[3] && TZ_TOKEN_RE.test(m[3]) ? m[3].toUpperCase() : null;
    if (hh < 1 || hh > 12) {
      return {
        error: makeClarificationError('INVALID_TIME', `Invalid birth time "${m[0].trim()}".`, ['birthTime']),
      };
    }
    if (ampmRaw === 'am') hh = hh === 12 ? 0 : hh;
    else hh = hh === 12 ? 12 : hh + 12;

    const consumeLen = tzHint
      ? m[0].length
      : m[3]
        ? m[0].length - m[3].length
        : m[0].length;

    return {
      timeStr: `${pad2(hh)}:00:00`,
      timeKnown: true,
      timeSource: 'explicit_hour_ampm',
      tzHint,
      remainder: (text.slice(0, m.index) + ' ' + text.slice(m.index + consumeLen)).trim(),
    };
  }

  // 5. Explicit "noon" or "midnight"
  const noonMidnightRe = /(?:\b(?:at|@)\s+)?\b(noon|midnight)\b(?:\s+([A-Z]{2,5}))?/i;
  m = text.match(noonMidnightRe);
  if (m) {
    const word = m[1].toLowerCase();
    const tzHint = m[2] && TZ_TOKEN_RE.test(m[2]) ? m[2].toUpperCase() : null;
    const consumeLen = tzHint
      ? m[0].length
      : m[2]
        ? m[0].length - m[2].length
        : m[0].length;
    return {
      timeStr: word === 'midnight' ? '00:00:00' : '12:00:00',
      timeKnown: true,
      timeSource: `explicit_${word}`,
      tzHint,
      remainder: (text.slice(0, m.index) + ' ' + text.slice(m.index + consumeLen)).trim(),
    };
  }

  // 6. Graceful Solar Noon fallback when no time provided
  return {
    timeStr: '12:00:00',
    timeKnown: false,
    timeSource: 'solar_noon_fallback',
    tzHint: null,
    remainder: text.trim(),
  };
}

/**
 * Clean remaining location text after date & time extraction.
 */
function cleanLocationText(rawRemainder) {
  let loc = String(rawRemainder || '')
    .replace(/\r?\n/g, ' ')
    // Strip structured form prefixes like "Date:", "Time:", "Birth City:", "Location:"
    .replace(/\b(?:birth\s*)?(?:date|dob|time|city|town|place|location|birthplace)\s*[:=-]\s*/gi, ' ')
    // Strip leading/trailing separators and bullets
    .replace(/^[\s,;|•·\-–—/]+|[\s,;|•·\-–—/]+$/g, '')
    // Strip conversational leading words like "born on", "at", "in", "from"
    .replace(/^(?:born|on|at|in|from)\b[\s,:-]*/i, '')
    // Repeat once for "born in ..."
    .replace(/^(?:on|at|in|from)\b[\s,:-]*/i, '')
    // Strip orphaned timezone tokens at start/end if separated by spaces/commas (never touch "IN" in ", IN" when preceded by a word!)
    .replace(/\s+/g, ' ')
    .trim();

  // Remove leading timezone tag if present (e.g. "EDT, Winchester, VA")
  const leadTz = loc.match(/^([A-Z]{2,5})(?:[\s,;|•·]+)(.+)$/);
  if (leadTz && TZ_TOKEN_RE.test(leadTz[1])) {
    loc = leadTz[2].trim();
  }

  // Clean dangling punctuation
  loc = loc.replace(/^[\s,;|•·\-–—/]+|[\s,;|•·\-–—/]+$/g, '').trim();
  return loc;
}

/**
 * Normalize common city/country/state shorthands so bundled gazetteer search resolves cleanly.
 */
function buildLocationCandidateQueries(rawLoc, normalizeFn) {
  const queries = [];
  const baseNorm = normalizeFn(rawLoc);
  if (!baseNorm) return queries;

  const pushUnique = (q) => {
    const clean = String(q || '').replace(/\s+/g, ' ').trim();
    if (clean && !queries.includes(clean)) queries.push(clean);
  };

  // Strip trailing 5-digit US ZIP code if present
  const strippedZip = String(rawLoc || '').replace(/\b\d{5}(?:-\d{4})?\s*$/, '').trim();
  const tokens = normalizeFn(strippedZip || rawLoc).split(' ').filter(Boolean);

  // Common city/country token expansions
  const expanded = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t === 'nyc' || (t === 'ny' && tokens.length === 1)) {
      expanded.push('new', 'york');
    } else if (t === 'bk' || t === 'bklyn') {
      expanded.push('brooklyn');
    } else if (t === 'sf') {
      expanded.push('san', 'francisco');
    } else if (t === 'slc') {
      expanded.push('salt', 'lake', 'city');
    } else if (t === 'dc' && (i === 0 || tokens[i - 1] === 'washington')) {
      if (i === 0) expanded.push('washington');
      expanded.push('district', 'of', 'columbia');
    } else if (t === 'la' && i === 0 && (tokens.length === 1 || tokens[i + 1] === 'ca' || tokens[i + 1] === 'california' || tokens[i + 1] === 'usa')) {
      expanded.push('los', 'angeles');
    } else if (t === 'uk' && i > 0) {
      expanded.push('united', 'kingdom');
    } else if ((t === 'usa' || t === 'us') && i > 0) {
      expanded.push('united', 'states');
    } else if (t === 'st' && i < tokens.length - 1) {
      expanded.push('st');
    } else {
      expanded.push(t);
    }
  }
  const expandedStr = expanded.join(' ');
  if (expandedStr !== baseNorm) {
    pushUnique(expandedStr);
  }
  pushUnique(rawLoc.trim());
  if (strippedZip && strippedZip !== rawLoc.trim()) {
    pushUnique(strippedZip);
  }

  // If "new york city" -> also try "new york"
  if (expandedStr.includes('new york city')) {
    pushUnique(expandedStr.replace('new york city', 'new york'));
  }

  // If trailing country qualifier like "united states", also keep a variant with state/city only
  if (expanded.length >= 3 && expanded.slice(-2).join(' ') === 'united states') {
    pushUnique(expanded.slice(0, -2).join(' '));
  }

  // Handle "Kahului, Maui, HI" -> try dropping middle island/county token if full query misses
  if (rawLoc.includes(',')) {
    const parts = rawLoc.split(',').map((p) => normalizeFn(p)).filter(Boolean);
    if (parts.length >= 2) {
      pushUnique(`${parts[0]} ${parts[parts.length - 1]}`);
    }
  }

  return queries;
}

/**
 * Synchronous parser for raw TikTok Shop / web buyer personalization strings.
 * Extracts `dateStr`, `timeStr`, `timeKnown`, and cleaned `locationQuery`.
 */
function parsePersonalizationTextOnly(rawText, options = {}) {
  const input = String(rawText || '').trim();
  if (!input) {
    return makeClarificationError(
      'EMPTY_PERSONALIZATION',
      'Buyer personalization text is blank. Ask buyer for Birth Date, Birth Time (optional), and Birth City/State or Country.',
      ['birthDate', 'birthLocation']
    );
  }

  // Guard against generic gift notes or greetings with zero birth info
  const dateRes = extractDatePart(input, options);
  if (dateRes.error) {
    return dateRes.error;
  }

  const timeRes = extractTimePart(dateRes.remainder);
  if (timeRes.error) {
    return timeRes.error;
  }

  const locationQuery = cleanLocationText(timeRes.remainder);
  if (!locationQuery || locationQuery.length < 2) {
    return makeClarificationError(
      'MISSING_LOCATION',
      'Could not find a birth city/location. Please confirm Birth City and State/Country.',
      ['birthLocation'],
      {
        dateStr: dateRes.dateStr,
        timeStr: timeRes.timeStr,
        timeKnown: timeRes.timeKnown,
      }
    );
  }

  return {
    ok: true,
    needsClarification: false,
    rawInput: input,
    dateStr: dateRes.dateStr,
    timeStr: timeRes.timeStr,
    timeKnown: timeRes.timeKnown,
    timeSource: timeRes.timeSource,
    tzHint: timeRes.tzHint || null,
    assumedDateOrder: dateRes.assumedDateOrder,
    locationQuery,
  };
}

/**
 * Resolve any city string or coordinate string into full Pathfindr location profile
 * with exact lat/lon & historical DST-accurate timezone offset for `dateStr`.
 */
async function resolveBirthLocation(locationQuery, dateStr = '2026-12-13', options = {}) {
  const q = String(locationQuery || '').trim();
  if (!q) {
    return {
      ok: false,
      needsClarification: true,
      code: 'MISSING_LOCATION',
      message: 'Birth location is empty.',
    };
  }

  const mods = await loadHeavensModules();
  const timeStr = options.timeStr || '12:00:00';
  const candidates = buildLocationCandidateQueries(q, mods.normalizeLocationSearchText);

  let resolved = null;
  for (const cand of candidates) {
    // Direct coordinates first
    const direct = mods.parseDirectCoordinates(cand);
    if (direct) {
      resolved = mods.buildLocationProfile(direct, dateStr, timeStr);
      resolved.source = 'direct_coordinates';
      break;
    }

    const matches = await mods.searchWorldwideLocations(cand, { dateStr, timeStr });
    if (matches && matches.length > 0) {
      resolved = { ...matches[0], source: 'world_cities_gazetteer' };
      break;
    }
  }

  // Optional external geocoding fallback (injected in tests or configured via Geoapify/Google key)
  if (!resolved && typeof options.geocodeFallback === 'function') {
    const ext = await options.geocodeFallback(q, dateStr);
    const extLat = toFiniteNumberOrNull(ext?.latDeg);
    const extLon = toFiniteNumberOrNull(ext?.lonDeg);
    if (ext && extLat !== null && extLon !== null) {
      resolved = mods.buildLocationProfile({ ...ext, latDeg: extLat, lonDeg: extLon }, dateStr, timeStr);
      resolved.source = ext.source || 'external_geocode_fallback';
    }
  }

  // Optional commercial Geoapify API fallback when GEOAPIFY_API_KEY is explicitly configured
  if (!resolved && options.geoapifyApiKey) {
    const fetcher = options.fetcher || globalThis.fetch;
    if (typeof fetcher === 'function') {
      const url = `https://api.geoapify.com/v1/geocode/search?text=${encodeURIComponent(q)}&limit=1&apiKey=${encodeURIComponent(options.geoapifyApiKey)}`;
      try {
        const res = await fetcher(url);
        if (res && res.ok) {
          const data = await res.json();
          const props = data?.features?.[0]?.properties;
          const gLat = toFiniteNumberOrNull(props?.lat);
          const gLon = toFiniteNumberOrNull(props?.lon);
          if (props && gLat !== null && gLon !== null) {
            resolved = mods.buildLocationProfile(
              {
                name: props.city || props.town || props.village || props.name || q,
                admin1: props.state || props.county || '',
                country: props.country || '',
                latDeg: gLat,
                lonDeg: gLon,
                ianaTz: props.timezone?.name || null,
              },
              dateStr,
              timeStr
            );
            resolved.source = 'geoapify_geocode';
          }
        }
      } catch {
        // Fall through to UNRESOLVED_LOCATION cleanly
      }
    }
  }

  if (!resolved) {
    return {
      ok: false,
      needsClarification: true,
      code: 'UNRESOLVED_LOCATION',
      message: `Could not match birth location "${q}". Ask buyer for closest major city + state/country or lat, lon coordinates.`,
    };
  }

  // Always resolve exact historical offset at (dateStr, timeStr) so pre-2AM DST transitions are exact
  const tzAtTime = mods.resolveTimezoneForDate(resolved.ianaTz || null, dateStr, resolved.lonDeg, timeStr);
  resolved.tzOffsetStr = tzAtTime.tzOffsetStr;
  resolved.tzLabel = tzAtTime.tzLabel;

  // Normalize display timezone label (e.g. Asia/Tokyo -> JST, Europe/London -> GMT/BST)
  const tzLabel = normalizeTzDisplayLabel(
    resolved.ianaTz,
    dateStr,
    resolved.tzOffsetStr,
    resolved.tzLabel
  );

  return {
    ok: true,
    ...resolved,
    tzLabel,
  };
}

/**
 * Full async entry point: accepts either a raw personalization string OR a structured
 * profile object `{ birthDate, birthTime, birthLocation, timeKnown }` and returns a
 * validated, historical-DST-resolved birth profile ready for `computeBirthChart` & `render-custom-heavens-tee.mjs`.
 */
async function parseBuyerPersonalization(rawInput, options = {}) {
  let parsedText;

  if (rawInput && typeof rawInput === 'object') {
    const dateInput = String(rawInput.birthDate || rawInput.dateStr || '').trim();
    const timeInput = rawInput.birthTime != null ? String(rawInput.birthTime).trim() : (rawInput.timeStr != null ? String(rawInput.timeStr).trim() : '');
    const locInput = String(rawInput.birthLocation || rawInput.location || rawInput.locationName || rawInput.label || '').trim();

    const explicitTimeUnknown = rawInput.timeUnknown === true || rawInput.timeKnown === false;

    // Direct lat/lon supplied in structured payload (Law 2: strict toFiniteNumberOrNull — never coerce null -> 0!)
    const rawLat = toFiniteNumberOrNull(rawInput.latDeg);
    const rawLon = toFiniteNumberOrNull(rawInput.lonDeg);
    if (dateInput && rawLat !== null && rawLon !== null) {
      const dateCheck = extractDatePart(dateInput, options);
      if (dateCheck.error) return dateCheck.error;
      const timeKnownExplicit = explicitTimeUnknown
        ? false
        : (rawInput.timeKnown !== undefined ? Boolean(rawInput.timeKnown) : Boolean(timeInput));
      const timeCheck = timeKnownExplicit && timeInput
        ? extractTimePart(timeInput)
        : {
            timeStr: '12:00:00',
            timeKnown: false,
            timeSource: explicitTimeUnknown ? 'explicit_time_unknown' : 'solar_noon_fallback',
            tzHint: null,
          };
      if (timeCheck.error) return timeCheck.error;
      const effectiveTimeStr = timeKnownExplicit ? timeCheck.timeStr : '12:00:00';
      const mods = await loadHeavensModules();
      const resolvedIanaTz =
        rawInput.ianaTz ||
        (typeof mods.inferNearestIanaTz === 'function' ? mods.inferNearestIanaTz(rawLat, rawLon) : null);
      const tz = mods.resolveTimezoneForDate(resolvedIanaTz || null, dateCheck.dateStr, rawLon, effectiveTimeStr);
      const explicitTz = resolveExplicitTzHint(timeCheck.tzHint, resolvedIanaTz || null);
      const tzOffsetStr = rawInput.tzOffsetStr || explicitTz?.tzOffsetStr || tz.tzOffsetStr;
      const tzLabel = rawInput.tzLabel || explicitTz?.tzLabel || normalizeTzDisplayLabel(resolvedIanaTz || null, dateCheck.dateStr, tz.tzOffsetStr, tz.tzLabel);
      const label = locInput || `${Math.abs(rawLat).toFixed(2)}°${rawLat >= 0 ? 'N' : 'S'}, ${Math.abs(rawLon).toFixed(2)}°${rawLon >= 0 ? 'E' : 'W'}`;
      return {
        ok: true,
        needsClarification: false,
        rawInput: JSON.stringify(rawInput),
        dateStr: dateCheck.dateStr,
        timeStr: effectiveTimeStr,
        timeKnown: timeKnownExplicit && timeCheck.timeKnown !== false,
        timeSource: timeCheck.timeSource,
        tzHint: timeCheck.tzHint || null,
        assumedDateOrder: dateCheck.assumedDateOrder,
        label,
        locationName: label.toUpperCase(),
        titleLocation: String(rawInput.titleLocation || label.split(',')[0]).trim().toUpperCase().slice(0, 26),
        latDeg: rawLat,
        lonDeg: rawLon,
        ianaTz: resolvedIanaTz || null,
        tzOffsetStr,
        tzLabel,
        locationSource: 'structured_coordinates',
      };
    }

    // Combined structured text fallback
    const combined = [dateInput, explicitTimeUnknown ? '' : timeInput, locInput].filter(Boolean).join(', ');
    parsedText = parsePersonalizationTextOnly(combined, options);
    if (parsedText.ok && explicitTimeUnknown) {
      parsedText.timeKnown = false;
      parsedText.timeStr = '12:00:00';
      parsedText.timeSource = rawInput.timeUnknown === true ? 'explicit_time_unknown' : 'explicit_flag_false';
    }
  } else {
    parsedText = parsePersonalizationTextOnly(rawInput, options);
  }

  if (!parsedText.ok) {
    return parsedText;
  }

  const loc = await resolveBirthLocation(parsedText.locationQuery, parsedText.dateStr, {
    ...options,
    timeStr: parsedText.timeStr,
  });
  if (!loc.ok) {
    return {
      ...loc,
      partial: {
        dateStr: parsedText.dateStr,
        timeStr: parsedText.timeStr,
        timeKnown: parsedText.timeKnown,
        locationQuery: parsedText.locationQuery,
      },
    };
  }

  // Honor explicit buyer timezone abbreviation (e.g. "12:30 UTC", "01:30 CDT", "EST")
  const explicitTz = resolveExplicitTzHint(parsedText.tzHint, loc.ianaTz);
  const finalTzOffsetStr = explicitTz ? explicitTz.tzOffsetStr : loc.tzOffsetStr;
  const finalTzLabel = explicitTz ? explicitTz.tzLabel : loc.tzLabel;

  return {
    ok: true,
    needsClarification: false,
    rawInput: parsedText.rawInput,
    dateStr: parsedText.dateStr,
    timeStr: parsedText.timeStr,
    timeKnown: parsedText.timeKnown,
    timeSource: parsedText.timeSource,
    tzHint: parsedText.tzHint,
    assumedDateOrder: parsedText.assumedDateOrder,
    locationQuery: parsedText.locationQuery,
    label: loc.label,
    locationName: loc.locationName,
    titleLocation: loc.titleLocation,
    latDeg: loc.latDeg,
    lonDeg: loc.lonDeg,
    ianaTz: loc.ianaTz,
    tzOffsetStr: finalTzOffsetStr,
    tzLabel: finalTzLabel,
    locationSource: loc.source,
  };
}

/**
 * Extract raw buyer personalization text (or structured fields) from incoming
 * TikTok Shop US, Printify, or `pathfindr.world/heavens` order JSON payloads.
 */
function extractPersonalizationFromOrder(orderPayload = {}) {
  if (!orderPayload || typeof orderPayload !== 'object') return null;

  // 1. Direct `heavens_tee` design object (from prints/server/commerce.cjs)
  const design = orderPayload.design;
  if (design && (design.birthDate || design.birthLocation)) {
    const explicitUnknown = design.timeUnknown === true || design.timeKnown === false;
    const timeKnown = explicitUnknown
      ? false
      : (design.timeKnown !== undefined ? Boolean(design.timeKnown) : Boolean(design.birthTime));
    return {
      source: 'pathfindr_commerce_design',
      structured: {
        birthDate: design.birthDate,
        birthTime: timeKnown ? (design.birthTime || '') : '',
        birthLocation: design.birthLocation,
        timeKnown,
        timeUnknown: !timeKnown,
      },
    };
  }

  // 2. Printify order line_items[] (TikTok Shop personalization or custom attributes)
  const items = Array.isArray(orderPayload.line_items) ? orderPayload.line_items : [];
  for (const item of items) {
    // Printify personalisation array
    const persItems = item?.personalisation?.items || item?.personalization?.items;
    if (Array.isArray(persItems) && persItems.length > 0) {
      const texts = persItems
        .map((p) => p?.input?.text || p?.value || p?.text || '')
        .map((s) => String(s).trim())
        .filter(Boolean);
      if (texts.length > 0) {
        return { source: 'printify_personalisation', rawText: texts.join(', ') };
      }
    }
    if (typeof item?.personalisation === 'string' && item.personalisation.trim()) {
      return { source: 'printify_personalisation_string', rawText: item.personalisation.trim() };
    }
    if (typeof item?.personalization === 'string' && item.personalization.trim()) {
      return { source: 'printify_personalization_string', rawText: item.personalization.trim() };
    }
    if (typeof item?.metadata?.personalization === 'string' && item.metadata.personalization.trim()) {
      return { source: 'printify_item_metadata', rawText: item.metadata.personalization.trim() };
    }
    if (typeof item?.sku_properties?.personalization === 'string' && item.sku_properties.personalization.trim()) {
      return { source: 'tiktok_sku_properties', rawText: item.sku_properties.personalization.trim() };
    }
    // Check TikTok / Printify custom_fields / properties array
    const props = item?.properties || item?.custom_fields || [];
    if (Array.isArray(props)) {
      const found = props.find((p) => /birth|personali|custom|sky|note/i.test(String(p?.name || p?.key || ''))) || props[0];
      if (found?.value && String(found.value).trim()) {
        return { source: 'order_item_properties', rawText: String(found.value).trim() };
      }
    }
  }

  // 3. Order-level buyer note / personalization fields
  for (const key of ['personalization', 'personalisation', 'buyer_note', 'buyer_message', 'note', 'custom_note']) {
    if (typeof orderPayload[key] === 'string' && orderPayload[key].trim()) {
      return { source: `order.${key}`, rawText: orderPayload[key].trim() };
    }
  }
  if (typeof orderPayload?.metadata?.personalization === 'string' && orderPayload.metadata.personalization.trim()) {
    return { source: 'order.metadata.personalization', rawText: orderPayload.metadata.personalization.trim() };
  }

  return null;
}

module.exports = {
  parsePersonalizationTextOnly,
  resolveBirthLocation,
  parseBuyerPersonalization,
  extractPersonalizationFromOrder,
  normalizeTzDisplayLabel,
  cleanLocationText,
  buildLocationCandidateQueries,
  isValidCalendarDate,
};
