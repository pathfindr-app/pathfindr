---
name: social-content-studio
description: >-
  Pathfindr Social Media & Viral Short-Form Video Studio covering all 6 flagship
  video styles (Blender Cinema ONEERs, Pop-Culture Astrology Lore with IP-safe
  Lyria 4 + 3D phone finales, Billionaire/Empire Smash-Cut Arcs, Dimensions &
  Sacred Geometry, Twilight Sky Contemplations with girl-at-window/field sky
  composites & mystic soundscape quotes, and 3D Vintage Relief Explainers),
  word-locked beat/SFX timing, single-take Leda/Laomedeia voice craft, strict
  first-person cosmic-emoji captions (zero em dashes), AI disclosure, channel
  calendars, and creator outreach. Trigger for any TikTok, Instagram Reel,
  YouTube Short, Facebook, Threads, X post, viral script, Blender short-form
  render, sky-composite quote video, or social campaign.
---

# Pathfindr Social Content Studio (6-Style Video Factory + Blender Cinema + Publishing)

Always check `social-studio/POSTING_PLAYBOOK_AND_CALENDAR.md`, `social-studio/CHANNEL_AUDIT.md`, `video-studio/leda-sky-dispatches/LESSONS_LEARNED.md`, and (for outreach) `marketing/creator-outreach/OUTREACH_PLAYBOOK.md` before planning or publishing a drop.

---

## 1. The 6 Flagship Pathfindr Video Styles (Proven Studio Archetypes)

Every video produced in `social-studio/` or `video-studio/` belongs to one of these six distinct, high-craft formats:

### Style A: Planetary Resonance & Cymatics ONEERs (`16–30s`, Colab G4 Cycles / Local EEVEE)
- **Reference Masters:** `2026-12-23_venus-chladni-oneer`, `2026-12-23_neptune-pluto-square-chladni`, `Pathfindr_Celestial_Orbits_Batch3_G4.ipynb` (Mimas/Cassini Gap, Janus/Epimetheus swap, Jupiter Laplace `1:2:4` chord).
- **Signature Craft:** True continuous ONEER camera choreography, 450K real 3D faceted Geometry-Nodes sand/ice/quartz grains in Cycles OptiX (`64 spp`, `1.2–1.6s/f` on Colab G4 Blackwell), volume-only painter lights (`diffuse=0, specular=0, volume=1.0`), pixel-locked `(540, 960)` radial shockwave morphs & 50/50 golden laser split-wipes. Zero boxes or pill badges — pure floating `EBGaramond` + minimal tracked `Outfit` telemetry.

### Style B: Pop-Culture & Fandom Astrology Lore (`30–48s`, IP-Safe Finale Architecture)
- **Reference Master:** `2026-12-24_sailor-moon-astrology-part3` (V5: `47.83s`, `-14.03 LUFS`).
- **Signature Craft:** Instant cultural/Threads hook card with champagne-gold highlight sweep -> frameless feathered anime/film stills over live `GILDED_OBSIDIAN` Pathfindr sky (`scale=2.28` so azimuth rings stay off-canvas) -> **strictly IP-safe commercial product finale (Beat 7b)**:
  - Zero third-party characters, logos, or copyrighted audio on the product beat.
  - Swap to **100% original Lyria 4** custom era-authentic instrumental bumper jingle (`loudnorm I=-15.5`, natural brass/synth stinger button at the outro).
  - Add upbeat secondary **Gemini 3.8 Flash TTS (`Laomedeia`)** host stingers (`"Pathfinder says!"` on entrance, `"See you next time!"` into the stinger).
  - Showcase the **3D Rose-Gold / Champagne iPhone 16 Pro** running real live mobile `/heavens/?studioRender=1&studioSafeTop=38` (`ROSE_AMETHYST` or `GILDED_OBSIDIAN`: Compass, Calendar, Bi-Wheel) framed by masked vector orbital hairlines, pure vector astronomical symbols (zero font tofu), and 128 BPM 4-point starlight sparkles behind the phone (`pathfindr_anime_finale_composer.py`).

### Style C: Billionaire, Empire & Historical Timing Arcs (`35–49s`, Smash-Cut Serialization)
- **Reference Master:** `2026-12-25_tesla-empire-ep01-spacex-ipo` (V2b: `49.00s`, `-14.08 LUFS`).
- **Signature Craft:** Leda setup (`"Episode 1 of..."`) -> **hard punch-in smash-cut** to a real iconic interview clip (`"TEN THOUSAND."` + sub-bass drop + kinetic `EP. 01 / 10,000` flash) -> border-seeded `cv2.floodFill` matted broadcast portraits (warm-skin protected `r - b < 12`, zero blocky crop boxes) over volumetric Blender 3D planetary alignments (`LayerWeight.Facing` with `invert_fresnel=False` for true grazing-limb crescents) -> rotating Pathfindr Natal/Transit Bi-Wheels (bake transit rings BEFORE `cv2.warpAffine` for `0.0 px` drift) -> explicit **3-part serialized outro** (`DAY'S SKY -> PART 2: NATAL PLACEMENTS -> PART 3: FULL READING`).

