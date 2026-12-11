# Native Miami game — local owner review

Decision: **REJECTED / SUPERSEDED for current presentation.** The owner identified the amber mobile HUD as inconsistent with desktop and the website on2026-10-31. The previous review missed this cross-device design defect; retain this record only as historical rendering evidence. Current interface/map review is `../INTERFACE_REVIEW.md`. This is not production approval or a claim of full mode/device parity. Recorded 2026-10-31. Source/export hashes are in `review.json`.

## Constraint and references

Question: where is the real A* frontier advancing, and how does the player's route compare with the shortest connected route?

Owner direction: retain the cinematic map language, use the actual game's UI/input/scoring, match live search timing, keep roads primary, show quiet but recognizable water/green space, and remove the search-start zoom-out. Target proofs:1280×800 and390×844 CSS pixels, viewed at1:1.

Reference: ones and zeros, “A* (A-Star) Pathfinding Algorithm Visualization on a Real Map,” https://www.youtube.com/watch?v=CgW0HPHqFE8 . Browser frame retained at `output/city-cinema-v3/reference/chicago-browser.png`. Same-scale crops are side by side in `output/game-cinema/qa/reference-comparison.png` (reference left, native game right; each820×360px). Three adapted traits: dim connected street scaffold; warm bright advancing tips; a cooling wake that gives the next frontier visual priority. Deliberate differences: closer playable extent, cyan shortest-route ownership, factual names, native HUD and endpoint markers. The video shows a much larger Chicago extent; the native game does not pretend these are identical scales or timing.

UI reference: existing root HUD/route wheel and phone instrument menu. Prototype IBM Plex Sans labels were compared with native Space Mono lettering using the real Miami street/park names in the retained proofs. Space Mono14px is retained deliberately to unify native game typography; no DejaVu or plotting default. Native Righteous display text, Outfit UI and mobile instrument numerals are unchanged. Fresh-phone browser font checks for Space Mono and Righteous return true (`phone-frame.json`).

Copy budget: no added title, subtitle, CTA or explanatory footer. Existing native place/round/distance/score/ownership UI remains. Names are capped at22 visible candidates with measured DOM boxes,12px horizontal and8px vertical separation; actual proofs have far fewer. Names are hidden during drawing. Narrow river text is omitted rather than placed across land.

## Measurements and geographic evidence

- Full viewport1280×800=1,024,000px². Native desktop result panel is approximately760×240px=182,400px²; the map stays full bleed underneath. This is a game HUD, not a print/list composition. Phone result proof has about390×504px of unobscured map above a390×244px recap: map/recap area≈2.07. The map still leads.
- Desktop HUD starts at16px from the top; legend20px from the left. Native phone header spans roughly8–381px. Results and menu are the existing native layouts, without new framing furniture. No horizontal document overflow in the390px gameplay/menu check.
- Streets2.1 CSS px, frontier3.6px, user4.8px, shortest route4.4px. Width is screen-space; geographic proportions use the native MapLibre Web Mercator projection. Original graph connectivity and source footprint/surface coordinates are retained.
- Water7 sourced areas, green space55; the procedural surface variation has only1.5%/3.5% amplitude and asserts no measured currents/ecology. Blue water, green parks and neutral buildings stay below road contrast. Illustrative building heights/materials are not land-use or surveyed-height claims.
- Miami pack/source: `data/cities/miami.js`, `miami-source.json`, and the existing coastal-water source. OSM snapshot2026-09-05T01:21:46Z, © OpenStreetMap contributors, ODbL1.0. `label-sources.json` binds all247 native label candidates to named OSM objects and the exact source-derived anchors; zero unmatched names/anchors. No hand-positioned geography was added.
- Complete label assessment in desktop search: Brickell, Brickell Plaza, Brickell Plaza Mini Park, Southwest3rd Avenue, Southwest11th/12th Streets, Southwest17th Road, Southeast10th/11th Streets, Triangle Park and Southside Park remain associated with their source road/area. Point leaders terminate at the recorded source anchors; lower-priority labels cull. Phone result names The Underline, Southwest11th Street and Southside Park are readable at14px and do not overlap the recap. Earlier desktop result also shows Margaret Pace Park and Northeast streets against their real features. All candidates are sourced; these screenshots do not certify every possible pan/zoom/city layout.
- Fresh phone launch: zoom16; S(55.27,577.94), E(334.73,276.06), within390×844. Labels absent during drawing. Result label boxes are reserved above the real visible recap panel rather than behind it.

