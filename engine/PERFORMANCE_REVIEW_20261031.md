# Game performance review — October 31, 2026

Historical build56 record. The subsequent build57 building-cost and scene-readiness follow-up is documented in `PERFORMANCE_TARGETS_20261031.md` and `performance-targets-review.json`; the hashes and measurements below remain evidence of this earlier version.

**Local implementation, not deployed.** The earlier compact Cosmic interface is live at `/game` (see PRODUCTION_RELEASE_20261031.md). This later performance pass is separate. The shared production print shop and root print homepage have not been redeployed or rebuilt by this pass.

The review found real avoidable work in city activation, endpoint preparation, random-city reserves, DOM label layout, and repeated scene rendering. These are now changed in the actual game. The work reduces blocking and repeated work substantially; **nearly stutter-free recording is not yet established**. The 1080p hardware runs still show long frames. Do not advertise this audit as a 60-fps certificate.

## Changes and contracts

| Area | Previous behavior | Current behavior |
| --- | --- | --- |
| Future round endpoints | An idle callback drained the complete curation generator synchronously | Cooperative browser tasks, nominal 2 ms budget with 16 ms minimum batch spacing; pause during trace, camera movement, hidden page and visualization |
| Cold round / first round / continuous local reset | Endpoint selection ran synchronously on activation | Same generator yields with a nominal 3 ms budget; drawing remains disabled until endpoints are ready |
| Endpoint cancellation | An idle handle could be canceled, but already-started CPU work could not | Cancelable jobs; graph, city, round and phase checks before activation |
| Preloaded city | Downloaded roads and scenery, graph still built at activation | Reusable worker prepares graph, connectivity, spatial buckets, bounds and particle junctions alongside scenery |
| Active graph | Cleared and built progressively on the main thread | Prepared graph committed atomically after current city/request/lobby-epoch validation |
| Worker unavailable / blocked / timed out | No worker path | Same pure generator runs cooperatively; no second algorithm |
| Graph ownership | Not applicable | WeakMap reserve consumed before live drawing mutates it; virtual nodes cannot contaminate a later city visit |
| Continuous city | Independent continuous and lobby preparations could overlap | Continuous mode joins the shared bounded reserve, suppresses redundant immediate refill and rejects late runs |
| Unselected random modes | Boot plus a 30-second timer warmed both US and Global | Intent warming only for the hovered/focused/touched mode; no periodic hidden both-mode requests during Miami play |
| City activation pixels | A hidden legacy Canvas road draw still projected the whole graph | Guarded by renderer ownership; explicit/automatic legacy fallback still works |
| Label layout | Interleaved visibility writes and width reads per label during pan | Batch measurements, reuse sizes until font/viewport/cinematic mode changes; skip layout for hidden drawing labels |
| Startup | Unpinned remote blocking SDKs, unused Stripe.js and eager AdSense | Same-origin pinned clients with licenses/hash manifest; existing server checkout redirect; ads SDK loads only for requested placements with a 5-second deadline |

`engine/work-queue.js` is a cooperative CPU scheduler, not an animation clock. Its budgets are **soft**: a generator step, allocation/GC or OS descheduling can exceed them. Idle-only scheduling was tried and rejected because rendering starved it. MessageChannel tasks provide progress without nested-timer clamping; timers remain the fallback and pause mechanism. Validation prevents stale results.

Fresh reserves join graph preparation even if optional scenery fails; an unavailable park/building service cannot mark an unfinished graph as ready.

`engine/road-graph-core.js` is the shared pure graph implementation. `road-graph-worker.js` runs it off thread; `road-graph.js` owns deduplication, failure fallback and transfer of ownership. Graph serialization/deserialization still costs main-thread time. It does not make network latency or GPU upload free.

