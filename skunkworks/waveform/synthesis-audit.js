/**
 * Factual, line-counted audit of Pathfindr's existing synthesis and audio engines.
 * Every metric below is verified directly against source files in this repository.
 */

export const SYNTHESIS_ENGINE_AUDIT = Object.freeze([
  Object.freeze({
    module: "heavens/src/data/astro-consensus-matrix.js",
    lines: 870,
    role: "Aspect consensus, harmonic divisors, directionality, and 5-step formula decoder",
    status: "Verified SSOT",
    findings: [
      "Defines CONSENSUS_ASPECTS divisors 1, 2, 3, 4, and 6 (Conjunction 1/1, Opposition 1/2, Trine 1/3, Square 1/4, Sextile 1/6).",
      "computeAspectDirectionality derives Applying, Separating, Exact Peak, Stationary, Waxing, and Waning from real longitude delta over dtDays.",
      "buildSkyFormulaBreakdown enforces Law 3 domain gating between astrology and pure astronomy.",
    ],
  }),
  Object.freeze({
    module: "heavens/src/ephemeris/readings-engine.js",
    lines: 4548,
    role: "Horizon-based transit peak scanning, stations, lunations, and multi-horizon synthesis",
    status: "Verified SSOT",
    findings: [
      "Imports CONSENSUS_BODIES, CONSENSUS_HOUSES, CONSENSUS_SIGNS, and computeAspectDirectionality directly from astro-consensus-matrix.js.",
      "Uses bisectEventJd for lunations, ingresses, retrograde stations, and exact transit peaks.",
      "Monolithic 4,548-line module mixes astronomical scanners with prose template assembly.",
    ],
  }),
  Object.freeze({
    module: "heavens/src/ui/sound-engine.js",
    lines: 1434,
    role: "Procedural Web Audio cues and iOS WebKit gesture priming",
    status: "Audit gap: fixed pitch table",
    findings: [
      "PLANET_FREQUENCIES hardcodes fixed tones (Sun 528 Hz, Moon 440 Hz, Mercury 587 Hz, Uranus 659.25 Hz) rather than octave-shifted orbital periods.",
      "aspectFocus triggers fixed D/E triadic voicings rather than Ptolemaic superparticular ratios d/(d-1).",
      "Contains zero AnalyserNode output for live waveform visualization.",
    ],
  }),
  Object.freeze({
    module: "engine/audio-reactivity.js",
    lines: 88,
    role: "Soundtrack FFT band analyzer (bass, mid, high) for the main game audio element",
    status: "Separate pipeline",
    findings: [
      "Attaches a single MediaElementSource with fftSize 2048 for soundtrack reactivity only.",
      "Isolated from Pathfindr Astro Tool procedural Web Audio cues in sound-engine.js.",
      "Guards visibilitychange and prefers-reduced-motion cleanly.",
    ],
  }),
]);
