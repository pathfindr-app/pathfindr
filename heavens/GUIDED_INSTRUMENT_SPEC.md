# Map of the Heavens — Guided Instrument Engine Specification (V3)

**Status:** Canonical owner-aligned specification (codified 2026-12-16)  
**Scope:** Full-Screen Voiced Guided Sky Experience (`#guided-tour-overlay`), Guided Instrument Modules (`heavens/src/ui/guided-*.js`), and App-Page Guide Discovery (`heavens/index.html`, `heavens/styles.css`, `heavens/src/app.js`).

---

## 1. Core Product Vision: "A True Living Celestial Instrument"

The Map of the Heavens Guided Walkthrough is **not** a passive slideshow over a static zoomed-out star map. It is a **precision engraved brass celestial instrument** that comes alive in exact lockstep with Leda's voice:

1. **Prominent Discovery on the Actual App Page (Not Just Intro Front):**
   - Desktop (`#top-bar` & Left Folio): A prominent, gilded, unmistakably legible **`✦ Guide`** button sits visibly in the primary masthead bar AND as a featured invitation in the workspace — never buried at the far right or only on the Tarot Intro card.
   - Mobile (`#mobile-crown` & `#mobile-glyph-dock`): Direct 1-tap **`Guide`** access directly on the active app screen (no digging inside a secondary `Views` pane).
   - Theme cohesion: Zero generic rounded boxes or SaaS badges; matches Archival Rag (default), Indigo Holo, and Gilded Obsidian copperplate linework + `EB Garamond` typography.

2. **Locked Outer Circle + Smooth Internal Aperture Lens Zoom:**
   - **Rule:** The outer brass graduated circle MUST stay **locked at the exact same screen size** throughout the tour (never shrinking, jumping, or blowing off-screen).
   - **Inside the Aperture (`r <= discRadiusPx`):** The starfield, constellations, Milky Way, planets, ecliptic, and 3D overlays smoothly **ease-in / ease-out** (`cubic` / `quintic` S-curve) to zoom (`1.0×` -> `2.4×`) and pan onto the active planet, glowing cyan ring, 30° zodiac slice, tightest transit beam, fast Moon race, or Conjunction/Aspect compass hinge.
   - **Manual Inspection:** Users can still tap outside the circle for the full unclipped starfield (`detailedSkyView`) or manually inspect/zoom when paused.
   - **Zero Lag / Zero Jumpiness:**
     - Sky LST rotations use smooth S-curve ease-in / ease-out slews (`guided-camera.js`) — NEVER violent exponential frame-1 snaps (`1 - exp(-5.4 * dt)`).
     - Hidden sidebars (`stearnsMargins`), print-plate summary builders, and non-visible trail rebuilds are skipped while `isGuidedTourOpen` is active so continuous motion holds locked 60fps.

