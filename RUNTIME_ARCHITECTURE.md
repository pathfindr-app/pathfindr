# Current game runtime and cleanup audit

Recorded 2026-10-31. These game/runtime/UI changes were subsequently deployed at `/game` on 2026-10-31; see `engine/PRODUCTION_RELEASE_20261031.md` for the isolated production release and preservation checks. This describes the active root game, not a certification of every file in the repository. The July `ARCHITECTURE_AUDIT.md` is historical and its backend findings have not been revalidated against current production.

## Ownership

| Responsibility | Active owner | Retained alternative / boundary |
| --- | --- | --- |
| Rules, graph, A*, native visualization clock, scores, rounds | `game.js` | No demo algorithm or second search clock |
| Camera, projection, gesture input | MapLibre | Its canvas is still required; native geographic layers are hidden during cinema |
| Visible city, routes, frontier, hover preview, completed route context | `engine/cinema-game.js`, `engine/cinema/*` | One Three.js r160 module and composer |
| Renderer readiness and failure | `engine/renderer-policy.js` | `pending → cinema`; terminal `legacy` on explicit selection or failure |
| Current-city scenery and labels | `engine/city-scene.js` | Generation tokens reject stale responses; roads-only current-city fallback if optional scenery fails |
| Scene-data handoff | `engine/world-renderer.js` | Legacy meshes initialize only after fallback; this file is not dead code |
| Menus, markers, labels, pickups, coordinate frame | Native DOM modules and shared palette CSS | Intentionally sharp, outside the bloom compositor |
| Palette | `engine/palette.css` and `palette.js` | Fresh default Cosmic; six choices retained; saved/URL choices win |
| Homepage network | `engine/lobby.js` and `lobby-network-core.js` | Cached Canvas2D, intentionally no extra homepage WebGL context |

The cinematic pipeline is **scene → HDR bloom → output color conversion → FXAA**. The normal game has no depth-of-field or motion-blur pass. Bokeh depth of field remains an experimental optics feature in `/experiments/city-cinema/`. Bloom, depth of field, Canvas glow and panel backdrop blur are distinct effects; calling them all “cinematic blur” hid an integration gap.

`output/render-cleanup/timing-preserved.json` confirms the native A* generator and visualization blocks are byte-identical to the turn-start source; older live-reference timing evidence remains in `output/interface-unification/live-timing.json`.

The hover/trace candidate now uses a cached HDR path and point in the same compositor as routes and frontier. Background roads and previous routes stay quiet. Labels and interface text stay sharp. The previous result-wide sine flicker is replaced by directional dash/highlight travel, frozen under reduced motion. Search growth uses actual relaxation direction; the native pre-search hold and A* sequence are unchanged.

## Redundancies removed or isolated

- Removed the root global Three.js build and its modified global GLTF loader/utilities. All active imports, including fallback and landmarks, resolve to the same pinned module. `vendor/render-manifest.json` records the upstream dependency graph and byte hashes; regenerate with `node scripts/sync-render-vendor.cjs` after installing the pinned package.
- Default cinema no longer allocates the legacy raw-road WebGL context, creates legacy environment meshes, or parses the same road/building GeoJSON into hidden MapLibre sources. Fallback hydrates them on demand. The two remaining WebGL contexts serve MapLibre camera/input and cinematic drawing.
- All render entry points, including map movement callbacks, respect the same renderer policy. A hidden legacy draw can no longer run simply because the camera is panning.
- Removed the independent ambient RAF implementation. `GameController` owns the game update loop; cinematic rendering consumes it. MapLibre retains its own camera/render lifecycle.
- Search street geometry is built once per city, not rebuilt per round. Relaxation timestamps/direction update buffers. Hover geometry changes only when the native candidate path changes; the old per-frame radial-gradient preview is fallback-only.
- Current-city data replaces the previous city's scene before presentation. The initial raster is disabled in cinematic mode, and a palette-colored loading cover stays until a complete cinematic frame. This removes the identified raster/native/cinematic startup overlap. It does not promise that remote scenery can never be slow.
- Static lobby poster artifacts moved to `experiments/lobby-static/`; the native build no longer regenerates them. The interactive network is the active homepage. Frozen recovery/foundation snapshots and other experiments are historical references, not root runtime entry points.
- Native copying excludes private `prints/server` and `prints/launch`. The build still includes the public shop; production staging must retain its APIs and assets under the release requirements in `AGENTS.md`.

## Evidence and reproduction

