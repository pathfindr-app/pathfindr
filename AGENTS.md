# Production release requirements

## Print-shop changes apply across the catalog

- Implement shared interaction and visual changes across every applicable island, edition, and format, including catalog extensions such as Ibiza. Do not validate only Maui.
- Verify affected flows in the browser on desktop and mobile, including computed styles, trip navigation, and memory editing when applicable. Confirm the tested scope in the handoff.
- Distinguish local implementation from a deployed production change in every handoff.

The Vercel project `pathfindralpha` serves BOTH the game and the live print shop at `/prints`. A game-only deployment previously removed the shop and caused a production 404.

- Every deployment to this project must retain the storefront, builder, public print assets, and `/api/prints`, `/api/print-places`, `/api/print-webhook` functions.
- Do not roll production back to a historical print-release baseline. Inspect the current production deployment and preserve newer game files. `scripts/stage-prints-release.cjs` can overlay the shop only after `prints/launch/production-baseline.json` has been refreshed against current production and all file hashes verified.
- Keep `prints/server`, environment files, credentials, and `prints/launch` out of the public output. Server modules may be bundled into functions.
- Run `node scripts/check-prints-release.cjs DEPLOYMENT_ORIGIN` before promotion where preview access allows and again against `https://www.pathfindr.world` after deployment. Check the game entry points too.
- Do not enable live print payments merely to pass a release check; ordering currently remains disabled until the payment, order-database, fulfillment and sample-verification prerequisites are completed.

## Product artwork consistency

- Product faces must come directly from `prints/render.js` with `PrintRenderer.productDesign` and the registered edition data. Use `scripts/lib/print-artwork.cjs` for offline exports. Do not send the map face through image generation, retouch its text separately, or use generated map geography in ads.
- Room backgrounds may be generated separately. Place the canonical artwork intact in a native product composition; preserve its aspect ratio, labels, coordinates, palette, and customer text.
- After renderer, lettering, edition, or sample changes, run `node scripts/build-print-assets.cjs` and `node scripts/check-print-assets.cjs`. This rebuilds all current catalog previews and the Maui campaign, records source/output hashes, and changes browser image versions.
- Treat older standalone exports and generated mockups as historical drafts until rebuilt and recorded by the current pipeline. Campaign publication and production staging require a passing artwork check.

## Homepage artwork and saved editor reviews

- The root homepage is also a print-product surface. Its map cards must use the versioned canonical images generated from `prints/home-gallery.json`, preserving each card's linked island, edition and palette. Do not preserve stale root gallery images merely because they sit outside `/prints`.
- `scripts/lib/home-gallery.cjs` updates only the current production homepage's map image sources during staging. Preserve its other content and all game files. Never replace the homepage with an unrelated local game index.
- New or modified files in `output/print-reviews/*/review.json` must be reconciled before artwork generation or release. `prints/launch/review-decisions.json` records their hashes and disposition; historical records are not a claim that every old draft was implemented. Do not automatically acknowledge new reviews just to pass the gate.
- Verify saved edits against the exported preview, apply them to the shared renderer or registered edition data with their intended scope, and update implemented-review metadata. Rebuild the full artwork pipeline afterward.
- Run `scripts/check-prints-release.cjs` before and after promotion. It checks the live homepage's image references, content versions and all map image bytes, in addition to the shop and game checks.
