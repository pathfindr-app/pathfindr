# Cosmic runtime cleanup — visual presentation record

2026-10-31. **REJECTED / SUPERSEDED for current UI presentation.** The owner rejected the mobile interface as cheap, spacious and misaligned during the next compact-UI iteration. Retain the runtime measurements below as historical evidence; current UI proposal and proofs are in `../COMPACT_UI_REVIEW.md`. The owner selected Cosmic as default; this is not approval of the new effects, other cities, a catalog edition or a production release. Architecture and remaining service/test issues: `../../RUNTIME_ARCHITECTURE.md`. Hashes: `cleanup-review.json`.

## Constraint, reference and copy budget

Question: where can I draw, where is the actual A* search advancing, and how does the completed route compare? Keep the owner's dark Cosmic scheme, native compact UI, real sourced city, and selective bloom. Do not replace the design with another palette. Targets: 1366×900 desktop and native 390×844 phone at 1:1; 320px is an additional UI reflow check.

Reference: the previous native Cosmic game proofs, frozen in `output/render-cleanup/before/desktop-cosmic.png` and `phone-cosmic.png`. Same-size 600×450 map crops are paired, previous left/current right, in `output/render-cleanup/reference-comparison.png`; native 390px phone views are adjacent in `phone-comparison.png`. The random endpoint pair differs; this is a visual continuity comparison, not a controlled pixel/performance benchmark. Adapted traits: dark purple buildings under quiet lilac roads; bright pink/green active route over restrained land/water; translucent compact panels sharing the same desktop/phone typography. Current deviation: HDR candidate preview replaces Canvas glow, continuous result flow replaces broad sine flicker, and FXAA reduces edge harshness. Retain the bright route core rather than blurring road names or every street.

Copy budget: no new map title, subtitle, legend or geography. Existing city header, three HUD metrics, S/E, optional visible source names, and existing compact comparison/actions remain. Up to 22 source label groups are eligible per viewport; culling can show fewer. Secondary coordinate edge readings retain their existing 10px mono treatment. They are navigation metadata, not the essential route task.

## Measurements and source

`output/render-cleanup/native/results.json` records exact computed themes and rectangles: desktop HUD (233,14,900,66), phone HUD (10,8,370,106); desktop recap (303,725,760,163), phone recap (10,651,370,183). Map fills each viewport. The two panels occupy 14.9% of desktop and 32.5% of phone area before counting overlaps; the remaining exposed map is 85.1% and 67.5%. There is no supporting list/print index, so the print list area-ratio rule is N/A. Phone margins are 10px, main actions at least 44px high, Next Round 48px, with no horizontal overflow. Saved native endpoint/card clearance assertions pass.

Outfit is deliberately retained for native UI and 14px source labels, compared with earlier Space Mono place lettering in the historical native proof. The narrow mono alternative made long source road names more intrusive; mono remains only for coordinate metadata. City/menu/action text is 14px, main HUD values 18px, comparison values 14px. Caption labels are secondary 11px. Loaded Outfit is verified by the switching browser run. No plotting font or generated map text.

Geography and label candidates are unchanged: Miami OSM snapshot 2026-09-05T01:21:46Z, Web Mercator projection, ODbL 1.0. `label-sources.json` binds all 247 candidates to exact named OSM objects and source-derived anchors; original data is `data/cities/miami-source.json`. This iteration adds no guessed names, coordinates, coastline or measured building-height claim. Existing illustrative materials/bevels remain illustrative.

## Actual viewing review and rejections

Opened the full current desktop result, native 390px result, HDR preview, search frame, next-round/history view, stock homepage and both same-size reference comparisons. Visible phone names include Northwest 5th Street, Northwest 3rd Street, Northwest 1st Street and Southwest 1st Street in the final native flow; complete text clears the panels and endpoints. Desktop park/street labels and Downtown Miami retain source association; point leaders end at their recorded anchors. The separate ownership flow shows water/coast and Maurice A. Ferré Park without a fill obscuring the road network. Review covers these exact camera states, not every pan, zoom or remote city.

Opening/loading behavior is also asserted in the delayed-module ownership test: pending presentation has the cover, native geographic/raster layers are hidden, and the first ready frame belongs to cinema. A forced failure transfers ownership to legacy without round/score reset. Search geometry remains one build across rounds. Hover holds the same geometry with zero Canvas radial gradients. Native A* timing is retained, not rescaled by a second animation clock. Six live themes preserve state during drawing, search and results.

Rejected alternatives: blurring labels/UI with the scene; reintroducing backdrop-filter over live WebGL (prior composition holes); constructing all old renderer resources behind cinema; making a decorative search clock; deleting working fallback code; and claiming an extra antialias pass is depth of field. Current result keeps restrained context while the active route moves directionally. Search has native advancing tips/cooling wake, not a fake particle weather field.

Generic/awkward/AI-slop assessment: the two phone views retain the same compact game structure, and the current view adds no generic card stack, invented map copy or decorative filler. The visible core/halo is intentionally strong; coincident optimal/player routes can still mix toward a pale core, with ownership dashes visible. Background roads show some fine edge texture under SwiftShader; FXAA is not a zero-alias or zero-lag guarantee. Physical-phone recording and broader city/mode review remain unresolved. Those limits do not certify release readiness; they do not block local review of the measured Cosmic state.

## Checklist disposition

- Purpose/reference/copy: PASS, exact files and paired actual-size crops above; no new on-map copy.
- Evidence/source: PASS for unchanged Miami candidates and snapshot; weather/time-series/statistical calculations N/A.
- Type/copy: PASS for essential map/UI task at 14px+, loaded Outfit; secondary captions/coordinates explicitly distinguished.
- Geography/composition: PASS in the named native proofs; sourced names/anchors retained, control/endpoint exclusions and viewport bounds active. Other city/camera states unverified.
- Motion: PASS for native timeline/state ownership and reduced-motion shader gating; no fake temporal geography. Not a real-device frame-time certification.
- Full and 390px presentation: PASS for these saved proofs; concrete dimensions, reference differences, defects and rejected alternatives above, exact hashes beside this file.
- Catalog/production: N/A, no edition registration, product export or deployment. Repository-wide print failures and localhost remote-service errors remain separately recorded.
