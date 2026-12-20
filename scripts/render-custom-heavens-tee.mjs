#!/usr/bin/env node
/**
 * Pathfindr Map of the Heavens — Generalized Custom Birth-Sky Tee Renderer
 * =========================================================================
 * Accepts ANY customer birth profile (raw personalization string OR structured JSON) +
 * Comfort Colors 1717 garment colorway (`ink: dark | light`) + pluggable template ID (`v6`),
 * computes the live birth chart via `computeBirthChart`, captures the buyer's exact live
 * WebGL sky disc (constellation figure art OFF, all 5-tier stars & constellation names ON),
 * renders their unique Sun-sign 4x4 Arcane Magic Square Front & Borderless Open-Rule
 * EPHEMERIS NATALIS Back, and outputs print-ready 300 DPI RGBA PNGs + QA proof!
 */
import crypto from "node:crypto";
import { execFile } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";

import { computeBirthChart } from "../heavens/src/ephemeris/astrology.js";
import { buildTeeBirthModel } from "./templates/tee/shared.mjs";
import { DEFAULT_TEMPLATE_ID, getTeeTemplate } from "./templates/tee/index.mjs";

const execFileAsync = promisify(execFile);
const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, "..");

const PYTHON_BIN = path.join(ROOT, "output/vintage-relief-blends/_venv/bin/python");
const COMPOSE_V6_PY = path.join(ROOT, "scripts/templates/tee/compose_v6.py");
const PERSONALIZATION_CJS = path.join(ROOT, "prints/server/heavens-personalization.cjs");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".bin": "application/octet-stream",
  ".ttf": "font/ttf",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
};

// Verified Comfort Colors 1717 (Blueprint 706 / Monster Digital US) color palette -> ink polarity
export const GARMENT_COLOR_MAP = Object.freeze({
  black: { id: "black", name: "Black", hex: "#1d1e21", ink: "dark" },
  pepper: { id: "pepper", name: "Pepper", hex: "#403e3c", ink: "dark" },
  midnight: { id: "midnight", name: "Midnight", hex: "#1e2b3f", ink: "dark" },
  "true-navy": { id: "true-navy", name: "True Navy", hex: "#1e2b3f", ink: "dark" },
  navy: { id: "true-navy", name: "True Navy", hex: "#1e2b3f", ink: "dark" },
  "blue-spruce": { id: "blue-spruce", name: "Blue Spruce", hex: "#35514c", ink: "dark" },
  denim: { id: "denim", name: "Denim", hex: "#435667", ink: "dark" },
  hemp: { id: "hemp", name: "Hemp", hex: "#45503d", ink: "dark" },
  espresso: { id: "espresso", name: "Espresso", hex: "#4a352e", ink: "dark" },
  berry: { id: "berry", name: "Berry", hex: "#7b415c", ink: "dark" },
  crimson: { id: "crimson", name: "Crimson", hex: "#852739", ink: "dark" },
  terracotta: { id: "terracotta", name: "Terracotta", hex: "#a6553b", ink: "dark" },
  charcoal: { id: "charcoal", name: "Charcoal", hex: "#2d3036", ink: "dark" },
  white: { id: "white", name: "White", hex: "#f5f4f0", ink: "light" },
  blossom: { id: "blossom", name: "Blossom", hex: "#e7bec8", ink: "light" },
  ivory: { id: "ivory", name: "Ivory", hex: "#efe5d3", ink: "light" },
  "off-white": { id: "off-white", name: "Off-White", hex: "#f0eadc", ink: "light" },
  chambray: { id: "chambray", name: "Chambray", hex: "#b7cde0", ink: "light" },
  butter: { id: "butter", name: "Butter", hex: "#f0dda7", ink: "light" },
  "chalky-mint": { id: "chalky-mint", name: "Chalky Mint", hex: "#a8ccc4", ink: "light" },
});

export function resolveGarmentTheme(colorInput = "black", explicitInk = null) {
  const key = String(colorInput || "black")
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, "-");
  const entry = GARMENT_COLOR_MAP[key] || GARMENT_COLOR_MAP.black;
  const ink = explicitInk === "dark" || explicitInk === "light" ? explicitInk : entry.ink;
  return { ...entry, ink };
}

