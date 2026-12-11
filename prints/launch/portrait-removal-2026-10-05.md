# Homepage portrait removal — deployed October 5, 2026

Live deployment: dpl_GkUmndxFoA7YzB19ru1j46VPxg2D, https://www.pathfindr.world.
Preview: dpl_DV9Rqgysj2jiRwU5CJdj7mTvVnFY.
Baseline: dpl_28PWZiromXdCCDcrWh1qsHeKZ7fi; 546 source SHA1s verified before staging.

Only public/index.html (one portrait img removed) and public/site.css (single-column biography rule) changed. Other544sources preserved byte-identically, including game, print assets and APIs. Original photo file retained; no longer displayed on homepage. Current local map revisions were not deployed.

check-prints-release.cjs --homepage-only mode verifies the precise permitted HTML/CSS diff, every other source against the fresh production snapshot, deployed homepage/game/shop/editor bytes, all homepage map image bytes, private source exclusions, APIs, and disabled ordering. Checks passed on preview before promotion and public production afterward. Preview's known Vercel feedback script is excluded only in --vercel preview HTML comparison. Live verification uses exact response bytes.

Browser reviewed at1280desktop and390mobile, no portrait element, no horizontal overflow, single biography column. Live screenshot: output/maui-premade-social-clean-2026-10-05/homepage-photo-removed.png.

Social artwork separately updated with owner-requested CTA at unchanged footer size; clean sale face unaffected. Full local artwork pipeline remains blocked by stale supplier-media moss-atlas, unrelated to this homepage-only deployment.
