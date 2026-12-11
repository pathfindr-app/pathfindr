# Homepage network and input iteration — local review

**PASS for owner review of the restored-palette version**, 2026-10-31. Local changes only. The olive/tan version was **REJECTED by the owner** (“i despise the colors you chose ...i never asked for that”). Its proofs are historical rejects under `output/lobby-network/rejected-palette/`. They are not proposed results. Preserve the existing palette in later layout work.

Purpose: show a real street search becoming a shortest route, with a clear route into the existing game. Owner requested removal of the Miami/DC launch promotions and Miami hero card, an interactive rotating network, retained copy, and smoother navigation. No city-pack promotions remain on the homepage; the existing game location selector still works.

Reference and traits: previous homepage (`output/game-cinema/stock/shot-0.png`) supplies the established navy/pink/cyan roles, Righteous heading and Outfit body copy, and primary “Play a round” action. The actual cinematic game supplies connected growing frontiers and the cyan route. `output/lobby-network/qa/reference-comparison.png` compares the old and new homepage at equal CSS-pixel scale. The final uses a larger heading and borderless live network; it does not introduce a new palette or rewrite the primary copy. The technical interaction references are https://gamedev-cheatsheet.com/ and MapLibre's DragPanOptions documentation.

## Source and geometry

`lobby-network-sources.json` records exact OSM map API URLs, source hashes, bounds, source node/way IDs, license and retrieval date. Raw snapshots are under `output/lobby-network/source/`. No synthetic street grid or fabricated connections: Paris2406 nodes/2555 segments; San Francisco1200/1302. City names are verified by395 Paris and559 San Francisco addr:city tags in their respective source excerpts. Names sit in the caption, not at guessed geographic anchors. There are no street/neighborhood labels to collide with the network.

Projection is north-up Web Mercator with the same x/y scale. No geographic rotation, stretch, invented height or hand-positioned geography. Source segments are restricted to the recorded bounds and named road classes; endpoint rings are actual graph nodes. Undirected preview routing matches the game's treatment; no traffic-direction or navigation-service claim. A* results independently match Dijkstra in both graphs and never connect disconnected nodes. Graph work is isolated from GameState.

Data are source snapshots, not live traffic. The animation is algorithm progress, not a dated observation. Home preview selection cycles city on reload and through the44px city button; it does not determine a visitor's physical/home location. No geolocation or on-view map/network requests are required for this preview. The main game's existing independent requests remain.

## Composition, copy and measurements

Desktop proof1366×900; phone390×844, viewed at1:1. Desktop content inset56px; phone20px. Desktop network viewport is approximately702×560 CSS px, phone350×310. Equal-aspect fit reserves24px at each network edge; the finite source excerpt fades at its edges without fake connecting lines. Caption is directly beneath the map, not separated by the full height of the mode controls.

Only factual existing/new functional text is used: retained headline/description/actions/mission/social copy; caption city, “Searching,” “Shortest route,” and OSM credit. No new slogan, rubric or engagement CTA on the map. Existing copy is outside the canvas. Map/list print-area limits are N/A: this is an interactive game homepage, not a print or catalog product.

Righteous is intentionally retained for the existing heading, Outfit for body/caption. Original IBM Plex Mono small caption treatment was compared against native Outfit body lettering; Outfit14px was selected for readable phone city/key labels. Primary phone description16px; caption/key14px; OSM credit11px secondary metadata. No DejaVu or implicit plotting defaults. New city button44×44px; Play action at least84px high. All essential caption words, longest city “San Francisco,” main copy and lower-page text are readable in the proofs.

Palette is a tested contract, not agent preference: navy background rgb(13,18,29), pink primary action rgb(255,128,159), original heading accent rgb(255,211,138), cyan route. Actual computed values are in `qa/palette.json`. Other text/control colors inherit the pre-existing lobby declarations. Oversized legacy blurred corner blobs were removed because they extended the scroll width to437px on a390px screen; final overflow is false. This removes decorative effects while retaining the original palette.

Reading order: existing headline → play action and visible route search → secondary modes → saved progress/community controls. No added cards, coordinate ornaments, title block inside the map or glow around every UI control. Geography remains the visual demonstration, with only two keyed effect colors. The exact owner palette correction takes precedence over any broader redesign interpretation.