### Style D: Dimensions, Higher Geometry & Mind-Bender Explainers (`28–40s`, Pop-Culture Cold Open + 3D Spirals)
- **Reference Master:** `skunkworks/dimensions` (Ep 01 V3: `38.83s`, `-13.93 LUFS`).
- **Signature Craft:** **0.0–6.9s real film/TV cold open** framing the intuition hook (e.g., Mr. Clarke paper-plate pen pierce) -> **feathered obsidian gallery plates** for archival books/portraits (warm museum contrast + 4-edge smoothstep feathering into `#04050A`, zero harsh sticker edges) -> **ONE continuous Leda take** (`~2.75 wps`, zero splice overlap) -> Blender 4.2 EEVEE 3D beaded time-helices, Mercury retrograde loops (nearest-frame zero ghosting), and radial starlight eyes -> clean series stamp (`DIMENSIONS · Follow for Part 2`).

### Style E: Twilight Sky Contemplations — Mystic & Intuitive Soundscape Quotes (`12–22s`, Fast Live Sky-Composite)
- **Reference Masters:** `output/asmr-sky-concepts/` (`window-composites/window_borderless_veiled_kyle_inyun.mp4`, `series-8-videos/06_meadow_blanket_figures_bleed_slow.mp4`, `08_two_friends_hilltop_wheel_on_veiled.mp4`, `01_coastal_bluff_veiled_hemi.mp4`, `05_desert_car_hood_biwheel_compass.mp4`) and `video-studio/tarot-quotes/` (`render_tarot_quote_sky.cjs`).
- **Signature Craft:** Intimate 35mm-film twilight scenes — a solitary woman sitting at an open window sill, lying on a meadow blanket in a field, perched on a coastal bluff/porch/dock/car hood, or sitting quietly with a close friend on a hilltop — **averted gaze looking up into blue-hour dusk** (natural breeze in hair/trees, warm horizon peach fading into deep twilight indigo, zero dead camera stare, zero AI plastic gloss).
- **Sky-Composite Pipeline:** Mask the foreground (silhouette, hair, treeline, window frame) and screen/bleed **live animating Pathfindr `/heavens/?studioRender=1`** directly INTO the real twilight sky (`veiled` stars, gentle Brass Drafting Compass sweep, rotating Natal Bi-Wheel, or single-constellation spotlight — **never full 88-figure clutter**).
- **Audio & Quote Craft:** Deeply intuitive, mystic, woo-woo, existential, or soul-timing quotes (synchronicity, fate across lifetimes, intuition, alignment, invisible threads, surrender, cosmic timing). Supports two audio tracks:
  1. **Kyle Ableton Soundscape Mode (Preferred for Hero Drops):** Source **real human / film / philosopher / mystic voice clips** (clean WAV chops delivered to `ableton_quotes_crate/` or MacBook Desktop) for Kyle's handcrafted Ableton ambient/ASMR soundscapes — never generate AI music/voices for Ableton sessions.
  2. **Autonomous Studio Batch Mode:** Pair verified public/literary/original poetic quotes with whisper-intimate Gemini TTS (`Leda`, `Vindemiatrix`, `Aoede`, `Despina`, `Sulafat`) or real spoken clips + subtle ambient sub-drone + restrained `EBGaramond` typography cleanly anchored in the lower safe zone.

### Style F: 3D Vintage USGS Relief & Cartography Explainers (`22–35s`, Pillar 2 Print Monetization)
- **Reference Recipes:** `social-studio/content/RELIEF_EXPLAINER_SERIES.md`, `video-studio/leda-sky-dispatches/LESSONS_LEARNED.md` (Section 5–6).
- **Signature Craft:** Load real `_work/<edition>/blend_dem_rel_km.npy` + `albedo_restored_draft.png` straight into local Blender 4.2 EEVEE (`stride=2`, `~1.3s/f` on RTX 3070) at **`1.85x–2.1x` oblique vertical exaggeration** (`1.95x` verified so vintage typography never stretches), dropping sculpted brass summit pins & solar/navigation arcs over real 1896–1978 USGS geology. **Strict IP boundary:** share historical surveyors, geology, and 300 DPI print craft — never show proprietary Blender node graphs, displacement calibration, or automation scripts.