The native A* playback timeline is byte-identical to the released turn-start version, and the 1100 ms anticipation beat/replay default are retained. Removing the unused A* `fScore` map and changing BFS to a head-index queue preserve tested paths, expansion order, frontier events, component order, tagged edges, distances and spatial cells. Curation alone ignores transient drawing nodes; normal pathfinding can still route through them.

## Renderer experiments and visual evidence

Two static-city cache designs were built and **rejected**, then removed from the game: HDR+depth copying and transparent HDR color layering. Each preserved decoded RGB pixels across all six palettes at 1366×900 and 390×844, and each substantially reduced draw calls. Neither consistently improved GPU/frame pacing in the longer or paired tests. Fewer calls and equivalent images were insufficient acceptance criteria. The product retains its original full-scene RenderPass. Prototype source and results remain only in the review evidence under `output/performance-20261031/city-cache-*-rejected/`; no unused cache module or runtime switch remains in the game.

Fullscreen blur target depth attachments were removed because fullscreen blur never tests depth. Bloom resolution, threshold, strength, palette and full-resolution scene/FXAA remain unchanged. A half-size bloom experiment lowered some median GPU samples but did not improve tail frame pacing reliably; it is also **not shipped**. No DOF or motion-blur pass was added. Bloom remains HDR bloom; normal game DOF is still absent.

The final native interface captures cover actual A* growth, frontier, final route glow, results, depth toggle, search, collections and camera movement. See `output/performance-20261031/native-verified/`. No geographic names, anchors, source geography, label thresholds/collision order or on-map copy were added. The label-placement test compares visible results after pan/resize against the released implementation. Runtime visual-preservation review is beside this report in `performance-review.json` and PERFORMANCE_MAP_CHECKLIST.md; prior compact-UI sourcing remains the reference.

## Measurements and limits

Measurements use the real Miami 14614-node / 15793-edge graph. The endpoint comparison resets route history, seeds the same candidate RNG, uses the same four resulting routes, and samples the same four 3-second observation windows. On the current Mac, the verified renderer is Apple M1 through ANGLE Metal, 1920×1080 at DPR 1. Captured and uncaptured runs are separate. Headless SwiftShader runs are functional/CPU isolation, not hardware frame-rate evidence.

- The old city graph main-thread processing was 304.9 ms in the recorded uncaptured baseline. The worker version's final synchronous commit was 0.7 ms in the corresponding recorded run. **This is not total city-load time:** worker preparation took 824.8 ms wall time, 418.2 ms worker computation, and 10.9 ms main-thread send time in that run. Structured-clone delivery/deserialization and archive work are not separately timed; scene geometry creation/first shader compilation are additional. Comparing these two timings as a total-speed ratio would be misleading.
- Final endpoint slices and full-frame results are reported below. Exact route identity is checked; the queue is not a hard latency cap.
- The rejected caches reduced a representative phone frame from 63 to 21 draws and a fixed 1080p probe from 227 to 22–23 draws. These are **rejected-experiment results**, not a claim about the final renderer.
- The final Miami intent test made **zero** random-city/Overpass requests, versus two random-city plus two road requests in the earlier baseline.
- Full-frame tails remain a release concern: the visible-window 1080p tests still have long intervals. The rejected cache probes had p95 intervals around 100–117 ms or worse, including the uncached control. GPU query samples vary considerably across runs and within one run. Screen/video capture, competing GPU contexts and substantial WindowServer/OS background load were observed. Those observations do not prove all spikes are external; they mean a clean recording benchmark still fails.

Raw evidence is preserved rather than selecting the most favorable short run: `endpoint-*-hardware*.json`, `city-cache/results.json`, and the rejected/earlier measurements in `output/performance-20261031/`. Diagnostic GPU timers/readbacks exist only in test-served source, not the product. The paired canvas comparison freezes the shader clock for equivalence; native flow tests use real time.