3. **Precision Exterior Instrument Collar (`guided-instrument-collar.js`):**
   - Mounted 1:1 pixel-locked around the **outside perimeter** of the fixed sky circle (`r = discRadiusPx` to `discRadiusPx + collarMargin`).
   - **Inward / Core-Facing Typography:** Degree numerals, zodiac slice names, 12-House labels, and callouts along the outer collar face the **core of the circle** (radially oriented / curved tangentially around the rim with automatic bottom-arc upright flip for effortless legibility).
   - **Live Modes Driven by Lesson Data:**
     - `dual_layer` (Lesson I Step 1, Lesson II Steps 1–2): Explicit live legend & rim telemetry clarifying **GOLD ◆ = Frozen Birth Sky (your birth minute)** vs **CYAN ○ = Tonight's Live Sky (planets overhead now)** + active transit orb readout so the user is NEVER confused about what map layer they are viewing.
     - `degree_tracker` (Lesson I Steps 2–3): Live planet pointer tracking around the outer collar with exact degree, sign, and direction of motion (e.g., `MERCURY · 75° · 15° GEMINI ▸`, `MERCURY · 45° · 15° TAURUS ▸`), plus a clear **Planet Drive × Sign Style** modifier readout showing how Mercury's fixed drive (`MIND & SPEECH`) responds uniquely to Gemini (`AIR · QUICK`) vs Taurus (`EARTH · PRACTICAL`).
     - `houses_dial` (Lesson I Step 4): All 12 Houses engraved around the outside of the circle (`I SELF`, `II RESOURCES`, `III MIND`, `IV HOME`, `V JOY`, `VI CRAFT`, `VII LOVE`, `VIII DEPTH`, `IX VISION`, `X CAREER`, `XI CIRCLE`, `XII REST`), rotating live with the Eastern Horizon and illuminating `SELF`, `HOME`, `PARTNERSHIP`, `CAREER` on exact audio cues.
     - `aspect_vernier` (Lesson I Step 5, Lesson III Steps 1–5): Live sweeping exterior protractor arc (`0° → 60° / 90° / 120° / 180°`) with exact fraction (`360° ÷ 6 = 60°`) & angle vernier readout facing the core.
     - `pace_compare` (Lesson II Step 3): Clear fast-vs-slow exterior telemetry for **Moon (`~13.2°/day · 6–24h`)** and **Jupiter (`12y`) + Saturn (`29y`)**, guaranteeing unmissable visible indicators on BOTH the sky and outer collar even when Jupiter and Saturn span a wide separation.
     - `precession_dial` (Lesson V): Live `150 BCE → 2026 CE` exterior epoch vernier and `−30.4°` drift bracket.
     - `element_triad` (Lesson VI): 120° equilateral triad compass pointers tracking Fire / Earth / Air / Water signs.

4. **Unified In-Circle Mechanical Orrery / Lens Portals (`guided-instrument-collar.js` + `guided-tour-board.js`):**
   - Generalizes the Lesson IV Retrograde Orrery into a reusable **In-Circle Mechanical View** inside the locked circle:
     - **`planetary_pace_orrery`**: Zoomed-in top-down orbital mechanics model illustrating scale & speed — fast **Moon orbiting Earth** vs inner/outer planets (**Mercury 88d · Venus 225d · Jupiter 12y · Saturn 29y**) orbiting the Sun.
     - **`aspect_hinge_orrery`**: Zoomed-in mechanical aspect view centered on **Earth** with the two active planets on the ecliptic rim demonstrating **`0°` Conjunction alignment** and smooth angular opening (`60°/90°/120°/180°`).
     - **`retrograde_orrery`**: Heliocentric copperplate overtaking model projecting the live collinear Earth → Jupiter sightline onto the distant star ring to paint the cinnabar backward S-loop.

5. **Audio-Exact Beat Choreography & Pacing Control:**
   - Every beat `estSec` / `atFrac` in `heavens/src/ui/guided-tour-data.js` MUST be derived from actual probed/transcribed timestamps of Leda's MP3 clips (`heavens/assets/audio/guide/*.mp3`) with a gentle anticipation lead (`~0.25–0.35s`) so visual transitions ease in smoothly *with* her voice rather than snapping late or early.
   - **Playback Pacing Control:** Subtle hairline speed selector (`0.85× · 1× · 1.25×`) adjusts `audioEl.playbackRate` AND animation `dtSec` together so voice, sky slews, aperture zoom, collar pointers, and orreries stay 100% phase-locked.

