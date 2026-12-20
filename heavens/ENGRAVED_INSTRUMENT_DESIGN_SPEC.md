# Map of the Heavens — Engraved Instrument Design Specification

Authoritative visual, typographic, color-token, and interaction specification for **canvas-inked, boxless instruments** (starting with the Desktop Brass Compass and transferable directly to Mobile and all sibling instruments).

> **North Star:** Every instrument beside or beneath the circular star map must look **hand-drawn and engraved directly onto the underlying cotton-rag paper plate** — sharing the exact same typography, linework craft, and theme inks as the sky circle itself. Zero dark cards, zero glassmorphic panels, zero SaaS pills or video-game button boxes.

---

## 1. Core Visual Rules ("Inked Directly on the Plate")

1. **Zero Container Chrome:**
   - Layout containers (`#compass-drawer`, `#mobile-compass-stage`, headers, grids, strips) exist purely for CSS positioning/grid geometry and MUST be visually invisible:
     ```css
     background: transparent !important;
     background-image: none !important;
     border: none !important;
     border-radius: 0 !important;
     box-shadow: none !important;
     backdrop-filter: none !important;
     -webkit-backdrop-filter: none !important;
     ```
   - Structural dividers use at most a single fine engraved hairline (`1px solid var(--cmp-line-faint)`).
2. **Zero Boxed Buttons or Pills:**
   - Interactive controls (`A`/`B` anchor slots, `Swap`, `Clear`, `×`, quick-pick planets, `▶ Constellations Traversed`, traversed constellation names, aspect links) render as **unboxed engraved typography and glyphs** directly on the paper.
   - Active, armed, or hover states are signaled through **color shift + crisp hairline underline** (`border-bottom: 1px solid var(--cmp-a)` / `var(--cmp-b)` / `var(--cmp-traveler)`), never filled rectangles or rounded SaaS badges.
   - On touch/mobile, preserve comfortable `44px` hit targets using **invisible padding** around unboxed typography — never visible button boxes.
3. **Uniform Map Typography (`EB Garamond`):**
   - Every element inside an instrument — headings, buttons, numbers, prose, and SVG `<text>` — MUST use `"EB Garamond", Georgia, serif` to match the engraved sky map.
   - **Instrument titles & kickers:** uppercase, `letter-spacing: 0.12em–0.20em`, medium weight (`500–600`).
   - **Numerical readouts (degrees, Alt/Az, RA/Dec):** `font-variant-numeric: tabular-nums`.
   - **Guidance / marginalia / catalog origins:** italic serif in `--cmp-ink-soft`.
   - **Paper-grain legibility without boxes:** apply a subtle, theme-matched paper halo (`text-shadow: 0 1px 4px var(--cmp-halo), 0 0 10px var(--cmp-halo)` on dark/mid plates; `0 1px 4px var(--cmp-halo)` on light cotton rag) and `filter: drop-shadow(0 1px 2px var(--cmp-halo))` on SVGs.
4. **Clear Sky-Circle Margin:**
   - Instruments must never clip or crowd the engraved circular horizon rim (`WEST HORIZON` / `SOUTH HORIZON`).
   - On desktop, `#compass-drawer` dynamically fits the open right paper margin: `width: clamp(276px, calc(50vw - 41.5dvh - 30px), 398px); right: 18px;`.

---

## 2. 10-Theme Engraved Ink Token System (`--cmp-*`)

All dynamic points, sightlines, dome arcs, and labels MUST bind to theme-native ink custom properties so every instrument reads with high contrast across all 10 paper plates (dark, mid-tone matte, and sunlit light rag):

| Theme Body Class | Paper Plate | `--cmp-ink` | `--cmp-ink-soft` | `--cmp-line` | `--cmp-a` (Point A `◆`) | `--cmp-b` (Point B `◎`) | `--cmp-arc` | `--cmp-aspect` | `--cmp-traveler` | `--cmp-halo` |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `:root` / `body.is-ahsoka` | Ahsoka Indigo | `#f8ecd0` | `#d9cca8` | `rgba(246,212,121,.72)` | `#f8d474` | `#7ceeff` | `#7ceeff` | `#f8d474` | `#ffffff` | `rgba(4,11,17,.74)` |
| `body.is-archival` | Archival 1850 | `#f4ebd4` | `#d8ceb8` | `rgba(239,224,188,.76)` | `#f4d27e` | `#a8e2f0` | `#f0dfb4` | `#f6d57a` | `#fffcf4` | `rgba(14,14,13,.72)` |
| `body.is-gilded` | Gilded Obsidian | `#fae4a8` | `#dfca96` | `rgba(248,215,127,.78)` | `#ffda6e` | `#8ceaff` | `#f8d268` | `#ffe284` | `#fff9e6` | `rgba(10,9,7,.78)` |
| `body.is-rose` | Archival / Cosmic Rose | `#fff9fc` | `#f9e2ec` | `rgba(255,245,250,.84)` | `#ffe49c` | `#a6f4ff` | `#fff7fa` | `#ffe49c` | `#fff6c8` | `rgba(46,20,32,.62)` |
| `body.is-dune` | Dune Tarot | `#fdecc8` | `#e5c99c` | `rgba(250,214,137,.78)` | `#ffd574` | `#68d4ff` | `#fad27a` | `#ffe08a` | `#ffffff` | `rgba(18,10,5,.76)` |
| `body.is-emerald` | Emerald / Cosmic Jade | `#fffdf5` | `#e4f4ec` | `rgba(250,244,224,.80)` | `#ffe294` | `#a8fce0` | `#f8f2dc` | `#ffe294` | `#ffffff` | `rgba(14,36,27,.64)` |
| `body.is-sky` | Archival Sky | `#ffffff` | `#e6f4ff` | `rgba(255,255,255,.84)` | `#ffea9c` | `#c8f4ff` | `#ffffff` | `#ffea9c` | `#fff8d6` | `rgba(16,40,60,.60)` |
| `body.is-sun` | Archival Sun (Light Rag) | `#22170a` | `#4a371b` | `rgba(42,30,13,.78)` | `#8c520a` | `#0e5874` | `#164f66` | `#8c520a` | `#a62c14` | `rgba(246,238,200,.78)` |

