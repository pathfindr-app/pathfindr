import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require("/opt/homebrew/lib/node_modules/playwright");

const BASE_URL = "http://127.0.0.1:8792/heavens/?skipIntro=1&play=0&onboarding=0";
const SHOTS_DIR = "/Users/bradleyarakaki/Desktop/Pathfindr/heavens/qa/engine_rebuild/shots";
fs.mkdirSync(SHOTS_DIR, { recursive: true });

async function settleFrames(page, ms = 900) {
  await page.waitForTimeout(ms);
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      })
  );
}

async function waitForHeavensReady(page) {
  await page.waitForFunction(
    () =>
      Boolean(
        window.__heavens &&
          window.__heavensStoryEngine &&
          typeof window.__heavens.jumpToGuidedStep === "function" &&
          typeof window.__heavens.getPosterScreenBounds === "function"
      ),
    { timeout: 20000 }
  );
  await settleFrames(page, 900);
  // Dismiss Privacy & Consent Notice if present (first-time visitor flow)
  const essentialBtn = page.getByRole("button", { name: /ESSENTIAL ONLY/i });
  if (await essentialBtn.isVisible().catch(() => false)) {
    await essentialBtn.click();
    await settleFrames(page, 500);
  }
}

async function selectPersonaAndLaunchCourse(page, personaId, templateId = "intro_astrology_course") {
  await page.evaluate(
    ({ personaId, templateId }) => {
      const pill =
        document.querySelector(`#natal-showcase-strip [data-showcase-persona="${personaId}"]`) ||
        document.querySelector(`[data-showcase-persona="${personaId}"]`);
      if (pill) pill.click();
      window.__heavensStoryEngine.launchEpisode(templateId);
      // Pause playback so screenshots never drift to another beat
      window.__heavens.pauseGuidedTour?.();
    },
    { personaId, templateId }
  );
  await settleFrames(page, 900);
}

async function jumpToBeat(page, lessonIdx, stepIdx, beatIdx = 0, fracOffset = 0.08) {
  await page.evaluate(
    ({ lessonIdx, stepIdx, beatIdx, fracOffset }) => {
      window.__heavens.jumpToGuidedStep(lessonIdx, stepIdx);
      window.__heavens.pauseGuidedTour?.();
      const tour = window.__heavensStoryEngine.getActiveTour();
      const lesson = tour?.lessons?.[lessonIdx];
      const step = lesson?.steps?.[stepIdx];
      const beats = step?.beats || [];
      const curBeat = beats[beatIdx] || beats[0];
      const nextBeat = beats[beatIdx + 1] || null;
      const startFrac = curBeat?.atFrac != null ? Number(curBeat.atFrac) : 0;
      const endFrac = nextBeat?.atFrac != null ? Number(nextBeat.atFrac) : 1.0;
      const targetFrac =
        beats.length <= 1
          ? Math.min(0.65, Math.max(0.15, fracOffset))
          : Math.min(0.96, startFrac + Math.max(0.03, (endFrac - startFrac) * 0.45));
      window.__heavens.seekGuidedStep(targetFrac);
      window.__heavens.pauseGuidedTour?.();
      // Force one fresh WebGL frame render
      window.__heavens.engine?.renderOnce?.(0);
    },
    { lessonIdx, stepIdx, beatIdx, fracOffset }
  );
  // Let animations (retrograde loop, precession arc, compass sweep) render cleanly
  await settleFrames(page, 1000);
}

