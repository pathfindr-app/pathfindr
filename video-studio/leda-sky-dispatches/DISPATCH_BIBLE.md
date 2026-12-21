# Leda Sky Dispatches: Live-Map Social Video Bible

**Format Owner:** Leda Sky Dispatches Studio (separate vertical format under `video-studio/leda-sky-dispatches/`)  
**Parent Rulebook:** `video-studio/STUDIO_RULES.json` (Schema 2.0.0) and `video-studio/STUDIO_BIBLE.md`  
**Core Purpose:** Dual-purpose production engine:
1. Produce punchy, high-retention **9:16 social videos** (Daily Sky Alerts, Weekly Sky Weather, and Major Astronomical Events) showing viewers *"where to look up tonight, from where you are"* using **real live footage from Map of the Heavens (`/heavens/?studioRender=1`)** driven by the **Leda Guided Tour Engine**.
2. Continuously **stress-test the Leda Guided Tour Engine** (`scene-directive.js`, `guided-camera.js`, `first-sky-episode.js`, `truth-engine.js`, `readings-engine.js`, `beat-aligner.cjs`) under real production capture conditions and log every visual, camera, sync, or truth defect discovered.

---

## 1. How This Differs from the 38-Episode Animated Series (*Instruments of the Sky*)

The animated series (`video-studio/episodes/01-38`) is story-first history with short 3 to 5 second app drops. **Leda Sky Dispatches** flips the ratio intentionally:

| Dimension | Animated Series (Ep 01 to 38) | Leda Sky Dispatches (New Format) |
|---|---|---|
| **Primary Visual** | Nano Banana dioramas + Blender 3D + Omni characters | **65% to 75%+ Live `/heavens/?studioRender=1` Archival (`ASA_SMITH_1850`) Footage** + **mathematically accurate Blender 4.2 EEVEE 3D explainers** (PBR imperfections, Compositor Bloom + subtle Chromatic Aberration) |
| **Role of Editorial Art & Backdrops** | Full-screen historical story plates | **Consistent `ASA_SMITH_1850` map theme** framed by cohesive shifting editorial backdrops (`plate_01` sunlit workbench, warm amber solstice, deep twilight teal) + small alpha-decontaminated cutout emblems (strictly astronomically verified Moon phase, zero AI math diagrams) |
| **Cadence** | Evergreen history episodes | **Timely Educational Sky Explainers** (Solstices, Equinoxes, Eclipses, Conjunctions, Full/New Moons, Retrogrades — explaining *what it means functionally* + where to look up from a grounded anchor like Haleakalā, Maui) |
| **Runtime & Pacing** | 35 to 50 seconds | **45 to 65 seconds**, authentic **Leda** educational storytelling cadence (~2.0 to 2.3 wps, calm breathing room, zero rushed TikTok listicles) |
| **Viewer Utility** | "Whoa, cool history" (curiosity + saves) | **"Go outside tonight and look SE at 28 degrees"** (immediate utility + shares + daily reason to follow) |

---

## 2. Canonical 9:16 (`1080x1920`) Split-Zone Visual Architecture

Because the circular celestial folio and mobile `/heavens/` stage naturally leave rich editorial vertical real estate above and below the disc, **never leave dead empty black/blank space**. Use a deliberate 3-zone vertical composition on warm sunlit archival parchment (`#FAF3E6`) or deep twilight star-vault framing (`#103B4A`) matching `video-studio/STUDIO_BIBLE.md`:

```text
+--------------------------------------------------+ y = 0
|  TOP HOOK & SKY HUD ZONE (y = 0 .. 380)          |
|  - Crisp date/event stamp ("DEC 20-21 · SOLSTICE")|
|  - Glowing compass/direction pill ("LOOK SE · 28°")|
|  - Bright Nano Banana cutout pop-ins (transparent |
|    archival gouache stickers: horizon silhouette, |
|    constellation myth vignette, sun/moon emblem)  |
+--------------------------------------------------+ y = 380
|  LIVE /heavens/ MAP HERO ZONE (y = 380 .. 1460)  |
|  - Real Playwright-captured 24fps WebGL footage  |
|    from /heavens/?studioRender=1                 |
|  - Driven by real Leda Guided Engine camera slews|
|    (aperture zoom, LST slew, spotlight veil,     |
|    constellation highlight, planet glow beacon)  |
|  - Glowing reticle rings, pulsing target pings,  |
|    azimuth arrows & animated tap ripples         |
+--------------------------------------------------+ y = 1460
|  BOTTOM CAPTION & DOPAMINE ZONE (y = 1460 .. 1920)|
|  - Smooth word-synced editorial captions         |
|    (EB Garamond / clean bold sans, active word   |
|    terracotta/gold highlight, y <= 1560 clear    |
|    of TikTok/IG/Shorts bottom UI chrome!)        |
|  - Secondary Nano Banana micro-prop / city badge |
|  - Clean single ending line (zero double CTAs)   |
+--------------------------------------------------+ y = 1920
```

