# Pathfindr Celestial Story Studio: V2 Surgical QA & Production Rulebook

> **CANONICAL MACHINE-READABLE SOURCE OF TRUTH:** `video-studio/STUDIO_RULES.json` (paired with `video-studio/STUDIO_RULES.md` and enforced automatically by `video-studio/scripts/validate_episode.py`).
> **MANDATORY SCAFFOLD FOR ALL 38 PER-EPISODE V2 AGENTS & 3-TIER ADVERSARIAL QA**
> Every agent editing an episode MUST obey every rule in `STUDIO_RULES.json` and this document without exception.

---

## 1. Core Mandate: Surgical V2 Upgrades (Zero Full Re-Renders)

- **Preserve what already works.** Do NOT regenerate working voiceovers, approved Omni 1.2 Flash character clips, clean Nano Banana illustrations, or working Blender instrument hero shots.
- **Output V2 alongside V1.** Write every upgraded master to a new V2 path (`edit/epXX_*_v2.mp4` or `edit/ep01_astrolabe_v2_master.mp4` — see exact output map in `v2_catalog_manifest.json`) and a fresh 8-frame post-MP4 QA contact sheet (`qa/epXX_v2_contact_sheet_8f.png`). Never overwrite or destroy original V1 backups.
- **Keep scripts intact.** Do NOT rewrite core episode body scripts. Only adjust endings/CTAs where explicitly mandated below (e.g., Ep 01 cut tarot tail, Ep 02 cut double ending, Ep 04 gold tarot card match, strict 25/75 merch-to-community CTA ratio, zero awkward double endings).

---

## 2. Hard Visual Rules (Non-Negotiable)

### Rule A — ZERO Grease Pencil / Floating-Balls / Legacy Dark `stardome` / Generic `macro_stars`
- **BANNED ASSETS in V2:**
  - Any `*_gp_*.mp4` Blender Grease Pencil floating-balls constellation/diagram render (Ep 15–24, 26–32, 34, 35, 37, 38).
  - Any legacy `*_stardome_*.mp4` dark cartoon star-dome render (Ep 08–14).
  - Any generic bokeh `macro_stars_*.mp4` or `AHSOKA_HOLO` / `heavens_web_*` / `heavens_b*` legacy dark captures.
- **MANDATORY REPLACEMENT:** Whenever the narration talks about **stars, constellations, planets, conjunctions, lunar cycles, zodiac signs, precession, or sky alignments**, replace with an **astronomically accurate Pathfindr `/heavens/` App Demo** from `video-studio/web-engine-captures/v2-app-demos/` (or `cardstock-v2/` spotlight where pure-canvas framing is cleaner) showing the **exact constellation/phenomenon mentioned in the script**, clicked/highlighted/focused in our real app!
  - Example: Ep 36 Andromeda beat MUST highlight the real **Andromeda + Cassiopeia** constellations in the Pathfindr app (not just random stars).
  - Example: Ep 05 Tycho supernova beat MUST highlight **Cassiopeia** (SN 1572 host) in the Pathfindr app.
  - Example: Ep 16 Giza Star Shafts MUST highlight **Orion** & **Draco (Thuban)** cleanly without cutting sky-map-to-sky-map!

### Rule B — ZERO Back-to-Back Sky Maps, Compass Clones, or Flat Product Cards
- **Never cut directly from one sky map to another sky map**, and **never cut from one flat product/magic-square card directly to another flat product card**.
- If two adjacent beats both show sky maps or product cards, break them up by:
  1. Inserting a targeted **Nano Banana editorial plate/cutout** illustrating the exact historical/mythic subject being narrated, OR
  2. Switching between a **real interactive app UI demo** (Mobile Blender 3D phone or Desktop web app) and an **illustrated story beat / physical macro**.
- **Never overuse the same pre-rendered brass star compass clip.** Use live interactive Pathfindr app captures (compass bearing sweep, constellation tap-to-highlight, Astronomy ↔ Astrology mode switch, skin switcher, birth sky explorer) across varied cardstock colorways (`ASA_SMITH_1850`, `ROSE_AMETHYST`, `CELESTIAL_EMERALD`, `CELESTIAL_SKY`, `ARCHIVAL_SUN`, `DUNE_TAROT`, `GILDED_OBSIDIAN`).