6. **Bulletproof Transport & First-Step Guard:**
   - **No Backward Wrap at Step 1:** At `lessonIdx === 0 && stepIdx === 0`, `#btn-guided-prev` MUST be disabled (`disabled = true`, `aria-disabled="true"`) and `advanceGuidedStep(-1)` MUST be a strict no-op (NEVER wrap backward to Lesson VI).
   - **Rock-Solid Pause -> Wait -> Play Recovery:**
     - Pausing snapshots `audioEl.currentTime` into `guidedState.stepElapsedSec` and freezes all animations (sky slew, aperture zoom, 3D demo, collar, orrery).
     - Resuming after 1 second OR 10 minutes ALWAYS resumes audio + animations reliably (re-attaching handlers, recovering `readyState === 0` / stalled / errored / ended audio cleanly, and replaying from `0` if paused at the very end of a step).
   - **Interactive Field Notebook Click-to-Retrigger:**
     - Clicking ANY **Legend item** (`.guided-legend-item`), **Mini-diagram** (`#guided-mini-diagram`), **Formula line** (`#guided-formula-line`, e.g., `360° ÷ 6 = 60° · SEXTILE`), or **Scrubber beat tick** immediately jumps/retriggers that exact animation on the live instrument above (re-running compass sweeps, vernier pointers, aperture zoom, or orrery motion — even while paused!).

---

## 2. Data-Driven Lesson Schema (Extensible Engine Contract)

Future lessons added to `GUIDED_LESSONS` in `heavens/src/ui/guided-tour-data.js` should use these declarative fields so the engine drives them automatically without per-lesson hacks in `app.js`:

```js
{
  atFrac: 0.66,          // Exact fraction derived from transcribed MP3 timestamp
  estSec: 16.3,          // Exact seconds into clip
  legendKey: "Mercury",  // Legend item highlighted & clickable to jump here
  chalk: "...",          // Concise chalkboard takeaway
  formula: "...",        // Clickable instrument formula trigger
  camera: {              // Internal Aperture Lens target (outer circle stays locked!)
    zoom: 2.05,          // 1.0 = full disc, up to 2.6 = close-up planet/mechanics lens
    focus: "planet:Mercury" | "sign:Gemini" | "transit_beam" | "aspect_hinge" | "moon" | "outer_pair" | "center",
    easeSec: 1.35,       // Smooth ease-in-out transition duration
  },
  collar: {              // Exterior Instrument Collar mode & telemetry
    mode: "degree_tracker" | "houses_dial" | "dual_layer" | "aspect_vernier" | "pace_compare" | "precession_dial" | "element_triad",
    activeBody: "Mercury",
    activeHouse: 1,      // 1, 4, 7, 10, etc.
    badge: "...",
  },
  portal: {              // Optional In-Circle Mechanical View (inside locked circle)
    kind: "off" | "planetary_pace" | "aspect_hinge" | "retrograde",
    angleDeg: 0,
    phase: "station_rx",
  },
}
```

---

## 3. Mandatory Lesson-by-Lesson 3-Tier Adversarial QA Protocol

Every pass on the Guided Instrument MUST pass a **3-tier adversarial QA audit** across ALL 6 lessons + App-Page Discovery + Transport Controls:

1. **QA Tier 1 (`qa-tier1-prompt-auditor`):** Verifies every owner requirement & every lesson (Lessons I–VI) against real code, live browser Playwright/Chrome DevTools screenshots, computed DOM bounds, audio sync timestamps, and transport stress tests (Pause -> Wait -> Play, Prev disabled at L1S1, Click-to-Retrigger on L3S2 `360° ÷ 6 = 60°`, Jupiter/Saturn indicators in L2S3).
2. **QA Tier 2 (`qa-tier2-meta-auditor`):** Challenges Tier 1's findings, independently inspects raw pixels & geometry (verifying locked outer circle diameter delta `<= 1px` across zoom `1.0× -> 2.2×`, zero clipped/upside-down exterior collar text, zero overlap with dock/top-bar on Desktop `1440×900` and Mobile `390×844`, cohesion with Archival/Indigo/Obsidian themes, and zero regressions to sibling UI swarm features).
3. **QA Tier 3 (`qa-tier3-enforcer`):** Audits both Tier 1 & Tier 2 for real pixel/code/test proof and issues final **PASS / VETO** before presenting to the owner.
