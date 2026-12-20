# Map of the Heavens — Owner Directive V4 Master Scaffold & Cross-Team Dispatch

**Date:** 2026-12-18  
**Originating Conversation:** `268fdd43-2d02-44e9-a042-e3fc377eecc4`  
**Full Owner Transcript:** `/Users/bradleyarakaki/.gemini/antigravity/brain/268fdd43-2d02-44e9-a042-e3fc377eecc4/.system_generated/logs/transcript.jsonl`  
**Status:** Active Synthesis & Multi-Team Research/Creative Dispatch (Laws 1–4 of `heavens/AGENTS.md` and `heavens/ASTRONOMY_ASTROLOGY_CONTRACT.md` remain non-negotiable).

---

## 0. North Star Philosophy (Owner Mandate — Read Before Designing Anything)

> *"I don't want it to look like an app. I don't want it to look like a video game. I want it to really feel like, 'Wow, man, this is what the future is.' I have this black mirror that I turn on to this thing, and I get this beautiful... actual magical dimensional transcription tool, because that's what it is. We're transcribing the heavens, and the least menu diving and things that completely disappear... My commitment to making this a professional-grade tool is much stronger... shed your human bounds a little bit... Visual noise is okay as long as it's actually functional and intentional... when we're talking about something specific or it's important to the plot, other things modify around that, where they either decrease their opacity or they break down... keep things symmetrical, keep things from clipping, keep things from showing over each other, handle accidental scroll edge cases, and provide a Reset View."*

- **Dual-Level Mastery:** Simple at first glance (gorgeous living celestial map + 1-tap reading button for casual users), infinitely deep and unstoppable for users who learn the instrument.
- **Anti-App / Anti-Menu Aesthetic:** Fine-line copperplate / Stearns geology / astro-survey / Tarot linework, subtle starlight twinkling, dynamic focus choreography, zero generic SaaS menus, zero wasted dead space.
- **Single Source of Truth Everywhere:** Sky disc, chronometer clock, exterior collar, chalkboard diagrams, readings DB, and narration MUST read from one verified astronomical state — never diverging dates or symbols.

---

## 1. Forensic Engine & UI Findings (Verified from Rowan's 101 Live Mobile Walkthrough)

1. **ENGINE MISS — Frozen Screen on "Slow Outer Planets" (`m2s2`, `personal-guide-compiler.js:1832–1875`):**
   - Narration has 3 distinct clauses: (1) Solar system pace overview, (2) Jan 11, 2027 Moon Return across Rowan's Aquarius Moon, (3) *"Meanwhile, slow outer planets shape your longer chapters across months..."*
   - Compiler only emits **2 beats** (`b0`, `b1`). Clause 3 has **zero beat**, leaving the screen frozen on the Moon Return while Leda discusses slow outer planets.
   - **Required Engine Law:** Add a Beat-Coverage Verification Law in `story-verifier.js` so no spoken planetary/astronomical clause can ever finish without an active visual beat representing the spoken bodies.

2. **ENGINE MISS — Zero Starfield Zoom-Ins Ever Fired (`story-engine.js:166–178`, `frame-evaluator.js:217–223`):**
   - Compiler authored real `camera.zoom` targets (`1.24–1.58`), but Law A in `story-engine.js` and `frame-evaluator.js` overwrote EVERY beat to `camera.zoom = 1.0, focus = "center"` to avoid clipping the outer brass rim.
   - **Required Fix:** Restore **Locked Outer Brass Rim + Internal Aperture Lens Zoom (`uApertureZoom` inside the clipped circular disc, `1.0x → 2.2x`)** with smooth S-curve ease-in/ease-out, keeping all 4 horizons and the outer graduated rim 100% unclipped!

3. **CRITICAL SINGLE-SOURCE-OF-TRUTH BUG — Live Sky Clock vs. Live Sky on Circle Disagreement + Clock Cutting Over Map:**
   - The current Live Sky clock cuts over the circular sky map on mobile and disagrees with the Live Sky rendered on the circle (`frame-evaluator.js:447–454` vs compiled `todayUpper` vs `rotateToLons` LST rotation).
   - **Date Honesty Rule:** Replace hardcoded `"tonight"` / `"today"` in delivered/pre-recorded guide scripts with the exact canonical snapshot/delivery date (*e.g., `"on December 18, 2026"`*) so rewatching later never looks broken or contradictory.
   - **Clock Redesign:** Replace bolted-on floating pill with a dedicated mobile & desktop integrated mechanical/vintage-dot-matrix/Tarot-fine-line chronometer embedded into the instrument frame without ever cutting across the sky circle.

4. **MISSING VISUAL EXPLANATION — Gold Diamonds + Golden Rectangular Band Across Ecliptic (`sky-demo-layer.js:1052–1195`, `personal-guide-compiler.js:1041–1044`):**
   - `tropicalWedges` draws a luminous 30° golden band (twin parallel ecliptic rails + 5°/10° ticks) across the ecliptic, which is visible during the birth-layer explanation, yet the guide only explains the gold diamonds and never explains what that golden 30° zodiac band is.

