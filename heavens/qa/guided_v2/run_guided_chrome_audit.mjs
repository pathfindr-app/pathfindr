/**
 * Automated Multi-Chapter Real Chrome Guided Instrument Audit & Screenshot Capture
 * Runs against http://127.0.0.1:8791/heavens/ on Elena's chart across Ch I–VI,
 * Full-Screen Guided Mode, "For Me" mode, ARCHIVAL_SUN light paper, and Mobile 390×844.
 */

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("/opt/homebrew/lib/node_modules/playwright");

const OUT_DIR = "/Users/bradleyarakaki/Desktop/Pathfindr/heavens/qa/guided_v2";
const BASE_URL = "http://127.0.0.1:8791/heavens/?skipIntro=1&play=0&onboarding=0";

async function wait(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function run() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const browser = await chromium.launch({
    headless: true,
    channel: "chrome",
    args: ["--use-gl=angle", "--use-angle=metal", "--enable-webgl", "--ignore-gpu-blocklist"],
  }).catch(() =>
    chromium.launch({
      headless: true,
      args: ["--use-gl=angle", "--enable-webgl", "--ignore-gpu-blocklist"],
    })
  );

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const page = await context.newPage();

  const consoleErrors = [];
  const pageErrors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(String(err)));

  await page.goto(BASE_URL, { waitUntil: "networkidle", timeout: 30000 });
  await wait(1600);

  // Dismiss privacy/consent modal if present
  await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll("button")).find((b) =>
      /essential only|accept all/i.test(b.textContent || "")
    );
    if (btn) btn.click();
  });
  await wait(450);

  // Enter Guided Tour via Elena showcase persona!
  const enterInfo = await page.evaluate(async () => {
    // Open Guided Tour first (via Tarot guide button or top/fs guide button or debug hook)
    const guideBtn = document.getElementById("btn-fs-guide")
      || document.getElementById("btn-top-guide")
      || document.getElementById("btn-tarot-guide")
      || document.querySelector("[data-open-guided-tour]");
    if (guideBtn) guideBtn.click();
    await new Promise((r) => setTimeout(r, 700));

    // Open Personalize drawer & click Elena showcase button
    const persBtn = document.getElementById("btn-guided-personalize");
    if (persBtn) persBtn.click();
    await new Promise((r) => setTimeout(r, 300));
    const elenaBtn = document.querySelector('[data-guided-showcase="elena"]');
    if (elenaBtn) elenaBtn.click();
    await new Promise((r) => setTimeout(r, 900));

    // Mute voice & pause auto-advance so we can deterministically inspect every chapter & beat!
    const playBtn = document.getElementById("btn-guided-play");
    if (playBtn && playBtn.getAttribute("aria-pressed") === "true") playBtn.click();

    const tabs = Array.from(document.querySelectorAll("#guided-tour-lessons button")).map((b, i) => ({
      i,
      text: b.textContent.trim(),
    }));
    return {
      isGuided: document.body.classList.contains("is-guided-tour"),
      tabs,
    };
  });

  const report = {
    enterInfo,
    captures: {},
    consoleErrors,
    pageErrors,
  };

  async function jumpTo(lessonIdx, stepIdx, scrubVal = 650) {
    return page.evaluate(async ({ lessonIdx, stepIdx, scrubVal }) => {
      const lessonBtns = Array.from(document.querySelectorAll("#guided-tour-lessons button"));
      if (lessonBtns[lessonIdx]) lessonBtns[lessonIdx].click();
      await new Promise((r) => setTimeout(r, 350));

      const dotBtns = Array.from(document.querySelectorAll("#guided-step-dots button"));
      if (dotBtns[stepIdx]) dotBtns[stepIdx].click();
      await new Promise((r) => setTimeout(r, 350));

      // Pause cleanly before scrubbing
      const playBtn = document.getElementById("btn-guided-play");
      if (playBtn && playBtn.getAttribute("aria-pressed") === "true") playBtn.click();
      await new Promise((r) => setTimeout(r, 150));

      const scrubber = document.getElementById("guided-scrubber");
      if (scrubber) {
        scrubber.value = String(scrubVal);
        scrubber.dispatchEvent(new Event("input", { bubbles: true }));
        scrubber.dispatchEvent(new Event("change", { bubbles: true }));
      }
      await new Promise((r) => setTimeout(r, 650));

      const cp = window.__heavensDebug?.getGuidedCheckpointState?.() || null;
      const collar = document.getElementById("guided-collar-portal");
      const collarRect = collar ? collar.getBoundingClientRect() : null;
      const leftWing = document.querySelector(".guided-tour-caption-stage")?.getBoundingClientRect() || null;
      const rightWing = document.getElementById("guided-right-wing")?.getBoundingClientRect() || null;
      const collarSvg = document.querySelector("#guided-collar-host svg")?.outerHTML || "";
      const caption = document.getElementById("guided-caption-text")?.textContent?.trim() || "";
      const title = document.getElementById("guided-caption-title")?.textContent?.trim() || "";
      const geom = document.getElementById("guided-geometry-readout")?.textContent?.replace(/\s+/g, " ").trim() || "";

      return {
        title,
        caption: caption.slice(0, 180),
        geom,
        cp,
        collarRect: collarRect ? {
          left: Math.round(collarRect.left),
          top: Math.round(collarRect.top),
          right: Math.round(collarRect.right),
          bottom: Math.round(collarRect.bottom),
          w: Math.round(collarRect.width),
          h: Math.round(collarRect.height),
        } : null,
        leftWingRight: leftWing ? Math.round(leftWing.right) : null,
        rightWingLeft: rightWing ? Math.round(rightWing.left) : null,
        hasOpaqueCalloutRect: /class="guided-sky-callouts"[\s\S]*?<rect[^>]*fill-opacity="0\.8/.test(collarSvg),
        hasOffHorizonSvgGroup: collarSvg.includes("guided-offhorizon-beacons"),
        hasAspectVernier: collarSvg.includes("av-lbl"),
        collarModeLabel: collarSvg.match(/aria-label="([^"]+)"/)?.[1] || "",
      };
    }, { lessonIdx, stepIdx, scrubVal });
  }

  // 1. Ch III Step 3 Beat 1: 90° Square (Dec 7, 2027)
  report.captures.ch3_square_dec7 = await jumpTo(2, 2, 650);
  await page.screenshot({ path: path.join(OUT_DIR, "01_ch3_square_dec7.png") });

  // 2. Ch III Step 5 Beat 1: 180° Opposition (Oct 22, 2027 — Live Jupiter in Virgo)
  report.captures.ch3_opp_oct22 = await jumpTo(2, 4, 650);
  await page.screenshot({ path: path.join(OUT_DIR, "02_ch3_opp_oct22.png") });

  // 3. Ch IV Step 1 Beat 1: Retrograde Decoded (Dec 19, 2026 — Jupiter Rx in Leo) + motion check!
  report.captures.ch4_retrograde_dec19 = await jumpTo(3, 0, 700);
  // Press play briefly to confirm real animated S-loop progress delta!
  const rxMotion = await page.evaluate(async () => {
    const playBtn = document.getElementById("btn-guided-play");
    if (playBtn && playBtn.getAttribute("aria-pressed") !== "true") playBtn.click();
    await new Promise((r) => setTimeout(r, 950));
    const mid = window.__heavensDebug?.getGuidedCheckpointState?.();
    if (playBtn && playBtn.getAttribute("aria-pressed") === "true") playBtn.click();
    return { demoModeAfterPlay: mid?.demoMode, clockAfterPlay: mid?.clockText };
  });
  report.captures.ch4_retrograde_dec19.rxMotion = rxMotion;
  await page.screenshot({ path: path.join(OUT_DIR, "03_ch4_retrograde_dec19.png") });

  // 4. Ch IV Step 2 Beat 0: Station Direct
  report.captures.ch4_station_dir = await jumpTo(3, 1, 250);
  await page.screenshot({ path: path.join(OUT_DIR, "04_ch4_station_dir.png") });

  // 5. Ch V Step 2 Beat 0: Precession 150 BCE -> 2026 CE (sample two timestamps!)
  const precEarly = await jumpTo(4, 1, 220);
  const precLate = await jumpTo(4, 1, 520);
  report.captures.ch5_precession_drift = {
    earlyClock: precEarly.cp?.clockText,
    lateClock: precLate.cp?.clockText,
    ...precLate,
  };
  await page.screenshot({ path: path.join(OUT_DIR, "05_ch5_precession_drift.png") });

  // 6. Ch VI Step 1 Beat 0 (Water) & Beat 1 (Earth)
  report.captures.ch6_elements_water = await jumpTo(5, 0, 200);
  await page.screenshot({ path: path.join(OUT_DIR, "06_ch6_elements_water.png") });

  report.captures.ch6_elements_earth = await jumpTo(5, 0, 760);
  await page.screenshot({ path: path.join(OUT_DIR, "07_ch6_elements_earth.png") });

  // 7. Full-Screen Guided Mode + "For Me" (self) Pronoun Switch!
  const fsAndSelf = await page.evaluate(async () => {
    const selfBtn = document.querySelector('#guided-wing-reading-for [data-reading-for="self"]');
    if (selfBtn) selfBtn.click();
    await new Promise((r) => setTimeout(r, 500));
    const capAfterSelf = document.getElementById("guided-caption-text")?.textContent?.trim() || "";
    const fsBtn = document.getElementById("btn-guided-fullscreen");
    if (fsBtn) fsBtn.click();
    await new Promise((r) => setTimeout(r, 450));
    const cp = window.__heavensDebug?.getGuidedCheckpointState?.();
    return {
      isGuidedFullscreen: document.body.classList.contains("is-guided-fullscreen"),
      readingFor: cp?.readingFor,
      hasElenasPossessive: /Elena[’']s/i.test(capAfterSelf),
      capAfterSelf: capAfterSelf.slice(0, 180),
    };
  });
  report.captures.fullscreen_and_forme = fsAndSelf;
  await page.screenshot({ path: path.join(OUT_DIR, "08_guided_fullscreen_forme.png") });

  // Exit Full-Screen Guided Mode, switch to ARCHIVAL_SUN to verify Light Paper theme parity!
  await page.evaluate(async () => {
    const fsBtn = document.getElementById("btn-guided-fullscreen");
    if (fsBtn && document.body.classList.contains("is-guided-fullscreen")) fsBtn.click();
    const sunBtn = document.querySelector('[data-fs-preset="ARCHIVAL_SUN"], [data-preset="ARCHIVAL_SUN"]');
    if (sunBtn) sunBtn.click();
    await new Promise((r) => setTimeout(r, 550));
  });
  report.captures.archival_sun = await jumpTo(2, 2, 650);
  await page.screenshot({ path: path.join(OUT_DIR, "09_archival_sun_guided.png") });

  // 8. Mobile 390×844 check (back to dark ASA_SMITH_1850)
  await page.evaluate(async () => {
    const archBtn = document.querySelector('[data-fs-preset="ASA_SMITH_1850"], [data-preset="ASA_SMITH_1850"]');
    if (archBtn) archBtn.click();
    await new Promise((r) => setTimeout(r, 300));
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await wait(600);
  report.captures.mobile_390 = await jumpTo(2, 2, 650);
  await page.screenshot({ path: path.join(OUT_DIR, "10_mobile_390_guided.png") });

  await browser.close();

  fs.writeFileSync(path.join(OUT_DIR, "audit_report.json"), JSON.stringify(report, null, 2));
  console.log("CAPTURED 10 REAL CHROME SCREENSHOTS + TELEMETRY:");
  console.log("  consoleErrors:", consoleErrors.length, "pageErrors:", pageErrors.length);
  for (const [k, v] of Object.entries(report.captures)) {
    console.log(`  [${k}]`, JSON.stringify({
      title: v.title,
      demoMode: v.cp?.demoMode,
      drawLiveCompass: v.cp?.drawLiveCompass,
      apertureZoom: v.cp?.apertureZoom,
      clockText: v.cp?.clockText,
      offHorizon: v.cp?.autoOffHorizonBeacons?.map(b => `${b.glyph}${b.bodyName}`),
      msqLit: v.cp?.magicSquareLitBodies,
      collarRect: v.collarRect,
      leftWingRight: v.leftWingRight,
      rightWingLeft: v.rightWingLeft,
      hasOpaqueCalloutRect: v.hasOpaqueCalloutRect,
      hasOffHorizonSvgGroup: v.hasOffHorizonSvgGroup,
      hasAspectVernier: v.hasAspectVernier,
      earlyClock: v.earlyClock,
      lateClock: v.lateClock,
      isGuidedFullscreen: v.isGuidedFullscreen,
      readingFor: v.readingFor,
      hasElenasPossessive: v.hasElenasPossessive,
    }));
  }
}

run().catch((err) => {
  console.error("AUDIT SCRIPT FAILED:", err);
  process.exit(1);
});
