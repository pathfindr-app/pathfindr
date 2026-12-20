# Map of the Heavens — Artwork Presentation Gate & Visual QA Record

**Revision Date:** 2026-12-15 (Illuminated Tarot & Esoteric Celestial Folio Overhaul — supersedes 2026-12-14 Milestone 1 record)  
**Target Surfaces:**
- **16 × 20 in Printed Celestial Poster Plate:** `406.4 mm × 508.0 mm` (`2000 × 2500 px` clean WebGL snapshot via `engine.capturePosterDataUrl()`)
- **Desktop Illuminated Folio:** `1440 × 900 CSS px` (`2880 × 1800 @ 2×`), 3-column layout with inline-expanding side inserts (`>= 33 px` clearance from poster when expanded, `~170 px` resting clearance)
- **Mobile Illuminated Broadsheet:** `390 × 844 CSS px` (`780 × 1688 @ 2×`), Above-Poster Esoteric Crown + unobstructed 4:5 Poster + Below-Poster Tarot Folios (`0 px` horizontal overflow)

---

## 1. Design Constraints & Reference Comparison

- **References Adapted:**
  1. `output/celestial-heavens/render_drip_gold_macro.png` & Asa Smith (1850) Planisphere (`prints/` archival linework): warm burnished 22k gold foil on midnight obsidian, radial horizon graduation, 5-tier faceted star hierarchy.
  2. Harold T. Stearns USGS Hawaii Survey Plates (`prints/assets/studio/maui-1942-geology.jpg`, `hawaii-1945-geology.jpg`): clean exterior marginalia & rectangular deep-sky survey inset (`INSET A`) strictly outside the primary map face.
  3. 19th-Century Illuminated Tarot & Copperplate Engraving Plates: notched 4-corner double-hairline frames with 8-point corner rosettes, tapered gilded dividers (`──── ✦ ────`), bespoke glowing Sun & crescent Moon SVGs, and EB Garamond small-caps / italic fine lettering.
- **Map-Led Hierarchy:**
  - Poster printable face: `406.4 × 508.0 mm` (`206,451 mm²`). Sky hemisphere disc (`r = 173.8 mm`): `94,897 mm²`. Bottom-center engraved Natal Chart cartouche (`200 × 62 mm`): `12,400 mm²` (**6.0% of printable face**, well under the 28% hard ceiling; sky disc is **7.65×** the Natal block area).

---

## 2. Hard Gate Measurements

### A. Printed 16×20 Poster Typography (`EB Garamond`, zero fallback fonts)
| Element | Measured Size (mm / pt) | Horizontal Extent (`x`) | Gate Threshold | Status |
| :--- | :--- | :--- | :--- | :--- |
| `STARS VISIBLE` / Colophon Location (`MAUI, HAWAIʻI`) | `5.60 mm` (`15.87 pt`) | `[-171.0, -113.0]` / `[+121.9, +171.0]` | `>= 10 pt` | PASS |
| Colophon Location (`WINCHESTER, VIRGINIA`) | `4.50 mm` (`12.76 pt`) | `[+112.00, +171.00]` (`7.50 mm` clear of right rule) | `>= 10 pt` | PASS |
| `natal_plate_title` (`NATAL CHART`) | `4.15 mm` (`11.76 pt`) | `[-18.31, +18.31]` (inside `58 mm` rule gap) | `>= 10 pt` | PASS |
| `natal_plate_big3` (Sun · Moon · Rising) | `3.55 mm` (`10.06 pt`) | `[-42.91, +42.91]` | `>= 10 pt` | PASS |
| `natal_plate_birth` | `3.10 mm` (`8.79 pt`) | `[-24.07, +24.07]` | `>= 8.5 pt` | PASS |
| `natal_plate_planets` (Mercury..Saturn) | `3.02 mm` (`8.56 pt`) | `[-50.72, +50.72]` | `>= 8.5 pt` | PASS |
| `natal_plate_outer` (Uranus, Neptune, Pluto, North Node, MC) | `3.02 mm` (`8.56 pt`) | `[-53.47, +53.47]` | `>= 8.5 pt` | PASS |
| `natal_plate_houses` (Elemental Balance) | `3.00 mm` (`8.50 pt`) | `[-37.70, +37.70]` | `>= 8.5 pt` | PASS |

### B. Geometry & Automated Verification
- `node heavens/tests/ephemeris.test.mjs`: **8/8 PASS** (`computeSolarSystem().length === 9`, Maui stars `10/35/72/323/934 = 1,374`, GPU matrix error `4.335e-8`).
- `node heavens/tests/astrology.test.mjs`: **9/9 PASS** (10 natal bodies Sun–Pluto, True/Mean North & South Nodes, ASC/MC/DSC/IC, 12 Whole-Sign Houses, Element & Modality tallies, 17 orb-sorted natal aspects).
- `node heavens/tests/layout.test.mjs`: **ALL HARD GATES PASS** (`insetAsymmetryMm = 0.000 mm`, `mirrorSymmetryErrDeg = 0.000°`, `0` inverted bevel normals across `frameMerged` 5,952 tris, `zenithMerged` 204 tris, and `natalRulesMerged` 102 tris; rigid-mode planet conjunction `Venus/Mars/Jupiter` `0.000 mm` overlap).
- Mobile (`390 × 844 CSS px`): Essential reading/natal body copy `14–16 CSS px`, zero horizontal scroll overflow (`scrollWidth === 390`), exact `4:5` unobstructed poster slot (`374 × 468 px`, ratio `0.799`).

