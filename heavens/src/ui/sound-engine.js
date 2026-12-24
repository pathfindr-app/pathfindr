/**
 * Map of the Heavens — Procedural Celestial Sound & Micro-Motion Engine
 * =====================================================================
 * Zero-dependency Web Audio API sound synthesizer & tactile hairline ripple
 * helper inspired by 19th-century brass astrolabes, celestial singing bowls,
 * glass harmonics, and archival vellum folios.
 *
 * Design tenets:
 *   - Whisper-subtle (~0.18 master gain), warm, musical, never harsh or gamey.
 *   - Cleanly unlocked on first user gesture; never queues bursts while suspended.
 *   - Persists mute state safely in localStorage; 100% safe in Node / headless /
 *     private-browsing environments where window, AudioContext, or storage fail.
 *   - Zero clicks or pops (anchored envelopes, finite non-zero exponential tails)
 *     with automatic node disconnection on completion.
 */

export const MOTION_EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

export const PLANET_FREQUENCIES = Object.freeze({
  sun: 528.0,
  moon: 440.0,
  mercury: 587.0,
  venus: 493.88,
  mars: 392.0,
  jupiter: 329.63,
  saturn: 293.66,
  uranus: 659.25,
  neptune: 369.99,
  pluto: 246.94,
});

export const STARGAZER_UNLOCK_SPEC = Object.freeze({
  cueName: "stargazerUnlock",
  grainCount: 16,
  busGain: 0.09,
  tailSec: 1.12,
});

const STARGAZER_UNLOCK_GRAINS = Object.freeze([
  // 16 staggered windowed micro-grains across a warm celestial Dmaj9 / open-fifth cloud
  Object.freeze({ delay: 0.000, freq: 293.66, attack: 0.055, hold: 0.025, release: 0.24, peak: 0.42, detune: -4, filterFreq: 1950 }),
  Object.freeze({ delay: 0.032, freq: 440.00, attack: 0.050, hold: 0.020, release: 0.26, peak: 0.46, detune:  3, filterFreq: 2250 }),
  Object.freeze({ delay: 0.068, freq: 659.25, attack: 0.060, hold: 0.024, release: 0.28, peak: 0.44, detune: -6, filterFreq: 2600 }),
  Object.freeze({ delay: 0.104, freq: 587.33, attack: 0.052, hold: 0.022, release: 0.29, peak: 0.40, detune:  5, filterFreq: 2800 }),
  Object.freeze({ delay: 0.138, freq: 739.99, attack: 0.062, hold: 0.025, release: 0.32, peak: 0.38, detune: -3, filterFreq: 3100 }),
  Object.freeze({ delay: 0.176, freq: 880.00, attack: 0.058, hold: 0.022, release: 0.34, peak: 0.36, detune:  7, filterFreq: 3400 }),
  Object.freeze({ delay: 0.214, freq: 440.00, attack: 0.066, hold: 0.028, release: 0.35, peak: 0.38, detune: -5, filterFreq: 2500 }),
  Object.freeze({ delay: 0.248, freq: 1174.66, attack: 0.054, hold: 0.020, release: 0.32, peak: 0.26, detune:  4, filterFreq: 3900 }),
  Object.freeze({ delay: 0.286, freq: 659.25, attack: 0.070, hold: 0.026, release: 0.36, peak: 0.36, detune:  6, filterFreq: 3200 }),
  Object.freeze({ delay: 0.322, freq: 1318.51, attack: 0.058, hold: 0.018, release: 0.33, peak: 0.22, detune: -7, filterFreq: 4200 }),
  Object.freeze({ delay: 0.360, freq: 739.99, attack: 0.074, hold: 0.026, release: 0.38, peak: 0.30, detune:  5, filterFreq: 3500 }),
  Object.freeze({ delay: 0.402, freq: 880.00, attack: 0.072, hold: 0.024, release: 0.39, peak: 0.28, detune: -4, filterFreq: 3700 }),
  Object.freeze({ delay: 0.444, freq: 587.33, attack: 0.080, hold: 0.028, release: 0.41, peak: 0.30, detune:  3, filterFreq: 2900 }),
  Object.freeze({ delay: 0.488, freq: 1174.66, attack: 0.076, hold: 0.022, release: 0.40, peak: 0.20, detune: -6, filterFreq: 4000 }),
  Object.freeze({ delay: 0.534, freq: 659.25, attack: 0.084, hold: 0.024, release: 0.42, peak: 0.24, detune:  4, filterFreq: 3100 }),
  Object.freeze({ delay: 0.580, freq: 880.00, attack: 0.090, hold: 0.024, release: 0.42, peak: 0.18, detune: -3, filterFreq: 3300 }),
]);

const EPS = 0.0001;
const DEFAULT_MASTER_GAIN = 0.18;
const DEFAULT_THROTTLE_MS = 55;
const RIPPLE_DURATION_MS = 480;
const RIPPLE_STYLE_ID = "heavens-tap-ripple-styles";
const WEBKIT_SILENT_WAV_DATA_URI =
  "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

let sharedWebKitUnlockCtx = null;
let webKitAudioGestureUnlocked = false;

function nowMs() {
  if (typeof performance !== "undefined" && typeof performance.now === "function") {
    return performance.now();
  }
  return Date.now();
}

function getAudioContextCtor() {
  if (typeof window === "undefined") return null;
  return window.AudioContext || window.webkitAudioContext || null;
}

function readStoredMute(storageKey) {
  if (!storageKey || typeof window === "undefined") return false;
  try {
    const raw = window.localStorage?.getItem(storageKey);
    if (raw === null || raw === undefined) return false;
    return raw === "1" || raw === "true" || raw === "muted";
  } catch {
    return false;
  }
}

function writeStoredMute(storageKey, muted) {
  if (!storageKey || typeof window === "undefined") return;
  try {
    window.localStorage?.setItem(storageKey, muted ? "1" : "0");
  } catch {
    // Ignore storage quota or private-mode security errors.
  }
}

function normalizePlanetKey(planetName) {
  if (typeof planetName !== "string") return "";
  return planetName.trim().toLowerCase().replace(/^the\s+/, "");
}

function normalizeAspectKey(aspectType) {
  if (typeof aspectType !== "string") return "";
  return aspectType.trim().toLowerCase();
}

