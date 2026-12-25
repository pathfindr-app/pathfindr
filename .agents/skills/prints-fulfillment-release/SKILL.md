---
name: prints-fulfillment-release
description: >-
  Pathfindr print shop, cartographic quality gate, Prodigi fulfillment
  contracts, remote review editor, and Vercel production release safety.
  Trigger whenever editing prints/, storefront/builder, homepage map cards,
  Prodigi SKUs/previews, print campaigns, or deploying pathfindralpha to
  production.
---

# Pathfindr Prints, Cartography & Production Release Skill

The Vercel project `pathfindralpha` serves **both** the interactive app/game and the live print shop at `/prints`. Every production release must preserve the storefront, builder, public print assets, and `/api/prints`, `/api/print-places`, and `/api/print-webhook` functions.

## 1. Cartographic Artwork & Presentation Gate (Fail Closed)
Before creating, revising, or proposing any map or print artwork:
1. Read `prints/CARTOGRAPHIC_LABELING.md`, `prints/CARTOGRAPHIC_STYLE.md`, `prints/ARTWORK_PRESENTATION_GATE.md`, and `prints/MAP_REVIEW_CHECKLIST.md`.
2. Verify every geographic name and anchor against a named source — zero hand-guessed coordinates, zero Matplotlib default fonts / DejaVu Sans, zero unrequested CTAs or filler copy on map faces.
3. Apply `prints/ARTWORK_PRESENTATION_GATE.md` and record measurements, reference comparisons, rejected alternatives, and PASS/FAIL evidence beside the source.
4. Inspect every finished visual at full resolution and mobile size with the blunt test: *"Does this look generic, awkward, or like AI slop?"* If yes, reject and rework.

## 2. Canonical Product Artwork & Cross-Catalog Scope
- Product faces must come directly from `prints/render.js` (`PrintRenderer.productDesign`) or offline via `scripts/lib/print-artwork.cjs`. Never send map faces through image generation or retouch map typography separately. Room backgrounds may be generated separately, with canonical artwork composited intact.
- Apply shared interaction/visual changes across **every applicable island, edition, and format** (including catalog extensions such as Ibiza — never validate only Maui).
- After any renderer, lettering, edition, or sample edit:
  ```bash
  node scripts/build-print-assets.cjs
  node scripts/check-print-assets.cjs
  ```
- Keep root homepage map cards synced to versioned canonical images from `prints/home-gallery.json` via `scripts/lib/home-gallery.cjs`.

## 3. Supplier Previews & Prodigi Fulfillment Contracts
- Physical previews (`prints/product-preview.js`) compose Prodigi 20 mm frame photography and 38 mm solid palette-colored canvas sides in physical units, showing the customer's actual artwork.
- `prints/supplier-media.json` binds Prodigi photographs to exact artwork hashes and SKUs (`scripts/lib/supplier-media.cjs` rejects stale assets). Regenerate supplier photos when artwork/specs change — never spoof hashes.
- Fulfillment uses `prints/server/supplier-catalog.cjs` and `supplier-products.cjs`. Respect exact print areas (12x16 black/white frame areas differ from nominal dimensions; fit without stretching).
- Keep API canvas ImageWrap inputs (`600 px/side @ 300 DPI`) strictly separate from dashboard mockup inputs (`450 px/side`).
- **Checkout safety:** Maui paper/framed checkout is live with mandatory email quality approval before supplier submission (`--live-review-checkout`). **Never remove the live physical-order review hold.** Digital-only, canvas, and hand-stamped premade editions stay closed unless explicitly opened by the owner.

## 4. Remote Review Editor & Production Staging
- Private review editor is `/prints/review` via `/api/print-editor` (never reuse `/api/print-review`, which controls paid-order approvals).
- Sync remote submissions before full artwork builds: `node scripts/sync-print-editor.cjs` (keep `prints/launch/.editor-sync-key`, `prints/server`, env files, and `prints/launch` out of public output).
- Reconcile new/modified `output/print-reviews/*/review.json` entries intentionally in `prints/launch/review-decisions.json`.
- For editor-only infrastructure deploys, use `scripts/stage-print-editor-release.cjs` and verify with `node scripts/check-prints-release.cjs ORIGIN --editor-only`.
- Never roll production back to a stale baseline. Refresh `prints/launch/production-baseline.json` before `scripts/stage-prints-release.cjs`, and always run:
  ```bash
  node scripts/check-prints-release.cjs https://www.pathfindr.world --live-review-checkout
  ```
- Always distinguish local implementation from deployed production state in handoffs.
