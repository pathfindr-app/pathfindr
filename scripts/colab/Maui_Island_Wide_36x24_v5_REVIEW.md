# Artwork Presentation Gate Review — Island-Wide Maui (`36 × 24 in`) v5 Three-Colorway Suite

**Decision:** **PASS for owner review** (three stock Prodigi `36 × 24 in` Edition 3 colorways ready for owner selection before catalog publication or printing).

## 1. Editions & Dimensions
- **Exact Prodigi Stock Spec:** `10,800 × 7,200 px` @ `300 DPI` (`36.00 × 24.00 in`, `3:2` landscape; stock SKUs `GLOBAL-FAP-24X36`, `GLOBAL-HPR-24X36`, `GLOBAL-CFP-24X36`), outer frame-safe margins `M_X = 240 px`, `M_TOP = 640 px`, `M_BOT = 560 px`, map face `10,320 × 6,000 px` (`79.6%` of sheet).
- **Three Colorways (all Edition 3 architecture: Elevation Tint + Seam-Free 1954–1957 True-Color USGS Survey + 3D Bathymetry + NOAA ENC + NPS & State Trails + State & County Parks):**
  1. **Colorway 1 — Archival Parchment & Slate (`v5_cw1_archival_parchment`, `28.6 MB`):** Warm archival paper `#efe5cb`, rust frame `(155, 102, 54)`, sage-to-terracotta elevation tint, celadon-to-Prussian-slate bathymetry.
  2. **Colorway 2 — Pacific Turquoise & Coastal Mist (`v5_cw2_pacific_coastal`, `29.5 MB`):** Crisp alabaster paper `#f4f1ea`, coastal bronze-slate frame `(64, 96, 112)`, eucalyptus-jade to basalt elevation tint, lagoon turquoise to Pacific navy bathymetry.
  3. **Colorway 3 — Hawaiian Terracotta & Copperplate (`v5_cw3_volcanic_terracotta`, `27.7 MB`):** Aged linen paper `#ebe0c8`, burnt-sienna frame `(134, 72, 42)`, golden-ochre to Haleakalā red-earth terracotta elevation tint, antique verdigris-to-deep-marine bathymetry.
  4. **Colorway 4 — Orange Sunshine (`v5_cw4_orange_sunshine`):** Exact Pathfindr `'orange-sunshine'` signature palette (`#fff3d8` sunshine cream paper, `#edaa60` apricot-amber sunset sea fading to burnt umber canyons, golden-honey to burnt-terracotta elevation tint, `#a97137` bronze frame, `#c65720` vermilion north needle).
  5. **Colorway 5 — Rosewood Pink (`v5_cw5_rosewood_pink`):** Exact Pathfindr `'rosewood'` signature palette (`#f7ece7` blush cotton paper, `#d4bac0` dusty rose-pink sea fading to wine-plum canyons, petal-blush to hibiscus-rosewood elevation tint, `#ab7a77` rosewood frame, `#9d435b` berry north needle).

## 2. Authoritative Data Layers Verified
- USGS 3DEP 1/3-arcsecond (`~10 m`, 3 tiles) rendered at `4.2×` land / `1.9×` seafloor on NVIDIA L4 GPU (`37°` soft NW sun, `[204.0, 202.98, 201.0]` flat reference).
- All 17 USGS `1:24,000` Historical Topographic Quads (1954–1957, NOAA NADCON5 `OHA-M → NAD83`, 4-corner polygon clipped, cross-quad equalized true-color ink).
- NOAA NCEI `DEM_all` topobathymetry + PacIOOS UH HMRG `50 m` multibeam bathymetry + NOAA `ENCOnline` Layer 2 soundings & hydrographic contours.
- **Official Trails & Parks Added in v5:**
  - **78** official National Park Service trail segments (`NPS_Public_Trails`, `UNITCODE='HALE'`, Haleakalā Crater & Kīpahulu)
  - **29** official State of Hawaiʻi `Nā Ala Hele` trails (`geodata.hawaii.gov/arcgis/rest/services/Terrestrial/MapServer/34`, DLNR DOFAW)
  - **8** official Hawaiʻi State Parks (`Infrastructure/MapServer/16`, `14,239 px`)
  - **135** official Maui County Parks (`services3.arcgis.com/fsrDo0QMPlK9CkZD/.../Parks/FeatureServer/0`, `73,810 px`)

## 3. Visual QA Checks Passed (1:1 Native 300 DPI)
- **Header (`01_header_clean_plumeria`):** Extended border lines removed completely; clean `M  A  U  I` (`262 px` EB Garamond) flanked only by original mirrored `plumeria-divider.png` (`242 px`) + centered subtitle (`56 px`) strictly narrower than plumeria span. Zero collisions.
- **Footer (`05_footer_5block_credits`):** All 5 blocks (`Scale + 8-pt Compass Rose`, `BATHYMETRY DEPTH`, `LAND ELEVATION`, `SURVEY, TRAILS & PARKS`, `SOURCES & CREDITS` ending in `Composited by Pathfindr Maps · 36 × 24 in`) align cleanly from `x = 256` to `x = 10,540` with zero text collisions or clipping.
- **Map Detail (`02_kihei_parks_survey`, `03_west_maui_state_trails`):** Zero interior grid lines, zero yellow artifacts, zero blank quad seams; `Kihei`, Kamaʻole/Kalama/Lahaina county parks, Waiheʻe Ridge & Lahaina Pali `Nā Ala Hele` trails, and Haleakalā NPS trails all legible and well-balanced.
