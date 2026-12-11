> Historical six-choice review. Current Cosmic default/runtime evidence is in [cinema/CLEANUP_REVIEW.md](cinema/CLEANUP_REVIEW.md); old source hashes and Neon fallback text below describe the earlier snapshot.

# Six live dark palettes — local game review, October31,2026

Decision: **PASS for owner review/trying the six choices**, not owner approval or production release. Latest instruction is explicit: underlying map must be dark for bloom, deliver six switchable choices. This supersedes the owner-rejected daylight/cream proposal and the preceding single-palette guesses. Existing `INTERFACE_REVIEW.md`, its JSON and checklist are historical/rejected.

## References and constraint

Inspected actual official screenshots, not only search summaries: GeoGuessr publisher Steam page https://store.steampowered.com/app/3478870/; Sierra Geometry Wars3 https://www.sierragames.com/geometrywars; Dinosaur Polo Club Mini Motorways https://dinopoloclub.com/press/mini-motorways/. Accessed2026-10-31. Saved source URLs and private research captures in `output/game-palette-references/sources.json`. No third-party artwork, logos, characters, grids or UI assets were inserted into Pathfindr.

Three observable traits adapted: GeoGuessr's grape/lavender control surfaces and bright readable action emphasis; Geometry Wars' quiet dark field with luminous pink/cyan activity; Mini Motorways' legible road hierarchy and distinct, subordinate water/park fills. The latest user instruction deliberately rejects Mini Motorways' light ground as our default. Native-pixel reference comparison `output/game-palette-references/reference-comparison.png` is820×460: GeoGuessr UI/Pathfindr UI in row1, Geometry Wars bloom/actual Pathfindr search in row2. These are internal color/effect crops, not finished map proofs. Full map proofs are uncropped native browser screenshots.

Reading task: draw a connected road route, follow real A* growth/frontier light, compare path lengths and score. Copy budget retained: city/3stats/menu; result2metrics/2distance values/next; optional fact/count/save/share footer. Picker adds6 necessary palette names, current choice and a functional keyboard hint inside a disclosure. No on-map marketing, series rubric or invented geographic names.

## Choices and hierarchy

| Choice | Dark ground | Player/search | Optimal | Character |
|---|---|---|---|---|
| Neon | #151126 | #ff78ba | #66e7e0 | Purple, pink/cyan |
| Lagoon | #0d2429 | #ff88bd | #6dffe6 | Deep teal, pink/mint |
| Orchid | #24152e | #e79cff | #78f3dc | Plum, lavender/mint |
| Cosmic | #11152d | #fc66d9 | #b1f06e | Midnight, magenta/lime |
| Candy | #291b31 | #ff85a1 | #7dddf7 | Dusky plum, coral/sky |
| Arcade | #111e22 | #ff6e8d | #f0ea80 | Dark mineral, coral/yellow |

`palette.css` is the sole set of color values. Swatch buttons reuse the same custom properties as the active UI and map. All6 grounds have measured linear relative luminance0.0070–0.0151; primary text/panel contrast12.28–15.54. Those measurements supplement actual inspection, not a claim that every overlapping label is universally contrast-certified. Roads2.8px/.88coverage, one quiet complementary color, not emissive. Water/parks/buildings retain subordinate fills. Player4.8px, optimum4.4px, actual search growth3.6px. HDR route luminance is normalized (target1.7, gain capped6) so every accent crosses the1.4 bloom threshold; brighter colored fringes/white cores are deliberate. Overlapping near-optimal routes can combine into a white core; native dash patterns, endpoint colors and result labels distinguish them.

Menus/results share Outfit typography and rounded controls across desktop/phone, translucent dark panels and no live backdrop blur. Native summary760×163px at1366×900,370×183px at390×844, not a Save/Share-only row. Phone margins10px. Palette disclosure remains44px collapsed; its six buttons meet44px target minimum and fit at390px. Opening the larger native menu is intentional while choosing; clicking a palette closes it to expose the map. `[`/`]` cycle directly, skip editable fields and do not require reopening controls. Current choice is announced briefly and saved locally; URL updates without navigation.

Font selection is deliberate: Outfit400/500/600/700 for UI and14px place names, compared with rejected Space Mono/LCD and actual reference control/numeral shapes; IBM Plex Mono400,10px for coordinate metadata. Essential controls14px, metrics18–34px; optional actions/details13px. Google Fonts declaration retained in index; browser fonts check true in all6 records. No DejaVu or library default. Degree/hemisphere glyphs and actual labels inspected; Hawaiian glyphs N/A to Miami.

