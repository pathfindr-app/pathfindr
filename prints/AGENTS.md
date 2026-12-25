# Pathfindr Prints, Storefront & Cartography Lane

Mandatory lane context when working inside `prints/`.

- **Activate Skills:** Always activate `prints-fulfillment-release` for storefront, Prodigi, release staging, or cartographic work; activate `pathfindr-vintage-relief` for 3D USGS relief plates / Colab G4 / `.blend` handoffs; activate `adversarial-qa-gate` before presenting finished artwork or shipping releases.
- **Fail Closed on Visual Quality:** Read `prints/CARTOGRAPHIC_LABELING.md`, `prints/CARTOGRAPHIC_STYLE.md`, `prints/ARTWORK_PRESENTATION_GATE.md`, and `prints/MAP_REVIEW_CHECKLIST.md` before proposing any map or print face.
- **Cross-Catalog Discipline:** Apply shared visual/interaction edits across all islands, editions, and formats (including Ibiza, never Maui-only), and run `node scripts/build-print-assets.cjs` + `node scripts/check-print-assets.cjs`.
- **Checkout & Release Guard:** Preserve the live physical-order review hold (`--live-review-checkout`) and verify with `node scripts/check-prints-release.cjs https://www.pathfindr.world --live-review-checkout`.
- **Team Memory:** Read/update `lanes/product/STATE.md` via `team-memory-sync`.
