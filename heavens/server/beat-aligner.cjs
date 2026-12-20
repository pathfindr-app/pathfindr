'use strict';
/**
 * Map of the Heavens — Word-Level Audio-to-Beat Alignment Engine
 * ==============================================================
 * Maps verbatim word timestamps returned by `gemini-transcribe-1` (`word_info[]`)
 * or segment timestamps onto a step's declarative `beatAnchors[]` with a gentle
 * anticipation lead (default 0.30s) so camera zooms, collar modes, and 3D
 * star-map jumps ease in smoothly *with* Leda's voice rather than snapping late.
 */

const DEFAULT_LEAD_SEC = 0.30;
const MAX_BEAT_FRAC = 0.94;
const MIN_FRAC_STEP = 0.015;

const SPOKEN_ORDINALS = Object.freeze({
  first: '1', second: '2', third: '3', fourth: '4', fifth: '5',
  sixth: '6', seventh: '7', eighth: '8', ninth: '9', tenth: '10',
  eleventh: '11', twelfth: '12', thirteenth: '13', fourteenth: '14', fifteenth: '15',
  sixteenth: '16', seventeenth: '17', eighteenth: '18', nineteenth: '19', twentieth: '20',
  twentyfirst: '21', twentysecond: '22', twentythird: '23', twentyfourth: '24', twentyfifth: '25',
  twentysixth: '26', twentyseventh: '27', twentyeighth: '28', twentyninth: '29', thirtieth: '30',
  thirtyfirst: '31',
});

/**
 * Parse a protobuf duration string ("12.345s"), clock string ("00:19.24" or
 * "01:02:03.5"), or numeric seconds value into finite seconds.
 * Empty / whitespace-only strings strictly return `null` (never `0`).
 */
function parseDurationSec(raw) {
  if (typeof raw === 'number' && Number.isFinite(raw)) return Math.max(0, raw);
  if (typeof raw === 'string') {
    const s = raw.trim();
    if (!s) return null;
    const secMatch = s.match(/^([0-9]+(?:\.[0-9]+)?)s$/i);
    if (secMatch) return Math.max(0, Number(secMatch[1]));
    const hmsMatch = s.match(/^(\d+):(\d{2}):(\d{2}(?:\.\d+)?)$/);
    if (hmsMatch) {
      return Math.max(0, Number(hmsMatch[1]) * 3600 + Number(hmsMatch[2]) * 60 + Number(hmsMatch[3]));
    }
    const msMatch = s.match(/^(\d+):(\d{2}(?:\.\d+)?)$/);
    if (msMatch) {
      return Math.max(0, Number(msMatch[1]) * 60 + Number(msMatch[2]));
    }
    const num = Number(s);
    if (Number.isFinite(num)) return Math.max(0, num);
    return null;
  }
  if (raw && typeof raw === 'object') {
    const hasSecs = raw.seconds != null && raw.seconds !== '';
    const hasNanos = raw.nanos != null && raw.nanos !== '';
    if (!hasSecs && !hasNanos) return null;
    const secs = Number(raw.seconds || 0);
    const nanos = Number(raw.nanos || 0);
    if (Number.isFinite(secs) && Number.isFinite(nanos)) {
      return Math.max(0, secs + nanos / 1e9);
    }
  }
  return null;
}

/**
 * Normalize a single token: strip accents for resilient matching, fold numeric
 * ordinals ("14th" -> "14", "1st" -> "1") and spelled ordinals ("fourteenth" -> "14").
 */