---

## 2. Blender 4.2 / 4.5 Cinematic Lookdev & Render Safety Laws

Local render engine: **`C:\Program Files\Blender Foundation\Blender 4.2\blender.exe`** (`BLENDER_EEVEE_NEXT` on `kylepc` RTX 3070) using `video-studio/leda-sky-dispatches/scripts/blender_lookdev_kit.py`, or **Colab G4 (`NVIDIA RTX PRO 6000 Blackwell`, Blender 4.5.17 LTS Cycles OptiX)** via `scripts/colab_queue.py` (L4 fallback only; never T4/A100/H100).

- **Concurrency Mutex (NON-NEGOTIABLE):** Strictly `MAX_CONCURRENT = 1` Blender process on local RTX 3070 AND `MAX_CONCURRENT = 1` active Colab G4 lease. Parallelize scripts, TTS, Lyria, Playwright captures, FFmpeg, and QA — serialize GPU renders cleanly.
- **Emissive, Volumetric & DoF Craft:** Multi-layered emissives (`Emission 5.5–12.0`), volume-only painter lights (`diffuse_factor=0, specular_factor=0, volume_factor=1.0`), `f/1.8–f/2.8` animated focus pulls, `AgX - Medium High Contrast`, optical `FOG_GLOW` Bloom (`threshold 1.10`, `size 7`, `mix -0.35`), subtle `Lensdist` Chromatic Aberration (`dispersion 0.0055`, max `0.010`), plus faint film grain.
- **Blender 4.2 Bug Guardrails:**
  - `mat.surface_render_method = "BLENDED"` + `use_transparency_overlap = True` (never deprecated `blend_method = "BLEND"`).
  - Configure `ColorRamp.elements[-1]` BEFORE calling `elements.new(...)` to avoid white-ring sorting shifts.
  - Keep `LayerWeight.Facing` `invert_fresnel=False` on planet atmospheres so crescents stay dark and glowing light hugs the grazing limb.
  - Always pass `bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)` so mesh origins never double-offset.
- **Mandatory `--preview-only` Gate:** Always render 1–2 hero keyframes (`< 3s` on RTX 3070) and visually inspect via `read_file` before full sequence rendering.

---

## 3. Viral Hooking, Playful Pop-Culture Tone, Upbeat Motifs & Programmatic QA Laws

- **THE PLAYFUL POP-CULTURE 80/20 LAW (MANDATORY — ZERO STIFF BBC / ZERO GATEKEPT ASTRO-JARGON):**
  - Lead **70–80%** with **pop-culture story, cheeky humor, insinuations, iconic film/interview clips, and relatable human moments**, and drop ONLY **1–2 dead-simple, mind-bending astrology hits** per video. Never bury normie/curious viewers in dense degree/house/aspect jargon dumps (`"trine at 2.4 degrees in the 8th house"` loses mainstream audiences fast).
  - **Fewer Beats, Let Jokes Breathe:** Trim cluttered beat lists down to 4–5 punchy, spacious beats so comedic smash-cuts (e.g., Joe Rogan / Elon reaction bites, film clips showing a character literally acting out their sign) actually LAND.
  - **Winking Self-Awareness:** Speak like a sharp, funny friend pulling viewers into a rabbit hole — never a solemn BBC narrator or gatekept astrology lecturer. Explicitly wink at skeptics (`"If none of that chart talk made sense yet, stay tuned for Part 2 and I'll break it down in plain English"`).
  - **Show-Don't-Tell Sign Clips:** Whenever calling out a character's or celebrity's sign/trait, cut directly to real footage of them *doing* that exact stereotype (e.g., Jason chilling/lifting/wanting peace for Taurus vs Lucia kicking doors down for Scorpio).
  - **Intentional Curiosity Reloops (Mandatory Retention Architecture):**
    - *Mid-Video Curiosity Reloops (every ~8–12s):* Never resolve the entire tension early. The instant you pay off one micro-beat, open the next curiosity gap (`"That part sounds like pure coincidence... until you see what he did seven days later"`, `"That's just Jason. Wait until you see the exact date Rockstar dropped the whole game."`).
    - *Seamless End-to-Start / Open-Loop Reloops:* Whenever a video doesn't end on a hard Part 2 cliffhanger, engineer the final phrase and musical motif so the ending rhythm/sentence bridges naturally back into Frame-0 (pushing average watch time above `100%`). On serialized arcs, close with a playful curiosity reloop straight into Part 2 (`"And if half that chart talk still sounded wild, Part 2 breaks down the craziest part in plain English."`).