- `node scripts/verify-render-ownership.cjs`: delayed cinematic-module startup, Cosmic fresh default, hidden geographic layers, empty deferred sources, two contexts, no hidden pan drawing, cached HDR hover, one heat-geometry build across search/next round, completed-route context, forced fallback with round/score preserved. Evidence: `output/render-cleanup/ownership.json` and adjacent PNGs.
- `PATHFINDR_QA_URL='http://localhost:5179/?palette=cosmic' PATHFINDR_QA_OUTPUT=output/render-cleanup/native PATHFINDR_QA_3D=1 node scripts/verify-interface.cjs`: native Classic route/search/results, desktop/mobile menus and search, matching computed themes, compact recap, no overflow. Evidence: `output/render-cleanup/native/`.
- `PATHFINDR_QA_OUTPUT=output/render-cleanup/touch node scripts/verify-touch-navigation.cjs`: real browser touch events, trace/pan ownership, stop-on-release, depth toggle and fractional DPR sizing.
- `node scripts/verify-palette-switching.cjs`: six live palettes during drawing/results, changes during the native A* timeline, preservation of camera/graph/path/clock, persistence and keyboard controls. Evidence: `output/interface-unification/six-palettes/`.
- Focused unit evidence: `output/render-cleanup/unit-tests.tap`. Browser mocks in `tests/engine.test.cjs` now provide the DOM measurement/event APIs used by the real modules; assertions are retained, and recap padding reflects the current 44px clearance.
- Stock develop-web-game screenshot/state/errors: `output/render-cleanup/stock/`. This unmocked run records remote city-service CORS failures on localhost and a missing resource. Dedicated gameplay tests block optional third-party scripts; their clean page/Cinema exception list is not a claim that live services are healthy.

Before advertising, run a current production smoke check of the actual advertised URL, fresh mobile start, native A* comparison, city selection, sign-in/payment if included in the funnel, and the shared `/prints` surface. The production game update was subsequently deployed through the isolated release described above; no mobile binary was built here. Headless SwiftShader is functional evidence, not a real-device screen-recording performance benchmark.

## Remaining work / boundaries

`game.js` remains a large global runtime. Moving its rules, persistence and rendering compatibility code into modules should be incremental, with gameplay evidence at each boundary; bulk deletion today would lose working fallback/mode behavior. Legacy Canvas/road code is deliberately retained and gated, not silently declared unused.

The repository-wide test run finished with 293 passing tests and 15 print artwork/review/package failures; see `output/render-cleanup/all-tests.tap`. Do not erase saved reviews, regenerate catalog assets or relax those tests just to call a game cleanup green. This checkout already contains extensive unrelated print edits. Current production auth, score authority, payments, remote-city services and full Explorer/Visualizer end-to-end flows are not certified by the Classic browser checks. They remain explicit release checks, not hidden assumptions.

The next compact-UI revision is documented in `engine/COMPACT_UI_REVIEW.md`: smaller aligned HUD/result layouts, state-driven efficiency dial, canceled stale score animations and native reframing for fact disclosures. No additional idle animation loop was introduced.

## Local performance follow-up (not in the UI production release)

See `engine/PERFORMANCE_REVIEW_20261031.md` for the subsequent worker/cooperative queue, shared reserve, label-layout and pinned-client changes, plus the rejected HDR city-cache experiments. These local changes have their own evidence under `output/performance-20261031/`; they are not covered by the earlier production deployment. The normal A* playback clock and full-resolution bloom remain unchanged. Measured task/draw reductions do not certify stutter-free recording; full-frame tails still require target-device work.

Build57 continues locally with direct batched road/heat buffers and serialized cooperative city preparation in `engine/scene-preparation.js`. The game joins current scenery/module/geometry/shaders and hidden first GPU upload before play. Session/graph validity rejects stale cities. This distributes CPU work and moves first use into loading; it does not eliminate GPU upload/remote latency. `?buildings=flat|off` supplies reversible previews; default3d is unchanged. See `engine/PERFORMANCE_TARGETS_20261031.md` for measurements, render equivalence, tests and remaining recording/phone/framing limits. Build56 hashes describe historical files, not current source.

## Local owner dashboard

`npm run start:dashboard` serves the separate private-on-this-Mac owner workspace at4176. It does not participate in player rendering or submission traffic. The original print workspace remains at4175. `scripts/dashboard-server.cjs` exposes allowlisted source/artifact access and same-origin owner actions; private state/uploads live outside public output. `scripts/lib/dashboard-agent.cjs` connects per-card prompts/images to the installed signed-in Codex app-server, streams progress, detects file changes and hands finished work to owner review. This is a real local agent connection, not an embedded copy of the original app chat. One write task runs at a time; production deployment still follows the existing game/print preservation requirements.

See `dashboard/README.md` for startup, storage, sandbox modes, review boundaries and verification.300cities/1Mplayers are planning targets with unresolved account, map-package and load-test gates. Hosted owner authentication, cloud synchronization, city-package production and campaign publishing remain tracked work, not claimed implementations.


## Hosted owner dashboard (2026-10-31)

The owner workspace is a separate private Sites deployment at https://pathfindr-workspace.satiny-skink-5039.chatgpt.site/dashboard/ . Source is the nested `owner-workspace/` checkout, with ChatGPT owner login, D1 revision-checked state and private R2 screenshots/source snapshots. It does not depend on the Mac, alter the game’s Supabase auth, or deploy to `pathfindralpha`. The retained local dashboard is a separate backup, not a sync source. Prompts currently persist as an honest waiting inbox; no cloud coding worker is connected. See `owner-workspace/CLOUD_HANDOFF.md` and `output/dashboard-cloud-20261031/` for scope, checks and pending execution work.
