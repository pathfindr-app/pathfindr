# Six atlas edge cutoffs repaired

Data-only repair for Oʻahu, Kauaʻi, Hawaiʻi, Lānaʻi, Niʻihau and Kahoʻolawe. Each old bathymetry grid was slightly narrower than its8×10 atlas frame. Both sides now extend0.015° farther using aligned HMRG/PacIOOS source strips. Land, terrain, projection, map bounds, markers, label anchors and sample text remain unchanged. Both product editions use the same repaired datasets.

All54 default frames (9catalog islands×2editions×3sizes) lie inside the underlying source extents;14 automated tests pass. Chrome desktop/narrow verification covers all six islands in both editions,24 cases. Desktop width1920px; actual narrow viewport520px (Chrome minimum). Full2400×3000 exports and390px phone overviews reviewed. Comparison crops, source manifests, hashes, raw missing-area measurements and publication limitations: `output/catalog-edge-fix-2026-10-06/REVIEW.md` and adjacent evidence files.

No invented depth data, stretched artwork or changed crop. Isolated source nodata cells and existing shoreline/grid disagreement remain explicitly masked; this removes rectangular frame-edge cutoffs, not every underlying source-data imperfection. Ibiza's deliberately hidden atlas relief layer is preserved; the audit accounts for that variant.

Working editor snapshot: c011bce50f7d82cb.
Preview: https://pathfindralpha-mw4ucuko4-pathfindr-apps-projects.vercel.app
Production: dpl_ghaJ9dsvaFGNzVMgWnrQH13xLB3F, https://pathfindralpha-f07lpv26z-pathfindr-apps-projects.vercel.app
Live editor: https://www.pathfindr.world/prints/review

Pre-release checker passed all347 preserved public files, current snapshot/source hashes, private paths, API functions and disabled ordering. Post-release results are recorded in `output/catalog-edge-fix-2026-10-06/production-check.log`. Live Chrome confirms snapshotc011bce50f7d82cb, Oʻahu130 contours, clean atlas labels and private cloud connected. Screenshot: `output/catalog-edge-fix-2026-10-06/live-editor.jpg`.

Full asset build regenerated local catalog/home previews, then stopped as required on stale supplier photos (moss-atlas). Full artwork check rejects the old manifest. Product images, homepage, shop, game, ordering state and ads are not changed by this editor-only release. Prodigi remains paused by owner instruction.

Post-deployment checker passed against https://www.pathfindr.world: all347 published non-editor files match the refreshed live baseline, editor snapshotc011bce50f7d82cb and all source hashes match local canonical files, private paths remain inaccessible, APIs are present and ordering remains disabled.