function loadPlaywrightChromium() {
  const candidates = [
    "playwright",
    "/Users/bradleyarakaki/.codex/skills/develop-web-game/node_modules/playwright",
  ];
  for (const modPath of candidates) {
    try {
      const pw = require(modPath);
      if (pw?.chromium) return pw.chromium;
    } catch {
      // Try next
    }
  }
  throw new Error("Playwright chromium could not be located.");
}

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        const reqUrl = new URL(req.url || "/", "http://127.0.0.1");
        let relPath = decodeURIComponent(reqUrl.pathname);
        if (relPath.endsWith("/")) relPath += "index.html";
        const filePath = path.resolve(rootDir, "." + relPath);
        if (!filePath.startsWith(rootDir + path.sep) && filePath !== rootDir) {
          res.writeHead(403);
          res.end("Forbidden");
          return;
        }
        if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
          res.writeHead(404);
          res.end("Not Found");
          return;
        }
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
        fs.createReadStream(filePath).pipe(res);
      } catch (err) {
        res.writeHead(500);
        res.end(String(err));
      }
    });
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, port: addr.port, origin: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function rasterizeHtmlToPng(browser, htmlStr, width, height, outPath) {
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: 1,
  });
  try {
    await page.setContent(htmlStr, { waitUntil: "networkidle" });
    await page.evaluate(async () => {
      if (document.fonts?.ready) await document.fonts.ready;
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    });
    await page.screenshot({
      path: outPath,
      omitBackground: true,
      type: "png",
    });
  } finally {
    await page.close();
  }
}

async function captureLiveWebglSky(browser, origin, parsedProfile, captureSpec, outPath) {
  const page = await browser.newPage({
    viewport: { width: 1400, height: 1600 },
    deviceScaleFactor: 1,
  });
  try {
    const url = `${origin}/heavens/?clean=1&play=0&mode=birth&preset=${encodeURIComponent(captureSpec.preset)}`;
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });

    await page.waitForFunction(
      () =>
        Boolean(
          window.__heavens &&
            window.__heavens.engine &&
            window.__heavens.fontStatus?.loaded !== false
        ),
      { timeout: 25000 }
    );

    const dataUrl = await page.evaluate(
      async ({ profile, spec }) => {
        const h = window.__heavens;
        const eng = h.engine;
        h.setMode("birth");
        h.setPreset(spec.preset, true);
        h.applyBirthProfileUpdate(
          {
            label: profile.label,
            locationName: profile.locationName,
            titleLocation: profile.titleLocation,
            latDeg: profile.latDeg,
            lonDeg: profile.lonDeg,
            dateStr: profile.dateStr,
            timeStr: profile.timeStr,
            ianaTz: profile.ianaTz || null,
            tzOffsetStr: profile.tzOffsetStr,
            tzLabel: profile.tzLabel,
          },
          { fromServer: true }
        );

        if (spec.hideConstellationFigureArt && eng.layers?.constellations?.mesh?.parent) {
          eng.layers.constellations.mesh.parent.visible = false;
        }
        eng.snapLabelMotion?.();
        await new Promise((r) => setTimeout(r, 420));
        eng.snapLabelMotion?.();

        const urlOut = eng.capturePosterDataUrl({
          width: spec.width,
          height: spec.height,
          showPlanets: spec.showPlanets,
          showNatal: spec.showNatal,
        });
        eng.stop?.();
        return urlOut;
      },
      { profile: parsedProfile, spec: captureSpec }
    );

    if (!dataUrl || !dataUrl.startsWith("data:image/png;base64,")) {
      throw new Error("Live WebGL heavens capture failed to return a valid PNG data URL.");
    }
    const b64 = dataUrl.slice("data:image/png;base64,".length);
    fs.writeFileSync(outPath, Buffer.from(b64, "base64"));
  } finally {
    await page.close();
  }
}

function resolveChromeLaunchOptions(chromium) {
  const candidates = [
    process.env.CHROME_EXECUTABLE_PATH,
    (() => {
      try {
        return chromium.executablePath();
      } catch {
        return null;
      }
    })(),
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
  ].filter(Boolean);

  for (const exe of candidates) {
    if (fs.existsSync(exe)) {
      return { executablePath: exe };
    }
  }
  return { channel: "chrome" };
}

/**
 * Reusable render session (holds 1 static HTTP server + 1 Chromium instance for batch speed).
 */