The final matched headless-Metal four-route control (not a screen recording) kept exactly the same paths. Synchronous endpoint tasks were 39.2/128.7/419.4/354.4 ms before; largest paced cooperative slices were 3.1/15.5/3.9/7.0 ms after. Maximum sampled frame interval fell from 416.8 to 70.5 ms and frames>100 ms fell from 3 to 0. The p95 interval was slightly worse, 18.4→20.9 ms; frames>33 ms increased 12→16. This is a reduction in the largest stalls, **not an across-the-board 60-fps result**. Preparation wall time trades off against background duty: at most one nominal 2-ms batch per 16 ms prevents ready tasks from flooding rendering. Earlier unpaced runs and a short 18.7-ms-p95 control remain in the evidence and are not substituted for this final comparison.

## Validation

- 148 game-focused unit tests passed, including complete Miami graph/spatial-index equivalence, A* expansion/frontier equivalence, stale selection/graph guards, worker fallback, graph ownership, queue pause/cancel, continuous reserve deduplication, batched label measurements and visible-placement equivalence.
- Desktop, 390px, 320px and landscape native Classic flow passed: menus/search, connected drawing, actual A* particles, results, collection disclosure, leave guard, cold round-two fallback and controls. No page/Cinema exceptions.
- Touch at fractional DPR 1.25 passed trace/pan ownership, stop-on-release and depth toggle **with the graph worker deliberately blocked**, exercising the cooperative fallback.
- Pinned client dependency/license hashes pass. Web checkout tests use mocked server redirects only, including `/game` return paths. Ad loading/timeout and the unchanged 10-round cadence are tested without requesting live ads. Native purchase binaries and real transactions are not certified.
- Stock develop-web-game client evidence is in `stock-final/`; its service/resource diagnostics are retained, not silently discarded.

One concurrent stock-client attempt hit its 30-second DOMContentLoaded timeout; the final serial retry passed, with only the existing local Vercel analytics 404 recorded. It is not attributed conclusively to AdSense.

The previous full repository run's 15 unrelated print artwork/review failures remain explicit. This game pass does not acknowledge saved print reviews or claim print tests are green.

## Remaining performance work, in priority order

1. Establish a reproducible recording budget on the actual target machine/phone and capture application. Track 95th/99th frame intervals and frames> 33/50 ms across all five rounds and a city handoff, including camera gestures. The current shared-Mac run does not meet this gate. No physical-phone or 4K claim is justified. Hardware benchmarks use DPR1; normal High quality can use DPR1.5 on Retina, 2.25× as many pixels. The existing Balanced graphics setting uses DPR1. Those workloads must be compared explicitly before promising recording performance.
2. Move scenery conversion and geometry construction into prepared city artifacts/transferable buffers, and warm shaders/uploads behind the loading presentation. Extrusion, road ribbon assembly, buffer allocation and first material compilation still happen on the main thread/GPU. The graph worker is the first separated stage, not the whole city pipeline.
3. Replace repeated public Overpass dependence for popular advertised cities with versioned, server-built road/scenery packs delivered through the CDN. Current scenery requests can retry two 22-second servers. That is availability/latency work, separate from frame pacing. Keep exact city identity and sourced names; do not substitute Miami or show an old city to hide a wait.
4. Profile the remaining GPU passes on an isolated target before changing bloom sampling. Keep full-resolution route readability and compare moving thin lines, not only static thumbnails. The rejected caches added render-target memory without a reliable tail-frame benefit; do not reintroduce them based only on draw counts.
5. Extend recorded end-to-end coverage to real random-city handoffs, authenticated Explorer/Visualizer/shared/challenge flows and actual mobile hardware. Unit transitions and Classic browser mocks do not certify every remote city/service/mode.

The [Game Development Cheat Sheet](https://gamedev-cheatsheet.com/) informed the frame-budget, batching, spatial partitioning, time-slicing and streaming review. Its performance articles were read from the primary HTML when the browsing tool could not open the page. The changes above follow measured code paths rather than applying every effect or lowering visual quality indiscriminately.
