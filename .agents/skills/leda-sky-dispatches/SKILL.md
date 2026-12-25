---
name: leda-sky-dispatches
description: >-
  Permanent multi-agent video studio playbook for Pathfindr Leda Sky Dispatches
  (educational 9:16 Leda voice explainers combining real Blender 4.2 EEVEE 3D
  astronomical animations with PBR imperfections + Compositor Bloom/Chromatic
  Aberration and live Archival /heavens/?studioRender=1 map captures). Trigger
  whenever producing a Leda Sky Dispatch, Blender astronomical explainer, or
  updating the Pathfindr video studio.
---

# Leda Sky Dispatches Studio Skill

Always cold-start by reading these 5 files in `video-studio/leda-sky-dispatches/` in parallel before starting work:
1. `DISPATCH_BIBLE.md`
2. `AGENT_TEAM_CHARTER.md`
3. `BLENDER_EEVEE_LOOKDEV_STANDARD.md`
4. `LESSONS_LEARNED.md`
5. `STUDIO_STARTER_PROMPT.md`

## Core Architecture
- **Voice:** Always `gemini-3.8-flash-tts` Voice `Leda` + `gemini-transcribe-1` (`heavens/server/gemini-audio.cjs`, key in `%LOCALAPPDATA%\hermes\.env` on Windows). Warm, unhurried, educational (~2.0–2.3 wps; keep punchy short explainers 25–40s and full dispatches 45–65s).
- **Live Map (`65–75%+` screen time on full dispatches):** Consistent **`ASA_SMITH_1850` Archival** (or `GILDED_OBSIDIAN` for nocturnal/esoteric dispatches) theme captured at `1080x1080 @ 24fps` via `scripts/capture_leda_dispatch.cjs`, framed inside editorial backdrops (`plate_01` sunlit workbench, warm amber solstice, `nb_twilight_backdrop.png` deep teal).
- **HARD VISUAL RULE — NEVER SHOW THE FULL-FIGURED SKY (ZERO EXCEPTIONS):** Never capture or render `/heavens/` with all 88 illustrated constellation figures lit up at once (`skyVeilMode: 'figures'` + `guidedConstellationVeil: 'off'` un-isolated). When spotlighting ONE constellation (`h.isolate([constellation], true)`), pair with `h.engine.setGuidedConstellationVeil('spotlight')`. For any un-isolated wide sky, zodiac sweep, or ending CTA, always switch to **`h.engine.setSkyVeilMode('stars', { immediate: true })`**.
- **3D Astronomical Explainers:** Local Windows **Blender 4.2.3 LTS (`BLENDER_EEVEE_NEXT` on `kylepc` RTX 3070)** using `video-studio/leda-sky-dispatches/scripts/blender_lookdev_kit.py`: high-craft PBR textures with physical imperfections (brushed/scratched gold & brass, basalt stone, tactile Earth globe) + emissive precision + volumetrics/DoF + mandatory Compositor `FOG_GLOW` Bloom + subtle Chromatic Aberration (`dispersion 0.0055`). Always visually inspect a `--preview-only` frame before rendering all frames.
- **Privacy & Publishing:** Never display Kyle's birthday (`6/20/91`) in map captures. Follow `social-content-studio` caption laws (first-person `"I"`, zero em dashes, cosmic emojis, AI disclosure = YES) and deliver review previews via Tailscale (`https://kylepc.tail276c7c.ts.net:<port>`) or Google Drive links.
- **Team Specialization:** Separate subagents for Script & Sky Truth, Voice & Timing Audit, Blender EEVEE 3D TD, Live-Map Capture TD, Editorial Compositor, and `adversarial-qa-gate` (Tier 1–3).
- **Anti-Context-Rot:** At the end of every episode, append newly discovered pitfalls, Blender recipes, or engine findings to `video-studio/leda-sky-dispatches/LESSONS_LEARNED.md` so future chats inherit them automatically.
