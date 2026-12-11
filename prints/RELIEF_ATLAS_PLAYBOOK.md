# Pathfindr Shaded Relief & Geology Atlas Playbook

Recovered from Codex's October–November 2026 builds (`west-maui-relief-atlas`, `south-maui-relief-atlas`, `haleakala-print-master-2026-11-03`) and consolidated with `CARTOGRAPHIC_STYLE.md` and `ARTWORK_PRESENTATION_GATE.md`.

---

## 1. Two Proven Visual Tracks

| Track | Reference Builds | Vertical Exaggeration | Output Size & DPI | Terrain / Color Architecture |
| --- | --- | --- | --- | --- |
| **A. Modern Geology + 3D Buildings** | West Maui (`west-maui-geology`), South Maui (`south-maui-geology`) | **`2.4×`** (Ibiza used `3.8×`) | `6,000 × 8,400 px` @ `300 DPI` (`20 × 28 in`), `180 px` frame inset (`5,640 × 8,040` map face) | USGS 3DEP `~10 m` ground + County 2023 building extrusions with NOAA 2023 LiDAR heights + USGS SIM 3143 (`1:100,000`) remapped geology palette + `25 m / 100 m` contours |
| **B. Historic Survey Plate + Dramatic Relief** | Haleakalā Crater (`haleakala-geology`) | **`3.2×`** | `10,800 × 11,850 px` @ `300 DPI` (`36 × 39.5 in`; centered on `36 × 42 in` Prodigi sheet `10,800 × 12,600`) | Authentic USGS historical topo/geology scans (datum-corrected `OHA-M` → NOAA grid → NAD83) draped directly on `10,200 × 7,969` 3DEP/LiDAR mesh (tiled `5×5` Cycles render @ `64` samples) |

---

## 2. Exact Blender Cycles Lighting & Compositing Formula (Track A)

- **Projection:** `EPSG:26904` (NAD83 / UTM Zone 4N), equal horizontal scale; true-north arrow accounts for grid convergence.
- **Terrain Mesh:** `1,500 × 2,138` (or scaled to aspect) from USGS 3DEP 1/3-arcsecond (`~10 m`), smoothed lightly with `gaussian_filter(z, 0.5) * land_mask` so ocean stays flat (`z = 0`).
- **Material (Neutral Clay/Paper):** `Principled BSDF` — Base Color `(0.65, 0.65, 0.65)`, Roughness `0.95`, Specular IOR Level `0.10`. Albedo is **not** baked in Blender; full-res cartographic color is registered separately in `compose.py`.
- **Sun:** Type `SUN` ("Late afternoon northwest sun"), `energy = 2.5`, angular diameter `5°` (`math.radians(5)`), warm color `(1.0, 0.88, 0.68)`, direction `Vector((0.8, -0.7, -0.55)).to_track_quat('-Z', 'Y').to_euler()`.
- **World / Sky Fill:** Cool sky `(0.65, 0.72, 0.85)`, strength `0.48` (creates warm sunlit ridges + cool blue-grey valley shadows).
- **Camera:** Top-down `ORTHO`, location `(0, 0, 60)`, rotation `(0, 0, 0)`, `ortho_scale = height` (portrait) or `width` (landscape).
- **Render Engine:** Cycles on Apple Silicon `METAL` GPU, `32–64` samples, denoising ON, `max_bounces = 4`, 16-bit RGB PNG, Color Management: `Standard` / Look `None` / Exposure `0` / Gamma `1`.
- **Albedo + Light-Pass Blend (`compose.py`):**
  ```python
  # Normalize against flat sea irradiance, preserving warm highlights and cool shadows
  ratio = light_pass / np.array([178, 177, 175], dtype=np.float32)
  rgb = cartography_rgb * np.power(np.clip(ratio, 0.2, 1.5), 1.8)
  rgb += rng.normal(0, 0.85, rgb.shape[:2])[:, :, None]  # subtle archival paper grain
  ```

---

## 3. Cartography, Linework, Palette & Typography Rules

- **Paper Margin & Frame:** Outer paper RGB `(230, 220, 200)` (or `(239, 229, 203)` on Haleakalā). Double rust frame `(155, 102, 54)` (`3 px` at inset `M=180`, `2 px` at `M-12`).
- **Geodetic Graticule:** Sampled UTM curves every `0.05°` (`3′`) in translucent rust `(148, 74, 53, 90)`, `2 px` wide. **Always knock out grid lines behind every text label** (`clear_grid` with `7 px` pad). Degree-minute ticks outside the frame at `36 px`.
- **Contours:** Generated via `contourpy` from `terrain.npy` — every **`25 m`** (`1 px`, RGB `170, 145, 104`), emphasized every **`100 m`** (`2 px`, RGB `154, 126, 88`).
- **Ocean Wash:** Flat water (`z = 0`), decorative exponential coastal wash (`450 m` decay from `(145, 174, 176)` at shore to `(194, 205, 199)` offshore). Disclosed as shoreline wash, not bathymetry.
- **Roads (OSM):** Major (`primary`/`secondary`/`tertiary`) cased `(143, 111, 71)` `7 px` with cream center `(234, 204, 139)` `4 px`; local roads `(152, 136, 105)` `2 px`.
- **Buildings (County + LiDAR):** Drawn in muted umber `(134, 118, 85)` with `(109, 96, 71)` `1 px` outline AND extruded in Blender at `terrainExaggeration`.
  - **Hard rule:** Keep **USGS 3DEP** as ground elevation. Raw NOAA LiDAR has a systematic vertical offset against 3DEP — use LiDAR **only** for relative roof-minus-local-ground building heights (≥6 roof returns, `2–65 m`, MAD ≤ `3 m`, else `6 m` schematic fallback).
