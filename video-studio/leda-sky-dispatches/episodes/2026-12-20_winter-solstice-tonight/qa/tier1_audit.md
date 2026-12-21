# Tier 1 Adversarial Audit: Leda Sky Dispatch #01 (`2026-12-20_winter-solstice-tonight`)

**Auditor:** `qa-tier1-truth-and-spec` (independent read + script + binary verification)  
**Target Episode:** `C:\Workhorse\Projects\Pathfindr\video-studio\leda-sky-dispatches\episodes\2026-12-20_winter-solstice-tonight\`  
**Master File:** `edit\2026-12-20_winter-solstice-tonight_master.mp4` (V1: `47.36 MB`; V2: `43.15 MB`; **V3 FINAL: `45,040,597` bytes / `42.95 MB`**)

## Final Verdict (V3): **PASS**

> All Critical, High, and Medium defects from V1 and V2 are resolved and independently verified on the V3 master MP4, frames, JSONs, and binary atom layout. One non-blocking LOW note remains (`b07_jupiter_late` spoken `vo_text` retains `"rise due east"` while HUD + social captions clarify `E-ENE` / rising ENE; `vo_leda.wav` unchanged).

---

### V1 Historical Verdict: **VETO**

Technical encoding, loudness, `+faststart`, live-map ratio, copy guardrails, word count, and audit artifact existence all **PASS**. However, **1 Critical rendering blocker** (active caption highlight destroys spoken words in the rendered MP4), **1 High factual error** (`dispatch.json` Maui regional note directly contradicts `truth_receipt.json`), and **2 safe-zone overflows** (top and bottom Nano Banana stickers) require fixes before shipping.

---

## 1. Astronomical Truth Audit (`truth_receipt.json` + `ephemeris.js` vs `dispatch.json`)

Anchor: **Chicago, IL** (`41.8781°N, 87.6298°W`, `2026-12-20 20:00:00 CST`).

| Claim / Beat | `dispatch.json` / `SCRIPT_AND_BEAT_SHEET.md` | Verified Truth (`truth_receipt.json` / `ephemeris.js` / `astronomical-events.js`) | Status |
|---|---|---|---|
| Moon (`b04_moon`) | `Waxing Gibbous`, `87% lit`, `SSE`, `68° HIGH` | Chicago 20:00 CST: `Waxing Gibbous`, `illumPct: 87.2%`; `planets20Local[Moon]` (topocentric) **`alt 67.48° az 150.78° SSE`**; `moonSummary` (geocentric) `alt 67.86° SSE`; NYC `68.02° SSE` | **WARN** (rounding split: `67.48°` rounds to `67°`, `67.86°`/`67.92°` rounds to `68°`; tied to `HIGH-03`) |
| Saturn (`b05_saturn`) | `MAG +0.9`, `SSW`, `44° HIGH` | Chicago 20:00 CST: `mag 0.92`, `alt 43.85°` (rounds to `44°`), `az 213.73° SSW`, IAU `Cetus` | **PASS** |
| Orion / Taurus / Betelgeuse / Rigel (`b06_orion_taurus`) | `ESE`, `31°–51° HIGH`, Betelgeuse & Rigel | Chicago 20:00 CST: `Taurus 50.94° ESE`, `Orion 31.20° ESE`, `Betelgeuse 29.13° ESE (mag 0.45)`, `Rigel 24.11° SE (mag 0.18)` | **PASS** |
| Jupiter (`b07_jupiter_late`) | `MAG -2.3`, `"rise due east"`, `"AFTER 9:15 PM · EAST"`, `+11°` at end | Chicago: `mag -2.34`, IAU `Leo`. `ephemeris.js` rise: apparent **`20:58 CST (az 71.5° ENE)`**, geometric **`21:01 CST (az 72.0° ENE)`**; at `22:00 CST` **`alt +10.82° az 81.68° E`**; crosses due East (`90°`) at **`22:51 CST (alt 20.3°)`**. NYC rise: `21:05–21:09 EST (ENE)`, due East `23:00 EST`. LA rise: `21:12–21:15 PST (ENE)`, due East `23:14 PST`. | **WARN** (rises **ENE**, ~18° north of due East; `"after 9:15 PM"` is slightly late for Chicago/NYC rise, OK as a clear-horizon viewing cue) |
| Ursids (`b08_ursids_note`) | `"peaking tomorrow night"`, `"DEC 21-23 · URSID METEORS"`, `NORTH · URSA MINOR` | `astronomical-events.js`: `peakLabel: "Dec 22–23"`, `peakSolarLonDeg: 270.7` (~Dec 22 `13:30 UTC`), `radiantName: "Ursa Minor"`; Chicago 20:00 CST `Ursa Minor 28.51° N` | **PASS** (night of Dec 21–22 / Dec 22–23 from Dec 20 publish date) |
| Solstice Timestamp (`b02_solstice` & notes) | `dispatch.json:17` logs USNO `20:50 UTC` vs `ephemeris.js` `20:47 UTC` (`-2m54s`). Video micro-header: `2:47 PM CST`; `pinned_comment` / FB caption: `3:50 PM EST, 2:50 PM CST, 12:50 PM PST` | `truth_receipt.json`: `2026-12-21T20:47:05.798Z` (`2:47:05 PM CST`, `Sagittarius 29°59'`, `270°`); delta logged as `HIGH-01` (`-174.19s` vs USNO) | **WARN** (3-min discrepancy between burned-in video timestamp `2:47 PM CST` and social captions `2:50 PM CST`) |
| Regional Note: Maui (`dispatch.json:16`) | `"Moon 80+ deg near zenith, Saturn ~51 deg WSW, Jupiter already above E horizon."` | `truth_receipt.json` `maui` 20:00 HST: Moon is **`68.7° E`** (`69.06°` summary, NOT 80+°), Saturn is **`65.26° SW`** (NOT ~51° WSW), Jupiter is **`-26.88° ENE` (`aboveHorizon: false`)** and rises at **`22:01–22:03 HST`** (still `-0.64°` at 22:00 HST!) | **FAIL (HIGH)** |
| Regional Notes: NYC & LA (`dispatch.json:14-15`) | NYC: Moon `68° SSE`, Saturn `45° SSW`, Jupiter `~9:15 PM EST E`; LA: Moon `73° SE`, Saturn `50° SW`, Jupiter `~9:25 PM PST E` | NYC: Moon `68.02° SSE`, Saturn `45.41° SSW`, Jupiter apparent rise `21:05 EST (71.7° ENE)` / geo `21:09 EST`; LA: Moon `73.18° SE`, Saturn `50.45° SW`, Jupiter apparent rise `21:12 PST (73.4° ENE)` / geo `21:15 PST` | **PASS (minor ENE/+10m note)** |