## Defects, rejected alternatives and motion

Rejected: reintroducing the old canvas blur, automatic search-start fit/zoom, demo-only controls in the native game, unsourced labels, narrow river lettering, shrunken11px map labels, and a separate0.3× playback clock. Replaced with source-street tip sprites, selective HDR bloom, source-anchored14px names, native UI, and the existing game's timeline. Park text uses a short explicit point leader instead of floating area text where an area is too narrow. Right-edge text uses complete measured boxes, including the point-label offset.

The actual A* generator and `runEpicVisualization` blocks are byte-identical to fetched live `game.js?v=39`; hashes in `output/game-cinema/live-reference/timing.json`. Normal1× speed is unchanged. Native completed sequence times3378.216ms and3883.512ms exactly equal their live formulas. Camera center, zoom and pitch match immediately before and during search. The1100ms pre-search beat remains. Native result framing is still owned by the existing results flow. Reduced motion suppresses the new frontier sprites and continuous shader modulation.

Visual assessment at full size and390px: the map is purposeful rather than ornament-led; source streets carry the search; quiet coast/park fills explain land versus water; the final route is visibly emissive. No new generic cards, slogans, arbitrary ornaments or AI-generated geography. Bloom is deliberately strong around the route, while crisp route cores, dash ownership and unlit streets remain legible. Desktop/mobile results and menu proofs were opened at their actual sizes. Reference comparison was opened after composition. This is agent assessment, not independent audience/owner approval.

## Browser and unit evidence

`output/game-cinema/qa/results.json`: two unassisted native route completions, score/result transitions, next round, menus, camera assertions, no page/Cinema exceptions or horizontal overflow. Native desktop/menu/phone/frontier/result PNGs are beside it. Desktop opening/search PNGs were refreshed in a later repetition; completed-result PNGs and timing JSON are from the successful two-round run. A separate fresh390px launch is recorded in `phone-frame.json`/`native-phone-fresh.png`; optional Stripe/Capacitor requests were blocked only in that offline gameplay test.

25 focused tests pass: reveal camera, visualizer camera, route input, trace guide, route assistance and musical-route primitives (`output/game-cinema/unit-tests.txt`). The stock web-game client ran and its lobby screenshot/text were opened. Its console records existing localhost Supabase CORS/optional-resource failures; the final stock rerun hit a blocking external-script navigation timeout. Dedicated native gameplay evidence is separate; these failures are not presented as passing tests or as an FPS benchmark.

## Checklist disposition

- Purpose/reference/output/copy/reading order: PASS — constraints, exact video, crop comparison, native sizes and copy budget above.
- Source/license/names/anchors: PASS for tested Miami — all247 source matches recorded. Weather periods/station IDs/forecast/missing-observation/interpolation rules: N/A; this is a static OSM network with algorithm events, not an observational weather map.
- Totals/comparisons/units: PASS for retained game behavior — real connected A*, native km/scoring and exact duration formulas; no new geographic aggregates or scale claims.
- Typeface/candidates/glyphs/readability: PASS for observed native names/UI — intentional14px Space Mono, preserved native UI families, actual font checks, full/phone proofs. Hawaiian glyph review N/A for these Miami labels; not a claim about untested cities.
- Label shapes/point leaders/hierarchy/coast clearance: PASS in the observed full/phone states described above; no water labels. General pan/zoom/city coverage remains outside this review.
- Projection/shoreline/widths/color truth: PASS — sourced rings and native matrix; no synthetic geography or modeled physical flows. Borders/insets/print lists/character illustration rules: N/A.
- Motion/opening/search/reveal/end hold: PASS for native Classic flow — screenshots/state chain, two complete timelines, camera equality, final emissive route. Dates/interval display N/A; animation expresses A* search progress, not changing real-world time. Automatic five-round spectator loop remains in the earlier prototype, not claimed as tested here.
- Presentation/export/reference comparison: PASS for local owner review — full/phone images opened, measurements and specific visual decisions above, exact file hashes below. Catalog/publication/owner approval: N/A, no artwork edition or deployment requested.

## Remaining limits

Real phone/GPU frame rate, other cities, all reduced-motion interactions and complete Explorer/Visualizer/history/musical-network visual parity are not certified by these Miami Classic tests. In particular the new compositor currently concentrates on the live user/search/shortest-route layers, not the older accumulated-history rendering. This is a local iteration for owner review, not a production-ready feature-parity release. Preserve the existing shared print shop and its release requirements before any future deployment.
