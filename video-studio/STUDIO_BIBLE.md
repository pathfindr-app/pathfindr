# Pathfindr Celestial Story Studio: Series Style & Production Bible

> **Canonical Machine-Readable Rulebook:** [STUDIO_RULES.json](STUDIO_RULES.json) (human companion: [STUDIO_RULES.md](STUDIO_RULES.md)). All automated QA gates, CTA ratios (9/38 merch vs. 29/38 community), zero-em-dash copy rules, and hard sky-engine mappings are governed by `video-studio/STUDIO_RULES.json`.

**Series Working Title:** *Instruments of the Sky* (Pathfindr / Map of the Heavens)
**Format:** 35 to 45 seconds · Vertical 9:16 (`1080×1920`, 24 fps) · Reels / TikTok / YouTube Shorts
**Episode 1:** *The Astrolabe: The Pocket Smartphone of the Ancient Sky*
**Editorial Bridge / CTA Policy:** Governed by `video-studio/STUDIO_RULES.json` (strict 9/38 Merch-Push vs. 29/38 Community/Curiosity split, zero deceptive ad framing).

---

## 1. Visual Identity & Aesthetic DNA

### Core Formula: *After Skool* History-Book Illustration × Tactile Sunlit Diorama × Precision Blender 3D
- **2D / Mixed-Media Illustration DNA:** Warm editorial history-book artistry reminiscent of *After Skool* and hand-painted vintage celestial atlases — expressive ink linework, gouache/watercolor washes, visible archival cotton-paper grain, charming hand-drawn vignettes that communicate ideas clearly without over-complicating or getting self-indulgent.
- **Tactile Diorama Depth:** Layered paper-craft clouds, lifted architectural cutouts, softly shadowed brass and enamel instruments resting on sunlit parchment surfaces, gentle macro depth of field so every beat feels touchable and alive.
- **Native Social Media Balance (High Craft + Lo-Fi Clarity):** High-craft visuals paired with clean, natural, lo-fi social pacing — crisp editorial captions synced to speech, minimal 1–2 word anatomical callouts (`MATER`, `TYMPAN`, `RETE`, `ALIDADE`), zero corporate motion-graphics bloat, zero flashy ad templates.

### Color Palette: Bright, Light, Woman-Facing Editorial Celestial
Instead of dark sci-fi blacks or heavy tech-bro neons, the series lives in sunlit, welcoming, warm-editorial color harmonies, using jewel-toned twilight teal/indigo ONLY as deliberate accents when opening the star vault (bridging to the Geodesic Star-Dome aesthetic):

| Role | Color Name | Hex | Usage |
|---|---|---|---|
| **Primary Canvas** | Sunlit Warm Parchment | `#FAF3E6` | Paper grounds, history-book pages, diorama backdrops |
| **Secondary Ground** | Soft Shell Blush | `#F7E4DC` | Warm atmospheric wash, chapter transitions |
| **Hero Accent 1** | Terracotta Coral | `#E68473` | Editorial highlights, clothing accents, kinetic emphasis words |
| **Hero Accent 2** | Dusty Rose | `#D98A9C` | Watercolor skies, botanical/celestial flourishes |
| **Cool Balance 1** | Sage Celadon | `#8FB8A6` | Foliage, observatory tiles, balance against warm brass |
| **Cool Balance 2** | Periwinkle Sky | `#96A6DC` | Daylight-to-twilight sky layers, cut-paper clouds |
| **Metallic Hero** | Champagne Brushed Brass | `#DCBA6C` | Precision Blender astrolabe rings, star pointers, compass lines |
| **Ink & Linework** | Warm Espresso Ink | `#2E2421` | Crisp hand-drawn contours, readable captions, engraved scales |
| **Celestial Portal Accent** | Geodesic Star-Dome Deep Teal & Gold | `#103B4A` / `#F6CC62` | Used inside the star-vault reveal & *Map of the Heavens* payoff |

---

## 2. Hard Division of Labor (Zero AI Hallucination on Precision)

> **NON-NEGOTIABLE RULE:** Nothing mathematically, astronomically, or mechanically precise is ever left to generative AI.

