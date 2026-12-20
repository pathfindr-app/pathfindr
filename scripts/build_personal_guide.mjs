#!/usr/bin/env node
/**
 * Map of the Heavens — Personalized Chart & App Guided Tour CLI Builder
 * =====================================================================
 * Compiles a complete, Kyle-grade Personalized Chart & App Guided Tour for ANY
 * name and birth chart, runs the 4-Level Runtime QA Gate, and optionally
 * synthesizes studio Leda audio (`gemini-3.8-flash-tts`) + timestamp beat
 * alignment (`gemini-transcribe-1`) to disk.
 *
 * Examples:
 *   node scripts/build_personal_guide.mjs \
 *     --name "Maya" --date 1994-03-14 --time 06:45 --tz +09:00 \
 *     --lat 35.6762 --lon 139.6503 --label "Tokyo, Japan"
 *
 *   node scripts/build_personal_guide.mjs \
 *     --name "Elena" --date 1989-08-22 --time-unknown \
 *     --lat 51.5074 --lon -0.1278 --label "London, UK" --live-tts --clip 0
 */

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import {
  buildPersonalizedChartAndAppTour,
  applyAlignedBeatsToStep,
} from "../heavens/src/ui/personal-guide-compiler.js";

const require = createRequire(import.meta.url);
const {
  LOCKED_TTS_MODEL,
  LOCKED_VOICE_NAME,
  LOCKED_TRANSCRIBE_MODEL,
  LOCKED_LEDA_STYLE,
  parseWavMetrics,
  synthesizeLedaSpeech,
  transcribeWordTimings,
} = require("../heavens/server/gemini-audio.cjs");
const { alignBeatsToWordTimings } = require("../heavens/server/beat-aligner.cjs");
const { runFourLevelGuideQA } = require("../heavens/server/guide-qa-gate.cjs");

