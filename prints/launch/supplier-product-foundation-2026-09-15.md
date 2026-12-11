# Supplier product verification

This release supersedes the canvas room-composition approaches in earlier September 15 notes. No custom physical mockup compositor remains in the current build.

The builder displays canonical customer artwork alongside Prodigi photographs. It never presents a Moss Maui supplier sample as a live rendering of another customer's design. The selected artwork dimensions and material descriptions are shown explicitly. Canvas remains preview-only.

The Maui campaign preserves Moss Personal Atlas, Rosewood Island Map, Linen Personal Atlas, Terracotta Island Map. The atlases use the actual natural Classic frame. The standalone cards show actual unframed EMA prints. Three supplier canvas views are supplemental previews. Campaign destinations select the format shown.

## Verification evidence

- `prodigi-products-verified.json`: successful live API lookups for all 12 SKUs.
- `prodigi-sandbox-verification.json`: paper, natural frame and ImageWrap canvas orders accepted, artwork download and preparation complete, allocated to simulated production. Supplier MD5 hashes match uploaded bytes. No live order placed.
- `supplier-catalog.cjs`: runtime variant/destination print-area contract extracted from the verified API responses.
- `supplier-media.json`: unchanged vendor photographs, canonical input hashes, SKU and source provenance.
- Canvas front-pixel tests cover every size; color tests cover every island/edition/palette. Commerce tests cover payment matching, retries, review, and fulfillment.
- Browser QA: Maui Personal Atlas memory edit/review/save, trip navigation, size/finish switching; Ibiza standalone desktop/mobile; 390x844 controls measured at 44 px and no horizontal overflow.

## Regenerating supplier imagery

1. Sync remote editor submissions and reconcile new reviews.
2. Export sample artwork through `scripts/lib/print-artwork.cjs`, preserving Smith Ohana and the campaign palette/edition order.
3. Upload each exact file into the exact Prodigi SKU. Use standard mockups, with 100% placement and no extra border. Never use AI scenes to alter artwork.
4. Download the supplier output unchanged. Verify it visually, then record the input and output hashes, SKU, attributes and provenance in `prints/supplier-media.json`.
5. Run the full asset build and checks. Changed artwork or supplier specifications must invalidate old photographs.
6. Refresh the current production snapshot, stage the complete shared site, verify the candidate, promote and verify production.

## Physical sample remaining

The 18x24 Moss canvas setup is saved in the owner's Prodigi basket. It uses the dashboard-specific image input. It has not been purchased. The API sandbox uses its separate 6600x8400 ImageWrap input. Confirm an actual shipping address and final checkout cost before ordering a physical sample. Inspect the complete front, palette-colored sides, type legibility, wrap depth and corners before enabling canvas purchases.

## Production handoff

Deployed and promoted `dpl_7Qv8eNnmcnZHNPJFyDWXKjjgtvQQ` (`pathfindralpha-axetjx3vc-pathfindr-apps-projects.vercel.app`). Candidate and production release checks passed, including exact supplier image/campaign bytes, all 16 existing homepage map images, private server paths, game routes, the remote editor, and print API endpoints. Staging preserved 155 non-shop public files byte for byte.

All 59 relevant tests passed: 47 commerce tests, 9 supplier/canvas/shared-layout/applied-review tests, and 3 publication/supplier-image tests. The full asset build records 18 products and 117 files. Production browser checks confirm supplier images load and the canonical artwork uses contain scaling without a transform.

Live campaign: https://www.pathfindr.world/prints/campaigns/maui-memories/

Canvas remains disabled for checkout. The sample quote is $69.90 for US shipping before applicable tax. The shipping destination was requested from the owner; no physical sample was purchased and no paid advertising was launched.
