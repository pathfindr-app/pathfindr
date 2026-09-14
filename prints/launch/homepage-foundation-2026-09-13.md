# Homepage artwork and saved layout release

Deployed to https://www.pathfindr.world/ on September 13, 2026 (Hawaii).
Deployment: dpl_2ML9HpRNwFq9ksX76wKxJRDE3gEG
Previous deployment: dpl_AH6z23d6MUrdwa3cM9CrVqZaKUkx

The root homepage used 16 independent `/gallery-*.jpg` files. The previous shop release preserved those as non-shop files and therefore left them stale. This release changes only the current production homepage's map image sources to generated, content-versioned images under `/prints/assets/home/`. Card palettes, destinations, photography, page layout and game content are preserved. All 155 other non-shop public files remain byte-identical to the refreshed production snapshot.

The shared artwork build now generates 18 home-gallery variants, including Ibiza, from the same renderer, edition data and product defaults as the builder, shop previews and current campaign. It records 103 files. All 16 currently displayed home cards are checked against their linked product and palette. The release check fetches each actual image and compares its bytes with the canonical output.

Applied the user review `2026-09-14T02-00-35-324Z-maui-atlas-915a76`: move, scale and rotation of ʻAlalākeiki Channel for Maui Personal Atlas across palettes and sizes. The saved element transform and original bounds were reconciled with the rendered marine-label group; an anchor adjustment follows the map crop across sizes. Kealaikahiki remains present. Implemented-review metadata records the saved review revision. Other historical editor drafts are preserved.

New and modified saved editor reviews now block both artwork building and release until reconciled. `review-decisions.json` explicitly records dispositions; prior historical drafts are distinguished from the newly applied review. A temporary unresolved-review probe confirmed the gate rejects new reviews, and passes again when resolved. Future saves are review handoffs, not automatic publication.

Validation:
- Nine focused tests passed, including all Maui palettes and sizes, saved review scope, shared Hawaii layouts, homepage product/palette mapping, channel presence, artwork source/output guards and exact campaign face pixels.
- Artwork manifest: 18 catalog products, 103 files.
- Candidate desktop 1440x1000 and mobile 390x844: gallery navigation through every card, all 16 images loaded on mobile, no document overflow, computed object-fit contain on desktop. Actual homepage Maui image visually inspected, including a detailed crop of the saved channel placement.
- Required candidate release check passed using authenticated Vercel curl, including byte checks on all 16 homepage images.
- Current production baseline was refreshed and all 384 source hashes verified before staging. Production was rechecked before promotion.
- Existing Maui print/digital ordering configuration preserved. Canvas ordering remains false.

No ad campaign, payment or fulfillment order was submitted.

Post-promotion: the release script passed against www.pathfindr.world, including all 16 home image byte comparisons and print APIs. Live homepage card opens Maui Personal Atlas in Rosewood as labeled. Live /game and /engine/lobby.js hashes match the prior production snapshot.
