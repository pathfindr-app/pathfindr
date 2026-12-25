---
name: pathfindr-editorial-design
description: >-
  Pathfindr editorial visual design, typography, App Store creative/ASO, web
  landing pages, and anti-AI-slop craft standard uniting archival celestial
  engraving with @alcrego_ TouchDesigner generative minimalism. Trigger
  whenever designing or editing web pages, landing/showcase surfaces, modals,
  App Store icons/screenshots/ASO, graphic covers, or brand copy.
---

# Pathfindr Editorial Design & Typography Standard

Pathfindr's visual voice sits at the intersection of two unmistakable references:
1. **Heirloom Celestial Engraving & Cartography:** Fine antique star atlases, museum foil plates, sunlit archival parchment, deep midnight observatory brass.
2. **`@alcrego_` Kinetic Generative Minimalism (Pushing Forward):** High-contrast monochrome/mineral light geometry inspired by `@alcrego_` TouchDesigner studies:
   - **`Looper (A)`:** Concentric precision light ripples, folded planes, razor-thin vertical focal beams.
   - **`Silver Cord`:** Delicate beaded standing-wave filaments wrapping slender luminous cores.
   - **`Flows`:** Radial streaked starlight apertures and dark-void depth with real optical bloom (`FOG_GLOW`) and barely perceptible chromatic aberration (`0.0055`).

## 1. Canonical Pathfindr Font Stack (Never Improvise Generic Fonts)
Always use Pathfindr's real font files and pairings:
- **Primary Archival Serif (Hero Titles, Editorial Display, Map/App Voice):** `EB Garamond` (`heavens/assets/fonts/EBGaramond.ttf`, `prints/assets/fonts/EBGaramond.ttf`). Reserve `EBGaramond-Italic.ttf` strictly for authentic cartographic/plate annotations — **never** for split marketing headlines.
- **Monumental Celestial Display:** `Cinzel` and `Cormorant Garamond` (engraved monumental headers), `Atlas` (canonical cartographic face in `prints/`).
- **Clean UI & Social Video Sans:** `Outfit` (`dashboard/fonts/outfit-700.ttf`, `outfit-600.ttf`, `outfit-400.ttf` — upright only for crisp mobile captions and editorial covers) and `Inter` (clean app UI legibility).
- **Skunkworks / Scientific Telemetry:** `Orbitron`, `Rajdhani`, or tabular monospace strictly for orbital readouts and waveform HUDs.

## 2. Color Palette & Surface Discipline
- **Obsidian Sky Vault:** `#05070E` (deep midnight cosmos — **never** muddy olive-brown or mustardy `#12110e` tint slop).
- **Luminous Gold & Archival Paper:** Champagne gold `#F6D479`, muted heirloom brass `#D8BF84`, archival cream `#F4F0E4`, sunlit parchment `#FAF3E6`.
- **Mineral Planet & Photon Accents:** Saturn `#C9CC6B`, Jupiter `#FFA347`, Uranus `#5BE8F2`, Mercury `#B3D6F2`, Retrograde ember `#E86B58`.
- **Theme Ordering Rule:** Whenever listing Pathfindr themes, place cosmic nebula themes (`Cosmic Rose`, `Cosmic Emerald`) **at the very end**. Lead with classic astronomical/archival/mineral themes first. Always call them **themes** (`all 10 themes, more coming soon`), never `"engraved plates"`.

## 3. Hard Anti-AI-Slop Laws (Zero Exceptions)
1. **Zero Italic Emphasis Slop:** Never split headlines with italics (`The Sky, <em>Unveiled.</em>`), never italicize subtitle blurbs, captions, or comparative emphasis words.
2. **Zero AI Copy Patterns:** Ban `"Not X — Y"`, `"It's not just X, it's Y"`, `"If [this], then [that]"` conditional fluff, em-dash chains, corporate SaaS filler (`"seamlessly"`, `"elevate"`, `"unlock the power"`, `"reimagined"`), and robotic micro-captions under media (`"Layer 01 · Full Figures"`). Write direct, grounded, declarative copy.
3. **Zero Generic SaaS Templates & Boxes:** Ban sticky-topbar → split-hero → 4-column card grids → pill badges (`border-radius: 999px`) → bordered card boxes → random divider lines. Build full-bleed art-book / magazine layouts from Pathfindr's real live sky, rotating geometry, Natal Wheel, and tactile foil/print photography.
4. **NEVER Fake Product Screenshots:** Every web showcase, ad, and App Store slide MUST composite **actual rendered captures** from Pathfindr (`/heavens/`, `/prints/`, real iPhone simulator captures). Never show AI-hallucinated UI or fake phone renders.
5. **NEVER Show Full 88-Figure Sky Clutter:** For wide sky showcases, use pure stars (`skyVeilMode: 'stars'`), or isolate a single constellation (`guidedConstellationVeil: 'spotlight'`).
6. **NEVER Expose Owner Privacy:** Never show Kyle's birthday (`6/20/91`) on any mockup or screenshot.
7. **Canonical Product Name Only:** Call the product **`Pathfindr`** — or **Pathfindr Astro Tool** / **Astro Tool** (astrology and astronomy tool) when distinguishing it from Prints. Never use the retired name `"Map of the Heavens"` in headlines, UI copy, App Store metadata, or brand assets.

## 4. Preview Delivery & QA Gate
- Serve all visual previews over **Tailscale-accessible URLs** (`https://kylepc.tail276c7c.ts.net:<port>`) or clickable Google Drive preview links — never localhost-only URLs that break on `bradleys` or `iphone192`.
- Flagship web/editorial and App Store surfaces must pass the `adversarial-qa-gate` (3 sequential levels of independent blind-context visual QA inspecting desktop + mobile screenshots and raw source) before presentation or deploy.