export async function createTeeRenderSession() {
  const chromium = loadPlaywrightChromium();
  const { server, port, origin } = await startStaticServer(ROOT);
  const launchTarget = resolveChromeLaunchOptions(chromium);
  const browser = await chromium.launch({
    ...launchTarget,
    headless: true,
    args: ["--use-angle=metal", "--enable-webgl", "--ignore-gpu-blocklist"],
  });

  async function renderOrder(options = {}) {
    const t0 = Date.now();
    const {
      personalization,
      parsedProfile: preParsed,
      color = "black",
      ink = null,
      templateId = DEFAULT_TEMPLATE_ID,
      outDir,
      orderId = "custom-preview",
      keepIntermediates = false,
      includeOffPlatformUrls = true,
      stripBrandUrl = false,
      channel = "pathfindr_web",
    } = options;
    const enforceZeroUrls = Boolean(stripBrandUrl || includeOffPlatformUrls === false || channel === "tiktok_shop");

    if (!outDir) {
      throw new Error("renderCustomHeavensTee requires an explicit `outDir`.");
    }

    let parsedProfile = preParsed;
    if (!parsedProfile) {
      const persMod = require(PERSONALIZATION_CJS);
      parsedProfile = await persMod.parseBuyerPersonalization(personalization);
    }
    if (!parsedProfile?.ok) {
      return {
        ok: false,
        needsClarification: Boolean(parsedProfile?.needsClarification),
        error: parsedProfile || { code: "INVALID_PERSONALIZATION", message: "Personalization failed." },
      };
    }

    const garment = resolveGarmentTheme(color, ink);
    const tpl = getTeeTemplate(templateId);

    const chart = computeBirthChart({
      label: parsedProfile.label,
      locationName: parsedProfile.locationName,
      titleLocation: parsedProfile.titleLocation,
      latDeg: parsedProfile.latDeg,
      lonDeg: parsedProfile.lonDeg,
      dateStr: parsedProfile.dateStr,
      timeStr: parsedProfile.timeStr,
      tzOffsetStr: parsedProfile.tzOffsetStr,
      tzLabel: parsedProfile.tzLabel,
    });
    const model = buildTeeBirthModel(parsedProfile, chart);

    fs.mkdirSync(outDir, { recursive: true });
    const tmpDir = keepIntermediates
      ? outDir
      : fs.mkdtempSync(path.join(os.tmpdir(), "pathfindr-tee-"));

    try {
      const fontBaseUrl = `${origin}/heavens/assets/fonts`;
      const tplOpts = {
        fontBaseUrl,
        includeOffPlatformUrls: !enforceZeroUrls,
        stripBrandUrl: enforceZeroUrls,
        channel,
      };
      const sanitizeHtmlUrls = (html) =>
        enforceZeroUrls
          ? String(html || "")
              .replace(/\b(?:https?:\/\/)?(?:www\.)?pathfindr\.world(?:\/\S*)?/gi, "")
              .replace(/https?:\/\/(?!127\.0\.0\.1)[^\s"'<>]+/gi, "")
          : html;
      const frontHtml = sanitizeHtmlUrls(tpl.buildFrontHtml(model, garment.ink, tplOpts));
      const archHtml = sanitizeHtmlUrls(tpl.buildBackArchHtml(model, garment.ink, tplOpts));
      const ephemerisHtml = sanitizeHtmlUrls(tpl.buildBackEphemerisHtml(model, garment.ink, tplOpts));
      const captureSpec = tpl.getWebGlCaptureSpec(garment.ink);

      const rawSkyPath = path.join(tmpDir, "raw_sky.png");
      const frontRawPath = path.join(tmpDir, "front_raw.png");
      const archRawPath = path.join(tmpDir, "arch_raw.png");
      const ephemerisRawPath = path.join(tmpDir, "ephemeris_raw.png");

      // Render WebGL sky + 3 vector typography layers cleanly
      await captureLiveWebglSky(browser, origin, parsedProfile, captureSpec, rawSkyPath);
      await Promise.all([
        rasterizeHtmlToPng(
          browser,
          frontHtml,
          tpl.compositionSpec.frontCanvasW,
          tpl.compositionSpec.frontCanvasH,
          frontRawPath
        ),
        rasterizeHtmlToPng(browser, archHtml, 2600, 2600, archRawPath),
        rasterizeHtmlToPng(browser, ephemerisHtml, 2600, 670, ephemerisRawPath),
      ]);

      const chartSummary = model.timeKnown
        ? `Sun ${chart.sunSign.name} ${chart.sunSign.degFormatted} · Moon ${chart.moonSign.name} ${chart.moonSign.degFormatted} · Rising ${chart.risingSign.name} ${chart.risingSign.degFormatted}`
        : `Sun ${chart.sunSign.name} ${chart.sunSign.degFormatted} · Moon ${chart.moonSign.name} ${chart.moonSign.degFormatted} · Solar Noon`;

      const { stdout } = await execFileAsync(PYTHON_BIN, [
        COMPOSE_V6_PY,
        "--raw-sky",
        rawSkyPath,
        "--front-raw",
        frontRawPath,
        "--arch-raw",
        archRawPath,
        "--ephemeris-raw",
        ephemerisRawPath,
        "--ink",
        garment.ink,
        "--garment-hex",
        garment.hex,
        "--out-dir",
        outDir,
        "--meta-json",
        JSON.stringify({
          orderId,
          templateId: tpl.id,
          colorName: garment.name,
          dateStr: parsedProfile.dateStr,
          timeLabel: model.timeKnown ? `${parsedProfile.timeStr.slice(0, 5)} ${parsedProfile.tzLabel}` : "Solar Noon",
          locationLabel: parsedProfile.label,
          chartSummary,
          channel,
          includeOffPlatformUrls: !enforceZeroUrls,
          stripBrandUrl: enforceZeroUrls,
        }),
        "--spec-json",
        JSON.stringify(tpl.compositionSpec),
      ]);

      const composed = JSON.parse(stdout.trim());

      // Hard DTG transparency checks (corners must be 100% transparent!)
      for (const key of ["frontDtg", "backDtg", "frontPrintify", "backPrintify"]) {
        if (composed[key].cornerAlphaMax !== 0) {
          throw new Error(
            `DTG transparency violation in ${key}: cornerAlphaMax=${composed[key].cornerAlphaMax}`
          );
        }
      }

      const manifest = {
        ok: true,
        orderId,
        templateId: tpl.id,
        templateVersion: tpl.version,
        durationMs: Date.now() - t0,
        garment,
        channel,
        tiktokCompliant: enforceZeroUrls,
        includeOffPlatformUrls: !enforceZeroUrls,
        parsedProfile,
        birthChart: {
          sunSign: chart.sunSign.name,
          sunDeg: chart.sunSign.degFormatted,
          moonSign: chart.moonSign.name,
          moonDeg: chart.moonSign.degFormatted,
          risingSign: model.timeKnown ? chart.risingSign.name : null,
          risingDeg: model.timeKnown ? chart.risingSign.degFormatted : null,
          mcSign: model.timeKnown ? chart.mcSign.name : null,
          mcDeg: model.timeKnown ? chart.mcSign.degFormatted : null,
          retrogradeAtBirth: chart.retrogradeAtBirth,
          elementTally: model.elementTally,
          timeKnown: model.timeKnown,
          summaryText: chartSummary,
        },
        files: composed,
        generatedAt: new Date().toISOString(),
      };
      fs.writeFileSync(path.join(outDir, "manifest.json"), JSON.stringify(manifest, null, 2));
      return manifest;
    } finally {
      if (!keepIntermediates) {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }
    }
  }

  async function close() {
    await browser.close().catch(() => {});
    server.closeAllConnections?.();
    await new Promise((r) => server.close(r));
  }

  return { renderOrder, close, port };
}

/**
 * Single-call convenience API for rendering one custom birth-sky tee end-to-end.
 */
export async function renderCustomHeavensTee(options = {}) {
  const session = await createTeeRenderSession();
  try {
    return await session.renderOrder(options);
  } finally {
    await session.close();
  }
}

function parseCliArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "-h" || a === "--help") {
      args.help = "true";
      continue;
    }
    if (!a.startsWith("--")) continue;
    const key = a.slice(2);
    const val = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : "true";
    args[key] = val;
  }
  return args;
}