function safeDisconnect(nodes) {
  for (let i = 0; i < nodes.length; i += 1) {
    try {
      nodes[i]?.disconnect();
    } catch {
      // Node may already be disconnected.
    }
  }
}

/**
 * Create a lightweight, softly pink-sloped noise buffer for archival vellum
 * whispers and micro-brass transients. Cached once per AudioContext.
 */
function createVellumNoiseBuffer(ctx, durationSec = 0.45) {
  const sampleRate = ctx.sampleRate || 44100;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  // Paul Kellet's lightweight 3-pole warm pink approximation blended with air.
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < length; i += 1) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + white * 0.099046;
    b1 = 0.96300 * b1 + white * 0.2965164;
    b2 = 0.57000 * b2 + white * 1.0526913;
    data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.28) * 0.14));
  }
  return buffer;
}

/**
 * Schedule a click-free pitched oscillator voice with automatic node cleanup.
 */
function scheduleTone(ctx, dest, opts) {
  const {
    freq = 440,
    endFreq = null,
    type = "sine",
    start = ctx.currentTime,
    attack = 0.01,
    hold = 0,
    release = 0.24,
    peak = 0.22,
    detune = 0,
    filterType = null,
    filterFreq = 4200,
    filterEndFreq = null,
    filterQ = 0.7,
    exponentialAttack = false,
  } = opts;

  const t0 = Math.max(ctx.currentTime, start);
  const tPeak = t0 + Math.max(0.002, attack);
  const tHoldEnd = tPeak + Math.max(0, hold);
  const tTail = tHoldEnd + Math.max(0.012, release);
  const tStop = tTail + 0.014;
  const safePeak = Math.max(EPS * 2, peak);

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const nodes = [osc, gain];

  osc.type = type;
  const safeFreq = Math.max(24, freq);
  osc.frequency.setValueAtTime(safeFreq, t0);
  if (typeof endFreq === "number" && endFreq > 0) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(24, endFreq), tTail);
  }
  if (detune) {
    osc.detune.setValueAtTime(detune, t0);
  }

  gain.gain.setValueAtTime(EPS, t0);
  if (exponentialAttack) {
    gain.gain.exponentialRampToValueAtTime(safePeak, tPeak);
  } else {
    gain.gain.linearRampToValueAtTime(safePeak, tPeak);
  }
  if (hold > 0) {
    gain.gain.setValueAtTime(safePeak, tHoldEnd);
  }
  gain.gain.exponentialRampToValueAtTime(EPS, tTail);
  gain.gain.linearRampToValueAtTime(0, tTail + 0.008);

  if (filterType) {
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(Math.max(40, filterFreq), t0);
    if (typeof filterEndFreq === "number" && filterEndFreq > 0) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, filterEndFreq), tTail);
    }
    filter.Q.setValueAtTime(filterQ, t0);
    osc.connect(filter);
    filter.connect(gain);
    nodes.push(filter);
  } else {
    osc.connect(gain);
  }

  gain.connect(dest);
  osc.onended = () => safeDisconnect(nodes);
  osc.start(t0);
  osc.stop(tStop);
}

/**
 * Schedule a shaped noise burst (vellum whisper / brass detent transient).
 */
function scheduleNoise(ctx, dest, noiseBuffer, opts) {
  if (!noiseBuffer) return;
  const {
    start = ctx.currentTime,
    attack = 0.008,
    release = 0.1,
    peak = 0.06,
    filterType = "bandpass",
    filterFreq = 2600,
    filterEndFreq = null,
    filterQ = 1.4,
    exponentialAttack = false,
  } = opts;

  const t0 = Math.max(ctx.currentTime, start);
  const tPeak = t0 + Math.max(0.002, attack);
  const tTail = tPeak + Math.max(0.01, release);
  const dur = tTail - t0 + 0.02;
  const safePeak = Math.max(EPS * 2, peak);

  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  src.loop = true;

  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(Math.max(60, filterFreq), t0);
  if (typeof filterEndFreq === "number" && filterEndFreq > 0) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(60, filterEndFreq), tTail);
  }
  filter.Q.setValueAtTime(filterQ, t0);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(EPS, t0);
  if (exponentialAttack) {
    gain.gain.exponentialRampToValueAtTime(safePeak, tPeak);
  } else {
    gain.gain.linearRampToValueAtTime(safePeak, tPeak);
  }
  gain.gain.exponentialRampToValueAtTime(EPS, tTail);
  gain.gain.linearRampToValueAtTime(0, tTail + 0.008);

  const nodes = [src, filter, gain];
  src.connect(filter);
  filter.connect(gain);
  gain.connect(dest);

  const maxOffset = Math.max(0, noiseBuffer.duration - 0.05);
  const offset = maxOffset > 0 ? Math.random() * maxOffset : 0;

  src.onended = () => safeDisconnect(nodes);
  src.start(t0, offset, dur);
}

/**
 * Cue definitions — every sound sculpted for 19th-century brass astrolabes,
 * celestial singing bowls, and fine vellum parchment.
 */