| Element | Tool / Engine | Rule |
|---|---|---|
| **Precision Instruments** (Astrolabe layers, degree ticks, stereographic projection lines, rotating *rete*, *alidade* vanes) | **Blender 5.3 (EEVEE)** | 100% procedural/accurate 3D geometry rendered fast in EEVEE. Never let Omni invent gears or engraved scales. |
| **Real Stars, Constellations & Planets** | **Pathfindr `/heavens/?studioRender=1` Web Engine** (reusing HYG v4.1 star catalog & 72 constellation vectors; see `video-studio/STUDIO_RULES.json`) | Accurate star positions & constellations captured natively from `/heavens/` matching the exact spoken entity (zero off-topic Orion fallbacks, zero legacy dark stardome or Grease Pencil renders). |
| **Historical Illustrations & Diorama Plates** | **Nano Banana (`gemini-nano-banana-3`)** | Locked to this Style Bible & master palette. Up to 6 reference plates carried across every episode. |
| **Character Animations** (Scholars, navigators, astrologers) | **Blender 5.3 Character Blockout → Gemini Omni 1.2 Flash** | Simple articulated Blender proxy characters animate exact pose, timing, eye-line, and camera framing in EEVEE/Workbench (`720p/24fps`), then drive **Omni 1.2 Flash** (`--video-reference` / `--video --strip-audio` + Nano Banana character/style plates) so human motion is expressive, intentional, and consistent! |
| **Pathfindr Product Teases** | **3D Raytraced Vintage Relief Prints + Map of the Heavens (Coded Web Engine & Posters) ONLY** | **NEVER** use the older flat 2D "Personal Atlas" prints (`maui-atlas-rosewood`, `kauai-map-lilac`, `ibiza-map-moss`, etc.). ONLY feature Pathfindr's flagship **3D raytraced vintage relief prints** (`output/prodigi-ready-2026-12-11/` & `batch2-lightroom-16bit-masters/`) and **Map of the Heavens** (either archival/Geodesic Star-Dome posters OR live captured sky/astrology clips directly from `/heavens/?studioRender=1`) — used strictly per `video-studio/STUDIO_RULES.json`. |
| **Show Who / Where You Name (No Static 8–10s Shots)** | **Transparent Cutout Pop-Ins (`--background transparent`) + Real GIS Maps** | **MANDATORY RETENTION RULE:** Whenever a historical person or place is named in VO, ALWAYS show their illustrated archival likeness popping onto screen (generated with `--background transparent` / crisp paper-cut card + cast shadow + relevant SFX) OR show the verified real location/route map. Never let a shot sit static for 8–10 seconds; deliver a fresh visual hook every 2–4 seconds. |
| **Tight, Punchy Non-Ad Endings** | **≤ 3.5–4.5s Finale Payoff** | Keep final product/project bridges ultra-tight and curiosity-driven (`~3.5–4.5s` max) so binge-watchers glide naturally into following/exploring instead of bouncing off a drawn-out outro. |
| **Modular Scene Pipeline** | **Per-Beat Clips + `timeline.json`** | Every episode stores modular normalized per-beat clips (`video-clips/`), separate VO/score/foley stems, and a declarative `timeline.json` + fast assembly script so swapping any single scene, print, or ending takes seconds without re-rendering untouched beats. |
| **Historical Route Maps** | **Real GIS Coastlines (Natural Earth 50m) + Real Fonts (`EB Garamond`)** | Whenever narration references cities, islands, or geographic spread, render a real, geographically verified animated archival watercolor map with clean terracotta-coral dashed route lines, relevant compass markers, and `EB Garamond` labels. |
| **Render Coordination** | **Parallel Cloud API + Queued Single-GPU Local EEVEE** | Run all cloud API work (TTS, Lyria, Nano Banana, Omni 1.2 Flash) and CPU GIS route-map renders in full parallel while coordinating local Blender 5.3 EEVEE renders sequentially (max 1–2 GPU jobs) to avoid Apple Silicon GPU contention. |
| **Music Direction (Series Default)** | **Esoteric Yoga / Sacred-Astronomy Ambient (Lyria 3.5)** | Crystal singing bowls, warm resonant handpan (hang drum) arpeggio providing a grounded hypnotic pulse, airy wooden bansuri flute swells, silky harmonic drone pad — NOT whimsical Pixar/folk bells. |
| **Typography & Captions** | **Compositor / `ffmpeg` / PIL (Real Fonts)** | Never rely on AI-rendered text for captions or diagrams. Use clean warm-espresso editorial serif/sans typography (e.g., EB Garamond + Avenir Next Demi Bold). |

---

## 3. Audio & Voice Direction

- **Narrator Persona:** Cozy, charismatic, slightly younger woman storyteller — warm, curious, conversational (never "announcer-y" or salesy), with **ASMR-level close-mic studio intimacy** (clean velvety highs, gentle breath clarity, zero harsh sibilance or room echo).
- **Voice Engines:**
  - Primary audition pool: **ElevenLabs** (using existing key in `~/.hermes/.env`) AND **Gemini 3.8 Flash TTS** (`gemini-3.8-flash-tts`) — lock ONE winning voice across the entire series.
- **Pacing:** Edit every visual cut tightly to the voiceover waveform. No dead air. 1.5–3.5s per visual beat, connected by physical match-cuts.
- **Sound Design:** Tactile, ASMR-friendly foley (soft brass clicks, etched metal turning, crisp paper page turns, delicate celestial chimes) + light, bright acoustic/plucked bed (Lyria 3.5) tucked well under the voice (-22 to -26 LUFS bed under -14 LUFS VO).

---

## 4. Reusable Directory Structure

```text
video-studio/
├── STUDIO_BIBLE.md                 # This master visual, technical & audio spec
├── AGENT_ROSTER.md                 # Multi-agent team roles + 3-Tier QA protocol
├── style-plates/                   # Locked series-wide Nano Banana reference plates
├── voice-lock/                     # Approved series narrator config & reference clips
├── tools/                          # Shared render, caption, audio-mix & QA gallery scripts
└── episodes/
    └── 01-astrolabe/
        ├── SCRIPT_AND_SHOTLIST.md  # Beat sheet, VO script, SFX cues, shot routing
        ├── lookdev/                # Episode-specific Nano Banana keyframes & plates
        ├── blender/                # EEVEE hero astrolabe + character blockout .blend & scripts
        ├── video-clips/            # Blender EEVEE renders + Omni 1.2 Flash clips
        ├── audio/                  # VO auditions, locked VO, Lyria bed, SFX, final mix
        ├── edit/                   # Final 9:16 master, captions, frame-strip QA
        └── qa/                     # Tier 1/2/3 adversarial QA reports & audit artifacts
```
