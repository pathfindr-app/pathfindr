#!/usr/bin/env node
'use strict';

const fs = require('fs');
const http = require('http');
const path = require('path');
const { spawn, execFileSync } = require('child_process');

let playwright;
try {
  playwright = require('playwright');
} catch {
  playwright = require('/opt/homebrew/lib/node_modules/playwright');
}

const ROOT = path.resolve(__dirname, '..');
const CHALLENGES_PATH = path.join(ROOT, 'data', 'challenges.json');
const OUT_ROOT = path.join(ROOT, 'reddit-packets');
const FFMPEG = fs.existsSync('/opt/homebrew/bin/ffmpeg') ? '/opt/homebrew/bin/ffmpeg' : 'ffmpeg';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.gz': 'application/gzip',
};

function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlObj = new URL(req.url, 'http://127.0.0.1');
      let reqPath = decodeURIComponent(urlObj.pathname);
      if (reqPath === '/' || reqPath === '/game' || reqPath === '/game/') {
        reqPath = '/index.html';
      }
      const filePath = path.join(ROOT, reqPath.replace(/^\/+/, ''));
      if (!filePath.startsWith(ROOT) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, origin: `http://127.0.0.1:${port}` });
    });
  });
}

function buildPostMarkdown(challenge, meta) {
  const shortUrl = `https://www.pathfindr.world/game?c=${challenge.slug}`;
  const subs = (challenge.subreddits || []).join(', ');
  const beatStr = meta.beatMeters >= 1000
    ? `${(meta.beatMeters / 1000).toFixed(2)} km`
    : `${meta.beatMeters} m`;
  const routeNote = challenge.humanRouteNote || 'my usual instinct route';

  return `# Reddit Manual Post Packet (v2 · 60fps) — ${challenge.cityName} (${challenge.routeLabel})

**Video file:** \`reddit-packets/${challenge.slug}/clip.mp4\` (1080×1350 4:5 · **60 fps** H.264 MP4 · 13.0s · human trace → A\\* wavefront → cliffhanger)  
**Interactive challenge link:** ${shortUrl}  
**Suggested subreddits:** ${subs}  
**Route stats:** Human trace \`${meta.humanKm.toFixed(2)} km\` (${routeNote}) · **A\\* beat it by \`${beatStr}\`** (explored ${meta.exploredCount.toLocaleString()} intersections)

---

## Title Options (Scenic vs. Direct — local, conversational, zero promo tone)

1. \`Walking ${challenge.startLabel} to ${challenge.endLabel}: do you take the scenic way (${routeNote}) or the direct route? Turns out the direct way is ${beatStr} shorter.\`
2. \`${challenge.cityName} walk check: ${challenge.startLabel} → ${challenge.endLabel}. My usual walk is ${meta.humanKm.toFixed(2)} km — the most direct street path saves ${beatStr}.\`
3. \`Scenic vs. direct in ${challenge.cityName} (${challenge.startLabel} → ${challenge.endLabel}) — paused right before showing which streets actually save ${beatStr}. Which way do you go?\`

---

## Organic Comment Reply (only share the link when people ask or if sub rules allow)

> If anyone wants to try beating my ${meta.humanKm.toFixed(2)} km trace on this exact ${challenge.cityName} pair (no login), I pinned it here:  
> ${shortUrl}
>
> Curious how close locals get to A\\* on ${challenge.hookDetail} — drop your % score in the replies.

---

## Manual Posting Checklist (Human-Safe / Anti-Ban)

- [ ] Upload \`clip.mp4\` natively as a Reddit video post (do **not** post a bare link).
- [ ] Let the video itself trigger debate ("Why did you take that street?!") — don't drop the link in the OP if the subreddit restricts self-promo.
- [ ] When someone asks *"what app/site is this?"*, reply naturally with \`${shortUrl}\`.
- [ ] Post from your real account at a normal human cadence (1 city sub every few days, engage genuinely with local route debates).
`;
}

