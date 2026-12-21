# Leda Sky Dispatches: Multi-Agent Team Charter & QA Gate

Every Leda Sky Dispatch episode is built by a dedicated studio team coordinated inside the Leda Sky Dispatches conversation. Agents operate on shared files inside `video-studio/leda-sky-dispatches/episodes/<dispatch-id>/` and must clear a **Mandatory 3-Tier Adversarial QA Gate** before any MP4 is presented for publishing.

---

## 1. Studio Team Roster

| Role | Recommended Subagent Type | Owns | Concrete Deliverables |
|---|---|---|---|
| **Showrunner & Sky Truth Architect** | Coordinator (main agent) | Event selection, Code-First astronomical truth verification, functional educational scripting, final sign-off, updating `LESSONS_LEARNED.md` | `dispatch.json`, `SCRIPT_AND_BEAT_SHEET.md`, verified `truth_receipt.json` computed directly from `heavens/src/ephemeris/` |
| **Video-Studio Heritage Liaison** | `research` | Auditing `video-studio/` & `social-studio/` conventions so Dispatches stay cohesive with *Instruments of the Sky* | `heritage_brief.md` (palette hexes, verified local font specs, approved `audio-beds/`, banned asset checklist, safe zones, platform link caps) |
| **Leda Voice & Timing Director** | `self` | Synthesizing authentic **Voice `Leda`** (`gemini-3.8-flash-tts` + `gemini-transcribe-1` via `heavens/server/gemini-audio.cjs`), auditing calm educational pacing (`~2.0–2.3 wps`, breathing room, zero rushed listicles), layering ASMR brass/chime/paper SFX, and ducking Lyria score to `-24 LUFS` | `audio/vo_leda.wav`, `audio/word_timestamps.json`, `audio/sfx_cue_sheet.json`, `audio/master_mix.wav` (`-14.0 LUFS`, `<= -1.2 dBTP`) |
| **Blender EEVEE 3D Explainer TD** | `self` | Building & rendering mathematically/astronomically exact 3D explainers on `kylepc` RTX 3070 (`Blender 4.2.3 LTS`, `BLENDER_EEVEE_NEXT`, `blender_lookdev_kit.py`) with imperfect PBR gold/brass/stone textures + mandatory Compositor `FOG_GLOW` Bloom + subtle Chromatic Aberration (`dispersion 0.0055`) | `blender/render_*.py`, `blender/preview_lookdev.png` (visually inspected first!), `blender/<beat_id>_eevee.mp4` (`1080x1920 @ 24fps`) |
| **Leda Live-Map & Guided Engine Capture TD** | `self` | Capturing deterministic 24fps `/heavens/?studioRender=1` footage locked to ONE cohesive Archival theme (`ASA_SMITH_1850`), solving real observer date/time & per-frame target coordinates, and stress-testing the engine | `captures/map_beats/*.mp4`, `captures/capture_manifest.json`, and **`qa/guided_engine_stress_report.md`** |
| **Editorial Backdrop & Cutout Artist** | `image-generator` + `self` | Generating cohesive editorial frame backdrops (`sunlit`, `warm_solstice`, `twilight_teal`) + alpha-decontaminated cutout emblems (strictly astronomically verified Moon phase, zero AI text, zero AI diagrams) | `art/nb_*.png` |
| **Social Compositor & Motion Editor** | `self` | Assembling `1080x1920` 24fps master via Python/PIL (3-layer `draw_rgba` compositing) + FFmpeg: Archival live map hero + Blender EEVEE 3D explainers + editorial backdrop transitions + hollow glowing reticles + word-synced captions + 8-frame QA contact sheet | `edit/<dispatch-id>_master.mp4`, `qa/<dispatch-id>_contact_sheet_8f.png`, `qa/ffprobe_loudness.json` |

---

## 2. Execution Pipeline (Parallelized for Fast Same-Day Launch)

