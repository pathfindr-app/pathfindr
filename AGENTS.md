# Production release requirements

## Cartographic artwork and labeling — required for every map

- **Fail closed on visual quality.** Before presenting any new or revised map or print artwork as a proposed result, apply `prints/ARTWORK_PRESENTATION_GATE.md` and record its measurements, reference comparison, rejected alternatives, and pass/fail decision beside the source. A render, correct data, a checklist full of self-declared PASS entries, or a sentence saying it was inspected does not satisfy this gate. If any hard criterion fails, revise the artifact or report the specific blocker without showing it as a finished proposal.
- Read `prints/CARTOGRAPHIC_LABELING.md` before creating or changing any map artwork, whether it is a social post, product, campaign image, game map, or print. Its source, typography, placement, frame, and visual QA gates are mandatory.
- Complete `prints/MAP_REVIEW_CHECKLIST.md` for each proposed map. Save the evidence and unresolved items alongside the source. A failed presentation gate means revise or withhold the artwork; do not substitute a claim that the render succeeded. User approval is required before a social draft becomes a catalog edition.
- Read `prints/CARTOGRAPHIC_STYLE.md` for current owner feedback and the Pathfindr cartography skill. Do not use `design-taste-frontend` for maps. Review comprehension and animation behavior, not only correct coordinates and collision-free labels.
- Never rely on Matplotlib's default font or use DejaVu Sans for finished Pathfindr artwork. Do not put an unrequested engagement prompt or marketing call to action on a map face.
- Do not release a map with hand-guessed geographic label coordinates. Verify names and anchors against a named source, then inspect every label at full resolution and mobile viewing size.
- Before showing any finished visual, inspect it with the question: "Does this look generic, awkward, or like AI slop?" Reject and rework it if the answer is yes. A valid render, correct data, or on-land label anchor is not visual approval.
- Do not invent a series name, brand rubric, subtitle, explanatory footer, or on-artwork copy when the user asked for a map. Every word must have a clear purpose and be approved by visual review; omit filler.

## Print-shop changes apply across the catalog

- Implement shared interaction and visual changes across every applicable island, edition, and format, including catalog extensions such as Ibiza. Do not validate only Maui.
- Verify affected flows in the browser on desktop and mobile, including computed styles, trip navigation, and memory editing when applicable. Confirm the tested scope in the handoff.
- Distinguish local implementation from a deployed production change in every handoff.

The Vercel project `pathfindralpha` serves BOTH the game and the live print shop at `/prints`. A game-only deployment previously removed the shop and caused a production 404.

- Every deployment to this project must retain the storefront, builder, public print assets, and `/api/prints`, `/api/print-places`, `/api/print-webhook` functions.
- Do not roll production back to a historical print-release baseline. Inspect the current production deployment and preserve newer game files. `scripts/stage-prints-release.cjs` can overlay the shop only after `prints/launch/production-baseline.json` has been refreshed against current production and all file hashes verified.
- Keep `prints/server`, environment files, credentials, and `prints/launch` out of the public output. Server modules may be bundled into functions.
- Run `node scripts/check-prints-release.cjs DEPLOYMENT_ORIGIN` before promotion where preview access allows and again against `https://www.pathfindr.world` after deployment. Check the game entry points too.
- Do not enable live print payments merely to pass a release check. On 2026-10-16 the owner explicitly authorized Maui paper/framed payments with mandatory email quality approval before supplier submission, accepting the remaining physical-sample risk. That limited checkout is live; preserve it in later releases and use `--live-review-checkout` for the release check. Digital-only, canvas, and the hand-stamped premade edition remain closed. Evidence: `output/checkout-launch-2026-10-16/`. Never remove the live physical-order review hold.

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

## Remote editor releases

- The private editor is `/prints/review`, with owner-verified saves through `/api/print-editor` and private Supabase storage. Never reuse `/api/print-review`, which controls paid-order approvals.
- Before artwork generation or a full shop release, run `node scripts/sync-print-editor.cjs` to pull remote submissions into the existing review gate. The private sync credential stays in `prints/launch/.editor-sync-key`, outside Git and public output.
- An editor-infrastructure-only release may preserve unresolved reviews without publishing them. Use `scripts/stage-print-editor-release.cjs` with a freshly verified production baseline and `scripts/check-prints-release.cjs ORIGIN --editor-only`. This path must prove every existing non-editor file remains byte-identical. It does not acknowledge pending layout reviews or waive the artwork-release gate.
- Preserve separate cloud drafts and immutable submitted reviews. Changes saved in the editor are not automatically applied to customer products.

## Supplier previews and fulfillment contracts

- Physical product previews must show the customer's canonical artwork on the selected product, never only a flat map or an unrelated sample. `prints/product-preview.js` composes Prodigi frame photography at the verified 20 mm profile, and projects canvas fronts with 38 mm solid palette-colored sides. Keep geometry in physical units, preserve the complete artwork on the front, and use no generated map faces or fabric grids. Materials & dimensions is supplementary. Verify actual product appearance, not only labels or successful image loading.
- `prints/supplier-media.json` binds supplier photographs to exact canonical artwork, input image hashes, product SKUs, and verified product specifications. `scripts/lib/supplier-media.cjs` rejects stale assets. Regenerate affected photographs in Prodigi when artwork or product specifications change; do not update hashes to acknowledge a stale photograph.
- Fulfillment uses `prints/server/supplier-catalog.cjs` and `supplier-products.cjs` for the exact SKU, destination, attributes and print area. The 12x16 black/white frame print areas differ from nominal artwork dimensions. Fit artwork without stretching.
- The API canvas ImageWrap input includes 600 px per side at 300 DPI. The dashboard mockup editor currently uses a different input area (450 px per side for the verified 18x24 sample). Keep these files separate. Never substitute a dashboard input for the API fulfillment export.
- Canvas stays preview-only until a physical sample passes inspection. Sandbox processing is not physical sample verification.
- The current campaign is published at `/prints/campaigns/maui-memories/`. The staging script copies only its current files, and the release check verifies supplier images and campaign bytes along with the homepage, shop and game.

## Autonomous execution & browser/API tooling

- **Execute operational tasks directly; do not ask the user to manually click through web UIs, upload files, or enter billing details** when you have the user's explicit authorization and tools to do it yourself.
- **Prefer direct APIs first** (Prodigi v4 API, Supabase Storage, Privacy API) instead of browser file-upload flows whenever an API exists.
- **Use Chrome DevTools MCP (`chrome-devtools`) with the installed Google Chrome app** rather than the sandboxed built-in browser whenever browser UI actions (such as Prodigi dashboard/billing edits) are required.
- Always confirm exact order details (items, destination, shipping tier, total) before submitting a real-money order unless the user has already explicitly confirmed them.