async function collectTelemetry(page, shotName) {
  return await page.evaluate((shotName) => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const rectOf = (sel) => {
      const el = typeof sel === "string" ? document.querySelector(sel) : sel;
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const cs = window.getComputedStyle(el);
      return {
        hidden: el.hidden || cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0,
        x: Math.round(r.x),
        y: Math.round(r.y),
        w: Math.round(r.width),
        h: Math.round(r.height),
        right: Math.round(r.right),
        bottom: Math.round(r.bottom),
        clippedRight: r.right > vw + 1,
        clippedLeft: r.left < -1,
        clippedBottom: r.bottom > vh + 1,
        clippedTop: r.top < -1,
      };
    };

    const gState = window.__heavens.getGuidedState?.() || {};
    const cp = window.__heavens.getGuidedCheckpointState?.() || {};
    const frame = window.__heavensStoryEngine.getCurrentEngineFrame?.() || null;
    const bounds = window.__heavens.getPosterScreenBounds?.() || null;

    const msqCells = Array.from(document.querySelectorAll("#guided-magic-square-host .msq-cell")).map((el) => ({
      body: el.dataset.msqBody,
      sign: el.dataset.msqSign,
      lit: el.classList.contains("is-lit"),
      text: String(el.textContent || "").replace(/\s+/g, " ").trim(),
    }));

    const tarotEl = document.getElementById("guided-tarot-plate");
    const tarotText = tarotEl ? String(tarotEl.textContent || "").replace(/\s+/g, " ").trim() : "";
    const tarotHasSvg = Boolean(tarotEl?.querySelector("svg"));

    const collarEl = document.getElementById("guided-collar-portal");
    const collarTexts = collarEl
      ? Array.from(collarEl.querySelectorAll("text, textPath"))
          .map((t) => String(t.textContent || "").replace(/\s+/g, " ").trim())
          .filter(Boolean)
      : [];

    const topBarBtns = Array.from(document.querySelectorAll("#guided-tour-overlay .guided-top-bar button, #guided-tour-overlay .guided-topbar button, #guided-tour-lessons button")).map((b) => {
      const r = b.getBoundingClientRect();
      return {
        id: b.id || null,
        text: String(b.textContent || "").replace(/\s+/g, " ").trim().slice(0, 32),
        left: Math.round(r.left),
        right: Math.round(r.right),
        top: Math.round(r.top),
        bottom: Math.round(r.bottom),
        clippedRight: r.right > vw + 1,
        clippedLeft: r.left < -1,
      };
    });

    const captionTitle = document.getElementById("guided-caption-title")?.textContent?.trim() || "";
    const captionText = document.getElementById("guided-caption-text")?.textContent?.trim() || "";
    const captionKicker = document.getElementById("guided-caption-kicker")?.textContent?.trim() || "";

    return {
      shotName,
      viewport: { vw, vh },
      activePresetId: gState.activePresetId,
      lessonIdx: gState.lessonIdx,
      stepIdx: gState.stepIdx,
      beatIdx: gState.beatIdx,
      apertureZoom: gState.apertureZoom,
      collarMode: gState.collarMode,
      readingFor: cp.readingFor,
      isGuidedFullscreen: cp.isGuidedFullscreen,
      demoMode: cp.demoMode,
      drawLiveCompass: cp.drawLiveCompass,
      clockText: cp.clockText,
      activeRimBeacon: cp.activeRimBeacon,
      autoOffHorizonBeacons: cp.autoOffHorizonBeacons,
      magicSquareLitBodies: cp.magicSquareLitBodies,
      msqCells,
      tarotHasSvg,
      tarotText: tarotText.slice(0, 160),
      collarTexts: collarTexts.slice(0, 24),
      captionKicker,
      captionTitle,
      captionText: captionText.slice(0, 220),
      posterBounds: bounds
        ? {
            discCenterX: Math.round(bounds.discCenterX),
            discCenterY: Math.round(bounds.discCenterY),
            discRadius: Math.round(bounds.discRadius),
            top: Math.round(bounds.discCenterY - bounds.discRadius),
            bottom: Math.round(bounds.discCenterY + bounds.discRadius),
            left: Math.round(bounds.discCenterX - bounds.discRadius),
            right: Math.round(bounds.discCenterX + bounds.discRadius),
          }
        : null,
      rects: {
        exitBtn: rectOf("#btn-guided-exit"),
        clock: rectOf("#guided-instrument-clock"),
        magicSquare: rectOf("#guided-magic-square-host"),
        tarotPlate: rectOf("#guided-tarot-plate"),
        collarPortal: rectOf("#guided-collar-portal"),
        board: rectOf("#guided-board"),
        lessonsNav: rectOf("#guided-tour-lessons"),
      },
      clippedTopBarBtns: topBarBtns.filter((b) => b.clippedRight || b.clippedLeft),
      engineFrameSummary: frame
        ? {
            activeBodies: frame.magicSquare?.activeBodies,
            activeSigns: frame.magicSquare?.activeSigns,
            activeElement: frame.magicSquare?.activeElement,
            tarotCardId: frame.tarotPlate?.cardId || frame.tarotPlate?.kind || null,
            clockMode: frame.clock?.mode || null,
            clockDate: frame.clock?.dateLabel || null,
          }
        : null,
    };
  }, shotName);
}