1. **Phase 1: Truth & Heritage Sync (Parallel)**
   - Coordinator computes real astronomical truth for the target date/time/cities via Node (`heavens/src/ephemeris/` + `scene-directive.js` fail-closed VETO).
   - **Heritage Liaison** audits `video-studio/STUDIO_RULES.json`, `STUDIO_BIBLE.md`, `episodes/01-astrolabe/`, `style-plates/`, and `audio-beds/` and returns exact asset paths and visual/caption continuity notes.
2. **Phase 2: Beat Sheet & `dispatch.json` Lock**
   - Coordinator locks a tight 28 to 42s script (75 to 105 words, zero em dashes) with explicit 1.8 to 3.0s micro-hooks, exact map states (`preset`, `datetime`, `lat/lon`, `cameraZoom`, `targetEntity`, `layerMode`), top/bottom Nano Banana pop-ins, glowing indicator coordinates, and SFX cues.
3. **Phase 3: Parallel Asset Production (All 3 Tracks Run Simultaneously)**
   - **Audio Director** generates Leda VO + exact word timestamps FIRST (takes ~30s), then locks exact beat durations so Map Capture and Compositor cut directly to the waveform!
   - **Nano Banana Art Designer** generates bright editorial cutouts & vignette plates in parallel.
   - **Leda Capture TD** runs deterministic 24fps Playwright capture of `/heavens/?studioRender=1` synced to the locked beat durations AND writes `qa/guided_engine_stress_report.md`.
4. **Phase 4: Assembly & Mastering**
   - **Compositor** renders word-highlighted captions (PIL + `EBGaramond` / `MonaSans`), composites live map + top/bottom Nano Banana stickers + glowing animated indicators + SFX-synced transitions, masters to `-14.0 LUFS` / `<= -1.2 dBTP`, and extracts an 8-frame contact sheet (`qa/<dispatch-id>_contact_sheet_8f.png`) plus per-beat inspection frames.
5. **Phase 5: Mandatory 3-Tier Adversarial QA Gate**
   - **Tier 1 (`qa-tier1-truth-and-spec`)**: Verifies `truth_receipt.json`, `ffprobe` codec/fps/loudness, zero em dashes, zero banned assets, safe zones (`x: 64..930`, `y: 120..1580`), and 65%+ live map screen time by reading actual files and rendered frames.
   - **Tier 2 (`qa-tier2-visual-roast`)**: Opens and visually inspects the ACTUAL contact sheet & beat PNG frames using `read_file` (image vision) to catch any ugly framing, awkward dead space, unreadable captions, clipped headers, muddy colors, flat/static stretches, or AI text artifacts. Challenges Tier 1 mercilessly.
   - **Tier 3 (`qa-tier3-enforcer`)**: Verifies both Tier 1 and Tier 2 inspected real pixels and real audio metrics (zero rubber-stamping) and issues final **PASS** or **VETO** (with exact fixes required before re-export).

---

## 3. Directory Structure per Dispatch Episode

```text
video-studio/leda-sky-dispatches/
├── DISPATCH_BIBLE.md
├── AGENT_TEAM_CHARTER.md
├── dispatch_schema.json
├── scripts/
│   ├── compute_sky_truth.mjs         # Deterministic Node truth snapshot + SceneDirective check
│   ├── capture_leda_dispatch.cjs     # Headless Playwright /heavens/?studioRender=1 24fps capturer
│   └── assemble_dispatch.py          # PIL captions + HUD/glow compositor + FFmpeg master + 8f QA sheet
└── episodes/
    └── 2026-12-20_winter-solstice-tonight/
        ├── dispatch.json
        ├── SCRIPT_AND_BEAT_SHEET.md
        ├── truth_receipt.json
        ├── heritage_brief.md
        ├── art/
        ├── audio/
        ├── captures/
        ├── edit/
        └── qa/
            ├── guided_engine_stress_report.md
            ├── contact_sheet_8f.png
            ├── tier1_audit.md
            ├── tier2_roast.md
            └── tier3_verdict.md
```
