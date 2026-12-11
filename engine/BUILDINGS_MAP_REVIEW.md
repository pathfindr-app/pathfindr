# Building comparison review — 2026-10-31

Scope: local build57 existing game. Applies Pathfindr cartography skill and prints CARTOGRAPHIC_LABELING, CARTOGRAPHIC_STYLE, ARTWORK_PRESENTATION_GATE and MAP_REVIEW_CHECKLIST. No new print face or approved default.

Question: can sourced footprints retain city context with less work? Reading order: endpoints/active route/frontier, roads, quiet context. Specific reference: `output/performance-targets-20261031/before-desktop-35.png`, `before-phone-35.png` and matching build56 source snapshots. At1920×1080 and390×844,DPR1, same Miami camera, preserve three traits: Cosmic dark ground/subdued water and parks; road width/color; lower-contrast buildings. No new palette or ornament.

Map area is2073600px² desktop and329160px² phone; supporting print list area0, so print map/list ratio gate N/A. Native phone recap370×134,x10,y700; header370×79,x10,y8. Compact evidence: `native-flat/compact-checks.json`. Copy budget increase0: no new title, name, annotation, footer, slogan or CTA. Preserve intentional Outfit interface/14px place labels and IBMPlexMono10px coordinate metadata. Owner's12px secondary city caption retained. No font choice/size change; prior Outfit/mono-HUD comparison documented in COMPACT_UI_REVIEW.md.

Opened full and390px flat/off exports: river bend, coastline, park strips and road junctions coincide. Flat restores urban grain beneath roads; off leaves noticeably empty blocks. Building layer remains just above ground. No geography passed through image generation. Four default desktop/phone pitch0/35 comparisons have zero decodedRGB error against reference; dimensions/error in `staged-pixel-comparison.json`. Hashes in adjacent JSON.

| Required checklist item | Disposition/evidence |
| --- | --- |
| Purpose/reference/output/copy budget | PASS: above; exact same-size images retained; no new copy |
| Source/license/units | PASS preservation: `data/cities/miami-source.json`, OSM2026-09-05T01:21:46Z,ODbL1.0, original geographic/WebMercator coordinates; no new physical-height claim |
| Period/statistics/missingness/interpolation | N/A: no temporal/statistical field |
| Geographic names/anchors/full placements | PASS preservation:247 unchanged sourced candidates in `engine/cinema/label-sources.json`; label equivalence tests retained. Hidden during drawing. Southwest3rdAvenue/2ndCourt result labels follow original streets clear of card |
| Typography/glyphs/reading size | PASS preservation: original intentional fonts/sizes above, no default/DejaVu/fallback or new Hawaiian lettering |
| Meaning/hierarchy | PASS controlled flat comparison: same roads/terrain/palette, quiet footprints; active bloom dominates `native-flat/phone-results.png` |
| Geometry/coast/frame/linework | PASS preservation of fixed-camera layer exports: same coast/roads; four defaultRGB matches; no new contours/frame |
| Full size and390px/four edges | PASS for layer exports opened at native dimensions. Native interaction captures assessed separately below |
| Finished native framing proposal | **FAIL/WITHHELD**: `native-flat/phone-playing.png` and`native-off/phone-playing.png` crowd/clip endpoint circles after viewport resize. No finished full-interface proposal from these frames. No building-driven camera change; recap/result comparisons separately usable |
| Rejected alternatives | Single citywide flat batch defeated culling; altered terrain compile order changed colors; drifted camera invalidated timing. Revised spatial batches/compile order; evidence retained |
| Generic/awkward/AI-slop judgment | Flat layer is coherent with existing road-first map, no ornamental system. Off loses texture and is not recommended final design. Crowded native endpoint composition rejected explicitly |
| Comprehension/motion | Actual nativeA* flow in flat/off; original buffer/order/clock; route bloom visible in result proof. Still images do not certify motion/recording timing |
| Catalog/physical/owner approval | N/A print/social generation; flat default unapproved and3d retained |

Decision: **PASS for owner review of controlled flat layer comparison/default preservation. REJECTED as a finished full-interface/camera proposal because resized native playing frames crowd endpoints.** Off is diagnostic, not recommended composition. Physical-mobile60/actual-recording performance remains unresolved. No deployment.