---

## 3. Adversarial 3-Tier QA Defects Caught & Resolved (Round 1 -> Round 2)

1. **Text Atlas Static Shelf Wipe (P0):** Upgraded `text-atlas.js` to `4096×4096` desktop / `2048×2048` mobile (`9.0 px/mm`), epoch-guarded batch retry, and transient curved-title routing. Verified **0 garbled and 0 blank labels** on post-scrub `2000×2500` print poster (`qa3_poster_print_full.png`).
2. **Colophon Collision (P0):** Constrained `colophon_loc` in `frame-geometry.js` to `x >= +112.00 mm` (`7.50 mm` clear of `+104.50 mm` Natal divider rule for `WINCHESTER, VIRGINIA` and worldwide long city names).
3. **Poster Natal Type Floor & Dropped North Node (P0):** Restored North Node & MC on poster via `formatPosterNatalCopy()`, added space before `℞`, removed redundant glossary repetition, raised all 6 lines to `8.50–11.76 pt`.
4. **Invisible Tarot Dividers & Double Stacking (P0):** Fixed `svgTarotDivider` with `gradientUnits="userSpaceOnUse"` + `<rect>` rules and hid `#st-natal-planets-divider` when Natal Folio expands.
5. **Planet Conjunction Label Pileup (P0):** Added 16-angle × 3-radius OBB collision solver inside `solveSkyLabelsRigid()`, separating `Venus`, `Mars`, and `Jupiter` cleanly in Leo (`0.000 mm` overlap).
6. **Desktop Resting Truncations & Cyan Focus Box (P0):** Widened resting rails (`236–272 px`), shortened resting Field Study header (`FIELD STUDY · ARIES` / `FIELD STUDY · M31`), widened `.top-search-input` (`192 px`), replaced cyan focus box with subtle gold hairline, and warmed `.reading-house` from cyan to gold.
7. **Field Study Inset & Jargon Cleanup (P1):** Fixed `"INSERT A"` -> `"INSET A"`, deduplicated HYG star vs ring labels (`Hamal`, `Mirach`), prioritized headline stars (`Sheratan`, `Castor`), added star/asterism clearance in `canPlace()`, preserved lowercase Greek `χ` in `h+χ · Per`, scrubbed `IAU/J2000/FOV/Tangent/Birth (0h)` jargon, reconciled Lunar Node `isRetrograde`, fixed `@media print` snapshot class & preset-aware ground, added astrolabe numeral backing & Andromeda `N` halo, and moved Desktop `Transits` inline into the right margin.

---

## 4. Proof Paths & Verified File Hashes (SHA-256)

- **Live QA Proof Set (`scratch/`):**
  - Desktop (`1440×900`): `qa3_desktop_default.png`, `qa3_desktop_natal_expanded.png`, `qa3_desktop_andromeda_inset.png`, `qa3_desktop_stars_only.png`, `qa3_desktop_transits_inline.png`
  - Print Poster (`2000×2500` & zoomed bottom crop `2000×650`): `qa3_poster_print_full.png`, `qa3_poster_natal_crop.png`
  - Mobile (`390×844`): `qa3_mobile_top_poster.png`, `qa3_mobile_below_folios.png`, `qa3_mobile_natal_detail.png`, `qa3_mobile_bottom_folios.png`
- **Source File SHA-256 Hashes:**
  - `heavens/index.html`: `5935bceac23bdd9f65eba117a33ea764dab2fa2317c7f07ca41367ec135b3df9`
  - `heavens/styles.css`: `dc34a02631f5fd6d7b3accd3234674236a467e682adfde0e262a88259a49235f`
  - `heavens/src/app.js`: `b56e61119f9a6ef784d7e5fd57bbb059aab7b3ecff8d7d0e35c9515fb7aee696`
  - `heavens/src/layout/frame-geometry.js`: `41d9ebb7a16a1b5d981683236402852d08c9befb83d4015e7a464c27cb2f4f7b`
  - `heavens/src/layout/text-atlas.js`: `ca364bc1863748b5ffa35343a1d06667f2853344fdf2e675851e0a613eaebcf9`
  - `heavens/src/ui/esoteric-glyphs.js`: `b086cf0b40f88d6c5b88d3223a46c9a84f97eee27f50cfccac10155dc82cc1e8`
  - `heavens/src/data/esoteric-lexicon.js`: `5fcd4149e66cabf9a6fe6e95b0ed32295d3ce480d77eef35ffa43d61734b96ac`

**Gate Decision:** **PASS for owner review** (QA Tier 3 `qa-tier3-enforcer` signed off 2026-12-15 after full 11-proof Round 2 pixel inspection, `ARTWORK_PRESENTATION_GATE.md` measurement audit, SHA-256 hash verification, and 3/3 automated test suites passing).

---

## 5. Round 4 / Round 5 Update (2026-12-16) — Locked Continuous Looping, 60fps Performance & Playable On-Map Sky Demos

