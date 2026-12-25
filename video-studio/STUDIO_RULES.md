# Pathfindr Video & Social Studio Canonical Rulebook

**Canonical Machine-Readable Source of Truth:** `video-studio/STUDIO_RULES.json` (Schema `2.0.0`, updated `2026-12-20`)  
**Scope:** Governs both `video-studio/` and `social-studio/`. Whenever prose in any older slate or playbook conflicts with `video-studio/STUDIO_RULES.json`, `STUDIO_RULES.json` wins automatically.

---

## 1. Brand & Copy Guardrails (Zero Contradictions)

- **Zero em dashes:** The Unicode em dash (`U+2014`) is forbidden across all studio docs, burned-in captions, CTA templates, and social copy. Use colons, commas, or parentheses.
- **Direct declarative copy:** Avoid conditional branching phrasing and fake scarcity or hype.
- **Trademark hygiene:** Never use third-party franchise character names (`ahsoka`) in public copy, captions, titles, hashtags, or active V2 clip paths. Refer to the midnight-and-gold celestial vault strictly as **Geodesic Star-Dome**.
- **Canonical naming (retired name ban):** Always call the app **Pathfindr** (or **Pathfindr Astro Tool** / **Astro Tool**, Pathfindr's astrology and astronomy tool). Never use the retired name `"Map of the Heavens"` or `#mapoftheheavens` in public copy, scripts, captions, or hashtags.
- **Product line discipline:** Feature only the Pathfindr Astro Tool (live web/iOS engine, archival sky plates, metallic gold foil, heavyweight birth-sky tees), 3D Raytraced Vintage Relief Prints, and the Pathfindr Street-Routing Game. Legacy flat 2D Personal Atlas prints (`maui-atlas-rosewood`, `kauai-map-lilac`, `ibiza-map-moss`) are excluded.
- **IP protection:** Never disclose proprietary internal 3D pipeline rigs, displacement calibration, node graphs, or automation scripts in public content.

---

## 2. Hard Sky-Engine Rule (Fail-Closed Astronomical Precision)

- Every spoken or captioned mention of a constellation, bright star, planet, zodiac sign, eclipse, solstice, equinox, conjunction, precession, or lunar cycle MUST map to an astronomically accurate Pathfindr `/heavens/` render (`web-engine-captures/v2-app-demos/`, `v2-phone-renders/`, or `cardstock-v2/`) targeting that exact entity, preset, and location.
- **Zero off-topic defaults:** Never fall back to Orion or Andromeda renders on unrelated episodes (such as Chichen Itza Venus/Equinox Ep 19 or Astraea Virgo/Spica Ep 34).
- **Banned legacy assets (`banned_asset_tokens`):** `_gp_`, `grease_pencil`, `_stardome_`, `macro_stars_`, `heavens_web_`, `heavens_b2_`, `heavens_b2r_`, `heavens_b3_`, `heavens_b4_`, `heavens_b5_`, `ahsoka`.
- **Native studio capture mode:** All `/heavens/` app captures must boot with `?studioRender=1` so consent modals, onboarding overlays, Leda popups, and Dune promo banners never leak into rendered frames, mobile headers remain uncropped, and desktop showcases fill the editorial vertical frame cleanly.
- **Zero horizontal mirroring (`hflip`):** `hflip: true` is forbidden on all V2 clips, star charts, and app captures so constellation and planet typography never mirrors backwards.
- **Zero stale `plate_src`:** Every video-swapped beat must clear `plate_src`, `card_src`, `bg_src`, `image_src`, and Ken Burns parameters and set `kind` / `type` to `video`.

---

## 3. Cut Variety (Rule B) & Spatial Safe Zones (`1080x1920`)

- **Rule B:** Never cut directly from one sky-map/app beat to another sky-map/app beat, and never cut from one flat product/magic-square card directly to another flat product card. Break adjacent sky or card beats with editorial Nano Banana plates, character animations, or physical macros.
- **Zero concurrent plaque collisions:** Concurrent `title_tags` or `hook_banners` with overlapping bounding boxes are forbidden (minimum gap `0.05s`).
- **App header clearance:** Suppress or offset top header plaques whenever an active `mobile_*`, `desktop_*`, or `phone_*` clip displays the live `/heavens/` top bar (`y: 0..250` mobile, `y: 120..360` desktop, `y: 140..380` phone).
- **Bottom caption clearance:** Raise bottom captions (`y0 <= 1560`) or suppress `#v2-live-pill` whenever captions overlap app bottom pills (`y: 1620..1790`).

---

## 4. Exact 38-Episode Merch vs. Community CTA Split (Rule E)

- **Merch-Push Episodes (9 / 38 = 23.7%):** `04, 08, 12, 18, 21, 24, 26, 33, 38`.
  - Pair every gold-foil tarot mention with real 22k gold-foil tarot footage and every apparel mention with QA-passed T-shirt video footage.
- **Community & Curiosity Episodes (29 / 38 = 76.3%):** All other episodes in the 38-episode slate.
  - Zero merch plaques (`gold-foil`, `magic square`, `tarot card`, `wearable`, `apparel`) and zero tarot-back / magic-square endings.
- **Clean single endings:** Never append a redundant CTA tail onto a pre-CTA body that already ends cleanly. All canonical CTA caption templates live in `video-studio/STUDIO_RULES.json` with zero em dashes.

---

## 5. Technical Mastering & Automated Enforcement

- **Video:** `1080x1920` (9:16), `24 fps`, H.264 `yuv420p`, CRF `17`, `-movflags +faststart`.
- **Audio:** Stereo `48 kHz` AAC `192k`, `-14.0 +/- 0.5 LUFS`, true peak `<= -1.2 dBTP`.
- **Fail-closed preflight gate:** Run `python video-studio/scripts/validate_episode.py` before assembling or publishing any master MP4.