### Safe-Zone Rules (TikTok, IG Reels, YouTube Shorts)
- Keep all critical captions and badges inside `x: 64..930` (leaving right edge clear for TikTok/IG like/comment/share buttons) and `y: 120..1580` (leaving top status bar and bottom caption/handle area clear).
- Never allow concurrent overlapping plaques (minimum `0.05s` gap).
- Never mirror (`hflip`) any map footage or typography.

---

## 3. Dopamine-Hook Pacing & Micro-Event Cadence

Social audiences swipe in under 1.5 seconds if a screen feels static. Even while staying on the live `/heavens/` map for 65% to 75% of the video, fire a **tactile audiovisual micro-hook every 1.8 to 3.0 seconds**:

1. **Frame 0 to 1.8s (The Scroll-Stopper):** Immediate motion on the live sky disc (fast aperture zoom or glowing target lock) + crisp top banner (`TONIGHT · LOOK EAST`) + audible brass lock click + hook sentence that starts mid-action (never "Hey guys, welcome back").
2. **Every 2 to 3s (Visual + Audio Sync):**
   - **Map motion:** Guided aperture zoom (`1.0x -> 1.85x`), smooth LST sky rotation slew, preset/theme reveal (e.g., `ASA_SMITH_1850` archival parchment -> `GILDED_OBSIDIAN` or `CELESTIAL_EMERALD`), constellation spotlight veil, or horizon/ecliptic toggle.
   - **Glowing indicators:** Pulsing champagne-gold (`#F6CC62`) or terracotta (`#E68473`) target rings, animated compass needles, altitude arc indicators, and dotted sightlines locked to the exact pixel coordinates of the planet/star/constellation on screen.
   - **Bright Nano Banana pop-ins:** Illustrated cutout stickers (transparent PNGs in bright sunlit *After Skool* watercolor/ink style matching `video-studio/style-plates/plate_01_diorama_workbench.png`) sliding or popping into the top or bottom editorial zone with a crisp paper-flip or chime SFX whenever a constellation, planet, city, or seasonal phenomenon is named.
   - **1 to 2 Quick Cutaways (Optional, 1.5 to 2.5s max each):** One bright full-frame Nano Banana editorial diorama beat (e.g., an illustrated horizon scene showing where to stand outside and look up) to reset visual attention before snapping back into the live map.
3. **Final 3.0 to 4.0s (Clean Single Ending):** One punchy utility payoff (*"Drop your city for tomorrow's sky, or spin tonight's map free at pathfindr.world/heavens"*) with live map motion continuing smoothly to the final frame. Zero double endings.

---

## 4. Hard Astronomical Truth & Leda Engine Integration (Fail-Closed)

> **NON-NEGOTIABLE RULE:** Every direction, time, altitude, azimuth, visible planet, lunar phase, solstice timestamp, and constellation mentioned in a Dispatch MUST be computed deterministically by Pathfindr's own engines FIRST, before a single word of the script is locked.

### Code-First Pipeline
1. **Compute Truth Snapshot:** Run Node against `heavens/src/ephemeris/ephemeris.js`, `compass-engine.js`, `truth-engine.js`, and `readings-engine.js` for the target UTC date/time and observer coordinates (e.g., US mid-latitudes like New York / Chicago / LA, plus optional regional note like Hawaii or UK when relevant).
2. **Validate via Leda Scene Directive:** Build the beat sequence through `heavens/src/ui/scene-directive.js` (`buildSceneDirectiveBeat`, `auditTruthClaims`, `enforceTruthVeto`). Any `TRUTH_VETO` error halts the build immediately.
3. **Capture Real Engine Footage:** Launch local static server + headless Playwright Chromium (`?studioRender=1`) extending `video-studio/web-engine-captures/capture_v2_app_demos.cjs` so the live `/heavens/` canvas executes real `guided-camera.js` slews, zooms, highlights, and overlays at deterministic `24 fps`.
4. **Emit Engine Stress Report:** Every episode writes `qa/guided_engine_stress_report.md` documenting:
   - Did `guided-camera.js` aperture clip hold cleanly at every zoom level with zero blank margins?
   - Did any constellation/planet labels clip, flicker, or collide during camera slews?
   - Did `?studioRender=1` suppress every modal/onboarding/paywall overlay cleanly?
   - Any latency, WebGL frame-drop, or audio-beat sync drift observed.