---

## 2. Rendered MP4 & Loudness Audit (Independently Verified)

Verified directly against `edit\2026-12-20_winter-solstice-tonight_master.mp4` via `ffprobe`, `ffmpeg loudnorm`, and MP4 atom parsing, cross-checked with `qa\ffprobe_loudness.json`:

| Metric | Spec | Measured | Result |
|---|---|---|---|
| Resolution / Aspect | `1080x1920` (9:16) | `1080x1920` | **PASS** |
| Frame Rate | `24 fps` | `24/1` (`887` frames) | **PASS** |
| Video Codec / Pixel Format | `h264`, `yuv420p` | `h264` (High, `libx264`), `yuv420p` | **PASS** |
| Audio Stream | AAC `192k`, `48 kHz`, stereo | `aac` (LC), `199,498 bps` (target `192k`), `48000 Hz`, `2 ch stereo` | **PASS** |
| Duration | `28–42s` | Video `36.958s`, audio `36.949s`, declared `36.984s` | **PASS** |
| Integrated Loudness | `-14.0 ± 0.5 LUFS` | **`-14.06 LUFS`** | **PASS** |
| True Peak | `<= -1.2 dBTP` | **`-1.41 dBTP`** | **PASS** |
| Live Map Share | `>= 65%` | `33.083s / 36.984s` = **`89.5%`** | **PASS** |
| `movflags +faststart` | `moov` before `mdat` | `ftyp @ 0`, **`moov @ 32`**, `free @ 26992`, **`mdat @ 27000`** | **PASS** |

---

## 3. `STUDIO_RULES.json` & `DISPATCH_BIBLE.md` Compliance

Scanned `dispatch.json`, `SCRIPT_AND_BEAT_SHEET.md`, and `social_copy`:

- **Zero em dashes (`U+2014`):** `0` literal, `0` `\u2014` escapes in both files (**PASS**). Note: `dispatch.json:293` contains 1 escaped en dash `\u2013` (`"31°–51°"`), not forbidden and sanitized to `"-"` by `assemble_dispatch.py:71`.
- **Zero `if-then` branching:** `0` occurrences of `"if"` (**PASS**).
- **Zero `ahsoka` leaks:** `0` (**PASS**).
- **Zero banned asset tokens** (`_gp_`, `grease_pencil`, `_stardome_`, `macro_stars_`, `heavens_web_`, `heavens_b2_..b5_`, `ahsoka`): `0` (**PASS**). All 5 art files and `score_esoteric_winter_solstice.mp3` exist on disk.
- **Zero merch/tarot pushes (`is_merch_push: false`):** `0` pushes (`"tee"` matched only inside `"fifteen"`; `"merch"` matched only `"is_merch_push": false` and `"Zero merch push"`) (**PASS**).
- **Facebook caption omits external URLs:** `social_copy.facebook_caption_no_links` contains `0` URLs/domains and points to `"our Pathfindr Maps page bio"` (**PASS**).
- **Single clean ending:** `b09_cta` ends cleanly on one utility line (`"Drop your city below, and spin tonight's sky free at pathfindr.world."`), zero double CTAs (**PASS**).
- **Word count `75–105`:** **`102` words** (matches `dispatch.json`, `SCRIPT_AND_BEAT_SHEET.md`, and `audio/word_timestamps.json`) (**PASS**).
- **Dispatch schema:** Zero missing required top-level or `social_copy` keys; all presets valid; all beat durations inside `[1.2, 6.0]` (`3.262s–5.329s`); beat timings contiguous with zero drift (**PASS**).

---

## 4. Safe-Zone Geometry & Compositor Audit (`assemble_dispatch.py`)

Measured with real TTF fonts (`EBGaramond.ttf`, `EBGaramond-Italic.ttf`, `outfit-700.ttf`, `outfit-600.ttf`) and tight alpha-cropped sticker PNG bounds against strict safe zone **`x: 64..930, y: 120..1580`**:

| Element | Code Location | Measured Bounds (1080x1920) | Status |
|---|---|---|---|
| Top event badges (all 9 beats) | `assemble_dispatch.py:339-350` | `x: 76..515`, `y: 138..192` (zero clipping) | **PASS** |
| Compass pills (all 9 beats) | `assemble_dispatch.py:353-370` | `x: 76..603`, `y: 208..276` (zero clipping) | **PASS** |
| Sub-header pills (`Leda Sky Dispatch · ...`) | `assemble_dispatch.py:373-387` | `x: 76..639`, `y: 292..330` (missing `min(SAFE_X_MAX - 8, ...)` guard) | **PASS** (brittle clamp) |
| Glow indicator pills (all beats) | `assemble_dispatch.py:205-214` | `x: 121.5..659.5`, `y: 732..1181` | **PASS** |
| Caption boxes (all 27 chunks) | `assemble_dispatch.py:240-295` | `x: 123..871`, `y: 1430..1568` (shadow `y1=1573 <= 1580`; `y0 <= 1560`) | **PASS** |
| Top Nano Banana stickers (`cx=866, cy=224, max_dim=196`) | `assemble_dispatch.py:331` | Visible alpha settled: `x: 769.9..959.9`, `y: 126.0..321.8`; overshoot (`1.10x`): **`x: 759..974, y: 117..332`** | **FAIL (MEDIUM)** (`+30px` to `+44px` past `x=930`; `-3px` above `y=120`) |
| Bottom Nano Banana sticker (`cx=176, cy=1735, max_dim=168`) | `assemble_dispatch.py:336` | Visible alpha settled: **`y: 1655.1..1814.7`** (overshoot `1643..1827`) | **FAIL (MEDIUM)** (`+235px` past `y=1580`, inside TikTok/IG bottom UI chrome) |