- **Geology Fill Rule:** Replace green OSM `leisure=park` fills with USGS mapped geological units (`MapUnitPolys.json`). Neutral fallback `(214, 209, 194)` for any unmapped slivers (explicitly keyed). Contemporary surface water stays `(142, 172, 173)`.
  - South Maui reference geology RGBs:
    - `Qhn6` (<1,500 yr): `(185, 113, 133)` · `Qhn4` (3–5k yr): `(202, 145, 156)` · `Qhn3` (5–13k yr): `(208, 177, 176)`
    - `Qhn2` (13–30k yr): `(167, 155, 183)` · `Qhn1` (30–50k yr): `(158, 167, 185)` · `Qhn0` (50–140k yr): `(167, 173, 160)`
    - `Qkul` (Kula lava): `(218, 189, 159)` · Vents/cinders: `(193, 153, 91)` · Ash: `(145, 178, 176)`
    - Sand/dunes: `(224, 205, 145)` · Stream alluvium: `(205, 202, 171)`
- **Typography (`EB Garamond` only — verified for ʻokina & kahakō):**
  - Files: `prints/assets/fonts/EBGaramond.ttf` + `EBGaramond-Italic.ttf` (weights 400 / 500 / 600).
  - Never DejaVu Sans or Matplotlib defaults.
  - West Maui final sizes (`6000 × 8400`, `300 DPI`): Town title stack `200 px` (`48 pt`), coastal/beach italic labels `60–64 px` (`14.4–15.4 pt`), key heading `112 px` (`26.9 pt`), key entries `80 px` (`19.2 pt`), metadata `50–54 px` (`12–13 pt`), graticule ticks `36 px` (`8.64 pt`).
  - Leaders: Short shore connections only; **no leader may cross a headland (>35 px over land)**; zero label/frame/leader collisions verified programmatically (`review_artwork.py`).
- **Print Master vs. Social Exports:**
  - **Print master (Prodigi / `/prints/studio`):** Clean 300-DPI sRGB file with **no social handles or watermarks**.
  - **Social / Reddit export (`Desktop/MAPS/*-reddit.jpg`):** `pathfindr.world` above a compact horizontal row of monochrome Instagram / X / TikTok icons + handles (`@pathfindrmaps`, `@PathfindrMaps`, `@pathfindrgame`), under `20 MB` JPEG; or low-res full-map preview paired with macro 100% detail crops to deter scraping.

---

## 4. Verified Public Data Sources for All-Maui & Upcountry Editions

1. **USGS 3DEP 1/3-arcsecond (~10 m) DEM (public AWS S3):**
   - Full Maui requires 3 tiles:
     - `https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/n21w157/USGS_13_n21w157.tif` (West / Central / South Maui)
     - `https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/n22w157/USGS_13_n22w157.tif` (North West Maui tip)
     - `https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/n21w156/USGS_13_n21w156.tif` (Upcountry / Haleakalā / East Maui / Hāna)
2. **Modern Geology — Sherrod et al. (2021), USGS SIM 3143 Sheet 4 (Full Maui, `1:100,000`):**
   - Plate PDF: `https://pubs.usgs.gov/sim/3143/sim3143_sheet4.pdf`
   - Vector GIS database (polygons for all of Maui): `https://doi.org/10.5066/P9YWXT41`
   - Earlier 2007 sheet: `https://pubs.usgs.gov/of/2007/1089/Maui_2007.pdf`
3. **Historic Geologic & Topographic Surveys (Multi-Survey Island-Wide Potential):**
   - **Macdonald (1978) Haleakalā Crater (`1:24,000`):** `https://pubs.usgs.gov/imap/1088/plate-1.pdf`
   - **Stearns & Macdonald (1942) Geology of Maui:** `https://pubs.usgs.gov/publication/70161784`
   - **USGS Historical `1:24,000` Topographic Quads (1954–1957 series, `OHA-M` datum):** Available via USGS TNM AWS S3 (`prd-tnm.s3.amazonaws.com/StagedProducts/Maps/HistoricalTopo/PDF/HI/24000/`). ~17 quads cover all of Maui seamlessly (datum-reconciled from Old Hawaiian Maui Clarke1866 via NOAA grid to NAD83).
4. **County of Maui Building Footprints (2023, Full Island):**
   - `https://services3.arcgis.com/fsrDo0QMPlK9CkZD/arcgis/rest/services/BuildingFootprints2023_gdb/FeatureServer/0/query`
5. **NOAA / USGS / Woolpert 2022–2023 Maui LiDAR (EPT):**
   - `https://noaa-nos-coastal-lidar-pds.s3.amazonaws.com/entwine/geoid12b/10331/ept.json`
   - Metadata: `https://noaa-nos-coastal-lidar-pds.s3.amazonaws.com/laz/geoid12b/10331/metadata_hi2022_kah_lanai_maui_molo_oahu.xml`
6. **Hawaiʻi Official Coastline & Hawaiian Place Names:**
   - Coastline: `prints/data/maui.json` (`https://geodata.hawaii.gov/arcgis/rest/services/Terrestrial/MapServer/3`)
   - Official Hawaiian orthography (ʻokina / kahakō): Hawaiʻi Board on Geographic Names (`https://files.hawaii.gov/dbedt/op/gis/bgn/HBGN_Maui_Official_20151104_Alpha.pdf`) + Wehewehe (`https://wehe.hilo.hawaii.edu/`).