- **Upbeat Music Cuts & Recurring Pathfindr Motif Library (`video-studio/audio-beds/motifs/`):**
  - Default to **upbeat, rhythmic, playful music beds with dynamic music cuts between beats** rather than heavy solemn ambient drones (reserve slow ambient strictly for Style E Twilight Sky Contemplations).
  - Reuse and build a signature library of repeatable Pathfindr musical motifs (playful conspiracy pluck, cheeky heist bassline, cosmic reveal swell, comedy record-drop / punchline sting, triumphant anime/synth outro button) so viewers subconsciously recognize Pathfindr's sound across episodes.
  - **Brand Safety & Taste Guardrails:** Avoid glamorizing crime, guns, explosions (`"blow up your city"`), or pop-culturing real-world human tragedies (which can trigger moderation and feels off-brand). Focus pop-culture arcs on **fiery relationships, personality banter, mystery, humor, sci-fi wonder, and human ambition**.
  - **NO 3D RELIEF MAP VIDEOS IN SOCIAL STUDIO (OWNER MANDATE):** Do **NOT** produce or queue 3D Vintage USGS Relief map videos inside `social-studio` / `Pathfindr_Ready_To_Post_Queue`. Keep all short-form social video waves strictly focused on the **Pathfindr Astro Tool** (Planetary Resonance ONEERs, Pop-Culture/Anime/Gaming Astrology Lore, Billionaire/Empire Arcs, Dimensions & Higher Geometry, and Twilight Sky Contemplations).
  - **TTS Pronunciation Rule (CRITICAL):** Always spell the spoken voice string **`"Pathfinder"`** (with the `e`) inside every `gemini-3.8-flash-tts` script so `Leda` and `Laomedeia` pronounce it cleanly, while keeping all on-screen typography, covers, and social captions spelled **`Pathfindr`**.
- **Duration Targets:** `12–22s` for Twilight Sky Contemplations; `16–30s` for Planetary ONEERs; `28–48s` for Pop-Culture Lore, Billionaire Arcs, and Dimensions (every frame must earn retention; hard stop before bloat).
- **Frame-0 Hook (`0.0–1.8s`):** Open mid-action with a real cultural clip, smash-cut, visual mystery, or instantly hypnotic twilight frame. Zero `"Hey guys"` intros. Explain any jargon in 3–5 words.
- **Voice Casting & Zero-Bleed Audio:**
  - Primary narrator: **`gemini-3.8-flash-tts` Voice `Leda`** (`heavens/server/gemini-audio.cjs`, key in `%LOCALAPPDATA%\hermes\.env`). Audition 2–3 takes (`kinetic ~2.65–2.75 wps` for viral shorts; `warm ~2.1–2.3 wps` for educational dispatches).
  - **One Continuous Take Rule:** Record continuous narrative bodies as ONE unbroken take (instead of splicing micro-clips) to guarantee zero beat-boundary voice overlap/bleed.
  - Upbeat secondary anime/stinger host: **`Laomedeia`**; whisper-intimate sky contemplations: **`Vindemiatrix` / `Aoede` / `Despina` / `Sulafat`** (or real human film/interview WAV chops for Ableton).
  - **Bespoke Theme Music:** Use **Lyria 4** for 100% original IP-safe product bumpers and genre scores (e.g., 90s anime jingles) whenever third-party audio cannot appear on a CTA.
- **Mix & Post-Encode Verification:** `1080×1920`, `24fps` or `30fps`, H.264 `yuv420p` CRF 17, 48 kHz stereo AAC 192k. Master WAV to `-1.80 dBTP` so **final post-encode MP4** verifies at **`-14.0 ± 0.5 LUFS`**, true peak `<= -1.5 dBTP`. Duck music beds to `-24 LUFS` with `-2.5 dB @ 2.6 kHz` vocal pocket.
- **Hard Visual & Telemetry Assertions (Before Calling Any Master Done):**
  1. **NEVER show the full 88-figure constellation sky** (`skyVeilMode: 'figures'` un-isolated). Use `'stars'` or single-constellation `'spotlight'`.
  2. **NEVER show Kyle's birthday (`6/20/91`)** in any app/wheel capture.
  3. **Zero orphan caption endings** (never end a line on `the/of/to/a/an/in/and/on/at/by/for/his/that/we/what`) — use semantic phrase plans + upright `outfit-700.ttf` / `EBGaramond.ttf`, active highlight `#F6D479`, safe zone `x: 64..930, y: 1320..1535`.
  4. **Single-line dip-to-zero telemetry** (`<= 1` active telemetry label at any `y` coordinate on every frame; cross-dissolve background plates BEFORE drawing HUDs/captions).
  5. **Full-video luma & rolling 2s MAD motion audit** (`0` black frames `< 4.0`, `0` whiteouts `> 240.0`, `min_2s_mad > 0.25`) + 12-frame contact sheet inspection + 3-Tier Adversarial QA (`adversarial-qa-gate`) `PASS`.