function renderCue(ctx, bus, noiseBuffer, cueName, opts = {}) {
  const t = ctx.currentTime + 0.004;

  switch (cueName) {
    case "tarotEnter": {
      // Warm ethereal open-fifth chord + rising crystalline shimmer (~550ms)
      const chord = [
        { freq: 293.66, delay: 0.0, peak: 0.22, release: 0.49 }, // D4
        { freq: 440.0, delay: 0.036, peak: 0.19, release: 0.46 }, // A4
        { freq: 587.33, delay: 0.072, peak: 0.14, release: 0.43 }, // D5
        { freq: 739.99, delay: 0.112, peak: 0.065, release: 0.37 }, // F#5 celestial halo
        { freq: 1174.66, delay: 0.148, peak: 0.036, release: 0.32 }, // D6 crystalline overtone
      ];
      for (const note of chord) {
        scheduleTone(ctx, bus, {
          freq: note.freq,
          type: "sine",
          start: t + note.delay,
          attack: 0.022,
          release: note.release,
          peak: note.peak,
        });
      }
      // Subtle singing-bowl beating companion on the fifth
      scheduleTone(ctx, bus, {
        freq: 441.5,
        type: "sine",
        start: t + 0.04,
        attack: 0.03,
        release: 0.44,
        peak: 0.08,
      });
      // Low-to-high crystalline vellum unveil sweep
      scheduleNoise(ctx, bus, noiseBuffer, {
        start: t,
        attack: 0.085,
        release: 0.38,
        peak: 0.055,
        filterType: "bandpass",
        filterFreq: 1050,
        filterEndFreq: 4600,
        filterQ: 2.0,
      });
      return true;
    }

    case "tarotReturn": {
      // Soft descending closing harmonic (~400ms)
      const notes = [
        { freq: 440.0, delay: 0.0, peak: 0.16, release: 0.31 }, // A4
        { freq: 329.63, delay: 0.048, peak: 0.17, release: 0.30 }, // E4
        { freq: 293.66, delay: 0.098, peak: 0.21, release: 0.29 }, // D4
      ];
      for (const note of notes) {
        scheduleTone(ctx, bus, {
          freq: note.freq,
          type: "sine",
          start: t + note.delay,
          attack: 0.016,
          release: note.release,
          peak: note.peak,
          filterType: "lowpass",
          filterFreq: 2600,
        });
      }
      // Gentle downward folio fold whisper
      scheduleNoise(ctx, bus, noiseBuffer, {
        start: t + 0.015,
        attack: 0.025,
        release: 0.21,
        peak: 0.042,
        filterType: "bandpass",
        filterFreq: 2700,
        filterEndFreq: 980,
        filterQ: 1.7,
      });
      return true;
    }

    case "planetTap": {
      const key = normalizePlanetKey(opts.planetName);
      const baseFreq = PLANET_FREQUENCIES[key] || 440.0;
      const isBelow =
        opts.isBelowHorizon === true ||
        (opts.isBelowHorizon === undefined && opts.isVisible === false);

      if (isBelow) {
        // Muted, damped low resonant nadir tone (lowpass ~185Hz + soft tick)
        const nadirFreq = Math.max(92, Math.min(168, baseFreq / 4));
        scheduleTone(ctx, bus, {
          freq: nadirFreq,
          endFreq: nadirFreq * 0.96,
          type: "sine",
          start: t,
          attack: 0.012,
          release: 0.24,
          peak: 0.32,
          filterType: "lowpass",
          filterFreq: 185,
          filterQ: 1.15,
        });
        scheduleTone(ctx, bus, {
          freq: nadirFreq * 1.5,
          type: "triangle",
          start: t + 0.004,
          attack: 0.01,
          release: 0.15,
          peak: 0.12,
          filterType: "lowpass",
          filterFreq: 185,
          filterQ: 0.9,
        });
        // Soft damped nadir tick
        scheduleTone(ctx, bus, {
          freq: 185,
          endFreq: 92,
          type: "sine",
          start: t,
          attack: 0.002,
          release: 0.038,
          peak: 0.14,
          filterType: "lowpass",
          filterFreq: 220,
        });
        scheduleNoise(ctx, bus, noiseBuffer, {
          start: t,
          attack: 0.002,
          release: 0.032,
          peak: 0.04,
          filterType: "bandpass",
          filterFreq: 460,
          filterEndFreq: 220,
          filterQ: 1.5,
        });
        return true;
      }

      // Above horizon: luminous celestial singing-bowl harmonic
      scheduleTone(ctx, bus, {
        freq: baseFreq,
        type: "sine",
        start: t,
        attack: 0.012,
        release: 0.36,
        peak: 0.23,
      });
      // Subtle beating companion (+0.3% freq) for organic bowl warmth
      scheduleTone(ctx, bus, {
        freq: baseFreq * 1.003,
        type: "sine",
        start: t + 0.006,
        attack: 0.018,
        release: 0.34,
        peak: 0.105,
      });
      // Glass-bowl octave overtone
      scheduleTone(ctx, bus, {
        freq: baseFreq * 2.0,
        type: "sine",
        start: t,
        attack: 0.006,
        release: 0.17,
        peak: 0.06,
      });
      // Delicate singing-bowl rim strike partial (2.756x)
      scheduleTone(ctx, bus, {
        freq: Math.min(4800, baseFreq * 2.756),
        type: "sine",
        start: t,
        attack: 0.002,
        release: 0.048,
        peak: 0.03,
      });
      return true;
    }

    case "aspectFocus": {
      const aspect = normalizeAspectKey(opts.aspectType);

      if (aspect.includes("conjunct")) {
        // Conjunction: luminous unison shimmer
        scheduleTone(ctx, bus, { freq: 440.0, start: t, attack: 0.016, release: 0.33, peak: 0.19 });
        scheduleTone(ctx, bus, { freq: 441.8, start: t + 0.006, attack: 0.02, release: 0.32, peak: 0.14 });
        scheduleTone(ctx, bus, { freq: 880.0, start: t + 0.012, attack: 0.014, release: 0.22, peak: 0.05 });
      } else if (aspect.includes("trine")) {
        // Trine: warm major-third / fifth bloom
        scheduleTone(ctx, bus, { freq: 293.66, start: t, attack: 0.016, release: 0.36, peak: 0.18 }); // D4
        scheduleTone(ctx, bus, { freq: 369.99, start: t + 0.022, attack: 0.016, release: 0.34, peak: 0.15 }); // F#4
        scheduleTone(ctx, bus, { freq: 440.0, start: t + 0.044, attack: 0.016, release: 0.32, peak: 0.14 }); // A4
      } else if (aspect.includes("square")) {
        // Square: gentle suspended fourth tension, softly filtered
        scheduleTone(ctx, bus, {
          freq: 293.66, // D4
          type: "sine",
          start: t,
          attack: 0.014,
          release: 0.29,
          peak: 0.19,
        });
        scheduleTone(ctx, bus, {
          freq: 392.0, // G4
          type: "triangle",
          start: t + 0.016,
          attack: 0.014,
          release: 0.27,
          peak: 0.13,
          filterType: "lowpass",
          filterFreq: 1850,
        });
      } else if (aspect.includes("oppos")) {
        // Opposition: open polarity octave
        scheduleTone(ctx, bus, { freq: 293.66, start: t, attack: 0.014, release: 0.35, peak: 0.2 }); // D4
        scheduleTone(ctx, bus, { freq: 587.33, start: t + 0.026, attack: 0.016, release: 0.33, peak: 0.13 }); // D5
        scheduleTone(ctx, bus, { freq: 440.0, start: t + 0.036, attack: 0.02, release: 0.24, peak: 0.035 }); // Faint bridge
      } else {
        // Sextile (and default): airy fifth
        scheduleTone(ctx, bus, { freq: 329.63, start: t, attack: 0.014, release: 0.32, peak: 0.18 }); // E4
        scheduleTone(ctx, bus, { freq: 493.88, start: t + 0.02, attack: 0.016, release: 0.31, peak: 0.15 }); // B4
        scheduleTone(ctx, bus, { freq: 659.25, start: t + 0.042, attack: 0.018, release: 0.24, peak: 0.055 }); // E5
      }
      return true;
    }

    case "retrograde": {
      // Curved pitch-bent reverse-swelling shimmer (~320ms)
      scheduleTone(ctx, bus, {
        freq: 554.37, // C#5
        endFreq: 440.0, // A4 gentle backward glide
        type: "sine",
        start: t,
        attack: 0.215,
        hold: 0.015,
        release: 0.09,
        peak: 0.19,
        exponentialAttack: true,
      });
      scheduleTone(ctx, bus, {
        freq: 556.4,
        endFreq: 438.4,
        type: "sine",
        start: t + 0.008,
        attack: 0.205,
        hold: 0.012,
        release: 0.088,
        peak: 0.1,
        exponentialAttack: true,
      });
      // Reverse-swelling airy shimmer
      scheduleNoise(ctx, bus, noiseBuffer, {
        start: t + 0.01,
        attack: 0.2,
        release: 0.095,
        peak: 0.045,
        filterType: "bandpass",
        filterFreq: 2100,
        filterEndFreq: 950,
        filterQ: 2.4,
        exponentialAttack: true,
      });
      return true;
    }

    case "panelOpen": {
      // Crisp micro-brass detent + soft high-passed vellum whisper (~140ms)
      scheduleTone(ctx, bus, {
        freq: 1680,
        endFreq: 1560,
        type: "sine",
        start: t,
        attack: 0.002,
        release: 0.032,
        peak: 0.09,
      });
      scheduleTone(ctx, bus, {
        freq: 2920,
        type: "sine",
        start: t,
        attack: 0.002,
        release: 0.02,
        peak: 0.04,
      });
      scheduleNoise(ctx, bus, noiseBuffer, {
        start: t + 0.004,
        attack: 0.014,
        release: 0.12,
        peak: 0.055,
        filterType: "highpass",
        filterFreq: 2600,
        filterEndFreq: 4400,
        filterQ: 0.8,
      });
      return true;
    }

    case "panelClose": {
      // Softer downward vellum fold (~110ms)
      scheduleNoise(ctx, bus, noiseBuffer, {
        start: t,
        attack: 0.008,
        release: 0.098,
        peak: 0.05,
        filterType: "bandpass",
        filterFreq: 2900,
        filterEndFreq: 1050,
        filterQ: 1.4,
      });
      scheduleTone(ctx, bus, {
        freq: 980,
        endFreq: 690,
        type: "sine",
        start: t + 0.004,
        attack: 0.003,
        release: 0.045,
        peak: 0.065,
      });
      return true;
    }

    case "themeShift": {
      // Delicate dual-harmonic bell shift (~240ms) tailored per celestial palette
      let firstFreq = 523.25;
      let secondFreq = 659.25;
      if (opts.direction === "dark" || opts.theme === "ahsoka") {
        firstFreq = 659.25;
        secondFreq = 523.25;
      } else if (opts.theme === "rose") {
        firstFreq = 587.33; // D5 -> A5 luminous pearl fifth
        secondFreq = 880.00;
      } else if (opts.theme === "dune") {
        firstFreq = 440.00; // A4 -> D5 resonant desert fourth
        secondFreq = 587.33;
      } else if (opts.theme === "emerald") {
        firstFreq = 493.88; // B4 -> F#5 botanical fifth
        secondFreq = 739.99;
      } else if (opts.theme === "sky") {
        firstFreq = 523.25; // C5 -> G5 airy cerulean fifth
        secondFreq = 783.99;
      } else if (opts.theme === "sun") {
        firstFreq = 587.33; // D5 -> F#5 warm sunlit major third
        secondFreq = 739.99;
      }

      scheduleTone(ctx, bus, {
        freq: firstFreq,
        type: "sine",
        start: t,
        attack: 0.008,
        release: 0.18,
        peak: 0.15,
      });
      scheduleTone(ctx, bus, {
        freq: firstFreq * 2.0,
        type: "sine",
        start: t,
        attack: 0.004,
        release: 0.1,
        peak: 0.042,
      });
      scheduleTone(ctx, bus, {
        freq: secondFreq,
        type: "sine",
        start: t + 0.044,
        attack: 0.008,
        release: 0.19,
        peak: 0.16,
      });
      scheduleTone(ctx, bus, {
        freq: secondFreq * 2.0,
        type: "sine",
        start: t + 0.044,
        attack: 0.004,
        release: 0.11,
        peak: 0.045,
      });
      return true;
    }

    case "viewSwitch": {
      // Tactile brass astrolabe click + faint harmonic ring (~160ms)
      scheduleTone(ctx, bus, {
        freq: 1480,
        endFreq: 920,
        type: "sine",
        start: t,
        attack: 0.002,
        release: 0.024,
        peak: 0.115,
      });
      scheduleNoise(ctx, bus, noiseBuffer, {
        start: t,
        attack: 0.002,
        release: 0.015,
        peak: 0.055,
        filterType: "bandpass",
        filterFreq: 3200,
        filterQ: 2.2,
      });
      // Faint warm brass ring tail
      scheduleTone(ctx, bus, {
        freq: 587.33, // D5
        type: "sine",
        start: t + 0.008,
        attack: 0.006,
        release: 0.145,
        peak: 0.095,
      });
      scheduleTone(ctx, bus, {
        freq: 880.0, // A5
        type: "sine",
        start: t + 0.01,
        attack: 0.006,
        release: 0.125,
        peak: 0.042,
      });
      return true;
    }

    case "stargazerUnlock": {
      // Subtle, warm, organic granular-synthesis shimmer (~1.12s tail, gentle 0.09 cue bus gain)
      const shimmerBus = ctx.createGain();
      shimmerBus.gain.setValueAtTime(STARGAZER_UNLOCK_SPEC.busGain, t);
      shimmerBus.connect(bus);

      // 1. 16 staggered windowed micro-grains across a celestial Dmaj9 / open-fifth harmonic cloud
      for (let i = 0; i < STARGAZER_UNLOCK_GRAINS.length; i += 1) {
        const g = STARGAZER_UNLOCK_GRAINS[i];
        scheduleTone(ctx, shimmerBus, {
          freq: g.freq,
          type: "sine",
          start: t + g.delay,
          attack: g.attack,
          hold: g.hold,
          release: g.release,
          peak: g.peak,
          detune: g.detune,
          filterType: "lowpass",
          filterFreq: g.filterFreq,
          filterEndFreq: Math.max(1200, g.filterFreq * 0.72),
          filterQ: 0.65,
        });
      }

      // 2. Warm celestial major-9th / fifth harmonic bed sustaining softly through the 1.1s tail
      const bedVoices = [
        { freq: 293.66, delay: 0.00, attack: 0.11, release: 0.96, peak: 0.48, detune: -2 }, // D4 root
        { freq: 440.00, delay: 0.03, attack: 0.12, release: 0.94, peak: 0.40, detune:  2 }, // A4 fifth
        { freq: 659.25, delay: 0.07, attack: 0.14, release: 0.90, peak: 0.28, detune: -3 }, // E5 major 9th
      ];
      for (const v of bedVoices) {
        scheduleTone(ctx, shimmerBus, {
          freq: v.freq,
          type: "sine",
          start: t + v.delay,
          attack: v.attack,
          release: v.release,
          peak: v.peak,
          detune: v.detune,
          filterType: "lowpass",
          filterFreq: 2600,
          filterEndFreq: 1650,
          filterQ: 0.55,
        });
      }

      // 3. Soft filtered air shimmer woven through the granular cloud
      scheduleNoise(ctx, shimmerBus, noiseBuffer, {
        start: t + 0.02,
        attack: 0.16,
        release: 0.92,
        peak: 0.34,
        filterType: "bandpass",
        filterFreq: 1450,
        filterEndFreq: 4100,
        filterQ: 2.1,
      });

      // 4. Final whisper-soft fifth harmonic whose completion cleanly disconnects shimmerBus (zero leaked timers)
      const tailOsc = ctx.createOscillator();
      const tailGain = ctx.createGain();
      const tailStart = t + 0.08;
      const tailPeakAt = tailStart + 0.14;
      const tailEnd = t + STARGAZER_UNLOCK_SPEC.tailSec;
      tailOsc.type = "sine";
      tailOsc.frequency.setValueAtTime(880.0, tailStart);
      tailOsc.detune.setValueAtTime(3.5, tailStart);
      tailGain.gain.setValueAtTime(EPS, tailStart);
      tailGain.gain.linearRampToValueAtTime(0.16, tailPeakAt);
      tailGain.gain.exponentialRampToValueAtTime(EPS, tailEnd);
      tailGain.gain.linearRampToValueAtTime(0, tailEnd + 0.008);
      tailOsc.connect(tailGain);
      tailGain.connect(shimmerBus);
      tailOsc.onended = () => safeDisconnect([tailOsc, tailGain, shimmerBus]);
      tailOsc.start(tailStart);
      tailOsc.stop(tailEnd + 0.016);
      return true;
    }

    case "tapSoft": {
      // Ultra-quiet micro-tick (~45ms)
      scheduleTone(ctx, bus, {
        freq: 1120,
        endFreq: 760,
        type: "sine",
        start: t,
        attack: 0.002,
        release: 0.036,
        peak: 0.075,
      });
      scheduleNoise(ctx, bus, noiseBuffer, {
        start: t,
        attack: 0.002,
        release: 0.012,
        peak: 0.026,
        filterType: "bandpass",
        filterFreq: 3000,
        filterQ: 2.0,
      });
      return true;
    }

    default:
      return false;
  }
}