**Visual Frame Verification (`qa/frames/b01_hook.png`, `b05_saturn.png`, `b06_orion_taurus.png`, `b08_ursids_note.png`, `contact_sheet_8f.png`):**
- Confirmed **active-word caption highlight destroys spoken words** via Pillow `ImageDraw.Draw(canvas, "RGBA")` direct pixel replacement (verified repro: pixel `(50, 35)` becomes `(246, 204, 98, 52)` directly in `canvas`, then `.convert("RGB")` drops alpha, rendering opaque solid `#F6CC62` gold bars over active words on dark beats and opaque `#E68473` terracotta bars behind coral text on light beats!).

---

## 5. Audio Timestamps & Engine Stress Evidence

- `audio/word_timestamps.json`: **EXISTS** (`11,503` bytes), `102` millisecond-level word timestamps spanning `0.000s–36.084s` (`total_duration_sec: 36.984s`). **ElevenLabs fallback transparently logged** (`"engine": "elevenlabs_fallback"`, `"model_id": "eleven_multilingual_v2"`, `"voice_name": "Jessica (Leda Fallback)"`, `"voice_id": "cgSgspJ2msm6clMCkdW9"`), mirrored in `dispatch.json:24` (`"tts_fallback_used": "elevenlabs_jessica_with_timestamps"`).
- `qa/guided_engine_stress_report.md`: **EXISTS** (`15,103` bytes), backed by real Playwright capture telemetry (`806` frames, `0` console errors, `10.6–16.6 ms` avg WebGL render), `first-sky-episode.js` (`10/10` PASS), `beat-aligner.cjs` (`8/8`, `alignmentRatio = 1.0`), entitlement gate verification, and **9 real defects** (2 Critical, 3 High, 3 Medium, 1 Low).

---

## Defect List