function printUsage() {
  console.log(`Usage: node scripts/render-custom-heavens-tee.mjs [options]

Options:
  --input "<note>"         Raw buyer personalization string (e.g. "June 20 1991, 8:30am, Winchester VA")
  --date YYYY-MM-DD        Birth date (used if --input and --json omitted)
  --time HH:MM             Birth time, or omit / pass --time-known false for Solar Noon
  --location "<city>"      Birth city / state / country
  --json '<object>'        JSON birth profile payload
  --color <colorway>       Comfort Colors 1717 colorway (black, blossom, blue_spruce, ivory, pepper, ...)
  --ink <dark|light>       Override ink theme (default inferred from colorway)
  --template <id>          Pluggable tee template ID (default: ${DEFAULT_TEMPLATE_ID})
  --order-id <id>          Order key for manifest metadata
  --out-dir <path>         Output directory for 300 DPI PNGs + qa_proof.png
  --keep-intermediates     Keep intermediate HTML/Sky captures in _tmp/
  -h, --help               Show this help text`);
}

if (path.resolve(process.argv[1] || "") === fileURLToPath(import.meta.url)) {
  const args = parseCliArgs(process.argv.slice(2));
  if (args.help === "true") {
    printUsage();
    process.exit(0);
  }
  const personalization = args.json
    ? JSON.parse(args.json)
    : args.input
      ? args.input
      : {
          birthDate: args.date || "1991-06-20",
          birthTime: args.time !== undefined ? args.time : "08:30",
          birthLocation: args.location || "Winchester, VA",
          ...(args["time-known"] === "false" ? { timeKnown: false } : {}),
        };
  const outDir = path.resolve(
    args["out-dir"] || path.join(ROOT, "output/custom-tees", args["order-id"] || `run-${Date.now()}`)
  );
  renderCustomHeavensTee({
    personalization,
    color: args.color || "black",
    ink: args.ink || null,
    templateId: args.template || DEFAULT_TEMPLATE_ID,
    outDir,
    orderId: args["order-id"] || "cli-order",
    keepIntermediates: args["keep-intermediates"] === "true",
  })
    .then((res) => {
      console.log(JSON.stringify(res, null, 2));
      if (!res.ok) process.exit(2);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