/**
 * Create a self-contained procedural Web Audio sound engine.
 *
 * @param {object} [options]
 * @param {string} [options.storageKey="heavens_ui_sound_v1"]
 * @param {number} [options.masterGain=0.18]
 * @param {number} [options.throttleMs=55]
 */
export function createSoundEngine({
  storageKey = "heavens_ui_sound_v1",
  masterGain = DEFAULT_MASTER_GAIN,
  throttleMs = DEFAULT_THROTTLE_MS,
} = {}) {
  let muted = readStoredMute(storageKey);
  let ctx = null;
  let warmthFilter = null;
  let masterGainNode = null;
  let noiseBuffer = null;
  let silentUnlockDone = false;
  const lastPlayedAt = new Map();

  const parsedGain = Number(masterGain);
  const targetGain = Math.max(
    0.01,
    Math.min(0.5, Number.isFinite(parsedGain) && parsedGain > 0 ? parsedGain : DEFAULT_MASTER_GAIN)
  );
  const parsedThrottle = Number(throttleMs);
  const minIntervalMs = Number.isFinite(parsedThrottle)
    ? Math.max(0, parsedThrottle)
    : DEFAULT_THROTTLE_MS;

  function ensureGraph() {
    if (ctx && ctx.state !== "closed") return true;
    const AudioCtx = getAudioContextCtor();
    if (!AudioCtx) return false;
    try {
      ctx = new AudioCtx();
      warmthFilter = ctx.createBiquadFilter();
      warmthFilter.type = "lowpass";
      warmthFilter.frequency.setValueAtTime(7200, ctx.currentTime);
      warmthFilter.Q.setValueAtTime(0.45, ctx.currentTime);

      masterGainNode = ctx.createGain();
      masterGainNode.gain.setValueAtTime(muted ? 0 : targetGain, ctx.currentTime);

      warmthFilter.connect(masterGainNode);
      masterGainNode.connect(ctx.destination);
      noiseBuffer = createVellumNoiseBuffer(ctx, 0.45);
      return true;
    } catch {
      ctx = null;
      warmthFilter = null;
      masterGainNode = null;
      noiseBuffer = null;
      return false;
    }
  }

  function applyMasterGain() {
    if (!ctx || !masterGainNode || ctx.state === "closed") return;
    try {
      const t = ctx.currentTime;
      masterGainNode.gain.cancelScheduledValues(t);
      masterGainNode.gain.setValueAtTime(masterGainNode.gain.value, t);
      masterGainNode.gain.linearRampToValueAtTime(muted ? 0 : targetGain, t + 0.025);
    } catch {
      // Ignore audio param timing edge cases.
    }
  }

  function unlock() {
    if (!ensureGraph()) return false;
    try {
      if (ctx.state === "suspended" && typeof ctx.resume === "function") {
        const res = ctx.resume();
        if (res && typeof res.catch === "function") {
          res.catch(() => {});
        }
      }
      // Gentle zero-gain 1-sample prime for iOS Safari Web Audio unlock.
      if (!silentUnlockDone && ctx.state !== "closed") {
        const silentBuf = ctx.createBuffer(1, 1, ctx.sampleRate || 44100);
        const src = ctx.createBufferSource();
        src.buffer = silentBuf;
        src.connect(masterGainNode);
        src.onended = () => safeDisconnect([src]);
        src.start(0);
        silentUnlockDone = true;
      }
      webKitAudioGestureUnlocked = true;
      return true;
    } catch {
      return false;
    }
  }

  function isMuted() {
    return muted;
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    writeStoredMute(storageKey, muted);
    applyMasterGain();
    return muted;
  }

  function toggleMuted() {
    return setMuted(!muted);
  }

  function suspend() {
    if (!ctx || ctx.state === "closed") return false;
    try {
      if (ctx.state === "running" && typeof ctx.suspend === "function") {
        const res = ctx.suspend();
        if (res && typeof res.catch === "function") res.catch(() => {});
      }
      return true;
    } catch {
      return false;
    }
  }

  function resume() {
    if (muted || !ctx || ctx.state === "closed") return false;
    if (typeof document !== "undefined" && (document.hidden || document.visibilityState === "hidden")) {
      return false;
    }
    try {
      if (ctx.state === "suspended" && typeof ctx.resume === "function") {
        const res = ctx.resume();
        if (res && typeof res.catch === "function") res.catch(() => {});
      }
      return true;
    } catch {
      return false;
    }
  }

  function play(cueName, opts = {}) {
    if (muted || typeof cueName !== "string" || !cueName) return false;
    if (typeof document !== "undefined" && (document.hidden || document.visibilityState === "hidden")) {
      return false;
    }

    const now = nowMs();
    const prev = lastPlayedAt.get(cueName);
    if (prev !== undefined && now - prev < minIntervalMs) {
      return false;
    }
    lastPlayedAt.set(cueName, now);

    if (!ensureGraph() || !ctx || !warmthFilter || ctx.state === "closed") {
      return false;
    }

    const triggerRender = () => {
      if (muted || !ctx || !warmthFilter || ctx.state !== "running") return false;
      try {
        return renderCue(ctx, warmthFilter, noiseBuffer, cueName, opts);
      } catch {
        return false;
      }
    };

    if (ctx.state === "running") {
      return triggerRender();
    }

    // Attempt safe gesture-bound resume without queuing stale future bursts.
    if (ctx.state === "suspended" && typeof ctx.resume === "function") {
      const requestedAt = nowMs();
      try {
        const resumePromise = ctx.resume();
        if (resumePromise && typeof resumePromise.then === "function") {
          resumePromise
            .then(() => {
              if (nowMs() - requestedAt <= 90) {
                triggerRender();
              }
            })
            .catch(() => {});
        }
      } catch {
        return false;
      }
    }

    return false;
  }

  let ambientNodes = null;
  let ambientChimeTimer = null;
  let ambientDesired = false;

  function scheduleAmbientBowlChime() {
    if (!ambientNodes || !ambientDesired || muted || !ctx || ctx.state !== "running") return;
    if (typeof document !== "undefined" && (document.hidden || document.visibilityState === "hidden")) return;
    // Soft distant Tibetan singing-bowl harmonic in D Lydian/pentatonic (D4, E4, F#4, A4, B4, D5)
    const scale = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33];
    const baseFreq = scale[Math.floor(Math.random() * scale.length)];
    const t = ctx.currentTime + 0.05;
    scheduleTone(ctx, ambientNodes.bus, {
      freq: baseFreq,
      type: "sine",
      start: t,
      attack: 0.9,
      hold: 0.6,
      release: 5.2,
      peak: 0.068,
    });
    scheduleTone(ctx, ambientNodes.bus, {
      freq: baseFreq * 2.002,
      type: "sine",
      start: t + 0.08,
      attack: 1.1,
      hold: 0.3,
      release: 4.4,
      peak: 0.022,
    });
  }

  function startAmbient() {
    ambientDesired = true;
    if (!ensureGraph() || !ctx || !warmthFilter || ctx.state === "closed") return false;
    if (ambientNodes) return true;
    try {
      const t0 = ctx.currentTime;
      const bus = ctx.createGain();
      bus.gain.setValueAtTime(EPS, t0);
      bus.gain.linearRampToValueAtTime(0.28, t0 + 2.4);

      const padFilter = ctx.createBiquadFilter();
      padFilter.type = "lowpass";
      padFilter.frequency.setValueAtTime(440, t0);
      padFilter.Q.setValueAtTime(0.65, t0);

      // Slow breathing LFO (15s yoga breath cycle) gently opening & warming the celestial drone
      const breathLfo = ctx.createOscillator();
      const breathDepth = ctx.createGain();
      breathLfo.type = "sine";
      breathLfo.frequency.setValueAtTime(0.065, t0);
      breathDepth.gain.setValueAtTime(145, t0);
      breathLfo.connect(breathDepth);
      breathDepth.connect(padFilter.frequency);
      breathLfo.start(t0);

      // Warm open-fifth D-major/Lydian celestial pad (D3, A3, D4, F#4) with subtle organic chorus detune
      const voices = [
        { freq: 146.83, type: "sine", gain: 0.24, detune: -3 },
        { freq: 146.83, type: "triangle", gain: 0.09, detune: 4 },
        { freq: 220.0, type: "sine", gain: 0.16, detune: -2 },
        { freq: 293.66, type: "sine", gain: 0.11, detune: 5 },
        { freq: 369.99, type: "sine", gain: 0.055, detune: -4 },
      ];
      const oscList = [breathLfo];
      const allNodes = [bus, padFilter, breathLfo, breathDepth];
      for (const v of voices) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = v.type;
        osc.frequency.setValueAtTime(v.freq, t0);
        osc.detune.setValueAtTime(v.detune, t0);
        g.gain.setValueAtTime(v.gain, t0);
        osc.connect(g);
        g.connect(padFilter);
        osc.start(t0);
        oscList.push(osc);
        allNodes.push(osc, g);
      }

      padFilter.connect(bus);
      bus.connect(warmthFilter);
      ambientNodes = { bus, oscList, allNodes };

      const queueNextChime = () => {
        if (!ambientNodes) return;
        const delayMs = 8500 + Math.round(Math.random() * 5500);
        ambientChimeTimer = setTimeout(() => {
          scheduleAmbientBowlChime();
          queueNextChime();
        }, delayMs);
      };
      setTimeout(() => scheduleAmbientBowlChime(), 2800);
      queueNextChime();
      return true;
    } catch {
      return false;
    }
  }

  function stopAmbient() {
    ambientDesired = false;
    if (ambientChimeTimer) {
      clearTimeout(ambientChimeTimer);
      ambientChimeTimer = null;
    }
    if (!ambientNodes) return false;
    const snap = ambientNodes;
    ambientNodes = null;
    try {
      const t0 = ctx ? ctx.currentTime : 0;
      if (ctx && ctx.state !== "closed") {
        snap.bus.gain.cancelScheduledValues(t0);
        snap.bus.gain.setValueAtTime(Math.max(EPS, snap.bus.gain.value), t0);
        snap.bus.gain.linearRampToValueAtTime(0, t0 + 0.45);
        setTimeout(() => {
          for (const osc of snap.oscList) {
            try { osc.stop(); } catch {}
          }
          safeDisconnect(snap.allNodes);
        }, 520);
      } else {
        safeDisconnect(snap.allNodes);
      }
      return true;
    } catch {
      return false;
    }
  }

  function isAmbientRunning() {
    return Boolean(ambientNodes && ambientDesired && !muted);
  }

  return {
    unlock,
    isMuted,
    setMuted,
    toggleMuted,
    suspend,
    resume,
    play,
    startAmbient,
    stopAmbient,
    isAmbientRunning,
  };
}

