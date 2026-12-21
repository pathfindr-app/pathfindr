# Leda Sky Dispatches: Institutional Lessons Learned (Anti-Context-Rot Memory)

Every new studio session MUST read this log before writing scripts, generating art, capturing maps, or assembling video. Append every new discovery here so future conversations inherit 100% of our hard-won craft.

---

## 1. Brand Voice & Educational Pacing (Locked by Owner, Dec 20, 2026)
- **ALWAYS use authentic Voice `Leda` (`gemini-3.8-flash-tts` + `gemini-transcribe-1`)** via `heavens/server/gemini-audio.cjs`. `GEMINI_API_KEY` is configured in `%LOCALAPPDATA%\hermes\.env` (key suffix `...PZFg`). Never substitute rushed ElevenLabs voices.
- **Educational & Unhurried ("What does it mean functionally?"):** Owner rejected the hyper-fast 36s TikTok listicle cadence (`"Stop scrolling! Look here! Look there!"`). Dispatches MUST feel like **Leda**: warm, cozy, curious, breathing (`~2.0–2.3 wps`, `45–65s`), genuinely teaching *why* the sky behaves the way it does functionally (e.g., Earth's `23.4°` tilt, *sol-stitium*, `87°` June noon vs `46°` Dec noon on Haleakalā) before grounding viewers in what to look for tonight.
- **Concrete Grounded Observer Anchors:** Prefer evocative, specific real-world sky anchors (e.g., **Haleakalā Summit, Maui, HI — `20.7097° N, 156.2533° W`**) rather than generic abstract averages.

## 2. Visual Discipline & Blender 3D First
- **Consistent Map Theme (`ASA_SMITH_1850` Archival):** Owner explicitly rejected hopping across 5 different `/heavens/` color themes in one video. Stick to **ONE cohesive map theme (`ASA_SMITH_1850` Archival)** across all live map beats in an episode.
- **Visual Variety Comes from Backdrops & Real Blender 3D Explainers:** Shift the **outer editorial frame** across chapters (`plate_01_diorama_workbench.png` sunlit parchment -> warm sunlit amber -> `art/nb_twilight_backdrop.png` deep star-vault teal) and cut to **mathematically accurate Blender 4.2 EEVEE 3D explainer animations** (with imperfect PBR gold/brass/stone textures + real Compositor `FOG_GLOW` Bloom + `0.0055` subtle Chromatic Aberration). Avoid video generation or generic static illustrations for astronomical mechanics.
- **Astronomical Accuracy in Every Frame:** Any illustrated or 3D-rendered Moon MUST match the exact computed phase illumination % and lit limb (e.g., `88%` Waxing Gibbous = bright right face with only a thin 12% dark left sliver, never a ~55% half-moon).

## 3. Technical & Compositing Pitfalls Solved
1. **Pillow `RGBA` Overwrite Bug (CRITICAL):** Calling `ImageDraw.Draw(canvas, "RGBA")` on an `RGBA` image (or drawing two overlapping translucent shapes in the same `ImageDraw` overlay) **replaces** alpha instead of compositing — causing either opaque censor bars or transparent cream holes behind caption words. **Fix:** Always use separate `draw_rgba(canvas, fn)` calls (`_paint_box` -> `_paint_hi_pills` -> `_paint_text`), verified at `6.5:1–9.4:1` WCAG contrast.
2. **Fonts on Windows `kylepc`:** `MonaSans.ttf` and `Oswald.ttf` listed in older docs do NOT exist on disk. Use verified repo fonts: `heavens/assets/fonts/EBGaramond.ttf`, `EBGaramond-Italic.ttf`, `dashboard/fonts/outfit-700.ttf`, `outfit-600.ttf`.
3. **FFmpeg & Playwright Paths on Windows `kylepc`:**
   - FFmpeg/FFprobe: `%LOCALAPPDATA%\hermes\tools\ffmpeg-9.0.1-win32-x64\bin\ffmpeg.exe`
   - Chrome: `%LOCALAPPDATA%\hermes\tools\chromium-1254\chrome-win64\chrome.exe`
   - Playwright: `%LOCALAPPDATA%\hermes\hermes-agent\.build\webapp-workspace\node_modules\.pnpm\playwright-core@1.65.0\node_modules\playwright-core`
   - Blender 4.2.3 LTS: `C:\Program Files\Blender Foundation\Blender 4.2\blender.exe` (RTX 3070 GPU)
4. **Live `/heavens/` Capture Purity:** Capture `1080x1080 @ 1x` (`frame=stage`, `fullScreen=true`, `?studioRender=1&clean=1`, `setMyAspectsOnSky(false)` + `PURE_MAP_CSS`), smart-crop `[60, 40, 1020, 1000]` -> `980x980` rounded brass-framed folio floating on `plate_01` / `nb_twilight_backdrop.png`. Always interpolate moving targets across `start -> mid -> end` snapshots and use hollow reticles so star rays stay unobstructed.
5. **Sticker Alpha Decontamination & Safe Zones:** Decontaminate parchment-matted cutouts along edges so no white halo appears over dark/twilight skies. Keep ALL badges, captions, and stickers strictly inside `x: 64..930, y: 120..1580` (cap spring overshoot `<= 1.05`). Zero em dashes (`U+2014`) or en dashes (`U+2013`). Facebook Dec 2026 external-link cap is exhausted (zero URLs in FB captions).

## 4. `/heavens/` Engine Fixes Landed (Dec 20, 2026)
- `heavens/src/ephemeris/ephemeris.js`: Upgraded solar apparent longitude to Meeus Ch. 25 + Earth-Moon barycenter reflex (`-2m 54s -> -49s` vs USNO Dec 21, 2026 solstice).
- `heavens/src/ephemeris/readings-engine.js`: Unified `liveMoment.moon` with topocentric Moon (`0.00°` parity with `visiblePlanets`, eliminating `+0.379°` parallax split).
- `heavens/src/ephemeris/truth-engine.js`: Rounded tropical arcminutes cleanly so `270.000°` displays `0°00' Capricorn` instead of `29°59' Sagittarius`.
- `heavens/src/layout/label-solver.js`: Tightened planet label search radius in both primary (`PLANET_EXTRA_RADII`) and realtime (`RAD_STEPS`) solvers so `☾ MOON (88%)` stays tightly anchored next to the Moon orb instead of drifting ~125px across constellations.
- Remaining open backlog in `qa/guided_engine_stress_report.md`: mobile `?studioRender=1` (`<=1039px`) overlay stacking (`CRITICAL-01/02`), `?clean=1` desktop fullscreen bars (`MEDIUM-01`), `window.__heavens.setObservationDateTime(iso)` helper (`MEDIUM-03`).

## 5. V6 "Smackdown" Production Recipes & Permanent QA Rules (Dec 20, 2026)
- **Evergreen Temporal Discipline:** Never use fragile relative words like `"tomorrow"` in scripts, HUD badges, or social copy when referring to a fixed astronomical date — state the actual date (`"on December twenty-first"`, `"at noon on December twenty-first"`) so the video stays temporally consistent across shares and replays.
- **Real Pathfindr Vintage 3D Relief Maps in Blender 4.2 EEVEE:**
  - Colab `.blend` files saved by Blender 5.0+ (Zstd) cannot be opened directly in local Blender 4.2.3 LTS. Instead, load the registered `_work/<edition>/blend_dem_rel_km.npy` + `blend_plinth_mask.npy` + `albedo_restored_draft.png` directly with `numpy` inside Blender 4.2 Python (`stride=2` -> `~327k` verts renders in `~1.3s/frame` on RTX 3070).
  - **Oblique Scale Rule:** Keep `4.2x` vertical exaggeration ONLY for strictly overhead orthographic shots. For oblique/3D camera glides (e.g., dropping a brass summit pin & glowing solar arcs on Haleakalā in `maui_1942`), strictly reduce vertical exaggeration to **`1.85x–2.1x`** (`1.95x` verified!) so the vintage 1942 geologic map textures and typography stay razor-sharp with ZERO vertical slope stretching.
- **Blender 3D Globe Illumination & Hold Choreography:**
  - For featured geographic anchors (e.g., Hawaii/Maui on the Earth globe), generate a dedicated emissive map (`earth_archival_emissive.png`) wired into `Principled BSDF` `Emission Color`/`Strength` + a precision-aligned 3D hammered-gold beacon pin parented to `Earth_Globe`.
  - Use `easeOutCubic` spin deceleration into an intentional **pause/hold** on the money frame (with `<= 2°` micro-drift) rather than spinning continuously past the point being taught. Always audit mechanical connections on meridian rings, gimbal shoes, and plinths so zero parts float or intersect.
- **Blender 3D iPhone 16 Pro Hero Finale with Real Shallow DoF & Live Mobile UX:**
  - Capture real live mobile `/heavens/?studioRender=1&studioSafeTop=38` UX at `1080×2340` (`432×936 @ 2.5x`, `isMobile: true`) via `scripts/capture_mobile_phone_ux.cjs` showcasing real interactions (`veiled -> figures`, real Brass Compass divider calipers across two live bodies, real mobile Bottom Sheet pop-up with `setMobileSheetDynamicFrame` reframing).
  - Scale the Blender iPhone tabletop scene to physical meters (`WORLD_SCALE ~0.095`), use an explicit `+Y` camera basis (avoiding `to_track_quat` top-down roll singularities), lock `cam.data.dof.focus_distance` per-frame onto `Phone_Screen` (`f/2.25–2.65`, `68–76mm`), and frame the iPhone strictly inside `y ≈ 316..1412 px` so top HUD and bottom captions stay ~95px clear of the screen and mobile Bottom Sheet.
- **Exact Reticle Tracking & Live-Chart Label Parity (Caught by Tier 2 QA):**
  - `capture_leda_dispatch.cjs` drives zoom/pan with `easeInOutQuint(u)`. `assemble_dispatch.py` MUST use the exact same `ease_in_out_quint(u)` in `interp_snapshot_xy()` and star-track interpolation (linear `u` causes `15–18 px` reticle lag at `u = 0.78` during zooms!).
  - Never hardcode a rounded integer Moon `%` in a HUD reticle pill right beside Pathfindr's live `☾ MOON (XX%)` label when an LST slew crosses a `.5%` boundary (`88.4% -> 88.5%` flips `88%` to `89%`). Use `"MOON · 69° E"` on the reticle pill so it never contradicts the live engine label.
