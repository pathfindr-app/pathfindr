# Artwork Presentation Gate Review — Island-Wide Maui (`36 × 24 in`) v4.2 Three-Edition Suite

**Decision:** **PASS for owner review** (three side-by-side editions: Pure Sculpted Clay `v4_01`, True-Color 1954–1957 Survey `v4_2_02`, and Subtle Elevation Tint + True-Color Survey `v4_2_03`). Owner approval required before catalog release or printing.

## 1. Editions & Output Dimensions
All three editions share exact Prodigi stock `36 × 24 in` (`10,800 × 7,200 px` @ `300 DPI`, `3:2` landscape; stock SKUs `GLOBAL-FAP-24X36`, `GLOBAL-HPR-24X36`, `GLOBAL-CFP-24X36`), outer margins `M_X = 240 px`, `M_TOP = 640 px`, `M_BOT = 560 px`, map face `10,320 × 6,000 px` (`79.6%` of sheet; footer key `~6%`, ratio `>13:1`):
1. **Edition 1 — Pure Sculpted Clay (`v4_01_maui_sculpted_clay`):** Tactile archival limestone clay `(234, 224, 202)` with DEM curvature micro-cavity sculpting + multi-scale mineral grain, `4.2×` land / `1.9×` seafloor relief, NOAA ENC soundings.
2. **Edition 2 — True-Color 1954–1957 Survey (`v4_2_02_maui_1950s_true_color_survey`):** Polygon-clipped, cross-quad histogram-equalized 17-quad 1954–1957 USGS `1:24,000` mosaic preserving authentic sepia contours, vintage red highways, blue streams/reservoirs, and sharpened black place names (`Kihei`, `Lahaina`, `Wailuku`, `Paia`, `Haiku`, `Makawao`, `Pukalani`, `Hana`) + 78 NPS trails.
3. **Edition 3 — Subtle Archival Elevation Tint + True-Color Survey (`v4_2_03_maui_elevation_tint_survey`):** Subtle 7-stop museum hypsometric ramp (`0 m` coastal sand → sage foothills → rainforest olive → subalpine golden-ochre → volcanic terracotta-sienna → `3,055 m` Haleakalā summit ash-ivory) beneath the true-color 1950s survey, paired with a matching 6-band `LAND ELEVATION` key beside `BATHYMETRY DEPTH`.

## 2. Layout, Typography & Compass Upgrades
- **Header:** Centered `M  A  U  I` (`256 px` / `61.4 pt` EB Garamond) flanked symmetrically by mirrored `plumeria-divider.png` (`224 px` tall) with extended double archival hairline rules spanning `x = 920 .. 9,880`; subtitle (`56 px`) strictly narrower than plumeria span; long data-source credits moved to a single-line italic colophon (`30 px`) at `y = 7,122`.
- **Gridding removed:** Interior rust graticule lines removed from map face; crisp exterior `6′` degree-minute ticks retained outside double-rust frame `(155, 102, 54)`.
- **Compass rose:** 4×-supersampled classic 8-point engraved nautical compass rose (`250 px` diameter, dark/gold faceted star points, rust true-north needle, concentric 16-tick degree ring, UTM Zone 4N grid convergence rotated).

## 3. Defects Caught & Rejected During Visual QA
- **v4.0 (`v4_02`, `v4_03`) — REJECTED:** Unsuppressed yellow-green woodland pixels turned bright acid yellow on West Maui/Kula/Kīhei; rectangular bounding-box clipping left a ~27 px blank vertical strip between rotated UTM quads through Kīhei and Haʻikū.
- **v4.1 (`v4_1_02`, `v4_1_03`) — REJECTED:** Snapping `bb` to `0.125°` extended outside GeoTIFF collar bounds, introducing black `nodata=0` bars across quad joins.
- **v4.2 (`v4_2_02`, `v4_2_03`) — PASSED:** Exact TNM neatline 4-corner tilted UTM trapezoid clipping (`eps = 0.00040°`), `dst_nodata = 245`, and strict anti-yellow chromatic woodland suppression eliminated 100% of yellow artifacts, black bars, and blank quad seams. Verified at 1:1 (`300 DPI`) across Kīhei (`Kihei` legible south of `Kealia Pond`), Upcountry (`Paia`, `Haiku`, `Makawao`, `Pukalani`), Haleakalā Crater (`NPS trails` + red park boundary), Molokini (`NOAA ENC soundings`), Header, and Footer.