| # | Severity | Location | Finding | Exact Fix |
|---|---|---|---|---|
| 1 | **CRITICAL** | `scripts/assemble_dispatch.py:243,306-308` (and `:154`, `:314`) | `ImageDraw.Draw(canvas, "RGBA")` on an already-`RGBA` image **replaces** RGBA values instead of alpha-compositing. When `.convert("RGB")` runs at line 558, every active-word pill becomes a **100% solid opaque block**: `#F6CC62` completely erases spoken words (`"Solstice"`, `"for"`, `"and Orion"`, `"watch dazzling"`, `"Ursid"`) on dark beats, and `#E68473` hides coral text (`"steady,"`) on light beats. Also breaks pulse-ring/pill fade-outs in `draw_glow_indicator` (`:154`) and `draw_top_hud` (`:314`). | Draw all translucent rectangles/rings/text fades onto a dedicated `overlay = Image.new("RGBA", canvas.size, (0, 0, 0, 0))` and composite via `canvas.alpha_composite(overlay)` (matching `paste_sticker_pop` at `:131-132`). Re-render master MP4 and verify all 9 mid-beat frames. |
| 2 | **HIGH** | `dispatch.json:16` | Maui regional note states `"Moon 80+ deg near zenith, Saturn ~51 deg WSW, Jupiter already above E horizon."` Actual `truth_receipt.json` `maui` (20:00 HST): Moon `68.7° E` (`69.06°` summary), Saturn `65.26° SW`, Jupiter **`-26.88° ENE` (`aboveHorizon: false`)**; `ephemeris.js` puts Maui Jupiter rise at **`22:01–22:03 HST` (`75.5° ENE`)**. | Update `dispatch.json:16` to `"Maui, HI (8:00 PM HST): Moon 69 deg E, Saturn 65 deg SW, Jupiter rises ~10:02 PM HST ENE."` |
| 3 | **MEDIUM** | `scripts/assemble_dispatch.py:331,336` | Top Nano Banana sticker (`cx=866, cy=224, max_dim=196`) overflows `SAFE_X_MAX=930` by `+16..+30px` settled (`+44px` overshoot, `y=117 < 120`). Bottom sticker (`cx=176, cy=1735, max_dim=168`) renders at `y=1655..1815` (`+235px` outside `SAFE_Y_MAX=1580`). | Move top sticker to `cx=834, cy=228, max_dim=166` (keeps settled + overshoot strictly inside `x <= 926, y >= 136`, badge clamp `px1 <= 738`). Either move bottom sticker inside `y <= 1580` (e.g., decorative lower-left edge clear of captions) or explicitly exempt/document it as pure ambient table prop. |
| 4 | **MEDIUM** | `dispatch.json:329,348` (+ `:14-15`) | VO/HUD claims Jupiter rises `"due east"` / `"EAST"`. `ephemeris.js` puts actual rise azimuths at **`71.5°–73.8°` (`ENE`)**, ~16–19° north of due East (`90°` due East occurs `~10:51–11:14 PM` local). NYC/LA notes `~9:15 PM` / `~9:25 PM` are ~10–13 min later than apparent rise (`21:05 EST` / `21:12 PST`). | Prefer `"east-northeast"` (or `"low in the east"`) for rising copy, and note `"~9:05–9:15 PM"` / `"~9:12–9:25 PM"` windows accurately in `regional_notes`. |
| 5 | **MEDIUM** | `scripts/assemble_dispatch.py:377` vs `dispatch.json:477-478` | Burned-in micro-header on `b02_solstice` displays `"Dec 21, 2:47 PM CST (Solstice)"` (`ephemeris.js` `-2m54s` offset), while `pinned_comment` and `facebook_caption_no_links` quote USNO `"2:50 PM CST"`. | Either label burned-in text `"2:50 PM CST (USNO)"` or note `"~2:47 PM CST (engine) / 2:50 PM CST (USNO)"` consistently until `HIGH-01` is fixed. |
| 6 | **MEDIUM** | `scripts/assemble_dispatch.py:516` + `qa/frames/b06_orion_taurus.png` | `RIGEL` star ping uses hardcoded offset `(mx + 0.03, my + 0.11)` from Orion center, landing below-right of the visible Rigel star in empty sky. | Measure/export Rigel J2000 coords from star catalog or remove the unanchored `RIGEL` pin and highlight `ORION` only. |
| 7 | **LOW** | `dispatch.json:403` + `qa/frames/b08_ursids_note.png` | `b08_ursids_note` (nighttime Ursid meteor shower) reuses daytime `art/nb_solstice_sun_emblem.png`, and the `"URSIDS"` pill overlaps `"MINOR"` in `"URSA MINOR"`. | Drop the sun sticker on `b08_ursids_note` (or use a compass/star/meteor cutout) and nudge the `"URSIDS"` label pill offset above/right of the star label. |
| 8 | **LOW** | `dispatch.json:179` & `scripts/assemble_dispatch.py:386` | `b04_moon` displays `"68° HIGH"` while Chicago topocentric `planets20Local[Moon].altDeg` is `67.48°` (rounds to `67°`; geocentric `moonSummary` is `67.86°`). Also sub-header pill at `:386` lacks a `min(SAFE_X_MAX - 8, ...)` right-edge clamp. | Fix `HIGH-03` parallax split in `readings-engine.js` and align badge to topocentric `67°` (or `"67–68°"` across US mid-latitudes); clamp sub-header pill `px1 = min(SAFE_X_MAX - 8, 76 + sw + 28)`. |
| 9 | **LOW** | `dispatch.json:293` | Minor style note: `compass_callout` contains escaped en dash `\u2013` (`31°–51°`); already sanitized to `"-"` at render. `b01_hook`/`b05_saturn` light-theme `ASA_SMITH_1850` mismatch (`b05` map canvas renders dark obsidian while `theme="light"` gives cream HUD). | Replace `\u2013` with ASCII `"-"` for cleanliness; double-check `capture_leda_dispatch.cjs` preset application for `b05_saturn` / `b09_cta` (`ASA_SMITH_1850` rendered dark charcoal in `b05_saturn.png`!). |

---

## V2 Re-Audit Verification (`2026-12-20T22:15Z`)