async function renderChallenge(browser, origin, challenge, opts) {
  const { width, height, fps } = opts;
  const outDir = path.join(OUT_ROOT, challenge.slug);
  const qaDir = path.join(outDir, 'qa');
  fs.mkdirSync(qaDir, { recursive: true });

  console.log(`\n[Render v2] Starting ${challenge.slug} (${width}x${height} @ ${fps}fps, 2x supersampled)...`);
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 2,
  });

  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(String(err)));

  // Inject deterministic switchable performance.now() clock before page scripts run
  await page.addInitScript(() => {
    const realNow = performance.now.bind(performance);
    window.__pfClock = { manual: false, now: 0, realNow };
    performance.now = () => (window.__pfClock.manual ? window.__pfClock.now : realNow());
  });

  const url = `${origin}/game?c=${encodeURIComponent(challenge.slug)}&clip=v2&fps=${fps}`;
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });

  await page.waitForFunction(() => Boolean(window.__pathfindrV2 || window.__pathfindrClipError), {
    timeout: 45000,
  });
  const clipErr = await page.evaluate(() => window.__pathfindrClipError || null);
  if (clipErr) {
    await context.close();
    throw new Error(`Clip v2 init error on ${challenge.slug}: ${clipErr}`);
  }

  const info = await page.evaluate(() => ({
    totalFrames: window.__pathfindrV2.totalFrames,
    fps: window.__pathfindrV2.fps,
    meta: window.__pathfindrV2.meta,
  }));

  console.log(
    `[Render v2] ${challenge.slug} locked & ready: human=${info.meta.humanKm}km vs A*=${info.meta.optimalKm}km (beat by ${info.meta.beatMeters}m). Capturing ${info.totalFrames} frames @ ${info.fps}fps...`
  );

  const mp4Path = path.join(outDir, 'clip.mp4');
  const ffmpeg = spawn(
    FFMPEG,
    [
      '-y',
      '-f', 'image2pipe',
      '-vcodec', 'mjpeg',
      '-framerate', String(info.fps),
      '-i', '-',
      '-vf', `scale=${width}:${height}:flags=lanczos`,
      '-c:v', 'libx264',
      '-preset', 'medium',
      '-crf', '18',
      '-pix_fmt', 'yuv420p',
      '-an',
      '-movflags', '+faststart',
      mp4Path,
    ],
    { stdio: ['pipe', 'ignore', 'pipe'] }
  );

  let ffmpegStderr = '';
  ffmpeg.stderr.on('data', (chunk) => { ffmpegStderr += chunk.toString(); });
  const ffmpegDone = new Promise((resolve, reject) => {
    ffmpeg.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg exited ${code}: ${ffmpegStderr.slice(-400)}`));
    });
  });

  const cdp = await context.newCDPSession(page);
  const t0 = Date.now();

  for (let i = 0; i < info.totalFrames; i++) {
    await page.evaluate(
      (idx) =>
        new Promise((resolve) => {
          window.__pathfindrV2.stepFrame(idx);
          requestAnimationFrame(() => resolve());
        }),
      i
    );
    const { data } = await cdp.send('Page.captureScreenshot', {
      format: 'jpeg',
      quality: 94,
    });
    const buf = Buffer.from(data, 'base64');
    if (!ffmpeg.stdin.write(buf)) {
      await new Promise((r) => ffmpeg.stdin.once('drain', r));
    }
    if ((i + 1) % 180 === 0 || i === info.totalFrames - 1) {
      const pct = Math.round(((i + 1) / info.totalFrames) * 100);
      const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
      console.log(`  [${challenge.slug}] ${i + 1}/${info.totalFrames} (${pct}%) in ${elapsed}s`);
    }
  }

  ffmpeg.stdin.end();
  await ffmpegDone;
  await context.close();

  // Extract 4 QA frames: start (0.3s), mid-trace (3.0s), mid-A* wavefront (8.2s), cliffhanger freeze (12.2s)
  const qaFrames = [
    ['frame-start.png', '0.30'],
    ['frame-trace.png', '3.00'],
    ['frame-wavefront.png', '8.20'],
    ['frame-cliffhanger.png', '12.20'],
  ];
  for (const [name, ts] of qaFrames) {
    execFileSync(
      FFMPEG,
      ['-y', '-ss', ts, '-i', mp4Path, '-frames:v', '1', path.join(qaDir, name)],
      { stdio: 'pipe' }
    );
  }

  const postMd = buildPostMarkdown(challenge, info.meta);
  fs.writeFileSync(path.join(outDir, 'post.md'), postMd, 'utf8');

  const sizeMb = (fs.statSync(mp4Path).size / (1024 * 1024)).toFixed(2);
  console.log(
    `[Render v2] DONE ${challenge.slug}: ${mp4Path} (${sizeMb} MB, ${info.fps}fps, ${info.totalFrames} frames, pageErrors=${pageErrors.length})`
  );
  if (pageErrors.length) console.warn(`[Render v2] Page errors:`, pageErrors);

  return { slug: challenge.slug, mp4Path, sizeMb, fps: info.fps, frames: info.totalFrames, meta: info.meta, pageErrors };
}

async function main() {
  const rawArgs = process.argv.slice(2);
  const isSquare = rawArgs.includes('--square');
  const fpsArg = rawArgs.find((a) => a.startsWith('--fps='));
  const fps = fpsArg ? Number(fpsArg.split('=')[1]) : 60;
  const slugs = rawArgs.filter((a) => !a.startsWith('--'));

  const width = 1080;
  const height = isSquare ? 1080 : 1350; // 4:5 mobile-dominant default

  const data = JSON.parse(fs.readFileSync(CHALLENGES_PATH, 'utf8'));
  const all = data.challenges || [];
  const targets = slugs.length
    ? all.filter((c) => slugs.includes(c.slug))
    : all.filter((c) => ['miami', 'paris'].includes(c.slug));

  if (!targets.length) {
    console.error('No matching challenge slugs. Available:', all.map((c) => c.slug).join(', '));
    process.exit(1);
  }

  const { server, origin } = await startStaticServer();
  const browser = await playwright.chromium.launch({
    headless: true,
    args: ['--use-gl=angle', '--use-angle=metal', '--enable-webgl', '--ignore-gpu-blocklist'],
  });

  const results = [];
  try {
    for (const challenge of targets) {
      results.push(await renderChallenge(browser, origin, challenge, { width, height, fps }));
    }
  } finally {
    await browser.close();
    server.close();
  }

  console.log('\n=== V2 60FPS SUMMARY ===');
  for (const r of results) {
    console.log(
      `- ${r.slug}: ${r.fps}fps (${r.frames} frames), ${r.sizeMb} MB, human=${r.meta.humanKm}km vs A*=-${r.meta.beatMeters}m, errors=${r.pageErrors.length}`
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
