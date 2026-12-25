---
name: skunkworks-lab
description: >-
  Pathfindr Skunkworks creative R&D studio for experimental 3D celestial
  visualizers, @alcrego_ TouchDesigner Photon aesthetics, 3D natal
  wheel-to-waveform explorers, audio/sonification prototypes, and isolated
  Blender 4.2 EEVEE experimental shorts. Trigger for any work inside
  skunkworks/ or experimental visual/audio R&D.
---

# Pathfindr Skunkworks Creative R&D Studio

Skunkworks is Pathfindr's dedicated creative laboratory for pushing visual, 3D, mathematical, and audio frontiers without risking production stability.

## 1. Strict Sandbox Isolation
- Keep all Skunkworks code, scenes, renders, and assets **strictly inside `skunkworks/<experiment>/`** (and temporary output under `output/skunkworks-*/`).
- **Read-only imports from production:** You may read canonical Pathfindr data (`heavens/data/stars.bin`, `milkyway.bin`, `heavens/src/ephemeris/*`, `heavens/src/data/celestial-tokens.js`, `heavens/src/ui/esoteric-glyphs.js`, `heavens/assets/fonts/EBGaramond.ttf`, `dashboard/fonts/outfit-*.ttf`) — **never modify production `/heavens/`, `/prints/`, or `/api/` files** until the owner explicitly approves graduation.
- Verify mobile & desktop responsiveness on isolated Vercel Preview URLs (or Tailscale URLs `https://kylepc.tail276c7c.ts.net:<port>`) so Kyle can test experiments live on `iphone192` and `bradleys`.

## 2. Core Aesthetic DNA (`@alcrego_` Photon × Archival Celestial Precision)
- **Visual Direction:** Deep obsidian void (`#05070E`), precision monochrome/mineral emissive filaments, TouchDesigner-grade generative geometry (`Looper (A)` concentric vortexes + vertical focal beams, `Silver Cord` beaded standing-wave splines, `Flows` radial starlight apertures), volumetric haze, shallow camera Depth of Field (`f/1.8–f/2.8`), `AgX` color management, Compositor `FOG_GLOW` bloom, subtle Chromatic Aberration (`dispersion 0.0055`), and subtle film grain.
- **Mathematical Honesty:** Never fake planetary tracks or waveforms with arbitrary sine waves when real ephemeris math is available (`skunkworks/waveform/ephemeris-sampler.js` + real J2000 star catalogs).
- **Web → Blender Bridge:** Whenever building an interactive Three.js / WebGL Skunkworks visualizer (like `skunkworks/waveform/`), build a deterministic **JSON export bridge** so the exact real trajectories can be imported straight into **Blender 4.2.3 LTS (`BLENDER_EEVEE_NEXT` on `kylepc` RTX 3070)** for cinematic 9:16 social fly-throughs.

## 3. Lookdev & Delivery Discipline
- Always support `--preview-only` on Blender scripts and visually inspect 1–2 hero PNGs via `read_file` before rendering full frame sequences.
- Never show Kyle's birthday (`6/20/91`) in any demo build or render.
- Always share clickable **Tailscale URLs** (`https://kylepc.tail276c7c.ts.net:<port>`), **Vercel Preview URLs**, or **Google Drive links** — never dead `localhost` links.
- Respect Kyle's Ableton boundary: when generating DAW stems/audio chops for Kyle's own Ableton mixing on `bradleys`, deliver clean frame-aligned WAV stems without forcing AI music into his personal Ableton tracks.
