# Print shop UX release — 12 September 2026

Deployed production: https://www.pathfindr.world/prints/
Deployment: dpl_3Ab6fYnryPCJWVpoo3rNwfJh5pKH
Immutable candidate: https://pathfindralpha-66ea71z4z-pathfindr-apps-projects.vercel.app
Previous current production: dpl_A9zLKHJXdF192shBxPenjs3WZWzE

## Changes

- Direct links for all nine islands and both editions, including Ibiza; visible prices and actual ordering availability.
- Palette controls on Your trip, shared palette state, consistent product identity, one step navigation, and earlier trip/place validation.
- Explicit on-device saving, separate saved designs, JSON backup/import, and sample memory warnings.
- Preserve drafts through trip navigation and checkout cancellation. Optional spelling suggestions require acceptance, with keep-original and undo controls.
- Full artwork and readable memory review with edit links. Persistent price, retry controls, digital billing wording, and production/transit expectations.
- Existing private order page includes order specifications, verified paid-artwork preview, Stripe receipt link, supplier tracking, digital printing instructions, and support email with order reference.
- Existing transactional mail gains order specifications and help instructions. No additional service subscription or support platform introduced.

## Verification

All 79 focused automated tests passed across the final runs. The Ibiza proof metadata was stale on the first broad run; regenerated and visually reviewed both proofs, then all eight edition-pipeline checks passed. The 17 interview/trip tests passed again after final copy/import validation changes.

Browser tested all nine islands (Maui, Oahu, Kauai, Hawaii, Molokai, Lanai, Niihau, Kahoolawe, Ibiza), both personal atlas and standalone map, on desktop and mobile. Exercised all three delivery formats. Atlas journeys included trip details, palette changes, memory editing, trip/back navigation, save, and final review. Checked computed styles and horizontal overflow. Backup import, saved-design separation, and accept/keep/undo spelling behavior also passed.

Order receipt desktop/mobile behavior tested with local physical/digital fixtures. No real payment, customer email, supplier order, or human usability study was performed.

The final candidate passed scripts/check-prints-release.cjs using authenticated Vercel transport before promotion. The live domain passed the same script using normal public requests after promotion, including storefront, builder, private-file exclusions, Ibiza data, game entry, and all five print API functions. Live mobile Ibiza memory editing, trip navigation, palette and final proof passed. Live Maui digital pricing returned $15 with correct billing-country controls and no browser errors.

359 source files of the then-current production deployment were verified before staging. All 156 non-print public files were preserved byte-for-byte in staging AND hash verified against public production after release. Production remained on the verified baseline until promotion. No unrelated local game changes were deployed.

Current live configuration was preserved: Maui ordering was already enabled; other islands remain preview/save only. No payment settings were enabled by this release. Stripe automatic-email settings and the existing email provider's subscription tier were not changed.

## Local records

- Verified baseline: /tmp/pathfindr-ux-baseline
- Isolated release: /tmp/pathfindr-ux-release
- Public verification: /tmp/pathfindr-ux-live-check.log
- Candidate verification: /tmp/pathfindr-ux-final-candidate-check.log
- Focused suite: /tmp/pathfindr-ux-final-tests.log
- Edition recheck: /tmp/pathfindr-ux-pipeline-recheck.log
- Interview/trip recheck: /tmp/pathfindr-ux-last-recheck.log
- Production metadata: /tmp/pathfindr-ux-live-deployment.json

This report and server/launch directories are not part of the public storefront output.