---

## 5. Audio, Voice & Mastering Specs

- **Voice (Locked Series Cohesion):** `Leda` via `gemini-3.8-flash-tts` (see `heavens/server/gemini-audio.cjs` or `ssh mac` `/Users/bradleyarakaki/.local/bin/gemini-api`). For social dispatches, tighten Leda's delivery slightly vs. the meditative in-app guide: **warm, magnetic, conspiratorial friend whispering a real-time sky tip**, energetic crisp pacing, zero announcer tone, zero dead air between sentences.
- **Word-Level Timing:** Align every word using `gemini-transcribe-1` (`heavens/server/gemini-audio.cjs` + `heavens/server/beat-aligner.cjs`) so smooth highlighted captions and glowing map pings land on the exact millisecond a planet/constellation/direction is spoken.
- **Music Bed:** Reuse approved esoteric ambient scores from `video-studio/audio-beds/` (e.g., `score_esoteric_winter_solstice.mp3`, `score_esoteric_cosmic_prism.mp3`, `score_esoteric_mechanical_pulse.mp3`) tucked at **`-24 LUFS`** under **`-14 LUFS`** Leda VO.
- **Dopamine SFX Layer:** Soft brass astrolabe clicks, warm celestial harmonic pings (on glowing target lock), crisp archival paper-slide whooshes (on Nano Banana pop-ins), subtle compass tick sweeps (on sky rotation slews).
- **Final Master Spec (Inherited from `STUDIO_RULES.json`):**
  - Video: `1080x1920` (9:16), `24 fps`, H.264 `yuv420p`, CRF `17`, `-movflags +faststart`.
  - Audio: Stereo `48 kHz` AAC `192k`, integrated loudness **`-14.0 +/- 0.5 LUFS`**, true peak **`<= -1.2 dBTP`**.
  - Brand Copy Rules: **Zero em dashes (`U+2014`)**, zero banned legacy assets (`_gp_`, `_stardome_`, `macro_stars_`, `ahsoka`), zero fake scarcity, zero AI-rendered text.

---

## 6. Local Tooling Map (Windows Workstation + Mac Fallback)

| Capability | Primary Path (Windows `kylepc`) | Fallback / Mirror (`ssh mac`) |
|---|---|---|
| **FFmpeg / FFprobe** | `%LOCALAPPDATA%\hermes\tools\ffmpeg-9.0.1-win32-x64\bin\ffmpeg.exe` | `/opt/homebrew/bin/ffmpeg` |
| **Headless Chrome / Playwright** | See `resolvePlaywright()` & `CHROME_EXEC` in `video-studio/web-engine-captures/capture_v2_app_demos.cjs` | Same script works cross-platform |
| **Bright Nano Banana Plates** | Built-in `image-generator` subagent (powered by Nano Banana, pass `video-studio/style-plates/plate_01_diorama_workbench.png` as reference) | `ssh mac` `/Users/bradleyarakaki/.local/bin/gemini-api image -m gemini-nano-banana-3` |
| **Leda TTS & Word Alignment** | `heavens/server/gemini-audio.cjs` (`gemini-3.8-flash-tts` + `gemini-transcribe-1`) or `ELEVENLABS_API_KEY` in `%LOCALAPPDATA%\hermes\.env` | `ssh mac` `/Users/bradleyarakaki/.local/bin/gemini-api` |
| **Typography Fonts** | `heavens/assets/fonts/EBGaramond.ttf`, `EBGaramond-Italic.ttf`, `MonaSans.ttf`, `Oswald.ttf` | Same repo paths |
| **Preflight Validator** | `python video-studio/scripts/validate_episode.py` + custom Dispatch QA script | Same repo paths |
