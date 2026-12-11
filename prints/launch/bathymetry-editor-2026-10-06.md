# Bathymetry and saved map edits — editor release

Maui's old20.25°N bathymetry edge fell inside the standalone frame, most visibly at12×16/18×24. Real aligned PacIOOS HMRG data now extends bands and contours south to19.998°N. Land, terrain, bounds and source label anchors remain unchanged.

Latest owner review 2026-10-07T00-13-57-814Z (Hawaii Oct6) applied eleven location transforms through shared Maui cartography. Numeric equivalence to the submitted world-space transforms is within1.15e-11 units. The earlier submission is superseded. All standalone on-map depth labels removed across9catalog islands and3sizes. Existing depth color-key values remain; contours remain.

Evidence and visual limitations: output/bathymetry-fix-2026-10-06/REVIEW.md, southern-coverage.json, review-transform-verification.json, catalog-extents.json, full exports and390px proofs.13 automated checks passed. Chrome desktop/narrow editor tested with Maui and Ibiza; narrow actual width520px. Phone images are390px raster proofs, not a claimed390px Chrome run.

Editor-only snapshot3749a9653e2c2874; preview https://pathfindralpha-r5a4xrrzl-pathfindr-apps-projects.vercel.app; production clone dpl_FLgAqktpoVv8Qxy5NTi2m3e8LbUm, https://pathfindralpha-3dcm41zih-pathfindr-apps-projects.vercel.app. New source is served at /prints/editor-artwork and used by /prints/review. Existing customer product assets, homepage and game remain byte-identical to the refreshed live baseline. Ordering remains disabled.

Full asset build was attempted after syncing and reconciling reviews. It regenerated catalog/home previews locally, then correctly rejected stale supplier photo moss-atlas; the asset check also rejects the stale manifest. No hashes were changed to accept old photographs. Full product release, supplier regeneration and ads remain paused per owner direction.

The working editor is not a finished catalog proposal. Existing small eastern/western grid-rounding slivers on six other8×10 atlas frames and phone label readability remain catalog QA items; this patch fixes the Maui southern cutoff, not every potential data/typography issue.

Post-deployment check passed against https://www.pathfindr.world:347 published static files match the refreshed production baseline; editor snapshot/source hashes match; private paths remain inaccessible; required APIs are present; ordering remains disabled. Live Chrome confirms293 Maui contour paths,0 standalone depth labels, private cloud connected and the implemented-review message. Screenshot: output/bathymetry-fix-2026-10-06/live-editor.jpg.

Follow-up: the six side-edge source cutoffs noted above were repaired in `catalog-ocean-edges-2026-10-06.md`; all54 default catalog frames now lie inside source coverage. Isolated source nodata and coastal-grid mismatch are separate limitations, not unresolved rectangular frame cutoffs.