### Independently Verified V2 Fixes (**PASS**)
- **MP4 & Loudness (re-probed directly):** `45,243,017` bytes (`43.15 MB`), `1080x1920`, `24/1 fps` (`887` frames), `h264` `yuv420p`, `aac` `48000 Hz` stereo `199,498 bps`, `36.958s`, **`-14.06 LUFS`**, **`-1.41 dBTP`**, `89.5%` live map, **`+faststart` confirmed** (`moov @ 32` before `mdat @ 27048`).
- **Top stickers (`assemble_dispatch.py:153,170-171,413`):** `cx=822, cy=224, max_dim=170`, `overshoot <= 1.06`: bounds across all 4 sticker PNGs are `x: [732..912]`, `y: [134..314]` even at `1.06x` peak -> **PASS** (strictly inside `x: 64..930, y: 120..1580`).
- **Bottom stickers:** `[]` (removed from all beats) -> **PASS**.
- **Top HUD pills & sub-header clamp (`assemble_dispatch.py:416-470`):** All badges/compass pills end at `x <= 587` (`max_pill_x1 = 720` with sticker, `922` without), zero text clipping; sub-header clamped with `min(SAFE_X_MAX - 8, ...)` -> **PASS**.
- **`b02_solstice` timestamp (`assemble_dispatch.py:459`):** Burned-in `"Chicago · Dec 21, 2:50 PM CST (USNO)"` matches social captions -> **PASS**.
- **`b05_saturn` theme (`assemble_dispatch.py:58`):** `ASA_SMITH_1850` added to `DARK_PRESETS`; dark HUD matches charcoal map plate cleanly -> **PASS**.
- **`b06_orion_taurus` star locks (`captures/b06_star_locks.json` + `qa/frames/b06_orion_taurus.png`):** `RIGEL` locked to `(0.3655, 0.6442)`, `TAURUS` and `ORION` cleanly spaced with zero pill collision -> **PASS**.
- **`b08_ursids_note` (`dispatch.json:394` + `qa/frames/b08_ursids_note.png`):** Switched to `art/nb_brass_compass_prop.png`; `"URSIDS · N"` placed above star ping with zero overlap over `"URSA MINOR"` -> **PASS**.
- **`dispatch.json` truth & copy:**
  - Maui regional note (`dispatch.json:16`): `"Moon 68.7 deg E, Saturn 65.3 deg SW, Jupiter -26.9 deg below ENE horizon (rises ~10:01 PM HST)."` matches `truth_receipt.json` + `ephemeris.js` exactly -> **PASS**.
  - NYC/LA Jupiter ENE rise notes (`dispatch.json:14-15`) & `b07_jupiter_late` `"AFTER 9:15 PM · E-ENE"` -> **PASS** (note: `vo_text` still speaks `"rise due east"` since `vo_leda.wav` was kept; LOW/non-blocking).
  - `b04_moon` updated to `"LOOK SSE · 67°-68° HIGH"` -> **PASS**.
  - `U+2014` em dashes: **`0`** literal, **`0`** escaped. `U+2013` en dashes: **`0`** literal, **`0`** escaped. `if` hits: **`0`**. Facebook URLs: **`0`**. Banned tokens: **`0`**. VO words: **`102`**. Title: `"Winter Solstice Eve: 3 Sights (+ Late Jupiter Bonus)"` -> **PASS**.
- **Contact sheet (`contact_sheet_9f.png`):** Timestamp chips cleanly moved to bottom-right with zero top-badge occlusion -> **PASS**.

### V2 Remaining Blocker (**VETO**)

| # | Severity | Location | Finding | Exact Fix |
|---|---|---|---|---|
| V2-1 | **CRITICAL** | `scripts/assemble_dispatch.py:366-383` (and visually confirmed in `qa/frames/b04_moon.png`, `b05_saturn.png`, `b06_orion_taurus.png`, `b08_ursids_note.png`, `contact_sheet_9f.png` across `b01, b02, b04, b05, b06, b07, b08, b09`) | `_paint_box_and_pills()` draws the dark caption box (`bg_col`, alpha `234`) **AND** the translucent active-word highlight pill (`hi_bg = (246, 204, 98, 42)`) onto the **same** transparent `ov` image before `canvas.alpha_composite(ov)`. Because Pillow's `ImageDraw.Draw(ov, "RGBA")` **replaces** RGBA pixels inside `ov`, the highlight pill overwrites dark navy `(12, 24, 36, 234)` with `(246, 204, 98, 42)`, punching a **16.5% gold / 83.5% bright parchment window (`RGB 249, 237, 206`)** straight through the dark caption pill! Gold active-word text (`246, 204, 98`) painted on top vanishes into the pale cream window (`"for"`, `"steady,"`, `"and Orion"`, `"Ursid"`, `"Solstice"`, `"dazzling"`, `"at pathfindr.world."`). Repro confirmed: single-overlay pixel `(249, 237, 208)` vs actual `b04_moon.png` pixel `(810, 1515) = (249, 237, 206)`. | Split `_paint_box_and_pills()` into **two** separate `draw_rgba(canvas, ...)` calls so `hi_bg` composites **over** the rendered box (not erasing it in `ov`): 1) `draw_rgba(canvas, _paint_box)` (shadow + `bg_col` box + border), 2) `draw_rgba(canvas, _paint_active_pills)` (`hi_bg` + `hi_bar`), 3) `draw_rgba(canvas, _paint_text)` (sharp text). Re-render V3 and verify `b04_moon.png` pixel inside `"for"` highlight is dark amber (~`RGB 51, 53, 46`), NOT cream (`249, 237, 206`). *(Optional LOW cleanup: keep `vo_text` `"due east"` note in mind if audio is ever re-cut.)* |