### Rule C — Audit Every Route Map & Historical Story Beat
- Inspect every `route_map` beat against the exact spoken lines:
  - If a route map sits on screen while the narration has moved on to describing a **building, palace, instrument, temple, person, or discovery** (e.g., Ep 05 Tycho building Uraniborg palace observatory, Kepler proving planetary ellipses), **split or replace that beat** with a dedicated Studio-Bible-matched **Nano Banana (`gemini-nano-banana-3`) editorial illustration** (gentle Ken Burns pan/zoom) so every visual beat directly illustrates what the narrator is saying!
  - Never leave confusing unexplained dashed lines on maps.

### Rule D — Showcase the Real Pathfindr Website & Mobile App (Mobile Blender 3D Phone + Desktop UI + Direct Interactive Tap)
- Stop cutting to the same abstract 3D sky view on every ending.
- **Every ending (and 1–2 mid-episode beats across Ep 09–38)** MUST showcase the **real Pathfindr web/mobile app doing something specific** (clicking a constellation to highlight it, switching skins/colorways, toggling Astronomy ↔ Astrology, exploring a historical figure's birth sky, rotating the live star compass), alternating cleanly across:
  1. **Blender 5.3 EEVEE 3D Smartphone Mockup** (`v2-phone-renders/`): sunlit editorial phone tilting softly over warm cotton parchment with live animated `/heavens/` mobile app on screen.
  2. **Desktop Web App Interactive Showcase** (`v2-app-demos/desktop_*`): crisp editorial desktop browser frame showing the full Pathfindr web studio with side controls, skin pills, and live constellation highlight.
  3. **Direct Mobile App Interactive Tap Demo** (`v2-app-demos/mobile_*`): full-bleed mobile viewport showing live tap-to-highlight constellation / mode switch / skin morph.
  4. **Physical Products (when paired with matching audio/context):** 22k Gold-Foil Tarot Card macro glides (`library/tarot-foil/`), Tarot-to-3D reveals (Ep 08 gold standard), Magic Square archival prints (`library/magic-squares/`), and 3D Vintage Relief Prints.

### Rule E — Clean Single Endings + Strict ~25% Merch / ~75% Community CTA Ratio
- **ZERO accidental double endings:**
  - When an episode's pre-CTA body ALREADY ends cleanly (e.g. Ep 01, Ep 02), do NOT bolt on a second contradictory CTA tail.
  - When an intentional CTA tail IS used, trim any redundant `"Part X is next"` / `"Follow along for part X"` overlap OR let the tail flow seamlessly from the final story sentence so the video ends ONCE with authority.
- **Audio-Visual Product Integrity (100% Match):**
  - Whenever VO mentions a **gold-foil tarot card**, the visual MUST show the **22k gold-foil tarot card** (`cycles_tarot_dual_reveal.mp4` or `cycles_tarot_front_macro_glide.mp4`) — NEVER a rose magic square or generic star map!
  - Whenever VO mentions **Pathfindr / live sky map / birth sky**, the visual MUST show the **real Pathfindr app** (Mobile 3D phone mockup, Desktop app, or live interactive mobile view)!
- **Exact 38-Episode CTA Split: 9 Merch-Push (~23.7% ≈ 1/4) / 29 Community & Curiosity (~76.3% ≈ 3/4):**
  - **Merch-Push Episodes (9 total — ~24%):** `04, 08, 12, 18, 21, 24, 26, 33, 38`
    - Subtle, tasteful mentions of gold-foil tarot cards, personal birth sky prints, or wearable magic-square designs — always paired with exact matching product visuals + real app demo!
  - **Community / Curiosity / "What Sky Story Next?" Episodes (29 total — ~76%):**
    - All other 29 episodes (`01, 02, 03, 05, 06, 07, 09, 10, 11, 13, 14, 15, 16, 17, 19, 20, 22, 23, 25, 27, 28, 29, 30, 31, 32, 34, 35, 36, 37`).
    - Heavy rotation of `"What sky story or star mystery should we explore next?"` (`cta_07_next_sky_story.wav`), `"Have an astrology question or sky mystery?"` (`cta_02_ask_comment.wav`), `"What do you think?"` (`cta_05_open_reflection.wav`), `"Curious about anyone's birth sky?"` (`cta_08_birth_sky_curious.wav`), and clean community invites (`cta_01_community_daily.wav`), WHILE STILL visually showing the real Pathfindr app (mobile 3D phone, desktop app, different skins) and subtle physical product glimpses so viewers think *"Damn, every time they talk about the stars their visuals are actually right — I want to use that tool!"*

---

## 3. Owner-Mandated Specific Episode Fixes (Hard Checklist)

| Ep | Owner Directive (MUST VERIFY IN QA) |
|---|---|
| **01** | 1) Render a dedicated **Blender 5.3 EEVEE engraved brass city-horizon plate (`Tympan`)** shot synced to *"A plate engraved for your city's horizon"* (`10.19s–12.90s`). 2) Swap **ALL music throughout Ep 01** from twinkly `ep01_score_lyria.mp3` to rich **esoteric yoga ambient** (`ep02_score_esoteric_yoga.mp3`). 3) **Cut the tarot-card / magic-square tail completely** — end cleanly on Pathfindr.world live sky map with a real interactive Pathfindr app demo (Blender 3D phone + live sky map). |
| **02** | Keep approved body intact; **cut off the awkward double-ending tail** (`cta_01` appended after `"Follow along for part three"`). Swap final live-sky payoff to crisp real Pathfindr app demo. |
| **03** | Approved by owner — keep clean body intact; ensure clean single ending (no jarring double ending), replace legacy `heavens_web_lunar_cycles.mp4` only if visually dark/dated with crisp real Pathfindr lunar app demo. |
| **04** | Fix gold-foil tarot card mismatch: swap `cycles_magic_square_rose_cardstock.mp4` to **actual 22k gold-foil tarot card** (`cycles_tarot_dual_reveal.mp4`) + crisp Pathfindr mobile/desktop app toggle demo (Astronomy ↔ Astrology). Clean single ending. |
| **05** | **Major visual richness pass on Tycho Brahe:** Split static quadrant/map beats and add crisp Nano Banana illustrations for **Uraniborg Renaissance Palace Observatory on Hven** + **Kepler's Elliptical Orbits / Prague Observatory**, replace cartoon supernova beat with real Pathfindr app **Cassiopeia (SN 1572)** interactive spotlight, and upgrade ending with live Pathfindr app planets/ecliptic demo + clean single curiosity ending. |
| **06** | Upgrade ending beyond generic "Map of the Heavens" 3D render: feature **Blender 3D Mobile Phone + Desktop Web App demo** showcasing multiple skins and real Pathfindr functionality, with clean single community ending. |
| **07** | Approved by owner — preserve approved body; clean single ending with live Maui sky app demo. |
| **08** | Approved by owner (**Gold Standard tarot-to-3D transition!**) — preserve body & tarot-to-3D ending transition; ensure zero double-ending clash and clean 22k gold-foil / rose tarot card match. |
| **09–38** | Dedicated per-episode agent inspects script + timeline + contact sheet, purges **100% of grease-pencil (`*_gp_*`), `stardome`, `macro_stars`, and legacy dark `heavens_*`**, fixes **Ep 36 Andromeda** to highlight the real Andromeda + Cassiopeia constellations in the app, breaks any back-to-back sky-map/product-card runs (e.g. Ep 16, Ep 37), adds targeted Nano Banana editorial plates where story beats are stuck on maps/products, adds 1–2 real interactive Pathfindr app demos (different skins, mobile 3D phone & desktop UI, constellation clicks, birth-sky exploration), and enforces clean single endings + the strict 25/75 CTA ratio! |

---

## 4. Technical Mastering & QA Acceptance Standards

- **Format:** `1080×1920`, `24 fps`, H.264 `yuv420p`, CRF `17`, `-movflags +faststart`.
- **Audio:** Stereo `48 kHz` AAC `192k`, integrated loudness **`-14.0 ± 0.5 LUFS`**, true peak **`≤ -1.2 dBTP`**, zero clipping, zero dead air.
- **Zero broken frames:** Every V2 episode MUST export a fresh 8-frame post-MP4 contact sheet (`qa/epXX_v2_contact_sheet_8f.png`) verified by the 3-Tier Adversarial QA chain before Google Drive upload.
