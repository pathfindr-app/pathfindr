# Artwork Presentation Gate Review — Island-Wide Maui (`36 × 24 in`) v3.1

**Decision:** **PASS for owner review** (pending owner approval before any catalog publication or print submission).

## 1. Design Constraints & Reference Comparison
- **Output dimensions:** `10,800 × 7,200 px` @ `300 DPI` (`36.00 × 24.00 in`, exact `3:2` landscape), matching stock Prodigi SKUs `GLOBAL-FAP-24X36` (200gsm EMA), `GLOBAL-HPR-24X36` (Photo Rag), and `GLOBAL-CFP-24X36` (Classic Wood Framed Print, unmounted).
- **Outer frame-safe margins:** `M_X = 240 px` (`0.80 in`), `M_TOP = 640 px` (`2.13 in`), `M_BOT = 560 px` (`1.87 in`), keeping all rust frame lines, coordinate ticks, header, and footer safely inside wood frame rebates (~`0.28 in`).
- **Map face vs. supporting area:** Map face `10,320 × 6,000 px` (`61.92M px`, **79.6%** of sheet); footer key/scale band `10,320 × 456 px` (`4.71M px`, **6.1%** of sheet — well under the 28% limit; map-to-key ratio **13.2:1**).
- **Primary Pathfindr reference:** `prints/assets/studio/haleakala-geology.jpg` (`1200 × 1317`) and `prints/assets/studio/west-maui-geology.jpg` (`1200 × 1680`).
  - Adapted traits: (1) warm archival paper `#efe5cb` with centered `EB Garamond` title flanked symmetrically by mirrored `plumeria-divider.png` preserving original cream petals & sepia stems; (2) double-rust archival frame `(155, 102, 54)` with geodetic `6′` UTM graticule and exterior degree-minute ticks; (3) alternating-bar miles scale bar + true-north arrow (UTM Zone 4N convergence-adjusted) + compact horizontal archival keys.

## 2. Typography & Source Audit
- **Verified rendered fonts:** `EBGaramond.ttf` & `EBGaramond-Italic.ttf` (no DejaVu Sans or Matplotlib defaults).
  - Title `M A U I`: `240 px` (`57.6 pt`)
  - Subtitle: `58 px` (`13.9 pt`)
  - Attribution credit: `40 px` (`9.6 pt` italic)
  - Key headings: `46 px` (`11.0 pt`)
  - Key entries & scale labels: `38 px` (`9.1 pt`)
  - Footer metadata: `34 px` (`8.2 pt` italic; readable at `36 × 24 in` wall viewing distance)
  - Coordinate ticks: `36 px` (`8.64 pt`)
- **Authoritative geographic sources (zero AI generation on map face):**
  - USGS 3DEP 1/3-arcsecond (`~10 m`) DEM (`n21w157`, `n22w157`, `n21w156`)
  - All 17 USGS `1:24,000` Historical Topographic Quads (1954–1957, NOAA NADCON5 `OHA-M → NAD83`, de-gridded & green-fill stripped)
  - Official NPS Public Trails (`UNITCODE='HALE'`, 78 segments across Haleakalā Crater & Kīpahulu)
  - NOAA NCEI `DEM_mosaics/DEM_all` topobathymetry + PacIOOS UH SOEST HMRG `50 m` Main Hawaiian Islands multibeam bathymetry
  - Official NOAA Electronic Navigational Chart (`ENCOnline` MaritimeChartService, Layer 2: Depths & Soundings), high-pass extracted via `9×9` morphological `black_tophat`
  - Hawaiʻi Statewide GIS Coastline (`EPSG:26904`)

## 3. Defects Found & Revisions Made (v3 → v3.1)
- **Rejected v3 (`4.0×` and `4.5×`, `27°` low sun):** Full-resolution inspection of `v3` (`preview_4.5x.jpg`, `05_crater.jpg`) revealed two hard defects: (1) sunlit NW Haleakalā slopes (Upcountry/Kula/Pukalani) clipped to `#FFFFFF` white, washing out 1950s contour lines; (2) the low `27°` sun threw an overly dark, flat shadow blanket across South Haleakalā / Kahikinui.
- **Revisions applied in v3.1 (`4.2×` land / `1.9×` seafloor):**
  1. Raised sun to `37°` (`Vector(0.70, -0.62, -0.78)`) with softer `12°` angular sun disc and `0.62` cool sky fill; measured fresh exact flat sea-level irradiance `[204.0, 202.98, 201.0]`.
  2. Replaced unbounded power highlight curve with smooth `tanh` highlight roll-off capped at `1.13×` on land (`1.18×` ocean) plus post-shading 1950s ink reinforcement so Upcountry/Kula stays luminous warm archival parchment with razor-sharp vintage contours and place names.
  3. Increased `M A U I` title (`216 → 240 px`) and `plumeria-divider.png` height (`205 → 228 px`) for stronger 36-inch wall presence.

## 4. Inspected Proof Files & Unresolved Notes
- **Full 300-DPI master (Drive):** `v3_1_maui_historic_bathy_enc_land4.2x_bathy1.9x_36x24_300dpi.jpg` (`22.8 MB`, Drive ID `16HUNrDdUQYBDUsGVEj36Q1NiZAtJftcw`)
- **Inspected proofs:** Full `2400×1600` preview (`1JGRx1v2YcgJp_QBTTlrqjQSVJVtfOSvP`) + 1:1 native 300-DPI crops of header/plumerias (`1S5VFboHVOKVw0P2pgfrM_A0fbECVLQvB`), Molokini bathymetry/ENC (`1Wxc1G9eyeteiYcrmAzMbHacJXVXckvxt`), Upcountry/Pukalani/Haʻikū (`17sbS0Ihkrr68JnilrpfFSqsxMvZobyfV`), Haleakalā Crater & NPS trails (`1onWCE_Lj6b6YzAJ2XnmYlmkj5m5fUBvI`), Kīpahulu/Hāna bathymetry (`14KiniycNENp9fhCdYmXR9AE7OMdVWxsV`), and footer keys (`1kZJmc11RZmfLqFeEY9FjjIRifVHwiC_R`).
- **Minor note for owner review:** A subtle quad-edge brightness difference exists along the vertical seam between the 1954 Paia/Makawao/Haiku quad pairs visible only at 100% zoom (`04_upcountry_pukalani.jpg` center) due to differing historical print ink weight between the 1954 and 1957 press runs; easily equalizable by per-quad ink quantile matching if desired, and invisible at normal viewing distance.
