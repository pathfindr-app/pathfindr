# Photography release — 2026-09-16

Production candidate: https://pathfindralpha-6v6hswr4i-pathfindr-apps-projects.vercel.app
Deployment: dpl_HQoMRxveayrPdq4SQEpqiMxQwZ8f
Promoted to https://www.pathfindr.world.

Started from current production dpl_Ep1CZa77Ze3MorE5RbHG7s5UtjQP. Retrieved its source manifest and verified all 502 source SHA-1 hashes. `scripts/stage-photography-release.cjs` changes only the photography panel in the current homepage, gallery handling in home.js, and photography.html; adds gallery CSS/JS, seven original photographs and thirteen thumbnails. All other existing source files, including game files, map artwork, print shop, functions and ordering configuration, remain byte-identical.

Editor sync: 3 cloud reviews, 0 new handoffs. Artwork check: 18 products, 122 files verified. Candidate full release check passed using authenticated Vercel requests. All 23 photography files match candidate and live bytes, including the originals and thumbnails.

Browser verification: desktop 1280×900 and mobile 390×844; 3-column and 2-column computed grid layouts, 13 photos, no caption text, no mobile horizontal overflow, original-image viewer with object-fit contain, image loading, Escape close and focus restoration. Standalone /photography gallery verified. Live homepage photography tab and original manta image viewer verified after promotion.

The production baseline manifest records the pre-release snapshot used for staging; refresh it against current production before any future release.

Post-promotion full release check passed against https://www.pathfindr.world: canonical homepage images, shop source, supplier photography, campaign bytes, private file restrictions, game routes, Ibiza data, availability and all print API functions.