- **QA Tier 3 Sign-Off (`qa-tier3-enforcer`):** **`PASS — CLEARED FOR OWNER REVIEW`** after fixing 100% of Tier 1 (`C1–C4`, `M1–M3`, `m1–m4`) and Tier 2 (`T2-R4-1`–`T2-R4-12`) VETO items and re-auditing all 7 fresh `qa7_*.png` proofs.
- **Verified Upgrades:**
  - **Locked Continuous Looping Playback:** Starts running/looping by default; clicking `Transits`, `Active Transits`, `Retrograde` alerts, or switching `1D / 7D / 30D / 1Y` preserves running playback and continuous time (`3.8d -> 1D -> 7D -> 3.8d`); scrubber release resumes cleanly.
  - **60fps Zero-Flicker Pipeline:** Dual static (`4096×4096`, `0` uploads during 7D playback) + mini dynamic (`1024×256` non-mipmapped, 60fps `planet_moon` quad motion + 450ms stationary frame cache), `0.05°` sub-pixel Ecliptic/boundary lock with in-place `BufferAttribute` updates, `2× MSAA` + `0.5×` bloom scale, 4-tri Milky Way stipples & 2-tri smooth-bevel constellation ribbons (`964k -> 385k` triangles, `~58 fps` median frame pacing), and zero 60fps DOM thrashing.
  - **Playable On-Map Sky Demos (`heavens/src/render/sky-demo-layer.js`):** Interactive on-sky Retrograde S-Loop (true cusp detection, synced 4-phase chips, working 3D `Pause Tour`, honest schematic vs live labeling), all 5 Aspects (`0°/60°/90°/120°/180°`, 15°/30° Ecliptic ticks, zero fake Zenith spokes, visible-hemisphere 180° arc), Lesson IV 30° Tropical Precession bands (`precessionMatrix^T` `< 0.000002°` Ecliptic alignment), Lesson V Live Natal Transit Web (`0 NaN` beams), Lesson VI honest Elemental Grand Trines, inline zero-overlap `#sky-demo-stage` docking (left gutter on Desktop, below poster on Mobile) with full Archival & Gilded theme parity, and clean `capturePosterDataUrl()` hiding demos during print export.
- **Round 5 Proof Set (`scratch/`):** `qa7_desktop_transit_beam.png`, `qa7_desktop_natal_transits.png`, `qa7_desktop_retrograde_demo.png`, `qa7_desktop_elements_demo.png`, `qa7_desktop_archival_demo.png`, `qa7_print_export_during_demo.png`, `qa7_mobile_natal_transits.png`.
- **Round 5 Source SHA-256 Hashes (`?v=20261216g`):**
  - `heavens/index.html`: `5fa24cfe7e85452186bdd4148707a1df5bd58c7c1be9f5b4e371218186ffc9ab`
  - `heavens/styles.css`: `2d2a7ee51509bcc617c6d68cfe5a58daed11972e7a4489a06f7bb4d19eacbfc4`
  - `heavens/src/app.js`: `825317d4bf161c0e4715cb41a743bfd3402000936b4995db0c2d2b3b09b9a608`
  - `heavens/src/render/sky-demo-layer.js`: `71cfd9ee38cf1c35f3ca6683922671086825bb55e6c3ca4789904f07aa6459b2`
  - `heavens/src/render/engine.js`: `980d8904f9b52463eb4c915d18e0d0203a861f15f9a8dd6b16e777190bc60c2b`
  - `heavens/src/layout/layout-renderer.js`: `2a96ab6f5e77f2581042495dcaf85edc8e337c11ab308a9fea1e67d8b4f87dd4`
  - `heavens/src/layout/text-atlas.js`: `cf50b670a3115c3db2d67ef98c21635e9c6a904cb7d40deabef632bb81ea6539`
  - `heavens/src/ui/stearns-margins.js`: `67a8f90ac2e20c239d633cd75601cb55a8256479c695a092c5bbcb085a665259`
  - `heavens/src/ui/cluster-inset.js`: `a21459e3c59a930213b8537178c3b3f29f9c86eb01495ee2666ad2e7f9102e98`

---

## 6. Round 6 Update (2026-12-16) — Permanent WebGL Flicker/Tearing Fix, Box-Free Esoteric UX & Full-Screen Voiced Guided Experience

