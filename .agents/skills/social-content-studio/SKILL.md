---
name: social-content-studio
description: >-
  Pathfindr Social Media & Viral Short-Form Video Studio covering Blender 4.2
  cinematic lookdev (emissive textures, volumetrics, shallow depth of field,
  cinematic ONEER & punch-in camera choreography), word-locked beat and SFX
  timing, transitions, viral hooks, first-person cosmic-emoji captions (zero em
  dashes), AI disclosure, channel calendars, and creator outreach. Trigger for
  any TikTok, Instagram Reel, YouTube Short, Facebook, Threads, X post, viral
  script, Blender short-form render, or social campaign.
---

# Pathfindr Social Content Studio (Blender Cinema + Viral Shorts + Publishing)

Always check `social-studio/POSTING_PLAYBOOK_AND_CALENDAR.md`, `social-studio/CHANNEL_AUDIT.md`, and (for outreach) `marketing/creator-outreach/OUTREACH_PLAYBOOK.md` before planning or publishing a drop.

## 1. Blender 4.2 Cinematic Short-Form Lookdev Standard
Local render engine: **`C:\Program Files\Blender Foundation\Blender 4.2\blender.exe`** (`BLENDER_EEVEE_NEXT` on `kylepc` RTX 3070) using `video-studio/leda-sky-dispatches/scripts/blender_lookdev_kit.py` (or Colab G4 + Blender 4.5.17 LTS Cycles for heavy volumetric/particle batches via `scripts/colab_queue.py`).

Every Blender social short must hit **cinema-grade craft** (zero flat plastic, zero dead static frames):
- **Emissive Textures & Precision Line Work:** Multi-layered emissive shaders (`Emission 5.5–12.0`), crisp laser/orbital splines, beaded standing waves, Chladni sand/particle grids, and physical PBR imperfections (scratched brushed brass, dark volcanic stone, matte archival surfaces).
- **Volumetrics:** True volumetric scatter / light beams / subtle atmospheric depth haze over deep obsidian void (`#05070E`) so light carves physical space.
- **Depth of Field (DoF):** Physical camera aperture (`f/1.8–f/2.8`) with animated focus pulls tracking hero filaments, brass instruments, or Chladni nodes.
- **Cinematic Camera Moves & Transitions:**
  - True **ONEER** continuous choreography (boom-up overhead → crane descent → macro tracking orbit) OR snappy **anime-style punch-in / punch-out** cuts for pop-culture/lore edits (e.g., Sailor Moon / Tarot / Astrology).
  - Match-cut and motion-bridge transitions locked directly to audio hits — never generic fade-to-black slideshows.
- **Compositor Stack (`setup_studio_compositor`):** `AgX - Medium High Contrast`, optical `FOG_GLOW` Bloom (`threshold 1.10`, `size 7`, `mix -0.35`), subtle `Lensdist` Chromatic Aberration (`dispersion 0.0055`, never `> 0.010`), plus faint film grain to eliminate gradient banding.
- **Mandatory `--preview-only` Gate:** Always render 1–2 hero key frames first (`< 3s` on RTX 3070) and visually inspect via `read_file` before committing to full frame sequences.

## 2. Viral Hooking, Pacing & Serialization
- **Target Duration:** **15–38 seconds** (sweet spot `20–30s` for ONEER / Chladni / orbit shorts; hard ceiling `40s` for Dimensions/lore). Long 60s videos saw ~10% completion — keep every frame earning retention.
- **Frame-0 Hook (`0.0–1.8s`):** Start mid-action with an instant visual hook AND a curiosity/cultural anchor (e.g., Stranger Things paper plate, Sailor Moon hidden zodiac lore, "Why Neptune and Pluto never collide", 40 Hz subfrequency physics). Zero `"Hey guys"` intros.
- **Explain Jargon in 3–5 Words:** Whenever introducing a cool scientific/musical concept (e.g., *Chladni plate*, *5:8 minor sixth*, *retrograde station*), define why it matters in one punchy clause so general audiences stay locked in.
- **Open Loops & Series:** Design natural Part 1 → Part 2 → Part 3 arcs and cliffhanger follow-ups (`"If I hit 100 new followers today, I'll drop part 3 tomorrow"`).
- **Hard Visual Rules:**
  - **NEVER show the full 88-figure constellation sky** (`skyVeilMode: 'figures'` un-isolated). Use pure stars (`'stars'`) or single-constellation spotlight (`'spotlight'`).
  - **NEVER show Kyle's birthday (`6/20/91`)** in any live-app or wheel capture.
  - **Never expose proprietary 3D relief pipeline internals** (node graphs, displacement calibration, automation scripts) in public content.

