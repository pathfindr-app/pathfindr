# Leda Sky Dispatches: Blender 4.2 EEVEE Next Lookdev & 3D Explainer Standard

**Workstation:** `kylepc` (Windows, NVIDIA GeForce RTX 3070)  
**Executable:** `C:\Program Files\Blender Foundation\Blender 4.2\blender.exe` (`Blender 4.2.3 LTS`)  
**Render Engine:** `BLENDER_EEVEE_NEXT` (hardware GPU accelerated, AgX color management)  
**Reusable Python Kit:** `video-studio/leda-sky-dispatches/scripts/blender_lookdev_kit.py`

---

## 1. Core Mandate: Mathematically & Astronomically Accurate 3D Explainers
Never rely on generative video or flat static AI diagrams to explain orbital mechanics, axial tilt, solar altitude arcs, lunar phases, eclipses, or horizon geometry. Whenever Leda explains **how** a celestial phenomenon works functionally, render a **real, mathematically exact 3D Blender EEVEE animation**:
- Earth's axial tilt is modeled at exact **`23.439°`** relative to the ecliptic normal.
- Local horizon solar arcs are computed directly from `truth_receipt.json` (e.g., Haleakalā `20.7097° N`: June 21 solar noon `87.2°`, Dec 21 solar noon `45.9° S`, sunset azimuth `245° WSW`).
- Lunar phase lighting angle matches exact elongation from `truth_receipt.json` (`138°–142°` -> `88%` Waxing Gibbous, lit on the right).
- Camera moves are smooth museum-orrery easing (`easeInOutQuint` / slow macro dolly, never frantic video-game zooms).

---

## 2. Mandatory High-Craft PBR Textures with Physical Imperfections
**HARD RULE:** Zero flat plastic or untextured solid colors. Every hero material MUST include layered surface imperfections (micro-roughness variation, fine scratches, organic bump/normal relief, subtle edge wear or patina):
- **Antique Brushed Brass / Hammered Gold (`make_imperfect_brass_mat`, `make_hammered_gold_mat`):**
  - Base color `#DCBA6C` / `#E6C46A` modulated by high-frequency Noise + Musgrave/Fractal patina darkening in recesses.
  - Anisotropic directional brushed micro-scratches (`Mapping` stretched `1:18` into `Noise` + `Bump` strength `0.06–0.12`).
  - Roughness map driven by dual-scale smudge/wear noise (`0.16–0.38`) so specular highlights break up like real heirloom observatory hardware.
- **Volcanic Basalt / Architectural Stone (`make_basalt_stone_mat`):**
  - Layered Voronoi cellular fracture + multi-octave FBM pores + warm mineral dust tint (`#4A3C35` to `#2B2524`, Haleakalā terracotta cinder accents `#7C4A3B`).
  - Strong multi-scale bump (`0.28–0.45`) and rough matte variation (`0.68–0.92`).
- **Tactile Archival Parchment / Ceramic Earth Globe (`make_archival_earth_mat`):**
  - High-res procedural or NASA/Natural-Earth projected continent relief with subtle cotton-paper/enamel micro-bump, ocean satin sheen (`roughness 0.35`), matte ochre-sage landmasses (`roughness 0.72`), and brass latitude/longitude graticule rings!
- **Luminous Solar & Star Plasma (`make_solar_glow_mat`):**
  - Warm champagne-gold core (`Emission` strength `5.5–12.0` driving real Compositor Bloom!) with turbulent mottled surface granulation so it never clips to a flat yellow circle.
- Optional custom projected textures (stones, hammered metal, carved reliefs) can be generated via `image-generator` (Nano Banana) as seamless square texture maps (`art/tex_*.png`) and UV/box-projected into `ShaderNodeTexImage` + roughness/bump sockets!

---

## 3. Mandatory Blender 4.2 Compositor Stack (Bloom + Subtle Chromatic Aberration)
Blender 4.2 EEVEE Next moved Bloom out of Render Properties and into the **Compositor**. Every scene built by this studio MUST call `setup_studio_compositor(scene)` from `blender_lookdev_kit.py`:
1. **`scene.use_nodes = True`**
2. **Real Optical Bloom (`CompositorNodeGlare`):**
   - `glare_type = 'FOG_GLOW'`
   - `quality = 'HIGH'`
   - `threshold = 1.10` (cleanly blooms solar discs, brass specular glints, glowing orbital arcs without washing out midtones)
   - `size = 7`
   - `mix = -0.35` (blends natural soft halo over crisp sharp 3D geometry)
3. **Subtle Chromatic Aberration (`CompositorNodeLensdist`):**
   - `use_fit = True`
   - `inputs['Distort'].default_value = -0.004` (barely perceptible optical glass curve)
   - `inputs['Dispersion'].default_value = 0.0055` (**very small, tasteful optical prism shimmer** along bright gold edges — NEVER exceed `0.010`!)
4. **Color Management:**
   - `view_transform = 'AgX'`
   - `look = 'AgX - Medium High Contrast'`
   - `exposure = 0.0` (tune lights cleanly rather than crushing exposure)

---

## 4. Fast Lookdev Gate (Never Render 240 Frames Blind!)
Every Blender render script MUST support `--preview-only` (renders 1 key hero frame + 1 alternate angle in `< 3 seconds` on RTX 3070). The Blender TD MUST visually inspect the preview PNG via `read_file` to verify PBR imperfections, Bloom halo, subtle Chromatic Aberration, safe-zone caption headroom (`y = 1420..1580` kept calm!), and astronomical angles BEFORE launching the full 24fps animation pass.
