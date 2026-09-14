# Unified product artwork

Implemented locally. No production deployment, payment enablement, or ad publication occurred.

Kealaikahiki Channel is now anchored inside the Maui Personal Atlas crop, northwest of Kahoʻolawe toward Lānaʻi. ʻAlalākeiki Channel is positioned and angled within the water between Maui and Kahoʻolawe so the shoreline collision check no longer suppresses it. Coastlines and customer place coordinates were not changed. References: NOAA survey H-8679 (https://data.ngdc.noaa.gov/platforms/ocean/nos/coast/H08001-H10000/H08679/DR/H08679.pdf) and Hawaii DLNR Molokini page (https://dlnr.hawaii.gov/dar/marine-managed-areas/hawaii-marine-life-conservation-districts/maui-molokini-shoal/).

The prior campaign sent the map face through image generation, introducing geographic and lettering drift. Current campaign images replace those redraws with native artwork placed intact over an empty room scene. They retain Smith Ohana and natural frames. The product face matches the renderer at every pixel; the surrounding room and frame are illustrative compositions, not fulfilled-order photographs.

`PrintRenderer.productDesign` now supplies the builder, review editor and offline exports. Offline loaders use the registered edition data, including compiled Ibiza data. `scripts/build-print-assets.cjs` rebuilds all 18 catalog previews, four campaign products, current social/legacy campaign previews, native proofs, and browser asset versions. `scripts/check-print-assets.cjs` checks source and output hashes; release staging invokes it. Deployment checks also compare the deployed renderer and asset catalog with local files. Browser gallery and campaign image references contain content versions. Older export libraries remain historical drafts until regenerated; the texture exporter now uses the same registered sources and product defaults.

Validation:
- 68 tests passed with zero failures across artwork consistency, applied reviews, review handling, trip flow, preview rendering, and commerce.
- Both Maui channel labels verified across all 12 palettes and all three Personal Atlas sizes.
- All four campaign product faces match the exact native renderer pixels. Source changes and output modifications fail the artwork check.
- Artifact manifest verifies 18 catalog products and 67 current files.
- Browser: all nine islands, both editions, desktop 1440x1000 and mobile 390x844, 36 combinations total. Artwork loaded, canvas selection and computed depth were correct, and no horizontal overflow occurred.
- Maui mobile: trip navigation, Rosewood palette change, edit/save/review of Molokini memory. Canvas selection persisted.
- Ibiza desktop at 1280px: trip navigation, Spanish Dalt Vila memory edit/save/review. Framed selection persisted; no horizontal overflow.
- Maui review editor renders both channel labels and Smith Ohana. Editor opened with Moss and ʻAlalākeiki selected.

Run `PRINT_STUDIO_PORT=4188 node scripts/print-studio-server.cjs` if the local preview stops. Editor: http://127.0.0.1:4188/prints/review?island=maui&product=atlas . Campaign: http://127.0.0.1:4188/output/maui-memories-carousel-v1/index.html . Rebuilt ZIP: output/Pathfindr-Maui-Memories-Carousel-v1.zip.

Production is still on its prior deployment. Before any deployment, refresh the production baseline and preserve the latest game and print APIs as required by AGENTS.md. Ordering remains disabled until existing prerequisites and canvas sample verification are complete.
