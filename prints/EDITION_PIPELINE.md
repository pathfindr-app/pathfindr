# From idea to editor

One definition now owns each new map's content and its two product variants. Ibiza is the first migrated edition. Existing Hawaii editions retain their current sources.

1. **Start the idea:** `npm run edition -- init menorca` creates `prints/editions/menorca.json` as a draft. Set the name, locale, brief, provenance, and source geography path. Source real coastline, terrain and marine features into `prints/data/menorca.json`; the pipeline does not invent geographic data.
2. **Develop the artwork:** add the ImageGen ornament and terrain assets under `prints/assets/`, then reference them in the definition. Put atlas/map differences in `variants.atlas` and `variants.map`. `design` holds palette, print copy and defaults; `data` holds label selections, framing and relief settings. Keep ten illustrative sample locations with verified coordinates in `samples`. Customer designs start empty and can contain up to ten places.
3. **Build and review:** `npm run edition -- build menorca` compiles a self-contained map, generates the browser catalog and server loaders, renders both proofs into a timestamped output directory, and writes gallery thumbnails. A built draft appears in the local design-review catalog; it stays out of the customer collection. Open `/prints/review?island=menorca&product=map` or `&product=atlas`.
4. **Refine:** use the existing editor to move, scale, bend and annotate elements. Save a review for implementation. Review notes remain an explicit handoff; they are not silently applied to geographic coordinates. Implement accepted changes in the definition or shared compositor, rebuild, and visually compare both editions. Use `npm run edition -- proof menorca` after compositor-only changes.
5. **Make it editable by customers:** set `status` to `editor` and rebuild. This requires ten sample locations and registers both editions in the island collection and builder. No HTML picker or per-map export script needs to be written. URLs are `/prints/builder?island=menorca&product=atlas` and `&product=map`.
6. **Verify:** `npm run edition -- check menorca` rejects stale source/assets, altered compiled data, mismatched catalog metadata, stale compositor proofs and missing preview files. Test palette changes, marker edits, save/reopen, both product variants and each supported print size before release.

Building is local. Publication uses the repository's separate production release procedure and prerequisites; it does not enable ordering. Server loaders are generated under `prints/server/` and remain outside public output.

## Ibiza

Authoritative definition: `prints/editions/ibiza.json`.
Compiled data: `prints/data/editions/ibiza.json` (generated; do not hand-edit).
Latest proof record: `output/editions/ibiza/latest.json`.

`npm run edition -- build ibiza` refreshes both editors and the gallery. The existing `node scripts/render-ibiza-editions.cjs` command now reads the same compiled package for the 4800 × 6000 exports. `R.editionData` selects the variant for rendering and coordinate hit testing; `R.editionDesign` supplies its defaults for design review. Fulfillment and the preview worker use this same compositor and package.

The Spanish artwork includes the almond blossom, named islets, ten illustrative memories, kilometer scale, clean coordinates, smaller compass, land relief and palette-aware ocean contours. Customer names and trip dates use Spanish formatting. The editor controls retain the shop's English interface.