## 3. Beat Timing, Sound Effect Timing & Audio Mastering
- **Word-Timestamp Locked Cuts:** Generate voice (`gemini-3.8-flash-tts`, Voice `Leda`, ~2.2–2.4 wps for educational/Dimensions, or crisp punchy cadence for rapid shorts) and extract `word_timestamps.json` → `beat_timings.json` → `sfx_cue_sheet.json` BEFORE final camera/cut lock.
- **Millisecond SFX Alignment:** Every visual pierce, fold, punch-in, retrograde switchback, or transition gets a deliberate sonic anchor (sub-thump, brass lock tick, foil shimmer, crystalline pulse, orbital tone swell) aligned to the exact beat timestamp.
- **Mix Spec:** `1080×1920`, `24fps` or `30fps`, H.264 `yuv420p` CRF 17, 48 kHz stereo AAC 192k, mastered at **`-14.0 ± 0.5 LUFS`**, true peak `<= -1.5 dBTP`. Duck music bed to `-24 LUFS` with vocal-band EQ dip (`-2.5 dB @ 2.6 kHz`); prefer sub-heavy beds (`< 400 Hz`) so voice stays crystal clear.
- **Ableton Boundary:** Kyle crafts custom ambient/ASMR soundscapes himself in Ableton on `bradleys` (MacBook) and does **not** use AI-generated music/voices inside Ableton. When he asks for Ableton material, source real human/film audio clips and deliver clean WAV chops to his MacBook Desktop.

## 4. On-Screen Subtitles, Covers & Social Caption Laws
- **On-Screen Video Subtitles:** `dashboard/fonts/outfit-700.ttf` (upright only, zero italics), paired with `heavens/assets/fonts/EBGaramond.ttf` for display/year/title stamps. Safe zone `x: 64..930`, `y: 1320..1535` (clear of right-rail buttons and bottom chrome). End every line on a strong stressed noun/verb/number (zero dangling `the/of/to/a/in/and` orphans). Single active highlight in `#F6D479`.
- **Intentional Custom 9:16 Covers:** Always export a clean custom cover frame (`EB Garamond` + `Outfit` over the strongest hero frame, zero cropped text) for IG/TikTok/Threads/YouTube.
- **Social Post Caption Laws (MANDATORY):**
  1. **Strict First-Person `"I"` Voice:** Always write as `"I"` (`"I made this"`, `"I'll drop part 2 tomorrow"`). **Zero `"we / us / our"` collective brand-speak** in social captions.
  2. **Zero Em Dashes (`—`) or En Dashes (`–`)** anywhere in captions.
  3. **Intentional Cosmic Emojis:** Use magical star, galaxy, and planet emojis (`✨`, `🌌`, `🪐`, `🌙`, `🔭`, `☄️`, `⭐`) cleanly to punctuate hooks and CTAs without cluttering every word.
  4. **Mandatory AI Disclosure = YES:** Whenever publishing AI-assisted/TTS/generative video on TikTok, Instagram, Facebook, YouTube, or Threads, **always enable the platform's AI-generated content disclosure toggle (`Yes`)**.
  5. **Canonical Product Naming:** Always call the app **`Pathfindr`** (or **Pathfindr Astro Tool** / **Astro Tool**). Never use the retired name `"Map of the Heavens"` or `#mapoftheheavens` in captions, hooks, covers, or hashtags.
  6. **Channel Link Rules:**
     - **Facebook:** Non-Meta-One pages allow max **2 external-link posts/month** — default to empty `cta_url` + page bio CTA unless explicitly spending a monthly slot.
     - **X (`@pathfindr_app`):** Put direct UTM link in immediate self-reply #2 to protect native video reach.
     - **TikTok / IG:** Link in bio + clean plain-text `pathfindr.world/heavens` or `/prints`.
     - **YouTube Shorts:** Clickable UTM URL in description + pinned comment.
- **Review Delivery:** Always present rendered masters, contact sheets, and cover frames via clickable Google Drive links or Tailscale URLs (`https://kylepc.tail276c7c.ts.net:<port>`).