## Defects found and rejected alternatives

- REJECTED: unsolicited olive/tan palette. Restored existing colors and added computed-style assertions.
- REJECTED: map/key split across a tall grid span. Grouped the live canvas and caption in one figure aligned near the headline.
- REJECTED: phone horizontal overflow from old oversized pseudo-elements. Removed those decorative blobs; no hidden text or horizontal clipping used as a substitute for layout repair.
- REJECTED: mode buttons becoming invisible under reduced motion. Explicit opacity restores primary and secondary actions; the map shows a static final route and remains keyboard-operable.
- REJECTED: repeating an entire static street redraw/remote map instance for the homepage. Cache the real scaffold, animate only a bounded overlay, and stop RAF when the preview is hidden/offscreen/backgrounded or reduced motion is enabled.

Does this look generic, awkward, or like AI slop? The rejected palette and detached caption did. The final uses the owner's established visual identity and literal road topology, without unrelated ornament or invented copy. Full desktop/two-city and phone opening/network/lower/reduced-motion proofs were opened. The correction is an agent-assessed local proposal, not owner design approval.

## Verification and limits

Homepage browser checks cover mouse-driven route changes, city switching, Play/Atlas/Profile tabs, pause/resume of preview work, phone layout, reduced motion/keyboard, and launch into the native game. All page-error arrays in the successful homepage/touch checks are empty. `qa/results.json`, `qa/palette.json` and screenshots record these states. Initial stock web-game client capture is under `stock/` and is historical/rejected because it predates the palette correction; final stock rerun hit an external-script DOMContentLoaded timeout. Dedicated browser checks block optional Stripe/Capacitor/ad requests to isolate offline gameplay. No claim that payments/auth/native-shell integrations were tested.

38 focused unit tests pass (`output/lobby-network/unit-tests.txt`). Touch browser proof tests real one-finger navigation, trace capture/edge pan, release/stop, restoration of dragPan,3D view and fractional-DPR sizing. Resize count remains1 across25 frames at1.25 DPR, rather than reallocating every frame. The test removes map maxBounds only to place a controlled route-head edge-pan fixture; production bounds are unchanged.

`output/lobby-network/live-timing.json` confirms the live A* generator and playback function remain byte-identical. Performance changes do not change search/scoring rules. Native desktop and phone search/reveal/result/menu flows and a fresh phone launch pass in `gameplay/results.json`; sequence durations3465.336ms and3635.704ms match their exact live formulas at1×. The desktop camera is equal before/during search; the phone snapshot was already visualizing when captured, so it is not independently evidence of phone pre-search framing. Unit camera checks cover the no-fit behavior. The source hash manifest identifies this exact local iteration.

Frame-budget/culling/pooling/delta-time ideas from the cheat sheet informed specific changes: remove hidden legacy canvas work, cull spatial building chunks, eliminate MSAA resolves on the postprocess target, cache path distances, process new frontier nodes incrementally, reuse particle objects and integrate edge velocity continuously across frame rates. Before/after software benchmark medians139ms→44.1ms and95th percentiles148ms→68.1ms are recorded, with legacy canvas calls90→0. Those independent runs used the same viewport/software backend but randomized round locations; they demonstrate reduced work, not a controlled hardware-FPS guarantee. CPU p95 did not improve in that sample. Native graphics menu retains a fixed “Smooth / recording” option rather than changing resolution during a recording.

Remaining work before a production performance claim: profile the target machine with screen recording active; inspect GPU time and worst/p95 frame spikes, city-load/search-geometry construction, and other modes/history parity. Zero lag is not certified by software-browser timings. No production deployment or print-shop change was made.

## Checklist disposition

Purpose/reference/output/copy: PASS with exact references and dimensions above. Source/license/names/projection/topology: PASS for these two source excerpts. Type/full-size/phone/margins/caption/keyboard/reduced-motion: PASS in the saved corrected proofs. Statistical time-series, station coverage, contour geometry, print lists, illustrated borders, insets and catalog registration: N/A. Motion: PASS for truthful graph events and a readable final route, not physical transport/weather. Export hashes and dimensions: recorded in `lobby-review.json`. Publication/owner approval: not requested and not implied. The rejected palette remains rejected; only the restored version passes local presentation review.