- **QA Tier 3 Sign-Off (`qa-tier3-enforcer`):** **`PASS`** (after Tier 1 `fd17d852` 15-defect VETO + Tier 2 `40ad3507` 10-defect VETO + Round-3 polish fixes, independent source audit, and full 9-proof pixel inspection).
- **WebGL Flicker, Black Screen Tearing & Star Glare Root-Cause Fixes (Apple Silicon ANGLE Metal WebGL 2.0):**
  1. Eliminated `EffectComposer` MSAA (`samples: 0`) in `bloom.js` so Three.js r160's `gl.invalidateFramebuffer` + `UnrealBloomPass` additive re-bind no longer causes Apple Metal TBDR black tile tearing across Figures / Veiled / Pure Stars. Re-applied `bloomScale = 0.5` immediately after `composer.addPass(bloomPass)` and restored crisp `2.0×` Retina DPR.
  2. Added portable GLSL ES 1.00 / Metal `NaN` / `Inf` / negative-channel sanitizer to `UnrealBloomPass`'s high-pass filter (`bloom.js`) so no bad pixel can ever bloom into flashing black blocks.
  3. Eliminated every `pow(negative, fractional)` and inverted `smoothstep(edge0 > edge1)` UB call across `foil-ink.glsl.js`, `paper.glsl.js`, `constellation-layer.js`, `planet-meshes.js`, `milkyway-layer.js`, `sky-demo-layer.js`, `text-atlas.js`, `layout-renderer.js`, and `knockout-layer.js`, plus clamped lit/blended fragment outputs via `max(..., vec3(0.0))` and added `forceSinglePass: true` to transparent `DoubleSide` materials.
  4. Tamed zoomed-out star glare & twinkling via area-conserving `subPixCov`, stronger zoomed-out normal flattening + roughness broadening, and pre-/post-holo HDR soft knee across all star tiers (`foil-ink.glsl.js`).
  - **Measured Result (Apple M1 Chrome):** `42.7 ms/frame (23 fps)` with intermittent black tiles -> **`2.27–10.33 ms/frame (97–120 fps)`**, **`0%` pure black tiles**, **`0` glare white blowouts** at `0.82×` zoom, **`0` console/WebGL errors** across all 9 preset × veil combinations.
- **Minimal Box-Free Esoteric UX & Full-Screen Voiced Guided Experience:**
  - Removed all boxed cards/containers across desktop and mobile while preserving Indigo / Gilded Obsidian (pure 22k gold UI accents) / Archival Rag aesthetics and EB Garamond typography.
  - Compact 2-line mobile crown leads with Color Scheme (`INDIGO · OBSIDIAN · ARCHIVAL`), then `TONIGHT · BIRTH SKY` + `FIGURES · VEILED · STARS`.
  - Timeline (`#studio-rail`) owns all time spans (`6 HOURS · 24 HOURS · 7 DAYS · 30 DAYS`) across both Tonight and Birth Sky modes, with clean SVG Play/Pause glyph toggling via `.style.display`.
  - Mobile 3-tab nested switcher (`RIGHT NOW ✦ MY CHART ✦ ▸ GUIDE`) collapsed mobile scroll height from **`5,805 px` -> `1,452 px`** with zero page-jumping and `>= 36 px` tap targets.
  - Astrology-first `RIGHT NOW FOR YOU` personal transit feed + ambient personal aspect beams on Tonight's Sky (auto-suppressed in `Pure Stars` veil mode); genuine natal aspects shown in `Birth Sky`; astronomy / star-field study (`SKY & ASTRONOMY`) nested cleanly in `<details>`.
  - Full-Screen Voiced Guided Sky Experience (`#guided-tour-overlay`) with Web Speech API narration, serif captions, live 3D sky demos on circular `stage` framing (`engine.setGuidedTourFraming(true)`), `Voice On / Muted`, `Play / Pause`, `Prev / Next`, and zero horizon overlap on desktop and mobile.
- **Automated Test Suites (Post-Final-Edit):**
  - `node heavens/tests/ephemeris.test.mjs`: **8/8 PASS**
  - `node heavens/tests/astrology.test.mjs`: **9/9 PASS**
  - `node heavens/tests/layout.test.mjs`: **ALL PASS** (`14.08 ms`, `0` collisions)
- **Round 6 Proof Set (`scratch/`):** `qa_r3_desktop_indigo.png`, `qa_r3_desktop_pure_stars.png`, `qa_r3_desktop_obsidian.png`, `qa_r3_desktop_archival_birth.png`, `qa_r3_desktop_guided.png`, `qa_r3_desktop_macro3q.png`, `qa_r3_mobile_top.png`, `qa_r3_mobile_birth.png`, `qa_r3_mobile_guided.png`.
- **Round 6 Source SHA-256 Hashes (`?v=20261216k`):**
  - `heavens/index.html`: `ad6656f00dea5caf071604e7380958ba69fe33313db91e8f3b83886ca16760e9`
  - `heavens/styles.css`: `25a69005f18b263e5d5b59f776cb5b85cbff6a561c22b9d4953bd2dfd06dd7d0`
  - `heavens/src/app.js`: `b96df230321d66673bf76e887d431af60ab844d0c3b5fd078c2767dc69aae65c`
  - `heavens/src/ui/stearns-margins.js`: `658eea76a115e1638f9da8b6a7262ddaab52aadfcf63fc66679a280e3f0f8d2c`
  - `heavens/src/render/bloom.js`: `7a830e96116e9216575786888ed506bab8b5253bce62d8eb6dc977ef9b651410`
  - `heavens/src/render/engine.js`: `e1db03288dc722dc5734301ab1f82c026f5bb0f8b0791c0f978b2a639065fa0f`
  - `heavens/src/render/shaders/foil-ink.glsl.js`: `1073e200ba2bbb5f034d6eaa7ca7f70cd2753acf7f125f6cafc27c00981cd64d`
  - `heavens/src/render/shaders/paper.glsl.js`: `b01a4bc1c71ddc77217961012c783b0c0d2b29a179df2651ca84231f74b5e16b`
  - `heavens/src/render/constellation-layer.js`: `c25c57d4423f9de85fbd79646222c5f3773e22a497563518aca274ba7ae766ab`
  - `heavens/src/render/planet-meshes.js`: `4cafb77f630f8f445aebf433427a3d5184f33f93ebe012236962b0adfa7cbb0f`
  - `heavens/src/render/milkyway-layer.js`: `67448738b61554050e7be88b4f985f09040c17763d39c69e6fa2cc7e7458635d`
  - `heavens/src/render/sky-demo-layer.js`: `54542bf3d4b3b5e2855afba5aef128f057918d2d964e889c5bb313d0d63fa926`
  - `heavens/src/data/astrology-primer.js`: `76d57be5f4a73e80e536dcd97bebdbce41fe189d2c74306fb8fabf5df808ea0f`