## Geographic integrity and motion

Source is unchanged native Miami OSM pack, snapshot2026-09-05T01:21:46Z, Web Mercator, ©OpenStreetMap contributors/ODbL1.0. `cinema/label-sources.json` binds247 candidates to exact OSM names/anchors. No guessed label coordinates, new water/park data, terrain fields or building use claims. Up to160 larger existing buildings receive decorative0.7m bevel size/0.8m thickness with2segments; original heights/footprints remain the input, and bevel appearance is illustrative. No geometry is regenerated on palette switch. Chunk culling remains.

Label hierarchy remains district/park/street; water names omitted from narrow channels. Measured boxes exclude endpoint/pickup bounds plus8px, HUD and lower furniture. Park leaders retain exact source anchors. Place names are hidden during competitive drawing and return for comparison. Coordinate edge samples use actual `map.unproject`,10px secondary readouts with control/marker exclusions; no false north-up graticule. No contour, illustrated border, statistical observation series or inset.

Same city/route/camera/score across all6 comparison proofs. Actual A* relaxation events and native clock still own growth, frontier particles, route reveal and hold. No search-start camera zoom. Changing a palette updates existing surface/building colors, background, light ground color, road/path/heat/frontier/route-tip uniforms and CSS; it never resets native clock, active path, graph or camera. One stable color object avoids stale cached references. The cached Canvas2D homepage street scaffold invalidates once on a theme change. No hidden rendering loop or extra WebGL context is introduced.

## Exact verification and visual review

`node scripts/verify-palette-switching.cjs` passes six real native buttons at desktop/390px; drawing path/score/camera preservation; synchronous mid-A* sequence/progress/expanded count preservation; result score/graph/geometry/camera preservation; `[`/`]`, invalid choice rejection, saved choice restored at fresh root URL. All6 geometry revisions remain1. No page/Cinema errors. `switching-results.json` stores state/targets/loaded font/material colors. `color-metrics.json` records darkness/text contrast.

Full native interface flow also passes with Neon and actual3D control: menu/graphics/Escape/leave protection, real route input→A*→results, score count-up, compactness, City fact disclosure, endpoint/card clearance, premium gate and mocked safe city search, keyboard/stale response behavior.14 focused camera/input/coordinate/network tests pass. Stock game client completed; screenshot and text opened. Existing optional localhost CORS/resource diagnostics are recorded separately; no new Cinema exceptions. No claim of hardware FPS or a zero-lag recording guarantee.

Opened and read all6 uncropped1366×900 comparison screenshots and all6 native390×844 proofs, plus picker views, drawing/search/fact/menu states. Native dark city/active colored route is the primary hierarchy; water/coast and parks remain distinguishable. Names, road placement, leader anchors, endpoints, metric values, frame edges, glyphs and HUD/summary margins inspected at native sizes. Internal comparison crops were inspected too. Some proof frames show a normal transient map-name tooltip from the mouse returning after the dialog closes; it is native hover UI, not missing geometry.

Specific rejections: amber mobile-only instrument UI, single unsolicited olive/tan treatment, charcoal single option, pale daylight tax-software appearance, cream/lilac proposed map (latest owner explicitly requires dark), weak thin streets and washed-out path colors. Current six choices answer the new constraint without another single imposed palette. Earlier blur/scroll compositing defect was corrected by removing live blur and unnecessary desktop result overflow; current dark full-sequence and switching proofs have no rectangular hole. Pure-black counts are not treated as visual approval.

“Does this look generic, awkward, or like AI slop?” Agent assessment: the daylight proposal failed the owner's judgment and was revoked. These choices keep a coherent dark game surface and use the requested game references visibly in purple controls and selective route bloom; they are options to try, not a claim that an aesthetic has been approved. Full checklist: `PALETTES_CHECKLIST.md`. Source/output hashes: `palettes-review.json`.

## Limits and handoff

Local implementation at http://localhost:5179/, not deployed. Refresh once for the new code, then **Map menu → Palette**. Neon is fallback; valid saved/URL choice wins. No paid theme gate. Current3D screenshots use the existing native3D button; camera is not forced by choosing a palette.320px proofs are UI reflow tests retaining the prior camera, not full route-framing certification. Other-city labeling, physical-phone GPU performance, legacy renderer theme parity and unrelated auth/payment/shop surfaces are not newly certified. Print shop files and production were not changed.