### V2 Historical Verdict: **VETO** (solely for `V2-1`, fixed in V3 below)

---

## V3 Final Re-Audit Verification (`2026-12-20T22:19Z`)

### Independently Verified V3 Results (**PASS**)
- **MP4 & Loudness (re-probed directly on `edit\2026-12-20_winter-solstice-tonight_master.mp4`):**
  - Size: `45,040,597` bytes (`42.95 MB`)
  - Video: `1080x1920`, `24/1 fps` (`887` frames), `h264` High `yuv420p`, `36.958s`, `9,544 kbps`
  - Audio: `aac` LC, `48000 Hz`, `2 ch stereo`, `199,498 bps` (target `192k`), `36.949s`
  - Loudness: **`-14.06 LUFS`** (spec `-14.0 +/- 0.5`), true peak **`-1.41 dBTP`** (spec `<= -1.2`)
  - Live map share: `33.083s / 36.984s` = **`89.5%`** (spec `>= 65%`)
  - `movflags +faststart`: `ftyp @ 0`, **`moov @ 32`**, `free @ 27024`, **`mdat @ 27032`** (`moov` before `mdat`)
- **`V2-1` Active-Word Caption Highlight (`qa/frames/b04_moon.png`, `b06_orion_taurus.png`, `b07_jupiter_late.png`, `contact_sheet_9f.png`):**
  - `b04_moon.png` pixel `(810, 1515)` inside `"for"` highlight: **`RGB (67, 69, 60)`** (was cream `(249, 237, 206)` in V2!)
  - Dark-amber highlight pill median RGB: **`[66, 69, 59]`**; active word text median RGB: **`[246, 204, 98]`** (`798` crisp gold pixels)
  - All 7 dark-theme mid-beat frames (`b01_hook`, `b04_moon`, `b05_saturn`, `b06_orion_taurus`, `b07_jupiter_late`, `b08_ursids_note`, `b09_cta`) show solid dark-amber highlight chips (`2,419` to `11,494` pixels each) with crisp legible `#F6CC62` text and gold underline; `b02_solstice` light theme renders crisp terracotta active text + underline. Zero cream punch-throughs remaining.
- **`b07_jupiter_late` arrow restoration (`qa/frames/b07_jupiter_late.png`):** Burned-in sub-header cleanly displays `"Leda Sky Dispatch · Chicago · Dec 20, 8:00 → 10:00 PM CST"` with `"AFTER 9:15 PM · E-ENE"` and `"JUPITER RISING"` pulsing ring.
- **Previously verified V2 fixes still intact:** Maui truth note, NYC/LA Jupiter ENE notes, USNO `2:50 PM CST` header on `b02`, `b06` `Rigel`/`Taurus`/`Orion` locks, `b08` compass sticker + non-overlapping `"URSIDS · N"` pill, safe-zone sticker bounds (`x: 732..912, y: 134..314`), zero bottom desk stickers, zero `U+2014` em dashes / zero `U+2013` en dashes / zero `if` / zero banned tokens / zero FB URLs, `102` words, single clean ending.

### Non-Blocking Notes (LOW)
- `b07_jupiter_late` spoken `vo_text` retains `"rise due east"` (audio `vo_leda.wav` unchanged); visual HUD (`E-ENE`) and all social captions (`ENE rising, climbing East`) accurately qualify the azimuth. If VO is ever re-cut, swap `"due east"` for `"east-northeast"`.

## FINAL TIER 1 VERDICT: **PASS**