async function captureShot(page, filename, telemetryList) {
  const fullPath = path.join(SHOTS_DIR, filename);
  await page.screenshot({ path: fullPath, fullPage: false });
  const info = await collectTelemetry(page, filename);
  telemetryList.push(info);
  console.log(
    `[CAPTURED] ${filename} | L${info.lessonIdx} S${info.stepIdx} B${info.beatIdx} | zoom=${info.apertureZoom} | lit=[${info.magicSquareLitBodies.join(",")}] | clock="${info.clockText}" | beacons=${(info.autoOffHorizonBeacons?.length || 0) + (info.activeRimBeacon ? 1 : 0)}`
  );
}

async function run() {
  const browser = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: ["--use-gl=angle", "--enable-webgl", "--ignore-gpu-blocklist"],
  });

  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];
  const telemetry = [];

  try {
    // =========================================================================
    // DESKTOP 1440x900 @ 2x
    // =========================================================================
    const desktopContext = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 2,
    });
    const page = await desktopContext.newPage();

    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push({ context: "desktop", text: msg.text() });
      }
    });
    page.on("pageerror", (err) => {
      pageErrors.push({ context: "desktop", text: String(err?.stack || err) });
    });
    page.on("response", (res) => {
      if (res.status() >= 400) {
        failedRequests.push({ context: "desktop", status: res.status(), url: res.url() });
      }
    });

    await page.goto(BASE_URL, { waitUntil: "domcontentloaded" });
    await waitForHeavensReady(page);

    // 1. Elena — Intro Astrology Course
    await selectPersonaAndLaunchCourse(page, "elena", "intro_astrology_course");

    // 01: Ch I — Birth Sky + Magic Square + Esoteric Tarot Plate + N/E/S/W horizons
    await jumpToBeat(page, 0, 0, 0);
    await captureShot(page, "01_elena_ch1_basics.png", telemetry);

    // 02: Ch II — Your Sky / Daily Transit (Step 2 Beat 1: Jan 9, 2027 Fast Moon crosses Elena's Aquarius Moon)
    await jumpToBeat(page, 1, 1, 1);
    await captureShot(page, "02_elena_ch2_yoursky.png", telemetry);

    // 03: Ch III Step 3 Beat 1 — 90° Square live sky jump with Brass Compass
    await jumpToBeat(page, 2, 2, 1);
    await captureShot(page, "03_elena_ch3_square_compass.png", telemetry);

    // 04: Ch III Step 5 Beat 1 — 180° Opposition Oct 21/22 Jupiter in Virgo & Natal Venus in Pisces
    await jumpToBeat(page, 2, 4, 1);
    await captureShot(page, "04_elena_ch3_opp_rimbeacons.png", telemetry);

    // 05: Ch IV Step 1 Beat 1 — Retrograde S-Loop visibly enlarged & animated
    await jumpToBeat(page, 3, 0, 1);
    await captureShot(page, "05_elena_ch4_retrograde_loop.png", telemetry);

    // 06: Ch IV Step 2 Beat 0 — Station Direct visibly distinct from Step 1
    await jumpToBeat(page, 3, 1, 0);
    await captureShot(page, "06_elena_ch4_station_direct.png", telemetry);

    // 07: Ch V Step 2 Beat 0 — Precession drift 150 BCE -> 2026 CE
    await jumpToBeat(page, 4, 1, 0);
    await captureShot(page, "07_elena_ch5_precession_drift.png", telemetry);

    // 08: Ch VI Step 1 Beat 0 — Water Element (4 Water cells lit including MC in Cancer)
    await jumpToBeat(page, 5, 0, 0);
    await captureShot(page, "08_elena_ch6_elements_water.png", telemetry);

    // 09: Ch VI Step 1 Beat 1 — Earth Element (3 Earth cells lit including Neptune in Capricorn)
    await jumpToBeat(page, 5, 0, 1);
    await captureShot(page, "09_elena_ch6_elements_earth.png", telemetry);

    // 10: Ch VII — App Tour / Rim Beacon (L6 S1 B1 tracks below-horizon Mars rim beacon)
    await jumpToBeat(page, 6, 1, 1);
    await captureShot(page, "10_elena_ch7_apptour.png", telemetry);

    // 11: Modular Bite-Size Episode `cusp_explainer` on Elena
    await page.evaluate(() => {
      window.__heavensStoryEngine.launchEpisode("cusp_explainer");
      window.__heavens.pauseGuidedTour?.();
    });
    await settleFrames(page, 1000);
    await jumpToBeat(page, 0, 0, 0);
    await captureShot(page, "11_elena_cusp_explainer.png", telemetry);

    // 12: Full-Screen Guided Mode + "For Me" pronoun mode on Elena
    await page.evaluate(() => {
      window.__heavensStoryEngine.launchEpisode("intro_astrology_course");
      window.__heavens.pauseGuidedTour?.();
      const forMeBtn =
        document.querySelector('#guided-wing-reading-for [data-reading-for="self"]') ||
        document.querySelector('[data-reading-for="self"]');
      if (forMeBtn) forMeBtn.click();
      const fsBtn = document.getElementById("btn-guided-fullscreen");
      if (fsBtn && fsBtn.getAttribute("aria-pressed") !== "true") fsBtn.click();
    });
    await settleFrames(page, 900);
    await jumpToBeat(page, 2, 2, 1);
    await captureShot(page, "12_elena_fullscreen_forme.png", telemetry);

    // Exit Full-Screen & switch back to By Name ("other") before ARCHIVAL_SUN
    await page.evaluate(() => {
      const fsBtn = document.getElementById("btn-guided-fullscreen");
      if (fsBtn && fsBtn.getAttribute("aria-pressed") === "true") fsBtn.click();
      const otherBtn =
        document.querySelector('#guided-wing-reading-for [data-reading-for="other"]') ||
        document.querySelector('[data-reading-for="other"]');
      if (otherBtn) otherBtn.click();
    });
    await settleFrames(page, 600);

    // 13: ARCHIVAL_SUN Light Paper parity (on Elena Ch III Step 3 Beat 1 so Tarot Plate, Magic Square, Clock, Collar, Brass Compass all show!)
    await page.evaluate(() => {
      window.__heavens.setPreset("ARCHIVAL_SUN", true);
    });
    await settleFrames(page, 700);
    await jumpToBeat(page, 2, 2, 1);
    await captureShot(page, "13_elena_archival_sun.png", telemetry);

    // Restore default dark preset (MIDNIGHT / OBSIDIAN) for Kenji & Rowan
    await page.evaluate(() => {
      window.__heavens.setPreset("MIDNIGHT", true);
    });
    await settleFrames(page, 500);

    // 15: Kenji Noon Chart (honest NOON on both Rising & MC in Magic Square!)
    await selectPersonaAndLaunchCourse(page, "kenji", "intro_astrology_course");
    await jumpToBeat(page, 0, 0, 0);
    await captureShot(page, "15_kenji_noon_chart.png", telemetry);

    // 16: Rowan Elements (Ch VI Step 1 Beat 0 — cross-chart generalization!)
    await selectPersonaAndLaunchCourse(page, "rowan", "intro_astrology_course");
    await jumpToBeat(page, 5, 0, 0);
    await captureShot(page, "16_rowan_elements.png", telemetry);

    await desktopContext.close();

    // =========================================================================
    // MOBILE 390x844 @ 2x
    // =========================================================================
    const mobileContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    });
    const mobilePage = await mobileContext.newPage();

    mobilePage.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push({ context: "mobile", text: msg.text() });
      }
    });
    mobilePage.on("pageerror", (err) => {
      pageErrors.push({ context: "mobile", text: String(err?.stack || err) });
    });
    mobilePage.on("response", (res) => {
      if (res.status() >= 400) {
        failedRequests.push({ context: "mobile", status: res.status(), url: res.url() });
      }
    });

    await mobilePage.goto(BASE_URL, { waitUntil: "domcontentloaded" });
    await waitForHeavensReady(mobilePage);

    await selectPersonaAndLaunchCourse(mobilePage, "elena", "intro_astrology_course");
    await jumpToBeat(mobilePage, 0, 0, 0);
    await captureShot(mobilePage, "14_elena_mobile_390.png", telemetry);

    await mobileContext.close();

    const summary = {
      capturedAt: new Date().toISOString(),
      shotCount: telemetry.length,
      consoleErrorCount: consoleErrors.length,
      pageErrorCount: pageErrors.length,
      failedRequestCount: failedRequests.length,
      consoleErrors,
      pageErrors,
      failedRequests,
      telemetry,
    };

    fs.writeFileSync(
      path.join(SHOTS_DIR, "capture_telemetry.json"),
      JSON.stringify(summary, null, 2)
    );
    console.log(
      `\nDONE! Captured ${telemetry.length} PNGs. consoleErrors=${consoleErrors.length}, pageErrors=${pageErrors.length}`
    );
    if (consoleErrors.length || pageErrors.length || failedRequests.length) {
      console.error("ERRORS DETECTED:", JSON.stringify({ consoleErrors, pageErrors, failedRequests }, null, 2));
    }
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error("FATAL:", err);
  process.exit(1);
});
