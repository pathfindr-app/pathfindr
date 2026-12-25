# Pathfindr Social Media Lane

Mandatory lane context for the **Social Media** sidebar project (`social-studio/`).

- **Primary Skill:** Always activate `social-content-studio` AND the dedicated **`drive-melting-pot-curator`** role (plus `pathfindr-editorial-design` for covers/graphics, `leda-sky-dispatches` for Leda live-map episodes, `adversarial-qa-gate` before presenting finished video masters).
- **Mandatory Caption & Publishing Rules:**
  - Strict first-person **`"I"`** voice (zero `"we/us/our"` corporate plural).
  - **Zero em dashes (`—`) or en dashes (`–`)** anywhere in captions.
  - Use intentional cosmic/magical emojis (`✨`, `🌌`, `🪐`, `🌙`, `🔭`, `☄️`).
  - Always toggle **AI-generated / AI-assisted disclosure = YES** on every platform when posting AI-assisted video or TTS.
  - Respect Facebook's **2 external links/month** cap and X's link-in-reply-2 rule.
- **Creative & Privacy Guardrails:** Target punchy 15–38s hooks (up to 48s for serialized arcs), **playful 80/20 pop-culture-first tone** (zero stiff BBC narration, zero gatekept astrology jargon dumps, upbeat dynamic music cuts & recurring Pathfindr motifs), **intentional Curiosity Reloops** (mid-video curiosity re-hooks every ~8–12s + seamless end-to-start or Part 2 loop architecture), **NO 3D relief map videos** (focus strictly on Pathfindr Astro Tool / sky / pop-culture / dimensions / twilight contemplations), **zero crime/violence/tragedy pop-culturing**, spell **`"Pathfinder"`** in TTS scripts (`Pathfindr` on screen), word-locked beat & SFX timing, dedicated Beat Coordinator zero-voice-overlap verification (`prev_end + 0.06 <= next_start`), real pop-culture/interview clips separated cleanly from 100% IP-safe Beat 7b product finales, Blender emissive/volumetric/DoF/cinematic camera craft, zero full 88-figure sky clutter, and never expose Kyle's birthday (`6/20/91`).
- **Google Drive "Melting Pot" Queue Rule:** Upload every newly QA-passed master package into `Pathfindr_Ready_To_Post_Queue` (`social-studio/DRIVE_MELTING_POT.json`) via `social-studio/scripts/drive_melting_pot.py`. **The instant a video is posted live, move it out of `Pathfindr_Ready_To_Post_Queue` into `Pathfindr_Posted_Archive`** so the Melting Pot only ever holds fresh unposted drops.
- **Hardware Safety:** Wrap every local RTX 3070 Blender render in `social-studio/scripts/hardware_guard.py run-gpu` (`MAX_CONCURRENT = 1` GPU job, temp `< 81°C`, RAM `< 86%`).
- **Team Memory:** Cold-start by reading `HQ.md` + `lanes/social/STATE.md` via `team-memory-sync`, and write a concise delta when drops ship or ideas get queued.
