# Wrapped canvas and Maui creative handoff

Status: implemented and tested locally. These canvas changes have not been deployed to production. No real payment, order, fulfillment submission, ad publication, or Reddit post was made.

## Demo

Run `PRINT_STUDIO_PORT=4188 node scripts/print-studio-server.cjs`, then open http://127.0.0.1:4188/prints/canvas-demo.

Canvas is available in both Personal Atlas and Island Map builders across Maui, Oahu, Kauai, Hawaii, Molokai, Lanai, Niihau, Kahoolawe, and Ibiza. Sizes are 8x10, 12x16, and 18x24. The demo uses separate saved drafts. The actual rendered map supplies the canvas front and edge preview. Room view, close detail, and an enlarged canvas view are available. Paper and frame options are hidden for canvas.

The commerce implementation uses GLOBAL-CAN size SKUs, MirrorWrap, JPEG artwork, supplier quotes, and canvas-specific receipt labels. Live canvas ordering additionally requires PRINTS_ALLOW_CANVAS_ORDERS=true. The flag remains off. Supplier SKU availability, destination costs, and physical sample checks still need verification before enabling orders. No supplier credentials were available for live catalog verification.

Supplier references consulted:
- https://www.prodigi.com/products/wall-art/canvas/stretched-canvas/stretched-canvas/
- https://www.prodigi.com/print-api/docs/reference/
- https://www.prodigi.com/faq/canvases/

## Validation

78 tests passed, zero failures:
`node --test tests/prints.test.cjs tests/print-availability.test.cjs tests/print-preview.test.cjs tests/print-trip.test.cjs tests/print-motion.test.cjs tests/atlas-interview.test.cjs tests/island-editions.test.cjs`

Browser matrix: nine islands, both editions, desktop 1440x1000 and mobile 390x844. All 36 combinations rendered canvas artwork with the canvas selection, hidden paper/frame controls, appropriate computed depth, and no horizontal overflow. Mobile viewport width was confirmed from the rendered document.

Additional checks: Maui mobile trip navigation and palette changes preserve canvas; editing and saving Molokini appears correctly in final review. The mobile room/detail toggle is reachable with a 44px hit target. Enlarged canvas renders with a computed 3D transform and edge. All three sizes and the canvas/framed/paper/digital/canvas round trip were checked on Maui mobile and Ibiza desktop. Depth ratios were 18.7008%, 12.4672%, and 8.31146% for the three widths. Live checkout remains disabled locally.

A browser console entry reported a MutationObserver error during recovery from an expired local-server error tab. The affected canvas scripts do not instantiate MutationObserver. Browser recovery required a fresh tab; the tested builder interactions subsequently worked. This entry is not asserted to be a clean console run.

## Creative files

`output/maui-memories-carousel-v1/index.html` now says “A beautiful personalized map of Maui”. The four photo cards remain Moss Personal Atlas, Rosewood Island Map, Linen Personal Atlas, and Terracotta Island Map, all with Smith Ohana and natural frames. The package is `output/Pathfindr-Maui-Memories-Carousel-v1.zip`.

`output/jonson-ohana-maui/` contains the Moss Jonson Ohana artwork, ten fictional family memories, June 12 to 21, 2026 dates, native SVG/PNG, a generated natural-oak framed mockup, and a Reddit draft identifying it as a shop sample. The package is `output/Jonson-Ohana-Maui-Sample.zip`. Generated mockups can differ in small cartographic labels; native artwork is authoritative. Prompts and generation mode are recorded with the assets.

Before any later production deployment, refresh the production baseline against the current deployment, verify hashes, preserve newer game files, include all print APIs and public assets, exclude server/launch/env files from public output, and run the required release checks before promotion and against the live site afterward.
