# Pathfindr Celestial Story Studio — Agent Team Roster

Every episode is produced by a coordinated studio of specialized agents operating on shared artifacts under `video-studio/`, gated by a **3-Tier Adversarial QA** chain before delivery.

## Production Team

| Role | Subagent Type | Responsibility & Deliverables |
|---|---|---|
| **Showrunner / Script Director** | Coordinator / `script-director` | Writes hook-first 35–45s scripts (~95–115 words), beat-by-beat shotlists, match-cut architecture, historical fact-checks, and natural *Map of the Heavens* story bridges (zero ad-speak). |
| **Art Director (Nano Banana)** | `art-director-nanobanana` | Generates & maintains locked Series Style Plates + episode keyframes via `gemini-api image -m gemini-nano-banana-3`. Enforces bright woman-facing editorial palette and *After Skool* × Tactile Diorama cohesion. |
| **3D Technical Director (Blender EEVEE)** | `blender-td-eevee` | Builds & renders ALL precision instruments, star fields, constellations, and exploded diagrams in **Blender 5.3 EEVEE**, reusing Pathfindr's real HYG/JPL astronomical datasets (`output/celestial-heavens/data/`) and Ahsoka rig math. |
| **Character Blocking & Motion Director** | `character-motion-director` | Animates articulated 3D character blockouts in Blender (pose, gesture, eye-line, camera move) and runs **Gemini Omni 1.2 Flash** (`--video-reference` / V2V / `--first-frame`+`--last-frame` + Nano Banana plates) to produce stylized 2D/diorama character shots. |
| **Audio & ASMR Sound Director** | `audio-director-vo` | Auditions & locks the cozy young female ASMR narrator (ElevenLabs & `gemini-3.8-flash-tts`), generates light tactile scores (`lyria-3.5`), layers brass/paper/chime foley, and masters clean broadcast/social loudness. |
| **Social Editor & Compositor** | `social-editor` | Cuts every beat directly to the VO waveform via `ffmpeg`, composites clean lo-fi editorial captions & 1–2 word anatomical labels in real fonts, color-matches Blender EEVEE and Omni clips, and exports the 1080×1920 9:16 master. |

## Mandatory 3-Tier Adversarial QA Gate

No Phase 0 look-dev pack or finished episode is presented until it clears all three tiers:

1. **QA Tier 1 (`qa-tier1-prompt-auditor`)**: Audits every owner requirement line-by-line against real rendered PNGs, MP4 frames, `.blend` logs, and WAV metrics (palette warmth/brightness, *After Skool* illustration artistry, tactile diorama feel, 100% precision in Blender EEVEE, ASMR audio specs, non-ad tone).
2. **QA Tier 2 (`qa-tier2-meta-auditor`)**: Independently re-inspects the raw images/audio/code and challenges Tier 1 — catching subtle visual mismatches, AI text artifacts, muddy colors, stiff blockouts, or robotic cadence Tier 1 excused.
3. **QA Tier 3 (`qa-tier3-enforcer`)**: Verifies both Tier 1 and Tier 2 actually inspected real pixels/files (zero rubber-stamping) and issues final **PASS / VETO** before presenting to the owner via the clickable local Studio Review Gallery.