---

## 7. Round 6B Update (2026-12-16) — Locked Astrolabe Studio Voice (`Leda`) & Clean Print Plate Studio

- **Locked Astrolabe Narrator Voice (`heavens/assets/audio/guide/`):**
  - Synthesized all 23 Guided Tour narration clips (`basics_1.mp3` .. `elements_4.mp3`, `3.90 MB` total, `242.09 s` runtime) using the exact locked voice from *Instruments of the Sky* Episodes 01 & 02 (**`gemini-3.8-flash-tts`, voice `Leda`**, normalized via `ffmpeg` EBU R128 `-14.2 LUFS / -1.4 dBTP`, 24 kHz mono 128 kbps MP3) via `scripts/generate_heavens_guide_audio.py`.
  - Wired into `heavens/src/app.js` with preloading of the next step, synced Play/Pause/Mute/Prev/Next/Exit controls, and seamless Web Speech fallback. Verified 23/23 clips return HTTP `200` and decode cleanly in Chrome (`basics_1.mp3` = `14.40 s`, `0` console errors).
- **Clean Print Plate Studio (`#print-studio-overlay` + `engine.setCleanPrintMode()`):**
  - Clicking `PRINT PLATE` (desktop top bar, mobile crown `Print`, or `Location & Settings`) enters a minimal, box-free Print Studio stripping **100% of cyan aspect beams, cyan tracking markers, gold birth diamonds, guide overlays, retrograde glowing rings/trails, focus dimming, holographic cyan rim scatter, planet markers, and bottom natal inscription by default** — leaving strictly constellations, stars, grid/great circles, horizon frame, `STARS VISIBLE`, and arched title + location name.
  - Includes live hairline toggles for Finish (`Indigo · Obsidian · Archival`), Sky Veil (`Figures · Veiled · Pure Stars`), optional `Planets: Off/On` and `Natal Text: Off/On`, plus `Download PNG` (`2000×2500`) and `Print 16×20`.
- **Visual Proofs (`scratch/`):** `qa_r4_print_studio_indigo.png`, `qa_r4_print_studio_archival.png`, `qa_r4_print_studio_mobile.png` (`0` console errors across desktop & mobile).
- **Automated Tests:** `ephemeris.test.mjs` (**8/8 PASS**), `astrology.test.mjs` (**9/9 PASS**), `layout.test.mjs` (**ALL PASS**, `10.15 ms`).

---

## 8. Round 7 Update (2026-12-16, `?v=20261216m`) — Zero-Shimmer Milky Way, Full-Screen Pure Sky, Ephemeris Cartouche & Choreographed Guided Tour

- **Milky Way & Dense Cluster Anti-Shimmer (`milkyway-layer.js`, `foil-ink.glsl.js`):**
  - Expanded zoomed-out Milky Way stipples above Nyquist (`minR = uMetersPerPixel * mix(0.95, 2.15, zoomOutFade)`) with smooth Gaussian cloudlet falloff (`exp(-3.1 * r²)`), true energy-conserving coverage (`areaCov^0.86`), zeroed world-space ink grain/bump during sky motion, broadened roughness (`0.94`), and pre-Bloom luminance cap (`0.88`) — eliminating shimmer in the dense Perseus–Cassiopeia–Andromeda Milky Way band.
  - Added sub-pixel Gaussian AA edge (`exp(-2.8 * r²)`) and `1.48 px` Nyquist floor exclusively for sub-pixel Tier-4/5 pinpoint stars (`foil-ink.glsl.js`) while keeping Mag 1–3 sunbursts crisp.
- **Full-Screen Mode Pure Sky & Layer Controls (`index.html`, `styles.css`, `app.js`):**
  - Added floating hairline Full-Screen HUD (`#fs-control-bar`) with `Figures · Veiled · Pure Stars`, `✦ Aspects`, `Indigo · Obsidian · Archival`, **`Hide UI`** (`H`), and `Return ×`. Clicking `Hide UI` completely hides `#studio-rail` (all bottom UI) and top controls, leaving only a whisper-quiet corner eye button.
- **Clean Print Plate Preload Defaults & `EPHEMERIS` Cartouche (`app.js`, `engine.js`):**
  - Clean Print Studio now preloads with `Planets: On` and `Ephemeris / Natal Text: On` by default (still stripping 100% of cyan aspect beams, tracking rings, gold birth diamonds, retrograde halos, focus dim, and cyan rim scatter).
  - Viewing a current/non-birth date now engraves an authentic **`EPHEMERIS`** bottom-center cartouche (`DEC 15, 2026 · MAUI · 20°48' N · 156°20' W`, live Sun/Moon/Phase, classical & outer planets with `℞`, Julian Day, and Sky Balance) matching the exact copperplate symmetry of `NATAL CHART` with zero static-atlas thrash during playback.