5. **CONSTELLATION ART HIGHLIGHTING + Z-ORDER + 15% FOCUSED FONT BUMP (`m1s2PlanetBeats`, `layout-renderer.js`, `label-solver.js`):**
   - When spotlighting a planet (e.g., Live Venus in Scorpio), highlight the actual constellation vector art behind it (strictly obeying Law 3 astronomical/astrological honesty!).
   - **Strict Visual Layering:** Planet icons ALWAYS overlay stars; text labels NEVER collide with planet icons or star art.
   - **Engine Focus Typography Rule:** Currently spoken/focused map labels smoothly **ease-in / ease-out to +15% font size** while unfocused elements recede.

6. **SIMULTANEOUS DUAL-PERSPECTIVE CHALKBOARD (Never Leave the Main Sky Map!):**
   - Make the main circular sky map **bigger**, reduce raw on-screen text dramatically, and use the chalkboard below (mobile) / wings (desktop) for dynamic fine-line Stearns / astro-survey diagrams.
   - For **Aspect Compass** and **Solar System Orbital Pace**, NEVER replace or hide the main star map — render the secondary perspective simultaneously on the chalkboard using the **exact same planet icons & colors** so users translate back and forth effortlessly.

7. **TAP-TO-PAUSE & EXPAND FOCUSED READING VIEWER:**
   - Keep narration captions ultra-concise by default; tapping the caption pauses narration in place and expands a clean focused reading folio while softly dimming/condensing the chalkboard diagrams until dismissed.

8. **URGENT CROSS-TEAM MANDATE — UNIVERSAL COLOR-CODED SPECIFIC PLANET ICONS AT ALL TIMES:**
   - **Applies to ALL teams:** Mobile UI (`4940907f`), Desktop UI (`ff68736d`), Guided Engine (`24c5713e`), Readings DB (`57295493`), and WebGL `sky-demo-layer.js`.
   - Eliminate anonymous cyan circles / generic gold squares that force users to tap just to know which planet they're looking at.
   - Every planet marker (Natal vs. Live) MUST always display its unmistakable **planet-specific glyph (`☉ ☽ ☿ ♀ ♂ ♃ ♄ ♅ ♆ ♇`) + canonical planet color identity** with crisp Natal (gold diamond/frame) vs. Live (cyan/live ring) differentiation.

9. **NARRATION-TO-UI HONESTY AUDIT — "Glowing Beam" (`personal-guide-compiler.js:1731`, `app.js:7948`):**
   - Verify whether `useDailyTransitBeam` / `sky-demo-layer.js` actually renders a true glowing transit beam on Rowan's live sky (and fallback dates), and align script copy + visual geometry 100% honestly without inventing fake copy or redundant UI.

10. **NEW MODULAR ENGINE STRESS-TEST EPISODE — "Houses vs. Constellations (and Zodiac Signs)":**
    - Build and compile a brand-new bite-size episode (`houses_vs_constellations`) through `registerEpisodeTemplate` + `StoryEngine` + `StoryVerifier` to explain the exact mechanical difference between **12 Earth-Spin Local Houses**, **12 Seasonal Tropical Zodiac Signs**, and **88 Fixed IAU Star Constellations** — serving as the definitive live proof of whether the modular engine works cleanly end-to-end.

---

## 2. Active Parallel Teams Snapshot (Coordinate Without Clobbering!)

| Team / Conversation ID | Current State | Primary Files Owned | Key Alignment Needed |
|---|---|---|---|
| **Mobile UI Redesign** (`4940907f-811b-4a06-876a-56fddf6d0a64`) | `RUN_STATE_RUNNING` | `mobile-instruments.js`, mobile sections of `styles.css` & `index.html` | Universal color-coded planet icons, chalkboard diagram unity, integrated mobile clock (zero map cut-over), bigger circle + tap-to-expand reading viewer, accidental scroll guard + Reset View |
| **Desktop UI & Onboarding** (`ff68736d-0c63-4d3d-b814-c124f19e6fe9`) | QA Tier 2 (`59d09d9b`) | `desktop-instruments.js`, `stearns-margins.js`, `aspect-geometry-inset.js` | Universal color-coded planet icons, single-source-of-truth clock, dual-perspective compass & diagram cohesion with Guided Mode |
| **Deterministic Readings DB** (`57295493-cc72-491c-8d79-c6447e353248`) | Idle / QA Tier 3 | `readings-engine.js`, `transit-interpretations-db.js`, `astro-citations.js` | Supply verified date-anchored transit copy & structured house/constellation/sign explanations for Guided Mode & Reading Viewer |
| **Guided Story Engine V4** (This conversation + `24c5713e`) | Active | `heavens/src/engine/*`, `personal-guide-compiler.js`, `guided-instrument-collar.js`, `sky-demo-layer.js`, `magic-square.js` | Fix all 10 forensic engine/UX gaps + build `houses_vs_constellations` stress-test episode |

---

## 3. Research & Creative Team Investigation Tracks (In Progress)

1. **Team 1 (`heavens-engine-forensics`)**: Exact code-level architecture for Engine V4 fixes + `houses_vs_constellations` episode blueprint + Law 1–4 verification plan.
2. **Team 2 (`heavens-creative-ux-alpha`)**: Two radical "Dimensional Transcription Instrument" UX/UI interaction & visual presentation proposals (**Concept A & Concept B**) + bespoke mobile/desktop clock designs + universal planet icon matrix.
3. **Team 3 (`heavens-cross-team-sync`)**: Live parallel-team codebase reconciliation + **Concept C** (native evolution of `mobile-instruments.js` & `stearns-margins.js`) + ready-to-dispatch per-team action packets with zero-conflict file boundaries.
