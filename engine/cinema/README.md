# Native game renderer

The cinematic map now runs in the existing game at `/`, in this checkout. The earlier `/experiments/city-cinema/` remains an optics reference; it is no longer the integration target.

`cinema-game.js` reads the real game state through the small host bridge in `index.html`. It renders the native graph, downloaded/offline world surfaces and footprints, user route, actual A* relaxation events, and native path progress. Search, scoring, round progression, trace/tap input and menus remain owned by the existing game. There is no second search algorithm or playback-speed multiplier.

HDR road strokes and pooled frontier sprites use a locally pinned Three.js r160 compositor. Native MapLibre projection keeps streets, pointer input and endpoint markers aligned. Water and green fills are deliberately quiet; their texture is decorative, not a measured flow field. Building materials/heights are illustrative where OSM has no height. Labels stay hidden during competitive drawing and return during comparison. The default game view stays sharp; the prototype's optional depth-of-field control remains in the experiment.

Search holds the player's geographic frame and retains the live 1100ms pre-search beat. Autonomous camera orbit is opt-in and changes bearing only. Native reduced-motion and graphics-quality controls are honored. On initialization/render failure the existing renderer remains available; `?renderer=legacy` explicitly selects it for comparison.

Validation: `node scripts/verify-cinema-game.cjs`, the focused camera/input tests listed in `REVIEW.md`, and the stock develop-web-game client. Browser proofs and timing hashes are under `output/game-cinema/`. These are local changes, not a deployment. Real phone/GPU performance and non-Miami city art are not yet certified.

The responsive HUD, menu and round summary share Outfit typography and `engine/palette.css`; CSS and map shaders resolve the same pink/cyan palette. City search supports keyboard selection and cancels stale requests. A reusable pink point marks the live connected route tip. The summary keeps secondary actions in a compact footer and puts optional city context behind a native disclosure. Panels use translucent navy shading; live backdrop blur was rejected during composition QA.

Six dark palettes now run in the actual game. Open **Map menu → Palette**: Neon, Lagoon, Orchid, Cosmic, Candy and Arcade. Each changes UI, road/surface/building colors, player/optimal routes and frontier light in place. `[` / `]` cycle while on the map; input fields are excluded. Selection is saved locally and reflected in the URL. Unknown/stale palette IDs fall back to the saved valid choice or Cosmic. Earlier daylight/cream proposals were owner-rejected and are no longer active options.

`palette.css` is the source for all six color definitions; `palette.js` maintains one stable color object and emits a change event. The renderer updates existing material colors/uniforms, retaining graph geometry, camera, active path and A* clocks. HDR route luminance is normalized so darker accent hues still bloom. Static roads are not emissive. A maximum160 larger buildings have small decorative bevels; no new buildings or heights are invented by the palette switch.

Run `node scripts/verify-palette-switching.cjs` for all six live buttons, drawing/search/result preservation, keyboard cycling, persistence and desktop/phone captures. Run `PATHFINDR_QA_URL="http://localhost:5179/?palette=neon" PATHFINDR_QA_OUTPUT=output/interface-unification/six-palettes PATHFINDR_QA_3D=1 node scripts/verify-interface.cjs` for the full native UI flow. Source/proof hashes and the visual gate are beside the source in `PALETTES_REVIEW.md`, `PALETTES_CHECKLIST.md`, `palettes-review.json`. Local only; not deployed.

Current runtime ownership, redundancy cleanup, exact effects and verification boundaries: [RUNTIME_ARCHITECTURE.md](../../RUNTIME_ARCHITECTURE.md). Cosmic is the fresh default; valid saved/URL choices remain respected. The preview now uses HDR geometry; native result history is quiet context; legacy scene/road renderers allocate only on fallback.

Current compact HUD/result proposal, owner feedback and measured mobile proofs: [COMPACT_UI_REVIEW.md](../COMPACT_UI_REVIEW.md). Prior cleanup visual review is superseded; its runtime ownership checks remain historical evidence.