/**
 * Inject minimal standalone CSS keyframes for `spawnTapRipple` once per document.
 */
function ensureRippleStyles() {
  if (typeof document === "undefined" || !document.head) return;
  if (document.getElementById(RIPPLE_STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = RIPPLE_STYLE_ID;
  style.textContent = `
@keyframes heavens-tap-ripple-expand {
  0% {
    transform: translate(-50%, -50%) scale(0.18);
    opacity: 0.85;
  }
  58% {
    opacity: 0.42;
  }
  100% {
    transform: translate(-50%, -50%) scale(1.22);
    opacity: 0;
  }
}
@keyframes heavens-tap-ripple-echo {
  0% {
    transform: translate(-50%, -50%) scale(0.14);
    opacity: 0.55;
  }
  100% {
    transform: translate(-50%, -50%) scale(0.92);
    opacity: 0;
  }
}
.heavens-tap-ripple {
  --heavens-ripple-color: rgba(246, 212, 121, 0.78);
  --heavens-ripple-glow: rgba(232, 196, 104, 0.28);
  position: fixed;
  left: 0;
  top: 0;
  width: 46px;
  height: 46px;
  border-radius: 50%;
  border: 1px solid var(--heavens-ripple-color);
  box-shadow: 0 0 10px var(--heavens-ripple-glow), inset 0 0 6px var(--heavens-ripple-glow);
  pointer-events: none;
  z-index: 9999;
  will-change: transform, opacity;
  animation: heavens-tap-ripple-expand 460ms ${MOTION_EASE} forwards;
}
.heavens-tap-ripple::after {
  content: "";
  position: absolute;
  left: 50%;
  top: 50%;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  border: 0.75px solid var(--heavens-ripple-color);
  opacity: 0;
  will-change: transform, opacity;
  animation: heavens-tap-ripple-echo 430ms ${MOTION_EASE} 30ms forwards;
}
.heavens-tap-ripple--gold {
  --heavens-ripple-color: rgba(246, 212, 121, 0.78);
  --heavens-ripple-glow: rgba(232, 196, 104, 0.28);
}
.heavens-tap-ripple--cyan,
.heavens-tap-ripple--active {
  --heavens-ripple-color: rgba(124, 238, 255, 0.84);
  --heavens-ripple-glow: rgba(124, 238, 255, 0.30);
}
.heavens-tap-ripple--retrograde,
.heavens-tap-ripple--rx {
  --heavens-ripple-color: rgba(232, 107, 88, 0.78);
  --heavens-ripple-glow: rgba(232, 107, 88, 0.26);
}
.heavens-tap-ripple--nadir,
.heavens-tap-ripple--muted {
  --heavens-ripple-color: rgba(184, 163, 120, 0.52);
  --heavens-ripple-glow: rgba(184, 163, 120, 0.16);
}
@media (prefers-reduced-motion: reduce) {
  .heavens-tap-ripple,
  .heavens-tap-ripple::after {
    display: none !important;
    animation: none !important;
  }
}
`;
  document.head.appendChild(style);
}

function resolveRippleCoords(eventOrEl) {
  if (!eventOrEl) return null;

  // TouchEvent coordinates
  const touch = eventOrEl.touches?.[0] || eventOrEl.changedTouches?.[0];
  if (touch && typeof touch.clientX === "number" && typeof touch.clientY === "number") {
    return { x: touch.clientX, y: touch.clientY };
  }

  // PointerEvent / MouseEvent coordinates (ignore 0,0 from keyboard-triggered clicks)
  if (typeof eventOrEl.clientX === "number" && typeof eventOrEl.clientY === "number") {
    if (eventOrEl.clientX !== 0 || eventOrEl.clientY !== 0) {
      return { x: eventOrEl.clientX, y: eventOrEl.clientY };
    }
    const targetEl = eventOrEl.currentTarget || eventOrEl.target;
    if (targetEl && typeof targetEl.getBoundingClientRect === "function") {
      const rect = targetEl.getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    }
    return { x: eventOrEl.clientX, y: eventOrEl.clientY };
  }

  // DOM Element directly
  if (typeof eventOrEl.getBoundingClientRect === "function") {
    const rect = eventOrEl.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }

  // Plain coordinate object { x, y }
  if (typeof eventOrEl.x === "number" && typeof eventOrEl.y === "number") {
    return { x: eventOrEl.x, y: eventOrEl.y };
  }

  return null;
}

/**
 * Spawn a delicate expanding celestial hairline ring at the clicked/tapped
 * coordinate. Auto-removed after 480ms and strictly respects
 * `prefers-reduced-motion`.
 *
 * @param {Event|Element|{x:number,y:number}} eventOrEl
 * @param {{ variant?: "gold"|"cyan"|"active"|"retrograde"|"rx"|"nadir"|"muted" }} [options]
 * @returns {HTMLSpanElement|null}
 */
export function spawnTapRipple(_eventOrEl, _options = {}) {
  // Intentionally disabled per owner visual QA: no expanding tap-circle overlay.
  return null;
}

/**
 * Returns true if a direct user gesture has already unlocked WebKit audio
 * during the current page session.
 */
export function isWebKitAudioUnlocked() {
  return webKitAudioGestureUnlocked;
}

/**
 * Reset module-level WebKit audio unlock tracking (for deterministic Node tests).
 */
export function resetWebKitAudioUnlockStateForTests() {
  webKitAudioGestureUnlocked = false;
  sharedWebKitUnlockCtx = null;
}

/**
 * Synchronously unlock iOS Safari / WKWebView audio subsystems inside a direct
 * `click` / `pointerup` / `touchend` gesture handler (zero `await` / `setTimeout`
 * boundary before calling `.resume()` or `.play()`).
 *
 * - Resumes `soundEngine.unlock()` (when passed) or a shared `AudioContext`
 *   with a 1-sample silent prime buffer.
 * - Gently resumes `window.speechSynthesis` when present without queuing speech.
 * - Optionally primes an `HTMLAudioElement` (`primeElementOnly: true`) OR
 *   synchronously assigns `targetSrc` and calls `audioEl.play()` in the same
 *   gesture call stack so WebKit never rejects with `NotAllowedError`.
 */
export function unlockWebKitAudioSync({
  soundEngine = null,
  audioEl = null,
  targetSrc = "",
  primeElementOnly = false,
  primeSpeech = true,
} = {}) {
  let unlockedWebAudio = false;
  let speechPrimed = false;
  let audioPlayPromise = null;

  // 1. Unlock Web Audio synchronously within the active user gesture
  if (soundEngine && typeof soundEngine.unlock === "function") {
    try {
      unlockedWebAudio = Boolean(soundEngine.unlock());
    } catch {
      unlockedWebAudio = false;
    }
  } else {
    const AudioCtx = getAudioContextCtor();
    if (AudioCtx) {
      try {
        if (!sharedWebKitUnlockCtx || sharedWebKitUnlockCtx.state === "closed") {
          sharedWebKitUnlockCtx = new AudioCtx();
        }
        if (
          sharedWebKitUnlockCtx.state === "suspended" &&
          typeof sharedWebKitUnlockCtx.resume === "function"
        ) {
          const res = sharedWebKitUnlockCtx.resume();
          if (res && typeof res.catch === "function") {
            res.catch(() => {});
          }
        }
        if (
          sharedWebKitUnlockCtx.state !== "closed" &&
          typeof sharedWebKitUnlockCtx.createBuffer === "function" &&
          typeof sharedWebKitUnlockCtx.createBufferSource === "function"
        ) {
          const silentBuf = sharedWebKitUnlockCtx.createBuffer(
            1,
            1,
            sharedWebKitUnlockCtx.sampleRate || 44100
          );
          const src = sharedWebKitUnlockCtx.createBufferSource();
          src.buffer = silentBuf;
          src.connect(sharedWebKitUnlockCtx.destination);
          src.onended = () => safeDisconnect([src]);
          src.start(0);
        }
        unlockedWebAudio = true;
      } catch {
        unlockedWebAudio = false;
      }
    }
  }

  // 2. Resume Web Speech API if available (without speaking empty utterances)
  if (primeSpeech && typeof window !== "undefined" && window.speechSynthesis) {
    try {
      if (typeof window.speechSynthesis.resume === "function") {
        window.speechSynthesis.resume();
      }
      speechPrimed = true;
    } catch {
      speechPrimed = false;
    }
  }

  // 3. Synchronously prime or play HTMLAudioElement within the same gesture
  if (audioEl && typeof audioEl.play === "function") {
    try {
      if (targetSrc) {
        const curSrc = audioEl.currentSrc || audioEl.src || "";
        if (curSrc !== targetSrc) {
          audioEl.pause?.();
          audioEl.src = targetSrc;
        }
        audioEl.muted = false;
        try {
          audioEl.volume = 1.0;
        } catch {
          // iOS WebKit exposes volume as read-only (1.0)
        }
        audioPlayPromise = audioEl.play() || null;
      } else if (primeElementOnly) {
        audioEl.muted = true;
        audioEl.src = WEBKIT_SILENT_WAV_DATA_URI;
        const p = audioEl.play();
        audioPlayPromise = p || null;
        if (p && typeof p.then === "function") {
          p.then(() => {
            audioEl.pause?.();
            audioEl.muted = false;
          }).catch(() => {
            audioEl.muted = false;
          });
        } else {
          audioEl.pause?.();
          audioEl.muted = false;
        }
      }
    } catch {
      audioPlayPromise = null;
    }
  }

  if (unlockedWebAudio || audioPlayPromise || speechPrimed) {
    webKitAudioGestureUnlocked = true;
  }

  return {
    unlockedWebAudio,
    speechPrimed,
    audioPlayPromise,
    gestureUnlocked: webKitAudioGestureUnlocked,
  };
}