**Semantic Coding:**
- **Point A (`◆`)** always carries `--cmp-a` (anchor slot, SVG marker & label, left ledger kicker, active quick-pick mark).
- **Point B (`◎`)** always carries `--cmp-b` (target slot, SVG marker & label, right ledger kicker, active quick-pick mark).
- **Active Sightline Arc** uses `--cmp-arc` for astronomical sky arcs and `--cmp-aspect` for verified planetary/natal aspects (strictly Law 3).
- **Traversal Traveler Bead & Lit Constellation** use `--cmp-traveler`.

---

## 3. Hand-Drawn SVG Linework & Celestial Cross-Section Geometry

When drawn directly over textured paper without a dark box, thin hairline strokes disappear. Use confident copperplate engraving weights (`viewBox="0 0 320 176"`):

- **Double-ring outer dome arc** (echoing the main sky map's rim): outer arc `stroke-width: 1.55`, concentric inner arc `stroke-width: 0.85` (`--cmp-line-faint`).
- **Protractor graduation ticks:** radial ticks every `15°` (minor `3.0px` inward) and `30°` (major `5.2px` inward) along the outer dome arch (`stroke-width: 1.05`).
- **Horizon plane (`0°`):** `stroke-width: 1.65` (`--cmp-line`) with live rotating azimuth ticks.
- **Active sightline arc:** `stroke-width: 2.35` crisp core + `6.2px` (`0.24` opacity) engraved aura + perpendicular brass divider ticks (`1.3px`).
- **Endpoint halos:** `stroke-width: 1.35`, colored by `--cmp-a` / `--cmp-b`.
- **Single angle headline:** centered cleanly at the top of the SVG (`font-size: 13px`, `--cmp-ink`).

### Coordinate Derivation (Sky-Chart "Looking Up" Parity)
- **Vertical (`y`) = Altitude:** `0°` sits on the flat horizon line (`y = 122`); `+90° ZENITH` sits at the top of the dome (`y = 36`); negative altitudes dip below the horizon (`y = 122..158`).
- **Horizontal (`x`) = Looking-Up Azimuth Projection:** `sx = sin(effBearing - azDeg) * cos(altDeg)`. Matches the circular star map: North up (`Az 0°`), **East LEFT (`Az 90°`)**, **West RIGHT (`Az 270°`)**.
- **Center `N/S` Line:** The vertical dashed meridian where both due North (behind the dome) and due South (in front of the dome) project onto the 2D East–West cross-section. The mini top-left zenith circle (`N` pointer) disambiguates North vs South depth at a glance.

---

## 4. Information Hierarchy & Anti-Redundancy Contract

1. **Header Row (Single Line, Zero Wrapping):**
   - Row 1: Compass glyph + `COMPASS` left; unboxed `⇄  Clear  ×` right.
   - Row 2: `◆ A <Anchor>  ↔  ◎ B <Target>` inline with color-coded hairline underlines.
   - Row 3: Unboxed engraved quick-pick celestial body strip (`☉ Sun  ☽ Moon ...`) with subtle right-edge scroll fade.
2. **Single Angle Readout (Zero Repetition):**
   - Show the angular separation **once** cleanly as the engraved headline above the dome (e.g., `100.6°`, or `121.0° · △ TRINE · Δλ 121.0°` for planetary aspects).
   - **Never** show boxed `IAU SKY` / `SKY ARC` domain pills, `CELESTIAL SEPARATION` badges, duplicate `Separation` grid cells, or astronomical `SKY ARC` / `DOMAIN: Pure Astronomy` formula pills.
3. **Side-by-Side Point A & Point B Row:**
   - `.cds-metrics` uses a 2-column grid with **Point A** (`◆ A · <Name>`) on the left and **Point B** (`◎ B · <Name>`) on the right on the **same horizontal row**, showing live horizon visibility (`Above/Below Horizon · ±Alt° Dir`) and `Az · RA, Dec`.
   - For `mode === "astrological_aspect"` ONLY (Law 3), render one full-width `TROPICAL ASPECT` row directly above the side-by-side `A | B` row.
4. **Concise Marginalia Only:**
   - Idle/ready state: one single italic line (*"Tap any two targets on the sky — or pick from above. Click outside the circle to clear."*). Hide empty insight sections so zero stray divider hairlines remain.
   - Constellation pairs: concise catalog origin / lore line only (no repeating separation degrees or visibility sentences already displayed above).

---

## 5. Interactive Behaviors (Shared Desktop & Mobile Contract)

1. **`▶ Constellations Traversed` Playback Sweep & Clickable Stops:**
   - `computeTraversedConstellations(vecA, vecB, skyMeta, samples)` computes real J2000 SLERP IAU boundary hits and attaches `[tStart, tEnd, tMid]` intervals in `[0, 1]` to every traversed constellation.
   - Clicking **`▶ Constellations Traversed`** runs a smooth `requestAnimationFrame` sweep (`t: 0 → 1`) that simultaneously:
     - Glides the engraved `.cds-traveler` diamond bead + active constellation label along the Compass SVG quadratic Bézier arc.
     - Glides the luminous traveler reticle along the true 3D J2000 SLERP great-circle arc on the main sky map (`engine.setCompassTraversalProgress(t, name)`), handing off to a horizon rim beacon when below horizon.
     - Illuminates each traversed constellation in the main sky spotlight (`engine.focus.selectMany([entityIndex])`) and highlights its name in the list (`.is-traversed-active`) while smoothly dimming passed constellations (`.is-traversed-passed`, `opacity: 0.42`).
   - Clicking **any individual traversed constellation name** immediately jumps the traveler to `con.tMid`, lighting up that constellation on both the sky map and the Compass diagram (clicking it again clears the pin and restores `A ↔ B`).
   - **Mandatory 60fps DOM Stability Guardrail:** Memoize the SVG, metrics, and traversed-constellation DOM signatures (`lastSvgDomSig`, `lastMetricsDomSig`, `lastTraversedDomSig`) so 60fps sky-clock ticks **NEVER** tear down and recreate `.cds-con-chip` buttons mid-click.
2. **Tap/Click Outside the Sky Circle to Exit & Clear:**
   - Tapping/clicking open paper outside the circular aperture (`isClientPointOutsideAperture(clientX, clientY, bounds, 2)`) while Compass is active cleanly clears and exits Compass mode (`setCompassMeasureActive(false)`), while interactions inside the Compass instrument itself remain unaffected.
3. **Interactive Engraved Sky Orientation Dial (`.cds-bearing-dial`):**
   - Persistently mounted in the open top-left corner of `.cds-svg-wrap` (never torn down during 60fps dome updates so `setPointerCapture` holds smoothly during drag).
   - Double concentric bezel + 12 engraved `30°` ticks + fixed 12-o'clock lubber mark (`▾`) + rotating sky-rose (`N` top, `E` left, `S` bottom, `W` right — matching looking-up parity!) + live mini-sky A/B dots & chord.
   - Dragging around the dial, scrolling mouse wheel over it (`±5°`), or pressing Arrow keys rotates BOTH the circular star map (`engine.setCompassBearing(deg)`) and the Compass dome cross-section (`ptA`, `ptB`, horizon ticks, and `◂ E / N/S / W ▸` cardinals) in real-time lockstep; double-clicking or tapping `↺` snaps cleanly back to `0° N`.

---

## 6. Reference Implementation Files (Desktop)

- Styles & 10-Theme Ink Tokens: `heavens/desktop-ui.css` (Section `2F-2. BOXLESS HAND-DRAWN ENGRAVED COMPASS INSTRUMENT`)
- SVG Renderer, Metrics Ledger & Traversal Sweep Controller: `heavens/src/ui/desktop-instruments.js`
- 3D Sky Arc Traveler Bead: `heavens/src/render/sky-demo-layer.js` & `heavens/src/render/engine.js` (`setCompassTraversalProgress`)
- Spotlight Sync, Formula Gate & Outside-Circle Dismissal: `heavens/src/app.js`
- Regression Tests: `heavens/tests/desktop-ui-redesign.test.mjs`

### Notes for Mobile Transfer (`mobile-ui.css` & `mobile-instruments.js`)
- Reuse the exact `--cmp-*` 10-theme ink variables, `"EB Garamond"` font lock, zero-box transparent stage, thicker SVG stroke weights, side-by-side 2-column `A | B` row, single angle headline, memoized clickable `▶ Constellations Traversed` sweep, and tap-outside-circle exit.
- Keep `44px` minimum tap targets via transparent padding on mobile buttons (`A`/`B` slots, quick-pick items, `▶ Constellations Traversed`, and constellation names) without adding boxes or borders.
- Strictly preserve `heavens/AGENTS.md` Laws 1–4 (`toFiniteNumberOrNull`, Law 3 domain separation, single `compass-engine.js` math).
