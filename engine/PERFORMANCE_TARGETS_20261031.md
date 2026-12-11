# Buildings and scene readiness — local follow-up, 2026-10-31

Target:1080p desktop recording and physical-mobile60FPS. Build `pathfindr-performance-20261031.57` is **local only**. The compactUI release remains live. This supplements the historical build56 report, including its poor recording measurements; it is not production performance certification.

## Building cost

Fixed Miami camera [-80.195,25.77], zoom15.5, pitch35, bearing0;1920×1080,DPR1, AppleM1 ANGLEMetal. These complete compositor counters are not GPU milliseconds or universal savings:

| Building mode | Draw calls | Triangles | Change from3D |
| --- | ---: | ---: | --- |
| Extrusion, existing default | 226 | 114,396 | Reference |
| Flat sourced footprints | 117 | 49,001 | 48% fewer draws;57% fewer triangles |
| Omitted | 62 | 33,692 | 73% fewer draws;71% fewer triangles |

The390×844 viewport on the **same Mac** gives89/48,193 for extrusion,63/37,608 for flat,44/33,349 for off at pitch35. This is culling evidence, not physical-phone benchmarking. Flat uses spatial chunks40 local units versus20 for extrusion. A single citywide flat batch was rejected because it defeated phone culling.

Before staged preparation, the batch-only setup sample measured143.4ms CPU: buildings102.4, surfaces12.1, roads12.4, heat16.5. Buildings were71% of that construction sample, not71% of each frame. Initial unbatched setup was274ms, including117.1ms buildings,64.6ms roads and82.6ms heat. Host load changes results. Original logs remain separate from newer staged metrics.

The camera-asserted on/off/off/on recorded control has four4-second windows. Both versions delivered approximately60 browserRAF callbacks/second, p95 intervals17.6–17.7ms. Building removal reduced compositorCPU submission time but did not demonstrate an FPS gain on this M1 control. The test recorder encodes25FPS; browser timing during recording does not prove60FPS encoded output or the owner's actual recorder. A prior drifted-camera run is rejected in `building-camera-rejection.json`.

Recommendation: flat footprints for ordinary play, extrusion optional for presentation. This keeps sourced city context with less work. **Default remains3d**: missing/unknown `buildings` queries preserve extrusion. Local previews accept `?palette=cosmic&buildings=flat` or`buildings=off`. No menu/on-map copy was added. Bloom stays independent. The normal game has no depth-of-field pass; experimental Bokeh remains in city-cinema.

## Implementation

- `engine/cinema/roads.js` writes road/heat buffers directly instead of creating approximately15,793 temporary geometries per layer. Original Float32 bytes, triangle order, zero-length handling and heat-edge offsets are preserved. Counting/writing yields for larger batches.
- `engine/scene-preparation.js` serializes cooperative geometry and shader warming. Superseded city/session/graph work cannot publish. Cancellation during GPU compilation waits before disposing materials. A hidden retired world retains shared program references until replacement materials are acquired.
- `game.js` joins current scenery, cinematic module, geometry/shaders and a hidden first GPU upload before road loading returns. Round clocks/input start afterward. Heat buffers upload while birth times discard; no old search advances during this frame.
- Shader warming preserves custom terrain compile order. A variant that changed colors was rejected. Final default render is exactly equal in decodedRGB across four desktop/390px,pitch0/35 comparisons against build56.
- Flat triangulates existing sourced footprints without extrusion/bevel; off skips construction. Roads, water, parks, geographic anchors, algorithm order and playback clock remain unchanged.

Final default scene probe:164.8msCPU over102 slices, max5.4ms;893.9ms preparation wall time includes30.2ms shader warming and scheduling gaps. Hidden upload34.8ms is separate; first visible frame3.7ms. These are one-run diagnostics. Soft slice budgets are not hard upper bounds: triangulation/allocation can exceed nominal2ms. Work was distributed/moved into loading, not eliminated. Remote scenery latency remains.

## Verification and limits

156 game-focused units pass, including bytewise road equivalence and scene supersession/cancellation/readiness. Native flat/off desktop,390px,320px,landscape flows exercise drawing/actualA*, results, menus/search, collections, leave protection and cold next round. Geometry/shader-stage cancellation and restart pass; unsupportedHDR cleanly falls back. Shader cancellation uses a test-only delay. Worker-blocked touch fallback at fractionalDPR1.25 passes trace/pan ownership, stopping, depth and sizing.

Stock web-game client completed; screenshot/state/errors in `stock-final`. Existing local Vercelanalytics404 remains. Source/proof hashes and visual disposition: `performance-targets-review.json`, `BUILDINGS_MAP_REVIEW.md`.

No physical-phone or actual-owner-recorder measurement; nearly stutter-free is not certified. Off loses city texture; flat is preferred. Existing resized native playing captures crowd/clip endpoint circles at side edges and are **not approved finished camera proposals**. No camera change is included here; result captures are judged separately. This limitation is not relabeled a composition pass.

Evidence: `output/performance-targets-20261031/`. No print review/artwork, payment, email, supplier submission or production change. Future deployment requires freshly verified production preservation, including the print-led homepage/shop/APIs and physical-order quality hold.