function parseArgs(argv) {
  const args = {
    name: "Maya",
    date: "1994-03-14",
    time: "06:45:00",
    tz: "+09:00",
    lat: 35.6762,
    lon: 139.6503,
    label: "Tokyo, Japan",
    timeUnknown: false,
    nowDate: new Date().toISOString().slice(0, 10),
    liveTts: false,
    useCli: false,
    reuseExistingAudio: false,
    clipIndices: [0],
    outDir: null,
  };
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    const hasNext = i + 1 < argv.length;
    const next = hasNext ? argv[i + 1] : undefined;
    if (k === "--name" && hasNext) { args.name = next; i++; }
    else if (k === "--date" && hasNext) { args.date = next; i++; }
    else if (k === "--time" && hasNext) { args.time = next; i++; }
    else if (k === "--tz" && hasNext) { args.tz = next; i++; }
    else if (k === "--lat" && hasNext) { args.lat = Number(next); i++; }
    else if (k === "--lon" && hasNext) { args.lon = Number(next); i++; }
    else if (k === "--label" && hasNext) { args.label = next; i++; }
    else if (k === "--now" && hasNext) { args.nowDate = next; i++; }
    else if (k === "--time-unknown") { args.timeUnknown = true; }
    else if (k === "--live-tts") { args.liveTts = true; }
    else if (k === "--use-cli") { args.useCli = true; }
    else if (k === "--reuse-audio") { args.reuseExistingAudio = true; }
    else if (k === "--clip" && hasNext) {
      args.clipIndices = next === "all" ? null : next.split(",").map((x) => Number(x.trim())).filter(Number.isInteger);
      i++;
    }
    else if (k === "--out" && hasNext) { args.outDir = next; i++; }
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv);
  const tour = buildPersonalizedChartAndAppTour({
    displayName: args.name,
    birthProfile: {
      dateStr: args.date,
      timeStr: args.timeUnknown ? "" : args.time,
      tzOffsetStr: args.tz,
      latDeg: args.lat,
      lonDeg: args.lon,
      label: args.label,
      timeUnknown: args.timeUnknown,
    },
    nowDateStr: args.nowDate,
  });

  const preQA = runFourLevelGuideQA(tour);
  console.log(
    JSON.stringify(
      {
        stage: "compiled",
        displayName: tour.displayName,
        chartSignature: tour.chartSignature,
        sun: `${tour.chartFacts.sunDeg} ${tour.chartFacts.sunSign}`,
        moon: `${tour.chartFacts.moonDeg} ${tour.chartFacts.moonSign}`,
        rising: tour.timeUnknown ? "Noon Chart (timeUnknown)" : `${tour.chartFacts.risingDeg} ${tour.chartFacts.risingSign}`,
        dominantElement: `${tour.chartFacts.dominantElement} (${tour.chartFacts.dominantElementCount})`,
        lessonCount: tour.lessonCount,
        stepCount: tour.stepCount,
        estTotalSec: tour.estTotalSec,
        verifiedDates: tour.chartFacts.verifiedDates.map((d) => `${d.isoDate} ${d.transitPlanet} ${d.aspectName} (${d.orbDeg}deg)`),
        preQA: { verdict: preQA.verdict, totalDefects: preQA.totalDefects },
      },
      null,
      2
    )
  );

  if (!preQA.passed) {
    console.error("Pre-synthesis 4-Level QA VETO:", JSON.stringify(preQA.tiers, null, 2));
    process.exit(1);
  }

  const audioArtifacts = [];
  const allSteps = tour.lessons.flatMap((l) => l.steps);
  const outRoot = args.outDir
    ? path.resolve(args.outDir)
    : path.resolve("output", "personal-guides", `${(tour.displayName || "guest").toLowerCase().replace(/[^a-z0-9]+/g, "_") || "guest"}_${tour.chartSignature}`);

  if (args.liveTts) {
    fs.mkdirSync(outRoot, { recursive: true });
    const useCli = args.useCli || !(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY);
    const indices = args.clipIndices === null ? allSteps.map((_, idx) => idx) : args.clipIndices;
    for (const idx of indices) {
      const step = allSteps[idx];
      if (!step) continue;
      const wavPath = path.join(outRoot, `${step.clipId}.wav`);
      const sttJsonPath = path.join(outRoot, `${step.clipId}.transcript.json`);
      let synth;
      let wordTimings = [];

      if (useCli) {
        if (!args.reuseExistingAudio || !fs.existsSync(wavPath)) {
          console.log(`[TTS:CLI] Synthesizing ${step.clipId} (${step.narrationScript.split(/\s+/).length} words) with Leda via gemini-api CLI...`);
          execFileSync(
            "gemini-api",
            [
              "tts", step.narrationScript,
              "-m", LOCKED_TTS_MODEL,
              "-v", LOCKED_VOICE_NAME,
              "--language", "en-US",
              "--style", LOCKED_LEDA_STYLE,
              "--out", wavPath,
            ],
            { stdio: "inherit" }
          );
        }
        const audioBuffer = fs.readFileSync(wavPath);
        const wavMetrics = parseWavMetrics(audioBuffer);
        if (!wavMetrics.valid || wavMetrics.isSilent) {
          throw new Error(`CLI WAV failed integrity check for ${step.clipId}: ${wavMetrics.reason || "silent_output"}`);
        }
        synth = { audioBuffer, mimeType: "audio/wav", durationSec: wavMetrics.durationSec, wavMetrics };

        if (!args.reuseExistingAudio || !fs.existsSync(sttJsonPath)) {
          console.log(`[STT:CLI] Transcribing timestamps via ${LOCKED_TRANSCRIBE_MODEL} for ${step.clipId}...`);
          execFileSync(
            "gemini-api",
            [
              "transcribe",
              "-i", wavPath,
              "-m", LOCKED_TRANSCRIBE_MODEL,
              "--format", "json",
              "--no-speakers",
              "--out", sttJsonPath,
            ],
            { stdio: "inherit" }
          );
        }
        const rawStt = JSON.parse(fs.readFileSync(sttJsonPath, "utf8"));
        wordTimings = Array.isArray(rawStt?.words)
          ? rawStt.words
          : Array.isArray(rawStt?.segments)
            ? rawStt.segments.flatMap((seg) => (Array.isArray(seg.words) ? seg.words : [seg]))
            : [];
      } else {
        console.log(`[TTS:REST] Synthesizing ${step.clipId} (${step.narrationScript.split(/\s+/).length} words) with Leda...`);
        synth = await synthesizeLedaSpeech({
          script: step.narrationScript,
          voice: LOCKED_VOICE_NAME,
          style: LOCKED_LEDA_STYLE,
        });
        fs.writeFileSync(wavPath, synth.audioBuffer);

        console.log(`[STT:REST] Transcribing word timestamps via ${LOCKED_TRANSCRIBE_MODEL} for ${step.clipId}...`);
        const stt = await transcribeWordTimings({
          audioBuffer: synth.audioBuffer,
          mimeType: synth.mimeType,
        });
        wordTimings = stt.wordTimings || [];
      }

      const aligned = alignBeatsToWordTimings({
        beatAnchors: step.beats.map((b, bIdx) => ({ index: bIdx, anchorPhrase: b.anchorPhrase, fallbackAtFrac: b.atFrac })),
        wordTimings,
        durationSec: synth.durationSec || step.estSec,
      });
      applyAlignedBeatsToStep(step, aligned.alignedBeats, aligned.durationSec);
      audioArtifacts.push({
        clipId: step.clipId,
        voice: LOCKED_VOICE_NAME,
        voiceId: "leda-v1",
        file: wavPath,
        durationSec: aligned.durationSec,
        wavMetrics: synth.wavMetrics,
        alignedBeats: aligned.alignedBeats,
      });
      console.log(
        `[OK] ${step.clipId}: ${aligned.durationSec}s (rms=${synth.wavMetrics?.rmsDb} dB), ${aligned.matchedBeats}/${aligned.totalBeats} beats aligned -> ${wavPath}`
      );
    }

    const postQA = runFourLevelGuideQA(tour, { audioArtifacts });
    fs.writeFileSync(path.join(outRoot, "manifest.json"), JSON.stringify({ tour, audioArtifacts, qa: postQA }, null, 2) + "\n");
    console.log(`[QA] Post-synthesis 4-Level Verdict: ${postQA.verdict} (${postQA.totalDefects} defects)`);
    if (!postQA.passed) process.exit(1);
  } else if (args.outDir) {
    fs.mkdirSync(outRoot, { recursive: true });
    fs.writeFileSync(path.join(outRoot, "manifest.json"), JSON.stringify({ tour, audioArtifacts: [], qa: preQA }, null, 2) + "\n");
  }
}

main().catch((err) => {
  console.error("[ERR]", err?.message || err);
  process.exit(1);
});