function normalizeToken(tok) {
  let t = String(tok || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  if (!t) return '';
  const ordNum = t.match(/^(\d{1,2})(?:st|nd|rd|th)$/);
  if (ordNum) return ordNum[1];
  if (SPOKEN_ORDINALS[t]) return SPOKEN_ORDINALS[t];
  return t;
}

/**
 * Unicode-safe word tokenizer supporting accented Latin, CJK, degrees,
 * contractions, possessives, and ordinal date forms ("April 14th" <-> "April 14").
 */
function tokenizeWords(text) {
  const cleaned = String(text || '')
    .replace(/\u00b0/g, ' degree ')
    .replace(/[\u2018\u2019']/g, '')
    .replace(/\b(twenty|thirty)[\s-]+(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth)\b/gi, '$1$2')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  if (!cleaned) return [];
  return cleaned
    .split(/\s+/)
    .map(normalizeToken)
    .filter(Boolean);
}

/**
 * Normalize raw `wordTimings` (word-level OR segment-level) into sorted
 * `[{ word, norm, startSec, endSec }]`.
 */
function normalizeWordTimings(rawTimings) {
  if (!Array.isArray(rawTimings)) return [];
  const out = [];
  for (const item of rawTimings) {
    if (!item || typeof item !== 'object') continue;
    const rawWord = String(item.word ?? item.text ?? item.content ?? '').trim();
    const startSec = parseDurationSec(
      item.startSec ?? item.start_offset ?? item.startOffset ?? item.start_time ?? item.startTime ?? item.start
    );
    const endSec = parseDurationSec(
      item.endSec ?? item.end_offset ?? item.endOffset ?? item.end_time ?? item.endTime ?? item.end
    );
    if (!rawWord || startSec == null) continue;
    const toks = tokenizeWords(rawWord);
    if (!toks.length) continue;
    const span = endSec != null && endSec >= startSec ? endSec - startSec : 0.15;
    toks.forEach((tok, i) => {
      const t0 = startSec + (span * i) / toks.length;
      const t1 = startSec + (span * (i + 1)) / toks.length;
      out.push({
        word: rawWord,
        norm: tok,
        startSec: Number(t0.toFixed(3)),
        endSec: Number(t1.toFixed(3)),
      });
    });
  }
  out.sort((a, b) => a.startSec - b.startSec);
  return out;
}

function softEq(a, b) {
  if (a === b) return true;
  if (!a || !b) return false;
  if (a.length >= 4 && b.length >= 4) {
    if (a.startsWith(b.slice(0, 4)) && Math.abs(a.length - b.length) <= 3) return true;
    if (b.startsWith(a.slice(0, 4)) && Math.abs(a.length - b.length) <= 3) return true;
  }
  return false;
}

/**
 * Find the earliest sequential occurrence of `phraseTokens` starting at or
 * after `cursorIdx`. Supports:
 *   Pass 1: Exact contiguous normalized match (handles "April 14th" == "April 14").
 *   Pass 2: Fuzzy subsequence match allowing minor STT slips (even on token 0
 *           for multi-token phrases!).
 */
function findPhraseMatch(words, phraseTokens, cursorIdx) {
  if (!phraseTokens.length || cursorIdx >= words.length) return null;

  // Pass 1: exact contiguous match
  for (let i = cursorIdx; i <= words.length - phraseTokens.length; i++) {
    let ok = true;
    for (let j = 0; j < phraseTokens.length; j++) {
      if (words[i + j].norm !== phraseTokens[j]) {
        ok = false;
        break;
      }
    }
    if (ok) {
      return { index: i, endIndex: i + phraseTokens.length, startSec: words[i].startSec, exact: true };
    }
  }

  // Pass 2: fuzzy window match (tolerates minor STT slips on ANY token)
  const required = phraseTokens.length === 1 ? 1 : Math.ceil(phraseTokens.length * 0.65);
  for (let i = cursorIdx; i < words.length; i++) {
    const windowEnd = Math.min(words.length, i + phraseTokens.length + 2);
    let matched = 0;
    let firstHitIdx = -1;
    let lastHitIdx = i;
    let scan = i;
    for (let j = 0; j < phraseTokens.length && scan < windowEnd; j++) {
      for (let k = scan; k < windowEnd; k++) {
        if (softEq(words[k].norm, phraseTokens[j])) {
          if (firstHitIdx < 0) firstHitIdx = k;
          lastHitIdx = k + 1;
          matched++;
          scan = k + 1;
          break;
        }
      }
    }
    if (matched >= required && firstHitIdx === i) {
      return { index: firstHitIdx, endIndex: lastHitIdx, startSec: words[firstHitIdx].startSec, exact: false };
    }
  }

  return null;
}

/**
 * Align `beatAnchors` against `wordTimings` for an audio clip of `durationSec`.
 */
function alignBeatsToWordTimings({
  beatAnchors = [],
  wordTimings = [],
  durationSec = 0,
  leadSec = DEFAULT_LEAD_SEC,
} = {}) {
  const words = normalizeWordTimings(wordTimings);
  const inferredDur = words.length ? words[words.length - 1].endSec + 0.35 : 0;
  const totalSec = Number(durationSec) > 0.5 ? Number(durationSec) : Math.max(8, inferredDur);
  const safeLead = Number.isFinite(Number(leadSec)) ? Math.max(0, Math.min(0.75, Number(leadSec))) : DEFAULT_LEAD_SEC;

  let cursorIdx = 0;
  let prevFrac = -0.01;
  let matchedCount = 0;
  let exactCount = 0;
  const alignedBeats = [];

  for (let i = 0; i < beatAnchors.length; i++) {
    const anchor = beatAnchors[i] || {};
    const fallbackFrac = Number.isFinite(Number(anchor.fallbackAtFrac))
      ? Number(anchor.fallbackAtFrac)
      : (beatAnchors.length <= 1 ? 0 : (i / beatAnchors.length) * 0.85);

    if (i === 0) {
      const toks = tokenizeWords(anchor.anchorPhrase);
      const m0 = toks.length ? findPhraseMatch(words, toks, 0) : null;
      if (m0) {
        cursorIdx = m0.endIndex;
        matchedCount++;
        if (m0.exact) exactCount++;
      }
      prevFrac = 0.0;
      alignedBeats.push({
        index: anchor.index ?? 0,
        atFrac: 0.0,
        estSec: 0.0,
        rawCueSec: m0 ? m0.startSec : null,
        matched: Boolean(m0),
        exact: Boolean(m0?.exact),
        anchorPhrase: anchor.anchorPhrase || '',
      });
      continue;
    }

    const toks = tokenizeWords(anchor.anchorPhrase);
    const match = toks.length ? findPhraseMatch(words, toks, cursorIdx) : null;

    let cueSec;
    let matched = false;
    let exact = false;
    if (match) {
      cursorIdx = match.endIndex;
      cueSec = Math.max(0, match.startSec - safeLead);
      matched = true;
      exact = match.exact;
      matchedCount++;
      if (exact) exactCount++;
    } else {
      cueSec = fallbackFrac * totalSec;
    }

    const remainingBeats = beatAnchors.length - 1 - i;
    const upperBound = Math.max(prevFrac + MIN_FRAC_STEP, MAX_BEAT_FRAC - remainingBeats * MIN_FRAC_STEP);
    let atFrac = Math.min(upperBound, Math.max(prevFrac + MIN_FRAC_STEP, cueSec / totalSec));
    atFrac = Number(atFrac.toFixed(4));
    prevFrac = atFrac;

    alignedBeats.push({
      index: anchor.index ?? i,
      atFrac,
      estSec: Number((atFrac * totalSec).toFixed(2)),
      rawCueSec: match ? match.startSec : null,
      matched,
      exact,
      anchorPhrase: anchor.anchorPhrase || '',
    });
  }

  return {
    durationSec: Number(totalSec.toFixed(2)),
    leadSec: safeLead,
    wordCount: words.length,
    matchedBeats: matchedCount,
    exactMatches: exactCount,
    totalBeats: beatAnchors.length,
    alignmentRatio: beatAnchors.length ? Number((matchedCount / beatAnchors.length).toFixed(3)) : 1,
    alignedBeats,
  };
}

module.exports = {
  DEFAULT_LEAD_SEC,
  parseDurationSec,
  normalizeToken,
  tokenizeWords,
  normalizeWordTimings,
  alignBeatsToWordTimings,
};