---

## 4. Custom Covers & Mandatory Social Caption Laws

- **Custom 9:16 Covers:** Export an intentional cover (`EB Garamond` + `Outfit` over the strongest hero frame, zero cropped text) for every video drop.
- **Social Post Caption Laws (MANDATORY):**
  1. **Strict First-Person `"I"` Voice:** Always write as `"I"` (`"I built this"`, `"I'll drop part 2 tomorrow"`). **Zero `"we / us / our"` corporate plural** in social captions.
  2. **Zero Em Dashes (`—`) or En Dashes (`–`)** anywhere in captions. Zero `"if-then"` or `"Not X, it's Y"` AI-cringe phrasing.
  3. **Strong Viral Line-1 Hook:** Open line 1 with an instant scroll-stopping hook framing the payoff or mystery immediately. Keep copy concise, grounded, and genuinely human.
  4. **Intentional Cosmic Emojis:** Punctuate hooks, beats, and CTAs naturally with cosmic/magical emojis (`✨`, `🌌`, `🪐`, `🌙`, `🔭`, `☄️`, `⭐`, `👇`).
  5. **Clear Call to Action (CTA):** Include a crisp, natural CTA (follow for Part 2, comment your sign/reaction, or link in bio / description / reply).
  6. **Mandatory AI Disclosure = YES:** Always enable the platform's AI-generated / AI-assisted content disclosure toggle (`Yes`) on TikTok, Instagram, Facebook, YouTube, and Threads when posting AI-assisted video, imagery, or TTS.
  7. **Canonical Product Naming:** Strictly **`Pathfindr`** (or **Pathfindr Astro Tool** / **Astro Tool**). Permanently banned: `"Map of the Heavens"` and `#mapoftheheavens`.
  8. **Channel Link Rules:**
     - **Facebook:** Max **2 external-link posts/month** on non-Meta-One pages — default to empty `cta_url` + page bio CTA unless explicitly spending a monthly slot.
     - **X (`@pathfindr_app`):** Put direct UTM link in immediate self-reply #2 to protect native video reach.
     - **TikTok / IG:** Link in bio + clean plain-text `pathfindr.world/heavens` or `/prints`.
     - **YouTube Shorts:** Clickable UTM URL in description + pinned comment.
- **Review Delivery & Dedicated Drive Melting Pot Curator Role (`drive-melting-pot-curator`, MANDATORY):**
  - Activate the **`drive-melting-pot-curator`** skill/role on every upload, V2/V3 re-cut, and live publish.
  - Every newly QA-passed video master (+ custom 9:16 cover + contact sheet + `POST_PACK.md`) MUST be uploaded into the permanent Google Drive Melting Pot folder **`Pathfindr_Ready_To_Post_Queue`** via `python social-studio/scripts/drive_melting_pot.py upload ...` (folder ID & URL stored in `social-studio/DRIVE_MELTING_POT.json`), which automatically runs **`dedupe-latest`** so superseded V1/V2 cuts are moved cleanly into `Pathfindr_Posted_Archive/Superseded_Versions` and ONLY the single latest version of every unposted episode remains in the Melting Pot.
  - **Post-Publish Cleanup Rule:** The moment any video is published live across channels, IMMEDIATELY move it out of `Pathfindr_Ready_To_Post_Queue` into `Pathfindr_Posted_Archive` (`python social-studio/scripts/drive_melting_pot.py archive-posted --match "<episode>"`).
  - Always present clickable Google Drive links or Tailscale URLs (`https://kylepc.tail276c7c.ts.net:<port>`).
- **Dedicated Beat Coordinator & Zero-Overlap Audio Gate:** Every multi-beat or clip-remix episode MUST include a strict `beat_timeline.json` and programmatic overlap verifier (`assert prev_voice_end + 0.06 <= next_voice_start`) guaranteeing ZERO spoken-word overlap between `Leda`, `Laomedeia`, and YouTube/film soundbites.
- **Workstation Hardware Watchdog:** Always run local Blender 4.2 EEVEE GPU renders through `python social-studio/scripts/hardware_guard.py run-gpu --tag <id> -- ...` (strictly `MAX_CONCURRENT = 1` Blender process, GPU `< 81°C`, RAM `< 86%`).
