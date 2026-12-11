# Mauka to Makai header review — October 3, 2026

## Scope and reference

This is a copy revision to the existing owner-directed ten-place Maui atlas, not a new geographic composition. The question remains: where are the ten numbered Maui places in relation to the island's land and seafloor? The owner requested **Mauka to Makai** at upper right and **Topography & Bathymetry** at upper left, with the existing personal-atlas heading and plumeria. The latter is a technical description of the two mapped surfaces, not a literal translation of the Hawaiian phrase.

Reference: the previous canonical 8 × 10 export, `output/aloha-aina-8x10-digital.png`. Same-scale old/new header proof: `output/mauka-to-makai-header-comparison.png`. Traits retained: centered Maui title, balanced side inscriptions above paired plumeria, and a separate map frame below the header. The new left phrase is longer; the comparison shows it still clears the main title and ornament rule.

Output: `output/mauka-to-makai-8x10-digital.png` (2400 × 3000 pixels, 8 × 10 inches at 300 DPI) and matching SVG. Phone overview: `output/mauka-to-makai-phone-proof.png` (390 × 488). Copy budget remains ten names and ten two-line notes; only the two side inscriptions changed. Reading order: personal atlas, Maui, side inscriptions, framed map, ten-place index.

## Sources and typography

- Hawaiian directional usage: [NPS Haleakalā](https://www.nps.gov/hale/learn/historyculture/archeology.htm), accessed October 3, 2026. “Mauka to makai” describes travel from mountain toward sea.
- Bathymetry means seafloor depth/shape: [NOAA Ocean Service](https://oceanservice.noaa.gov/facts/bathymetry.html), accessed October 3, 2026.
- Maui land and ocean geometry: UH HMRG / PacIOOS 50 m bathymetry/topography, sampled for this decorative print; Hawaiʻi Statewide GIS coastline; OpenStreetMap contextual features. Source and use conditions are documented in `prints/data/README.md`. Ten pin names, coordinates and place-specific references remain in `prints/maui-highlights.js`. No geographic anchors or measured values changed in this revision.
- Header lettering: Baskerville regular/italic with Georgia fallback; main title Baskerville/Palatino/Georgia. Body/place lettering uses the project lettering asset and Baskerville. These fonts were chosen for the existing atlas's engraved print character. `fc-match` resolves Baskerville and Georgia locally. The old/new same-scale crop was examined with the actual words. No DejaVu Sans or plotting default is used. The new phrases contain no Hawaiian ʻokina or kahakō; the unchanged place text retains its verified glyphs.

## Checklist outcome

| Gate | Result | Evidence or limit |
| --- | --- | --- |
| Purpose, reference, restrained copy | PASS | Both side phrases serve the requested land-to-sea meaning; no new footer or call to action on the face. |
| Source, names, units, geography | PASS | Existing ten anchors and documented sources retained. Terrain/depth bands and contours are present in the default premade design. No weather, time series, or inferred measurements are involved. |
| Header type and alignment | PASS | Full export and side-by-side header crop show complete words, intact glyphs, paired ornaments and clearance from MAUI and the map frame. |
| Label placement and linework | PASS for this revision | At full resolution, the ten numbered pins and their leaders remain distinct; Lānaʻi, Kahoʻolawe and Pacific Ocean sit on the corresponding features. No revised geographic label or contour geometry. |
| Frame and map furniture | PASS | Shared map rectangle at SVG x=66, y=180, w=768, h=480; compass and scale remain clear of map and list. No new rule or inset. |
| Full export | PASS | Inspected complete 2400 × 3000 PNG, including all four edges, the ten numbered locations and all ten index entries. No clipping or label collision introduced by the header change. |
| 390 px overview | PASS as overview | Inspected 390 × 488 reduction and the 390 × 844 guide page. Main title, map, two-column structure and link to the builder remain clear. Tiny index prose on a whole-poster thumbnail requires zoom or the guide's full text; this is not a standalone phone reading layout. |
| Physical 8 × 10 body type | FAIL for sale | The existing 11.5-unit atlas body type is about 7.4 pt at 8 × 10, below the project's 10 pt print gate. This header revision does not resolve that inherited size issue. Physical ordering remains disabled. Review a larger minimum size or a revised short-copy 8 × 10 layout before enabling sales. |
| Motion, station data, comparisons, catalog conversion | N/A | Static, already registered catalog edition; no social-draft conversion or statistical series. |

Design assessment: the header does not look generic or awkward at full export or in the phone overview. The two longer technical words stay subordinate to MAUI. No header revision is needed. **PASS for owner review as a digital preview. Physical 8 × 10 is REJECTED for sale pending type-size repair.** This is agent review, not owner approval of a new edition.

Final inspected PNG SHA-256: `bceb889615912c514ed15c925e5a3e11dd9f00554ad5f51e31e4e792a0bfe99e`.
