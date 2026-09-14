# Print shop production release, September 13, 2026

Deployed and promoted to https://www.pathfindr.world/prints/.

Deployment: dpl_AH6z23d6MUrdwa3cM9CrVqZaKUkx
Candidate: https://pathfindralpha-axk7u1xws-pathfindr-apps-projects.vercel.app
Previous production: dpl_4kK1Zwhtmrc4dN2cD4WqUZWV5o6U

Includes Orange Sunshine, corrected Maui channel labels, the shared artwork defaults and regenerated catalog/campaign assets, wrapped canvas options and public demo, and the completed shop interaction changes. Local review tooling and private campaign production files remain local. No ad campaign was launched.

Retrieved and SHA1-verified all 374 sources from current production before refreshing production-baseline.json. Staging now starts with the complete verified snapshot, preserves all existing APIs, package dependencies, routing and production settings, then overlays current shop files. All 156 non-shop public files were preserved byte for byte. Production was checked again before promotion to ensure the baseline had not changed.

Fresh production inspection established that Maui physical and digital ordering were already enabled. This release preserves that configuration. PRINTS_ALLOW_CANVAS_ORDERS is explicitly false. Availability before and after promotion: available true, cities [maui], digital true, physical true, canvas false. Canvas is available for preview and saving across the catalog, with ordering awaiting supplier/sample verification. No payment, fulfillment submission or real order was used for testing.

Validation:
- 65 automated tests passed: commerce, availability, previews, trip flow, motion and artwork consistency.
- Artwork manifest passed for 18 products and 67 files. Deployed renderer and asset catalog match current source hashes.
- Candidate browser: all nine islands, both editions, desktop 1440x1000 and mobile 390x844, 36 combinations. Orange Sunshine, canvas selection, loaded artwork, computed canvas depth and absence of horizontal overflow verified.
- Required release script passed before promotion using authenticated Vercel curl from the linked release directory, then passed again against https://www.pathfindr.world after promotion. Public unauthenticated candidate requests redirect to deployment protection; authenticated checks passed.
- Live Maui mobile: trip navigation, Moss to Orange Sunshine change, memory editing, review and saving. Orange Sunshine and canvas persisted; swatch rgb(237, 170, 96); no overflow.
- Live Ibiza desktop: trip navigation, Spanish memory editing, review and saving. Orange Sunshine and canvas persisted; no overflow.
- Live game /, /game and /engine/lobby.js SHA1 hashes match the previous production snapshot.
- Print APIs, compiled Ibiza data, game routes and private-file exclusion checks passed.
- www.pathfindr.world resolves to the new READY deployment.

Public canvas demo: https://www.pathfindr.world/prints/canvas-demo

This release supersedes the local-only status in the earlier canvas and unified-artwork handoff notes. Existing payment availability was confirmed from production rather than inferred from the older launch instructions.