- **Narration-Synchronized Guided Tour (`sky-demo-layer.js`, `app.js`):**
  - Lesson I prioritizes **Jupiter** / **Venus** (matching Leda's narration instead of Mercury), keeps the planet glowing inside its 30° zodiac bracket on Step 2, draws a full **12-House Golden Horizon Wheel** (`mode: "houses"`) on Step 3, and picks guaranteed visible above-horizon aspects on Step 4; Lesson II Step 3 isolates **Moon, Jupiter & Saturn**; Lesson V Step 2 adds a 24° gold precession drift bridge + isolates the offset IAU constellation; Lesson VI isolates each element's 3 zodiac constellations.
- **Visual Proofs (`scratch/`):** `qa_r5_tonight_ephemeris.png`, `qa_r5_fullscreen_hud.png`, `qa_r5_fullscreen_puresky.png`, `qa_r5_print_defaults.png`, `qa_r5_guide_step1_planet.png`, `qa_r5_guide_step2_sign.png`, `qa_r5_guide_step3_houses.png`, `qa_r5_guide_step3_houses_verified.png` (`0` console errors; `ephemeris` 8/8, `astrology` 9/9, `layout` ALL PASS `8.64 ms`).

---

## 9. Round 8 Update (2026-12-16, `?v=20261216r`) — Brass Drafting Compass Choreography, Guided Finale & Permanent Static Text Atlas Fix

- **Root-Cause Fix for Missing Top/Bottom Frame Text on Tonight's Sky (`text-atlas.js`, `layout-renderer.js`, `app.js`):**
  - Routed per-day changing `natal_plate_*` (`EPHEMERIS` / `NATAL CHART`) lines into an upgraded `2048×512` `dynTextAtlas` (`DYNAMIC_LABEL_IDS`) with immediate cartouche change flushing and 3-attempt shelf-wrap protection so the main static `textAtlas` stays at **`staticEpoch === 0` permanently** (verified across 45 days of `30d` scrubbing + `Birth <-> Tonight` + re-entrant Guide open/close).
  - Guarded `openGuidedTour()` against re-entrant clicks overwriting `prevLayoutMode` with `"stage"`, and ensured `closeGuidedTour()` always restores `"plate"` cleanly.
- **Refined Delicate Astrolabe Linework & Animated Brass Drafting Compass (`sky-demo-layer.js`):**
  - Slimmed all `sky-demo-layer.js` beams, sector bands, and ticks by ~50–60% into crisp engraved hairlines (`0.00018–0.00028 m`, `1.85×` subtle halo) and added `addDraftingCompass()` (19th-century brass calipers with hinge finial & calibrated protractor arc sweeping live `0° → 30°`, `0° → 60°`, `0° → 90°` with right-angle `┐`, `0° → 120°`, `0° → 180°`) plus `addSpotlightReticle()` and clockwise animated 12-House sweep.
- **Audio-Timestamp-Synced Guided Tour Choreography & Closing Finale (`app.js`, `index.html`, `styles.css`, `outro_1.mp3`):**
  - Synchronized live multi-beat cues directly to `guidedAudio.currentTime` (`basics_1` all planets -> Jupiter -> Venus -> lock; `basics_4` 120° Trine -> 90° Square -> 180° Opposition; `transits_1` gold birth diamonds -> cyan live planets -> sweeping transit beams; `transits_3` Moon + 13.2° daily arc -> Jupiter & Saturn; `elements` sequential constellation flashing).
  - Synthesized `outro_1.mp3` (`10.65 s`, Leda) and added graceful **`GUIDE COMPLETE · YOUR SKY IS READY`** finale with `Explore Tonight's Sky · Open Birth Sky · Replay Guide`.
- **Visual Proofs (`scratch/`):** `qa_r6_compass_30deg.png`, `qa_r6_compass_90deg.png`, `qa_r6_guide_finale.png`, `qa_r6_after_guide_tonight.png` (`staticEpoch === 0`; `ephemeris` 8/8, `astrology` 9/9, `layout` ALL PASS `5.68 ms`).

---

## 10. Round 9 Update (2026-12-16, `?v=20261216ad`) — Guided Instrument Engine V3, Exterior Instrument Collar, Locked-Bezel Aperture Zoom & 3-Tier Adversarial QA Sign-Off

- **Codified Architecture Spec (`heavens/GUIDED_INSTRUMENT_SPEC.md`):**
  - Codifies the declarative Lesson / Step / Beat schema (`camera`, `collar`, `portal`, exact Leda audio timestamps), locked-bezel Aperture Lens Zoom (`1.0× → 2.4×`), core-facing Exterior Instrument Collar geometry, unified In-Circle Mechanical Portals, and mandatory 3-tier adversarial QA gates for all future lessons.
- **Prominent Guide Entry & Bulletproof Transport (`index.html`, `styles.css`, `app.js`):**
  - Added prominent framed `▸ GUIDE` button on Desktop `#top-bar` (`72×24px`, cohesive with sibling UI swarm's `Archival` default / `Indigo` / `Obsidian` themes) and Mobile `#mobile-crown-subrow` (`61×36px`, `0px` horizontal overflow at `390px`).
  - Hardened transport: `Prev` strictly disabled (`aria-disabled="true"`) on Lesson I Step 1 (no backward wrap to Lesson VI), pause -> wait -> play resumes cleanly (`0s` paused drift, `+0.84s` resume delta), and live pace selector (`0.85× · 1× · 1.25×`) scales audio `playbackRate` and animation timing together.
- **Locked Outer Circle + Smooth Ease-In/Ease-Out Aperture Camera (`src/ui/guided-camera.js`, `src/render/engine.js`, `src/app.js`):**
  - External circular bezel stays pixel-locked (`collarW === 575px`, `discRadiusPx === 219px`, `deltaPx === 0`) while the starfield zooms smoothly up to `2.35×` (`easeInOutQuint`) clipped cleanly inside the aperture; `bottomBreathY * invZ` keeps zoomed views centered with zero South Horizon exposure; `aspect_hinge` framing bounds all three vertices `{ lonA, lonB, visibleEclipticPole }` inside `r <= 0.78`.
- **Precision Engraved 7-Mode Exterior Instrument Collar & Unified In-Circle Mechanical Portals (`src/ui/guided-instrument-collar.js`, `src/ui/guided-tour-board.js`, `src/ui/guided-tour-data.js`):**
  - Added 7 core-facing upright collar modes (`dual_layer`, `degree_tracker`, `houses_dial`, `aspect_vernier`, `pace_compare`, `precession_dial`, `element_triad`) synced 1:1 with live sky geometry (including 12-house Ascendant spoke lock, Mercury-drive × Gemini/Taurus modifier arcs, guaranteed visible Jupiter & Saturn indicators in `L2S3`, and `-21.3°` / `1372 CE` precession agreement).
  - Unified all 3 in-circle mechanical portals (`planetary_pace`, `aspect_hinge` 0° Conjunction unison convergence, and `retrograde` heliocentric orrery).
  - Locked all 6 lessons / 24 steps / 71 beats to exact word-level timestamps transcribed from all 24 Leda MP3 clips (`gemini-transcribe-1`).
  - Wired Field Notebook click-to-retrigger on legend items, mini-diagram, formula pill (`360° ÷ 6 = 60° · SEXTILE`), and scrubber beat ticks — working even while paused.
- **3-Tier Adversarial QA & Automated Suites (`PASS`):**
  - Audited across 18 desktop (`1440×900 @ 2×`) and mobile (`390×844 @ 2×`) Metal WebGL2 Playwright captures by `qa-tier1-prompt-auditor` → `qa-tier2-meta-auditor` → `qa-tier3-enforcer` (initial VETOs resolved across 2 passes; final QA Tier 3 binding verdict: **PASS**, `errors: []`, `deltaPx: 0`, `dockTop >= collarBottom + 50px` on 15/15 desktop states, `slotClip: "none"` post-close).
  - All 3 automated test suites pass cleanly: `ephemeris.test.mjs` **8/8** (`grat=0.989ms/f`), `astrology.test.mjs` **9/9**, `layout.test.mjs` **100% hard gates** (`12.20ms`, `0` collisions).


---

## 11. Round 10 Update (2026-12-16, `?v=20261216af`) — Module 1 (`I · BASICS`) Ground-Up Astrology & Sky 101 Rebuild

- **Dedicated Beginner 101 Pedagogy & Narration (`astro-101-researcher` + `pedagogy-101-critic`, `basics_1.mp3`–`basics_6.mp3`):**
  - Rebuilt Lesson I into a 6-step progressive 101 arc tailored for daily Sun-sign readers: Step 1 (*Beyond Your Sun Sign* — Gold Diamonds vs. Blue Rings), Step 2 (*The Planets · Your Cast of Characters*), Step 3 (*The 12 Signs · Planet = What, Sign = How*), Step 4 (*Your Rising Sign & 12 Houses · Where*), Step 5 (*What Is an Aspect? Meet the Sky Compass*), and Step 6 (*Harmony, Action & Balance → 4 Keys Finale*).
  - Synthesized 6 fresh studio Leda clips (`basics_1.mp3` `27.74s` .. `basics_6.mp3` `31.80s`) and locked every beat timestamp against `gemini-transcribe-1` word-level JSON transcripts.
  - Eliminated unintroduced jargon (`Ecliptic`, `Air/Earth`, `orb`) across narration, exterior collar, pinned callouts, and mini-diagrams, and unified wording (`◎ BLUE RINGS · LIVE PLANETS TONIGHT`).
- **On-Sky Pinned Callout Pills & Zero-Inversion Progressive 2D Sky Compass (`guided-instrument-collar.js`, `app.js`, `guided-tour-board.js`):**
  - Added `renderPinnedSkyCallouts` inside the `531px` circular sky aperture with smart de-collision and copperplate pills labeling every illuminated planet, golden track, Eastern Horizon lock, 4 Cardinal Houses, and 4-Keys Finale.
  - Upgraded `renderAspectHingePortal` with progressive `storyStage` storytelling (`intro` → `earth` → `gold_arm` → `blue_arm` → `arc_chords` → `trine` → `square` → `opposition`): `EARTH / You stand here` at center, `◆ BIRTH SUN · CORE DRIVE` permanently anchored at 12 o'clock (zero flipping/inversion), and `◎ LIVE JUPITER · GROWTH` gliding smoothly clockwise across `120° Trine`, `90° Square`, and `180° Opposition`.
  - Lifted desktop guided framing (`bottomBreathY = -0.072`), tightened lower dock padding, and capped inward needle tails so every exterior rim label (`IV HOME`, `VENUS · 219° · 9° SCORPIO`, `◎ BLUE RINGS · LIVE PLANETS TONIGHT`) clears both pointer needles and `"Tap outside the circle for full starfield"`.
- **QA Tier 3 Binding Verification (`PASS`) & Unit Suites:**
  - `qa-tier3-enforcer` pixel-audited all 22 Retina captures (`qa_m1_101/01..22`, desktop `1440×900 @ 2×` & mobile `390×844 @ 2×`), verified `S2_fixedStarfieldDelta === 0`, `S3_fixedStarfieldDelta === 0`, `mobile.scrollWidth === 390`, `errors: []`, and all 6 Leda MP3 clips, issuing a binding **PASS**.
  - All 3 automated suites pass: `ephemeris.test.mjs` **8/8**, `astrology.test.mjs` **9/9**, `layout.test.mjs` **ALL HARD GATES PASS**.


---

## 12. Round 11 Update (2026-12-16) — Full 6-Module Kyle-Chart 101 Course (25 Steps + Outro) & Real 2026 Transit Date Engine

- **Complete 6-Module Beginner 101 Curriculum Anchored to Kyle's Real Chart (`June 20, 1991 · 8:30 AM EDT · Winchester, VA`):**
  - Rewrote and synthesized all **26 studio Leda MP3 clips** (`basics_1..6`, `transits_1..3`, `aspects_1..5`, `retrograde_1..4`, `precession_1..3`, `elements_1..4`, `outro_1` — `729.1s` total, `0` errors) and locked every beat timestamp to `gemini-transcribe-1` transcripts in `heavens/src/ui/guided-tour-data.js`.
  - Replaced abstract textbook math with concrete real-life explanations using Kyle's actual placements (`28° Gemini Sun H11`, `14° Libra Moon H3`, `2° Leo Rising H1`, `12°–14° Leo Venus/Mars/Jupiter H1`, `Capricorn Uranus/Neptune`, `Cancer Mercury`, `Scorpio Pluto`; Fire 5 / Air 3 / Earth 2 / Water 2).
- **Dynamic 2D Sky Compass ↔ Real 2026 Star Map Engine (`app.js`, `guided-instrument-collar.js`, `guided-tour-board.js`):**
  - Added declarative `beat.realDate` (`applyGuidedRealDate` / `restoreGuidedRealDateIfActive`) jumping the real 3D WebGL sky engine to 6 astronomically verified `< 0.17°` orb 2026 dates on Kyle's chart:
    - `Aug 25, 2026` (`0.04°` exact `0° Conjunction`: Live Jupiter `12° Leo` onto Kyle's Birth Venus & Jupiter `13° Leo` H1)
    - `Sep 6, 2026` (`0.07°` exact `60° Sextile`: Live Jupiter `15° Leo` to Kyle's Birth Libra Moon `14° Libra` H3)
    - `Sep 21, 2026` (`0.08°` exact `90° Square`: Live Sun `29° Virgo` to Kyle's Birth Gemini Sun `28° Gemini` H11)
    - `Oct 27, 2026` (`0.12°` exact `120° Trine`: Live Venus `29° Libra` to Kyle's Birth Gemini Sun `28° Gemini` H11)
    - `Nov 6, 2026` (`0.08°` exact Fast Moon pass over Kyle's Birth Libra Moon `14° Libra` H3)
    - `Dec 20, 2026` (`0.17°` exact `180° Opposition`: Live Sagittarius Sun straight across from Kyle's Gemini Sun — 6 months opposite his birthday)
  - Fixed Live Jupiter clockwise glide animation in `renderAspectHingePortal` (`35° → 120°` quadratic ease-in-out on `basics_5` Beat 4, plus `0° Conjunction` & `60° Sextile` progressive stages across Module III).
  - Upgraded `buildElementTriadMode` to place `triad.title` dynamically at the exact midpoint of the largest open projected gap between the 3 signs (eliminating stereographic label overlap), and synced `updateGuidedDiagramOnly` with `beat.realDate`.
- **QA Tier 3 Binding Verdict (`PASS` ✅):**
  - Audited across 20 Retina captures (`scratch/qa_all6_kyle/01..20`, desktop `1440×900 @ 2×` & mobile `390×844 @ 2×`), verifying `glideProof.moved === true` (`41° → 120°`), `mobile.scrollWidth === 390`, `errors: []`, and all 26 Leda MP3 clips (2 initial P0 VETOs resolved & re-verified).
  - All 3 automated suites pass: `ephemeris.test.mjs` **8/8**, `astrology.test.mjs` **9/9**, `layout.test.mjs` **ALL HARD GATES PASS** (`avg 3.39 ms`).
  - Shared-file lock handed off cleanly to peer Themes agent (`3d7e41d7`) & Onboarding agent (`52a7eadd`) for unified production deployment.
